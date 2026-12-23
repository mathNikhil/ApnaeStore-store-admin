// Rentals: requests to confirm or decline, payments to mark received, and the units (physical items) behind each product.
import React, { useState, useEffect, useCallback } from 'react';
import Sidebar from '../components/Sidebar';
import { storeAdminAPI } from '../services/api';
import RentalCalendar from './RentalCalendar';

const money = (n) => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const when = (iso) => iso ? new Date(iso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '—';
const STATUS = {
    pending: ['Waiting for you', '#b45309', '#fffbeb'], confirmed: ['Confirmed', '#15803d', '#f0fdf4'],
    declined: ['Declined', '#b91c1c', '#fef2f2'], cancelled: ['Withdrawn', '#64748b', '#f1f5f9'], expired: ['Expired', '#64748b', '#f1f5f9'],
    dispatched: ['Dispatched', '#1d4ed8', '#eff6ff'], delivered: ['Delivered', '#1d4ed8', '#eff6ff'], accepted: ['With customer', '#1d4ed8', '#eff6ff'],
    return_requested: ['Return requested', '#b45309', '#fffbeb'], return_in_transit: ['Return on the way', '#b45309', '#fffbeb'],
    returned: ['Returned', '#15803d', '#f0fdf4'], inspection: ['Inspection', '#7c3aed', '#f5f3ff'], closed: ['Closed', '#64748b', '#f1f5f9'],
    refund_initiated: ['Refund initiated', '#b45309', '#fffbeb'], refund_paid: ['Balance transferred', '#15803d', '#f0fdf4'],
};
const LEDGER = { rent: 'Rent (taken from deposit)', advance: 'Advance', deposit: 'Security deposit', balance: 'Balance due from customer', late_fee: 'Late fee', deduction: 'Damage charge', damage: 'Damage charge', refund: 'Deposit refund to customer' };
const Chip = ({ s, overdue }) => overdue ? <span style={{ background: '#fef2f2', color: '#b91c1c', padding: '2px 10px', borderRadius: 12, fontSize: 11, fontWeight: 700 }}>Overdue</span> : <Plain s={s} />;
const Plain = ({ s }) => { const [l, c, bg] = STATUS[s] || [s, '#334155', '#f1f5f9']; return <span style={{ background: bg, color: c, padding: '2px 10px', borderRadius: 12, fontSize: 11, fontWeight: 600, whiteSpace: 'nowrap' }}>{l}</span>; };
const btn = (bg, color = '#fff') => ({ background: bg, color, border: 'none', borderRadius: 8, padding: '8px 14px', fontWeight: 600, fontSize: 13, cursor: 'pointer' });
const card = { background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, padding: 16 };
const input = { padding: '8px 10px', border: '1px solid #cbd5e1', borderRadius: 8, fontSize: 13, boxSizing: 'border-box' };

function Detail({ storeId, id, onClose, onChanged }) {
    const [r, setR] = useState(null); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
    const [declining, setDeclining] = useState(false); const [reason, setReason] = useState('');
    const [tracking, setTracking] = useState(''); const [waive, setWaive] = useState(false); const [dmg, setDmg] = useState(''); const [late, setLate] = useState(null); const [note, setNote] = useState(''); const [forceAsk, setForceAsk] = useState(false);
    const [xfer, setXfer] = useState(false); const [xref, setXref] = useState('');
    const [recv, setRecv] = useState(null); const [method, setMethod] = useState('upi'); const [ref, setRef] = useState('');
    const load = useCallback(async () => { try { setR((await storeAdminAPI.getRental(storeId, id)).data); } catch (e) { setErr(e.message); } }, [storeId, id]);
    useEffect(() => { load(); }, [load]);
    const act = async (fn) => { setBusy(true); setErr(''); try { await fn(); await load(); onChanged(); } catch (e) { setErr(e.message); if (e.code === 'PAYMENT_PENDING' && r && r.status === 'confirmed') setForceAsk(true); } setBusy(false); };
    const go = (action, body) => act(() => storeAdminAPI.rentalAction(storeId, id, action, body));
    if (!r) return <div style={{ ...card, marginTop: 16 }}>{err || 'Loading…'}</div>;
    const due = (r.ledger || []).filter(l => l.status === 'pending').reduce((a, l) => a + Number(l.amount), 0);
    return (
        <div style={{ ...card }} data-testid="rental-detail">
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                <div><div style={{ fontWeight: 700, fontSize: 16 }}>{r.booking_no} · {r.product_name} × {r.quantity}</div>
                    <div style={{ color: '#64748b', fontSize: 13, marginTop: 2 }}>{r.customer_name || 'Customer'} · {r.customer_phone}</div></div>
                <div style={{ textAlign: 'right' }}><Chip s={r.status} overdue={r.is_overdue} /><div><button onClick={onClose} style={{ background: 'none', border: 'none', color: '#64748b', cursor: 'pointer', marginTop: 6 }}>Close</button></div>
                    {!['pending', 'declined', 'expired', 'cancelled'].includes(r.status) && (
                        <div style={{ display: 'flex', gap: 6, marginTop: 6, justifyContent: 'flex-end' }}>
                            <button style={btn('#e2e8f0', '#334155')} data-testid="rental-print-a4" onClick={() => window.open(`/rentals/${r.id}/bill`, '_blank')}>Print invoice</button>
                            <button style={btn('#e2e8f0', '#334155')} data-testid="rental-print-thermal" onClick={() => window.open(`/rentals/${r.id}/thermal`, '_blank')}>Thermal bill</button>
                        </div>)}</div>
            </div>
            <div style={{ marginTop: 12, fontSize: 14 }}>
                <div>{when(r.requested_start)} to {when(r.requested_end)}</div>
                <div style={{ color: '#475569' }}>{r.breakdown && (r.breakdown.text || r.breakdown.breakdownText || '')}</div>
                <div style={{ marginTop: 6 }}>Rent {money(r.rental_amount)} · Deposit {money(r.deposit_amount)}</div>
                {r.customer_note && <div style={{ marginTop: 6, background: '#f8fafc', padding: 8, borderRadius: 8 }}>Customer note: {r.customer_note}</div>}
                {r.decline_reason && <div style={{ marginTop: 6, color: '#b91c1c' }}>Declined: {r.decline_reason}</div>}
                {r.status === 'pending' && r.expires_at && <div style={{ marginTop: 6, color: '#b45309', fontSize: 13 }}>Answer by {when(r.expires_at)} or it expires. Nothing is held for this customer until you confirm.</div>}
            </div>
            {err && <div style={{ marginTop: 10, color: '#b91c1c', fontSize: 13 }} role="alert">{err}</div>}
            {r.status === 'pending' && !declining && (
                <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
                    <button disabled={busy} style={btn('#006d2f')} onClick={() => act(() => storeAdminAPI.confirmRental(storeId, id))}>Confirm and reserve</button>
                    <button disabled={busy} style={btn('#fff', '#b91c1c')} onClick={() => setDeclining(true)}>Decline…</button>
                </div>)}
            {r.status === 'pending' && declining && (
                <div style={{ marginTop: 14 }}>
                    <input style={{ ...input, width: '100%' }} placeholder="Reason the customer will see (required)" value={reason} onChange={e => setReason(e.target.value)} />
                    <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                        <button disabled={busy || !reason.trim()} style={btn('#b91c1c')} onClick={() => act(async () => { await storeAdminAPI.declineRental(storeId, id, reason.trim()); setDeclining(false); })}>Decline request</button>
                        <button style={btn('#e2e8f0', '#334155')} onClick={() => setDeclining(false)}>Back</button>
                    </div>
                </div>)}
            {r.is_overdue && <div style={{ marginTop: 10, background: '#fef2f2', color: '#b91c1c', padding: 8, borderRadius: 8, fontSize: 13 }}>Overdue for {r.late_days_so_far} day(s) so far. Late fee {money(r.late_fee_per_day * r.quantity)} per day.</div>}
            {r.status === 'confirmed' && (<div style={{ marginTop: 14 }}>
                <input style={{ ...input, width: 220 }} placeholder="Tracking / vehicle no. (optional)" value={tracking} onChange={e => setTracking(e.target.value)} />{' '}
                <button disabled={busy} style={btn('#006d2f')} onClick={() => go('dispatch', { tracking })}>Dispatch</button>{' '}
                <button disabled={busy} style={btn('#fff', '#006d2f')} title="Walk-in store: the customer collected it. The rental period starts now." onClick={() => go('delivered')}>Handed over (walk-in)</button>
                {forceAsk && <div style={{ marginTop: 8, fontSize: 13, color: '#b45309' }}>The deposit is not marked received yet. <button style={btn('#b45309')} onClick={() => go('dispatch', { tracking, force: true })}>Dispatch anyway</button></div>}
            </div>)}
            {r.status === 'dispatched' && <div style={{ marginTop: 14 }}><button disabled={busy} style={btn('#006d2f')} onClick={() => go('delivered')}>Mark delivered (rental period starts now)</button></div>}
            {r.status === 'delivered' && <div style={{ marginTop: 14, fontSize: 13 }}>Waiting for the customer to confirm. It is accepted automatically if they do not. <button disabled={busy} style={btn('#fff', '#006d2f')} onClick={() => go('accept')}>Customer confirmed</button></div>}
            {r.status === 'return_requested' && (<div style={{ marginTop: 14, fontSize: 13 }}>
                <div>Return requested at {when(r.return_requested_at)} · by {r.return_mode}</div>
                <div style={{ marginTop: 8, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                    {r.return_mode === 'courier' && <button disabled={busy} style={btn('#fff', '#1d4ed8')} onClick={() => go('return-transit', { tracking })}>Customer handed to courier</button>}
                    <label><input type="checkbox" checked={waive} onChange={e => setWaive(e.target.checked)} /> Waive late fee (our pickup was late)</label>
                    <button disabled={busy} style={btn('#006d2f')} onClick={() => go('returned', { waiveLate: waive })}>Item is back with us</button>
                </div></div>)}
            {r.status === 'return_in_transit' && <div style={{ marginTop: 14, fontSize: 13 }}>Courier: {r.tracking_back || 'no tracking given'}. <label><input type="checkbox" checked={waive} onChange={e => setWaive(e.target.checked)} /> Waive late fee</label> <button disabled={busy} style={btn('#006d2f')} onClick={() => go('returned', { waiveLate: waive })}>Item is back with us</button></div>}
            {r.status === 'returned' && <div style={{ marginTop: 14 }}>Late fee so far: {money(r.late_fee_amount)} ({r.late_days} day). <button disabled={busy} style={btn('#7c3aed')} onClick={() => go('inspect')}>Start inspection</button></div>}
            {r.status === 'inspection' && (<div style={{ marginTop: 14 }}>
                <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 6 }}>Finish inspection</div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <label style={{ fontSize: 13 }}>Late fee<br /><input style={{ ...input, width: 110 }} type="number" min="0" value={late == null ? r.late_fee_amount : late} onChange={e => setLate(e.target.value)} /></label>
                    <label style={{ fontSize: 13 }}>Damage charge<br /><input style={{ ...input, width: 110 }} type="number" min="0" value={dmg} onChange={e => setDmg(e.target.value)} /></label>
                    <label style={{ fontSize: 13, flex: 1, minWidth: 180 }}>Note (needed if damaged)<br /><input style={{ ...input, width: '100%' }} value={note} onChange={e => setNote(e.target.value)} /></label>
                </div>
                <div style={{ fontSize: 12, color: '#64748b', margin: '6px 0' }}>Rent (with GST) was taken from the deposit first. Late fee and damage come off it too. The rest is refunded. If they are more than the deposit, the customer owes the difference.</div>
                <button disabled={busy} style={btn('#006d2f')} onClick={() => go('settle', { damageAmount: Number(dmg) || 0, lateFeeAmount: late == null ? undefined : Number(late), note })}>Finish and calculate refund</button>
            </div>)}
            {['refund_initiated', 'refund_paid', 'closed'].includes(r.status) && r.refund_details && (() => { const d = r.refund_details; const refund = (r.ledger || []).filter(l => l.kind === 'refund').reduce((a, l) => a + Number(l.amount), 0); return (
                <div style={{ marginTop: 14, background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 10, padding: 12, fontSize: 13 }} data-testid="refund-details">
                    <div style={{ fontWeight: 700, marginBottom: 6 }}>Send {money(refund)} to the customer</div>
                    {d.method === 'upi'
                        ? <div>UPI ID: <b>{d.upiId}</b></div>
                        : <div style={{ lineHeight: 1.7 }}>Account holder: <b>{d.accountHolder}</b><br />Bank: <b>{d.bankName}</b><br />Account number: <b>{d.accountNumber}</b><br />IFSC: <b>{d.ifsc}</b></div>}
                    <div style={{ color: '#64748b', fontSize: 12, marginTop: 6 }}>Shared by the customer {when(d.submitted_at)}.</div>
                </div>); })()}
            {r.status === 'refund_initiated' && (<div style={{ marginTop: 14 }}>
                {!r.refund_details && (r.ledger || []).some(l => l.kind === 'refund') && <div style={{ fontSize: 13, color: '#b45309', marginBottom: 8 }}>Waiting for the customer to share where to send the balance.</div>}
                {!xfer
                    ? <button disabled={busy} style={btn('#006d2f')} onClick={() => setXfer(true)}>Transfer done</button>
                    : <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                        <select style={input} value={method} onChange={e => setMethod(e.target.value)}><option value="upi">UPI</option><option value="bank">Bank transfer</option><option value="cash">Cash</option></select>
                        <input style={{ ...input, width: 190 }} placeholder="UTR / reference (optional)" value={xref} onChange={e => setXref(e.target.value)} />
                        <button disabled={busy} style={btn('#006d2f')} onClick={() => act(async () => { await storeAdminAPI.rentalAction(storeId, id, 'refund-paid', { method, reference: xref }); setXfer(false); setXref(''); })}>Confirm transfer done</button>
                        <button style={btn('#e2e8f0', '#334155')} onClick={() => setXfer(false)}>Back</button></div>}
            </div>)}
            {r.status === 'refund_paid' && <div style={{ marginTop: 14, fontSize: 13 }}>Closes by itself after a few days. <button disabled={busy} style={btn('#fff', '#334155')} onClick={() => go('close')}>Close now</button></div>}
            {(r.ledger || []).length > 0 && (
                <div style={{ marginTop: 16 }}>
                    <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 6 }}>Payments {due > 0 && <span style={{ color: '#b45309', fontWeight: 600 }}>· {money(due)} still to receive</span>}</div>
                    {r.ledger.map(l => (
                        <div key={l.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 0', borderTop: '1px solid #f1f5f9', fontSize: 13, gap: 8, flexWrap: 'wrap' }}>
                            <span>{LEDGER[l.kind] || l.kind} · {money(l.amount)}</span>
                            {l.status === 'received'
                                ? <span style={{ color: '#15803d' }}>Received{l.method ? ' via ' + l.method : ''}{l.reference ? ' · ' + l.reference : ''}</span>
                                : l.kind === 'refund'
                                    ? <span style={{ color: '#b45309' }}>Refund initiated</span>
                                : recv === l.id
                                    ? <span style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                                        <select style={input} value={method} onChange={e => setMethod(e.target.value)}><option value="upi">UPI</option><option value="cash">Cash</option><option value="bank">Bank transfer</option><option value="card">Card</option></select>
                                        <input style={{ ...input, width: 140 }} placeholder="Reference (optional)" value={ref} onChange={e => setRef(e.target.value)} />
                                        <button disabled={busy} style={btn('#006d2f')} onClick={() => act(async () => { await storeAdminAPI.receiveRentalLedger(storeId, id, l.id, { method, reference: ref }); setRecv(null); setRef(''); })}>Save</button>
                                    </span>
                                    : <button style={btn('#fff', '#006d2f')} onClick={() => setRecv(l.id)}>Mark received</button>}
                        </div>))}
                </div>)}
            {r.linked_order_id && <div style={{ marginTop: 12, fontSize: 13 }}>Linked purchase order: #{r.linked_order_id} (see Orders)</div>}
            <div style={{ marginTop: 16 }} data-testid="rental-history">
                <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 6 }}>History</div>
                {(r.events || []).map(e => <div key={e.id} style={{ fontSize: 12, color: '#475569', padding: '4px 0', borderTop: '1px solid #f1f5f9' }}>{when(e.created_at)} · {e.from_status === e.to_status ? e.to_status : (e.from_status || 'new') + ' → ' + e.to_status}{e.note ? ' · ' + e.note : ''} ({e.actor_type})</div>)}
            </div>
        </div>);
}

