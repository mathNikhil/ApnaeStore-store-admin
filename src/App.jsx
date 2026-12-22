import React, { useEffect } from 'react';
import { storeAdminAPI } from './services/api';
import { setFavicon, storeFaviconFrom } from './utils/favicon';
import { BrowserRouter, Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Orders from './pages/Orders';
import OrderDetail from './pages/OrderDetail';
import OrderBill from './pages/OrderBill';
import ThermalBill from './pages/ThermalBill';
import CombinedInvoice from './pages/CombinedInvoice';
import RentalBill from './pages/RentalBill';
import Customers from './pages/Customers';
import Reports from './pages/Reports';
import Performance from './pages/Performance';
import Staff from './pages/Staff';
import Couriers from './pages/Couriers';
import Returns from './pages/Returns';
import Inventory from './pages/Inventory';
import ReturnDetail from './pages/ReturnDetail';
import Coupons from './pages/Coupons';
import Appointments from './pages/Appointments';
import Rentals from './pages/Rentals';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5002';

// Rising chime alert — plays when new order arrives
const playRisingChime = () => {
    try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        const ac = new AudioCtx();
        const notes = [523, 659, 784, 1047];
        notes.forEach((freq, i) => {
            const o = ac.createOscillator();
            const g = ac.createGain();
            o.connect(g);
            g.connect(ac.destination);
            o.frequency.value = freq;
            const t = ac.currentTime + i * 0.18;
            g.gain.setValueAtTime(0.5, t);
            g.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
            o.start(t);
            o.stop(t + 0.4);
        });
    } catch (e) {}
};

// Keeps the store's name in the address bar (?store=therapycenter) so a copied link names the store.
const StoreInUrl = () => {
    const loc = useLocation();
    const nav = useNavigate();
    useEffect(() => {
        const sub = localStorage.getItem('currentStoreSubdomain');
        if (!sub || loc.pathname.startsWith('/login')) return;
        if (/thermal|\/bill|combined-invoice/.test(loc.pathname)) return;
        const p = new URLSearchParams(loc.search);
        if (p.get('store') === sub) return;
        p.set('store', sub);
        nav({ pathname: loc.pathname, search: '?' + p.toString() }, { replace: true });
    }, [loc.pathname, loc.search]);
    return null;
};

// Shows this store's own tab icon (its favicon, else its logo) once we know which store this is.
const StoreFavicon = () => {
    useEffect(() => {
        const p = new URLSearchParams(window.location.search);
        const sub = p.get('store') || localStorage.getItem('currentStoreSubdomain') || localStorage.getItem('lastStoreSubdomain');
        if (!sub || !/^[A-Za-z0-9-]+$/.test(sub)) return;
        const base = import.meta.env.VITE_API_URL || 'http://localhost:5002';
        let dead = false;
        fetch(`${base}/api/public/store/${sub}`).then(r => r.json())
            .then(j => { if (!dead && j && j.success && j.data) setFavicon(storeFaviconFrom(j.data)); })
            .catch(() => {});
        return () => { dead = true; };
    }, []);
    return null;
};

// Where to send someone who is not signed in: the login page for THIS store, remembering the page they asked for.
const toLogin = () => {
    const p = new URLSearchParams(window.location.search);
    const here = window.location.pathname;
    if (here && here !== '/' && !here.startsWith('/login')) p.set('next', here);
    const q = p.toString();
    return '/login' + (q ? '?' + q : '');
};

