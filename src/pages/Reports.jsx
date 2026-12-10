import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import Sidebar from '../components/Sidebar';
import { storeAdminAPI } from '../services/api';

// ───────────── helpers ─────────────
const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const money = (n) => inr.format(Math.round(Number(n) || 0));
const count = (n) => new Intl.NumberFormat('en-IN').format(Number(n) || 0);
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const shortDay = (iso) => { const [, m, d] = iso.split('-'); return `${Number(d)} ${MONTHS[Number(m) - 1]}`; };
const DOW = ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const hourLabel = (h) => `${((h + 11) % 12) + 1}${h < 12 ? 'am' : 'pm'}`;
const titleCase = (s) => String(s || '').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
const isMobile = () => window.innerWidth <= 900;

const RANGES = [
    { key: 'today', label: 'Today' },
    { key: '7d', label: '7 days' },
    { key: '30d', label: '30 days' },
    { key: 'mtd', label: 'This month' },
    { key: '90d', label: '90 days' },
    { key: 'custom', label: 'Custom' },
];

const change = (now, before, comparable) => {
    if (!comparable || !before) return null;
    const pct = ((now - before) / before) * 100;
    if (!isFinite(pct)) return null;
    return Math.round(pct);
};

// ───────────── small building blocks ─────────────
const Card = ({ title, hint, children, style }) => (
    <div style={{ ...styles.card, ...style }}>
        {title && <div style={styles.cardTitle}>{title}</div>}
        {hint && <div style={styles.cardHint}>{hint}</div>}
        {children}
    </div>
);

const Tile = ({ label, value, sub, delta, tone }) => (
    <div style={styles.tile}>
        <div style={styles.tileLabel}>{label}</div>
        <div style={{ ...styles.tileValue, color: tone || '#1a1a2e' }}>{value}</div>
        <div style={styles.tileSub}>
            {delta !== null && delta !== undefined && (
                <span style={{ color: delta >= 0 ? '#2e7d32' : '#c62828', fontWeight: 700, marginRight: 6 }}>
                    {delta >= 0 ? '▲' : '▼'} {Math.abs(delta)}%
                </span>
            )}
            {sub}
        </div>
    </div>
);

const Attention = ({ tone, title, body, onClick }) => (
    <div onClick={onClick} style={{ ...styles.attention, ...(tone === 'red' ? styles.attentionRed : styles.attentionAmber), cursor: onClick ? 'pointer' : 'default' }}>
        <div style={{ fontWeight: 700, fontSize: 15 }}>{title}</div>
        <div style={{ fontSize: 13, marginTop: 4, opacity: 0.9 }}>{body}</div>
    </div>
);

// Horizontal ranked list with an inline bar; `max` is the biggest value in the list.
const RankList = ({ rows, empty }) => {
    if (!rows.length) return <div style={styles.empty}>{empty}</div>;
    const max = Math.max(...rows.map((r) => r.bar), 1);
    return (
        <div>
            {rows.map((r, i) => (
                <div key={r.key} style={styles.rankRow}>
                    <div style={styles.rankNo}>{i + 1}</div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={styles.rankTop}>
                            <span style={styles.rankName}>{r.name}</span>
                            <span style={styles.rankVal}>{r.value}</span>
                        </div>
                        <div style={styles.barTrack}><div style={{ ...styles.barFill, width: `${Math.max(3, (r.bar / max) * 100)}%` }} /></div>
                        {r.sub && <div style={styles.rankSub}>{r.sub}</div>}
                    </div>
                </div>
            ))}
        </div>
    );
};

