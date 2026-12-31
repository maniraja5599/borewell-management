// Learns what a bore costs THIS business from whatever it has entered (owner, 31 Dec 2026: "it must learn by itself").
// Pure: numbers in, numbers out (tests/learn.test.js, a simulation of made-up businesses). Read by pnlMath.js.
//
// Each cost = weights × features of the bore. It starts from a careful guess for a borewell rig (`start`, unsure by `sd`)
// and every entry pulls it to the own numbers (Bayes, the ridge form). Newer entries count more. An entry that looks
// wrong (one 0 too many) or a time with nothing entered counts less, and is told to the owner instead of believed.
const BASE = {
    // f(b, m): features of a bore b (kft = thousand feet, h = compressor hours, day = its part of a day); m = months
    diesel: { f: (b) => [1, b.h], start: [20, 72], sd: [14, 22], own: 0.09 }, // litres: the way there, and every compressor hour (compressor and rig engine together)
    staff: { f: (b, m) => [b.day, m], start: [4600, 0], sd: [1900, 26000], lump: (t) => 4000 + 0.10 * t, own: 0.12 },
    food: { f: (b) => [b.day], start: [600], sd: [450], lump: (t) => 700 + 0.12 * t, own: 0.30 },
    tools: { f: (b) => [b.kft], start: [14500], sd: [6500], own: 0.10 } // bit and hammer wear, ₹ for a thousand feet
};
export const COSTS = Object.freeze(Object.keys(BASE));
const HOURS = { f: (b) => [b.kft, b.q ?? b.kft * b.kft], start: [9.3, 2.6], sd: [2.6, 2.4], own: 0.13 }; // compressor hours of a bore from its feet; deeper = slower
export const START_PRICE = 92; // ₹ for a litre, until diesel is entered
const BACK = 12; // months looked at
const SPAN = 30; // days of one of them

const sum = (list, f) => list.reduce((t, x) => t + f(x), 0);
const dot = (a, b) => a.reduce((t, v, i) => t + v * b[i], 0);
const middle = (list, at = 0.5) => { const s = [...list].sort((a, b) => a - b); return s[Math.floor((s.length - 1) * at)]; };

/** A small symmetric system A·x = b (Gauss): the answer and the inverse. */
function solve(A, b) {
    const n = b.length;
    const M = A.map((r, i) => [...r, ...b.map((_, j) => (i === j ? 1 : 0)), b[i]]);
    for (let i = 0; i < n; i++) {
        let p = i;
        for (let r = i + 1; r < n; r++) if (Math.abs(M[r][i]) > Math.abs(M[p][i])) p = r;
        [M[i], M[p]] = [M[p], M[i]];
        const d = M[i][i];
        for (let c = i; c <= 2 * n; c++) M[i][c] /= d;
        for (let r = 0; r < n; r++) {
            const k = r === i ? 0 : M[r][i];
            if (k) for (let c = i; c <= 2 * n; c++) M[r][c] -= k * M[i][c];
        }
    }
    return { x: M.map((r) => r[2 * n]), inv: M.map((r) => r.slice(n, 2 * n)) };
}

