import React, { useEffect, useState, useCallback } from 'react';
import { storeAdminAPI } from '../services/api';

// The shop's own visitor numbers (device, browser, where people came from, pages, time, drop-off).
// Every visit is counted. Pages, time and drop-off only include visitors who pressed Allow on the storefront banner.
const RANGES = [['today', 'Today'], ['7d', '7 days'], ['30d', '30 days'], ['90d', '90 days'], ['365d', '1 year']];
const PAGE_NAMES = { home: 'Home page', category: 'Category', cart: 'Cart', checkout: 'Checkout', orders: 'My orders / bookings', profile: 'Profile', info: 'Info pages (about, policies)', other: 'Other' };
const pageName = (page, type) => {
    if (page === 'cart' && type === 'service') return 'Booking cart (choose slots)';
    if (page === 'cart' && type === 'rental') return 'Cart and rental cart';
    if (page === 'orders' && type === 'service') return 'My bookings';
    if (page === 'orders' && type === 'rental') return 'My orders and rentals';
    return PAGE_NAMES[page] || page;
};
const WHERE = [['instagram', 'Instagram'], ['facebook', 'Facebook'], ['whatsapp', 'WhatsApp'], ['youtube', 'YouTube'], ['x (twitter)', 'X (Twitter)'], ['telegram', 'Telegram'], ['other', 'Other']];
const KIND = [['influencer', 'Influencer'], ['ad', 'Paid ad'], ['post', 'Post or story'], ['bio', 'Bio link'], ['message', 'Message or broadcast']];
// Links come back from the server with source slugged to match real traffic (e.g. "x (twitter)" -> "x-twitter"),
// so look the pretty label back up for display rather than showing the raw slug in the table.
const WHERE_BY_SLUG = Object.fromEntries(WHERE.map(([v, l]) => [v.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''), l]));
const KIND_BY_VALUE = Object.fromEntries(KIND);

