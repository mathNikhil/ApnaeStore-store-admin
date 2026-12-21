import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { storeAdminAuthAPI } from '../services/api';

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID;

const Login = () => {
    const [mode, setMode] = useState('owner');   // 'owner' | 'staff'
    const [password, setPassword] = useState('');
    const [staffEmail, setStaffEmail] = useState('');
    const [staffPassword, setStaffPassword] = useState('');
    const [staffLoading, setStaffLoading] = useState(false);
    const [companyLogin, setCompanyLogin] = useState(false);
    const [loading, setLoading] = useState(false);
    const [googleLoading, setGoogleLoading] = useState(false);
    const [error, setError] = useState('');
    const [subdomain, setSubdomain] = useState(null);
    const [pickStore, setPickStore] = useState(() => { try { return localStorage.getItem('lastStoreSubdomain') || ''; } catch (e) { return ''; } });
    const [lockedOut, setLockedOut] = useState(false);
    const [countdown, setCountdown] = useState(0);
    const [cooldownEnds, setCooldownEnds] = useState(null);
    const passwordRef = useRef(null);
    const googleBtnRef = useRef(null);
    const navigate = useNavigate();

    useEffect(() => {
        if (!subdomain) return;
        storeAdminAuthAPI.staffLoginOptions(subdomain)
            .then(r => setCompanyLogin(!!(r.data && r.data.companyLogin)))
            .catch(() => setCompanyLogin(false));
    }, [subdomain]);

    useEffect(() => {
        const params = new URLSearchParams(window.location.search);
        setSubdomain(params.get('store'));
        setTimeout(() => {
            if (passwordRef.current) passwordRef.current.value = '';
            setPassword('');
        }, 100);
    }, []);

    // Load Google Identity Services and render sign-in button when staff tab is active
    useEffect(() => {
        if (mode !== 'staff' || !subdomain) return;
        if (!GOOGLE_CLIENT_ID) return;

        const loadGIS = () => {
            if (window.google?.accounts?.id) {
                initGIS();
                return;
            }
            const script = document.createElement('script');
            script.src = 'https://accounts.google.com/gsi/client';
            script.async = true;
            script.defer = true;
            script.onload = initGIS;
            document.head.appendChild(script);
        };

        const initGIS = () => {
            if (!window.google?.accounts?.id) return;
            window.google.accounts.id.initialize({
                client_id: GOOGLE_CLIENT_ID,
                callback: handleGoogleCredential,
                auto_select: false,
            });
            if (googleBtnRef.current) {
                window.google.accounts.id.renderButton(googleBtnRef.current, {
                    theme: 'outline',
                    size: 'large',
                    width: 320,
                    text: 'signin_with',
                });
            }
        };

        loadGIS();
    }, [mode, subdomain]);

    const handleGoogleCredential = async (response) => {
        setGoogleLoading(true);
        setError('');
        try {
            const result = await storeAdminAuthAPI.staffGoogleLogin(subdomain, response.credential);
            if (result.success) {
                saveStaffSession(result.data);
            } else {
                setError(result.error || 'Google login failed. Your account may not have access to this store.');
            }
        } catch (err) {
            setError(err.message || 'Login failed');
        } finally {
            setGoogleLoading(false);
        }
    };

    useEffect(() => {
        if (!cooldownEnds) return;
        const interval = setInterval(() => {
            const remaining = Math.max(0, new Date(cooldownEnds) - Date.now());
            setCountdown(remaining);
            if (remaining <= 0) { setLockedOut(false); setCooldownEnds(null); clearInterval(interval); }
        }, 1000);
        return () => clearInterval(interval);
    }, [cooldownEnds]);

    const formatCountdown = (ms) => {
        const mins = Math.floor(ms / 60000);
        const secs = Math.floor((ms % 60000) / 1000);
        return `${mins}:${secs.toString().padStart(2, '0')}`;
    };

    // The page the person asked for before being sent to login (same-site paths only).
    const nextPath = () => {
        const n = new URLSearchParams(window.location.search).get('next') || '';
        return /^\/[A-Za-z0-9\-_/]*$/.test(n) && !n.startsWith('//') && !n.startsWith('/login') ? n : '';
    };

    const saveStaffSession = (data, method = 'google') => {
        localStorage.setItem('storeAdminLoginMethod', method);
        localStorage.setItem('storeAdminToken', data.token);
        localStorage.setItem('currentStoreId', data.storeId);
        localStorage.setItem('currentStoreName', data.storeName || '');
        localStorage.setItem('currentStoreSubdomain', subdomain); localStorage.setItem('lastStoreSubdomain', subdomain);
        localStorage.setItem('storeAdminRole', 'staff');
        localStorage.setItem('storeAdminStaffId', data.staffId);
        localStorage.setItem('storeAdminStaffName', data.staffName || '');
        localStorage.setItem('storeAdminStaffEmail', data.staffEmail || '');
        localStorage.setItem('storeAdminPermissions', JSON.stringify(data.permissions || []));
        if (data.outletId) {
            localStorage.setItem('storeAdminOutletId', data.outletId);
            localStorage.setItem('storeAdminOutletName', data.outletName || '');
        } else {
            localStorage.removeItem('storeAdminOutletId');
            localStorage.removeItem('storeAdminOutletName');
        }
        const perms = data.permissions || [];
        window.location.href = (nextPath() || '/' + (perms[0]?.page || 'orders')) + '?store=' + encodeURIComponent(subdomain);
    };

    const handleStaffEmailLogin = async (e) => {
        e.preventDefault();
        setError('');
        if (!staffEmail.trim() || !staffPassword) { setError('Enter your company email and password'); return; }
        setStaffLoading(true);
        try {
            const result = await storeAdminAuthAPI.staffEmailLogin(subdomain, staffEmail.trim(), staffPassword);
            if (result.success) saveStaffSession(result.data, 'email');
            else setError(result.error || 'Login failed');
        } catch (err) {
            setError(err.message || 'Login failed');
        } finally {
            setStaffLoading(false);
        }
    };

    const handleOwnerLogin = async (e) => {
        e.preventDefault();
        setError('');
        if (!password) { setError('Please enter the store admin password'); return; }
        if (lockedOut) return;
        setLoading(true);
        try {
            const result = await storeAdminAuthAPI.login(subdomain, password);
            if (result.success) {
                localStorage.setItem('storeAdminToken', result.data.token);
                localStorage.setItem('currentStoreId', result.data.storeId);
                localStorage.setItem('currentStoreName', result.data.storeName || '');
                localStorage.setItem('currentStoreSubdomain', subdomain); localStorage.setItem('lastStoreSubdomain', subdomain);
                localStorage.setItem('storeAdminRole', 'owner');
                localStorage.removeItem('storeAdminPermissions');
                localStorage.removeItem('storeAdminStaffName');
                localStorage.removeItem('storeAdminStaffEmail');
                localStorage.removeItem('storeAdminStaffId');
                localStorage.removeItem('storeAdminOutletId');
                localStorage.removeItem('storeAdminOutletName');
                localStorage.removeItem('storeAdminLoginMethod');
                window.location.href = (nextPath() || '/dashboard') + '?store=' + encodeURIComponent(subdomain);
            } else if (result.lockedOut) {
                setLockedOut(true); setCooldownEnds(result.cooldownEnds); setCountdown(result.remainingMs);
                setError(result.error);
            } else {
                setError(result.error || result.message || 'Login failed');
            }
        } catch (err) {
            setError(err.message || 'Login failed');
        } finally {
            setLoading(false);
        }
    };

    if (!subdomain) {
        return (
            <div style={s.container}>
                <div style={s.card}>
                    <div style={s.logo}>📊</div>
                    <h1 style={s.title}>Store Admin</h1>
                    <form data-testid="pick-store" onSubmit={(e) => {
                        e.preventDefault();
                        const v = pickStore.trim().toLowerCase().replace(/^https?:\/\//, '').split('.')[0].replace(/[^a-z0-9-]/g, '');
                        if (!v) { setError('Type your store name, for example therapycenter'); return; }
                        try { localStorage.setItem('lastStoreSubdomain', v); } catch (x) { /* ignore */ }
                        const q = new URLSearchParams(window.location.search); q.set('store', v);
                        const nx = nextPath(); if (nx) q.set('next', nx);
                        window.location.href = '/login?' + q.toString();
                    }}>
                        <p style={s.subtitle}>Which store do you want to manage?</p>
                        <input data-testid="pick-store-input" value={pickStore} onChange={(e) => setPickStore(e.target.value)}
                            placeholder="Your store name, e.g. therapycenter" style={s.input} autoFocus />
                        {error && <div style={s.errorBox}>{error}</div>}
                        <button type="submit" style={s.button}>Continue</button>
                    </form>
                </div>
            </div>
        );
    }

    return (
        <div style={s.container}>
            <div style={s.card}>
                <div style={s.logo}>📊</div>
                <h1 style={s.title}>Store Admin</h1>
                <p style={s.subtitle}>Managing: <strong>{subdomain}</strong></p>

                {/* Mode tabs */}
                <div style={s.tabs}>
                    <button style={{ ...s.tab, ...(mode === 'owner' ? s.tabActive : {}) }}
                        onClick={() => { setMode('owner'); setError(''); }} type="button">
                        👑 Owner
                    </button>
                    <button style={{ ...s.tab, ...(mode === 'staff' ? s.tabActive : {}) }}
                        onClick={() => { setMode('staff'); setError(''); }} type="button">
                        👤 Staff
                    </button>
                </div>

                {error && <div style={s.errorBox}>{error}</div>}

                {lockedOut && countdown > 0 && (
                    <div style={s.lockout}>
                        <div style={{ fontSize: '13px', color: '#856404', fontWeight: '600' }}>🔒 Account temporarily locked</div>
                        <div style={{ fontSize: '24px', fontWeight: '800', color: '#dc3545', marginTop: '4px', fontFamily: 'monospace' }}>
                            {formatCountdown(countdown)}
                        </div>
                    </div>
                )}

                {mode === 'owner' ? (
                    <form onSubmit={handleOwnerLogin}>
                        <div style={s.inputGroup}>
                            <label style={s.label}>Password</label>
                            <input
                                type="password"
                                ref={passwordRef}
                                value={password}
                                autoComplete="new-password"
                                onChange={(e) => setPassword(e.target.value)}
                                placeholder="Enter store admin password"
                                required autoFocus
                                style={s.input}
                            />
                        </div>
                        <button type="submit" disabled={loading || lockedOut} style={s.button}>
                            {loading ? 'Logging in...' : 'Login as Owner'}
                        </button>
                        <div style={s.footer}>
                            <small>Get this password from your Aapna Estore dashboard → Staff Admin.</small>
                        </div>
                    </form>
                ) : (
                    <div>
                        {companyLogin && (<>
                        <form onSubmit={handleStaffEmailLogin} autoComplete="off">
                            <div style={s.inputGroup}>
                                <label style={s.label}>Company email</label>
                                <input type="email" value={staffEmail} autoComplete="username"
                                    onChange={(e) => setStaffEmail(e.target.value)}
                                    placeholder="you@yourcompany.com" style={s.input} />
                            </div>
                            <div style={s.inputGroup}>
                                <label style={s.label}>Password</label>
                                <input type="password" value={staffPassword} autoComplete="current-password"
                                    onChange={(e) => setStaffPassword(e.target.value)}
                                    placeholder="Password your store owner gave you" style={s.input} />
                            </div>
                            <button type="submit" disabled={staffLoading} style={s.button}>
                                {staffLoading ? 'Signing in...' : 'Sign in'}
                            </button>
                        </form>
                        <div style={{ textAlign: 'center', color: '#999', fontSize: '12px', margin: '18px 0 0' }}>or</div>
                        </>)}
                        <div style={s.googleSection}>
                            <p style={s.googleHint}>
                                {companyLogin ? 'Or sign in' : 'Sign in'} with the Google account your store owner linked to your staff profile.
                            </p>
                            {googleLoading ? (
                                <div style={{ textAlign: 'center', padding: '20px', color: '#666' }}>Verifying...</div>
                            ) : (
                                <div ref={googleBtnRef} style={{ display: 'flex', justifyContent: 'center' }} />
                            )}
                            {!GOOGLE_CLIENT_ID && (
                                <div style={{ ...s.errorBox, marginTop: '12px' }}>
                                    Google Sign-In is not configured for this app yet.
                                </div>
                            )}
                        </div>
                        <div style={s.footer}>
                            <small>Your email must be added to your staff profile by the store owner.</small>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};

const s = {
    container: { minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'linear-gradient(135deg, #006d2f 0%, #004d22 100%)' },
    card: { background: 'white', padding: '40px', borderRadius: '16px', width: '400px', maxWidth: '90%', boxShadow: '0 20px 60px rgba(0,0,0,0.3)' },
    logo: { fontSize: '48px', textAlign: 'center' },
    title: { textAlign: 'center', color: '#1a1a2e', marginTop: '8px', marginBottom: '4px' },
    subtitle: { textAlign: 'center', color: '#666', marginBottom: '16px' },
    tabs: { display: 'flex', gap: '8px', marginBottom: '20px', background: '#f5f5f5', borderRadius: '10px', padding: '4px' },
    tab: { flex: 1, padding: '10px', border: 'none', borderRadius: '8px', cursor: 'pointer', fontSize: '14px', fontWeight: '600', background: 'transparent', color: '#666', transition: 'all 0.2s' },
    tabActive: { background: '#006d2f', color: '#fff', boxShadow: '0 2px 8px rgba(0,109,47,0.3)' },
    inputGroup: { marginBottom: '16px' },
    label: { display: 'block', fontWeight: '600', color: '#333', marginBottom: '4px', fontSize: '14px' },
    input: { width: '100%', padding: '12px', border: '1px solid #ddd', borderRadius: '8px', fontSize: '14px', boxSizing: 'border-box' },
    button: { width: '100%', padding: '14px', background: '#006d2f', color: 'white', border: 'none', borderRadius: '8px', fontSize: '16px', fontWeight: 'bold', cursor: 'pointer', marginTop: '4px' },
    errorBox: { background: '#ffebee', color: '#c62828', padding: '10px', borderRadius: '8px', marginBottom: '16px', textAlign: 'center', fontSize: '13px' },
    lockout: { background: '#fff3cd', border: '1px solid #ffc107', borderRadius: '8px', padding: '12px', textAlign: 'center', marginBottom: '16px' },
    footer: { textAlign: 'center', marginTop: '16px', color: '#999', fontSize: '12px' },
    googleSection: { padding: '16px 0' },
    googleHint: { textAlign: 'center', color: '#555', fontSize: '13px', marginBottom: '20px', lineHeight: '1.5' },
};

export default Login;