// Plain SVG column chart — no chart library, so the page stays light on slow phones.
const Columns = ({ data, label, value, tip, height = 150, color = '#667eea' }) => {
    if (!data.length) return null;
    const max = Math.max(...data.map(value), 1);
    const W = 600; const H = height; const pad = 22;
    const bw = W / data.length;
    const every = Math.ceil(data.length / 8);
    return (
        <svg viewBox={`0 0 ${W} ${H + pad}`} style={{ width: '100%', height: 'auto', display: 'block' }} role="img">
            {data.map((d, i) => {
                const h = Math.max(2, (value(d) / max) * (H - 8));
                return (
                    <g key={i}>
                        <rect x={i * bw + bw * 0.15} y={H - h} width={bw * 0.7} height={h} rx="2" fill={color}>
                            <title>{tip(d)}</title>
                        </rect>
                        {i % every === 0 && (
                            <text x={i * bw + bw / 2} y={H + 15} textAnchor="middle" fontSize="11" fill="#8e9eab">{label(d)}</text>
                        )}
                    </g>
                );
            })}
        </svg>
    );
};

const Split = ({ parts }) => {
    const total = parts.reduce((s, p) => s + p.n, 0);
    if (!total) return <div style={styles.empty}>Nothing here yet.</div>;
    const colors = ['#667eea', '#26a69a', '#ffb74d', '#ef5350', '#8e9eab'];
    return (
        <div>
            <div style={{ display: 'flex', height: 12, borderRadius: 6, overflow: 'hidden', marginBottom: 10 }}>
                {parts.map((p, i) => <div key={p.label} style={{ width: `${(p.n / total) * 100}%`, background: colors[i % colors.length] }} title={`${p.label}: ${p.n}`} />)}
            </div>
            {parts.map((p, i) => (
                <div key={p.label} style={styles.splitRow}>
                    <span><span style={{ ...styles.dot, background: colors[i % colors.length] }} />{p.label}</span>
                    <span style={{ fontWeight: 600 }}>{count(p.n)} <span style={{ color: '#8e9eab', fontWeight: 400 }}>({Math.round((p.n / total) * 100)}%)</span></span>
                </div>
            ))}
        </div>
    );
};

const NotEnough = ({ need, have, unit }) => (
    <div style={styles.empty}>
        Busy-time patterns show up once there are {need} {unit} in the period. You have {have} so far, too few to tell a pattern from chance.
    </div>
);