/** obs: [{ x, y, sd, age }] → weights w, how unsure they are (inv), and how many entries taught it (n). */
function learn(model, obs, half = 150) {
    const { start, sd } = model;
    const n = start.length;
    let w = start;
    let inv = null;
    let k = obs.map(() => 1);
    let scale = 1;
    // First the usual level by the middle one of y ÷ start: one entry typed wrong cannot pull it.
    if (obs.length >= 3) { const m = middle(obs.map((o) => o.y / Math.max(1, dot(o.x, start))), 0.6); w = start.map((s) => s * Math.min(2.5, Math.max(0.35, m))); }
    for (let t = 0; t < 8; t++) {
        const z = obs.map((o) => (o.y - dot(o.x, w)) / (o.sd * scale));
        // low = a part not entered, high = typed wrong. Both count less, low sooner: people forget more than they invent.
        k = z.map((v) => (v < -1.5 ? (1.5 / -v) ** 3 : v > 2.5 ? (2.5 / v) ** 3 : 1));
        const A = start.map((_, i) => start.map((__, j) => (i === j ? 1 / sd[i] ** 2 : 0)));
        const b = start.map((s, i) => s / sd[i] ** 2);
        obs.forEach((o, q) => {
            const p = k[q] * 2 ** (-(o.age || 0) / half) / (o.sd * scale) ** 2;
            for (let i = 0; i < n; i++) { b[i] += p * o.x[i] * o.y; for (let j = 0; j < n; j++) A[i][j] += p * o.x[i] * o.x[j]; }
        });
        const s = solve(A, b);
        w = s.x;
        inv = s.inv;
        const eff = sum(k, (v) => v);
        const r2 = obs.reduce((v, o, i) => v + k[i] * ((o.y - dot(o.x, w)) / o.sd) ** 2, 0);
        scale = Math.min(2.5, Math.max(0.5, Math.sqrt((3 + r2) / (3 + eff))));
    }
    return { w, inv, n: obs.length };
}
/** What a model says for features x: { y, sd }. */
function guess(model, L, x) {
    const y = Math.max(0, dot(x, L.w));
    let v = 0;
    for (let i = 0; i < x.length; i++) for (let j = 0; j < x.length; j++) v += x[i] * L.inv[i][j] * x[j];
    return { y, sd: Math.sqrt(Math.max(0, v) + (model.own * y) ** 2) };
}

// ------------------------------------------------------------------ diesel, from fill to fill
const TIMES = Array.from({ length: 64 }, (_, i) => 0.35 * (3 / 0.35) ** (i / 63)); // how many times the start number
const FORGOT = [[0, 0.45], [0.05, 0.1], [0.1, 0.1], [0.2, 0.1], [0.3, 0.09], [0.4, 0.08], [0.5, 0.05], [0.6, 0.03]]; // part of the fills never entered, how likely
const TANKS = [50, 100, 170]; // how full a tank is filled differs by this much
/** gaps: [{ e expected litres, y litres filled, w weight }] → how many times the start number is really used (m ± sd), and the part of the fills that was not entered (miss). */
function fillsFit(gaps) {
    const cells = [];
    let best = -Infinity;
    TIMES.forEach((th, a) => TANKS.forEach((tank) => {
        const L = FORGOT.map(([, pp]) => Math.log(pp) - 0.5 * (Math.log(th) / 0.36) ** 2);
        for (const { e, y, w } of gaps) {
            // one fill holds the use of 1, 2, 3 or 4 fills when some were not entered
            const near = [1, 2, 3, 4].map((k) => { const u = (th * e) / k; const v = tank * tank + (0.12 * u) ** 2; return Math.exp(-0.5 * (y - u) ** 2 / v) / Math.sqrt(v); });
            FORGOT.forEach(([p], b) => {
                const d = p ? (1 - p) * (near[0] + p * (near[1] + p * (near[2] + p * near[3]))) : near[0];
                L[b] += w * Math.log(0.97 * d + 0.03 / (6 * e + 600));
            });
        }
        L.forEach((v, b) => { cells.push([a, b, v]); if (v > best) best = v; });
    }));
    let all = 0; let m = 0; let m2 = 0; let miss = 0;
    for (const [a, b, L] of cells) { const v = Math.exp(L - best); all += v; m += v * TIMES[a]; m2 += v * TIMES[a] ** 2; miss += v * FORGOT[b][0]; }
    m /= all;
    return { m, sd: Math.sqrt(Math.max(0, m2 / all - m * m)), miss: miss / all };
}