const nf = new Intl.NumberFormat('en-IN');
const fmtSec = (s) => { s = Math.round(Number(s) || 0); if (s < 60) return `${s}s`; const m = Math.floor(s / 60); return `${m}m ${String(s % 60).padStart(2, '0')}s`; };
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
const slug = (v) => String(v || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
const csvCell = (v) => {
    let s = v === null || v === undefined ? '' : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;          // stops spreadsheet formulas coming from visitor-controlled text
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

const card = { background: 'white', padding: '20px 24px', borderRadius: 16, boxShadow: '0 2px 12px rgba(0,0,0,0.06)', marginBottom: 24 };
const th = { textAlign: 'left', fontSize: 12, color: '#8e9eab', fontWeight: 600, padding: '8px 8px', borderBottom: '1px solid #eef0f3' };
const td = { fontSize: 14, color: '#333', padding: '10px 8px', borderBottom: '1px solid #f3f4f6' };
const btn = (on) => ({ padding: '7px 14px', borderRadius: 20, border: on ? '1px solid #25D366' : '1px solid #d9dde2', background: on ? '#25D366' : 'white', color: on ? 'white' : '#444', fontSize: 13, fontWeight: 600, cursor: 'pointer' });

function Bars({ rows, total, empty }) {
    if (!rows.length) return <p style={{ color: '#8e9eab', fontSize: 13, margin: '8px 0 0' }}>{empty || 'No data yet'}</p>;
    return (
        <div style={{ marginTop: 8 }}>
            {rows.map((r) => (
                <div key={r.name} style={{ marginBottom: 10 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, color: '#333' }}>
                        <span style={{ textTransform: 'capitalize' }}>{r.name}</span>
                        <span style={{ color: '#667' }}>{nf.format(r.visits)} · {pct(r.visits, total)}%</span>
                    </div>
                    <div style={{ height: 6, background: '#eef0f3', borderRadius: 4, marginTop: 4 }}>
                        <div style={{ width: `${Math.max(2, pct(r.visits, total))}%`, height: 6, background: '#25D366', borderRadius: 4 }} />
                    </div>
                </div>
            ))}
        </div>
    );
}

function Kpi({ label, value, hint }) {
    return (
        <div style={{ flex: '1 1 150px', background: '#f7f9fb', borderRadius: 12, padding: '14px 16px' }}>
            <div style={{ fontSize: 12, color: '#8e9eab' }}>{label}</div>
            <div style={{ fontSize: 24, fontWeight: 700, color: '#191c1e', marginTop: 4 }}>{value}</div>
            {hint && <div style={{ fontSize: 11, color: '#8e9eab', marginTop: 2 }}>{hint}</div>}
        </div>
    );
}

export default function VisitorReport({ storeId }) {
    const [range, setRange] = useState('30d');
    const [data, setData] = useState(null);
    const [err, setErr] = useState('');
    const [loading, setLoading] = useState(true);
    const [where, setWhere] = useState('instagram');
    const [kind, setKind] = useState('influencer');
    const [name, setName] = useState('');
    const [creating, setCreating] = useState(false);
    const [createErr, setCreateErr] = useState('');
    const [copiedSlug, setCopiedSlug] = useState('');

    const load = useCallback(() => {
        setLoading(true); setErr('');
        storeAdminAPI.getVisitors(storeId, { range })
            .then((res) => { if (res && res.success) setData(res.data); else { setData(null); setErr((res && res.error) || 'Could not load visitor numbers.'); } })
            .catch(() => { setData(null); setErr('Could not load visitor numbers. Please try again.'); })
            .finally(() => setLoading(false));
    }, [storeId, range]);
    useEffect(() => { load(); }, [load]);

    const createLink = async () => {
        if (!slug(name)) { setCreateErr('Give it a name first.'); return; }
        setCreating(true); setCreateErr('');
        try {
            const res = await storeAdminAPI.createTaggedLink(storeId, { name, source: where, medium: kind });
            if (res && res.success) { setName(''); load(); }
            else setCreateErr((res && res.error) || 'Could not create that link.');
        } catch (e) {
            setCreateErr('Could not create that link. Please try again.');
        } finally {
            setCreating(false);
        }
    };

    const copy = (key, text) => {
        if (!text) return;
        const done = () => { setCopiedSlug(key); setTimeout(() => setCopiedSlug(''), 1800); };
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done).catch(() => {});
        else done();
    };

    const download = () => {
        if (!data) return;
        const L = [];
        const row = (...c) => L.push(c.map(csvCell).join(','));
        row('Visitor report'); row('From', data.range.from, 'To', data.range.to);
        row('Note', 'Visits and where visitors came from count everyone. Pages, time and drop-off only include visitors who allowed tracking.'); row();
        row('Summary'); row('Visits', data.totals.visits); row('Visitors (counted per day)', data.totals.visitors);
        row('Visits that allowed tracking', data.totals.sessions); row('Allowed %', data.totals.acceptedPercent);
        row('Average time per allowed visit (seconds)', data.totals.avgSessionSeconds); row();
        row('Visits per day'); row('Date', 'Visits'); data.daily.forEach((d) => row(d.day, d.visits)); row();
        [['Devices', data.devices], ['Browsers', data.browsers], ['Operating systems', data.systems], ['Where visitors came from', data.sources]].forEach(([t, list]) => {
            row(t); row('Name', 'Visits', '%'); list.forEach((r) => row(r.name, r.visits, pct(r.visits, data.totals.visits))); row();
        });
        row('Tagged links (influencers, ads, posts)'); row('Link name', 'Link', 'Where', 'Type', 'Unique visits', 'Repeat visits');
        data.campaigns.forEach((c) => row(c.name || '', c.link || '', WHERE_BY_SLUG[c.source] || c.source || '', KIND_BY_VALUE[c.medium] || c.medium || '', c.uniqueVisits, c.repeatVisits)); row();
        row('Pages (allowed visitors only)'); row('Page', 'Views', 'Average seconds', 'Left the store here', 'Left here %');
        data.pages.forEach((p) => row(pageName(p.page, data.storeType), p.views, p.avgSeconds, p.exits, p.exitRate)); row();
        row(`Top ${noun} pages (allowed visitors only)`); row(noun, 'Views', 'Average seconds', 'Left the store here', 'Left here %');
        data.products.forEach((p) => row(p.name, p.views, p.avgSeconds, p.exits, p.exitRate)); row();
        row('Journey (allowed visitors only)'); row('Step', 'Visitors who reached it', 'Visitors who stopped here');
        data.journey.steps.forEach((st) => row(st.label, st.reached, st.isLast ? 'reached the last step' : st.stoppedHere));
        data.journey.outcomes.forEach((o) => row(`${o.label} (all customers, not only tracked ones)`, o.count));
        const blob = new Blob(['\ufeff' + L.join('\n')], { type: 'text/csv;charset=utf-8' });
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
        a.download = `visitor-report-${data.range.from}-to-${data.range.to}.csv`; a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    };

    const maxDay = data ? Math.max(1, ...data.daily.map((d) => d.visits)) : 1;
    const jr = data && data.journey;
    const steps = jr ? jr.steps : [];
    const noun = (data && data.noun) || 'product';
    const biggestStop = steps.filter((x) => !x.isLast && x.stoppedHere > 0).sort((a, b) => b.stoppedHere - a.stoppedHere)[0];

    return (
        <div data-testid="visitor-report">
            <div style={{ ...card, display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', justifyContent: 'space-between' }}>
                <div>
                    <h3 style={{ margin: 0, fontSize: 16 }}>Your store visitors</h3>
                    <p style={{ color: '#8e9eab', fontSize: 12, margin: '4px 0 0' }}>Counting starts from the day this went live. Detailed data is kept for {data ? data.retentionDays : 365} days.</p>
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                    {RANGES.map(([k, l]) => <button key={k} onClick={() => setRange(k)} style={btn(range === k)}>{l}</button>)}
                    <button onClick={download} disabled={!data} style={{ ...btn(false), opacity: data ? 1 : 0.5 }}>Download CSV</button>
                </div>
            </div>

            {loading && !data && <div style={card}>Loading…</div>}
            {err && <div style={{ ...card, color: '#c62828' }}>{err} <button onClick={load} style={{ ...btn(false), marginLeft: 8 }}>Try again</button></div>}

            {data && (
                <>
                    <div style={card}>
                        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                            <Kpi label="Visits" value={nf.format(data.totals.visits)} hint="Every person who opened your store" />
                            <Kpi label="Visitors" value={nf.format(data.totals.visitors)} hint="Different people, counted once a day" />
                            <Kpi label="Allowed tracking" value={`${data.totals.acceptedPercent}%`} hint={`${nf.format(data.totals.sessions)} visits. Pages and time use these.`} />
                            <Kpi label="Average time" value={data.totals.sessions ? fmtSec(data.totals.avgSessionSeconds) : '–'} hint="Per visit that allowed tracking" />
                        </div>
                        {data.totals.visits === 0 && (
                            <p style={{ color: '#667', fontSize: 13, margin: '14px 0 0' }}>No visits yet in this period. Share your store link, or make a tagged link below, and numbers will appear here.</p>
                        )}
                        <div style={{ marginTop: 18 }}>
                            <div style={{ fontSize: 13, color: '#667', marginBottom: 6 }}>Visits per day</div>
                            <div style={{ display: 'flex', alignItems: 'flex-end', gap: data.daily.length > 40 ? 1 : 3, height: 90 }} aria-label="Visits per day">
                                {data.daily.map((d) => (
                                    <div key={d.day} title={`${d.day}: ${d.visits}`} style={{ flex: 1, height: `${Math.max(2, (d.visits / maxDay) * 100)}%`, background: d.visits ? '#25D366' : '#e6e9ed', borderRadius: 2 }} />
                                ))}
                            </div>
                        </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 24, marginBottom: 24 }}>
                        <div style={{ ...card, marginBottom: 0 }}><h3 style={{ margin: 0, fontSize: 15 }}>Device</h3><Bars rows={data.devices} total={data.totals.visits} /></div>
                        <div style={{ ...card, marginBottom: 0 }}><h3 style={{ margin: 0, fontSize: 15 }}>Browser</h3><Bars rows={data.browsers} total={data.totals.visits} /></div>
                        <div style={{ ...card, marginBottom: 0 }}><h3 style={{ margin: 0, fontSize: 15 }}>Where visitors came from</h3><Bars rows={data.sources} total={data.totals.visits} /></div>
                    </div>

                    <div style={card}>
                        <h3 style={{ margin: 0, fontSize: 16 }}>Influencers, ads and posts</h3>
                        <p style={{ color: '#667', fontSize: 13, margin: '6px 0 12px' }}>
                            Instagram and Facebook often hide where a visit came from. To count them for sure, give each influencer or ad its own link.
                        </p>
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                            <select value={where} onChange={(e) => setWhere(e.target.value)} style={{ padding: 8, borderRadius: 8, border: '1px solid #d9dde2' }}>
                                {WHERE.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                            </select>
                            <select value={kind} onChange={(e) => setKind(e.target.value)} style={{ padding: 8, borderRadius: 8, border: '1px solid #d9dde2' }}>
                                {KIND.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                            </select>
                            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="Name, e.g. riya or diwali-sale" style={{ padding: 8, borderRadius: 8, border: '1px solid #d9dde2', flex: '1 1 200px' }} />
                            <button
                                data-testid="create-tagged-link"
                                onClick={createLink}
                                disabled={creating || !slug(name)}
                                style={{ ...btn(true), opacity: (creating || !slug(name)) ? 0.5 : 1, cursor: (creating || !slug(name)) ? 'not-allowed' : 'pointer' }}
                            >
                                {creating ? 'Creating…' : '+ Create link'}
                            </button>
                        </div>
                        {createErr && <p style={{ color: '#c0392b', fontSize: 13, margin: '8px 0 0' }}>{createErr}</p>}
                        <div style={{ overflowX: 'auto', marginTop: 16 }}>
                            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                                <thead><tr><th style={th}>Link name</th><th style={th}>Link</th><th style={th}>Where</th><th style={th}>Type</th><th style={{ ...th, textAlign: 'right' }}>Unique visits</th><th style={{ ...th, textAlign: 'right' }}>Repeat visits</th></tr></thead>
                                <tbody>
                                    {data.campaigns.length === 0 && <tr><td style={td} colSpan={6}><span style={{ color: '#8e9eab' }}>No tagged link has been used yet.</span></td></tr>}
                                    {data.campaigns.map((c, i) => (
                                        <tr key={i}>
                                            <td style={td}>{c.name || '–'}</td>
                                            <td style={td}>
                                                {c.link ? (
                                                    <button onClick={() => copy(c.slug, c.link)} style={{ border: 'none', background: 'none', color: '#1565c0', cursor: 'pointer', fontSize: 13, padding: 0, textAlign: 'left' }}>
                                                        {copiedSlug === c.slug ? 'Copied!' : c.link.replace('https://', '')}
                                                    </button>
                                                ) : '–'}
                                            </td>
                                            <td style={td}>{WHERE_BY_SLUG[c.source] || c.source || '–'}</td>
                                            <td style={td}>{KIND_BY_VALUE[c.medium] || c.medium || '–'}</td>
                                            <td style={{ ...td, textAlign: 'right' }}>{nf.format(c.uniqueVisits)}</td>
                                            <td style={{ ...td, textAlign: 'right' }}>{nf.format(c.repeatVisits)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    <div style={card}>
                        <h3 style={{ margin: 0, fontSize: 16 }}>Pages, time spent and where visitors leave</h3>
                        <p style={{ color: '#8e9eab', fontSize: 12, margin: '4px 0 10px' }}>Based on visitors who allowed tracking. “Left here” means it was the last page they saw.</p>
                        <div style={{ overflowX: 'auto' }}>
                            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                                <thead><tr><th style={th}>Page</th><th style={{ ...th, textAlign: 'right' }}>Views</th><th style={{ ...th, textAlign: 'right' }}>Average time</th><th style={{ ...th, textAlign: 'right' }}>Left here</th></tr></thead>
                                <tbody>
                                    {data.pages.length === 0 && <tr><td style={td} colSpan={4}><span style={{ color: '#8e9eab' }}>Nothing yet. This fills in as visitors allow tracking.</span></td></tr>}
                                    {data.pages.map((p) => (
                                        <tr key={p.page}><td style={td}>{pageName(p.page, data.storeType)}</td><td style={{ ...td, textAlign: 'right' }}>{nf.format(p.views)}</td><td style={{ ...td, textAlign: 'right' }}>{fmtSec(p.avgSeconds)}</td><td style={{ ...td, textAlign: 'right' }}>{nf.format(p.exits)} ({p.exitRate}%)</td></tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                        {data.products.length > 0 && (
                            <div style={{ overflowX: 'auto', marginTop: 20 }}>
                                <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 4, textTransform: 'capitalize' }}>{noun} pages</div>
                                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                                    <thead><tr><th style={{ ...th, textTransform: 'capitalize' }}>{noun}</th><th style={{ ...th, textAlign: 'right' }}>Views</th><th style={{ ...th, textAlign: 'right' }}>Average time</th><th style={{ ...th, textAlign: 'right' }}>Left here</th></tr></thead>
                                    <tbody>
                                        {data.products.map((p) => (
                                            <tr key={p.productId}><td style={td}>{p.name}</td><td style={{ ...td, textAlign: 'right' }}>{nf.format(p.views)}</td><td style={{ ...td, textAlign: 'right' }}>{fmtSec(p.avgSeconds)}</td><td style={{ ...td, textAlign: 'right' }}>{nf.format(p.exits)} ({p.exitRate}%)</td></tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>

                    <div style={card} data-testid="journey">
                        <h3 style={{ margin: 0, fontSize: 16 }}>Shopping journey: where visitors stop</h3>
                        <p style={{ color: '#8e9eab', fontSize: 12, margin: '4px 0 12px' }}>Visitors who allowed tracking, step by step. “Stopped here” is the last step they reached.</p>
                        {jr.sessions === 0 && <p style={{ color: '#667', fontSize: 13, margin: '0 0 10px' }}>Nothing yet. This fills in as visitors allow tracking.</p>}
                        {steps.map((st, i) => (
                            <div key={st.label} style={{ marginBottom: 12 }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, gap: 8, flexWrap: 'wrap' }}>
                                    <span>{i + 1}. {st.label}</span>
                                    <span style={{ color: '#667' }}>
                                        {nf.format(st.reached)}{i > 0 && steps[i - 1].reached > 0 ? ` · ${pct(st.reached, steps[i - 1].reached)}% of the step before` : ''}
                                    </span>
                                </div>
                                <div style={{ height: 8, background: '#eef0f3', borderRadius: 4, marginTop: 4 }}>
                                    <div style={{ width: `${steps[0].reached ? Math.max(st.reached ? 2 : 0, pct(st.reached, steps[0].reached)) : 0}%`, height: 8, background: '#25D366', borderRadius: 4 }} />
                                </div>
                                {!st.isLast && st.stoppedHere > 0 && (
                                    <div style={{ fontSize: 12, color: '#c62828', marginTop: 3 }}>{nf.format(st.stoppedHere)} stopped here ({pct(st.stoppedHere, jr.sessions)}% of visitors)</div>
                                )}
                            </div>
                        ))}
                        {biggestStop && (
                            <p data-testid="biggest-stop" style={{ fontSize: 13, background: '#fff6e5', border: '1px solid #ffe2a8', borderRadius: 10, padding: '10px 12px', margin: '6px 0 0', color: '#6b4a00' }}>
                                Most visitors stop after “{biggestStop.label}” ({nf.format(biggestStop.stoppedHere)} of {nf.format(jr.sessions)}). Look at what comes next on that screen.
                            </p>
                        )}
                        {jr.outcomes.map((o) => (
                            <p key={o.label} style={{ fontSize: 13, color: '#444', margin: '14px 0 0' }}>{o.label} in this period (all customers): <b>{nf.format(o.count)}</b></p>
                        ))}
                    </div>
                </>
            )}
        </div>
    );
}
