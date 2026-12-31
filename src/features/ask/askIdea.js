// One idea a day (owner, 31 Dec 2026: "every day one idea: how to earn more, where the expense can come down"; picked B: one line on Home).
// Pure, tests/askIdea.test.js. Only from the owner's own numbers; nothing worth saying = nothing is said; nothing before the first 5 bills.
//   ideasOf(f)            every idea that is true today: { id, kind, w (₹ a month it is about), line, head, s, title, rows, look, art, go, m, unit }
//   pickIdea(list, mem)   the one of today: the most money first, not one of the last 14 days, a kind that was "Not useful" counts half each time
//   resultOf(mem, f)      7 days after "I will do it": did it come down?
// f = { today, rigs, bills: [{ day, rig, ft, total, disc, place }], quotes: [{ day, total }], diesel: [{ day, rig, amt }], spend: [{ day, key, label, amt }],
//       buys: [{ day, shop, size, ft, amt }], depth: [{ label, n, ft, perFt }], dues: [{ name, due, days, id }], pipes: [{ rig, left, day }] }
import { plusDays, daysBetween } from './askTime.js';

export const FIRST_BILLS = 5;
const REST_DAYS = 14; const AGAIN = 7;
const n0 = (v) => Math.round(Number(v) || 0);
export const rupees = (v) => `₹${n0(v).toLocaleString('en-IN')}`;
const round = (v) => { const k = v >= 5000 ? 500 : 100; return Math.max(k, Math.round(v / k) * k); };
const sum = (l, f) => l.reduce((t, x) => t + (Number(f(x)) || 0), 0);
const after = (l, from, to = '9') => l.filter((x) => x.day >= from && x.day <= to);