// ───────────── product-store report ─────────────
const ProductReport = ({ d, go }) => {
    const s = d.summary; const at = d.attention; const need = d.thresholds.patterns;
    const sales = change(s.completed_sales, s.previous.completed_sales, s.comparable);
    const ords = change(s.orders_total, s.previous.orders_total, s.comparable);
    const dailyData = d.daily;
    const weekdayRows = [1, 2, 3, 4, 5, 6, 7].map((n) => ({ dow: n, orders: (d.weekday.find((w) => w.dow === n) || {}).orders || 0 }));
    return (
        <>
            {(at.pending_over_24h > 0 || at.delivered_unpaid > 0 || at.pending_stale_over_7d > 0) && (
                <div style={styles.attentionGrid}>
                    {at.pending_over_24h > 0 && <Attention tone="red" onClick={() => go('/orders?status=pending')}
                        title={`${count(at.pending_over_24h)} order${at.pending_over_24h > 1 ? 's' : ''} waiting more than 24 hours`}
                        body={`${money(at.pending_over_24h_value)} not yet confirmed. Customers who wait this long often cancel. Tap to open.`} />}
                    {at.delivered_unpaid > 0 && <Attention tone="amber" onClick={() => go('/orders?status=delivered')}
                        title={`${count(at.delivered_unpaid)} delivered order${at.delivered_unpaid > 1 ? 's' : ''} not marked paid`}
                        body={`${money(at.delivered_unpaid_value)} may be collected but not recorded. Check and mark them paid.`} />}
                    {at.pending_stale_over_7d > 0 && <Attention tone="amber" onClick={() => go('/orders?status=pending')}
                        title={`${count(at.pending_stale_over_7d)} order${at.pending_stale_over_7d > 1 ? 's' : ''} pending for over 7 days`}
                        body="These are probably abandoned. Review and cancel them so your numbers stay clean." />}
                </div>
            )}

            <div style={styles.tiles}>
                <Tile label="Sales (delivered)" value={money(s.completed_sales)} delta={sales}
                    sub={`${count(s.completed_count)} delivered order${s.completed_count === 1 ? '' : 's'}`} tone="#2e7d32" />
                <Tile label="Orders received" value={count(s.orders_total)} delta={ords}
                    sub={s.lost_count ? `${count(s.lost_count)} cancelled / returned` : 'none cancelled'} />
                <Tile label="Average order" value={s.avg_order_value === null ? '–' : money(s.avg_order_value)} sub="on delivered orders" />
                <Tile label="Still open" value={count(s.open_count)} sub={`${money(s.open_value)} in progress`} tone={s.open_count ? '#e65100' : undefined} />
            </div>

            {dailyData.length > 1 && (
                <Card title="Orders per day" hint="Cancelled and returned orders are not counted.">
                    <Columns data={dailyData} label={(x) => shortDay(x.day)} value={(x) => x.orders}
                        tip={(x) => `${shortDay(x.day)}: ${x.orders} order${x.orders === 1 ? '' : 's'}, ${money(x.sales)} delivered`} />
                </Card>
            )}

            <div style={styles.twoCol}>
                <Card title="Best-selling products" hint="By order value, from orders that were not cancelled.">
                    <RankList empty="No products sold in this period."
                        rows={d.top_products.map((p) => ({
                            key: p.id, name: p.name || 'Product', value: money(p.revenue), bar: p.revenue,
                            sub: `${count(p.units)} sold · in ${count(p.orders)} order${p.orders === 1 ? '' : 's'}`,
                        }))} />
                </Card>
                <Card title="Where your orders go" hint="Delivery pincode of orders that were not cancelled.">
                    <RankList empty="No delivery addresses in this period."
                        rows={d.areas.pincodes.map((a) => ({
                            key: a.pincode, name: `${a.pincode}${a.city ? ' · ' + a.city : ''}`, value: `${count(a.orders)} order${a.orders === 1 ? '' : 's'}`, bar: a.orders,
                            sub: money(a.value),
                        }))} />
                    {d.areas.orders_without_address > 0 && (
                        <div style={styles.footNote}>{count(d.areas.orders_without_address)} order{d.areas.orders_without_address === 1 ? ' has' : 's have'} no delivery address (dine-in, walk-in or pickup), so they are not in this list.</div>
                    )}
                </Card>
            </div>

            <div style={styles.threeCol}>
                <Card title="Customers" hint="Customers who ordered in this period.">
                    {d.customers.total === 0 ? <div style={styles.empty}>No customers yet.</div>
                        : <Split parts={[{ label: 'New', n: d.customers.new }, { label: 'Came back', n: d.customers.returning }]} />}
                </Card>
                <Card title="How they pay">
                    <Split parts={d.payment_mix.map((p) => ({ label: p.method === 'cod' ? 'Cash on delivery' : p.method === 'unknown' ? 'Not recorded' : titleCase(p.method), n: p.orders }))} />
                </Card>
                <Card title="Delivery speed" hint="From order to delivered.">
                    {d.delivery_speed
                        ? <div><div style={styles.bigNum}>{d.delivery_speed.median_hours < 48 ? `${d.delivery_speed.median_hours} hrs` : `${Math.round(d.delivery_speed.median_hours / 24 * 10) / 10} days`}</div>
                            <div style={styles.tileSub}>typical (median) across {count(d.delivery_speed.delivered_orders)} delivered order{d.delivery_speed.delivered_orders === 1 ? '' : 's'}</div></div>
                        : <div style={styles.empty}>No delivery times recorded in this period.</div>}
                </Card>
            </div>

            <Card title="Busiest days" hint="Which weekday brings the most orders.">
                {s.orders_total >= need
                    ? <Columns data={weekdayRows} label={(x) => DOW[x.dow]} value={(x) => x.orders} tip={(x) => `${DOW[x.dow]}: ${x.orders} orders`} height={110} color="#26a69a" />
                    : <NotEnough need={need} have={s.orders_total} unit="orders" />}
            </Card>
        </>
    );
};

