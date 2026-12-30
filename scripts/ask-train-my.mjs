// Teaches Chittu on "My work" its second opinion for Hindi, Kannada, Telugu and Malayalam: node scripts/ask-train-my.mjs [--check]
// Reads scripts/my-questions-more.tsv (language, what is asked, the question; no names) and, as "not theirs", questions about the business
// from ask-questions-more.tsv. Writes src/features/mywork/myModel.js. --check: five rounds, a fifth is kept back each time and asked afterwards.
import fs from 'node:fs';
import { learnMine, readMine } from '../src/features/mywork/myAsk.js';

const T = '2026-12-30'; const DAY = { days: ['day'], day: ['days'] }; // the day in the sentence decides between these two
const tsv = (f) => fs.readFileSync(new URL(f, import.meta.url), 'utf8').split(/\r?\n/).map((l) => l.split('\t')).filter((x) => x.length === 3).map(([lang, id, q]) => ({ lang, id, q }));
const SHOP = 'profit water topcust topbore stock shops rigs quotes places pipes pipesused papers operators lastbill hammers gst emi diesel dieselused dieselrate depth cash booking bits agents customers'.split(' ');
const seen = (r) => { readMine.seen = []; readMine(r.q, T); const f = readMine.seen[0]; readMine.seen = null; return f ? { ...r, x: f(r.id === 'shop') } : null; };
const own = tsv('./my-questions-more.tsv'); const shop = tsv('./ask-questions-more.tsv').filter((r) => SHOP.includes(r.id)).filter((r, i) => i % 3 === 0).map((r) => ({ ...r, id: 'shop' }));
learnMine([], ''); const rows = [...own, ...shop].map(seen).filter(Boolean);
const IDS = [...new Set(rows.map((r) => r.id))].sort();

const guess = (W, x) => { const s = IDS.map(() => 0); for (const f of x) { const w = W.get(f); if (w) for (let k = 0; k < s.length; k++) s[k] += w[k]; } const m = Math.max(...s); const e = s.map((v) => Math.exp(v - m)); const t = e.reduce((a, b) => a + b, 0); return e.map((v) => v / t); };
/** The same way of learning as ask-train.mjs: softmax, AdaGrad, small weights stay small. The same questions give the same file. */
function train(list, { rounds = 30, rate = 0.2, calm = 2e-3, least = 2 } = {}) {
    const n = new Map(); for (const r of list) for (const f of r.x) n.set(f, (n.get(f) || 0) + 1);
    const W = new Map([...n].filter(([, c]) => c >= least).map(([f]) => [f, IDS.map(() => 0)])); const G = new Map([...W.keys()].map((f) => [f, IDS.map(() => 1e-6)]));
    let seed = 7; const roll = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    for (let e = 0; e < rounds; e++) for (const r of list.map((x) => [roll(), x]).sort((a, b) => a[0] - b[0]).map(([, x]) => x)) {
        const p = guess(W, r.x); const y = IDS.indexOf(r.id);
        for (const f of r.x) { const w = W.get(f); if (!w) continue; const g = G.get(f); for (let k = 0; k < IDS.length; k++) { const d = p[k] - (k === y ? 1 : 0) + calm * w[k]; g[k] += d * d; w[k] -= rate * d / Math.sqrt(g[k]); } }
    }
    return [...W].map(([f, w]) => { const few = w.map((v, k) => [k, Math.round(v * 10)]).filter(([, v]) => Math.abs(v) >= 3); return few.length ? `${f}\t${few.map(([k, v]) => `${k}:${v}`).join(',')}` : ''; }).filter(Boolean).sort();
}
if (process.argv.includes('--check')) {
    const sum = {}; const add = (k, r, u) => { const c = (sum[k] ||= [0, 0, 0]); c[u.id === r.id || DAY[r.id]?.includes(u.id) ? 0 : u.id ? 2 : 1]++; };
    for (const r of rows) { const u = readMine(r.q, T); add(r.id === 'shop' ? 'rules, business' : 'rules, own', r, u); }
    for (let k = 0; k < 5; k++) {
        learnMine(IDS, train(rows.filter((r, i) => i % 5 !== k)).join('\n'));
        rows.forEach((r, i) => { if (i % 5 !== k) return; const u = readMine(r.q, T); add(r.id === 'shop' ? 'both, business' : 'both, own', r, u); if (r.id !== 'shop') add(`both, ${r.lang}`, r, u); if (process.argv.includes('--list') && u.id !== r.id && !DAY[r.id]?.includes(u.id)) console.log(`${r.id}→${u.id || `? ${u.maybe}`}  ${r.lang}/${u.lang}  ${r.q}  [${u.rest}]`); });
    }
    for (const [k, c] of Object.entries(sum)) { const n = c[0] + c[1] + c[2]; console.log(`${k.padEnd(16)} ${String(n).padStart(5)}  right ${(c[0] / n * 100).toFixed(1)}%  asked back ${(c[1] / n * 100).toFixed(1)}%  wrong ${(c[2] / n * 100).toFixed(1)}%`); }
} else {
    const pack = train(rows);
    fs.writeFileSync(new URL('../src/features/mywork/myModel.js', import.meta.url), `// Made by scripts/ask-train-my.mjs from ${rows.length} questions. Do not change by hand: change scripts/my-questions-more.tsv and run it again.\nexport const IDS_MY = ${JSON.stringify(IDS).replace(/"/g, "'").replace(/,/g, ', ')};\nexport const PACK_MY = ${JSON.stringify(pack.join('\n'))};\n`);
    console.log(`${rows.length} questions, ${pack.length} signs`);
}
