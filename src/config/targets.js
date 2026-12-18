// Target maths for the dashboard. Days are counted in Indian time (IST), the way the owner thinks about dates.
const DAY = 86400000;

export function windowOf(t) {
    const start = new Date(`${String(t.start_date).slice(0, 10)}T00:00:00+05:30`);
    return { start, end: new Date(start.getTime() + Number(t.days) * DAY) };
}

// items: [{ created_at, live }]  (tenants of a category, or stores of a type)
export function progress(t, items, now = new Date()) {
    const { start, end } = windowOf(t);
    const inWin = items.filter(i => { const d = new Date(i.created_at); return d >= start && d < end; });
    const signups = inWin.length;
    const live = inWin.filter(i => i.live).length;
    const main = t.live_target ? { actual: live, target: t.live_target } : { actual: signups, target: t.signup_target };
    const elapsed = Math.min(1, Math.max(0, (now - start) / (end - start)));
    const daysLeft = Math.max(0, Math.ceil((end - now) / DAY));
    let status;
    if (now < start) status = 'upcoming';
    else if (main.actual >= main.target) status = now >= end ? 'hit' : 'achieved';
    else if (now >= end) status = 'missed';
    else if (elapsed > 0.1 && main.actual < main.target * elapsed * 0.8) status = 'behind';
    else status = 'on_track';
    return { signups, live, status, daysLeft, elapsed, mainActual: main.actual, mainTarget: main.target, start, end };
}

export const STATUS_LABEL = {
    upcoming: ['Not started', '#475467', '#f2f4f7'], on_track: ['On track', '#067647', '#ecfdf3'],
    behind: ['Behind', '#b42318', '#fef3f2'], achieved: ['Target reached', '#067647', '#d1fadf'],
    hit: ['Hit', '#067647', '#d1fadf'], missed: ['Missed', '#b42318', '#fee4e2'],
};

// Which target to show in a table row: a running one first, else the most recent.
export function pickTarget(list, now = new Date()) {
    if (!list.length) return null;
    const running = list.filter(t => { const { start, end } = windowOf(t); return now >= start && now < end; });
    return (running.length ? running : list)[0]; // list is newest first
}

export const todayIST = () => new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10);