// ───────────── service-store report ─────────────
const ServiceReport = ({ d, go }) => {
    const s = d.summary; const at = d.attention; const need = d.thresholds.patterns;
    const rev = change(s.completed_revenue, s.previous.completed_revenue, s.comparable);
    const bk = change(s.bookings_total, s.previous.bookings_total, s.comparable);
    const weekdayRows = [1, 2, 3, 4, 5, 6, 7].map((n) => ({ dow: n, n: (d.weekday.find((w) => w.dow === n) || {}).bookings || 0 }));
    const hourRows = d.hours.map((h) => ({ hour: h.hour, n: h.bookings }));
    return (
        <>
            {(at.bookings_to_close > 0 || at.unassigned_upcoming > 0) && (
                <div style={styles.attentionGrid}>
                    {at.bookings_to_close > 0 && <Attention tone="red" onClick={() => go('/appointments')}
                        title={`${count(at.bookings_to_close)} past booking${at.bookings_to_close > 1 ? 's' : ''} not closed out`}
                        body="Still marked pending or confirmed though the date has passed. Mark each completed, cancelled or no-show so reports stay accurate." />}
                    {at.unassigned_upcoming > 0 && <Attention tone="amber" onClick={() => go('/appointments')}
                        title={`${count(at.unassigned_upcoming)} upcoming booking${at.unassigned_upcoming > 1 ? 's' : ''} with no staff assigned`}
                        body="Assign someone before the customer arrives." />}
                </div>
            )}

            <div style={styles.tiles}>
                <Tile label="Revenue (completed)" value={money(s.completed_revenue)} delta={rev} sub={`${count(s.completed)} completed`} tone="#2e7d32" />
                <Tile label="Bookings" value={count(s.bookings_total)} delta={bk} sub={`${count(s.open)} still open`} />
                <Tile label="Average per booking" value={s.avg_per_booking === null ? '–' : money(s.avg_per_booking)} sub="on completed bookings" />
                <Tile label="No-shows" value={count(s.no_show)}
                    sub={s.no_show_rate === null ? 'rate shows after 10 finished bookings' : `${s.no_show_rate}% of finished bookings`} tone={s.no_show ? '#c62828' : undefined} />
            </div>

            {d.daily.length > 1 && (
                <Card title="Bookings per day" hint="Counted on the booking date. Cancelled bookings are not included.">
                    <Columns data={d.daily} label={(x) => shortDay(x.day)} value={(x) => x.bookings}
                        tip={(x) => `${shortDay(x.day)}: ${x.bookings} booking${x.bookings === 1 ? '' : 's'}, ${money(x.revenue)} completed`} />
                </Card>
            )}

            <div style={styles.twoCol}>
                <Card title="Most booked services" hint="Cancelled bookings are not counted.">
                    <RankList empty="No bookings in this period."
                        rows={d.top_services.map((p) => ({
                            key: p.id, name: p.name, value: `${count(p.bookings)} booking${p.bookings === 1 ? '' : 's'}`, bar: p.bookings,
                            sub: `${count(p.completed)} completed · ${money(p.revenue)}`,
                        }))} />
                </Card>
                <Card title="Your team" hint="Bookings per person. Cancelled bookings are not counted.">
                    <RankList empty="No bookings in this period."
                        rows={d.staff.map((p) => ({
                            key: `${p.id}-${p.name}`, name: p.name, value: money(p.revenue), bar: p.bookings,
                            sub: `${count(p.bookings)} booking${p.bookings === 1 ? '' : 's'} · ${count(p.completed)} completed${p.no_show ? ` · ${p.no_show} no-show` : ''}`,
                        }))} />
                </Card>
            </div>

            <div style={styles.threeCol}>
                <Card title="Customers" hint="Customers booked in this period.">
                    {d.clients.total === 0 ? <div style={styles.empty}>No customers yet.</div>
                        : <Split parts={[{ label: 'New', n: d.clients.new }, { label: 'Came back', n: d.clients.returning }]} />}
                </Card>
                <Card title="In shop or at home">
                    <Split parts={d.service_type.map((t) => ({ label: t.type === 'homevisit' ? 'Home visit' : 'In shop', n: t.bookings }))} />
                </Card>
                <Card title="Outcomes">
                    <Split parts={[
                        { label: 'Completed', n: s.completed }, { label: 'Still open', n: s.open },
                        { label: 'Cancelled', n: s.cancelled }, { label: 'No-show', n: s.no_show },
                    ].filter((x) => x.n > 0)} />
                </Card>
            </div>

            <div style={styles.twoCol}>
                <Card title="Busiest days" hint="Which weekday has the most bookings.">
                    {s.bookings_total >= need
                        ? <Columns data={weekdayRows} label={(x) => DOW[x.dow]} value={(x) => x.n} tip={(x) => `${DOW[x.dow]}: ${x.n} bookings`} height={110} color="#26a69a" />
                        : <NotEnough need={need} have={s.bookings_total} unit="bookings" />}
                </Card>
                <Card title="Busiest hours" hint="Which time of day fills up first.">
                    {s.bookings_total >= need
                        ? <Columns data={hourRows} label={(x) => hourLabel(x.hour)} value={(x) => x.n} tip={(x) => `${hourLabel(x.hour)}: ${x.n} bookings`} height={110} color="#ffb74d" />
                        : <NotEnough need={need} have={s.bookings_total} unit="bookings" />}
                </Card>
            </div>
        </>
    );
};

