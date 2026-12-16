// Product-wise booking calendar: one row per variant/size, one column per day.
// Blue = rented, amber = buffer (cleaning / transport after a return), purple = under repair. Nothing here changes a booking.
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { storeAdminAPI } from '../services/api';

const IST = 5.5 * 3600000, DAY = 86400000;
const pad = (n) => String(n).padStart(2, '0');
const dayStart = (dn) => dn * DAY - IST;
const dnOf = (ms) => Math.floor((ms + IST) / DAY);
const ymd = (dn) => { const d = new Date(dn * DAY); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; };
const label = (dn) => new Date(dn * DAY).toLocaleDateString('en-IN', { timeZone: 'UTC', day: 'numeric', month: 'short' });
const wd = (dn) => new Date(dn * DAY).toLocaleDateString('en-IN', { timeZone: 'UTC', weekday: 'short' }).slice(0, 2);
const when = (iso) => iso ? new Date(iso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '—';
const card = { background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, padding: 16 };
const input = { padding: '7px 9px', border: '1px solid #cbd5e1', borderRadius: 8, fontSize: 13, background: '#fff' };
const btn = (bg, fg = '#fff') => ({ padding: '7px 12px', borderRadius: 8, border: 'none', background: bg, color: fg, fontSize: 13, fontWeight: 600, cursor: 'pointer' });
const SPAN = 28;

export function dayUse(row, dn) {
    const a = dayStart(dn), b = a + DAY; let booked = 0, buffer = 0, repair = 0;
    for (const x of row.bookings) {
        const s = new Date(x.start).getTime(), e = new Date(x.end).getTime(), be = new Date(x.blockEnd).getTime();
        if (s < b && e > a) booked += x.qty; else if (e < b && be > a) buffer += x.qty;
    }
    for (const x of row.repairs) { if (new Date(x.start).getTime() < b && new Date(x.end).getTime() > a) repair += x.qty; }
    return { booked, buffer, repair };
}

export default function RentalCalendar({ storeId, products }) {
    const [pid, setPid] = useState(''); const [q, setQ] = useState(''); const [page, setPage] = useState(1);
    const [from, setFrom] = useState(() => dnOf(Date.now()));
    const [data, setData] = useState(null); const [err, setErr] = useState(''); const [sel, setSel] = useState(null); const [busy, setBusy] = useState(false);
    const [form, setForm] = useState({ pid: '', key: '', qty: 1, start: '', end: '', reason: '' });
    const load = useCallback(async () => {
        try { setErr(''); setData((await storeAdminAPI.getRentalCalendar(storeId, { productId: pid, q, page: String(page), pageSize: '20', from: new Date(dayStart(from)).toISOString(), days: String(SPAN) })).data); }
        catch (e) { setErr(e.message); setData(null); }
    }, [storeId, pid, q, page, from]);
    useEffect(() => { const t = setTimeout(load, q ? 300 : 0); return () => clearTimeout(t); }, [load]);
    const days = useMemo(() => Array.from({ length: SPAN }, (_, i) => from + i), [from]);
    const rows = (data && data.rows) || [];
    const rk = (r) => r.productId + '|' + r.key;
    // repair form: its own product and option pickers, defaulting to the filter
    const fp = form.pid || pid || (products[0] && products[0].id) || '';
    const fprod = products.find(p => p.id === fp);
    const fopts = (fprod && fprod.options && fprod.options.length) ? fprod.options : [{ key: '', label: 'Whole product' }];
    const fkey = fopts.some(o => o.key === form.key) ? form.key : fopts[0].key;

    const addBlock = async () => {
        setBusy(true); setErr('');
        try {
            if (!form.start || !form.end) throw new Error('Pick the first and last day of the repair.');
            // the server resolves the right pool (own units, or the shared pool) for this option
            await storeAdminAPI.addRentalBlock(storeId, { productId: fp, variantKey: fkey, quantity: Number(form.qty) || 1,
                start: `${form.start}T00:00:00+05:30`, end: new Date(new Date(`${form.end}T00:00:00+05:30`).getTime() + DAY).toISOString(), reason: form.reason });
            setForm(f => ({ ...f, start: '', end: '', reason: '' })); await load();
        } catch (e) { setErr(e.message); }
        setBusy(false);
    };
    const removeBlock = async (id) => { setBusy(true); try { await storeAdminAPI.removeRentalBlock(storeId, id); await load(); } catch (e) { setErr(e.message); } setBusy(false); };

    if (!products.length) return <div style={{ ...card, color: '#64748b' }}>No rentable products yet.</div>;
    const selRow = sel && rows.find(r => rk(r) === sel.k);
    const pages = data ? data.pages : 1;
    return (
        <div data-testid="rental-calendar">
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 12 }}>
                <select style={{ ...input, minWidth: 240 }} value={pid} onChange={e => { setPid(e.target.value); setForm(f => ({ ...f, pid: e.target.value, key: '' })); setPage(1); setSel(null); }} aria-label="Product">
                    <option value="">All products</option>{products.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
                <input style={{ ...input, width: 200 }} placeholder="Search variant or size" value={q} onChange={e => { setQ(e.target.value); setPage(1); }} aria-label="Search" />
                <button style={btn('#e2e8f0', '#334155')} onClick={() => setFrom(f => f - 7)}>‹ Week</button>
                <button style={btn('#e2e8f0', '#334155')} onClick={() => setFrom(dnOf(Date.now()))}>Today</button>
                <button style={btn('#e2e8f0', '#334155')} onClick={() => setFrom(f => f + 7)}>Week ›</button>
                <span style={{ fontSize: 12, color: '#64748b' }}>{label(from)} to {label(from + SPAN - 1)}</span>
            </div>
            <div style={{ ...card, marginBottom: 12 }} data-testid="repair-form">
                <div style={{ fontWeight: 700, marginBottom: 4 }}>Mark under repair</div>
                <div style={{ fontSize: 12, color: '#64748b', marginBottom: 8 }}>Those units can't be booked on these days. If rentals already use them you'll see which ones, and nothing is changed.</div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'end' }}>
                    <label style={{ fontSize: 12 }}>Product<br /><select style={{ ...input, maxWidth: 220 }} value={fp} onChange={e => { setForm({ ...form, pid: e.target.value, key: '' }); setPid(e.target.value); setPage(1); setSel(null); }}>{products.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
                    <label style={{ fontSize: 12 }}>Variant and size<br /><select style={input} value={fkey} onChange={e => setForm({ ...form, key: e.target.value })}>{fopts.map(o => <option key={o.key} value={o.key}>{o.label || 'Whole product'}</option>)}</select></label>
                    <label style={{ fontSize: 12 }}>Units<br /><input style={{ ...input, width: 70 }} type="number" min="1" value={form.qty} onChange={e => setForm({ ...form, qty: e.target.value })} /></label>
                    <label style={{ fontSize: 12 }}>First day<br /><input style={input} type="date" value={form.start} onChange={e => setForm({ ...form, start: e.target.value, end: form.end && form.end < e.target.value ? e.target.value : form.end })} /></label>
                    <label style={{ fontSize: 12 }}>Last day<br /><input style={input} type="date" value={form.end} min={form.start} onChange={e => setForm({ ...form, end: e.target.value })} /></label>
                    <label style={{ fontSize: 12 }}>Reason (optional)<br /><input style={{ ...input, width: 180 }} value={form.reason} maxLength={200} onChange={e => setForm({ ...form, reason: e.target.value })} /></label>
                    <button disabled={busy} style={btn('#6d28d9')} onClick={addBlock}>Mark under repair</button>
                </div>
            </div>
            <div style={{ display: 'flex', gap: 14, fontSize: 12, color: '#475569', marginBottom: 8, flexWrap: 'wrap' }}>
                <span><i style={{ display: 'inline-block', width: 12, height: 12, background: '#93c5fd', borderRadius: 3, verticalAlign: 'middle', marginRight: 4 }} />Rented</span>
                <span><i style={{ display: 'inline-block', width: 12, height: 12, background: '#fcd34d', borderRadius: 3, verticalAlign: 'middle', marginRight: 4 }} />Buffer after return</span>
                <span><i style={{ display: 'inline-block', width: 12, height: 12, background: '#c4b5fd', borderRadius: 3, verticalAlign: 'middle', marginRight: 4 }} />Under repair</span>
                <span>Number in a box = units taken that day, out of your total</span>
            </div>
            {err && <div style={{ color: '#b91c1c', fontSize: 13, marginBottom: 8 }} role="alert">{err}</div>}
            <div style={{ ...card, overflow: 'auto', padding: 0, height: 'calc(100vh - 500px)', minHeight: 320 }} data-testid="cal-scroll">
                <table style={{ borderCollapse: 'collapse', minWidth: 230 + SPAN * 34 }} data-testid="cal-table">
                    <thead><tr><th style={{ position: 'sticky', top: 0, left: 0, zIndex: 3, background: '#f8fafc', textAlign: 'left', padding: 8, fontSize: 12, minWidth: 230 }}>{pid ? ((products.find(p => p.id === pid) || {}).name || '') : 'All products'}</th>
                        {days.map(dn => <th key={dn} style={{ position: 'sticky', top: 0, zIndex: 2, fontSize: 10, color: '#64748b', padding: '4px 0', minWidth: 34, background: dn === dnOf(Date.now()) ? '#ecfdf5' : '#f8fafc', fontWeight: 500 }}>{wd(dn)}<br />{new Date(dn * DAY).getUTCDate()}</th>)}</tr></thead>
                    <tbody>
                        {!data && <tr><td style={{ padding: 12, fontSize: 13 }} colSpan={SPAN + 1}>Loading…</td></tr>}
                        {data && rows.length === 0 && <tr><td style={{ padding: 12, fontSize: 13, color: '#64748b' }} colSpan={SPAN + 1}>Nothing matches.</td></tr>}
                        {rows.map(r => (
                            <tr key={rk(r)}>
                                <td style={{ position: 'sticky', left: 0, zIndex: 1, background: '#fff', padding: 8, fontSize: 12, borderTop: '1px solid #e2e8f0' }}>
                                    <div style={{ fontWeight: 600 }}>{r.productName}{r.label ? ' · ' + r.label : ''}</div>
                                    <div style={{ color: r.units ? '#64748b' : '#b91c1c' }}>{r.units ? `${r.units} unit${r.units > 1 ? 's' : ''}${r.sharedPool ? ' (shared)' : ''}` : 'No units yet'}</div>
                                </td>
                                {days.map(dn => {
                                    const u = dayUse(r, dn); const used = u.booked + u.buffer + u.repair; const full = r.units > 0 && used >= r.units;
                                    const bg = u.repair ? '#c4b5fd' : u.booked ? '#93c5fd' : u.buffer ? '#fcd34d' : 'transparent';
                                    return <td key={dn} data-testid={`calcell-${rk(r)}-${ymd(dn)}`} data-used={used} onClick={() => setSel({ k: rk(r), dn })}
                                        style={{ borderTop: '1px solid #e2e8f0', borderLeft: '1px solid #f1f5f9', textAlign: 'center', fontSize: 11, height: 32, cursor: 'pointer', background: bg, fontWeight: full ? 700 : 400, color: full ? '#7f1d1d' : '#1e293b', outline: sel && sel.k === rk(r) && sel.dn === dn ? '2px solid #0f172a' : 'none' }}>
                                        {used ? `${used}/${r.units || 0}` : ''}</td>;
                                })}
                            </tr>))}
                    </tbody>
                </table>
            </div>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginTop: 10, fontSize: 13 }} data-testid="cal-pager">
                <button disabled={page <= 1} style={btn('#e2e8f0', '#334155')} onClick={() => { setPage(p => p - 1); setSel(null); }}>Previous</button>
                <span>Page {data ? data.page : page} of {pages}{data ? ` · ${data.total} variants` : ''}</span>
                <button disabled={page >= pages} style={btn('#e2e8f0', '#334155')} onClick={() => { setPage(p => p + 1); setSel(null); }}>Next</button>
            </div>
            {selRow && (
                <div style={{ ...card, marginTop: 12 }} data-testid="cal-detail">
                    <div style={{ fontWeight: 700, marginBottom: 6 }}>{selRow.productName}{selRow.label ? ' · ' + selRow.label : ''} on {label(sel.dn)}</div>
                    {selRow.bookings.filter(x => new Date(x.start).getTime() < dayStart(sel.dn) + DAY && new Date(x.blockEnd).getTime() > dayStart(sel.dn)).map(x => (
                        <div key={x.id} style={{ fontSize: 13, padding: '3px 0' }}>{x.no} · {x.customer || 'Customer'} × {x.qty} · {when(x.start)} to {when(x.end)}{new Date(x.blockEnd) > new Date(x.end) ? ` · ready again ${when(x.blockEnd)}` : ''}</div>))}
                    {selRow.repairs.filter(x => new Date(x.start).getTime() < dayStart(sel.dn) + DAY && new Date(x.end).getTime() > dayStart(sel.dn)).map(x => (
                        <div key={'r' + x.id} style={{ fontSize: 13, padding: '3px 0', display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                            <span>Under repair × {x.qty} · {when(x.start)} to {when(x.end)}{x.reason ? ' · ' + x.reason : ''}</span>
                            <button disabled={busy} style={btn('#fff', '#b91c1c')} onClick={() => removeBlock(x.id)}>Back in service</button></div>))}
                    {!selRow.bookings.concat(selRow.repairs).some(x => new Date(x.start).getTime() < dayStart(sel.dn) + DAY && new Date(x.blockEnd || x.end).getTime() > dayStart(sel.dn)) && <div style={{ fontSize: 13, color: '#64748b' }}>Nothing booked this day.</div>}
                </div>)}
        </div>);
}
