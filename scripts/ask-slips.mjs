// The spelling exam of Ask DrillRig: node scripts/ask-slips.mjs [how many = 20000] [--list] [--part=0/3]
// Takes every question it knows in English and Tanglish, writes one to three words the way people write them wrong (by ear, with the
// thumb, in short), asks both and compares: the wrongly written one must mean the same as the clean one. Asked back = no harm.
// Wrong = it answered something else and was sure. No names or numbers are changed.
import fs from 'node:fs';
import { registerHooks } from 'node:module';
import { understandAny } from '../src/features/ask/askSpell.js';
import { SAYINGS } from '../src/features/ask/askSuggest.js';
import { WHAT, know as base } from './ask-know.mjs';

registerHooks({ load: (url, ctx, next) => (url.endsWith('.json') ? { format: 'module', shortCircuit: true, source: `export default ${fs.readFileSync(new URL(url), 'utf8')}` } : next(url, ctx)) }); // the app reads its news as a file
const { appSubject } = await import('../src/features/ask/askApp.js');

const know = { ...base, subject: (t) => appSubject(t) };
const N = Number(process.argv[2]) || 20000; const [part, parts] = (process.argv.find((x) => x.startsWith('--part='))?.slice(7) || '0/1').split('/').map(Number);
let seed = 20261230 + part * 7919; const roll = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = (l) => l[Math.floor(roll() * l.length)];

const file = fs.readFileSync(new URL('./ask-questions.tsv', import.meta.url), 'utf8').split(/\r?\n/).map((l) => l.split('\t')).filter((x) => x.length === 3 && x[1] !== 'none').map((x) => x[2]);
const all = [...new Set([...file, ...Object.values(SAYINGS).flat(2), ...WHAT.flatMap(([, en, tl]) => [...en, ...tl])].map((q) => String(q).trim()))].filter((q) => /^[\x20-\x7e]+$/.test(q) && q.length < 90);
const TIMES = ['today', 'yesterday', 'this month', 'last month', 'this week', 'innaiku', 'nethu', 'intha maasam', 'pona maasam', 'intha vaaram'];
const means = (us) => us.map((u) => `${u.id}|${u.topic || ''}|${u.period?.from || ''}|${u.period?.to || ''}|${u.rig?.id || ''}|${(u.people || []).map((p) => p.name)}|${(u.places || []).map((p) => p.name)}|${JSON.stringify(u.limit || {})}`).join('+');
const names = new Set([...know.people, ...know.places, ...know.kinds, ...know.rigs].flatMap((x) => x.name.toLowerCase().split(' ')));

