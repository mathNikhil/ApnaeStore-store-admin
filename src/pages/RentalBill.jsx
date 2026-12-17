import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { storeAdminAPI } from '../services/api';

// Rental invoice for one booking. mode="a4" is the full page, mode="thermal" is the 80mm slip.
// The login is read from this browser's own storage; nothing secret goes in the web address.
const API = import.meta.env.VITE_API_URL || 'https://api.aapnaestore.com';
const n2 = (v) => Number(v || 0);
const rs = (v) => 'Rs.' + n2(v).toFixed(2);
const dt = (iso) => iso ? new Date(iso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '-';
const KIND = { rent: 'Rent', advance: 'Advance', deposit: 'Security deposit', balance: 'Balance', late_fee: 'Late fee', deduction: 'Deduction', damage: 'Damage', refund: 'Refund' };

export default function RentalBill({ mode = 'a4' }) {
    const { id } = useParams();
    const navigate = useNavigate();
    const [r, setR] = useState(null);
    const [store, setStore] = useState(null);
    const [loading, setLoading] = useState(true);
    const [err, setErr] = useState('');

    useEffect(() => {
        const token = localStorage.getItem('storeAdminToken');
        const storeId = localStorage.getItem('currentStoreId');
        if (!token || !storeId) { navigate('/login'); return; }
        (async () => {
            try {
                const res = await storeAdminAPI.getRental(storeId, id);
                setR(res.data);
                try {
                    const sr = await fetch(`${API}/api/stores/${storeId}`, { headers: { Authorization: `Bearer ${token}` } });
                    const sj = await sr.json();
                    if (sj && sj.success) setStore(sj.data);
                } catch { /* store header is optional */ }
            } catch (e) {
                setErr('This booking was not found for the store you are logged in to. If you have another store open in a different tab, log in to the right store and try again.');
            }
            setLoading(false);
        })();
    }, [id]);

    useEffect(() => { if (!loading && r) setTimeout(() => window.print(), 700); }, [loading, r]);

    if (loading) return <div style={{ textAlign: 'center', padding: 20, fontFamily: 'monospace' }}>Loading...</div>;
    if (!r) return <div style={{ textAlign: 'center', padding: 20, fontFamily: 'monospace', color: '#b91c1c' }} role="alert">{err || 'Booking not found'}</div>;

    const cfg = (store && store.config) || {};
    const name = (cfg.brand && cfg.brand.storeName) || (store && store.store_name) || localStorage.getItem('currentStoreName') || 'Store';
    const phone = (cfg.profile && cfg.profile.officeNumber) || '';
    const address = (cfg.profile && cfg.profile.storeAddress) || '';
    const gstin = (cfg.cart && cfg.cart.gstNumber) || '';
    const bd = r.breakdown || {};
    const rent = n2(r.rental_amount);
    const gst = n2(bd.gstAmount);
    const gstPct = n2(bd.gstPercent);
    const rentTotal = rent + gst;
    const deposit = n2(r.deposit_amount);
    const late = n2(r.late_fee_amount);
    const damage = n2(r.damage_amount);
    const extra = late + damage;
    const ledger = Array.isArray(r.ledger) ? r.ledger : [];
    const received = ledger.filter(l => l.status === 'received' && l.kind !== 'refund').reduce((a, l) => a + n2(l.amount), 0);
    const refunded = ledger.filter(l => l.status === 'received' && l.kind === 'refund').reduce((a, l) => a + n2(l.amount), 0);
    const toPayAtReturn = rentTotal + extra;
    const slipNo = r.booking_no;

    if (mode === 'thermal') {
        const line = '--------------------------------';
        const row = (a, b, bold) => <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: bold ? 'bold' : 'normal' }}><span>{a}</span><span>{b}</span></div>;
        return (
            <>
                <style>{`@page { margin: 0; size: 80mm auto; } body { margin: 0; } @media print { body { width: 80mm; } .no-print { display: none; } }`}</style>
                <div data-testid="rental-thermal" style={{ width: '80mm', fontFamily: 'monospace', fontSize: 11, padding: '4mm', boxSizing: 'border-box', background: '#fff' }}>
                    <div style={{ textAlign: 'center', fontWeight: 'bold', fontSize: 16 }}>{name}</div>
                    {phone && <div style={{ textAlign: 'center' }}>Tel: {phone}</div>}
                    {address && <div style={{ textAlign: 'center' }}>{address}</div>}
                    {gstin && <div style={{ textAlign: 'center' }}>GSTIN: {gstin}</div>}
                    <div style={{ textAlign: 'center', fontWeight: 'bold', marginTop: 4 }}>RENTAL BILL</div>
                    <div>{line}</div>
                    {row('Booking#', slipNo)}
                    <div>Date: {dt(r.created_at || r.requested_start)}</div>
                    <div>Customer: {r.customer_name || r.customer_phone}</div>
                    {r.customer_name && r.customer_phone && <div>Mobile: {r.customer_phone}</div>}
                    <div>{line}</div>
                    <div style={{ fontWeight: 'bold' }}>{r.product_name} x{r.quantity}</div>
                    <div>From: {dt(r.requested_start)}</div>
                    <div>To:   {dt(r.requested_end)}</div>
                    {bd.text && <div>{bd.text}</div>}
                    <div>{line}</div>
                    {row('Rent', rs(rent))}
                    {gst > 0 && row(`GST${gstPct ? ' ' + gstPct + '%' : ''} on rent`, rs(gst))}
                    {late > 0 && row('Late fee', rs(late))}
                    {damage > 0 && row('Damage', rs(damage))}
                    {row('Pay at return', rs(toPayAtReturn), true)}
                    <div>{line}</div>
                    {row('Deposit (refundable)', rs(deposit))}
                    <div>{line}</div>
                    {row('Status', String(r.status || '').replace(/_/g, ' '))}
                    {received > 0 && row('Received so far', rs(received))}
                    {refunded > 0 && row('Refunded', rs(refunded))}
                    <div>{line}</div>
                    <div style={{ textAlign: 'center', marginTop: 4 }}>Deposit is returned when the item is back in good condition.</div>
                    <div style={{ textAlign: 'center', fontSize: 10, marginTop: 2, marginBottom: 8 }}>Powered by AapnaEstore</div>
                    <div className="no-print" style={{ textAlign: 'center', marginTop: 16 }}>
                        <button onClick={() => window.print()} style={{ padding: '8px 24px', background: '#006d2f', color: '#fff', border: 'none', borderRadius: 8, cursor: 'pointer', fontWeight: 600 }}>Print</button>
                    </div>
                </div>
            </>
        );
    }

    const th = { textAlign: 'left', padding: '8px 10px', borderBottom: '2px solid #0f172a', fontSize: 13 };
    const td = { padding: '8px 10px', borderBottom: '1px solid #e2e8f0', fontSize: 13, verticalAlign: 'top' };
    const tr = (a, b, bold) => <tr><td style={{ ...td, textAlign: 'right', fontWeight: bold ? 700 : 400, border: 'none' }}>{a}</td><td style={{ ...td, textAlign: 'right', width: 140, fontWeight: bold ? 700 : 400, border: 'none' }}>{b}</td></tr>;
    return (
        <>
            <style>{`@page { size: A4; margin: 14mm; } body { margin: 0; background: #fff; } @media print { .no-print { display: none; } }`}</style>
            <div data-testid="rental-a4" style={{ maxWidth: 780, margin: '0 auto', padding: 24, fontFamily: 'Inter, Arial, sans-serif', color: '#0f172a' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 20 }}>
                    <div>
                        <div style={{ fontSize: 24, fontWeight: 800 }}>{name}</div>
                        {address && <div style={{ fontSize: 13, color: '#475569', maxWidth: 360 }}>{address}</div>}
                        {phone && <div style={{ fontSize: 13, color: '#475569' }}>Tel: {phone}</div>}
                        {gstin && <div style={{ fontSize: 13, color: '#475569' }}>GSTIN: {gstin}</div>}
                    </div>
                    <div style={{ textAlign: 'right' }}>
                        <div style={{ fontSize: 20, fontWeight: 800, letterSpacing: 1 }}>RENTAL INVOICE</div>
                        <div style={{ fontSize: 13, marginTop: 4 }}>Booking # <b>{slipNo}</b></div>
                        <div style={{ fontSize: 13 }}>Date: {dt(r.created_at || r.requested_start)}</div>
                        <div style={{ fontSize: 13, textTransform: 'capitalize' }}>Status: {String(r.status || '').replace(/_/g, ' ')}</div>
                    </div>
                </div>
                <div style={{ marginTop: 18, padding: 12, background: '#f8fafc', borderRadius: 8, fontSize: 13 }}>
                    <div style={{ fontWeight: 700, marginBottom: 2 }}>Billed to</div>
                    <div>{r.customer_name || 'Customer'}</div>
                    {r.customer_phone && <div>Mobile: {r.customer_phone}</div>}
                </div>
                <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: 18 }}>
                    <thead><tr><th style={th}>Item</th><th style={th}>Rental period</th><th style={{ ...th, textAlign: 'right' }}>Qty</th><th style={{ ...th, textAlign: 'right' }}>Rent</th></tr></thead>
                    <tbody><tr>
                        <td style={td}><b>{r.product_name}</b>{bd.text && <div style={{ color: '#64748b', fontSize: 12 }}>{bd.text}</div>}</td>
                        <td style={td}>{dt(r.requested_start)}<br />to {dt(r.requested_end)}</td>
                        <td style={{ ...td, textAlign: 'right' }}>{r.quantity}</td>
                        <td style={{ ...td, textAlign: 'right' }}>{rs(rent)}</td>
                    </tr></tbody>
                </table>
                <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: 8 }}><tbody>
                    {gst > 0 && tr(`GST${gstPct ? ' ' + gstPct + '%' : ''} on rent`, rs(gst))}
                    {late > 0 && tr('Late fee', rs(late))}
                    {damage > 0 && tr('Damage charge', rs(damage))}
                    {tr('Pay at return', rs(toPayAtReturn), true)}
                    {tr('Security deposit (refundable)', rs(deposit))}
                </tbody></table>
                {ledger.length > 0 && (<>
                    <div style={{ fontWeight: 700, marginTop: 20, fontSize: 13 }}>Payments</div>
                    <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: 4 }}>
                        <tbody>{ledger.map((l, i) => <tr key={i}><td style={td}>{KIND[l.kind] || l.kind}</td><td style={{ ...td, textTransform: 'capitalize' }}>{l.status}</td><td style={{ ...td, textAlign: 'right' }}>{rs(l.amount)}</td></tr>)}</tbody>
                    </table>
                    <div style={{ fontSize: 13, marginTop: 6 }}>Received so far: <b>{rs(received)}</b>{refunded > 0 && <> · Refunded: <b>{rs(refunded)}</b></>}</div>
                </>)}
                <div style={{ marginTop: 24, fontSize: 12, color: '#475569' }}>The security deposit is returned once the item is back in good condition. Rent, GST and any late fee or damage charge are settled from it at return.</div>
                <div style={{ marginTop: 6, fontSize: 11, color: '#94a3b8' }}>Powered by AapnaEstore</div>
                <div className="no-print" style={{ textAlign: 'center', marginTop: 24 }}>
                    <button onClick={() => window.print()} style={{ padding: '10px 28px', background: '#006d2f', color: '#fff', border: 'none', borderRadius: 8, cursor: 'pointer', fontWeight: 600 }}>Print</button>
                </div>
            </div>
        </>
    );
}
