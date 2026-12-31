// The big exam of Ask DrillRig: node scripts/ask-exam.mjs [how many = 10000] [--list] [more | hi | kn | te | ml]
// more = Hindi, Kannada, Telugu and Malayalam, in their own letters and in English letters; hi = only Hindi.
// Builds questions from parts whose meaning is known (what, when, which rig, which village, how much) in English, Tanglish and
// Tamil, with small words around them and typing mistakes, asks every one and compares ALL parts. Right = the question, the days,
// the rig, the village and the limit are all right. Asked back = "Did you mean" (no harm). Wrong = something else was answered.
import { learn, understandAll as plain } from '../src/features/ask/askMath.js';
import { understandAny } from '../src/features/ask/askSpell.js';
import { wantsOf } from '../src/features/ask/askWants.js';
import { nameList } from '../src/features/cash/expenseNames.js';
import { IDS_MORE, PACK_MORE } from '../src/features/ask/askModelMore.js';
import { WHAT, know } from './ask-know.mjs';
import { PARTS_MORE, WHAT_MORE } from './ask-know-more.mjs';

const LANGS = process.argv.includes('more') ? Object.keys(WHAT_MORE) : Object.keys(WHAT_MORE).filter((l) => process.argv.includes(l));
if (LANGS.length) learn(IDS_MORE, PACK_MORE, true);

const understandAll = process.argv.includes('--any') ? understandAny : plain; // --any: with the second look at the spelling, as in the app
const N = Number(process.argv[2]) || 10000;
let seed = 20261229; const roll = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = (l) => l[Math.floor(roll() * l.length)];
const day = (s) => ({ from: s, to: s }); // the days as they are on 29 Dec 2026, a Tuesday; a week starts on Monday
const TIME = [
    [['today', 'innaiku', 'இன்னைக்கு'], day('2026-12-29')], [['yesterday', 'nethu', 'நேத்து'], day('2026-12-28')], [['day before yesterday', 'munthanethu', 'முந்தாநேத்து'], day('2026-12-27')],
    [['this month', 'intha maasam', 'இந்த மாசம்'], { from: '2026-12-01' }], [['last month', 'pona maasam', 'போன மாசம்'], { from: '2026-11-01', to: '2026-11-30' }], [['this week', 'intha vaaram', 'இந்த வாரம்'], { from: '2026-12-28' }],
    [['last week', 'pona vaaram', 'போன வாரம்'], { from: '2026-12-21', to: '2026-12-27' }], [['last 3 months', 'kadaisi 3 maasam', 'கடைசி 3 மாசம்'], { from: '2026-10-01' }], [['last 10 days', 'kadaisi 10 naal', 'கடைசி 10 நாள்'], { from: '2026-12-20' }],
    [['in november', 'november la', 'நவம்பர்ல'], { from: '2026-11-01', to: '2026-11-30' }], [['in october', 'october maasam', 'அக்டோபர் மாசம்'], { from: '2026-10-01', to: '2026-10-31' }], [['since november', 'november la irundhu', 'நவம்பர்ல இருந்து'], { from: '2026-11-01' }],
    [['this year', 'intha varusham', 'இந்த வருஷம்'], { from: '2026-01-01' }], [['this financial year', 'intha financial year', 'இந்த நிதியாண்டு'], { from: '2026-04-01' }], [['from 5 to 12 december', '5 to 12 december', '5 டிசம்பர் முதல் 12 டிசம்பர் வரை'], { from: '2026-12-05', to: '2026-12-12' }],
    [['on monday', 'thingal kizhamai', 'திங்கட்கிழமை'], day('2026-12-28')], [['on friday', 'velli kizhamai', 'வெள்ளிக்கிழமை'], day('2026-12-25')], [['on 15 december', '15 december annaiku', '15 டிசம்பர்'], day('2026-12-15')], [['on 20/12/2026', '20/12/2026', '20/12/2026'], day('2026-12-20')]
];
const RIG = [[['rig 1', 'rig 1 la', 'ரிக் 1 ல'], 'a'], [['rig 2', 'rig 2 oda', 'ரிக் 2'], 'b'], [['for rig 2', 'rendavathu rig', 'ரெண்டாவது ரிக்'], 'b']];
const VILLAGE = [['in Attur', 'attur la', 'ஆத்தூர்ல', 'Attur'], ['in Salem', 'salem la', 'சேலத்துல', 'Salem'], ['in Namakkal', 'namakkal side', 'நாமக்கல்ல', 'Namakkal'], ['in Rasipuram', 'rasipurathula', 'ராசிபுரத்துல', 'Rasipuram']];
const LIMIT = [['above 50000', '50000 mela', '50000 மேல', { minAmt: 50000 }], ['more than 90 days', '90 naal ku mela', '90 நாளுக்கு மேல', { minDays: 90 }], ['above 1 lakh', '1 lakh mela', '1 லட்சம் மேல', { minAmt: 100000 }], ['below 20000', '20000 keela', '20000 கீழ', { maxAmt: 20000 }]];
const BEFORE = [['', '', '', 'show', 'please tell me', 'sir', 'can you show', 'i want to know'], ['', '', '', 'anna', 'sollu', 'konjam sollunga', 'sir', 'boss', 'chittu'], ['', '', '', 'அண்ணா', 'கொஞ்சம் சொல்லுங்க', 'சார்']];
const AFTER = [['', '', '', 'please', 'now', 'quickly'], ['', '', '', 'sollu', 'kaatu', 'da', 'pa', 'nu sollunga'], ['', '', '', 'சொல்லு', 'காட்டு', 'சொல்லுங்க']];
/** One letter wrong, the way a thumb does it. Not in numbers, not in short words, not in Tamil. */
const slip = (q) => { const w = q.split(' '); const at = w.map((x, i) => [x, i]).filter(([x]) => /^[a-z]{6,}$/.test(x)); if (!at.length) return q; const [x, i] = pick(at); const k = 1 + Math.floor(roll() * (x.length - 3)); w[i] = pick([() => x.slice(0, k) + x[k + 1] + x[k] + x.slice(k + 2), () => x.slice(0, k) + x.slice(k + 1), () => x.slice(0, k) + x[k] + x.slice(k)])(); return w.join(' '); };