/** Diesel for one foot of every rig since a day: [{ rig, name, ft, amt, n, per }] */
function dieselFeet(f, from) {
    return (f.rigs.length ? f.rigs : [{ id: null, name: '' }]).map((r) => {
        const mine = (x) => f.rigs.length < 2 || x.rig === r.id; const b = after(f.bills, from).filter((x) => mine(x) && x.ft > 0);
        const ft = sum(b, (x) => x.ft); const amt = sum(after(f.diesel, from).filter(mine), (x) => x.amt);
        return { id: r.id, name: r.name, ft, amt, n: b.length, per: ft ? amt / ft : 0 };
    });
}
const IDEAS = {
    dieselrig(f) { // one rig burns more than another
        const l = dieselFeet(f, plusDays(f.today, -44)).filter((x) => x.n >= 4 && x.ft >= 1500 && x.amt > 0).sort((a, b) => a.per - b.per);
        const best = l[0]; const most = l[l.length - 1]; if (l.length < 2 || most.per < best.per * 1.1 || most.per > best.per * 3) return null; // 3 times: something was not written
        const w = ((most.per - best.per) * most.ft * 30) / 45;
        return {
            key: most.id, w, art: 'fuel', go: 'diesel', line: `${most.name} burns more diesel: about ${rupees(round(w))} a month`, head: `You could save about ${rupees(round(w))} a month`, s: `If ${most.name} burns as little as ${best.name}`, title: 'Diesel for one foot, last 45 days',
            rows: l.slice(-6).map((x) => ({ t: x.name, s: `${n0(x.ft).toLocaleString('en-IN')} ft drilled`, e: rupees(x.per), v: x.per, bad: x === most })),
            look: ['Ask the operator: is the engine on while they wait?', 'Check the compressor: air filter, oil and hose leaks.', 'Is every litre going into the tank? Look at the bunk bills.'], m: most.per, unit: 'a foot', what: `Diesel of ${most.name}`
        };
    },
    dieselup(f) { // more than the months before
        const from = plusDays(f.today, -29); const out = f.rigs.length > 1 ? f.rigs : [{ id: null, name: '' }];
        const l = out.map((r) => {
            const mine = (x) => f.rigs.length < 2 || x.rig === r.id; const old = [plusDays(from, -90), plusDays(from, -1)];
            const at = (a, z) => { const b = after(f.bills, a, z).filter((x) => mine(x) && x.ft > 0); const ft = sum(b, (x) => x.ft); return { n: b.length, ft, per: ft ? sum(after(f.diesel, a, z).filter(mine), (x) => x.amt) / ft : 0 }; };
            return { r, now: at(from, f.today), was: at(...old) };
        }).filter((x) => x.now.n >= 4 && x.was.n >= 6 && x.was.per > 0 && x.now.per > x.was.per * 1.12 && x.now.per < x.was.per * 3).sort((a, b) => (b.now.per - b.was.per) * b.now.ft - (a.now.per - a.was.per) * a.now.ft)[0];
        if (!l) return null; const w = (l.now.per - l.was.per) * l.now.ft; const name = l.r.name ? `${l.r.name}: ` : '';
        return {
            key: l.r.id || 'all', w, art: 'fuel', go: 'diesel', line: `${name}${name ? 'diesel' : 'Diesel'} went up: about ${rupees(round(w))} more this month`, head: `About ${rupees(round(w))} more diesel in 30 days`, s: `${name}for every foot, against the 3 months before`, title: 'Diesel for one foot',
            rows: [{ t: '3 months before', e: rupees(l.was.per), v: l.was.per }, { t: 'Last 30 days', e: rupees(l.now.per), v: l.now.per, bad: true }],
            look: ['Was the rock harder than before? Then it is normal.', 'Check the compressor: air filter, oil and hose leaks.', 'An old hammer or a worn bit drills slower and burns more.'], m: l.now.per, unit: 'a foot', what: `Diesel${l.r.name ? ` of ${l.r.name}` : ''}`
        };
    },
    depth(f) { // a deep bore earns less for a foot
        const l = f.depth.filter((x) => x.n >= 3 && Number.isFinite(x.perFt)); const deep = l[l.length - 1]; const best = l.slice(0, -1).sort((a, b) => b.perFt - a.perFt)[0];
        if (!deep || !best || best.perFt - deep.perFt < 5 || best.perFt < deep.perFt * 1.15) return null; const w = ((best.perFt - deep.perFt) * (deep.ft || 0)) / 3;
        return {
            key: 'deep', w: w * 0.6, art: 'ruler', go: 'pnl', line: `${deep.label}: you earn ${rupees(best.perFt - deep.perFt)} less for a foot`, head: 'Deep bores earn less for a foot', s: `${rupees(best.perFt)} in "${best.label}", only ${rupees(deep.perFt)} in "${deep.label}"`, title: 'What a foot earned, last 90 days',
            rows: l.map((x) => ({ t: x.label, s: `${x.n} bores`, e: rupees(x.perFt), v: Math.max(0, x.perFt), bad: x === deep })),
            look: ['Raise the rate of the last steps on your rate card a little.', 'Tell the customer the deep rate before you start.', 'Try a price in Profit & Loss before you say yes.'], m: 0, unit: ''
        };
    },
    discount(f) {
        const from = plusDays(f.today, -29); const now = sum(after(f.bills, from), (x) => x.disc); const was = sum(after(f.bills, plusDays(from, -90), plusDays(from, -1)), (x) => x.disc) / 3;
        if (now - was < 3000 || now < was * 1.4 || !after(f.bills, plusDays(from, -90), plusDays(from, -1)).length) return null; const many = after(f.bills, from).filter((x) => x.disc > 0);
        return {
            key: 'disc', w: now - was, art: 'tag', go: 'bills', line: `You gave ${rupees(now)} discount in 30 days`, head: `${rupees(now - was)} more discount than usual`, s: `${many.length} bill${many.length === 1 ? '' : 's'} with a discount in the last 30 days`, title: 'Discount in 30 days',
            rows: [{ t: 'Usual', e: rupees(was), v: was }, { t: 'Last 30 days', e: rupees(now), v: now, bad: true }], look: ['Say the full rate first, and one last price only once.', 'Give the pipe or the bata free instead: it costs you less.', 'Ask your staff to call you before they give a discount.'], m: now, unit: 'in 30 days', what: 'Discount'
        };
    },
    shop(f) { // the same pipe is dearer in one shop
        const by = new Map(); for (const b of after(f.buys, plusDays(f.today, -180))) { if (!b.shop || !(b.ft > 0) || !(b.amt > 0)) continue; const k = `${b.size}|${b.shop}`; const x = by.get(k) || { size: b.size, shop: b.shop, ft: 0, amt: 0 }; x.ft += b.ft; x.amt += b.amt; by.set(k, x); }
        const all = [...by.values()].map((x) => ({ ...x, per: x.amt / x.ft }));
        const best = all.map((x) => { const low = all.filter((y) => y.size === x.size).sort((a, b) => a.per - b.per)[0]; return { x, low, w: ((x.per - low.per) * x.ft) / 6 }; }).filter((y) => y.x !== y.low && y.x.per >= y.low.per * 1.04).sort((a, b) => b.w - a.w)[0];
        if (!best) return null; const { x, low, w } = best;
        return {
            key: `${x.size}|${x.shop}`, w, art: 'cylinder', go: 'dealers', line: `${x.size} pipe costs ${rupees(x.per - low.per)} a foot more at ${x.shop}`, head: `${low.shop} is ${rupees(x.per - low.per)} a foot cheaper`, s: `For ${x.size} pipes, last 6 months`, title: `${x.size} pipe, for one foot`,
            rows: all.filter((y) => y.size === x.size).sort((a, b) => a.per - b.per).slice(0, 5).map((y) => ({ t: y.shop, s: `${n0(y.ft).toLocaleString('en-IN')} ft bought`, e: rupees(y.per), v: y.per, bad: y === x })),
            look: [`Tell ${x.shop} the other price and ask for the same.`, 'Buy more pipes at once at the cheaper shop.', 'Check that both are the same thickness and make.'], m: 0, unit: ''
        };
    },
    spend(f) { // one kind of expense grew
        const from = plusDays(f.today, -29); const was = after(f.spend, plusDays(from, -90), plusDays(from, -1)); if (was.length < 10) return null;
        const by = new Map(); for (const e of after(f.spend, from)) { const x = by.get(e.key) || { key: e.key, label: e.label, now: 0, n: 0 }; x.now += e.amt; x.n += 1; by.set(e.key, x); }
        const x = [...by.values()].map((y) => ({ ...y, was: sum(was.filter((e) => e.key === y.key), (e) => e.amt) / 3 })).filter((y) => y.was > 0 && y.n >= 2 && y.now - y.was >= 3000 && y.now >= y.was * 1.4).sort((a, b) => (b.now - b.was) - (a.now - a.was))[0];
        if (!x) return null;
        return {
            key: x.key, w: x.now - x.was, art: 'receipt', go: 'expenses', line: `${x.label}: ${rupees(x.now - x.was)} more than usual this month`, head: `${x.label} costs more than usual`, s: `${x.n} entries in the last 30 days`, title: `${x.label} in 30 days`,
            rows: [{ t: 'Usual', e: rupees(x.was), v: x.was }, { t: 'Last 30 days', e: rupees(x.now), v: x.now, bad: true }], look: ['Open Expenses and look at the biggest entries.', 'Is one thing breaking again and again? Change it once.', 'Ask for the shop bill with every entry.'], m: x.now, unit: 'in 30 days', what: x.label
        };
    },
    due(f) { // money that waits
        const x = f.dues.filter((d) => d.days >= 60 && d.due >= 1000).sort((a, b) => b.due - a.due)[0]; if (!x) return null;
        const old = f.dues.filter((d) => d.days >= 60);
        return {
            key: x.id || x.name, w: x.due * 0.12, art: 'hand-coins', go: 'due', line: `${x.name}: ${rupees(x.due)} waits for ${x.days} days`, head: `Call ${x.name} today`, s: `${rupees(x.due)}, not paid for ${x.days} days`, title: 'Waiting for more than 60 days',
            rows: [...old].sort((a, b) => b.due - a.due).slice(0, 4).map((d) => ({ t: d.name, s: `${d.days} days`, e: rupees(d.due), v: d.due, bad: d === x })), look: ['Call in the morning, before they go to the field.', 'Ask for a part of it today, and a day for the rest.', 'Write that day in the bill: DrillRig reminds you.'], m: x.due, unit: '', what: `Due of ${x.name}`
        };
    },
    quotes(f) {
        const l = after(f.quotes, plusDays(f.today, -30), plusDays(f.today, -3)); if (l.length < 3) return null; const t = sum(l, (x) => x.total);
        return {
            key: 'q', w: Math.min(t * 0.03, 15000), art: 'file-text', go: 'bills', line: `${l.length} quotations wait for an answer`, head: `${rupees(t)} in ${l.length} quotations`, s: 'Not made into a bill yet, last 30 days', title: '', rows: [],
            look: ['Call the newest one first: they still remember you.', 'Ask if another rig gave a price, and which.', 'Offer a day: "Our rig is near you on Friday."'], m: 0, unit: ''
        };
    },
    place(f) { // where the work comes from
        const b = after(f.bills, plusDays(f.today, -89)).filter((x) => x.place); if (b.length < 8) return null; const by = new Map(); b.forEach((x) => { const k = x.place.toLowerCase(); const y = by.get(k) || { place: x.place, n: 0 }; y.n += 1; by.set(k, y); });
        const l = [...by.values()].sort((x, y) => y.n - x.n); const x = l[0]; if (x.n < 4 || x.n < b.length * 0.25) return null;
        return {
            key: x.place.toLowerCase(), w: 800, art: 'map-pin', go: 'customers', line: `${x.place} brings you the most bores: ${x.n} of ${b.length}`, head: `${x.place} is your best place`, s: `${x.n} of your last ${b.length} bores, 90 days`, title: 'Bores in 90 days',
            rows: l.slice(0, 4).map((y) => ({ t: y.place, e: `${y.n}`, v: y.n })), look: ['Call the old customers there: does a neighbour need a bore?', 'Give the good ones your card, or a small commission.', 'Put a board at the bore while the rig works.'], m: 0, unit: ''
        };
    }
};