/** By ear: how one sound is written by another hand. */
const EAR = [['ph', 'f'], ['ck', 'k'], ['c', 'k'], ['k', 'c'], ['tion', 'shan'], ['tion', 'sion'], ['ee', 'i'], ['ee', 'ea'], ['ea', 'ee'], ['ie', 'ei'], ['ei', 'ie'], ['oo', 'u'], ['ou', 'ow'], ['ai', 'ay'], ['ay', 'ai'], ['er', 'ar'], ['ar', 'er'], ['or', 'er'], ['th', 't'], ['zh', 'l'], ['zh', 'z'], ['aa', 'a'], ['a', 'aa'], ['ch', 's'], ['s', 'z'], ['v', 'w'], ['w', 'v'], ['y', 'i'], ['i', 'e'], ['e', 'i'], ['a', 'e'], ['e', 'a'], ['u', 'o'], ['o', 'u'], ['d', 'th'], ['g', 'k'], ['x', 'cks'], ['qu', 'kw'], ['wh', 'w'], ['kn', 'n'], ['mb', 'm'], ['ge', 'j']];
const KEYS = { q: 'wa', w: 'qe', e: 'wr', r: 'et', t: 'ry', y: 'tu', u: 'yi', i: 'uo', o: 'ip', p: 'ol', a: 'sq', s: 'ad', d: 'sf', f: 'dg', g: 'fh', h: 'gj', j: 'hk', k: 'jl', l: 'ko', z: 'xa', x: 'zc', c: 'xv', v: 'cb', b: 'vn', n: 'bm', m: 'nj' };
function spoil(w) {
    const k = 1 + Math.floor(roll() * (w.length - 2)); const how = roll();
    if (how < 0.5) { const can = EAR.filter(([a]) => w.indexOf(a, a.length > 1 ? 0 : 1) >= 0); if (can.length) { const [a, b] = pick(can); const at = w.indexOf(a, a.length > 1 ? 0 : 1); return w.slice(0, at) + b + w.slice(at + a.length); } }
    if (how < 0.62) return w.slice(0, k) + w[k + 1] + w[k] + w.slice(k + 2); // two letters changed places
    if (how < 0.74) return w.slice(0, k) + w.slice(k + 1); // one is missing
    if (how < 0.86) return w.slice(0, k) + w[k] + w.slice(k); // one twice
    if (how < 0.93) return w.slice(0, k) + pick([...(KEYS[w[k]] || w[k])]) + w.slice(k + 1); // the key beside it
    return w[0] + w.slice(1).replace(/[aeiou]/g, ''); // no vowels
}
const seen = new Set(); const clean = new Map(); const score = { right: 0, back: 0, wrong: 0, part: 0 }; const bad = new Map(); const by = {};
for (let tries = 0; seen.size < N && tries < N * 20; tries++) {
    let q = pick(all).toLowerCase(); if (roll() < 0.25 && !/today|yester|month|week|year|innai|nethu|maasa|vaara|varus|naal|day/.test(q)) q += ` ${pick(TIMES)}`;
    if (!clean.has(q)) { const us = understandAny(q, know); clean.set(q, us.every((u) => u.sure && u.id) ? { m: means(us), id: us.map((u) => u.id).join('+') } : null); }
    const want = clean.get(q); if (!want) continue; // not understood when written well: that is the other exam
    const w = q.split(' '); const can = w.map((x, i) => [x, i]).filter(([x]) => /^[a-z]{4,}$/.test(x) && !names.has(x)); if (!can.length) continue;
    const many = Math.min(can.length, pick([1, 1, 1, 2, 2, 3])); for (let n = 0; n < many; n++) { const [x, i] = can.splice(Math.floor(roll() * can.length), 1)[0]; w[i] = spoil(x); }
    const said = w.join(' '); if (said === q || seen.has(said)) continue; seen.add(said);
    const us = understandAny(said, know); const id = us.map((u) => u.id).join('+');
    const r = !us.every((u) => u.sure && u.id) ? 'back' : means(us) === want.m ? 'right' : id === want.id ? 'part' : 'wrong'; score[r]++;
    (by[want.id] ||= { right: 0, back: 0, wrong: 0, part: 0 })[r]++;
    if (r !== 'right') { const l = bad.get(r) || []; l.push(`${said}  (${q})  ${want.m.replace(/\|\|\|\|\|\|\{\}/, '')} → ${us.map((u) => (u.sure ? u.id : `?${u.maybe}`))}${r === 'part' ? ` ${means(us)}` : ''}`); bad.set(r, l); }
}
const n = seen.size; const pc = (x) => `${(x / n * 100).toFixed(2)}%`;
console.log(`${n} wrongly spelled questions: right ${score.right} (${pc(score.right)}), asked back ${score.back} (${pc(score.back)}), the question right but a day or a name not ${score.part} (${pc(score.part)}), wrong ${score.wrong} (${pc(score.wrong)})`);
if (process.argv.includes('--list')) for (const [k, l] of bad) console.log(`--- ${k}\n${l.filter((_, i) => i % Math.max(1, Math.floor(l.length / 60)) === 0).slice(0, 60).join('\n')}`);