const WORK = { ...know, names: nameList({ today: know.today }) }; const did = [];
const seen = new Set(); const score = { right: 0, back: 0, told: 0, wrong: 0 }; const by = {}; const bad = []; const backs = [];
for (let tries = 0; seen.size < N && tries < N * 30; tries++) {
    const lang = LANGS.length ? pick(LANGS) : ''; const M = PARTS_MORE[lang]; const eng = M ? pick([0, 1]) : 0; // English letters
    const [id, en, tl, ta, may, must] = M ? ((x) => [x[0], x[1], x[2], [], x[3], x[4]])(pick(WHAT_MORE[lang])) : pick(WHAT); const L = M ? eng : pick([0, 1, 1, 2]);
    const want = { id, from: '', to: '', rig: '', place: '', limit: {} }; const bits = [pick([en, tl, ta][L])]; const say = (x) => { if ((M || L) && roll() < (M ? 0.85 : 0.6)) bits.unshift(x); else bits.push(x); };
    if (may.includes('t') && (must || roll() < 0.4)) { const list = must === 'T' ? TIME.filter(([, d]) => !(d.from === d.to) && d.from !== '2026-12-28' && d.from !== '2026-12-05' && d.from !== '2026-12-21' && d.from !== '2026-12-20') : TIME; const [w, d] = pick(list); say(M ? pick(M.time[TIME.findIndex((x) => x[1] === d)][L]) : w[L]); Object.assign(want, d); }
    if (may.includes('r') && roll() < 0.35) { const n = Math.floor(roll() * RIG.length); const [w, r] = RIG[n]; say(M ? pick(M.rig[n][L]) : w[L]); want.rig = r; } else if (may.includes('p') && (must === 'p' || roll() < 0.35)) { const n = Math.floor(roll() * VILLAGE.length); const v = VILLAGE[n]; say(M ? pick(M.village[n][L]) : v[L]); want.place = v[3]; }
    if (may.includes('a') && roll() < 0.35) { const n = Math.floor(roll() * LIMIT.length); const l = LIMIT[n]; say(M ? pick(M.limit[n][L]) : l[L]); want.limit = l[3]; }
    let q = [pick(M ? M.before[L] : BEFORE[L]), ...bits, pick(M ? M.after[L] : AFTER[L])].filter(Boolean).join(' '); const typo = roll() < 0.15; if (typo) q = slip(q);
    if (seen.has(q)) continue; seen.add(q);
    const work = wantsOf(q, WORK); if (work.length) did.push(`${q}  [${work[0].do}]`); // a question must never do anything
    const us = understandAll(q, know); const u = us[0]; const miss = [];
    if (us.length > 1) miss.push(`${us.length} questions`);
    if (u.sure && u.id !== id) miss.push(`${id}→${u.id}`);
    if (want.from && u.period?.from !== want.from) miss.push(`from ${u.period?.from}`); if (want.to && u.period?.to !== want.to) miss.push(`to ${u.period?.to}`); if (!want.from && u.period && !['compare', 'enough', 'why', 'booking', ...(M ? ['todo', 'panchang', 'summary'] : [])].includes(id)) miss.push(`a time nobody said ${u.period.from}`);
    if ((u.rig?.id || '') !== want.rig) miss.push(`rig ${u.rig?.id}`); if ((u.places[0]?.name || '') !== want.place) miss.push(`place ${u.places[0]?.name}`); if (u.people.length) miss.push(`person ${u.people[0].name}`);
    if (JSON.stringify(u.limit) !== JSON.stringify(want.limit)) miss.push(`limit ${JSON.stringify(u.limit)}`);
    const r = !u.sure ? 'back' : miss.length ? (u.rest ? 'told' : 'wrong') : 'right'; score[r]++; const b = (by[M ? `${lang} ${id}` : id] ||= { right: 0, back: 0, told: 0, wrong: 0 }); b[r]++;
    if (r === 'wrong') bad.push(`${lang ? `${lang} ` : ''}${q}  [${miss.join(', ')}${typo ? ', typo' : ''}]`); if (r === 'back') backs.push(`${lang ? `${lang} ` : ''}${id}: ${q}  [${u.maybe}]${typo ? ' typo' : ''}`);
}
console.log(`taken as work to do: ${did.length}${did.length ? `\n  ${did.slice(0, 40).join('\n  ')}` : ''}`);
const n = seen.size; const pc = (x) => `${(x / n * 100).toFixed(2)}%`;
console.log(`${n} questions: right ${score.right} (${pc(score.right)}), asked back ${score.back} (${pc(score.back)}), a word not used and said so ${score.told} (${pc(score.told)}), wrong ${score.wrong} (${pc(score.wrong)})`);
if (process.argv.includes('--list')) { console.log(Object.entries(by).map(([k, v]) => `${k} ${v.right}/${v.back}/${v.wrong}`).join('  ')); const some = (l, k) => l.filter((_, i) => i % Math.max(1, Math.floor(l.length / k)) === 0).slice(0, k).join('\n'); console.log(`--- wrong\n${some(bad, LANGS.length ? 90 : 45)}\n--- asked back\n${some(backs, 40)}`); }
if (score.wrong / n > 0.01) process.exitCode = 1;
