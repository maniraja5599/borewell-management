// Teaches Ask DrillRig its second opinion: node scripts/ask-train.mjs [--check]
// Reads scripts/ask-questions.tsv (language, what is asked, the question; made-up names only) and every sentence it offers while
// typing, and writes src/features/ask/askModel.js. It learns which ideas and words go with which question; no name, village or
// number goes in. --check: five rounds, each time a fifth of the questions is kept back and
// asked afterwards; nothing is written (--list: the wrong ones, --lines: how sure it should have to be).
import fs from 'node:fs';
import { LINE, learn, understand, understandAll } from '../src/features/ask/askMath.js';
import { WHAT, know } from './ask-know.mjs';
import { SAYINGS } from '../src/features/ask/askSuggest.js';

const file = new URL('./ask-questions.tsv', import.meta.url);
const asked = fs.readFileSync(file, 'utf8').split(/\r?\n/).map((l) => l.split('\t')).filter((x) => x.length === 3).map(([, id, q]) => ({ id, q }));
const offered = Object.entries(SAYINGS).flatMap(([id, list]) => list.flat().map((q) => ({ id, q, ours: true })));
// The plain ways of asking, alone and with a day or a small word: a day must not change what is asked.
const WITH = [['today', 'please show', 'last month', 'this year rig 2'], ['innaiku', 'pona maasam sollu', 'anna', 'rig 2 kadaisi 3 maasam pa'], ['இன்னைக்கு', 'போன மாசம் காட்டு', 'அண்ணா', 'ரிக் 2 இந்த வருஷம் சொல்லு']];
const plain = WHAT.flatMap(([id, ...langs]) => langs.slice(0, 3).flatMap((list, l) => list.flatMap((q) => [q, ...(id === 'compare' ? [] : WITH[l].map((w, i) => (l && i % 2 ? `${w} ${q}` : `${q} ${w}`)))]).map((q) => ({ id, q, ours: true }))));
const rows = [...asked, ...offered, ...plain].map((r) => ({ ...r, x: understand(r.q, know).seen }));

const guess = ({ ids, W }, x) => { const s = ids.map(() => 0); for (const f of x) { const w = W.get(f); if (w) for (let k = 0; k < s.length; k++) s[k] += w[k]; } const m = Math.max(...s); const e = s.map((v) => Math.exp(v - m)); const t = e.reduce((a, b) => a + b, 0); return e.map((v) => v / t); };
/** Which weight each sign has for each question (softmax, AdaGrad, small weights stay small). The same data gives the same file. */
function train(list, { rounds = 60, rate = 0.2, calm = 1e-3, least = 2 } = {}) {
    const ids = [...new Set(list.map((r) => r.id))].sort(); const n = new Map();
    for (const r of list) for (const f of r.x) n.set(f, (n.get(f) || 0) + 1);
    const W = new Map([...n].filter(([, c]) => c >= least).map(([f]) => [f, ids.map(() => 0)])); const G = new Map([...W.keys()].map((f) => [f, ids.map(() => 1e-6)]));
    let seed = 7; const roll = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    for (let e = 0; e < rounds; e++) for (const r of list.map((x) => [roll(), x]).sort((a, b) => a[0] - b[0]).map(([, x]) => x)) {
        const p = guess({ ids, W }, r.x); const y = ids.indexOf(r.id);
        for (const f of r.x) { const w = W.get(f); if (!w) continue; const g = G.get(f); for (let k = 0; k < ids.length; k++) { const d = p[k] - (k === y ? 1 : 0) + calm * w[k]; g[k] += d * d; w[k] -= rate * d / Math.sqrt(g[k]); } }
    }
    return { ids, W };
}
const packed = ({ W }) => [...W].map(([f, w]) => { const few = w.map((v, k) => [k, Math.round(v * 10)]).filter(([, v]) => Math.abs(v) >= 3); return few.length ? `${f}\t${few.map(([k, v]) => `${k}:${v}`).join(',')}` : ''; }).filter(Boolean).sort();
if (process.argv.includes('--check')) {
    const SAME = { bank: ['got'], person: ['due', 'shops', 'salary', 'staff'], shops: ['person', 'topay'], topay: ['shops'], operators: ['person'], staff: ['person'] }; // the answer holds it too
    const lines = process.argv.includes('--lines') ? [LINE, ...[0, 0.05, 0.1, 0.15].flatMap((more) => [0.6, 0.7, 0.8].flatMap((take) => [0.35, 0.5].map((same) => ({ take, same, agree: 0.45, more }))))] : [LINE];
    const now = { ...LINE }; const sum = lines.map(() => ({ right: 0, back: 0, wrong: 0 })); const n = asked.length;
    for (let k = 0; k < 5; k++) {
        const m = train(rows.filter((r, i) => r.ours || i % 5 !== k)); learn(m.ids, packed(m).join('\n'));
        asked.forEach((r, i) => { if (i % 5 !== k) return; lines.forEach((l, j) => { Object.assign(LINE, l); const got = understandAll(r.q, know).map((u) => (u.sure ? u.id : '')); const s = sum[j]; if (r.id === 'none' ? got.every((x) => !x) : got.some((x) => x === r.id || SAME[r.id]?.includes(x))) s.right++; else if (got.every((x) => !x)) s.back++; else { s.wrong++; if (process.argv.includes('--list') && !j) console.log(`${r.id} → ${got}  ${r.q}`); } }); Object.assign(LINE, now); });
    }
    sum.forEach((s, j) => console.log(`${JSON.stringify(lines[j])}  right ${(s.right / n * 100).toFixed(1)}%  asked back ${(s.back / n * 100).toFixed(1)}%  wrong ${(s.wrong / n * 100).toFixed(1)}%`));
} else {
    const { ids, W } = train(rows);
    const pack = packed({ W });
    fs.writeFileSync(new URL('../src/features/ask/askModel.js', import.meta.url), `// Made by scripts/ask-train.mjs from ${rows.length} questions. Do not change by hand: change scripts/ask-questions.tsv and run it again.\nexport const IDS = ${JSON.stringify(ids).replace(/"/g, "'").replace(/,/g, ', ')};\nexport const PACK = ${JSON.stringify(pack.join('\n'))};\n`);
    console.log(`${rows.length} questions, ${pack.length} signs`);
}
