// Find (owner, 25 Dec 2026, canvas board 28): one search for everything, the exact match first. Pure.
// An item: { kind, id, title, sub, end, day, words: [text], nos: [bill or lorry numbers], phones: [mobile], sums: [₹] }.
export const words = (s) => String(s ?? '').toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();
const tight = (s) => words(s).replace(/ /g, '');
const digits = (s) => String(s ?? '').replace(/\D/g, '');

/** What the search looks at, made once for each item. */
export const ready = (it) => ({
    ...it,
    w: [it.title, ...(it.words || [])].map(words).filter(Boolean),
    n: (it.nos || []).map(tight).filter(Boolean),
    p: (it.phones || []).map((x) => digits(x).slice(-10)).filter((x) => x.length > 5),
    s: (it.sums || []).map((x) => String(Math.round(Number(x) || 0))).filter((x) => x !== '0')
});

/** 100 = exactly this … 40 = somewhere inside, 0 = no. */
function part(it, q) {
    let best = 0;
    const up = (n) => { if (n > best) best = n; };
    for (const n of it.n) { const tail = n.replace(/^\D+/, ''); if (n === q || tail === q) up(100); else if (n.startsWith(q) || tail.startsWith(q)) up(82); else if (q.length > 1 && n.includes(q)) up(55); }
    for (const w of it.w) {
        if (w === q) up(100); else if (w.startsWith(q)) up(80);
        else if (w.includes(` ${q}`)) up(w.split(' ').includes(q) ? 78 : 65); else if (q.length > 1 && w.includes(q)) up(40);
    }
    if (/^\d{3,}$/.test(q)) {
        for (const x of it.p) { if (x === q.slice(-10) && q.length >= 10) up(100); else if (x.startsWith(q)) up(76); else if (x.endsWith(q)) up(72); else if (q.length > 3 && x.includes(q)) up(45); }
        for (const x of it.s) if (x === q) up(74);
    }
    return best;
}
export function score(it, query) {
    const all = words(query);
    if (!all) return 0;
    let whole = Math.max(part(it, all), all.includes(' ') ? part(it, all.replace(/ /g, '')) : 0); // "ab 168", "98765 43210"
    const bits = all.split(' ');
    if (bits.length > 1 && whole < 78) { // "ravi 640": every word is somewhere
        const each = bits.map((b) => part(it, b));
        if (each.every(Boolean)) whole = Math.max(whole, Math.min(77, Math.round(each.reduce((a, b) => a + b, 0) / each.length)));
    }
    return whole;
}

/** [{ kind, n, best, items }]: the kind with the best match first, inside it the best and then the newest. */
export function search(items, query, order = []) {
    const by = new Map();
    for (const it of items) {
        const s = score(it, query);
        if (!s) continue;
        if (!by.has(it.kind)) by.set(it.kind, []);
        by.get(it.kind).push([s, it]);
    }
    const at = (k) => { const i = order.indexOf(k); return i < 0 ? 99 : i; };
    return [...by].map(([kind, l]) => {
        l.sort((a, b) => b[0] - a[0] || String(b[1].day || '').localeCompare(String(a[1].day || '')) || String(a[1].title).localeCompare(String(b[1].title)));
        return { kind, n: l.length, best: l[0][0], items: l.map((x) => x[1]) };
    }).sort((a, b) => (b.best >= 95) - (a.best >= 95) || at(a.kind) - at(b.kind));
}

/** The text cut into [{ t, hit }] so the letters that match can be shown green. */
export function hits(text, query) {
    const s = String(text ?? '');
    const qs = [...new Set(words(query).split(' ').filter(Boolean))].sort((a, b) => b.length - a.length);
    if (!qs.length) return [{ t: s, hit: false }];
    const low = s.toLowerCase();
    if (low.length !== s.length) return [{ t: s, hit: false }];
    const on = new Array(s.length).fill(false);
    for (const q of qs) for (let i = low.indexOf(q); i >= 0; i = low.indexOf(q, i + q.length)) {
        if (q.length === 1 && i > 0 && /[\p{L}\p{N}]/u.test(low[i - 1])) continue; // one letter: only where a word begins
        on.fill(true, i, i + q.length);
    }
    const out = [];
    for (let i = 0; i < s.length; i++) { const l = out[out.length - 1]; if (l && l.hit === on[i]) l.t += s[i]; else out.push({ t: s[i], hit: on[i] }); }
    return out;
}
