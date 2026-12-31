// Quick menu, the pure part (tests/quickMenu.test.js). What a phone remembers for one person:
//   { user, auto, on: [names], off: [names], order: [names], uses: { "2026-12": { Stock: 24 } } }
// A page is known by its Menu name ("Stock"). A name that is gone (no permission now) is simply not shown.
export const FIRST = ['Stock', 'Bookings', 'Rigs I hire', 'Bits', 'Hammers', 'Staff', 'Rates & slabs']; // in the bar until the person chooses
export const HIDE = ['Expenses']; // already in the bottom bar
export const JOIN_AT = 4; // opened this often lately = comes into the bar by itself
export const MAX = 8;

// "Tools" became Bits and Hammers (owner, 25 Dec 2026): what a person chose or used counts for both.
// "Money" became Profit & Loss (31 Dec 2026).
const apart = (n) => (n === 'Tools' ? ['Bits', 'Hammers'] : n === 'Money' ? ['Profit & Loss'] : [n]);
const names = (x) => (Array.isArray(x) ? [...new Set(x.filter((n) => typeof n === 'string').flatMap(apart))] : []);
const month = (now) => { const d = new Date(now); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
const before = (m) => { const [y, n] = m.split('-').map(Number); return n === 1 ? `${y - 1}-12` : `${y}-${String(n - 1).padStart(2, '0')}`; };

/** Whatever was saved (or damaged) → a state that is safe to use. Another person on this phone starts fresh. */
export function readState(raw, user = '') {
    let s = null;
    try { s = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch { /* damaged: start again */ }
    if (!s || typeof s !== 'object' || Array.isArray(s) || (s.user || '') !== user) s = {};
    const uses = {};
    for (const [m, list] of Object.entries(s.uses && typeof s.uses === 'object' ? s.uses : {})) {
        if (!/^\d{4}-\d\d$/.test(m) || !list || typeof list !== 'object') continue;
        uses[m] = {};
        for (const [name, n] of Object.entries(list)) if (Number.isFinite(n) && n > 0) for (const x of apart(name)) uses[m][x] = (uses[m][x] || 0) + n;
    }
    return { user, auto: s.auto !== false, on: names(s.on), off: names(s.off), order: names(s.order), uses };
}

/** One more opening of a page. Only this month and the last one are kept. */
export function noteUse(s, name, now = Date.now()) {
    const m = month(now);
    const cur = s.uses[m] || {};
    const uses = { [m]: { ...cur, [name]: (cur[name] || 0) + 1 } };
    if (s.uses[before(m)]) uses[before(m)] = s.uses[before(m)];
    return { ...s, uses };
}
export const timesNow = (s, name, now = Date.now()) => s.uses[month(now)]?.[name] || 0;
/** This month counts full, the last month half: a page not used any more goes back slowly. */
export const weight = (s, name, now = Date.now()) => timesNow(s, name, now) + (s.uses[before(month(now))]?.[name] || 0) / 2;

/** pages = names this person can open now, in Menu order → { bar, more } */
export function split(s, pages, now = Date.now()) {
    const all = pages.filter((n) => !HIDE.includes(n));
    const w = (n) => weight(s, n, now);
    const own = s.on.length > 0 || s.off.length > 0;
    const first = FIRST.filter((n) => all.includes(n));
    for (const n of all) if (!own && first.length < 3 && !first.includes(n)) first.push(n); // someone with few pages still gets a bar
    const isIn = (n) => !s.off.includes(n) && (s.on.includes(n) || first.includes(n) || (s.auto && w(n) >= JOIN_AT));
    const base = [...new Set([...s.order, ...FIRST, ...all])].filter((n) => all.includes(n)); // own order, then the usual one
    let bar = base.filter(isIn);
    if (s.auto) bar = bar.map((n, i) => [n, i]).sort((a, b) => w(b[0]) - w(a[0]) || a[1] - b[1]).map(([n]) => n);
    bar = bar.slice(0, MAX);
    return { bar, more: base.filter((n) => !bar.includes(n)).sort((a, b) => w(b) - w(a)) };
}

/** Show or hide one page. */
export function toggle(s, name, show) {
    const without = (l) => l.filter((n) => n !== name);
    return { ...s, on: show ? [...without(s.on), name] : without(s.on), off: show ? without(s.off) : [...without(s.off), name] };
}
/** Up (-1) or down (+1). The order is the person's own from now on, so "Most used first" goes off. */
export function move(s, bar, name, by) {
    const i = bar.indexOf(name); const j = i + by;
    if (i < 0 || j < 0 || j >= bar.length) return s;
    const order = [...bar];
    [order[i], order[j]] = [order[j], order[i]];
    // What is in the bar now stays there: with "Most used first" off nothing comes or goes by itself.
    return { ...s, auto: false, order, on: [...new Set([...s.on, ...bar])] };
}
/** "Most used first" on or off: the pages in the bar stay. */
export const setAuto = (s, bar, auto) => (auto ? { ...s, auto: true } : { ...s, auto: false, order: [...bar], on: [...new Set([...s.on, ...bar])] });

/** The message to show: today inside its days, and not closed on this phone. */
export function noticeNow(n, closed, today) {
    if (!n || typeof n !== 'object' || !n.id || typeof n.title !== 'string' || !n.title.trim()) return null;
    if ((n.from && today < n.from) || (n.till && today > n.till)) return null;
    return (Array.isArray(closed) ? closed : []).map(String).includes(String(n.id)) ? null : n;
}
/** All messages to show today, five at most, each once. box = what the phone keeps; an app before 2.145 kept only one (`notice`). */
export function noticesNow(box, today) {
    const list = Array.isArray(box?.notices) ? box.notices : [box?.notice];
    const ids = new Set();
    return list.filter((n) => noticeNow(n, box?.closed, today) && !ids.has(String(n.id)) && ids.add(String(n.id))).slice(0, 5);
}