const FLAG = { ok: ['In stock', '#15803d', '#f0fdf4'], low: ['Running low', '#b45309', '#fffbeb'], booked: ['All out now', '#b45309', '#fffbeb'], none: ['No units', '#b91c1c', '#fef2f2'] };

// Stock table for rentable products: one row per variant and size, like the Inventory table.
function Stock({ storeId }) {
    const [data, setData] = useState(null); const [err, setErr] = useState(''); const [q, setQ] = useState(''); const [filter, setFilter] = useState('all'); const [page, setPage] = useState(1);
    const [add, setAdd] = useState({}); const [busy, setBusy] = useState('');
    const load = useCallback(async () => {
        try { setErr(''); setData((await storeAdminAPI.getRentalStock(storeId, { q, filter, page, limit: 50 })).data); } catch (e) { setErr(e.message); }
    }, [storeId, q, filter, page]);
    useEffect(() => { const t = setTimeout(load, q ? 300 : 0); return () => clearTimeout(t); }, [load]);
    const rk = (r) => r.productId + '|' + r.key;
    const addUnits = async (r) => {
        const n = Math.floor(Number(add[rk(r)])); if (!n || n < 1) return;
        setBusy(rk(r)); setErr('');
        try { let left = n; while (left > 0) { const c = Math.min(left, 500); await storeAdminAPI.addRentalUnits(storeId, { productId: r.productId, count: c, variantKey: r.key }); left -= c; } setAdd(a => ({ ...a, [rk(r)]: '' })); await load(); }
        catch (e) { setErr(e.message); } finally { setBusy(''); }
    };
    const saveTh = async (r, which, value) => {
        const body = { productId: r.productId, buy: r.buyThreshold, rent: r.rentThreshold }; body[which] = value === '' ? null : Math.max(0, Math.floor(Number(value)));
        if (body[which] === (which === 'buy' ? r.buyThreshold : r.rentThreshold)) return;
        try { await storeAdminAPI.setRentalThresholds(storeId, body); await load(); } catch (e) { setErr(e.message); }
    };
    const sm = data && data.summary; const th = { textAlign: 'left', padding: '10px 12px', fontSize: 12, color: '#64748b', fontWeight: 600, whiteSpace: 'nowrap', borderBottom: '1px solid #e2e8f0' }; const td = { padding: '10px 12px', fontSize: 13, borderBottom: '1px solid #f1f5f9', verticalAlign: 'middle' };
    const pages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;
    return (
        <div>
            <div style={{ ...card, marginBottom: 14, color: '#475569', fontSize: 13 }}>
                Stock for renting is kept separately from stock for selling. "Free now" is units you own minus units out with customers right now. Customers see only a status; the exact number appears once it falls to your alert level.
                {sm && <div style={{ marginTop: 8, display: 'flex', gap: 14, flexWrap: 'wrap', fontWeight: 600 }}>
                    <span>{sm.products} products</span><span>{sm.rows} sizes</span>
                    <span style={{ color: '#b91c1c' }}>{sm.none} with no units</span><span style={{ color: '#b45309' }}>{sm.low + sm.booked} running low or all out</span></div>}
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
                <input style={{ ...input, width: 240 }} placeholder="Search product or size" value={q} onChange={e => { setQ(e.target.value); setPage(1); }} aria-label="Search" />
                {[['all', 'All'], ['attention', 'Needs attention'], ['low', 'Running low'], ['none', 'No units']].map(([k, l]) =>
                    <button key={k} onClick={() => { setFilter(k); setPage(1); }} style={{ ...btn(filter === k ? '#0f172a' : '#fff', filter === k ? '#fff' : '#334155'), border: '1px solid #e2e8f0' }}>{l}</button>)}
            </div>
            {err && <div style={{ color: '#b91c1c', fontSize: 13, marginBottom: 8 }} role="alert">{err}</div>}
            <div style={{ ...card, padding: 0, overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 980 }} data-testid="rental-stock-table">
                    <thead><tr>{['Product', 'Variant and size', 'Total units', 'Out now', 'Booked later', 'Free now', 'Alert at (rent)', 'Alert at (buy)', 'Status', 'Add units'].map(h => <th key={h} style={th}>{h}</th>)}</tr></thead>
                    <tbody>
                        {!data && <tr><td style={td} colSpan={10}>Loading…</td></tr>}
                        {data && data.rows.length === 0 && <tr><td style={{ ...td, color: '#64748b' }} colSpan={10}>{sm && sm.rows === 0 ? 'No product is set to Rent or Both yet.' : 'Nothing matches.'}</td></tr>}
                        {data && data.rows.map(r => { const f = FLAG[r.flag]; return (
                            <tr key={rk(r)}>
                                <td style={{ ...td, fontWeight: 600 }}>{r.name}<div style={{ fontSize: 11, color: '#64748b', fontWeight: 500 }}>{r.mode === 'both' ? 'Rent and buy' : 'Rent only'}</div></td>
                                <td style={td}>{r.label || '—'}{r.usesShared && <div style={{ fontSize: 11, color: '#64748b' }}>uses the shared pool</div>}</td>
                                <td style={td}>{r.total}</td><td style={td}>{r.out}</td><td style={td}>{r.upcoming}</td><td style={{ ...td, fontWeight: 700 }}>{r.free}</td>
                                <td style={td}><input key={r.productId + ':' + r.rentThreshold} style={{ ...input, width: 64 }} type="number" min="0" defaultValue={r.rentThreshold == null ? '' : r.rentThreshold} placeholder={String(r.threshold)} onBlur={e => saveTh(r, 'rent', e.target.value)} aria-label={'Rent alert for ' + r.name} /></td>
                                <td style={td}>{r.mode === 'both' ? <input key={r.productId + ':b' + r.buyThreshold} style={{ ...input, width: 64 }} type="number" min="0" defaultValue={r.buyThreshold == null ? '' : r.buyThreshold} placeholder="store" onBlur={e => saveTh(r, 'buy', e.target.value)} aria-label={'Buy alert for ' + r.name} /> : '—'}</td>
                                <td style={td}><span style={{ background: f[2], color: f[1], padding: '2px 10px', borderRadius: 12, fontSize: 11, fontWeight: 600, whiteSpace: 'nowrap' }}>{f[0]}</span></td>
                                <td style={td}><span style={{ display: 'inline-flex', gap: 6 }}>
                                    <input style={{ ...input, width: 64 }} type="number" min="1" value={add[rk(r)] || ''} onChange={e => setAdd(a => ({ ...a, [rk(r)]: e.target.value }))} aria-label={'Units to add for ' + r.name} />
                                    <button disabled={busy === rk(r) || !add[rk(r)]} style={btn('#006d2f')} onClick={() => addUnits(r)}>Add</button></span></td>
                            </tr>); })}
                    </tbody>
                </table>
            </div>
            {data && data.total > data.limit && <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginTop: 12, fontSize: 13 }}>
                <button disabled={page <= 1} style={btn('#e2e8f0', '#334155')} onClick={() => setPage(p => p - 1)}>Previous</button>
                <span>Page {page} of {pages} · {data.total} rows</span>
                <button disabled={page >= pages} style={btn('#e2e8f0', '#334155')} onClick={() => setPage(p => p + 1)}>Next</button></div>}
            <div style={{ fontSize: 12, color: '#64748b', marginTop: 10 }}>Alert levels: leave empty to use the default (rent {data ? data.defaultRentThreshold : 2}; buy uses the store-wide level from Inventory).</div>
        </div>);
}

