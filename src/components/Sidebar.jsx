import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { storeAdminAuthAPI, storeAdminAPI } from '../services/api';

if (!document.getElementById('store-admin-responsive')) {
    const style = document.createElement('style');
    style.id = 'store-admin-responsive';
    style.textContent = `
        @media (max-width: 900px) {
            .main-content {
                margin-left: 0 !important;
                padding: 64px 12px 16px !important;
                width: 100% !important;
                min-width: 0 !important;
                box-sizing: border-box !important;
            }
        }
        @media (max-width: 600px) {
            .orders-card-grid {
                grid-template-columns: 1fr !important;
            }
            .orders-header-actions {
                flex-direction: column !important;
                align-items: flex-start !important;
                width: 100%;
            }
            .orders-search-bar {
                flex-direction: column !important;
            }
            .orders-search-bar input,
            .orders-search-bar select {
                width: 100% !important;
            }
        }
    `;
    document.head.appendChild(style);
}

const Sidebar = ({ onToggle }) => {
    const [isMobileOpen, setIsMobileOpen] = React.useState(false);
    const [isMobile, setIsMobile] = React.useState(window.innerWidth <= 900);

    React.useEffect(() => {
        const handleResize = () => setIsMobile(window.innerWidth <= 900);
        window.addEventListener('resize', handleResize);
        return () => window.removeEventListener('resize', handleResize);
    }, []);

    const toggleMobile = () => setIsMobileOpen(p => !p);
    const navigate = useNavigate();
    const location = useLocation();
    const storeName = localStorage.getItem('currentStoreName');
    const [pendingCount, setPendingCount] = useState(null);
    // Which pages apply depends on the store type. The last answer is remembered so the menu does not jump on each page.
    const [caps, setCaps] = useState(() => {
        try { return JSON.parse(localStorage.getItem('storeCaps_' + localStorage.getItem('currentStoreId')) || 'null'); } catch (e) { return null; }
    });
    useEffect(() => {
        const id = localStorage.getItem('currentStoreId');
        if (!id) return;
        storeAdminAPI.getStoreInfo(id).then(r => {
            const c = r.data && r.data.capabilities;
            if (c) { setCaps(c); try { localStorage.setItem('storeCaps_' + id, JSON.stringify(c)); } catch (e) { /* private mode */ } }
        }).catch(() => {});
    }, []);

    const [pwOpen, setPwOpen] = useState(false);
    const [pwCur, setPwCur] = useState('');
    const [pwNew, setPwNew] = useState('');
    const [pwMsg, setPwMsg] = useState({ ok: false, text: '' });
    const [pwBusy, setPwBusy] = useState(false);
    const outletName = localStorage.getItem('storeAdminOutletName') || '';
    const emailLogin = localStorage.getItem('storeAdminLoginMethod') === 'email';

    const submitPassword = async (e) => {
        e.preventDefault();
        setPwMsg({ ok: false, text: '' });
        setPwBusy(true);
        try {
            await storeAdminAPI.changeMyPassword(localStorage.getItem('currentStoreId'), pwCur, pwNew);
            setPwMsg({ ok: true, text: 'Password changed. Other devices are signed out.' });
            setPwCur(''); setPwNew('');
        } catch (err) {
            setPwMsg({ ok: false, text: err.message || 'Could not change password' });
        } finally { setPwBusy(false); }
    };

    useEffect(() => {
        const storeId = localStorage.getItem('currentStoreId');
        if (!storeId) return;
        // staff without Orders/Dashboard access would just get a 403 here
        const r = localStorage.getItem('storeAdminRole') || 'owner';
        if (r === 'staff') {
            let allowed = false;
            try { allowed = JSON.parse(localStorage.getItem('storeAdminPermissions') || '[]').some(p => p.page === 'orders' || p.page === 'dashboard'); } catch { allowed = false; }
            if (!allowed) return;
        }
        storeAdminAPI.getOrderStats(storeId)
            .then((result) => {
                if (result.success) setPendingCount(parseInt(result.data.total_orders, 10) || 0);
            })
            .catch((err) => console.error('Failed to load order count:', err));
    }, []);

    const handleLogout = async () => {
        if (!window.confirm('Are you sure you want to logout?')) return;
        const storeId = localStorage.getItem('currentStoreId');
        const subdomain = localStorage.getItem('currentStoreSubdomain');
        const token = localStorage.getItem('storeAdminToken');
        const staffId = localStorage.getItem('storeAdminStaffId');
        try {
            if (role === 'staff' && staffId && token) {
                await storeAdminAuthAPI.staffLogout(staffId, token);
            } else if (storeId) {
                await storeAdminAuthAPI.logout(storeId);
            }
        } catch (e) {
            console.error('Logout request failed:', e);
        }
        localStorage.removeItem('storeAdminToken');
        localStorage.removeItem('storeAdminUser');
        localStorage.removeItem('currentStoreId');
        localStorage.removeItem('currentStoreName');
        localStorage.removeItem('currentStoreSubdomain');
        localStorage.removeItem('storeAdminRole');
        localStorage.removeItem('storeAdminStaffId');
        localStorage.removeItem('storeAdminStaffName');
        localStorage.removeItem('storeAdminPermissions');
        localStorage.removeItem('storeAdminOutletId');
        localStorage.removeItem('storeAdminOutletName');
        localStorage.removeItem('storeAdminLoginMethod');
        navigate(subdomain ? `/login?store=${subdomain}` : '/login');
    };

    const isActive = (path) => location.pathname === path;

    const role = localStorage.getItem('storeAdminRole') || 'owner';
    const staffName = localStorage.getItem('storeAdminStaffName') || '';
    // permissions: [{page, access}] or null (owner = null)
    const rawPermissions = localStorage.getItem('storeAdminPermissions');
    let permMap = null;  // { pageKey: 'view'|'edit' }
    if (role === 'staff' && rawPermissions) {
        try {
            const arr = JSON.parse(rawPermissions);
            permMap = {};
            arr.forEach(p => { permMap[p.page] = p.access; });
        } catch { permMap = {}; }
    }

    // Order: daily work first (orders, bookings or rentals, customers, stock), then a line, then the running of the shop.
    // Appointments only appear for service stores and Rentals only for rent-and-sell stores (see `needs`).
    const allNavItems = [
        { path: '/dashboard',    key: 'dashboard',    icon: '⊞',  label: 'Dashboard' },
        { path: '/orders',       key: 'orders',       icon: '📋', label: 'Orders', badge: pendingCount > 0 ? pendingCount : null },
        { path: '/returns',      key: 'returns',      icon: '↩️', label: 'Returns', needs: 'buy' },   // service stores sell no products, so no returns
        { path: '/appointments', key: 'appointments', icon: '📅', label: 'Appointments', needs: 'booking' },
        { path: '/rentals', key: 'rentals', perm: 'orders', icon: '🛏️', label: 'Rentals', needs: 'rent' },
        { path: '/customers',    key: 'customers',    icon: '👤', label: 'Customers' },
        { path: '/inventory',    key: 'inventory',    icon: '📦', label: 'Inventory' },
        { divider: true, key: 'divider-1' },
        { path: '/coupons',      key: 'coupons',      icon: '🏷️', label: 'Coupons & Promos' },
        { path: '/staff',        key: 'staff',        icon: '👥', label: 'Staff' },
        { path: '/reports',      key: 'reports',      icon: '📈', label: 'Reports' },
        { path: '/performance',  key: 'performance',  icon: '📊', label: 'Performance report' },
        { path: '/couriers',     key: 'couriers',     icon: '🚚', label: 'Couriers' },
    ].filter(item => !item.needs || (caps && caps[item.needs]));  // unknown yet or not for this store type: hidden
    // Staff see only their allowed pages; owners see everything
    const visibleNav = permMap
        ? allNavItems
            .filter(item => item.divider || permMap[item.perm || item.key])
            .map(item => item.divider ? item : ({
                ...item,
                // Show a lock icon for view-only pages so staff knows they can't edit
                label: item.label + (permMap[item.perm || item.key] === 'view' ? ' 👁' : ''),
            }))
        : allNavItems;
    // Show the line only when there are links on both sides of it.
    const navItems = visibleNav.filter((item, i, arr) => !item.divider || (i > 0 && i < arr.length - 1 && !arr[i - 1].divider && !arr[i + 1].divider));

    React.useEffect(() => {
        if (!isMobile) return;
        let btn = document.getElementById('mobile-hamburger');
        if (!btn) {
            btn = document.createElement('button');
            btn.id = 'mobile-hamburger';
            btn.style.cssText = 'position:fixed;top:12px;left:12px;z-index:1100;border:none;border-radius:8px;width:40px;height:40px;font-size:20px;cursor:pointer;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 8px rgba(0,0,0,0.3);';
            document.body.appendChild(btn);
        }
        btn.style.background = isMobileOpen ? '#dc2626' : '#006d2f';
        btn.style.color = '#fff';
        btn.textContent = isMobileOpen ? '✕' : '☰';
        btn.onclick = toggleMobile;
        return () => {};
    }, [isMobile, isMobileOpen]);

    React.useEffect(() => {
        return () => {
            const btn = document.getElementById('mobile-hamburger');
            if (btn) btn.remove();
        };
    }, []);

    return (
        <>
        {isMobile && isMobileOpen && (
            <div onClick={toggleMobile} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 999 }} />
        )}
        <div style={{ ...styles.sidebar, transform: isMobile ? (isMobileOpen ? 'translateX(0)' : 'translateX(-100%)') : 'translateX(0)', transition: 'transform 0.25s ease', zIndex: 1000 }}>

            {/* Logo */}
            <div style={styles.logoArea}>
                <div style={styles.logoBox}>
                    <div style={styles.logoIcon}>S</div>
                    <div>
                        <div style={styles.logoText}>Store<span style={{color:'#4ade80'}}>Admin</span></div>
                        <div style={styles.logoSub}>ORDER MANAGEMENT</div>
                    </div>
                </div>
            </div>

            {/* Store banner */}
            {pwOpen && (
                <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 2000, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                    onClick={() => setPwOpen(false)}>
                    <form onSubmit={submitPassword} onClick={e => e.stopPropagation()}
                        style={{ background: '#fff', color: '#1a1a2e', padding: 24, borderRadius: 12, width: 340, maxWidth: '90%' }}>
                        <h3 style={{ margin: '0 0 14px' }}>Change my password</h3>
                        {pwMsg.text && <div style={{ padding: 8, borderRadius: 6, marginBottom: 10, fontSize: 13, background: pwMsg.ok ? '#e8f5ee' : '#ffebee', color: pwMsg.ok ? '#1a3a26' : '#c62828' }}>{pwMsg.text}</div>}
                        <input type="password" placeholder="Current password" value={pwCur} onChange={e => setPwCur(e.target.value)} autoComplete="current-password"
                            style={{ width: '100%', boxSizing: 'border-box', padding: 10, marginBottom: 10, border: '1px solid #ddd', borderRadius: 8 }} />
                        <input type="password" placeholder="New password (8+ chars, letters and numbers)" value={pwNew} onChange={e => setPwNew(e.target.value)} autoComplete="new-password"
                            style={{ width: '100%', boxSizing: 'border-box', padding: 10, marginBottom: 14, border: '1px solid #ddd', borderRadius: 8 }} />
                        <div style={{ display: 'flex', gap: 8 }}>
                            <button type="submit" disabled={pwBusy || !pwCur || !pwNew} style={{ flex: 1, padding: 10, background: '#006d2f', color: '#fff', border: 'none', borderRadius: 8, fontWeight: 700, cursor: 'pointer' }}>{pwBusy ? 'Saving...' : 'Save'}</button>
                            <button type="button" onClick={() => setPwOpen(false)} style={{ padding: 10, background: '#f1f1f1', border: 'none', borderRadius: 8, cursor: 'pointer' }}>Close</button>
                        </div>
                    </form>
                </div>
            )}
            {storeName && (
                <div style={styles.storeBanner}>
                    <div style={styles.storeLabel}>MANAGING</div>
                    <div style={styles.storeName} title={storeName}>{storeName}</div>
                    {role === 'staff' && staffName && (
                        <div style={{ fontSize: '11px', color: '#4ade80', marginTop: '4px' }}>
                            👤 {staffName} · Staff
                        </div>
                    )}
                    {role === 'staff' && outletName && (
                        <div style={{ fontSize: '11px', color: '#fbbf24', marginTop: '2px' }}>📍 {outletName}</div>
                    )}
                </div>
            )}

            {/* Nav */}
            <nav style={styles.nav}>
                {navItems.map(item => item.divider ? (
                    <div key={item.key} style={{ height: 1, background: 'rgba(255,255,255,0.12)', margin: '10px 12px' }} />
                ) : (
                    <Link
                        key={item.path}
                        to={item.path}
                        onClick={() => isMobile && setIsMobileOpen(false)}
                        style={{
                            ...styles.navLink,
                            ...(isActive(item.path) ? styles.navLinkActive : {}),
                        }}
                    >
                        <span style={styles.navIcon}>{item.icon}</span>
                        <span>{item.label}</span>
                        {item.badge && <span style={styles.badge}>{item.badge}</span>}
                    </Link>
                ))}
            </nav>

            {/* Bottom */}
            <div style={styles.bottom}>
                <div style={styles.clusterStatus}>
                    <span style={styles.greenDot} />
                    <span style={styles.clusterLabel}>Store Online</span>
                    <span style={styles.stableTag}>Active</span>
                </div>
                {role === 'staff' && emailLogin && (
                    <button onClick={() => { setPwOpen(true); setPwMsg({ ok: false, text: '' }); }}
                        style={{ ...styles.logoutBtn, background: 'rgba(255,255,255,0.06)', color: '#cbd5e1', border: '1px solid rgba(255,255,255,0.12)', marginBottom: '8px' }}>
                        <span>🔑</span><span>Change my password</span>
                    </button>
                )}
                <button onClick={handleLogout} style={styles.logoutBtn}>
                    <span>↪</span>
                    <span>Logout</span>
                </button>
            </div>
        </div>
        </>
    );
};

