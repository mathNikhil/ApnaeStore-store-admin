import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import Sidebar from '../components/Sidebar';
import { storeAdminAPI } from '../services/api';
import useStaffAccess from '../hooks/useStaffAccess';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5002';

const ALL_PAGES = [
    { key: 'dashboard',    label: 'Dashboard',       icon: '⊞' },
    { key: 'orders',       label: 'Orders',           icon: '📋' },
    { key: 'customers',    label: 'Customers',        icon: '👤' },
    { key: 'inventory',    label: 'Inventory',        icon: '📦' },
    { key: 'couriers',     label: 'Couriers',         icon: '🚚' },
    { key: 'reports',      label: 'Reports',          icon: '📈' },
    { key: 'staff',        label: 'Staff',            icon: '👥' },
    { key: 'returns',      label: 'Returns',          icon: '↩️' },
    { key: 'coupons',      label: 'Coupons & Promos', icon: '🏷️' },
    { key: 'appointments', label: 'Appointments',     icon: '📅' },
];

const OUTLET_PAGE_KEYS = ['orders', 'reports'];

const Staff = () => {
    const [staff, setStaff] = useState([]);
    const [loading, setLoading] = useState(true);
    const [showForm, setShowForm] = useState(false);
    const [editingId, setEditingId] = useState(null);
    const [saving, setSaving] = useState(false);
    const [uploadingId, setUploadingId] = useState(null);
    const [error, setError] = useState('');
    const [form, setForm] = useState({ name: '', phone: '', premium_percent: '' });
    const photoInputRef = useRef(null);
    const navigate = useNavigate();

    // Portal access modal state
    const [accessModal, setAccessModal] = useState(null); // { member } or null
    const [accessEmail, setAccessEmail] = useState('');
    const [accessLoginEmail, setAccessLoginEmail] = useState('');
    const [accessPassword, setAccessPassword] = useState('');
    const [accessOutlet, setAccessOutlet] = useState('');
    const [outlets, setOutlets] = useState([]);
    const [companyLogin, setCompanyLogin] = useState(false);
    const [loginBusy, setLoginBusy] = useState(false);
    const isOwner = (localStorage.getItem('storeAdminRole') || 'owner') === 'owner';
    const { canEdit } = useStaffAccess('staff');

    useEffect(() => {
        if (!isOwner) return;
        storeAdminAPI.getLoginSettings(localStorage.getItem('currentStoreId'))
            .then(r => setCompanyLogin(!!(r.data && r.data.companyLogin)))
            .catch(() => {});
    }, []);

    const toggleCompanyLogin = async () => {
        const next = !companyLogin;
        if (!next && !window.confirm('Turn off company email login? Staff who sign in with email and password will be signed out and the option disappears from the login screens. Google sign-in stays.')) return;
        setLoginBusy(true);
        try {
            const r = await storeAdminAPI.setLoginSettings(localStorage.getItem('currentStoreId'), next);
            setCompanyLogin(!!r.data.companyLogin);
        } catch (e) { alert(e.message || 'Could not change this setting'); }
        finally { setLoginBusy(false); }
    };
    const [accessPerms, setAccessPerms] = useState({}); // { pageKey: 'view'|'edit'|null }
    const [accessSaving, setAccessSaving] = useState(false);
    const [accessError, setAccessError] = useState('');
    const [savedMsg, setSavedMsg] = useState('');
    const [copiedKey, setCopiedKey] = useState('');
    const [shownPw, setShownPw] = useState(null); // { name, email, password } shown once after save

    const makePassword = () => {
        const L = 'abcdefghjkmnpqrstuvwxyz', U = 'ABCDEFGHJKMNPQRSTUVWXYZ', D = '23456789';
        const pick = (set) => set[crypto.getRandomValues(new Uint32Array(1))[0] % set.length];
        const chars = [pick(U), pick(L), pick(D), pick(D)];
        const all = L + U + D;
        while (chars.length < 10) chars.push(pick(all));
        for (let i = chars.length - 1; i > 0; i--) { const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1); [chars[i], chars[j]] = [chars[j], chars[i]]; }
        return chars.join('');
    };
    const generatePassword = () => {
        const pw = makePassword();
        setAccessPassword(pw);
        try { navigator.clipboard.writeText(pw); } catch (e) { /* ignore */ }
    };

    // One click from the staff card: new password, saved straight away, shown once with copy / WhatsApp buttons.
    // Pages, outlet and emails are left exactly as they are.
    const resetPassword = async (m) => {
        if (!window.confirm(`Create a new password for ${m.name}? The old password stops working and ${m.name} is signed out everywhere.`)) return;
        const pw = makePassword();
        try {
            const d = await storeAdminAPI.saveStaffAccess(storeId(), m.id, { password: pw });
            if (!d.success) { setSavedMsg(''); alert(d.error || 'Could not set a new password'); return; }
            setShownPw({ name: m.name, phone: m.phone || '', email: d.data.login_email || m.login_email, password: pw });
            fetchStaff();
        } catch (e) { alert(e.message || 'Could not set a new password'); }
    };

    const token = () => localStorage.getItem('storeAdminToken');
    const storeId = () => localStorage.getItem('currentStoreId');

    const authHeaders = () => ({
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token()}`,
    });

    useEffect(() => {
        if (!token()) { navigate(`/login${window.location.search}`); return; }
        fetchStaff();
    }, []);

    const fetchStaff = async () => {
        setLoading(true);
        try {
            const r = await fetch(`${API_BASE}/api/store/${storeId()}/admin/staff`, {
                headers: authHeaders(),
            });
            const d = await r.json();
            if (d.success) setStaff(d.data);
        } catch (e) {
            console.error(e);
        } finally {
            setLoading(false);
        }
    };

    const openAdd = () => {
        setForm({ name: '', phone: '', premium_percent: '' });
        setEditingId(null);
        setError('');
        setShowForm(true);
    };

    const openEdit = (member) => {
        setForm({
            name: member.name,
            phone: member.phone || '',
            premium_percent: member.premium_percent != null ? String(member.premium_percent) : '',
        });
        setEditingId(member.id);
        setError('');
        setShowForm(true);
    };

    const handleSave = async (e) => {
        e.preventDefault();
        if (!form.name.trim()) { setError('Name is required'); return; }
        setSaving(true);
        setError('');
        try {
            const body = {
                name: form.name.trim(),
                phone: form.phone.trim() || null,
                premium_percent: parseFloat(form.premium_percent) || 0,
            };
            const url = editingId
                ? `${API_BASE}/api/store/${storeId()}/admin/staff/${editingId}`
                : `${API_BASE}/api/store/${storeId()}/admin/staff`;
            const method = editingId ? 'PATCH' : 'POST';
            const r = await fetch(url, { method, headers: authHeaders(), body: JSON.stringify(body) });
            const d = await r.json();
            if (!d.success) { setError(d.error || 'Failed to save'); return; }
            setShowForm(false);
            fetchStaff();
        } catch (e) {
            setError('Network error');
        } finally {
            setSaving(false);
        }
    };

    const toggleActive = async (member) => {
        if (member.is_active && !window.confirm(`Deactivate ${member.name}? They will not be able to sign in until you reactivate them.`)) return;
        try {
            const r = await fetch(`${API_BASE}/api/store/${storeId()}/admin/staff/${member.id}`, {
                method: 'PATCH',
                headers: authHeaders(),
                body: JSON.stringify({ is_active: !member.is_active }),
            });
            const d = await r.json().catch(() => ({}));
            if (!r.ok || !d.success) alert(d.error || 'Could not change this staff member');
            else setSavedMsg(`${member.name} is now ${d.data && d.data.is_active ? 'active' : 'deactivated'}`);
            setTimeout(() => setSavedMsg(''), 5000);
            fetchStaff();
        } catch (e) { console.error(e); }
    };

    const handlePhotoClick = (id) => {
        setUploadingId(id);
        photoInputRef.current.click();
    };

    const handlePhotoChange = async (e) => {
        const file = e.target.files[0];
        e.target.value = '';
        if (!file || !uploadingId) return;
        const fd = new FormData();
        fd.append('photo', file);
        try {
            const r = await fetch(`${API_BASE}/api/store/${storeId()}/admin/staff/${uploadingId}/photo`, {
                method: 'POST',
                headers: { Authorization: `Bearer ${token()}` },
                body: fd,
            });
            const d = await r.json();
            if (d.success) {
                setStaff(prev => prev.map(m => m.id === uploadingId ? { ...m, avatar_url: d.data.avatar_url } : m));
            } else {
                alert(d.error || 'Upload failed');
            }
        } catch (e) {
            alert('Upload error');
        } finally {
            setUploadingId(null);
        }
    };

    // ── Portal access modal ────────────────────────────────────────────────
    const openAccessModal = (member) => {
        // Parse existing permissions into {pageKey: 'view'|'edit'}
        const existing = {};
        if (Array.isArray(member.permissions)) {
            member.permissions.forEach(p => { existing[p.page] = p.access; });
        }
        setAccessPerms(existing);
        setAccessEmail(member.google_email || '');
        setAccessLoginEmail(member.login_email || '');
        setAccessPassword('');
        setAccessOutlet(member.outlet_id || '');
        setAccessError('');
        storeAdminAPI.getStaffOutlets(storeId())
            .then(r => setOutlets(Array.isArray(r.data) ? r.data : []))
            .catch(() => setOutlets([]));
        setAccessModal({ member });
    };

    const closeAccessModal = () => {
        setAccessModal(null);
        setAccessError('');
    };

    const togglePageAccess = (pageKey) => {
        setAccessPerms(prev => {
            if (prev[pageKey]) {
                // Already enabled — remove it
                const next = { ...prev };
                delete next[pageKey];
                return next;
            }
            return { ...prev, [pageKey]: 'view' };
        });
    };

    const setPageLevel = (pageKey, level) => {
        setAccessPerms(prev => ({ ...prev, [pageKey]: level }));
    };

    const handleOutletChange = (id) => {
        setAccessOutlet(id);
        if (id) {
            // outlet logins can only use Orders and Reports
            setAccessPerms(prev => {
                const next = {};
                OUTLET_PAGE_KEYS.forEach(k => { if (prev[k]) next[k] = prev[k]; });
                return next;
            });
        }
    };

    const handleAccessSave = async () => {
        setAccessError('');
        const permissions = Object.entries(accessPerms).map(([page, access]) => ({ page, access }));
        const emailOk = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
        const hadPassword = !!accessModal.member.has_password && accessModal.member.login_email === accessLoginEmail.trim().toLowerCase();
        const hasCompanyLogin = !!accessLoginEmail.trim() && (accessPassword || hadPassword);
        if (accessEmail.trim() && !emailOk(accessEmail.trim())) { setAccessError('Enter a valid Gmail address.'); return; }
        if (accessLoginEmail.trim() && !emailOk(accessLoginEmail.trim())) { setAccessError('Enter a valid company email.'); return; }
        if (accessLoginEmail.trim() && !hasCompanyLogin) { setAccessError('Set a password for the company email login.'); return; }
        if (accessPassword && accessPassword.length < 8) { setAccessError('Password needs at least 8 characters, with a letter and a number.'); return; }
        if (permissions.length > 0 && !accessEmail.trim() && !hasCompanyLogin) {
            setAccessError('Add a company email with a password, or a Gmail address, so this person can sign in.');
            return;
        }
        setAccessSaving(true);
        try {
            const body = {
                permissions,
                google_email: accessEmail.trim() || null,
                login_email: accessLoginEmail.trim() || null,
                outlet_id: accessOutlet || null,
            };
            if (accessPassword) body.password = accessPassword;
            const d = await storeAdminAPI.saveStaffAccess(storeId(), accessModal.member.id, body);
            if (!d.success) { setAccessError(d.error || 'Failed to save permissions'); return; }
            setStaff(prev => prev.map(m =>
                m.id === accessModal.member.id
                    ? { ...m, permissions: d.data.permissions, google_email: d.data.google_email,
                        login_email: d.data.login_email, outlet_id: d.data.outlet_id,
                        outlet_name: d.data.outlet_name, has_password: d.data.has_password }
                    : m
            ));
            if (accessLoginEmail.trim() && !d.data.login_email) {
                setAccessError('The server did not keep the company email. The backend may be out of date. Nothing was saved.');
                return;
            }
            if (accessPassword) setShownPw({ name: accessModal.member.name, phone: accessModal.member.phone || '', email: d.data.login_email, password: accessPassword });
            setSavedMsg(`Saved: ${accessModal.member.name}${d.data.login_email ? ' · ' + d.data.login_email : ''}${d.data.has_password ? ' · password set' : ''}`);
            setTimeout(() => setSavedMsg(''), 6000);
            closeAccessModal();
            fetchStaff();
        } catch (e) {
            setAccessError(e.message || 'Network error');
        } finally {
            setAccessSaving(false);
        }
    };

    const visiblePages = ALL_PAGES.filter(p => !accessOutlet || OUTLET_PAGE_KEYS.includes(p.key));
    const enabledCount = Object.keys(accessPerms).length;

    if (loading) {
        return (
            <div style={s.container}>
                <Sidebar />
                <div className="main-content" style={s.main}>
                    <div style={s.loading}>Loading staff...</div>
                </div>
            </div>
        );
    }

    return (
        <div style={s.container}>
            <Sidebar />
            <input ref={photoInputRef} type="file" accept="image/*" hidden onChange={handlePhotoChange} />

            <div className="main-content" style={s.main}>
                {/* Header */}
                <div style={s.header}>
                    <div>
                        <h1 style={{ margin: 0 }}>👥 Staff</h1>
                        <p style={{ color: '#8e9eab', margin: '4px 0 0' }}>Manage service staff and their photos</p>
                    </div>
                    {canEdit && <button style={s.addBtn} onClick={openAdd}>+ Add Staff</button>}
                </div>

                {shownPw && (() => {
                    const sub = localStorage.getItem('currentStoreSubdomain') || '';
                    const shop = localStorage.getItem('currentStoreName') || 'the store';
                    const link = sub ? `https://${sub}.aapnaestore.com/staff` : '';
                    const msg = `Hi ${shownPw.name}, here is your login for ${shop}.\n` + (link ? `Sign in: ${link}\n` : '') + `Email: ${shownPw.email}\nPassword: ${shownPw.password}\nPlease keep this to yourself.`;
                    const digits = String(shownPw.phone || '').replace(/\D/g, '');
                    const wa = `https://wa.me/${digits.length === 10 ? '91' + digits : digits}?text=${encodeURIComponent(msg)}`;
                    const copy = (t, key) => { try { navigator.clipboard.writeText(t); setCopiedKey(key); setTimeout(() => setCopiedKey(''), 2000); } catch (e) { /* ignore */ } };
                    const btn = { padding: '9px 14px', borderRadius: 8, border: '1px solid #cfd6dd', background: '#fff', cursor: 'pointer', fontSize: 13, fontWeight: 600 };
                    return (
                        <div data-testid="login-details-modal" style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.55)', zIndex: 2000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
                            <div style={{ background: '#fff', borderRadius: 14, padding: 22, maxWidth: 460, width: '100%', boxShadow: '0 20px 50px rgba(0,0,0,0.3)' }}>
                                <div style={{ fontSize: 17, fontWeight: 800, marginBottom: 4 }}>✓ Login saved for {shownPw.name}</div>
                                <div style={{ fontSize: 12, color: '#8a6d00', marginBottom: 12 }}>The password shows only now. Copy it or send it before you press Done.</div>
                                <div style={{ background: '#f6f8fa', borderRadius: 8, padding: '10px 12px', fontSize: 14, lineHeight: 1.7 }}>
                                    {link && <div><span style={{ color: '#667' }}>Sign in:</span> {link}</div>}
                                    <div><span style={{ color: '#667' }}>Email:</span> {shownPw.email}</div>
                                    <div><span style={{ color: '#667' }}>Password:</span> <code data-testid="shown-password" style={{ background: '#fff', padding: '2px 8px', borderRadius: 4, fontSize: 16, letterSpacing: 1 }}>{shownPw.password}</code></div>
                                </div>
                                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 14 }}>
                                    <button data-testid="copy-login-msg" style={{ ...btn, background: '#1a7f4b', color: '#fff', border: 'none' }} onClick={() => copy(msg, 'msg')}>{copiedKey === 'msg' ? 'Copied ✓' : 'Copy login message'}</button>
                                    {digits.length >= 10 && <a data-testid="wa-send" href={wa} target="_blank" rel="noreferrer" style={{ ...btn, textDecoration: 'none', color: '#1a7f4b' }}>Send on WhatsApp</a>}
                                    <button style={btn} onClick={() => copy(shownPw.password, 'pw')}>{copiedKey === 'pw' ? 'Copied ✓' : 'Copy password only'}</button>
                                </div>
                                <div style={{ textAlign: 'right', marginTop: 16 }}>
                                    <button data-testid="login-details-done" style={{ ...btn, background: '#222', color: '#fff', border: 'none' }} onClick={() => setShownPw(null)}>Done</button>
                                </div>
                            </div>
                        </div>
                    );
                })()}
                {savedMsg && <div style={{ background: '#e8f5ee', color: '#1a3a26', padding: '10px 14px', borderRadius: 8, marginBottom: 12, fontSize: 13, fontWeight: 600 }}>✓ {savedMsg}</div>}
                {isOwner && (
                    <div style={{ background: '#fff', border: '1px solid #e8eaed', borderRadius: 12, padding: '14px 16px', marginBottom: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                        <div style={{ maxWidth: 560 }}>
                            <div style={{ fontWeight: 700, fontSize: 14 }}>Company email login {companyLogin ? '(on)' : '(off)'}</div>
                            <div style={{ fontSize: 12, color: '#8e9eab', marginTop: 3 }}>
                                {companyLogin
                                    ? 'Staff can sign in to the admin panel and the storefront counter with their company email and the password you set. Google sign-in still works.'
                                    : 'Off: staff sign in with Google only. Turn on to let staff use a company email and a password you set.'}
                            </div>
                        </div>
                        <button onClick={toggleCompanyLogin} disabled={loginBusy}
                            style={{ padding: '8px 16px', border: 'none', borderRadius: 8, fontWeight: 700, cursor: 'pointer', background: companyLogin ? '#fdecea' : '#006d2f', color: companyLogin ? '#c62828' : '#fff' }}>
                            {companyLogin ? 'Turn off' : 'Turn on'}
                        </button>
                    </div>
                )}

                {/* Add / Edit form */}
                {showForm && (
                    <div style={s.formCard}>
                        <h3 style={{ margin: '0 0 16px' }}>{editingId ? 'Edit Staff Member' : 'Add Staff Member'}</h3>
                        {error && <p style={s.errTxt}>{error}</p>}
                        <form onSubmit={handleSave} style={s.formGrid}>
                            <div style={s.fg}>
                                <label style={s.label}>Full Name *</label>
                                <input style={s.input} value={form.name}
                                    onChange={e => setForm(p => ({ ...p, name: e.target.value }))}
                                    placeholder="e.g. Priya Sharma" required />
                            </div>
                            <div style={s.fg}>
                                <label style={s.label}>Phone (optional)</label>
                                <input style={s.input} value={form.phone}
                                    onChange={e => setForm(p => ({ ...p, phone: e.target.value }))}
                                    placeholder="+91 98765 43210" />
                            </div>
                            <div style={s.fg}>
                                <label style={s.label}>Premium % (add-on over base price)</label>
                                <input style={s.input} type="number" min="0" max="500" step="1"
                                    value={form.premium_percent}
                                    onChange={e => setForm(p => ({ ...p, premium_percent: e.target.value }))}
                                    placeholder="0" />
                            </div>
                            <div style={{ gridColumn: 'span 3', display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 4 }}>
                                <button type="button" style={s.cancelBtn} onClick={() => setShowForm(false)}>Cancel</button>
                                <button type="submit" style={s.saveBtn} disabled={saving}>
                                    {saving ? 'Saving…' : (editingId ? 'Update' : 'Add')}
                                </button>
                            </div>
                        </form>
                    </div>
                )}

                {/* Staff cards */}
                {staff.length === 0 ? (
                    <div style={s.emptyBox}>
                        <span style={{ fontSize: 40 }}>👤</span>
                        <p style={{ margin: '12px 0 0', color: '#8e9eab' }}>No staff yet. Add your first team member.</p>
                    </div>
                ) : (
                    <div style={s.grid}>
                        {staff.map(m => {
                            const permCount = Array.isArray(m.permissions) ? m.permissions.length : 0;
                            return (
                                <div key={m.id} style={{ ...s.card, opacity: m.is_active ? 1 : 0.55 }}>
                                    {/* Photo */}
                                    <div style={s.photoWrap} onClick={() => m.is_active && handlePhotoClick(m.id)}
                                        title={m.is_active ? 'Click to upload photo' : ''}>
                                        {m.avatar_url ? (
                                            <img src={m.avatar_url} alt={m.name} style={s.photo} />
                                        ) : (
                                            <div style={s.photoPlaceholder}>
                                                <svg width="36" height="36" viewBox="0 0 24 24" fill="none">
                                                    <circle cx="12" cy="8" r="5" fill="#c8d6da" />
                                                    <path d="M3 21c0-5 4-8.5 9-8.5s9 3.5 9 8.5" stroke="#c8d6da" strokeWidth="2" fill="none" strokeLinecap="round" />
                                                </svg>
                                            </div>
                                        )}
                                        {m.is_active && (
                                            <div style={s.cameraOverlay}>
                                                <span style={{ fontSize: 18 }}>📷</span>
                                            </div>
                                        )}
                                    </div>

                                    {/* Info */}
                                    <div style={s.cardBody}>
                                        <p style={s.staffName}>{m.name}</p>
                                        {m.phone && <p style={s.staffSub}>{m.phone}</p>}
                                        {m.premium_percent > 0 && (
                                            <span style={s.premiumBadge}>+{m.premium_percent}% premium</span>
                                        )}
                                        {/* Portal access indicator */}
                                        {permCount > 0 ? (
                                            <div style={s.accessBadge}>
                                                <span style={{ fontSize: 10 }}>🔑</span>
                                                <span>{permCount} page{permCount !== 1 ? 's' : ''} · {m.login_email || m.google_email}{m.outlet_name ? ` · ${m.outlet_name} only` : ''}</span>
                                            </div>
                                        ) : (
                                            <div style={s.noAccessBadge}>
                                                {(m.login_email || m.google_email)
                                                    ? `Login saved (${m.login_email || m.google_email}), but no pages chosen yet. Press 🔑 and pick pages.`
                                                    : 'No portal access'}
                                            </div>
                                        )}
                                    </div>

                                    {/* Actions */}
                                    {canEdit && <div style={s.cardActions}>
                                        <button style={s.editBtn} onClick={() => openEdit(m)}>Edit</button>
                                        {isOwner && <button style={s.accessBtn} onClick={() => openAccessModal(m)} title="Set portal access">🔑</button>}
                                        {isOwner && m.login_email && m.has_password && <button data-testid="reset-pw" onClick={() => resetPassword(m)} title="Create a new password and show it once" style={{ ...s.accessBtn, fontSize: 12, fontWeight: 600 }}>New password</button>}
                                        <button
                                            style={m.is_active ? s.deactivateBtn : s.activateBtn}
                                            onClick={() => toggleActive(m)}>
                                            {m.is_active ? 'Deactivate' : 'Reactivate'}
                                        </button>
                                    </div>}
                                </div>
                            );
                        })}
                    </div>
                )}

                <p style={s.hint}>
                    💡 Photos appear on the booking screen so customers can choose their preferred staff.
                    Accepted: JPG/PNG/WebP, max 2 MB. Images are cropped to 400×400 px.
                </p>
            </div>

            {/* ── Portal Access Modal ──────────────────────────────────── */}
            {accessModal && (
                <div style={s.modalOverlay} onClick={closeAccessModal}>
                    <div style={s.modalBox} onClick={e => e.stopPropagation()}>
                        <div style={s.modalHeader}>
                            <div>
                                <h3 style={{ margin: 0, fontSize: 17 }}>🔑 Portal Access</h3>
                                <p style={{ margin: '3px 0 0', fontSize: 13, color: '#8e9eab' }}>
                                    {accessModal.member.name}
                                </p>
                            </div>
                            <button style={s.modalClose} onClick={closeAccessModal}>✕</button>
                        </div>

                        <div style={s.modalBody}>
                            {/* Company email + password */}
                            {companyLogin && (<div style={{ marginBottom: 20 }}>
                                <label style={s.label}>Company email (sign in with email + password)</label>
                                <input
                                    style={{ ...s.input, marginTop: 6, width: '100%', boxSizing: 'border-box' }}
                                    type="email" autoComplete="off"
                                    placeholder="name@yourcompany.com"
                                    value={accessLoginEmail}
                                    onChange={e => setAccessLoginEmail(e.target.value)}
                                />
                                {accessLoginEmail.trim() && (
                                    <>
                                        <label style={{ ...s.label, display: 'block', marginTop: 10 }}>
                                            {accessModal.member.has_password ? 'New password (leave empty to keep the current one)' : 'Password for this person'}
                                        </label>
                                        <button type="button" onClick={generatePassword} style={{ float: 'right', marginTop: -22, fontSize: 12, padding: '2px 8px', cursor: 'pointer' }}>Generate</button>
                                        <input
                                            style={{ ...s.input, marginTop: 6, width: '100%', boxSizing: 'border-box' }}
                                            type="text" autoComplete="off" spellCheck={false}
                                            placeholder={accessModal.member.has_password ? '•••••••• (password is set)' : 'At least 8 characters, letters and numbers'}
                                            value={accessPassword}
                                            onChange={e => setAccessPassword(e.target.value)}
                                        />
                                        {accessPassword && (
                                            <p data-testid="pw-unsaved" style={{ margin: '6px 0 0', fontSize: 12, color: '#b45309', fontWeight: 600 }}>
                                                Not saved yet. Press Save Access below, then copy it from the box that opens.
                                            </p>
                                        )}
                                    </>
                                )}
                                <p style={{ margin: '5px 0 0', fontSize: 11, color: '#8e9eab' }}>
                                    You set the password and tell it to the person. It is shown once right after you save. We keep only a scrambled copy, so it can't be read back later, including by you. Forgot it? Set a new one here. Setting a new password signs them out everywhere.
                                </p>
                            </div>)}

                            {/* Outlet */}
                            <div style={{ marginBottom: 20 }}>
                                <label style={s.label}>Outlet</label>
                                <select
                                    style={{ ...s.input, marginTop: 6, width: '100%', boxSizing: 'border-box' }}
                                    value={accessOutlet}
                                    onChange={e => handleOutletChange(e.target.value)}
                                >
                                    <option value="">All outlets</option>
                                    {outlets.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
                                </select>
                                <p style={{ margin: '5px 0 0', fontSize: 11, color: '#8e9eab' }}>
                                    {accessOutlet
                                        ? 'This person sees only this outlet’s orders, and can use only Orders and Reports.'
                                        : outlets.length ? 'Pick an outlet to lock this person to it.' : 'No outlets found. Add outlets in your store profile to lock staff to one.'}
                                </p>
                            </div>

                            {/* Gmail */}
                            <div style={{ marginBottom: 20 }}>
                                <label style={s.label}>Gmail address (optional, sign in with Google)</label>
                                <input
                                    style={{ ...s.input, marginTop: 6, width: '100%', boxSizing: 'border-box' }}
                                    type="email"
                                    placeholder="staffname@gmail.com"
                                    value={accessEmail}
                                    onChange={e => setAccessEmail(e.target.value)}
                                />
                                <p style={{ margin: '5px 0 0', fontSize: 11, color: '#8e9eab' }}>
                                    Staff will sign in to the portal using Google with this email.
                                </p>
                            </div>

                            {/* Page permissions */}
                            <div style={{ marginBottom: 16 }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                                    <label style={s.label}>Page Access ({enabledCount} of {visiblePages.length} enabled)</label>
                                    <div style={{ display: 'flex', gap: 6 }}>
                                        <button
                                            style={s.toggleAllBtn}
                                            onClick={() => {
                                                if (enabledCount === visiblePages.length) {
                                                    setAccessPerms({});
                                                } else {
                                                    const all = {};
                                                    visiblePages.forEach(p => { all[p.key] = accessPerms[p.key] || 'view'; });
                                                    setAccessPerms(all);
                                                }
                                            }}
                                        >
                                            {enabledCount === visiblePages.length ? 'Remove all' : 'Select all'}
                                        </button>
                                    </div>
                                </div>

                                <div style={s.pageGrid}>
                                    {visiblePages.map(page => {
                                        const isEnabled = !!accessPerms[page.key];
                                        const level = accessPerms[page.key];
                                        return (
                                            <div
                                                key={page.key}
                                                style={{
                                                    ...s.pageRow,
                                                    background: isEnabled ? '#f0faf4' : '#f8f9fa',
                                                    border: isEnabled ? '1px solid #b2dfcc' : '1px solid #e8eaed',
                                                }}
                                            >
                                                {/* Checkbox + label */}
                                                <label style={s.pageCheckLabel}>
                                                    <input
                                                        type="checkbox"
                                                        checked={isEnabled}
                                                        onChange={() => togglePageAccess(page.key)}
                                                        style={{ accentColor: '#006d2f', width: 15, height: 15, flexShrink: 0 }}
                                                    />
                                                    <span style={{ fontSize: 15 }}>{page.icon}</span>
                                                    <span style={{
                                                        fontSize: 13,
                                                        fontWeight: 600,
                                                        color: isEnabled ? '#1a3a26' : '#8e9eab',
                                                    }}>
                                                        {page.label}
                                                    </span>
                                                </label>

                                                {/* View / Edit toggle — only visible when page is enabled */}
                                                {isEnabled && (
                                                    <div style={s.levelToggle}>
                                                        <button
                                                            style={{
                                                                ...s.levelBtn,
                                                                background: level === 'view' ? '#006d2f' : '#e8f5ee',
                                                                color: level === 'view' ? '#fff' : '#006d2f',
                                                            }}
                                                            onClick={() => setPageLevel(page.key, 'view')}
                                                        >
                                                            👁 View
                                                        </button>
                                                        <button
                                                            style={{
                                                                ...s.levelBtn,
                                                                background: level === 'edit' ? '#006d2f' : '#e8f5ee',
                                                                color: level === 'edit' ? '#fff' : '#006d2f',
                                                            }}
                                                            onClick={() => setPageLevel(page.key, 'edit')}
                                                        >
                                                            ✏️ Edit
                                                        </button>
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>

                        </div>

                        {accessError && <p style={{ ...s.errTxt, margin: '0 20px 10px', fontWeight: 600 }}>{accessError}</p>}
                        {accessPerms.orders === 'view' && (
                            <p data-testid="orders-view-warning" style={{ margin: '0 20px 10px', fontSize: 12, color: '#b45309', fontWeight: 600 }}>
                                Orders is set to View. This person cannot take orders at the storefront counter. Click Edit on the Orders row if they should.
                            </p>
                        )}
                        <div style={s.modalFooter}>
                            {enabledCount === 0 && (
                                <p style={{ fontSize: 12, color: '#e07b00', margin: 0, flex: 1 }}>
                                    ⚠️ No pages selected — saving will revoke all portal access.
                                </p>
                            )}
                            <button style={s.cancelBtn} onClick={closeAccessModal}>Cancel</button>
                            <button
                                style={{ ...s.saveBtn, minWidth: 120 }}
                                onClick={handleAccessSave}
                                disabled={accessSaving}
                            >
                                {accessSaving ? 'Saving…' : '💾 Save Access'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

const s = {
    container: { display: 'flex', minHeight: '100vh', background: '#f0f2f5' },
    main: {
        flex: 1,
        padding: window.innerWidth <= 900 ? '60px 16px 16px' : '30px',
        marginLeft: window.innerWidth <= 900 ? 0 : 260,
    },
    header: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 24 },
    addBtn: { padding: '10px 20px', background: '#2ecc71', color: '#fff', border: 'none', borderRadius: 8, fontWeight: 600, cursor: 'pointer', fontSize: 14 },
    formCard: { background: '#fff', borderRadius: 16, padding: 24, marginBottom: 24, boxShadow: '0 2px 12px rgba(0,0,0,0.06)' },
    formGrid: { display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 16 },
    fg: { display: 'flex', flexDirection: 'column', gap: 4 },
    label: { fontSize: 12, fontWeight: 600, color: '#556067', textTransform: 'uppercase', letterSpacing: '0.4px' },
    input: { padding: '10px 12px', border: '1px solid #e0e3e6', borderRadius: 8, fontSize: 14 },
    saveBtn: { padding: '10px 24px', background: '#667eea', color: '#fff', border: 'none', borderRadius: 8, fontWeight: 600, cursor: 'pointer', fontSize: 14 },
    cancelBtn: { padding: '10px 20px', background: '#f0f2f5', color: '#556067', border: 'none', borderRadius: 8, fontWeight: 600, cursor: 'pointer', fontSize: 14 },
    errTxt: { color: '#e74c3c', fontSize: 13, margin: '0 0 12px', background: '#fdf0ef', borderRadius: 6, padding: '8px 12px' },
    grid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))', gap: 16 },
    card: {
        background: '#fff',
        borderRadius: 16,
        boxShadow: '0 2px 12px rgba(0,0,0,0.06)',
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
    },
    photoWrap: {
        position: 'relative',
        cursor: 'pointer',
        background: '#f7f9fb',
        aspectRatio: '1',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
    },
    photo: { width: '100%', height: '100%', objectFit: 'cover' },
    photoPlaceholder: { display: 'flex', alignItems: 'center', justifyContent: 'center', width: '100%', height: '100%' },
    cameraOverlay: {
        position: 'absolute', bottom: 0, left: 0, right: 0,
        background: 'rgba(0,0,0,0.38)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: '6px 0',
        opacity: 0,
        transition: 'opacity 0.18s',
    },
    cardBody: { padding: '12px 14px 8px', flex: 1 },
    staffName: { margin: 0, fontWeight: 700, fontSize: 15, color: '#191c1e' },
    staffSub: { margin: '2px 0 0', fontSize: 12, color: '#8e9eab' },
    premiumBadge: { display: 'inline-block', marginTop: 6, padding: '2px 10px', background: '#fff3cd', color: '#856404', borderRadius: 20, fontSize: 11, fontWeight: 600 },
    accessBadge: {
        display: 'flex', alignItems: 'center', gap: 5, marginTop: 8,
        padding: '4px 8px', background: '#e8f5ee', borderRadius: 20,
        fontSize: 11, fontWeight: 600, color: '#006d2f',
        overflow: 'hidden',
    },
    noAccessBadge: {
        display: 'inline-block', marginTop: 8,
        padding: '3px 8px', background: '#f0f2f5', borderRadius: 20,
        fontSize: 11, color: '#8e9eab', fontWeight: 600,
    },
    cardActions: { padding: '10px 14px', display: 'flex', flexWrap: 'wrap', gap: 6, borderTop: '1px solid #f0f2f5' },
    editBtn: { flex: 1, padding: '6px 0', background: '#f0f2f5', color: '#556067', border: 'none', borderRadius: 6, fontSize: 12, fontWeight: 600, cursor: 'pointer' },
    accessBtn: { padding: '6px 10px', background: '#e8f5ee', color: '#006d2f', border: 'none', borderRadius: 6, fontSize: 14, cursor: 'pointer', flexShrink: 0 },
    deactivateBtn: { flex: 1, padding: '6px 0', background: '#fdf0ef', color: '#e74c3c', border: 'none', borderRadius: 6, fontSize: 12, fontWeight: 600, cursor: 'pointer' },
    activateBtn: { flex: 1, padding: '6px 0', background: '#eaffed', color: '#2ecc71', border: 'none', borderRadius: 6, fontSize: 12, fontWeight: 600, cursor: 'pointer' },
    emptyBox: { textAlign: 'center', padding: '60px 20px', color: '#556067' },
    loading: { textAlign: 'center', padding: '60px', color: '#666' },
    hint: { marginTop: 24, fontSize: 12, color: '#8e9eab', lineHeight: 1.5 },

    // Modal
    modalOverlay: {
        position: 'fixed', inset: 0,
        background: 'rgba(0,0,0,0.5)',
        zIndex: 2000,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: '16px',
    },
    modalBox: {
        background: '#fff',
        borderRadius: 20,
        width: '100%',
        maxWidth: 540,
        maxHeight: '90vh',
        display: 'flex',
        flexDirection: 'column',
        boxShadow: '0 20px 60px rgba(0,0,0,0.25)',
        overflow: 'hidden',
    },
    modalHeader: {
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '20px 24px 16px',
        borderBottom: '1px solid #f0f2f5',
    },
    modalClose: {
        background: '#f0f2f5', border: 'none', borderRadius: 8,
        width: 32, height: 32, cursor: 'pointer',
        fontSize: 14, fontWeight: 700, color: '#556067',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
    },
    modalBody: {
        flex: 1,
        overflowY: 'auto',
        padding: '20px 24px',
    },
    modalFooter: {
        padding: '14px 24px',
        borderTop: '1px solid #f0f2f5',
        display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 10,
    },
    pageGrid: {
        display: 'flex',
        flexDirection: 'column',
        gap: 6,
    },
    pageRow: {
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '9px 12px',
        borderRadius: 10,
        gap: 10,
        transition: 'all 0.15s',
    },
    pageCheckLabel: {
        display: 'flex', alignItems: 'center', gap: 8,
        cursor: 'pointer', flex: 1, userSelect: 'none',
    },
    levelToggle: {
        display: 'flex', gap: 4, flexShrink: 0,
    },
    levelBtn: {
        padding: '4px 10px',
        border: 'none',
        borderRadius: 6,
        fontSize: 11,
        fontWeight: 600,
        cursor: 'pointer',
        transition: 'all 0.12s',
    },
    toggleAllBtn: {
        padding: '4px 10px',
        background: '#f0f2f5',
        border: 'none',
        borderRadius: 6,
        fontSize: 11,
        fontWeight: 600,
        color: '#556067',
        cursor: 'pointer',
    },
};

// Camera overlay hover via JS (React inline styles can't :hover)
const StyleTag = () => (
    <style>{`
        .staff-card-photo:hover .camera-overlay { opacity: 1 !important; }
    `}</style>
);

export default Staff;