/**
 * bores: [{ id, t (day number), rig, ft, q? (thousand feet squared, added up: several bores on one bill), hrs?, litres?, staff?, food?, tools?, sure?: { diesel: true … } }]
 *        litres, staff, food, tools only when they were entered for this bore; sure = the owner typed it with the pencil
 * spend: [{ id, t, g: diesel | staff | food | tools, amount, litres?, rig? }]   (no rig on any = one tank for all)
 * today: a day number.
 * → { price, models, hours, perMonth, miss, odd: [{ g, id, t, y, usual }], gaps: [{ g, from, to, rig, bores }], n (bores) }
 */
export function learnAll({ bores = [], spend = [], today, price = START_PRICE }) {
    const inTime = bores.filter((b) => b.t <= today && b.ft > 0);
    const key = (b) => `${b.rig}|${b.t}`;
    const onDay = new Map();
    for (const b of inTime) onDay.set(key(b), (onDay.get(key(b)) || 0) + 1);
    const B = inTime.map((b) => ({ ...b, kft: b.ft / 1000, day: 1 / onDay.get(key(b)) })).sort((a, b) => a.t - b.t);
    const S = spend.filter((e) => e.t <= today && e.amount > 0);
    const first = B.length ? B[0].t : today;
    const out = { today, models: {}, odd: [], gaps: [], miss: 0, n: B.length };

    // ₹ a litre through time: the last litres bought before that day
    const bought = S.filter((e) => e.g === 'diesel' && e.litres > 0 && e.amount / e.litres > 50 && e.amount / e.litres < 200).sort((a, b) => a.t - b.t);
    const priceOn = (t) => { let p = bought.length ? bought[0].amount / bought[0].litres : price; for (const e of bought) { if (e.t > t) break; p = e.amount / e.litres; } return p; };
    out.priceOn = priceOn;
    out.price = priceOn(today);
    out.fills = bought.length;

    const timed = B.filter((b) => b.hrs > 0);
    out.hours = learn(HOURS, timed.map((b) => ({ x: HOURS.f(b), y: b.hrs, sd: Math.max(0.3, HOURS.own * dot(HOURS.f(b), HOURS.start)), age: today - b.t })));
    for (const b of B) b.h = b.hrs || guess(HOURS, out.hours, HOURS.f(b)).y;

    // One 0 too many: far above what this business writes, and a tenth of it fits. Counted as a tenth, and shown to the owner.
    const tenth = new Map();
    for (const g of COSTS) {
        const E = S.filter((e) => e.g === g);
        if (E.length < 6) continue;
        const all = E.map((e) => e.amount).sort((a, b) => a - b);
        const high = all[Math.floor(all.length * 0.9)];
        const mid = all[Math.floor(all.length / 2)];
        for (const e of E) if (!e.sure && e.amount > 3 * high && e.amount > 6 * mid && e.amount / 10 > all[0] * 0.8) { tenth.set(e, 0.1); out.odd.push({ g, id: e.id, t: e.t, y: e.amount, usual: mid }); }
    }
    const amt = (e) => e.amount * (tenth.get(e) || 1);
    const lit = (e) => (e.litres > 0 ? e.litres * (tenth.get(e) || 1) : amt(e) / priceOn(e.t));

    // Diesel from fill to fill, each rig on its own: what went in was used by the bores since the fill before.
    const D = BASE.diesel;
    const fuel = [];
    {
        const F = S.filter((e) => e.g === 'diesel');
        const gaps = [];
        const steps = [];
        for (const r of new Set(F.map((e) => e.rig ?? null))) {
            const mine = B.filter((b) => r === null || b.rig === r);
            const days = new Map();
            for (const x of F) if ((x.rig ?? null) === r) days.set(x.t, (days.get(x.t) || 0) + lit(x));
            let from = null; let y = 0; let e = 0; let i = 0;
            for (const [d, l] of [...days].sort((a, b) => a[0] - b[0])) {
                if (from === null) { from = d; while (i < mine.length && mine[i].t <= d) i++; continue; }
                let n = 0; const start = from;
                while (i < mine.length && mine[i].t <= d) { e += dot(D.f(mine[i]), D.start); n++; i++; }
                y += l;
                from = d;
                steps.push({ rig: r, from: start, to: d, e, y, n });
                if (e >= 40) { gaps.push({ e, y, at: d }); e = 0; y = 0; }
            }
        }
        if (gaps.length) {
            const newest = gaps.sort((a, b) => a.at - b.at).slice(-60);
            const aged = (half) => newest.map((v) => ({ ...v, w: 2 ** (-(today - v.at) / half) }));
            let f = fillsFit(aged(150));
            // Changed? A new place or an old compressor: believe the last weeks.
            const near = newest.filter((v) => today - v.at <= 50);
            const old = newest.filter((v) => today - v.at > 50);
            if (near.length >= 5 && old.length >= 5) {
                const a = fillsFit(near.map((v) => ({ ...v, w: 1 })));
                const z = fillsFit(old.map((v) => ({ ...v, w: 1 })));
                if (Math.abs(a.m - z.m) > 1.6 * Math.hypot(a.sd, z.sd)) { f = fillsFit(aged(28)); out.changed = a.m / z.m; }
            }
            out.miss = f.miss;
            const last = B.slice(-12);
            const x = D.start.map((_, i) => sum(last, (b) => D.f(b)[i]) / last.length);
            fuel.push({ x, y: f.m * dot(x, D.start), sd: Math.max(2, (f.sd + 0.3 * f.miss) * dot(x, D.start)), age: 0 });
            // A long time with bores and hardly any diesel: ask the owner.
            const usual = middle(steps.map((v) => v.e * f.m));
            for (const v of steps) if (v.n >= 3 && today - v.to <= 60 && v.e * f.m > Math.max(700, 2.8 * usual) && v.y < 0.4 * v.e * f.m) out.gaps.push({ g: 'diesel', from: v.from, to: v.to, rig: v.rig, bores: v.n });
        }
    }

    const months = [];
    for (let i = 0; i < BACK; i++) {
        const z = today - i * SPAN;
        const from = Math.max(z - SPAN + 1, first);
        if (z < first) break;
        months.push({ i, from, z, m: (z - from + 1) / 30, age: i * SPAN + SPAN / 2, B: B.filter((b) => b.t >= from && b.t <= z) });
    }
    const recent = Math.max(0.5, Math.min(3, (today - Math.max(first, today - 90) + 1) / 30));
    const perMonth = new Set(B.filter((b) => b.t > today - 90).map(key)).size / recent; // working days of all rigs in a month
    out.perMonth = perMonth;
    out.part = (b) => b.day / Math.max(1, perMonth); // this bore's part of a month

    for (const g of COSTS) {
        const M = BASE[g];
        const y1 = g === 'diesel' ? 'litres' : g;
        const own = B.filter((b) => Number(b[y1]) > 0);
        const E = S.filter((e) => e.g === g);
        const obs = own.map((b) => { const x = M.f(b, out.part(b)); return { x, y: b[y1], sd: Math.max(1, (b.sure?.[g] ? 0.06 : M.own) * dot(x, M.start)), age: today - b.t }; });
        if (g === 'diesel') obs.push(...fuel);
        else if (g === 'tools') {
            // Bits and hammers are bought now and then: four months at a time, from the first one entered.
            const start = E.length ? Math.max(first, Math.min(...E.map((e) => e.t)) - 60) : today + 1;
            for (let z = today, age = 0; z >= start; z -= 120, age += 120) {
                const a = Math.max(start, z - 119);
                if (z - a < 20 && age) break;
                const mine = E.filter((e) => e.t >= a && e.t <= z);
                const x = sum(B.filter((b) => b.t >= a && b.t <= z), (b) => b.kft);
                if (x && mine.length) obs.push({ x: [x], y: sum(mine, amt) / (1 - 0.8 * out.miss), sd: 48000, age });
            }
        } else {
            const wages = g === 'staff' ? byDay(E, B, amt) : 0;
            if (wages) obs.push({ x: [1, 0], y: wages, sd: 0.1 * wages + 60, age: 0 }, { x: [0, 1], y: 0, sd: 1500, age: 0 });
            else for (const w of months) {
                if (!w.B.length && g !== 'staff') continue;
                if (w.B.length && own.length && w.B.filter((b) => Number(b[y1]) > 0).length > 0.6 * w.B.length) continue; // told bore by bore already
                const mine = E.filter((e) => e.t >= w.from && e.t <= w.z);
                if (!mine.length) continue;
                const x = M.start.map((_, i) => sum(w.B, (b) => M.f(b, 0)[i]));
                if (g === 'staff') x[1] = w.m;
                obs.push({ x, y: sum(mine, amt), sd: M.lump(Math.max(1, dot(x, M.start))), age: w.age });
            }
        }
        out.models[g] = learn(M, obs);
        out.models[g].from = E.length + own.length; // how many entries taught it
    }
    return out;
}
/** Wages paid on the working days themselves → the usual day; 0 when they are paid by the week or month. */
function byDay(E, B, amt) {
    const hasRig = E.some((e) => e.rig !== undefined && e.rig !== null);
    const paid = new Map();
    for (const e of E) { const k = `${hasRig ? e.rig : ''}|${e.t}`; paid.set(k, (paid.get(k) || 0) + amt(e)); }
    const works = new Set(B.map((b) => `${hasRig ? b.rig : ''}|${b.t}`));
    const hit = [...paid.keys()].filter((k) => works.has(k)).length;
    return hit >= 3 && hit > 0.4 * works.size && hit > 0.8 * paid.size ? middle([...paid.values()]) : 0;
}