const styles = {
    sidebar: { width: '240px', background: '#0f1117', color: '#fff', padding: '0', position: 'fixed', height: '100vh', display: 'flex', flexDirection: 'column', borderRight: '1px solid rgba(255,255,255,0.06)' },
    logoArea: { padding: '20px 16px', borderBottom: '1px solid rgba(255,255,255,0.06)' },
    logoBox: { display: 'flex', alignItems: 'center', gap: '10px' },
    logoIcon: { width: '36px', height: '36px', background: '#006d2f', borderRadius: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px', fontWeight: '800', color: '#fff' },
    logoText: { fontSize: '16px', fontWeight: '700', color: '#fff', lineHeight: 1.2 },
    logoSub: { fontSize: '9px', color: '#6b7280', letterSpacing: '1.5px', marginTop: '2px' },
    storeBanner: { padding: '12px 16px', borderBottom: '1px solid rgba(255,255,255,0.06)', background: 'rgba(0,109,47,0.15)' },
    storeLabel: { fontSize: '10px', color: '#6b7280', letterSpacing: '1.5px', marginBottom: '4px' },
    storeName: { fontSize: '14px', fontWeight: '700', color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' },
    nav: { flex: 1, padding: '12px 8px', display: 'flex', flexDirection: 'column', gap: '2px', overflowY: 'auto' },
    navLink: { color: '#9ca3af', textDecoration: 'none', padding: '10px 12px', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '10px', fontSize: '13.5px', fontWeight: '500', transition: 'all 0.2s' },
    navLinkActive: { background: '#006d2f', color: '#fff' },
    navIcon: { fontSize: '16px', width: '20px', textAlign: 'center', flexShrink: 0 },
    badge: { marginLeft: 'auto', background: '#dc2626', color: '#fff', fontSize: '10px', fontWeight: '700', padding: '2px 6px', borderRadius: '10px' },
    bottom: { padding: '12px 8px', borderTop: '1px solid rgba(255,255,255,0.06)', display: 'flex', flexDirection: 'column', gap: '8px' },
    clusterStatus: { display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 12px', borderRadius: '8px', background: 'rgba(255,255,255,0.03)' },
    greenDot: { width: '8px', height: '8px', borderRadius: '50%', background: '#4ade80', flexShrink: 0 },
    clusterLabel: { fontSize: '12px', color: '#9ca3af', flex: 1 },
    stableTag: { fontSize: '11px', color: '#4ade80', fontWeight: '600' },
    logoutBtn: { padding: '10px 12px', background: 'rgba(239,68,68,0.1)', color: '#ef4444', border: '1px solid rgba(239,68,68,0.15)', borderRadius: '8px', cursor: 'pointer', fontSize: '13.5px', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '10px', width: '100%', transition: 'all 0.2s' },
};

export default Sidebar;