function Units({ storeId, products }) {
    const [units, setUnits] = useState([]); const [err, setErr] = useState('');
    const [pid, setPid] = useState(''); const [count, setCount] = useState(1); const [label, setLabel] = useState(''); const [serial, setSerial] = useState(''); const [vkey, setVkey] = useState('');
    const load = useCallback(async () => { try { setUnits((await storeAdminAPI.getRentalUnits(storeId)).data || []); } catch (e) { setErr(e.message); } }, [storeId]);
    useEffect(() => { load(); }, [load]);
    useEffect(() => { if (!pid && products[0]) setPid(products[0].id); }, [products, pid]);
    const add = async () => { setErr(''); try { await storeAdminAPI.addRentalUnits(storeId, { productId: pid, count: serial ? 1 : Number(count) || 1, label: label || undefined, serialNo: serial || undefined, variantKey: vkey || undefined }); setLabel(''); setSerial(''); load(); } catch (e) { setErr(e.message); } };
    const toggle = async (u) => { setErr(''); try { await storeAdminAPI.setRentalUnitActive(storeId, u.id, !u.active); load(); } catch (e) { setErr(e.message); } };
    return (
        <div>
            <div style={{ ...card, marginBottom: 16 }}>
                <div style={{ fontWeight: 700, marginBottom: 4 }}>Add units</div>
                <div style={{ color: '#64748b', fontSize: 13, marginBottom: 10 }}>A unit is one physical item you can rent out. Pick the variant and size it belongs to. Customers can book a variant only when it has a free unit on their dates. Choose Any variant and size for a shared pool. Separate from your sale stock.</div>
                {products.length === 0 ? <div style={{ color: '#b45309', fontSize: 13 }}>No product is set to Rent or Both yet. Set that in the store builder first.</div> : (
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                        <select style={input} value={pid} onChange={e => setPid(e.target.value)}>{products.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
                        {(() => { const cur = products.find(p => p.id === pid); return cur && cur.options && cur.options.length ? <select style={input} value={vkey} onChange={e => setVkey(e.target.value)}><option value="">Any variant and size</option>{cur.options.map(o => <option key={o.key} value={o.key}>{o.label}</option>)}</select> : null; })()}
                        <input style={{ ...input, width: 80 }} type="number" min="1" max="200" value={serial ? 1 : count} disabled={!!serial} onChange={e => setCount(e.target.value)} aria-label="How many" />
                        <input style={{ ...input, width: 130 }} placeholder="Label (optional)" value={label} onChange={e => setLabel(e.target.value)} />
                        <input style={{ ...input, width: 150 }} placeholder="Serial no. (one unit)" value={serial} onChange={e => setSerial(e.target.value)} />
                        <button style={btn('#006d2f')} onClick={add}>Add</button>
                    </div>)}
                {err && <div style={{ marginTop: 8, color: '#b91c1c', fontSize: 13 }} role="alert">{err}</div>}
            </div>
            {products.map(p => {
                const mine = units.filter(u => u.product_id === p.id); const live = mine.filter(u => u.active).length;
                return (<div key={p.id} style={{ ...card, marginBottom: 12 }}>
                    <div style={{ fontWeight: 700 }}>{p.name} <span style={{ color: '#64748b', fontWeight: 500, fontSize: 13 }}>· {live} available to rent</span></div>
                    {mine.length === 0 && <div style={{ color: '#b45309', fontSize: 13, marginTop: 6 }}>No units yet, so customers can't book this.</div>}
                    {mine.map(u => <div key={u.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderTop: '1px solid #f1f5f9', fontSize: 13, opacity: u.active ? 1 : 0.55 }}>
                        <span>{u.label || 'Unit ' + u.id}{u.serial_no ? ' · ' + u.serial_no : ''} · {(() => { const o = (p.options || []).find(x => x.key === u.variant_key); return o ? o.label : 'Any variant and size'; })()}{u.active ? '' : ' (retired)'}</span>
                        <button style={{ background: 'none', border: 'none', color: u.active ? '#b91c1c' : '#006d2f', cursor: 'pointer', fontSize: 13 }} onClick={() => toggle(u)}>{u.active ? 'Retire' : 'Bring back'}</button></div>)}
                </div>);
            })}
        </div>);
}

export default function Rentals() {
    const storeId = localStorage.getItem('currentStoreId');
    const [tab, setTab] = useState('requests'); const [filter, setFilter] = useState('all');
    const [rows, setRows] = useState([]); const [meta, setMeta] = useState(null); const [open, setOpen] = useState(null); const [err, setErr] = useState('');
    const GROUPS = { out: ['dispatched', 'delivered', 'accepted', 'return_requested', 'return_in_transit'], back: ['returned', 'inspection', 'refund_initiated', 'refund_paid'] };
    const load = useCallback(async () => {
        try { setErr(''); const server = ['pending', 'confirmed'].includes(filter); const q = server ? { status: filter } : {}; let list = (await storeAdminAPI.getRentals(storeId, q)).data || []; if (GROUPS[filter]) list = list.filter(x => GROUPS[filter].includes(x.status)); if (filter === 'overdue') list = list.filter(x => x.is_overdue); setRows(list); } catch (e) { setErr(e.message); }
    }, [storeId, filter]);
    useEffect(() => { load(); }, [load]);
    useEffect(() => { storeAdminAPI.getRentalMeta(storeId).then(r => setMeta(r.data)).catch(() => setMeta({ enabled: false, products: [] })); }, [storeId]);
    const filters = [['all', 'All'], ['pending', 'Waiting for you'], ['confirmed', 'To dispatch'], ['out', 'Out with customers'], ['overdue', 'Overdue'], ['back', 'Back / refund']];
    return (
        <div style={{ display: 'flex', minHeight: '100vh', background: '#f8fafc', fontFamily: 'Inter, sans-serif' }}>
            <Sidebar />
            <div className="main-content" style={{ flex: 1, marginLeft: window.innerWidth <= 900 ? 0 : 260, padding: window.innerWidth <= 900 ? '60px 16px 16px' : 32, minWidth: 0 }}>
                <h1 style={{ fontSize: 22, fontWeight: 700, color: '#1e293b', margin: 0 }}>Rentals</h1>
                {meta && !meta.enabled && <div style={{ ...card, marginTop: 14, color: '#b45309', fontSize: 13 }}>Rentals are switched off for this store. Turn on "Accept rental requests" in the store builder, under Rental settings.</div>}
                <div style={{ display: 'flex', gap: 8, margin: '16px 0' }}>
                    {/* Units tab hidden for now; the Units component is kept below for when it is needed again */}
                    {[['requests', 'Requests'], ['calendar', 'Calendar'], ['stock', 'Stock']].map(([k, l]) => <button key={k} onClick={() => setTab(k)} style={btn(tab === k ? '#006d2f' : '#e2e8f0', tab === k ? '#fff' : '#334155')}>{l}</button>)}
                </div>
                {tab === 'stock' ? <Stock storeId={storeId} /> : tab === 'calendar' ? <RentalCalendar storeId={storeId} products={(meta && meta.products) || []} /> : (<>
                    <div style={{ display: 'flex', gap: 6, marginBottom: 12, flexWrap: 'wrap' }}>
                        {filters.map(([k, l]) => <button key={k} onClick={() => { setFilter(k); setOpen(null); }} style={{ ...btn(filter === k ? '#0f172a' : '#fff', filter === k ? '#fff' : '#334155'), border: '1px solid #cbd5e1' }}>{l}</button>)}
                    </div>
                    {err && <div style={{ color: '#b91c1c', fontSize: 13 }} role="alert">{err}</div>}
                    <div style={{ display: 'flex', gap: 16, alignItems: 'flex-start' }} data-testid="requests-split">
                        <div style={{ width: 380, flexShrink: 0, maxHeight: 'calc(100vh - 230px)', overflowY: 'auto', paddingRight: 4 }} data-testid="requests-list">
                            {rows.length === 0 && !err && <div style={{ ...card, color: '#64748b' }}>{filter === 'pending' ? 'Nothing waiting for you.' : 'Nothing here.'}</div>}
                            {rows.map(r => (
                                <div key={r.id} onClick={() => setOpen(r.id)} style={{ ...card, padding: 12, marginBottom: 8, cursor: 'pointer', borderColor: open === r.id ? '#006d2f' : '#e2e8f0', background: open === r.id ? '#f0fdf4' : '#fff' }} data-testid="rental-row">
                                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'flex-start' }}>
                                        <div style={{ fontWeight: 600, fontSize: 13 }}>{r.booking_no}<div style={{ fontWeight: 500, color: '#334155' }}>{r.product_name} × {r.quantity}</div></div><Chip s={r.status} overdue={r.is_overdue} />
                                    </div>
                                    <div style={{ color: '#64748b', fontSize: 12, marginTop: 4 }}>{r.customer_name || r.customer_phone}<br />{when(r.requested_start)} to {when(r.requested_end)} · {money(r.rental_amount)}</div>
                                </div>))}
                        </div>
                        <div style={{ flex: 1, minWidth: 0, maxHeight: 'calc(100vh - 230px)', overflowY: 'auto' }} data-testid="requests-detail">
                            {open ? <Detail key={open} storeId={storeId} id={open} onClose={() => setOpen(null)} onChanged={load} />
                                : <div style={{ ...card, color: '#64748b' }}>Select a request on the left to see its details, actions and full history.</div>}
                        </div>
                    </div>
                </>)}
            </div>
        </div>);
}