/**
 * What one bore cost, or will cost: its own entries where they are there, the learned numbers for the rest.
 * b as in learnAll; day = its part of the working day. → { hours, rows: [{ g, y, sd, own }] } (₹)
 */
export function costOf(b, L) {
    const x = { ...b, kft: b.ft / 1000, day: b.day || 1 };
    const part = L.part(x);
    const hq = guess(HOURS, L.hours, HOURS.f(x));
    x.h = b.hrs || hq.y;
    const price = b.t ? L.priceOn(b.t) : L.price;
    // Few bores yet: the range is a little wider than the numbers say (tests/learn.test.js).
    const young = L.n < 45 ? 1.3 : 1.05;
    const rows = COSTS.map((g) => {
        const own = Number(b[g === 'diesel' ? 'litres' : g]) || 0;
        const p = g === 'diesel' ? price : 1;
        if (own) return { g, y: own * p, sd: 0.02 * own * p, own: true };
        const q = guess(BASE[g], L.models[g], BASE[g].f(x, part));
        const sd = Math.hypot(q.sd, g === 'diesel' && !b.hrs ? hq.sd * Math.max(0, L.models.diesel.w[1]) : 0, g === 'food' ? 0 : 0.45 * L.miss * q.y) * young;
        return { g, y: q.y * p, sd: sd * p, own: false };
    });
    return { hours: x.h, rows };
}
/** The learned numbers in plain words: litres of a compressor hour, feet of an hour, staff and food of a day, wear of a foot. */
export function known(L, ft = 600) {
    const D = L.models.diesel.w;
    const kft = ft / 1000;
    const hours = Math.max(0.2, dot(HOURS.f({ kft }), L.hours.w));
    return {
        litres: Math.max(0, D[1]), trip: Math.max(0, D[0]), speed: ft / hours,
        staff: Math.max(0, L.models.staff.w[0] + L.models.staff.w[1] / Math.max(1, L.perMonth)), food: Math.max(0, L.models.food.w[0]), tools: Math.max(0, L.models.tools.w[0]) / 1000
    };
}
