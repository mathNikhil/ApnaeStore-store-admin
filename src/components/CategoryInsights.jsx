import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { categoryKey, categoryLabel, categoryIcon, STORE_TYPES, storeTypeKey } from '../config/categories';

// Dashboard block: which business categories sign up, which of them actually go live,
// and which store types are popular. Click a row to see the tenants / stores behind it.
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
const isLive = (s) => s.status === 'published';
const isDraft = (s) => s.status === 'draft';

const CategoryInsights = ({ tenants, stores }) => {
    const navigate = useNavigate();
    const [hideDemo, setHideDemo] = useState(true);
    const [open, setOpen] = useState(null); // { kind: 'category'|'type', key }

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
        return { catRows, typeRows, tenantTotal: ts.length, storeTotal: ss.length };
    }, [tenants, stores, hideDemo]);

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
                                    </tr>
                                );
                            })}
                            {!data.catRows.length && <tr><td style={S.td} colSpan={6}>No tenants yet.</td></tr>}
                        </tbody>
                    </table>
                    <div style={S.note}>⚠️ = 3 or more tenants but fewer than 1 in 4 has gone live. Those categories need help.</div>
                </div>

                <div style={S.card}>
                    <div style={S.cardTitle}>Stores by type <span style={S.muted}>({data.storeTotal})</span></div>
                    <table style={S.table}>
                        <thead><tr>
                            <th style={S.th}>Store type</th><th style={S.thR}>Stores</th><th style={S.thR}>Published</th><th style={S.thR}>Draft</th>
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
                                </tr>
                            ))}
                        </tbody>
                    </table>
                    <div style={S.note}>Counts include draft and published stores. Deleted stores are not counted.</div>
                </div>
            </div>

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

const S = {
    wrap: { background: 'white', padding: 24, borderRadius: 16, boxShadow: '0 2px 12px rgba(0,0,0,0.06)', marginBottom: 30 },
    head: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
    sub: { color: '#8e9eab', fontSize: 13, marginTop: 2 },
    chk: { fontSize: 13, color: '#475467', cursor: 'pointer' },
    grid: { display: 'grid', gridTemplateColumns: '3fr 2fr', gap: 18, alignItems: 'start' },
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
    pill: (live) => ({ display: 'inline-block', marginRight: 6, marginBottom: 3, padding: '2px 8px', borderRadius: 999, fontSize: 12, background: live ? '#ecfdf3' : '#f2f4f7', color: live ? '#067647' : '#475467' }),
};

export default CategoryInsights;
