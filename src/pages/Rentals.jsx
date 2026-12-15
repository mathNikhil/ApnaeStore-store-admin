// Rentals: requests to confirm or decline, payments to mark received, and the units (physical items) behind each product.
import React, { useState, useEffect, useCallback } from 'react';
import Sidebar from '../components/Sidebar';
import { storeAdminAPI } from '../services/api';

const money = (n) => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const when = (iso) => iso ? new Date(iso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '—';
const STATUS = {
    pending: ['Waiting for you', '#b45309', '#fffbeb'], confirmed: ['Confirmed', '#15803d', '#f0fdf4'],
    declined: ['Declined', '#b91c1c', '#fef2f2'], cancelled: ['Withdrawn', '#64748b', '#f1f5f9'], expired: ['Expired', '#64748b', '#f1f5f9'],
    dispatched: ['Dispatched', '#1d4ed8', '#eff6ff'], delivered: ['Delivered', '#1d4ed8', '#eff6ff'], accepted: ['With customer', '#1d4ed8', '#eff6ff'],
    return_requested: ['Return requested', '#b45309', '#fffbeb'], return_in_transit: ['Return on the way', '#b45309', '#fffbeb'],
    returned: ['Returned', '#15803d', '#f0fdf4'], inspection: ['Inspection', '#7c3aed', '#f5f3ff'], closed: ['Closed', '#64748b', '#f1f5f9'],
    refund_initiated: ['Refund to pay', '#b45309', '#fffbeb'], refund_paid: ['Refund paid', '#15803d', '#f0fdf4'],
};
const LEDGER = { advance: 'Advance', deposit: 'Security deposit', balance: 'Balance', late_fee: 'Late fee', damage: 'Damage charge', refund: 'Deposit refund' };
const Chip = ({ s, overdue }) => overdue ? <span style={{ background: '#fef2f2', color: '#b91c1c', padding: '2px 10px', borderRadius: 12, fontSize: 11, fontWeight: 700 }}>Overdue</span> : <Plain s={s} />;
const Plain = ({ s }) => { const [l, c, bg] = STATUS[s] || [s, '#334155', '#f1f5f9']; return <span style={{ background: bg, color: c, padding: '2px 10px', borderRadius: 12, fontSize: 11, fontWeight: 600, whiteSpace: 'nowrap' }}>{l}</span>; };
const btn = (bg, color = '#fff') => ({ background: bg, color, border: 'none', borderRadius: 8, padding: '8px 14px', fontWeight: 600, fontSize: 13, cursor: 'pointer' });
const card = { background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, padding: 16 };
const input = { padding: '8px 10px', border: '1px solid #cbd5e1', borderRadius: 8, fontSize: 13, boxSizing: 'border-box' };

function Detail({ storeId, id, onClose, onChanged }) {
    const [r, setR] = useState(null); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
    const [declining, setDeclining] = useState(false); const [reason, setReason] = useState('');
    const [tracking, setTracking] = useState(''); const [waive, setWaive] = useState(false); const [dmg, setDmg] = useState(''); const [late, setLate] = useState(null); const [note, setNote] = useState(''); const [forceAsk, setForceAsk] = useState(false);
    const [recv, setRecv] = useState(null); const [method, setMethod] = useState('upi'); const [ref, setRef] = useState('');
    const load = useCallback(async () => { try { setR((await storeAdminAPI.getRental(storeId, id)).data); } catch (e) { setErr(e.message); } }, [storeId, id]);
    useEffect(() => { load(); }, [load]);
    const act = async (fn) => { setBusy(true); setErr(''); try { await fn(); await load(); onChanged(); } catch (e) { setErr(e.message); if (e.code === 'PAYMENT_PENDING' && r && r.status === 'confirmed') setForceAsk(true); } setBusy(false); };
    const go = (action, body) => act(() => storeAdminAPI.rentalAction(storeId, id, action, body));
    if (!r) return <div style={{ ...card, marginTop: 16 }}>{err || 'Loading…'}</div>;
    const due = (r.ledger || []).filter(l => l.status === 'pending').reduce((a, l) => a + Number(l.amount), 0);
    return (
        <div style={{ ...card, marginTop: 16 }} data-testid="rental-detail">
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                <div><div style={{ fontWeight: 700, fontSize: 16 }}>{r.booking_no} · {r.product_name} × {r.quantity}</div>
                    <div style={{ color: '#64748b', fontSize: 13, marginTop: 2 }}>{r.customer_name || 'Customer'} · {r.customer_phone}</div></div>
                <div style={{ textAlign: 'right' }}><Chip s={r.status} overdue={r.is_overdue} /><div><button onClick={onClose} style={{ background: 'none', border: 'none', color: '#64748b', cursor: 'pointer', marginTop: 6 }}>Close</button></div></div>
            </div>
            <div style={{ marginTop: 12, fontSize: 14 }}>
                <div>{when(r.requested_start)} to {when(r.requested_end)}</div>
                <div style={{ color: '#475569' }}>{r.breakdown && (r.breakdown.text || r.breakdown.breakdownText || '')}</div>
                <div style={{ marginTop: 6 }}>Rent {money(r.rental_amount)} · Deposit {money(r.deposit_amount)} · Advance {money(r.advance_amount)}</div>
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
                {forceAsk && <div style={{ marginTop: 8, fontSize: 13, color: '#b45309' }}>Advance or deposit is not marked received yet. <button style={btn('#b45309')} onClick={() => go('dispatch', { tracking, force: true })}>Dispatch anyway</button></div>}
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
                <div style={{ fontSize: 12, color: '#64748b', margin: '6px 0' }}>Both come off the deposit. The rest is refunded. If they are more than the deposit, the customer owes the difference.</div>
                <button disabled={busy} style={btn('#006d2f')} onClick={() => go('settle', { damageAmount: Number(dmg) || 0, lateFeeAmount: late == null ? undefined : Number(late), note })}>Finish and calculate refund</button>
            </div>)}
            {r.status === 'refund_initiated' && <div style={{ marginTop: 14 }}><button disabled={busy} style={btn('#006d2f')} onClick={() => go('refund-paid', { method: 'upi' })}>Refund has been paid</button></div>}
            {r.status === 'refund_paid' && <div style={{ marginTop: 14, fontSize: 13 }}>Closes by itself after a few days. <button disabled={busy} style={btn('#fff', '#334155')} onClick={() => go('close')}>Close now</button></div>}
            {(r.ledger || []).length > 0 && (
                <div style={{ marginTop: 16 }}>
                    <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 6 }}>Payments {due > 0 && <span style={{ color: '#b45309', fontWeight: 600 }}>· {money(due)} still to receive</span>}</div>
                    {r.ledger.map(l => (
                        <div key={l.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 0', borderTop: '1px solid #f1f5f9', fontSize: 13, gap: 8, flexWrap: 'wrap' }}>
                            <span>{LEDGER[l.kind] || l.kind} · {money(l.amount)}</span>
                            {l.status === 'received'
                                ? <span style={{ color: '#15803d' }}>Received{l.method ? ' via ' + l.method : ''}{l.reference ? ' · ' + l.reference : ''}</span>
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
            <details style={{ marginTop: 14 }}><summary style={{ cursor: 'pointer', fontSize: 13, color: '#475569' }}>History</summary>
                {(r.events || []).map(e => <div key={e.id} style={{ fontSize: 12, color: '#475569', padding: '3px 0' }}>{when(e.created_at)} · {e.from_status || 'new'} → {e.to_status}{e.note ? ' · ' + e.note : ''} ({e.actor_type})</div>)}
            </details>
        </div>);
}

function Units({ storeId, products }) {
    const [units, setUnits] = useState([]); const [err, setErr] = useState('');
    const [pid, setPid] = useState(''); const [count, setCount] = useState(1); const [label, setLabel] = useState(''); const [serial, setSerial] = useState('');
    const load = useCallback(async () => { try { setUnits((await storeAdminAPI.getRentalUnits(storeId)).data || []); } catch (e) { setErr(e.message); } }, [storeId]);
    useEffect(() => { load(); }, [load]);
    useEffect(() => { if (!pid && products[0]) setPid(products[0].id); }, [products, pid]);
    const add = async () => { setErr(''); try { await storeAdminAPI.addRentalUnits(storeId, { productId: pid, count: serial ? 1 : Number(count) || 1, label: label || undefined, serialNo: serial || undefined }); setLabel(''); setSerial(''); load(); } catch (e) { setErr(e.message); } };
    const toggle = async (u) => { setErr(''); try { await storeAdminAPI.setRentalUnitActive(storeId, u.id, !u.active); load(); } catch (e) { setErr(e.message); } };
    return (
        <div>
            <div style={{ ...card, marginBottom: 16 }}>
                <div style={{ fontWeight: 700, marginBottom: 4 }}>Add units</div>
                <div style={{ color: '#64748b', fontSize: 13, marginBottom: 10 }}>A unit is one physical item you can rent out. A product with 3 beds needs 3 units. These are separate from your sale stock.</div>
                {products.length === 0 ? <div style={{ color: '#b45309', fontSize: 13 }}>No product is set to Rent or Both yet. Set that in the store builder first.</div> : (
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                        <select style={input} value={pid} onChange={e => setPid(e.target.value)}>{products.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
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
                        <span>{u.label || 'Unit ' + u.id}{u.serial_no ? ' · ' + u.serial_no : ''}{u.active ? '' : ' (retired)'}</span>
                        <button style={{ background: 'none', border: 'none', color: u.active ? '#b91c1c' : '#006d2f', cursor: 'pointer', fontSize: 13 }} onClick={() => toggle(u)}>{u.active ? 'Retire' : 'Bring back'}</button></div>)}
                </div>);
            })}
        </div>);
}

export default function Rentals() {
    const storeId = localStorage.getItem('currentStoreId');
    const [tab, setTab] = useState('requests'); const [filter, setFilter] = useState('pending');
    const [rows, setRows] = useState([]); const [meta, setMeta] = useState(null); const [open, setOpen] = useState(null); const [err, setErr] = useState('');
    const GROUPS = { out: ['dispatched', 'delivered', 'accepted', 'return_requested', 'return_in_transit'], back: ['returned', 'inspection', 'refund_initiated', 'refund_paid'] };
    const load = useCallback(async () => {
        try { setErr(''); const server = ['pending', 'confirmed'].includes(filter); const q = server ? { status: filter } : {}; let list = (await storeAdminAPI.getRentals(storeId, q)).data || []; if (GROUPS[filter]) list = list.filter(x => GROUPS[filter].includes(x.status)); if (filter === 'overdue') list = list.filter(x => x.is_overdue); setRows(list); } catch (e) { setErr(e.message); }
    }, [storeId, filter]);
    useEffect(() => { load(); }, [load]);
    useEffect(() => { storeAdminAPI.getRentalMeta(storeId).then(r => setMeta(r.data)).catch(() => setMeta({ enabled: false, products: [] })); }, [storeId]);
    const filters = [['pending', 'Waiting for you'], ['confirmed', 'To dispatch'], ['out', 'Out with customers'], ['overdue', 'Overdue'], ['back', 'Back / refund'], ['all', 'All']];
    return (
        <div style={{ display: 'flex', minHeight: '100vh', background: '#f8fafc', fontFamily: 'Inter, sans-serif' }}>
            <Sidebar />
            <div className="main-content" style={{ flex: 1, marginLeft: 260, padding: 32, minWidth: 0 }}>
                <h1 style={{ fontSize: 22, fontWeight: 700, color: '#1e293b', margin: 0 }}>Rentals</h1>
                {meta && !meta.enabled && <div style={{ ...card, marginTop: 14, color: '#b45309', fontSize: 13 }}>Rentals are switched off for this store. Turn on "Accept rental requests" in the store builder, under Rental settings.</div>}
                <div style={{ display: 'flex', gap: 8, margin: '16px 0' }}>
                    {[['requests', 'Requests'], ['units', 'Units']].map(([k, l]) => <button key={k} onClick={() => setTab(k)} style={btn(tab === k ? '#006d2f' : '#e2e8f0', tab === k ? '#fff' : '#334155')}>{l}</button>)}
                </div>
                {tab === 'units' ? <Units storeId={storeId} products={(meta && meta.products) || []} /> : (<>
                    <div style={{ display: 'flex', gap: 6, marginBottom: 12, flexWrap: 'wrap' }}>
                        {filters.map(([k, l]) => <button key={k} onClick={() => { setFilter(k); setOpen(null); }} style={{ ...btn(filter === k ? '#0f172a' : '#fff', filter === k ? '#fff' : '#334155'), border: '1px solid #cbd5e1' }}>{l}</button>)}
                    </div>
                    {err && <div style={{ color: '#b91c1c', fontSize: 13 }} role="alert">{err}</div>}
                    {rows.length === 0 && !err && <div style={{ ...card, color: '#64748b' }}>{filter === 'pending' ? 'Nothing waiting for you.' : 'Nothing here.'}</div>}
                    {rows.map(r => (
                        <div key={r.id} onClick={() => setOpen(r.id)} style={{ ...card, marginBottom: 8, cursor: 'pointer', borderColor: open === r.id ? '#006d2f' : '#e2e8f0' }} data-testid="rental-row">
                            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                                <div style={{ fontWeight: 600 }}>{r.booking_no} · {r.product_name} × {r.quantity}</div><Chip s={r.status} overdue={r.is_overdue} />
                            </div>
                            <div style={{ color: '#64748b', fontSize: 13, marginTop: 4 }}>{r.customer_name || r.customer_phone} · {when(r.requested_start)} to {when(r.requested_end)} · {money(r.rental_amount)}</div>
                        </div>))}
                    {open && <Detail key={open} storeId={storeId} id={open} onClose={() => setOpen(null)} onChanged={load} />}
                </>)}
            </div>
        </div>);
}
