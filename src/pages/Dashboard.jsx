import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import Sidebar from '../components/Sidebar';
import { storeAdminAPI } from '../services/api';
import ClarityCard from '../components/ClarityCard';

const RANGES = [
    { key: '7d', label: '7 days' },
    { key: '30d', label: '30 days' },
    { key: 'mtd', label: 'This month' },
    { key: '90d', label: '90 days' },
    { key: '12m', label: '12 months' },
];

// The server knows 7d / 30d / mtd / 90d. "12 months" is sent as a custom range (Indian dates).
const rangeParams = (key) => {
    if (key !== '12m') return { range: key };
    const day = (d) => d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    const now = new Date();
    return { range: 'custom', from: day(new Date(now.getTime() - 364 * 86400000)), to: day(now) };
};

const money = (n) => '₹' + Math.round(Number(n) || 0).toLocaleString('en-IN');

// Only show a change figure when the backend says the comparison is trustworthy
// (enough orders in both periods). Never invent a percentage.
const changePct = (now, before) => {
    if (!before) return null;
    return Math.round(((now - before) / before) * 100);
};

const Dashboard = () => {
    const [stats, setStats] = useState({});
    const [pendingReturns, setPendingReturns] = useState(0);
    const [recentOrders, setRecentOrders] = useState([]);
    const [caps, setCaps] = useState(null);
    const [storeLive, setStoreLive] = useState(false);
    const [clarityId, setClarityId] = useState(null);
    const [repeatOpen, setRepeatOpen] = useState(false);
    const [repeatData, setRepeatData] = useState(null);
    const [repeatErr, setRepeatErr] = useState('');
    const [repeatQ, setRepeatQ] = useState('');
    const [rentals, setRentals] = useState(null);     // null = not a rental store / not loaded
    const [report, setReport] = useState(null);       // null = no access / failed
    const [reportLoading, setReportLoading] = useState(true);
    const [range, setRange] = useState('30d');
    const [loading, setLoading] = useState(true);
    const [storeId, setStoreId] = useState(null);
    const navigate = useNavigate();

    useEffect(() => {
        const token = localStorage.getItem('storeAdminToken');
        const storedStoreId = localStorage.getItem('currentStoreId');
        if (!token || !storedStoreId) {
            navigate(`/login${window.location.search}`);
            return;
        }
        setStoreId(storedStoreId);
        loadBasics(storedStoreId);
    }, []);

    useEffect(() => {
        if (storeId) loadReport(storeId, range);
    }, [storeId, range]);

    const loadBasics = async (sid) => {
        try {
            const [s, o, r, info] = await Promise.all([
                storeAdminAPI.getOrderStats(sid).catch(() => null),
                storeAdminAPI.getOrders(sid, { limit: 5 }).catch(() => null),
                storeAdminAPI.getReturnStats(sid).catch(() => null),
                storeAdminAPI.getStoreInfo(sid).catch(() => null),
            ]);
            if (s && s.success) setStats(s.data);
            if (o && o.success) setRecentOrders(o.data);
            if (r && r.success) setPendingReturns(Number(r.data.pending) || 0);
            if (info && info.data) { setStoreLive(info.data.status === 'published'); setClarityId(info.data.clarityProjectId || null); }
            const c = info && info.data && info.data.capabilities;
            if (c) {
                setCaps(c);
                if (c.rent) {
                    // newest 200 bookings is plenty for "what is open right now"
                    const rr = await storeAdminAPI.getRentals(sid, { limit: 200 }).catch(() => null);
                    if (rr && rr.success) setRentals(rr.data);
                }
            }
        } finally {
            setLoading(false);
        }
    };

    const loadReport = async (sid, rng) => {
        setReportLoading(true);
        try {
            const res = await storeAdminAPI.getAnalytics(sid, rangeParams(rng));
            setReport(res && res.success ? res.data : null);
        } catch (e) {
            setReport(null);
        } finally {
            setReportLoading(false);
        }
    };

    const openRepeat = async () => {
        setRepeatOpen(true); setRepeatData(null); setRepeatErr(''); setRepeatQ('');
        try {
            const res = await storeAdminAPI.getRepeatCustomers(storeId, rangeParams(range));
            if (res && res.success) setRepeatData(res.data); else setRepeatErr((res && res.error) || 'Could not load the list');
        } catch (e) { setRepeatErr(e.message || 'Could not load the list'); }
    };
    const fmtDate = (iso) => iso ? new Date(iso).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric' }) : '–';
    const repeatRows = repeatData ? repeatData.customers.filter(c => {
        const q = repeatQ.trim().toLowerCase();
        return !q || (c.name || '').toLowerCase().includes(q) || (c.phone || '').includes(q);
    }) : [];
    const downloadRepeat = () => {
        const svc = repeatData.kind === 'service';
        const esc = (v) => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
        const head = ['Name', 'Phone', svc ? 'Bookings in period' : 'Orders in period', svc ? 'Bookings before' : 'Orders before', svc ? 'Total bookings' : 'Total orders', svc ? 'Revenue (completed)' : 'Spent (delivered)', 'First', 'Last'];
        const lines = [head.map(esc).join(',')].concat(repeatRows.map(c => [c.name, c.phone, c.in_period, c.before_period, c.lifetime, c.spent, fmtDate(c.first_at), fmtDate(c.last_at)].map(esc).join(',')));
        const blob = new Blob(['\ufeff' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `repeat-customers-${repeatData.range.from}-to-${repeatData.range.to}.csv`; a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    };

    const getStatusClass = (status) => `status-badge status-${status}`;
    const getStatusLabel = (status) => {
        if (status === 'accepted') return 'Accept for Production';
        return String(status || '').replace('_', ' ').toUpperCase();
    };

    if (loading) {
        return (
            <div style={styles.container}>
                <Sidebar />
                <div className="main-content" style={styles.main}>
                    <div style={styles.loading}>Loading dashboard...</div>
                </div>
            </div>
        );
    }
    if (!storeId) return null;

    const isService = report && report.kind === 'service';
    const sum = report ? report.summary : null;
    const daily = report ? (report.daily || []) : [];

    // ---------- what needs the owner right now ----------
    const attention = [];
    const n = (v) => Number(v) || 0;
    if (n(stats.confirmed) > 0) attention.push({ icon: '🆕', text: `${stats.confirmed} new order${n(stats.confirmed) > 1 ? 's' : ''} waiting for you`, go: '/orders?status=confirmed', tone: 'hot' });
    const sells = !caps || caps.buy !== false;   // service stores have no product returns
    if (sells && pendingReturns > 0) attention.push({ icon: '↩️', text: `${pendingReturns} return request${pendingReturns > 1 ? 's' : ''} to review`, go: '/returns', tone: 'hot' });
    const rentalGroups = rentals ? (() => {
        const g = { waiting: 0, toDispatch: 0, withCustomer: 0, overdue: 0, coming: 0 };
        rentals.forEach(r => {
            if (r.status === 'pending') g.waiting++;
            else if (r.status === 'confirmed') g.toDispatch++;
            else if (['dispatched', 'delivered', 'accepted'].includes(r.status)) { g.withCustomer++; if (r.is_overdue) g.overdue++; }
            else if (['return_requested', 'return_in_transit', 'returned', 'inspection'].includes(r.status)) g.coming++;
        });
        return g;
    })() : null;
    if (rentalGroups && rentalGroups.waiting > 0) attention.push({ icon: '🛏️', text: `${rentalGroups.waiting} rental request${rentalGroups.waiting > 1 ? 's' : ''} waiting for you`, go: '/rentals', tone: 'hot' });
    if (rentalGroups && rentalGroups.overdue > 0) attention.push({ icon: '⏰', text: `${rentalGroups.overdue} rental${rentalGroups.overdue > 1 ? 's' : ''} overdue for return`, go: '/rentals', tone: 'warn' });
    if (report && report.attention) {
        const a = report.attention;
        if (isService) {
            if (n(a.bookings_to_close) > 0) attention.push({ icon: '📝', text: `${a.bookings_to_close} past booking${n(a.bookings_to_close) > 1 ? 's' : ''} not marked done / no-show`, go: '/appointments', tone: 'warn' });
            if (n(a.unassigned_upcoming) > 0) attention.push({ icon: '👤', text: `${a.unassigned_upcoming} upcoming booking${n(a.unassigned_upcoming) > 1 ? 's' : ''} with no staff assigned`, go: '/appointments', tone: 'warn' });
        } else {
            if (n(a.pending_over_24h) > 0) attention.push({ icon: '⏳', text: `${a.pending_over_24h} order${n(a.pending_over_24h) > 1 ? 's' : ''} stuck in pending for over 24 hours (${money(a.pending_over_24h_value)})`, go: '/orders?status=pending', tone: 'warn' });
            if (n(a.delivered_unpaid) > 0) attention.push({ icon: '💸', text: `${a.delivered_unpaid} delivered order${n(a.delivered_unpaid) > 1 ? 's' : ''} not marked paid (${money(a.delivered_unpaid_value)})`, go: '/orders?status=delivered', tone: 'warn' });
        }
    }

    // ---------- KPI cards (real numbers only) ----------
    // "Repeat" = ordered in this period AND had ordered before the period started.
    const repeatCard = (c) => {
        if (!c || !c.total) return { label: 'Repeat customers', value: '–', sub: 'No customers in this period yet' };
        const pct = Math.round((c.returning / c.total) * 100);
        return { label: 'Repeat customers', clickable: c.returning > 0, value: c.returning, sub: `${pct}% of the ${c.total} customer${c.total > 1 ? 's' : ''} who ordered here had bought before` };
    };
    const kpis = [];
    if (sum && !isService) {
        const c = sum.comparable ? changePct(sum.completed_sales, sum.previous.completed_sales) : null;
        const co = sum.comparable ? changePct(sum.orders_total, sum.previous.orders_total) : null;
        kpis.push({ label: 'Sales (delivered orders)', value: money(sum.completed_sales), change: c });
        kpis.push({ label: 'Orders received', value: sum.orders_total, change: co });
        kpis.push({ label: 'Average order', value: sum.avg_order_value ? money(sum.avg_order_value) : '–' });
        kpis.push(repeatCard(report.customers));
    } else if (sum && isService) {
        const c = sum.comparable ? changePct(sum.completed_revenue, sum.previous.completed_revenue) : null;
        const co = sum.comparable ? changePct(sum.bookings_total, sum.previous.bookings_total) : null;
        kpis.push({ label: 'Revenue (completed)', value: money(sum.completed_revenue), change: c });
        kpis.push({ label: 'Bookings', value: sum.bookings_total, change: co });
        kpis.push({ label: 'Average per booking', value: sum.avg_per_booking ? money(sum.avg_per_booking) : '–' });
        kpis.push(repeatCard(report.clients));
        kpis.push({ label: 'No-show rate', value: sum.no_show_rate != null ? sum.no_show_rate + '%' : '–', sub: sum.no_show_rate == null ? 'needs 10+ finished bookings' : '' });
    }

    // ---------- tiny bar chart ----------
    const series = daily.map(d => ({ day: d.day, v: isService ? d.revenue : d.sales }));
    const maxV = Math.max(1, ...series.map(s => s.v));
    const hasSales = series.some(s => s.v > 0);

    const topList = report ? (isService ? (report.top_services || []).map(s => ({ name: s.name, v: s.revenue, sub: `${s.bookings} bookings` }))
                                         : (report.top_products || []).map(p => ({ name: p.name, v: p.revenue, sub: `${p.units} sold` }))) : [];
    const top5 = topList.slice(0, 5);
    const maxTop = Math.max(1, ...top5.map(t => t.v));

    const pipeline = [
        { k: 'confirmed', label: 'New' },
        { k: 'processing', label: 'Processing' },
        { k: 'accepted', label: 'Accepted' },
        { k: 'ready_to_deliver', label: 'Ready' },
        { k: 'out_for_delivery', label: 'Out for delivery' },
    ];

    return (
        <div style={styles.container}>
            <Sidebar />
            <div className="main-content" style={styles.main}>
                <div style={styles.header}>
                    <div>
                        <h1>Dashboard</h1>
                        <p style={{ color: '#8e9eab', marginTop: '4px' }}>What needs you today, and how the store is doing</p>
                    </div>
                    <div style={styles.rangeBox}>
                        {RANGES.map(r => (
                            <button key={r.key} onClick={() => setRange(r.key)}
                                style={{ ...styles.rangeBtn, ...(range === r.key ? styles.rangeBtnOn : {}) }}>{r.label}</button>
                        ))}
                    </div>
                </div>

                {/* Needs attention */}
                <div style={styles.card}>
                    <h3 style={styles.h3}>Needs your attention</h3>
                    {attention.length === 0 ? (
                        <p style={{ color: '#2e7d32', margin: '12px 0 0' }}>✅ All clear. Nothing is waiting on you.</p>
                    ) : (
                        <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
                            {attention.map((a, i) => (
                                <div key={i} onClick={() => navigate(a.go)}
                                    style={{ ...styles.attnRow, borderColor: a.tone === 'hot' ? '#ffb74d' : '#e0e3e6', background: a.tone === 'hot' ? '#fff8ec' : '#fafafa' }}>
                                    <span style={{ fontSize: 20 }}>{a.icon}</span>
                                    <span style={{ flex: 1 }}>{a.text}</span>
                                    <span style={{ color: '#667eea', fontWeight: 600 }}>Open →</span>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {/* KPIs */}
                {reportLoading ? (
                    <div style={{ ...styles.card, color: '#888' }}>Loading numbers…</div>
                ) : !report ? (
                    <div style={{ ...styles.card, color: '#888' }}>Sales numbers are not available for your login.</div>
                ) : (
                    <>
                        <div style={styles.statsGrid}>
                            {kpis.map((k, i) => (
                                <div key={i} data-testid={k.clickable ? 'repeat-card' : undefined} onClick={k.clickable ? openRepeat : undefined} style={{ ...styles.statCard, flexDirection: 'column', alignItems: 'flex-start', gap: 4, cursor: k.clickable ? 'pointer' : 'default' }}>
                                    <div style={styles.statLabel}>{k.label}</div>
                                    <div style={styles.statValue}>{k.value}</div>
                                    {k.change != null && (
                                        <div style={{ ...styles.statChange, color: k.change >= 0 ? '#2e7d32' : '#c62828' }}>
                                            {k.change >= 0 ? '↑' : '↓'} {Math.abs(k.change)}% vs previous period
                                        </div>
                                    )}
                                    {k.sub ? <div style={styles.statSub}>{k.sub}</div> : null}
                                    {k.clickable && <div style={{ fontSize: 12, color: '#667eea', fontWeight: 600, marginTop: 4 }}>View full list →</div>}
                                </div>
                            ))}
                        </div>

                        <div style={styles.twoCol}>
                            <div style={styles.card}>
                                <h3 style={styles.h3}>{isService ? 'Revenue per day' : 'Sales per day'}</h3>
                                {!hasSales ? (
                                    <p style={styles.empty}>No sales in this period yet.</p>
                                ) : (
                                    <div style={styles.chart}>
                                        {series.map((s, i) => (
                                            <div key={i} title={`${s.day}: ${money(s.v)}`} style={styles.barWrap}>
                                                <div style={{ ...styles.bar, height: Math.max(2, (s.v / maxV) * 100) + '%' }} />
                                            </div>
                                        ))}
                                    </div>
                                )}
                                {hasSales && series.length > 0 && (
                                    <div style={styles.axis}><span>{series[0].day}</span><span>{series[series.length - 1].day}</span></div>
                                )}
                            </div>
                            <div style={styles.card}>
                                <h3 style={styles.h3}>{isService ? 'Top services' : 'Top products'}</h3>
                                {top5.length === 0 ? <p style={styles.empty}>Nothing sold in this period yet.</p> : top5.map((t, i) => (
                                    <div key={i} style={{ marginTop: 12 }}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                                            <span style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '65%' }}>{t.name}</span>
                                            <span>{money(t.v)}</span>
                                        </div>
                                        <div style={styles.track}><div style={{ ...styles.fill, width: (t.v / maxTop) * 100 + '%' }} /></div>
                                        <div style={{ fontSize: 11, color: '#8e9eab' }}>{t.sub}</div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </>
                )}

                {/* Live pipeline: right now, not time-bound */}
                {!isService && (
                    <div style={styles.card}>
                        <h3 style={styles.h3}>{caps && caps.rent ? 'Buy orders in progress right now' : 'Orders in progress right now'}</h3>
                        <div style={styles.pipeline}>
                            {pipeline.map(p => (
                                <div key={p.k} style={styles.pipeItem} onClick={() => navigate(`/orders?status=${p.k}`)}>
                                    <div style={styles.statValue}>{n(stats[p.k])}</div>
                                    <div style={styles.statLabel}>{p.label}</div>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {rentalGroups && (
                    <div style={styles.card}>
                        <h3 style={styles.h3}>Rentals in progress right now</h3>
                        <div style={styles.pipeline}>
                            {[
                                { label: 'Waiting for you', v: rentalGroups.waiting },
                                { label: 'Confirmed, to dispatch', v: rentalGroups.toDispatch },
                                { label: 'With customer', v: rentalGroups.withCustomer },
                                { label: 'Overdue', v: rentalGroups.overdue, red: true },
                                { label: 'Coming back', v: rentalGroups.coming },
                            ].map(p => (
                                <div key={p.label} style={styles.pipeItem} onClick={() => navigate('/rentals')}>
                                    <div style={{ ...styles.statValue, color: p.red && p.v > 0 ? '#c62828' : undefined }}>{p.v}</div>
                                    <div style={styles.statLabel}>{p.label}</div>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {storeLive && (localStorage.getItem('storeAdminRole') || 'owner') === 'owner' && (
                    <ClarityCard storeId={storeId} clarityId={clarityId} onChange={setClarityId} />
                )}

                <div style={styles.recentOrders}>
                    <div style={styles.recentHeader}>
                        <h3 style={{ margin: 0 }}>Recent orders</h3>
                        <button style={styles.viewAllBtn} onClick={() => navigate('/orders')}>View all →</button>
                    </div>
                    <div style={styles.tableContainer}>
                        {recentOrders.length === 0 ? (
                            <p style={{ ...styles.empty, padding: 24 }}>No orders yet. Share your store link with customers to get the first one.</p>
                        ) : (
                            <table style={styles.table}>
                                <thead>
                                    <tr><th>Order ID</th><th>Customer</th><th>Amount</th><th>Status</th><th>Date</th><th>Action</th></tr>
                                </thead>
                                <tbody>
                                    {recentOrders.map(order => (
                                        <tr key={order.id}>
                                            <td><strong>{order.order_id || order.id}</strong></td>
                                            <td>{order.customer_name}</td>
                                            <td>₹{Number(order.total_amount).toLocaleString()}</td>
                                            <td><span className={getStatusClass(order.status)}>{getStatusLabel(order.status)}</span></td>
                                            <td>{new Date(order.created_at).toLocaleString()}</td>
                                            <td><button style={styles.viewBtn} onClick={() => navigate(`/orders/${order.id}`)}>View</button></td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        )}
                    </div>
                </div>
            </div>
            {repeatOpen && (
                <div style={styles.overlay} onClick={() => setRepeatOpen(false)}>
                    <div style={styles.modal} onClick={e => e.stopPropagation()} data-testid="repeat-modal">
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                            <div>
                                <h3 style={{ margin: 0 }}>Repeat customers</h3>
                                {repeatData && <div style={{ fontSize: 12, color: '#8e9eab', marginTop: 2 }}>
                                    Bought in {repeatData.range.from} to {repeatData.range.to} and had bought before that. {repeatData.customers.length} found.
                                </div>}
                            </div>
                            <button onClick={() => setRepeatOpen(false)} style={styles.closeBtn} aria-label="Close">✕</button>
                        </div>
                        {repeatErr && <p style={{ color: '#c62828' }}>{repeatErr}</p>}
                        {!repeatData && !repeatErr && <p style={styles.empty}>Loading…</p>}
                        {repeatData && (
                            <>
                                <div style={{ display: 'flex', gap: 8, margin: '14px 0' }}>
                                    <input value={repeatQ} onChange={e => setRepeatQ(e.target.value)} placeholder="Search name or phone"
                                        style={{ flex: 1, padding: '9px 12px', border: '1px solid #dde1e6', borderRadius: 8, fontSize: 14 }} />
                                    <button onClick={downloadRepeat} disabled={!repeatRows.length} style={styles.viewAllBtn}>Download CSV</button>
                                </div>
                                <div style={{ overflow: 'auto', maxHeight: '55vh' }}>
                                    <table style={styles.table}>
                                        <thead><tr>
                                            <th style={styles.th}>Customer</th>
                                            <th style={styles.th}>{repeatData.kind === 'service' ? 'Bookings this period' : 'Orders this period'}</th>
                                            <th style={styles.th}>{repeatData.kind === 'service' ? 'All bookings' : 'All orders'}</th>
                                            <th style={styles.th}>{repeatData.kind === 'service' ? 'Revenue' : 'Spent'}</th>
                                            <th style={styles.th}>First</th>
                                            <th style={styles.th}>Last</th>
                                        </tr></thead>
                                        <tbody>
                                            {repeatRows.map((c, i) => (
                                                <tr key={i}>
                                                    <td style={styles.td}><strong>{c.name}</strong><div style={{ fontSize: 12, color: '#8e9eab' }}>{c.phone || ''}</div></td>
                                                    <td style={styles.td}>{c.in_period}</td>
                                                    <td style={styles.td}>{c.lifetime}</td>
                                                    <td style={styles.td}>{money(c.spent)}</td>
                                                    <td style={styles.td}>{fmtDate(c.first_at)}</td>
                                                    <td style={styles.td}>{fmtDate(c.last_at)}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                    {repeatRows.length === 0 && <p style={styles.empty}>{repeatQ ? 'No match.' : 'No repeat customers in this period.'}</p>}
                                </div>
                                {repeatData.truncated && <p style={{ fontSize: 12, color: '#8e9eab' }}>Showing the top 200 by number of orders.</p>}
                                <p style={{ fontSize: 12, color: '#8e9eab', margin: '10px 0 0' }}>Spent counts delivered orders only. Cancelled and returned orders are left out.</p>
                            </>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
};

const styles = {
    container: { display: 'flex', minHeight: '100vh', background: '#f0f2f5' },
    main: { flex: 1, padding: window.innerWidth <= 900 ? '60px 16px 16px' : '30px', marginLeft: window.innerWidth <= 900 ? 0 : 260 },
    header: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '30px' },
    headerRight: { display: 'flex', gap: '12px', alignItems: 'center' },
    dateRange: { padding: '8px 16px', background: 'white', borderRadius: '8px', fontSize: '14px', color: '#666' },
    statsGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '20px', marginBottom: '24px' },
    returnCard: { border: '2px solid #ffb74d', marginBottom: '20px', maxWidth: '340px' },
    statCard: { background: 'white', padding: '24px', borderRadius: '16px', display: 'flex', alignItems: 'center', gap: '16px', boxShadow: '0 2px 12px rgba(0,0,0,0.06)', cursor: 'pointer', transition: 'transform 0.2s' },
    iconBox: { width: '56px', height: '56px', borderRadius: '14px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '28px' },
    statValue: { fontSize: '28px', fontWeight: 'bold', color: '#1a1a2e' },
    statLabel: { fontSize: '14px', color: '#8e9eab' },
    statChange: { fontSize: '12px', color: '#2ecc71', marginTop: '4px' },
    quickActions: { background: 'white', padding: '24px', borderRadius: '16px', boxShadow: '0 2px 12px rgba(0,0,0,0.06)', marginBottom: '30px' },
    actionsGrid: { display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '16px', marginTop: '16px' },
    actionBtn: { padding: '20px', border: '2px solid #f0f2f5', borderRadius: '12px', background: '#fafafa', cursor: 'pointer', fontSize: '14px', fontWeight: '600', textAlign: 'center', transition: 'all 0.3s' },
    recentOrders: { marginBottom: 24, background: 'white', borderRadius: '16px', boxShadow: '0 2px 12px rgba(0,0,0,0.06)', overflow: 'hidden' },
    recentHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '20px 24px', borderBottom: '1px solid #f0f2f5' },
    viewAllBtn: { padding: '8px 16px', background: 'transparent', color: '#667eea', border: '1px solid #667eea', borderRadius: '8px', cursor: 'pointer', fontSize: '13px', fontWeight: '600' },
    tableContainer: { overflow: 'auto', padding: '0 24px 12px' },
    table: { width: '100%', borderCollapse: 'collapse' },
    viewBtn: { padding: '6px 14px', background: '#667eea', color: '#fff', border: 'none', borderRadius: '6px', fontSize: '12px', fontWeight: '600', cursor: 'pointer' },
    loading: { textAlign: 'center', padding: '40px', color: '#666' },
};

Object.assign(styles, {
    overlay: { position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', zIndex: 1200, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 },
    modal: { background: '#fff', borderRadius: 16, padding: 24, width: '100%', maxWidth: 820, maxHeight: '90vh', overflow: 'hidden', boxShadow: '0 10px 40px rgba(0,0,0,0.25)' },
    closeBtn: { border: 'none', background: '#f0f2f5', borderRadius: 8, width: 34, height: 34, cursor: 'pointer', fontSize: 16 },
    th: { textAlign: 'left', padding: '8px 10px', fontSize: 12, color: '#8e9eab', borderBottom: '1px solid #eef0f4', position: 'sticky', top: 0, background: '#fff' },
    td: { padding: '10px', fontSize: 14, borderBottom: '1px solid #f3f4f6', verticalAlign: 'top' },
    card: { background: 'white', padding: '20px 24px', borderRadius: 16, boxShadow: '0 2px 12px rgba(0,0,0,0.06)', marginBottom: 24 },
    h3: { margin: 0, fontSize: 16 },
    rangeBox: { display: 'flex', background: 'white', borderRadius: 10, padding: 4, gap: 4 },
    rangeBtn: { border: 'none', background: 'transparent', padding: '8px 14px', borderRadius: 8, cursor: 'pointer', fontSize: 13, color: '#666' },
    rangeBtnOn: { background: '#667eea', color: '#fff', fontWeight: 600 },
    attnRow: { display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px', border: '1px solid', borderRadius: 12, cursor: 'pointer', fontSize: 14 },
    statSub: { fontSize: 12, color: '#8e9eab', marginTop: 4 },
    twoCol: { display: 'grid', gridTemplateColumns: window.innerWidth <= 900 ? '1fr' : '3fr 2fr', gap: 24 },
    chart: { display: 'flex', alignItems: 'flex-end', gap: 2, height: 160, marginTop: 16 },
    barWrap: { flex: 1, height: '100%', display: 'flex', alignItems: 'flex-end' },
    bar: { width: '100%', background: '#667eea', borderRadius: '3px 3px 0 0', minWidth: 2 },
    axis: { display: 'flex', justifyContent: 'space-between', fontSize: 11, color: '#8e9eab', marginTop: 6 },
    track: { height: 6, background: '#eef0f4', borderRadius: 3, marginTop: 4 },
    fill: { height: 6, background: '#2ecc71', borderRadius: 3 },
    empty: { color: '#8e9eab', fontSize: 14, margin: '16px 0 0' },
    pipeline: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))', gap: 12, marginTop: 14 },
    pipeItem: { padding: 14, border: '1px solid #eef0f4', borderRadius: 12, cursor: 'pointer', textAlign: 'center' },
});

export default Dashboard;