// ───────────── page ─────────────
const Reports = () => {
    const navigate = useNavigate();
    const [range, setRange] = useState('30d');
    const [from, setFrom] = useState('');
    const [to, setTo] = useState('');
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);   // { message, denied }
    const [mobile, setMobile] = useState(isMobile());

    useEffect(() => {
        const onResize = () => setMobile(isMobile());
        window.addEventListener('resize', onResize);
        return () => window.removeEventListener('resize', onResize);
    }, []);

    const load = useCallback(async (fresh = false) => {
        const storeId = localStorage.getItem('currentStoreId');
        if (!storeId) { navigate(`/login${window.location.search}`); return; }
        if (range === 'custom' && (!from || !to)) return;   // wait until both dates are picked
        setLoading(true); setError(null);
        try {
            const params = { range };
            if (range === 'custom') { params.from = from; params.to = to; }
            if (fresh) params.fresh = '1';
            const res = await storeAdminAPI.getAnalytics(storeId, params);
            setData(res.data);
        } catch (e) {
            setData(null);
            setError({ message: e.message || 'Could not load reports', denied: e.status === 403 });
        } finally { setLoading(false); }
    }, [range, from, to, navigate]);

    useEffect(() => { load(false); }, [load]);

    const empty = data && (data.kind === 'service' ? data.summary.bookings_total === 0 : data.summary.orders_total === 0);
    const when = data && data.generated_at ? new Date(data.generated_at).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }) : null;
    const rangeText = data ? (data.range.from === data.range.to ? shortDay(data.range.from) : `${shortDay(data.range.from)} to ${shortDay(data.range.to)}`) : '';
    const wrap = { ...styles.main, padding: mobile ? '60px 14px 20px' : '30px', marginLeft: mobile ? 0 : 260 };

    return (
        <div style={styles.container}>
            <Sidebar />
            <div className="main-content" style={wrap}>
                <div style={{ ...styles.header, flexDirection: mobile ? 'column' : 'row', alignItems: mobile ? 'stretch' : 'center' }}>
                    <div>
                        <h1>📈 Reports</h1>
                        <p style={{ color: '#8e9eab', marginTop: 4 }}>
                            {data ? `${rangeText}${when ? ` · updated ${when}` : ''}` : 'How your store is doing'}
                        </p>
                    </div>
                    <button style={styles.refresh} onClick={() => load(true)} disabled={loading}>{loading ? 'Loading…' : '↻ Refresh'}</button>
                </div>

                <div style={styles.chips}>
                    {RANGES.map((r) => (
                        <button key={r.key} onClick={() => setRange(r.key)} style={{ ...styles.chip, ...(range === r.key ? styles.chipOn : null) }}>{r.label}</button>
                    ))}
                </div>
                {range === 'custom' && (
                    <div style={styles.customRow}>
                        <label style={styles.dateLabel}>From <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} style={styles.date} /></label>
                        <label style={styles.dateLabel}>To <input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} style={styles.date} /></label>
                        {(!from || !to) && <span style={{ color: '#8e9eab', fontSize: 13 }}>Pick both dates to see the report.</span>}
                    </div>
                )}

                {error && (
                    <Card style={{ textAlign: 'center', padding: 32 }}>
                        <div style={{ fontSize: 34 }}>{error.denied ? '🔒' : '⚠️'}</div>
                        <div style={{ fontWeight: 700, margin: '8px 0' }}>{error.denied ? 'You do not have access to Reports' : 'Could not load the report'}</div>
                        <div style={{ color: '#8e9eab', marginBottom: 14 }}>{error.denied ? 'Ask the store owner to give you the Reports permission.' : error.message}</div>
                        {!error.denied && <button style={styles.refresh} onClick={() => load(true)}>Try again</button>}
                    </Card>
                )}

                {loading && !data && !error && (
                    <div style={styles.tiles}>{[1, 2, 3, 4].map((i) => <div key={i} style={{ ...styles.tile, height: 96, background: '#e9edf2' }} />)}</div>
                )}

                {data && (
                    <div style={{ opacity: loading ? 0.5 : 1, transition: 'opacity .15s' }}>
                        {empty ? (
                            <Card style={{ textAlign: 'center', padding: 36 }}>
                                <div style={{ fontSize: 34 }}>🗒️</div>
                                <div style={{ fontWeight: 700, margin: '8px 0' }}>{data.kind === 'service' ? 'No bookings in this period' : 'No orders in this period'}</div>
                                <div style={{ color: '#8e9eab' }}>Try a longer range, like 90 days.</div>
                            </Card>
                        ) : data.kind === 'service'
                            ? <ServiceReport d={data} go={navigate} />
                            : <ProductReport d={data} go={navigate} />}
                        {/* Needs-attention cards are about right now, so show them even when the period is empty */}
                        {empty && data.kind !== 'service' && (data.attention.pending_over_24h > 0 || data.attention.delivered_unpaid > 0) && (
                            <div style={{ ...styles.attentionGrid, marginTop: 16 }}>
                                {data.attention.pending_over_24h > 0 && <Attention tone="red" onClick={() => navigate('/orders?status=pending')}
                                    title={`${count(data.attention.pending_over_24h)} order${data.attention.pending_over_24h > 1 ? 's' : ''} waiting more than 24 hours`}
                                    body={`${money(data.attention.pending_over_24h_value)} not yet confirmed. Tap to open.`} />}
                                {data.attention.delivered_unpaid > 0 && <Attention tone="amber" onClick={() => navigate('/orders?status=delivered')}
                                    title={`${count(data.attention.delivered_unpaid)} delivered order${data.attention.delivered_unpaid > 1 ? 's' : ''} not marked paid`}
                                    body={`${money(data.attention.delivered_unpaid_value)} may be collected but not recorded.`} />}
                            </div>
                        )}
                        <div style={styles.footer}>
                            “Sales” counts only delivered or completed orders. Everything is shown in Indian time.
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};

const styles = {
    container: { display: 'flex', minHeight: '100vh', background: '#f0f2f5' },
    main: { flex: 1, minWidth: 0 },
    header: { display: 'flex', justifyContent: 'space-between', gap: 12, marginBottom: 18 },
    refresh: { padding: '10px 18px', background: '#667eea', color: '#fff', border: 'none', borderRadius: 8, fontWeight: 600, fontSize: 14 },
    chips: { display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 14 },
    chip: { padding: '8px 14px', borderRadius: 20, border: '1px solid #dfe3ea', background: '#fff', fontSize: 13, fontWeight: 600, color: '#4a5568' },
    chipOn: { background: '#1a1a2e', color: '#fff', borderColor: '#1a1a2e' },
    customRow: { display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap', marginBottom: 14 },
    dateLabel: { fontSize: 13, color: '#4a5568', display: 'flex', alignItems: 'center', gap: 6 },
    date: { padding: '8px 10px', border: '1px solid #dfe3ea', borderRadius: 8, fontSize: 14, background: '#fff' },
    tiles: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 14, marginBottom: 18 },
    tile: { background: '#fff', borderRadius: 16, padding: '18px 20px', boxShadow: '0 2px 12px rgba(0,0,0,0.06)' },
    tileLabel: { fontSize: 13, color: '#8e9eab', fontWeight: 600 },
    tileValue: { fontSize: 28, fontWeight: 800, margin: '6px 0 2px' },
    tileSub: { fontSize: 12.5, color: '#8e9eab' },
    card: { background: '#fff', borderRadius: 16, padding: '20px 22px', boxShadow: '0 2px 12px rgba(0,0,0,0.06)', marginBottom: 18, minWidth: 0 },
    cardTitle: { fontSize: 16, fontWeight: 700, color: '#1a1a2e' },
    cardHint: { fontSize: 12.5, color: '#8e9eab', margin: '2px 0 12px' },
    twoCol: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 18 },
    threeCol: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 18 },
    attentionGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 14, marginBottom: 18 },
    attention: { borderRadius: 14, padding: '14px 16px', border: '1px solid' },
    attentionRed: { background: '#fff4f2', borderColor: '#f5b5ab', color: '#8c2a1a' },
    attentionAmber: { background: '#fff9ec', borderColor: '#f3d58a', color: '#7a5600' },
    rankRow: { display: 'flex', gap: 12, padding: '9px 0', borderBottom: '1px solid #f1f3f6' },
    rankNo: { width: 22, height: 22, borderRadius: 11, background: '#eef0fb', color: '#667eea', fontSize: 12, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, marginTop: 2 },
    rankTop: { display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'baseline' },
    rankName: { fontWeight: 600, fontSize: 14, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
    rankVal: { fontWeight: 700, fontSize: 14, flexShrink: 0 },
    rankSub: { fontSize: 12, color: '#8e9eab', marginTop: 3 },
    barTrack: { height: 6, background: '#eef0f4', borderRadius: 3, marginTop: 5 },
    barFill: { height: 6, background: '#667eea', borderRadius: 3 },
    splitRow: { display: 'flex', justifyContent: 'space-between', fontSize: 14, padding: '5px 0' },
    dot: { display: 'inline-block', width: 10, height: 10, borderRadius: 5, marginRight: 8 },
    bigNum: { fontSize: 30, fontWeight: 800, color: '#1a1a2e' },
    empty: { color: '#8e9eab', fontSize: 13.5, padding: '6px 0', lineHeight: 1.5 },
    footNote: { fontSize: 12, color: '#8e9eab', marginTop: 10, lineHeight: 1.5 },
    footer: { fontSize: 12, color: '#8e9eab', textAlign: 'center', padding: '6px 0 24px' },
};

export default Reports;