export function ideasOf(f) {
    if (f.bills.length < FIRST_BILLS) return [];
    const out = [];
    for (const [kind, make] of Object.entries(IDEAS)) { const x = make(f); if (x && x.w > 0) out.push({ id: `${kind}|${x.key}`, kind, ...x, w: Math.round(x.w) }); }
    // Two ways to say the same thing: the bigger one.
    if (out.some((x) => x.kind === 'dieselrig')) return out.filter((x) => x.kind !== 'dieselup' || x.w > out.find((y) => y.kind === 'dieselrig').w).sort((a, b) => b.w - a.w);
    return out.sort((a, b) => b.w - a.w);
}
/** mem = { seen: { id: day }, no: { kind: times }, doing: [{ id, day, m, … }] } */
export function pickIdea(list, mem, today) {
    const worth = (x) => x.w * 0.5 ** (mem.no?.[x.kind] || 0);
    const busy = new Set((mem.doing || []).map((x) => x.id));
    return list.filter((x) => !busy.has(x.id) && !(mem.seen?.[x.id] && daysBetween(mem.seen[x.id], today) < REST_DAYS) && worth(x) >= 300).sort((a, b) => worth(b) - worth(a))[0] || null;
}
/** The number of an idea again, only from the days after "I will do it": null = not enough yet. */
function again(d, f) {
    const [kind, key] = [d.id.slice(0, d.id.indexOf('|')), d.id.slice(d.id.indexOf('|') + 1)]; const days = Math.max(1, daysBetween(d.day, f.today));
    if (kind === 'dieselrig' || kind === 'dieselup') { const x = dieselFeet(f, d.day).find((r) => (key === 'all' ? true : r.id === key)); return x && x.n >= 2 && x.amt > 0 ? x.per : null; }
    if (kind === 'due') { const x = f.dues.find((y) => (y.id || y.name) === key); return x ? x.due : 0; }
    if (kind === 'discount') return (sum(after(f.bills, d.day), (x) => x.disc) * 30) / days;
    if (kind === 'spend') return (sum(after(f.spend, d.day).filter((e) => e.key === key), (e) => e.amt) * 30) / days;
    return null;
}
export function resultOf(mem, f) {
    for (const d of mem.doing || []) {
        const n = daysBetween(d.day, f.today); if (n < AGAIN || !(d.m > 0)) continue;
        const now = again(d, f); if (now === null && n < 21) continue; // no new bore yet: a little longer
        if (now === null) return { drop: d.id };
        const good = now < d.m * 0.97; const bad = now > d.m * 1.03; const unit = d.unit ? ` ${d.unit}` : '';
        return {
            id: `result|${d.id}`, kind: 'result', of: d.id, art: d.art, go: d.go, w: 1e6, good, what: d.what,
            line: now === 0 && d.kind === 'due' ? `${d.what}: paid. Well done!` : `${d.what}: ${rupees(d.m)}${unit} → ${rupees(now)}`, head: now === 0 && d.kind === 'due' ? 'It is paid. Well done!' : good ? 'It came down. Well done!' : bad ? 'It went up again' : 'It is the same as before',
            s: `${d.what}, ${n} days after you started`, title: d.what, rows: [{ t: 'Before', e: rupees(d.m), v: d.m }, { t: 'Now', e: rupees(now), v: now, bad }], look: good ? ['Keep it like this.'] : d.look || [], m: 0, unit: ''
        };
    }
    return null;
}
