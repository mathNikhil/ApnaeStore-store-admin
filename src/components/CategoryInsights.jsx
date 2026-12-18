import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { categoryKey, categoryLabel, categoryIcon, STORE_TYPES, storeTypeKey, PRIMARY_CATEGORY_KEYS } from '../config/categories';
import { progress, pickTarget, windowOf, STATUS_LABEL, todayIST } from '../config/targets';
import API_BASE_URL from '../config/api';

const authHeaders = () => ({ 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('adminToken')}` });
const fmtDay = (d) => d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });

// Dashboard block: which business categories sign up, which of them actually go live,
// and which store types are popular. Click a row to see the tenants / stores behind it.
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
const isLive = (s) => s.status === 'published';
const isDraft = (s) => s.status === 'draft';

const CategoryInsights = ({ tenants, stores }) => {
    const navigate = useNavigate();
    const [hideDemo, setHideDemo] = useState(true);
    const [open, setOpen] = useState(null); // { kind: 'category'|'type', key }
    const [targets, setTargets] = useState([]);
    const [targetErr, setTargetErr] = useState('');
    const [form, setForm] = useState(null);      // { scope, key, existing? }
    const [confirmDel, setConfirmDel] = useState(null);

    const loadTargets = async () => {
        try {
            const r = await fetch(`${API_BASE_URL}/api/admin/targets`, { headers: authHeaders() });
            const j = await r.json();
            if (j.success) { setTargets(j.data); setTargetErr(''); } else setTargetErr(j.error || 'Could not load targets');
        } catch (e) { setTargetErr('Could not load targets'); }
    };
    React.useEffect(() => { loadTargets(); }, []);

    const removeTarget = async (id) => {
        try {
            const r = await fetch(`${API_BASE_URL}/api/admin/targets/${id}`, { method: 'DELETE', headers: authHeaders() });
            const j = await r.json();
            if (!j.success) setTargetErr(j.error || 'Could not delete'); else { setConfirmDel(null); loadTargets(); }
        } catch (e) { setTargetErr('Could not delete'); }
    };

    const data = useMemo(() => {
        const ts = tenants.filter(t => !(hideDemo && t.is_demo));
        const ids = new Set(ts.map(t => t.id));
        const ss = stores.filter(s => ids.has(s.tenant_id));
        const byTenant = new Map();
        ss.forEach(s => { if (!byTenant.has(s.tenant_id)) byTenant.set(s.tenant_id, []); byTenant.get(s.tenant_id).push(s); });

        const cats = new Map();
        ts.forEach(t => {
            const k = categoryKey(t.business_type);
            if (!cats.has(k)) cats.set(k, { key: k, tenants: [], live: 0, draftOnly: 0, none: 0 });
            const c = cats.get(k); const mine = byTenant.get(t.id) || [];
            c.tenants.push({ ...t, stores: mine });
            if (mine.some(isLive)) c.live++; else if (mine.length) c.draftOnly++; else c.none++;
        });
        const catRows = [...cats.values()].sort((a, b) => b.tenants.length - a.tenants.length);

        const types = new Map(Object.keys(STORE_TYPES).map(k => [k, { key: k, stores: [], live: 0, draft: 0 }]));
        const tName = new Map(ts.map(t => [t.id, t]));
        ss.forEach(s => {
            const k = storeTypeKey(s.store_type);
            const r = types.get(k); r.stores.push({ ...s, owner: tName.get(s.tenant_id) });
            if (isLive(s)) r.live++; else if (isDraft(s)) r.draft++;
        });
        const typeRows = [...types.values()].sort((a, b) => b.stores.length - a.stores.length);
        const catItems = new Map(catRows.map(c => [c.key, c.tenants.map(t => ({ created_at: t.created_at, live: t.stores.some(isLive) }))]));
        const typeItems = new Map(typeRows.map(t => [t.key, t.stores.map(st => ({ created_at: st.created_at, live: isLive(st) }))]));
        return { catRows, typeRows, tenantTotal: ts.length, storeTotal: ss.length, catItems, typeItems };
    }, [tenants, stores, hideDemo]);

    const itemsFor = (t) => (t.scope === 'category' ? data.catItems.get(t.key) : data.typeItems.get(t.key)) || [];
    const progOf = (t) => progress(t, itemsFor(t));
    const targetsFor = (scope, key) => targets.filter(t => t.scope === scope && t.key === key);
    const nameOf = (t) => (t.scope === 'category' ? `${categoryIcon(t.key)} ${categoryLabel(t.key)}` : `${(STORE_TYPES[t.key] || ['', ''])[1]} ${(STORE_TYPES[t.key] || [t.key])[0]}`);

    const TargetCell = ({ scope, k }) => {
        const t = pickTarget(targetsFor(scope, k));
        if (!t) return <button style={S.setBtn} onClick={(e) => { e.stopPropagation(); setForm({ scope, key: k }); }}>＋ Set</button>;
        const p = progOf(t); const [lab, fg, bg] = STATUS_LABEL[p.status];
        return (
            <div onClick={(e) => { e.stopPropagation(); setForm({ scope, key: k, existing: t }); }} style={{ cursor: 'pointer' }} title="Click to edit this target">
                <div style={{ fontSize: 12 }}><b>{p.mainActual}/{p.mainTarget}</b> {t.live_target ? 'live' : 'sign-ups'}</div>
                <span style={{ ...S.badge, color: fg, background: bg }}>{lab}</span>
            </div>
        );
    };

    const openCat = open?.kind === 'category' ? data.catRows.find(c => c.key === open.key) : null;
    const openType = open?.kind === 'type' ? data.typeRows.find(c => c.key === open.key) : null;
    const maxCat = Math.max(1, ...data.catRows.map(c => c.tenants.length));
    const maxType = Math.max(1, ...data.typeRows.map(c => c.stores.length));

    return (
        <div style={S.wrap}>
            <div style={S.head}>
                <div>
                    <h3 style={{ margin: 0 }}>🏷️ Categories and store types</h3>
                    <div style={S.sub}>Click a row to see who is behind the number.</div>
                </div>
                <label style={S.chk}><input type="checkbox" checked={hideDemo} onChange={e => setHideDemo(e.target.checked)} /> Hide demo tenants</label>
            </div>

            <div style={S.grid}>
                <div style={S.card}>
                    <div style={S.cardTitle}>Tenants by business category <span style={S.muted}>({data.tenantTotal})</span></div>
                    <table style={S.table}>
                        <thead><tr>
                            <th style={S.th}>Category</th><th style={S.thR}>Tenants</th>
                            <th style={S.thR} title="Has at least one published store">Live</th>
                            <th style={S.thR} title="Only draft stores so far">Draft only</th>
                            <th style={S.thR} title="Signed up, no store yet">No store</th>
                            <th style={S.thR} title="Live ÷ tenants. Low = this category needs help">Go-live</th>
                            <th style={S.thR}>🎯 Target</th>
                        </tr></thead>
                        <tbody>
                            {data.catRows.map(c => {
                                const rate = pct(c.live, c.tenants.length);
                                const weak = c.tenants.length >= 3 && rate < 25;
                                return (
                                    <tr key={c.key} style={S.row} onClick={() => setOpen({ kind: 'category', key: c.key })}>
                                        <td style={S.td}>
                                            <div>{categoryIcon(c.key)} {categoryLabel(c.key)}</div>
                                            <div style={S.bar}><div style={{ ...S.barFill, width: pct(c.tenants.length, maxCat) + '%' }} /></div>
                                        </td>
                                        <td style={S.tdR}><b>{c.tenants.length}</b></td>
                                        <td style={S.tdR}>{c.live}</td>
                                        <td style={S.tdR}>{c.draftOnly}</td>
                                        <td style={S.tdR}>{c.none}</td>
                                        <td style={{ ...S.tdR, color: weak ? '#b42318' : rate >= 50 ? '#067647' : '#344054', fontWeight: 700 }}>
                                            {rate}%{weak ? ' ⚠️' : ''}
                                        </td>
                                        <td style={S.tdR}><TargetCell scope="category" k={c.key} /></td>
                                    </tr>
                                );
                            })}
                            {!data.catRows.length && <tr><td style={S.td} colSpan={7}>No tenants yet.</td></tr>}
                        </tbody>
                    </table>
                    <div style={S.note}>⚠️ = 3 or more tenants but fewer than 1 in 4 has gone live. Those categories need help.</div>
                </div>

                <div style={S.card}>
                    <div style={S.cardTitle}>Stores by type <span style={S.muted}>({data.storeTotal})</span></div>
                    <table style={S.table}>
                        <thead><tr>
                            <th style={S.th}>Store type</th><th style={S.thR}>Stores</th><th style={S.thR}>Published</th><th style={S.thR}>Draft</th><th style={S.thR}>🎯 Target</th>
                        </tr></thead>
                        <tbody>
                            {data.typeRows.map(t => (
                                <tr key={t.key} style={S.row} onClick={() => setOpen({ kind: 'type', key: t.key })}>
                                    <td style={S.td}>
                                        <div>{STORE_TYPES[t.key][1]} {STORE_TYPES[t.key][0]}</div>
                                        <div style={S.bar}><div style={{ ...S.barFill, background: '#2ed573', width: pct(t.stores.length, maxType) + '%' }} /></div>
                                    </td>
                                    <td style={S.tdR}><b>{t.stores.length}</b></td>
                                    <td style={S.tdR}>{t.live}</td>
                                    <td style={S.tdR}>{t.draft}</td>
                                    <td style={S.tdR}><TargetCell scope="store_type" k={t.key} /></td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                    <div style={S.note}>Counts include draft and published stores. Deleted stores are not counted.</div>
                </div>
            </div>

            <div style={S.tpanel}>
                <div style={S.cardTitle}>🎯 Targets <span style={S.muted}>(click "＋ Set" on any row above, or add one here)</span>
                    <button style={{ ...S.setBtn, marginLeft: 10 }} onClick={() => setForm({ scope: 'category', key: '' })}>＋ New target</button>
                </div>
                {targetErr && <div style={{ color: '#b42318', fontSize: 13, margin: '6px 0' }}>{targetErr}</div>}
                {!targets.length && !targetErr && <div style={S.note}>No targets yet. Set one to see progress here.</div>}
                <div style={S.tgrid}>
                    {targets.map(t => {
                        const p = progOf(t); const [lab, fg, bg] = STATUS_LABEL[p.status]; const w = windowOf(t);
                        const bar = (label, actual, target) => target ? (
                            <div style={{ marginTop: 8 }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}><span>{label}</span><b>{actual} / {target}</b></div>
                                <div style={S.bar}><div style={{ ...S.barFill, background: actual >= target ? '#2ed573' : '#667eea', width: Math.min(100, pct(actual, target)) + '%' }} /></div>
                            </div>) : null;
                        return (
                            <div key={t.id} style={S.tcard}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                                    <b>{nameOf(t)}</b>
                                    <span style={{ ...S.badge, color: fg, background: bg }}>{lab}</span>
                                </div>
                                <div style={S.muted}>{fmtDay(w.start)} → {fmtDay(new Date(w.end.getTime() - 1))} · {t.days} days{p.status === 'on_track' || p.status === 'behind' ? ` · ${p.daysLeft} left` : ''}</div>
                                {bar('Sign-ups', p.signups, t.signup_target)}
                                {bar('Went live', p.live, t.live_target)}
                                {t.note && <div style={{ ...S.muted, marginTop: 6 }}>📝 {t.note}</div>}
                                <div style={{ marginTop: 10, display: 'flex', gap: 8 }}>
                                    <button style={S.smallBtn} onClick={() => setForm({ scope: t.scope, key: t.key, existing: t })}>Edit</button>
                                    {confirmDel === t.id ? (<>
                                        <span style={{ fontSize: 12, alignSelf: 'center' }}>Delete this target?</span>
                                        <button style={{ ...S.smallBtn, color: '#b42318' }} onClick={() => removeTarget(t.id)}>Yes</button>
                                        <button style={S.smallBtn} onClick={() => setConfirmDel(null)}>No</button>
                                    </>) : <button style={S.smallBtn} onClick={() => setConfirmDel(t.id)}>Delete</button>}
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>

            {form && <TargetForm init={form} onClose={() => setForm(null)} onSaved={() => { setForm(null); loadTargets(); }} />}

            {(openCat || openType) && (
                <div style={S.overlay} onClick={(e) => e.target === e.currentTarget && setOpen(null)}>
                    <div style={S.modal}>
                        <div style={S.mHead}>
                            <h3 style={{ margin: 0 }}>
                                {openCat ? `${categoryIcon(openCat.key)} ${categoryLabel(openCat.key)} · ${openCat.tenants.length} tenants`
                                         : `${STORE_TYPES[openType.key][1]} ${STORE_TYPES[openType.key][0]} · ${openType.stores.length} stores`}
                            </h3>
                            <button style={S.x} onClick={() => setOpen(null)}>×</button>
                        </div>
                        <table style={S.table}>
                            {openCat ? (<>
                                <thead><tr><th style={S.th}>Tenant</th><th style={S.th}>Phone</th><th style={S.th}>Joined</th><th style={S.th}>Stores</th></tr></thead>
                                <tbody>{openCat.tenants.map(t => (
                                    <tr key={t.id} style={S.row} onClick={() => navigate(`/tenants/${t.id}`)}>
                                        <td style={S.td}><b>{t.company_name}</b></td>
                                        <td style={S.td}>{t.phone || '—'}</td>
                                        <td style={S.td}>{t.created_at ? new Date(t.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'}</td>
                                        <td style={S.td}>{t.stores.length
                                            ? t.stores.map(s => <span key={s.id} style={S.pill(isLive(s))}>{s.store_name} · {s.status}</span>)
                                            : <span style={S.muted}>No store yet</span>}</td>
                                    </tr>))}</tbody>
                            </>) : (<>
                                <thead><tr><th style={S.th}>Store</th><th style={S.th}>Owner</th><th style={S.th}>Category</th><th style={S.th}>Status</th><th style={S.th}>Created</th></tr></thead>
                                <tbody>{openType.stores.map(s => (
                                    <tr key={s.id} style={S.row} onClick={() => navigate(`/stores/${s.id}`)}>
                                        <td style={S.td}><b>{s.store_name}</b><div style={S.muted}>{s.subdomain}</div></td>
                                        <td style={S.td}>{s.owner?.company_name || s.tenant_name}</td>
                                        <td style={S.td}>{categoryLabel(categoryKey(s.owner?.business_type))}</td>
                                        <td style={S.td}><span style={S.pill(isLive(s))}>{s.status}</span></td>
                                        <td style={S.td}>{s.created_at ? new Date(s.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'}</td>
                                    </tr>))}</tbody>
                            </>)}
                        </table>
                    </div>
                </div>
            )}
        </div>
    );
};

const TargetForm = ({ init, onClose, onSaved }) => {
    const ex = init.existing;
    const [scope, setScope] = useState(init.scope);
    const [key, setKey] = useState(init.key || '');
    const [signup, setSignup] = useState(ex?.signup_target ?? '');
    const [live, setLive] = useState(ex?.live_target ?? '');
    const [start, setStart] = useState(ex?.start_date || todayIST());
    const [days, setDays] = useState(ex?.days ?? 60);
    const [note, setNote] = useState(ex?.note || '');
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState('');
    const keys = scope === 'category' ? PRIMARY_CATEGORY_KEYS : Object.keys(STORE_TYPES);
    const labelOf = (k) => (scope === 'category' ? `${categoryIcon(k)} ${categoryLabel(k)}` : `${STORE_TYPES[k][1]} ${STORE_TYPES[k][0]}`);

    const save = async () => {
        setBusy(true); setErr('');
        try {
            const r = await fetch(`${API_BASE_URL}/api/admin/targets${ex ? '/' + ex.id : ''}`, {
                method: ex ? 'PUT' : 'POST', headers: authHeaders(),
                body: JSON.stringify({ scope, key, signup_target: signup === '' ? null : Number(signup), live_target: live === '' ? null : Number(live), start_date: start, days: Number(days), note }),
            });
            const j = await r.json();
            if (j.success) onSaved(); else setErr(j.error || 'Could not save');
        } catch (e) { setErr('Could not save. Check your connection.'); }
        finally { setBusy(false); }
    };
    const canSave = key && (signup !== '' || live !== '') && Number(days) >= 1 && start && !busy;

    return (
        <div style={S.overlay} onClick={(e) => e.target === e.currentTarget && onClose()}>
            <div style={{ ...S.modal, maxWidth: 480 }} role="dialog" aria-modal="true">
                <div style={S.mHead}><h3 style={{ margin: 0 }}>🎯 {ex ? 'Edit target' : 'Set a target'}</h3><button style={S.x} onClick={onClose}>×</button></div>
                <div style={S.f}><div style={S.lbl}>For</div>
                    <div style={{ display: 'flex', gap: 8 }}>
                        <select style={S.inp} value={scope} onChange={e => { setScope(e.target.value); setKey(''); }} disabled={!!ex}>
                            <option value="category">Business category</option><option value="store_type">Store type</option>
                        </select>
                        <select style={S.inp} value={key} onChange={e => setKey(e.target.value)} disabled={!!ex}>
                            <option value="">Choose…</option>{keys.map(k => <option key={k} value={k}>{labelOf(k)}</option>)}
                        </select>
                    </div>
                </div>
                <div style={{ display: 'flex', gap: 10 }}>
                    <div style={{ ...S.f, flex: 1 }}><div style={S.lbl}>{scope === 'category' ? 'New sign-ups' : 'New stores created'}</div>
                        <input style={S.inp} type="number" min="1" placeholder="e.g. 20" value={signup} onChange={e => setSignup(e.target.value)} /></div>
                    <div style={{ ...S.f, flex: 1 }}><div style={S.lbl}>Went live (published)</div>
                        <input style={S.inp} type="number" min="1" placeholder="e.g. 10" value={live} onChange={e => setLive(e.target.value)} /></div>
                </div>
                <div style={S.muted}>Fill one or both. "Went live" counts only those from the same period that have a published store now.</div>
                <div style={{ display: 'flex', gap: 10, marginTop: 10 }}>
                    <div style={{ ...S.f, flex: 1 }}><div style={S.lbl}>Start date</div><input style={S.inp} type="date" value={start} onChange={e => setStart(e.target.value)} /></div>
                    <div style={{ ...S.f, flex: 1 }}><div style={S.lbl}>Days</div>
                        <div style={{ display: 'flex', gap: 6 }}>
                            {[30, 60, 90].map(d => <button key={d} type="button" style={{ ...S.smallBtn, background: Number(days) === d ? '#eef0ff' : '#fff' }} onClick={() => setDays(d)}>{d}</button>)}
                            <input style={{ ...S.inp, width: 70 }} type="number" min="1" max="730" value={days} onChange={e => setDays(e.target.value)} />
                        </div>
                    </div>
                </div>
                <div style={S.f}><div style={S.lbl}>Note (optional)</div><input style={S.inp} maxLength={200} value={note} onChange={e => setNote(e.target.value)} placeholder="Why this target?" /></div>
                {err && <div style={{ color: '#b42318', fontSize: 13, margin: '8px 0' }}>{err}</div>}
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 12 }}>
                    <button style={S.smallBtn} onClick={onClose}>Cancel</button>
                    <button style={{ ...S.primary, opacity: canSave ? 1 : 0.5 }} disabled={!canSave} onClick={save}>{busy ? 'Saving…' : 'Save target'}</button>
                </div>
            </div>
        </div>
    );
};

const S = {
    wrap: { background: 'white', padding: 24, borderRadius: 16, boxShadow: '0 2px 12px rgba(0,0,0,0.06)', marginBottom: 30 },
    head: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
    sub: { color: '#8e9eab', fontSize: 13, marginTop: 2 },
    chk: { fontSize: 13, color: '#475467', cursor: 'pointer' },
    grid: { display: 'grid', gridTemplateColumns: '3fr 2.2fr', gap: 18, alignItems: 'start' },
    card: { border: '1px solid #eef0f4', borderRadius: 12, padding: 14 },
    cardTitle: { fontWeight: 700, marginBottom: 8 },
    muted: { color: '#8e9eab', fontSize: 12, fontWeight: 400 },
    table: { width: '100%', borderCollapse: 'collapse', fontSize: 14 },
    th: { textAlign: 'left', padding: '8px 6px', color: '#8e9eab', fontSize: 12, borderBottom: '1px solid #eef0f4' },
    thR: { textAlign: 'right', padding: '8px 6px', color: '#8e9eab', fontSize: 12, borderBottom: '1px solid #eef0f4' },
    row: { cursor: 'pointer' },
    td: { padding: '8px 6px', borderBottom: '1px solid #f4f5f8', verticalAlign: 'top' },
    tdR: { padding: '8px 6px', borderBottom: '1px solid #f4f5f8', textAlign: 'right', verticalAlign: 'top' },
    bar: { height: 5, background: '#eef0f4', borderRadius: 3, marginTop: 5, width: '100%' },
    barFill: { height: 5, background: '#667eea', borderRadius: 3 },
    note: { fontSize: 12, color: '#8e9eab', marginTop: 10 },
    overlay: { position: 'fixed', inset: 0, background: 'rgba(16,24,40,0.55)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 },
    modal: { background: '#fff', borderRadius: 14, padding: 20, width: '100%', maxWidth: 820, maxHeight: '86vh', overflowY: 'auto' },
    mHead: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
    x: { border: 'none', background: 'transparent', fontSize: 26, cursor: 'pointer', color: '#667085' },
    setBtn: { border: '1px dashed #98a2b3', background: '#fff', borderRadius: 8, padding: '3px 10px', fontSize: 12, cursor: 'pointer', color: '#475467' },
    smallBtn: { border: '1px solid #d0d5dd', background: '#fff', borderRadius: 8, padding: '5px 12px', fontSize: 13, cursor: 'pointer' },
    primary: { border: 'none', background: '#667eea', color: '#fff', borderRadius: 8, padding: '8px 16px', fontSize: 14, fontWeight: 600, cursor: 'pointer' },
    badge: { display: 'inline-block', padding: '1px 8px', borderRadius: 999, fontSize: 11, fontWeight: 600 },
    tpanel: { border: '1px solid #eef0f4', borderRadius: 12, padding: 14, marginTop: 18 },
    tgrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 12, marginTop: 8 },
    tcard: { border: '1px solid #eef0f4', borderRadius: 10, padding: 12, background: '#fcfcfd' },
    f: { marginTop: 10 }, lbl: { fontSize: 12, color: '#667085', marginBottom: 4 },
    inp: { width: '100%', padding: '8px 10px', border: '1px solid #d0d5dd', borderRadius: 8, fontSize: 14, boxSizing: 'border-box' },
    pill: (live) => ({ display: 'inline-block', marginRight: 6, marginBottom: 3, padding: '2px 8px', borderRadius: 999, fontSize: 12, background: live ? '#ecfdf3' : '#f2f4f7', color: live ? '#067647' : '#475467' }),
};

export default CategoryInsights;