const App = () => {
    // Runs on every render (cheap, idempotent) so this is resolved
    // synchronously before isAuthenticated is computed below — avoids ever
    // flashing into a stale/wrong-store session before an effect could
    // clear it.
    const params = new URLSearchParams(window.location.search);
    const urlSubdomain = params.get('store');
    const storedSubdomain = localStorage.getItem('currentStoreSubdomain');
    const isThermalPage = window.location.pathname.includes('/thermal');
    const isBillPage = window.location.pathname.includes('/bill') || window.location.pathname.includes('/combined-invoice');
    // Restore session from URL params on thermal and bill pages
    if (isThermalPage || isBillPage) {
        const tp = new URLSearchParams(window.location.search);
        if (tp.get('t')) localStorage.setItem('storeAdminToken', tp.get('t'));
        if (tp.get('storeId')) localStorage.setItem('currentStoreId', tp.get('storeId'));
        if (tp.get('subdomain')) localStorage.setItem('currentStoreSubdomain', tp.get('subdomain'));
    } else if (urlSubdomain && storedSubdomain && urlSubdomain !== storedSubdomain) {
        // Only clear if BOTH are present and genuinely differ (different store)
        // Do NOT clear when urlSubdomain is absent (e.g. after navigating to /orders)
        localStorage.removeItem('storeAdminToken');
        localStorage.removeItem('storeAdminUser');
        localStorage.removeItem('currentStoreId');
        localStorage.removeItem('currentStoreName');
        localStorage.removeItem('currentStoreSubdomain');
        localStorage.removeItem('storeAdminRole');
        localStorage.removeItem('storeAdminStaffId');
        localStorage.removeItem('storeAdminStaffName');
        localStorage.removeItem('storeAdminStaffEmail');
        localStorage.removeItem('storeAdminPermissions');
    }

    const isAuthenticated = !!localStorage.getItem('storeAdminToken') && !!localStorage.getItem('currentStoreId');

// Staff permission guard — returns first allowed page for redirect, or null if access is allowed
const getStaffRedirect = (pageKey) => {
    const role = localStorage.getItem('storeAdminRole');
    if (role !== 'staff') return null;  // owners pass through
    const raw = localStorage.getItem('storeAdminPermissions');
    if (!raw) return '/dashboard';
    try {
        // permissions: [{page, access}]
        const perms = JSON.parse(raw);
        if (perms.some(p => p.page === pageKey)) return null;  // allowed
        return '/' + (perms[0]?.page || 'dashboard');          // redirect to first allowed
    } catch { return '/dashboard'; }
};

    // ── New order sound alert — polls every 30s when logged in ──────────
    useEffect(() => {
        const storeId = localStorage.getItem('currentStoreId');
        if (!storeId) return;
        console.log('[OrderAlert] Starting polling for store:', storeId);

        let lastOrderId = null;
        window._orderAlertUnlocked = false;

        // Request browser notification permission
        if ('Notification' in window && Notification.permission === 'default') {
            Notification.requestPermission();
        }

        // Unlock audio on first user interaction (browser autoplay policy)
        const unlockAudio = () => { 
            window._orderAlertUnlocked = true;
            console.log('[OrderAlert] Audio unlocked');
        };
        document.addEventListener('click', unlockAudio, { once: true });

        const checkNewOrders = async () => {
            try {
                const token = localStorage.getItem('storeAdminToken');
                if (!token) return;
                const res = await fetch(
                    `https://api.aapnaestore.com/api/store/${storeId}/admin/orders?status=all&limit=100`,
                    { headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' } }
                );
                if (!res.ok) return;
                const data = await res.json();
                if (!data.success) return;
                const orders = Array.isArray(data.data) ? data.data : [];
                const latestId = orders.length > 0 ? orders[0].order_id || orders[0].id : null;
                console.log('[OrderAlert] latest:', latestId, 'prev:', lastOrderId, 'unlocked:', window._orderAlertUnlocked);
                if (lastOrderId !== null && latestId !== lastOrderId && window._orderAlertUnlocked) {
                    console.log('[OrderAlert] NEW ORDER DETECTED');
                    playRisingChime();
                    // Browser notification
                    if ('Notification' in window && Notification.permission === 'granted') {
                        const latest = orders[0];
                        const customerName = latest?.customer_name || latest?.customer_phone || 'A customer';
                        const amount = latest?.total_amount ? '₹' + Number(latest.total_amount).toLocaleString() : '';
                        const n = new Notification('🛍️ New Order!', {
                            body: `${customerName} placed an order${amount ? ' — ' + amount : ''}. Tap to view.`,
                            icon: '/favicon.ico',
                            tag: 'new-order',
                            requireInteraction: true,
                        });
                        n.onclick = () => { window.focus(); window.location.href = '/orders'; n.close(); };
                        setTimeout(() => n.close(), 15000);
                    }
                }
                lastOrderId = latestId;
            } catch (e) { console.error('[OrderAlert] fetch error:', e); }
        };

        checkNewOrders(); // initial fetch
        const interval = setInterval(checkNewOrders, 10000);
        return () => {
            clearInterval(interval);
            document.removeEventListener('click', unlockAudio);
        };
    }, []);

    // Session managed by idle timeout on backend (3 hours). Explicit logout via sidebar button.

    return (
        <BrowserRouter>
            <StoreInUrl />
            <StoreFavicon />
            <Routes>
                <Route path="/login" element={<Login />} />
                <Route path="/dashboard" element={isAuthenticated ? (getStaffRedirect('dashboard') ? <Navigate to={getStaffRedirect('dashboard')} /> : <Dashboard />) : <Navigate to={toLogin()} />} />
                <Route path="/orders" element={isAuthenticated ? (getStaffRedirect('orders') ? <Navigate to={getStaffRedirect('orders')} /> : <Orders />) : <Navigate to={toLogin()} />} />
                <Route path="/orders/:id" element={isAuthenticated ? (getStaffRedirect('orders') ? <Navigate to={getStaffRedirect('orders')} /> : <OrderDetail />) : <Navigate to={toLogin()} />} />
                <Route path="/orders/:id/bill" element={isAuthenticated ? (getStaffRedirect('orders') ? <Navigate to={getStaffRedirect('orders')} /> : <OrderBill />) : <Navigate to={toLogin()} />} />
                <Route path="/orders/:id/thermal" element={<ThermalBill />} />
                <Route path="/rentals/:id/bill" element={<RentalBill mode="a4" />} />
                <Route path="/rentals/:id/thermal" element={<RentalBill mode="thermal" />} />
                <Route path="/orders/combined-invoice" element={isAuthenticated ? (getStaffRedirect('orders') ? <Navigate to={getStaffRedirect('orders')} /> : <CombinedInvoice />) : <Navigate to={toLogin()} />} />
                <Route path="/customers" element={isAuthenticated ? (getStaffRedirect('customers') ? <Navigate to={getStaffRedirect('customers')} /> : <Customers />) : <Navigate to={toLogin()} />} />
                <Route path="/reports" element={isAuthenticated ? (getStaffRedirect('reports') ? <Navigate to={getStaffRedirect('reports')} /> : <Reports />) : <Navigate to={toLogin()} />} />
                <Route path="/performance" element={isAuthenticated ? (getStaffRedirect('performance') ? <Navigate to={getStaffRedirect('performance')} /> : <Performance />) : <Navigate to={toLogin()} />} />
                <Route path="/staff" element={isAuthenticated ? (getStaffRedirect('staff') ? <Navigate to={getStaffRedirect('staff')} /> : <Staff />) : <Navigate to={toLogin()} />} />
                <Route path="/couriers" element={isAuthenticated ? (getStaffRedirect('couriers') ? <Navigate to={getStaffRedirect('couriers')} /> : <Couriers />) : <Navigate to={toLogin()} />} />
                <Route path="/returns" element={isAuthenticated ? (getStaffRedirect('returns') ? <Navigate to={getStaffRedirect('returns')} /> : <Returns />) : <Navigate to={toLogin()} />} />
                <Route path="/returns/:id" element={isAuthenticated ? (getStaffRedirect('returns') ? <Navigate to={getStaffRedirect('returns')} /> : <ReturnDetail />) : <Navigate to={toLogin()} />} />
                <Route path="/inventory" element={isAuthenticated ? (getStaffRedirect('inventory') ? <Navigate to={getStaffRedirect('inventory')} /> : <Inventory />) : <Navigate to={toLogin()} />} />
                <Route path="/coupons" element={isAuthenticated ? (getStaffRedirect('coupons') ? <Navigate to={getStaffRedirect('coupons')} /> : <Coupons />) : <Navigate to={toLogin()} />} />
                <Route path="/rentals" element={isAuthenticated ? (getStaffRedirect('orders') ? <Navigate to={getStaffRedirect('orders')} /> : <Rentals />) : <Navigate to={toLogin()} />} />
                <Route path="/appointments" element={isAuthenticated ? (getStaffRedirect('appointments') ? <Navigate to={getStaffRedirect('appointments')} /> : <Appointments />) : <Navigate to={toLogin()} />} />
                <Route path="*" element={<Navigate to="/dashboard" />} />
            </Routes>
        </BrowserRouter>
    );
};

export default App;
