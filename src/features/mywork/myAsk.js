// Chittu on "My work" (owner, 29 Dec 2026, "2.venum"): a staff person asks about their own days, salary and advance. Pure
// (tests/myAsk.test.js); the popup is myAskPage.js. Only what the server gave for this person is on the phone (SQL 0061), so
// nothing of the business or of anyone else can be said. The numbers come from myWorkMath.spanOf, the same sums as the page.
//   • Words, spelling, Tamil and Tanglish, days and months: the same reading as Ask DrillRig (askMath, askTime); Hindi, Kannada, Telugu
//     and Malayalam with myWords.js beside it.
//   • A word it does not know and no "I / my" in the sentence ("Kumar salary evlo"): it does not answer, it asks.
//   • Switched off by the owner (days or money): it says so. No salary entered: it says so, it never adds up with zero.
import { countHere, fits, forgive, hear, ideasIn, langOf, near, settle, smallWords, sound, tokens, toksHere, vote, weigh, within } from '../ask/askMath.js';
import { before, dayName, daysBetween, monthPeriod, plusDays, timesIn } from '../ask/askTime.js';
import { en, sayIn, speaks, whenIn } from '../ask/askSay.js';
import { readDays } from '../ask/askSpell.js';
import { inr } from '../../ui/ledger.js';
import { shortDate } from '../tools/toolsMath.js';
import { halfDays } from '../workers/attendanceMath.js';
import { wageEntryOn, wageOn, wageText } from '../workers/workersMath.js';
import { spanOf } from './myWorkMath.js';
import { MY_WORDS } from './myWords.js';

// ------------------------------------------------------------------ the words of a staff person, beside the ones of askWords.js
const list = (t, say = sound) => { const l = t.split(',').map((x) => x.trim()).filter(Boolean).map((x) => x.split(/\s+/).map((w) => say(w)).filter(Boolean)); return l.sort((a, b) => b.length - a.length); };
const OWN = Object.entries({
    me: 'my, mine, me, i, im, ive, myself, naan, nan, en, enaku, enakku, ennoda, enoda, ennudaiya, ennaku, enku, enakaga, எனக்கு, என்னோட, என்னுடைய, என், நான்',
    leave: 'leave, leaves, leavu, leeve, leeves, leev, leve, leav, liv, absent, absents, day off, days off, not come, didnt come, did not come, varala, varalai, varla, varalaye, pogala, pokala, லீவு, லீவ், ஆப்சென்ட், வரல, வரலை, போகல, விடுப்பு',
    half: 'half, half day, half days, arai, arai naal, அரை, அரை நாள்',
    holiday: 'holiday, holidays, vidumurai, விடுமுறை, ஹாலிடே',
    unmarked: 'not marked, no mark, not entered, potangala, podalaya, not mark, unmarked, missing, mark pannala, mark panala, mark pannalai, mark aagala, podala, potala, vittu pochu, vittu poachu, vitu pochu, மார்க் பண்ணல, போடல, விட்டு போச்சு',
    came: 'came, come, worked, work, working, attendance, present, days worked, velai, velaiku, velaikku, vela, velaki, vandhen, vanthen, vandhan, vandhiruken, vandhirukken, vanthiruken, vanthirukken, vandhirukken, vantha, vandha, vandhathu, vandhena, vanthena, வந்தேனா, வந்தனா, senjen, senjiruken, paathen, poyiruken, ponen, போனேன், வந்தேன், வந்திருக்கேன், வந்துருக்கேன், வேலை, வேலைக்கு, செஞ்சேன், வந்த, அட்டெண்டன்ஸ்',
    toget: 'still get, still to get, to get, get more, get still, will i get, i get',
    took: 'did you give, you give, give me, took, taken, take, borrowed, borrow, given, gave, give me money, vanginen, vaanginen, vangunen, vaangunen, vaanguna, vanguna, vaangirukken, vangiruken, vangirukken, vaangiruken, vangi iruken, vangirukan, edutha, eduthen, eduthiruken, eduthirukken, kuduthanga, kuduthinga, kuduthurukanga, kuduthirukanga, kuduthirukkanga, kuduthurukkanga, koduthanga, vandhuchu, vanthuchu, வாங்கினேன், வாங்குனேன், வாங்கிருக்கேன், வாங்கியிருக்கேன், எடுத்தேன், எடுத்திருக்கேன், கொடுத்திருக்காங்க, குடுத்திருக்காங்க, குடுத்தாங்க, கொடுத்தாங்க, வந்துச்சு',
    earn: 'earn, earned, earning, earnings, made, sambarichen, sambathichen, sambaricha, sambarichiruken, sambathichiruken, சம்பாதிச்சேன், சம்பாதிச்சிருக்கேன், சம்பாரிச்சேன்',
    rate: 'per day, a day, one day, each day, daily, daily wage, day wage, per month salary, oru naal, oru naaluku, oru naalukku, oru naalaiku, oru naalaikku, dhinam, dinam, thinam, dhinamum, naal kooli, dhinakooli, thinakooli, dhina kooli, தினக்கூலி, தினக் கூலி, salary rate, ஒரு நாள், ஒரு நாளைக்கு, ஒரு நாளுக்கு, தினமும், தினம், நாள் கூலி',
    joined: 'join, joined, joining, joining date, join panna, sernthen, serndhen, sernthathu, serndhadhu, serntha, jointed, எப்போ சேர்ந்தேன், சேர்ந்தேன், சேர்ந்தது, ஜாயின்',
    wrong: 'wrong, mistake, not right, not correct, incorrect, error, problem, complaint, complain, thappu, thappa, thavaru, thavara, correct illa, sariyilla, sari illa, தப்பு, தப்பா, தவறு, சரியில்ல, சரி இல்ல',
    family: 'family, wife, kudumbam, veetla, manaivi, appa, amma, குடும்பம், மனைவி, வீட்டுக்கு',
    details: 'aadhaar, aadhar, adhar, adhaar, address, my details, birthday, date of birth, dob, ஆதார், அட்ரஸ், முகவரி',
    latest: 'latest, most recent, லேட்டஸ்ட்',
    settle: 'sambala baaki, sambala bakki, sambala baki, சம்பள பாக்கி, fully paid, kazhinjucha, kazhinjadha, kazhinjiducha, kalinjucha, கழிஞ்சுச்சா, கழிஞ்சிடுச்சா, settle, settled, settlement, closed, clear, cleared, செட்டில்'
}).flatMap(([idea, t]) => list(t).map((parts) => ({ idea, parts }))).sort((a, b) => b.parts.length - a.parts.length);
const OWN_IN = {}; // of the new languages, made when one is asked in
const DABBU = sound('dabbu'); // money in Telugu, Kannada: it sounds as the Tamil "thappu", wrong
const ownIn = (lang) => (MY_WORDS[lang] ? (OWN_IN[lang] ||= [...Object.entries(MY_WORDS[lang]).flatMap(([idea, t]) => list(t, hear).map((parts) => ({ idea, parts }))), ...OWN.filter((t) => t.parts.join() !== DABBU)].sort((a, b) => b.parts.length - a.parts.length)) : OWN);
/** Words that say nothing here. */
const FILL = new Set(`total motham mothama மொத்தம் owner ஓனர் mudhalali முதலாளி varum varuma வரும் pay pays paid money panam பணம் rupees amount do does did is was were am are be been being it its that there of in on at the a and or for with so then till now this kidaikum kidaikkum kedaikum கிடைக்கும் kidaichathu kidaichuchu kedachathu theriyuma theriyanum teriyuma theriyala therinjukanum தெரியணும் தெரியுமா
irukken iruken irundha irukanga irukka irukkaa irukkana vanthirukka varanume pogum aachi aachu pochu agum aagum aana analum aana aanathu month's today's still yet again please get getting receive got count ஆச்சு ஆகும் இருக்கா வருமா remaining open kanakku kanaku கணக்கு kanaka detail details sheet full monthly எல்லாம் kudupanga kuduppanga kodupanga குடுப்பாங்க கொடுப்பாங்க kudukala kodukala potten poten potiruken போட்டேன் number pannangala pannangalaa pannitanga பண்ணாங்களா mark marked marking மார்க் aagiducha aagiduchu aayiducha pannanum innum இன்னும் correct ah sariya
date dates day days naal naall naala naalu நாள் நாளு which what when how many much long since ago நாட்கள் late varusham rendu moonu bonus`.split(/\s+/).map(sound));
/** Words of the business: a staff person has no page for these. */
const SHOP = ['profit', 'customer', 'bill', 'lastbill', 'quotation', 'booking', 'diesel', 'pipe', 'bit', 'hammer', 'stock', 'shop', 'emi', 'papers', 'agent', 'gst', 'village', 'water', 'dry', 'depth', 'deepest', 'rig', 'operator', 'staff', 'bore', 'feet', 'x_food', 'x_service', 'x_tyre', 'x_rent', 'x_bike', 'x_toll', 'spent', 'nalla', 'speed', 'inhand', 'enough'];
const MODES = [['cash', 'cash கேஷ்'], ['upi', 'upi gpay phonepe paytm யுபிஐ ஜிபே போன்பே'], ['bank', 'bank cheque neft பேங்க்']].map(([k, t]) => [k, new Set(t.split(' ').map(sound))]);
const NUMS = Object.fromEntries('one:1 two:2 three:3 four:4 five:5 six:6 oru:1 rendu:2 moonu:3 naalu:4 anju:5 aaru:6 ரெண்டு:2 மூணு:3 நாலு:4 அஞ்சு:5 ஆறு:6'.split(' ').map((x) => { const [w, n] = x.split(':'); return [sound(w), Number(n)]; }));

/** A second opinion for the four languages (myModel.js, made by scripts/ask-train-my.mjs): it comes when one of them is asked in. Without it the rules alone say it. */
let MY_IDS = []; let MY_W = new Map();
export function learnMine(ids, pack) { MY_IDS = ids; MY_W = weigh(pack); }
/** What it looks at: the ideas, two of them together, a "not", the kind of time, what the rules say, the words and how they begin. rest = words nobody knows (a name): never one of them. */
const signsMine = ({ has, ideas, time, toks, rest, id }) => [...new Set([`r:${id || '-'}`, ...[...has].map((k) => `h:${k}`), ...[...ideas.keys()].map((k) => `i:${k}`), ...(time.period ? [`p:${time.period.k}`] : []), ...(time.vs ? ['p:vs'] : []), ...(toks.some((t) => NOT.test(t.raw)) ? ['not', ...[...has, ...ideas.keys()].map((k) => `not+${k}`)] : []),
    ...pairs([...has].map((k) => `h:${k}`).concat([...ideas.keys()].filter((k) => !/^(m\d|n\d|wd\d)/.test(k)).map((k) => `i:${k}`))),
    ...toks.filter((t) => t.s.length > 1 && !/\d/.test(t.s) && !rest.has(t.s)).flatMap((t) => [`w:${t.s}`, ...(t.s.length > 4 ? [`s:${t.s.slice(0, 4)}`] : [])])])];
const NOT = /नहीं|नही$|^nah?in?$|ಿಲ್ಲ|^ಇಲ್ಲ|illa$|లేదు|ledu$|లే$|లేవు|levu$|ില്ല|ഇല്ല|ാത്ത|atha$|athe$/iu; const pairs = (l) => l.sort().flatMap((a, i) => l.slice(i + 1).map((b) => `${a}+${b}`));
const TAKE = 0.5; const KEEP = 0.3; // it says it alone, it does not mind what the rules say
const RULED = ['family', 'details', 'howmark', 'holiday', 'hello', 'thanks', 'whoru'];

/** What is asked: { id, lang, period, vs, mode, rest: words it does not know }. id '' = not sure. last = the question before. */
export function readMine(text, today, last = null) { const lang = langOf(text, last?.lang); return within(lang, () => readHere(text, lang, today, last)); }
function readHere(text, lang, today, last) {
    const toks = toksHere(text); const OWN = ownIn(lang);
    if (lang === 'other') return { id: '', lang, rest: [], period: null };
    const has = new Set(); const mineUsed = new Set();
    const own1 = (same, skip = mineUsed) => { for (const t of OWN) for (let i = 0; i + t.parts.length <= toks.length; i++) {
        if (t.parts.every((p, k) => same(toks[i + k].s, p)) && !(t.parts.length === 1 && (mineUsed.has(i) || skip.has(i)))) { has.add(t.idea); t.parts.forEach((_, k) => mineUsed.add(i + k)); }
    } };
    own1((t, p) => t === p); // as it is, then with a Tamil ending ("vandhena"), then one letter wrong
    const { ideas, marks, used } = ideasIn(toks); settle(toks, ideas, marks, used);
    if (/^(en|என்)$/.test(toks[ideas.get('why')]?.raw.toLowerCase() || '') && !ideas.has('least')) ideas.delete('why'); // "en sambalam" is my salary
    own1((t, p) => fits(t, p, false), used);
    own1((t, p) => p.length > 5 && t[0] === p[0] && near(t, p), new Set([...used, ...toks.flatMap((t, i) => (smallWords.has(t.s) || FILL.has(t.s) ? [i] : []))]));
    const more = Boolean(MY_WORDS[lang]); const when1 = (cmp) => timesIn(toks, marks, today, used, { cmp, count: { ...countHere(), ...NUMS } });
    let time = when1(ideas.has('cmp') || ideas.has('why'));
    if (more && ((ideas.has('p_this') && (ideas.has('p_last') || ideas.has('p_ago'))) || /^from /.test(time.period?.label.en || ''))) { const two = when1(true); if (two.vs) time = two; } // "from last month, this month": one against the other
    if (more && has.has('rate') && time.period?.k === 'span' && time.period.from === time.period.to) time = { ...time, period: null }; // "for one day" is not the last day
    // Taken by a word of their own ("work", "vela") it is not a word of the business.
    const is = (k) => ideas.has(k) && !(mineUsed.has(ideas.get(k)) && SHOP.includes(k));
    const only = new Set(used); mineUsed.forEach((i) => only.add(i)); forgive(toks, ideas, only);
    const rest = toks.filter((t, i) => !only.has(i) && !FILL.has(t.s) && !smallWords.has(t.s) && !/^\d+$/.test(t.s) && t.raw.length > 1).map((t) => t.raw);
    const mode = MODES.find(([, l]) => toks.some((t) => l.has(t.s)))?.[0] || '';
    const one1 = time.period?.k === 'day';
    if (has.has('wage')) ideas.set('salary', -1);
    const about = ['came', 'leave', 'half', 'joined', 'unmarked', 'wrong'].some((k) => has.has(k)); // "on how many days did I work on the rig": the rig is only the place
    const shop = SHOP.filter(is).filter((k) => !(has.has('me') && (k === 'operator' || (more && ((about && ['rig', 'bore', 'staff', 'inhand'].includes(k)) || (k === 'spent' && has.has('took')))))));
    let id = (() => {
        if (shop.length) return 'shop';
        if (has.has('family')) return 'family';
        if (has.has('details') && !ideas.has('salary')) return 'details';
        if (has.has('wrong')) return 'wrong';
        if (has.has('joined')) return 'joined';
        if (more && time.vs) return 'compare';
        if (more && ideas.has('least') && has.has('me') && !ideas.has('best') && !time.period) return 'wrong'; // "my days are shown less"
        if (ideas.has('cmp') || ideas.has('why')) return 'compare';
        if (more && one1 && has.has('came') && !ideas.has('howto')) return 'day';
        if (more && has.has('rate') && !time.period && !has.has('leave') && ['howmuch', 'salary', 'price', 'money'].some((k) => ideas.has(k))) return 'rate';
        if (more && ideas.has('when') && (ideas.has('p_last') || has.has('took')) && !has.has('came') && !has.has('leave')) return 'lastmoney';
        if (more && ideas.has('salary') && time.period && !['due', 'left', 'mustpay', 'tocome', 'advance'].some((k) => ideas.has(k)) && !has.has('took')) return 'salary';
        if (has.has('unmarked') && time.period?.k !== 'day') return 'unmarked';
        if ((ideas.has('act') || ideas.has('howto')) && (has.has('came') || /\bmark|மார்க்|मार्क|ಮಾರ್ಕ್|మార్క్|മാർക്ക്/i.test(text)) && !ideas.has('howmuch')) return 'howmark';
        if (has.has('holiday')) return 'holiday';
        const one = time.period?.k === 'day';
        if (has.has('leave') && !one) return 'leave';
        if ((ideas.has('due') || ideas.has('left') || ideas.has('mustpay') || ideas.has('tocome') || ideas.has('ipay') || has.has('settle') || (has.has('toget') && !ideas.has('when') && !ideas.has('p_last'))) && !has.has('came') && !has.has('leave')) return 'balance';
        if (ideas.has('advance')) return ideas.has('when') || (ideas.has('p_last') && !time.period) ? 'lastmoney' : 'given';
        if (has.has('rate') && !has.has('came') && (ideas.has('salary') || ideas.has('price') || ideas.has('howmuch') || ideas.has('money') || has.has('earn'))) return 'rate';
        if (ideas.has('price') && ideas.has('salary')) return 'rate';
        if (ideas.has('when') && (has.has('took') || has.has('toget') || ideas.has('paid') || ideas.has('got')) && !has.has('came')) return 'lastmoney';
        if ((ideas.has('p_last') || has.has('latest')) && !time.period && (ideas.has('paid') || has.has('took') || ideas.has('money') || ideas.has('got') || ideas.has('salary'))) return 'lastmoney';
        if (one && !has.has('took') && !ideas.has('paid')) return 'day';
        if ((has.has('took') && !has.has('earn')) || (ideas.has('paid') && !has.has('earn')) || (ideas.has('got') && !has.has('earn') && !has.has('came'))) return 'given';
        if (ideas.has('salary') && ideas.has('when')) return 'lastmoney';
        if (ideas.has('salary') || has.has('earn')) return 'salary';
        if (has.has('half') || has.has('came') || ideas.has('camein') || ideas.has('p_days') || (ideas.has('howmuch') && /\bnaal|\bdays?\b|நாள்|दिन|\bdin\b|ದಿನ|\bdina|రోజు|\broju|ദിവസം|\bdivasam/i.test(text))) return 'days';
        if (ideas.has('hello')) return 'hello';
        if (ideas.has('thanks')) return 'thanks';
        if (ideas.has('whoru')) return 'whoru';
        if (time.period) return last?.id && ['days', 'leave', 'salary', 'given', 'holiday', 'unmarked', 'compare'].includes(last.id) ? last.id : 'salary';
        return '';
    })();
    const seen = { has, ideas, time, toks, id }; if (more && Array.isArray(readMine.seen)) readMine.seen.push((names) => signsMine({ ...seen, rest: new Set(names ? toks.filter((t) => rest.includes(t.raw)).map((t) => t.s) : []) }));
    if (more && MY_W.size && !RULED.includes(id) && (has.size || [...ideas.keys()].some((k) => !/^(p_|m\d|n\d|wd\d)/.test(k)) || rest.length)) {
        const all = vote(MY_IDS, MY_W, signsMine({ ...seen, rest: new Set() })); const [top] = all; const same = all.find((x) => x.id === id)?.p || 0;
        id = top.p >= TAKE ? top.id : same >= KEEP ? id : '';
        for (let i = rest.length - 1; i >= 0; i--) if (MY_W.has(`w:${toks.find((t) => t.raw === rest[i])?.s}`)) rest.splice(i, 1); // it has learned that word
        if (!id && !rest.length) return { lang, period: time.period, vs: time.vs, mode, rest, id, maybe: top.id };
    }
    if (more) { // the day belongs to the question
        if (id === 'days' && time.period?.k === 'day') id = 'day'; else if (id === 'day' && time.period?.k !== 'day') id = 'days';
        if (id === 'rate') time = { ...time, period: null };
        if (id === 'compare' && !time.vs) time = when1(true);
    }
    const at = { lang, period: time.period, vs: time.vs, mode, rest };
    // Somebody else's name in it, or a word nobody knows: never answered as if it was about them.
    if (rest.length && !has.has('me') && !['hello', 'thanks', 'whoru', 'shop', 'wrong', 'family', 'details'].includes(id)) return { ...at, id: '', maybe: id };
    return { ...at, id };
}

/** The questions offered: id → the sentence. `family` = a phone of the family, which only looks. */
export const MINE = {
    balance: ['How much is my salary balance?', 'indian-rupee'], salary: ['My salary this month', 'hand-coins'], days: ['How many days did I work this month?', 'calendar-check'],
    given: ['How much advance did I take?', 'hand-coins'], leave: ['My leave this month', 'calendar-check'], lastmoney: ['When did I get money last?', 'indian-rupee'],
    unmarked: ['Which days are not marked?', 'calendar-check'], rate: ['What is my salary for a day?', 'indian-rupee'], compare: ['This month against last month', 'calendar-check']
};
const NEEDS = { balance: 'money', salary: 'money', given: 'money', lastmoney: 'money', rate: 'money', days: 'days', leave: 'days', holiday: 'days', unmarked: 'days', day: 'any', compare: 'any' };
const open = (d, need) => (need === 'any' ? d.days || d.money : !need || Boolean(d[need]));
export const offersMine = (d) => Object.keys(MINE).filter((id) => open(d, NEEDS[id]));
/** What is asked next, after an answer. */
export const nextMine = (d, id) => ({ balance: ['salary', 'given', 'days'], salary: ['balance', 'leave', 'compare'], days: ['leave', 'unmarked', 'salary'], leave: ['days', 'unmarked', 'balance'], given: ['balance', 'lastmoney', 'salary'], lastmoney: ['given', 'balance'], day: ['days', 'leave', 'balance'], unmarked: ['days', 'balance'], rate: ['salary', 'balance'], compare: ['leave', 'balance'] }[id] || ['balance', 'days', 'given']).filter((k) => open(d, NEEDS[k]));

const STATUS = { present: ['Present', 'Vandhaachu', 'வந்தாச்சு'], half: ['Half day', 'Arai naal', 'அரை நாள்'], absent: ['Leave', 'Leave', 'லீவு'], holiday: ['Holiday', 'Vidumurai', 'விடுமுறை'] };
const WHAT = { advance: 'Advance', wage: 'Salary paid', opening: 'Advance before joining' };
const HOW = { cash: 'cash', upi: 'UPI', bank: 'bank' };

/**
 * The answer: { id, head, sub, rows: [{ art, t, s, e, tone }], note, mood, act: 'wrong' | 'details' | 'family' | '', choose: ids }.
 * d = the answer of drillrig_staff_mine. o = { family: a phone of the family, staleDay: 'today, 9:10 AM' when there is no signal }.
 */
export function answerMine(d, u, today, { family = false, staleDay = '' } = {}) {
    const lang = u.lang === 'tl' || u.lang === 'ta' || speaks(u.lang) ? u.lang : 'en';
    const say = sayIn(lang);
    const name = String(d.worker?.name || '').trim().split(/\s+/)[0] || 'Staff';
    const S = family ? { en: name, to: say('', `${name}-ku`, `${name}-க்கு`), gets: 'gets' } : { en: 'You', to: say('', 'Ungalukku', 'உங்களுக்கு'), gets: 'get' };
    const stale = staleDay ? say(en`No signal. This is from ${staleDay}.`, `Signal illa. Idhu ${staleDay} varaikum.`, `சிக்னல் இல்ல. இது ${staleDay} வரைக்கும்.`) : '';
    const notes = (...l) => [...l, stale].filter(Boolean).join(' ');
    const done = (a) => ({ id: u.id, rows: [], sub: '', mood: 'talk', act: '', ...a, note: notes(a.note) });
    const when = (p) => whenIn(lang, p);
    const days = (n) => say(en`${halfDays(n)} day${n > 0 && n <= 1 ? '' : 's'}`, `${halfDays(n)} naal`, `${halfDays(n)} நாள்`);
    const month = u.period || monthPeriod(today.slice(0, 7), today);

    if (u.lang === 'other') return done({ head: 'I am still learning your language.', note: 'Please ask in English, Tamil, Hindi, Kannada, Telugu or Malayalam, or tap one of these.', mood: 'sorry', choose: offersMine(d).slice(0, 4) });
    if (!u.id) {
        const odd = u.rest?.length ? u.rest.slice(0, 2).join(' ') : '';
        return done({ head: odd ? say(en`I do not know "${odd}".`, `"${odd}" enakku theriyala.`, `"${odd}" எனக்கு தெரியல.`) : say('I did not understand.', 'Enakku puriyala.', 'எனக்கு புரியல.'), sub: onlyThis(say, family, name), mood: 'sorry', choose: [...new Set([...(MINE[u.maybe] && open(d, NEEDS[u.maybe]) ? [u.maybe] : []), ...offersMine(d)])].slice(0, 4) });
    }
    if (u.id === 'hello') return done({ head: say(family ? 'Hello! What do you want to know?' : en`Hello ${name}! What do you want to know?`, `Vanakkam${family ? '' : ` ${name}`}! Enna theriyanum?`, `வணக்கம்${family ? '' : ` ${name}`}! என்ன தெரியணும்?`), mood: 'hello', choose: offersMine(d).slice(0, 4) });
    if (u.id === 'thanks') return done({ head: say('Happy to help!', 'Sandhosham!', 'சந்தோஷம்!'), mood: 'happy' });
    if (u.id === 'whoru') return done({ head: say('I am Chittu.', 'Naan Chittu.', 'நான் சிட்டு.'), sub: onlyThis(say, family, name), mood: 'hello', choose: offersMine(d).slice(0, 4) });
    if (u.id === 'shop') return done({ head: onlyThis(say, family, name), sub: say('For anything else, ask the owner.', 'Vera edhuvaa irundhaalum owner-kitta kelunga.', 'வேற எதுனா ஓனர்கிட்ட கேளுங்க.'), mood: 'sorry', choose: offersMine(d).slice(0, 4) });
    if (['wrong', 'details', 'family', 'howmark'].includes(u.id) && family) return done({ head: say('This phone can only look.', 'Indha phone-la paakka mattum mudiyum.', 'இந்த போன்ல பாக்க மட்டும் முடியும்.'), sub: say(en`${name} can do this on their own phone.`, `${name} avanga phone-la pannalaam.`, `${name} அவங்க போன்ல பண்ணலாம்.`), mood: 'sorry' });
    if (u.id === 'wrong') return done({ head: say('Tell your owner what is wrong.', 'Enna thappu nu owner-ku sollunga.', 'என்ன தப்புன்னு ஓனருக்கு சொல்லுங்க.'), sub: say('Your owner reads it and puts it right.', 'Owner padichittu sari pannuvaanga.', 'ஓனர் படிச்சிட்டு சரி பண்ணுவாங்க.'), act: 'wrong' });
    if (u.id === 'details') return done({ head: say('Your address and Aadhaar are in "My details".', 'Unga address, Aadhaar "My details"-la irukku.', 'உங்க அட்ரஸ், ஆதார் "My details"-ல இருக்கு.'), act: 'details' });
    if (u.id === 'family') return done({ head: say('Your family can see this page too.', 'Unga kudumbam-um idha paakkalaam.', 'உங்க குடும்பமும் இதை பாக்கலாம்.'), sub: say('They can only look.', 'Paakka mattum mudiyum.', 'பாக்க மட்டும் முடியும்.'), act: 'family' });
    if (u.id === 'howmark') return done({ head: d.mark ? say('Tap "I came today" on this page.', 'Indha page-la "I came today" thodunga.', 'இந்த பக்கத்துல "I came today" தொடுங்க.') : say('Your owner marks your days.', 'Unga naal-a owner mark pannuvaanga.', 'உங்க நாளை ஓனர் மார்க் பண்ணுவாங்க.'), sub: d.mark ? say('It counts after the owner says OK.', 'Owner OK sonna piragu kanakku-la varum.', 'ஓனர் OK சொன்ன பிறகு கணக்குல வரும்.') : '' });
    if (u.id === 'joined') return d.worker?.joinedOn ? done({ head: say(en`${S.en} joined on ${shortDate(d.worker.joinedOn)}`, `Serndha naal ${shortDate(d.worker.joinedOn)}`, `சேர்ந்த நாள் ${shortDate(d.worker.joinedOn)}`), mood: 'happy' }) : done({ head: say('The joining day is not entered.', 'Serndha naal podala.', 'சேர்ந்த நாள் போடல.'), mood: 'sorry' });

    if (!open(d, NEEDS[u.id])) {
        const what = NEEDS[u.id] === 'money' ? say('salary and money', 'sambalam', 'சம்பளம்') : say('days', 'naal kanakku', 'நாள் கணக்கு');
        return done({ head: say(en`The owner has not opened the ${what} here.`, `Owner indha page-la ${what} open pannala.`, `ஓனர் இந்த பக்கத்துல ${what} ஓபன் பண்ணல.`), sub: say('Please ask the owner.', 'Owner-kitta kelunga.', 'ஓனர்கிட்ட கேளுங்க.'), mood: 'sorry' });
    }
    const start = [d.worker?.joinedOn, d.marks?.[0]?.[0], d.cash?.[0]?.date].filter((x) => /^\d{4}-\d\d-\d\d$/.test(x || '')).sort()[0] || '';
    if (month.from > today && u.id !== 'balance' && u.id !== 'rate' && u.id !== 'lastmoney') return done({ head: say('That day has not come yet.', 'Andha naal innum varala.', 'அந்த நாள் இன்னும் வரல.'), mood: 'sorry' });
    if (start && month.to < start && u.id !== 'balance' && u.id !== 'lastmoney' && u.id !== 'compare') return done({ head: say(en`Nothing is here from before ${shortDate(start)}.`, `${shortDate(start)}-ku munnaadi edhuvum illa.`, `${shortDate(start)}-க்கு முன்னாடி எதுவும் இல்ல.`), mood: 'sorry' });

    const m = spanOf(d, month.from, month.to, today);
    const now = spanOf(d, `${today.slice(0, 7)}-01`, today, today); // balance: always as of today
    const said = (d.said || []).filter((x) => x[2] === 'new' && x[0] >= month.from && x[0] <= month.to).length;
    const waitNote = said ? say(en`${said} day${said > 1 ? 's' : ''} you told is waiting for the owner's OK, not counted yet.`, `Neenga sonna ${said} naal owner OK-ku wait pannudhu, innum serala.`, `நீங்க சொன்ன ${said} நாள் ஓனர் OK-க்கு காத்திருக்கு, இன்னும் சேரல.`) : '';
    // A day that counts, but no salary was entered for it: the sum would be too small, so it is said.
    const bare = (from, to) => (d.marks || []).filter(([day, s]) => day >= from && day <= to && day <= today && (s === 'present' || s === 'half') && !wageOn(d.worker, day)).length;
    const wageNote = (from, to) => { const n = bare(from, to); return n ? say(en`For ${n} day${n > 1 ? 's' : ''} no salary is entered, so the real amount can be more.`, `${n} naaluku sambalam podala, adhanaala unmaiyaana amount innum varalaam.`, `${n} நாளுக்கு சம்பளம் போடல, அதனால உண்மையான தொகை இன்னும் வரலாம்.`) : ''; };
    const noWage = !wageEntryOn(d.worker, today) && !(d.worker?.wages || []).length;
    const missing = notMarked(d, month.from, month.to, today);
    const inrRow = (art, t, n, tone = '') => ({ art, t, e: inr(n), tone });
    const moneyRow = (c) => ({ art: c.paidBy === 'upi' || c.paidBy === 'bank' ? 'indian-rupee' : 'hand-coins', t: WHAT[c.type] || 'Money', s: [c.date ? shortDate(c.date) : '', HOW[c.paidBy] || ''].filter(Boolean).join(', '), e: inr(c.amount) });

    switch (u.id) {
    case 'balance': {
        const b = now.balance;
        const rows = [now.before ? { art: 'calendar-check', t: say(en`From before ${shortDate(`${today.slice(0, 7)}-01`)}`, 'Munnaadi baaki', 'முன்னாடி பாக்கி'), e: `${now.before < 0 ? '−' : ''}${inr(Math.abs(now.before))}` } : null, inrRow('hand-coins', say('Salary this month', 'Intha maasa sambalam', 'இந்த மாச சம்பளம்'), now.salary), inrRow('indian-rupee', say('Given this month', 'Intha maasam kuduthadhu', 'இந்த மாசம் குடுத்தது'), now.given)].filter(Boolean);
        const first = '2000-01-01';
        if (noWage) return done({ head: say('The salary is not entered yet, so I cannot say the balance.', 'Sambalam innum podala, adhanaala baaki solla mudiyala.', 'சம்பளம் இன்னும் போடல, அதனால பாக்கி சொல்ல முடியல.'), sub: say('Please ask the owner.', 'Owner-kitta kelunga.', 'ஓனர்கிட்ட கேளுங்க.'), mood: 'sorry' });
        const late = u.period && u.period.to < today ? say('This is as of today.', 'Idhu innaiku varaikum.', 'இது இன்னைக்கு வரைக்கும்.') : '';
        const note = notes(late, wageNote(first, today), waitNote);
        if (!b) return done({ head: say('Nothing is open. All is settled.', 'Baaki edhuvum illa. Ellaam settle.', 'பாக்கி எதுவும் இல்ல. எல்லாம் செட்டில்.'), rows, note, mood: 'happy' });
        return b > 0 ? done({ sub: u.advance ? say('No advance is left to work off.', 'Advance meedhi illa.', 'அட்வான்ஸ் மீதி இல்ல.') : '', head: say(en`${S.en} still ${S.gets} ${inr(b)}`, `${S.to} innum ${inr(b)} varanum`, `${S.to} இன்னும் ${inr(b)} வரணும்`), rows, note, mood: 'happy' })
            : done({ head: say(en`${inr(-b)} of the advance is left to work off`, `Advance-la innum ${inr(-b)} kazhiyanum`, `அட்வான்ஸ்ல இன்னும் ${inr(-b)} கழியணும்`), sub: say('More was given than the salary till today.', 'Innaiku varaikum sambalatha vida adhigama kuduthirukku.', 'இன்னைக்கு வரைக்கும் சம்பளத்தை விட அதிகமா குடுத்திருக்கு.'), rows, note });
    }
    case 'salary': {
        if (noWage) return done({ head: say('The salary is not entered yet.', 'Sambalam innum podala.', 'சம்பளம் இன்னும் போடல.'), sub: say('Please ask the owner.', 'Owner-kitta kelunga.', 'ஓனர்கிட்ட கேளுங்க.'), mood: 'sorry' });
        return done({ head: say(en`Salary ${when(month)}: ${inr(m.salary)}`, `${up(when(month))} sambalam ${inr(m.salary)}`, `${when(month)} சம்பளம் ${inr(m.salary)}`),
            rows: [d.days ? { art: 'calendar-check', t: say('Days worked', 'Vandha naal', 'வந்த நாள்'), s: wageText(d.worker, month.to < today ? month.to : today).replace('/day', say(' a day', ' oru naaluku', ' ஒரு நாளைக்கு')).replace('/month', say(' a month', ' oru maasathuku', ' ஒரு மாசத்துக்கு')), e: halfDays(m.days) } : null, inrRow('indian-rupee', say('Given in this time', 'Kuduthadhu', 'குடுத்தது'), m.given), { art: 'hand-coins', t: now.balance < 0 ? say('Advance left now', 'Ippo advance meedhi', 'இப்போ அட்வான்ஸ் மீதி') : say('Balance now', 'Ippo baaki', 'இப்போ பாக்கி'), e: inr(Math.abs(now.balance)) }].filter(Boolean),
            note: notes(month.to >= today && month.k !== 'all' ? say('Counted till today.', 'Innaiku varaikum.', 'இன்னைக்கு வரைக்கும்.') : '', wageNote(month.from, month.to), waitNote), mood: m.salary ? 'happy' : 'talk' });
    }
    case 'given': {
        const kind = u.advance ? ['advance', 'opening'] : null;
        const fit = (l) => l.filter((c) => (!kind || kind.includes(c.type)) && (!u.mode || (c.paidBy || 'cash') === u.mode));
        const sum = (l) => l.reduce((t, c) => t + c.amount, 0);
        const all = fit(spanOf(d, '2000-01-01', today, today).money);
        const list = fit(m.money);
        const word = `${u.advance ? say('advance', 'advance', 'அட்வான்ஸ்') : say('money', 'panam', 'பணம்')}${u.mode ? say(en` by ${HOW[u.mode]}`, ` (${HOW[u.mode]})`, ` (${HOW[u.mode]})`) : ''}`;
        const more = u.period ? '' : say(en`Till now ${inr(sum(all))} in all.`, `Ithuvaraikum mothama ${inr(sum(all))}.`, `இதுவரைக்கும் மொத்தமா ${inr(sum(all))}.`);
        if (!list.length) return done({ head: say(en`No ${word} was given ${when(month)}.`, `${up(when(month))} ${word} edhuvum kudukala.`, `${when(month)} ${word} எதுவும் குடுக்கல.`), sub: all.length && !u.period ? more : '', rows: all.slice(0, 1).map((c) => ({ ...moneyRow(c), t: say(en`Last: ${WHAT[c.type]}`, `Kadaisiya: ${WHAT[c.type]}`, `கடைசியா: ${WHAT[c.type]}`) })) });
        return done({ head: say(u.advance || u.mode ? en`${S.en} got ${inr(sum(list))} ${word} ${when(month)}` : en`${S.en} got ${inr(sum(list))} ${when(month)}`, `${up(when(month))} ${inr(sum(list))} ${word} kuduthirukku`, `${when(month)} ${inr(sum(list))} ${word} குடுத்திருக்கு`), sub: more, rows: list.slice(0, 6).map(moneyRow), note: list.length > 6 ? say(en`The last 6 of ${list.length} are shown.`, `${list.length}-la kadaisi 6 kaatturen.`, `${list.length}-ல கடைசி 6 காட்டுறேன்.`) : '' });
    }
    case 'lastmoney': {
        const all = spanOf(d, '2000-01-01', today, today).money.filter((c) => c.type !== 'opening' && (!u.advance || c.type === 'advance'));
        if (!all.length) return done({ head: say('No money was given till now.', 'Ithuvaraikum panam edhuvum kudukala.', 'இதுவரைக்கும் பணம் எதுவும் குடுக்கல.') });
        const c = all[0]; const ago = daysBetween(c.date, today); const how = HOW[c.paidBy] ? ` ${HOW[c.paidBy]}` : '';
        return done({ head: say(how ? en`Last: ${inr(c.amount)}${how} on ${shortDate(c.date)}` : en`Last: ${inr(c.amount)} on ${shortDate(c.date)}`, `Kadaisiya ${shortDate(c.date)}, ${inr(c.amount)}${how}`, `கடைசியா ${shortDate(c.date)}, ${inr(c.amount)}${how}`), sub: `${WHAT[c.type]}, ${ago === 0 ? say('today', 'innaiku', 'இன்னைக்கு') : ago === 1 ? say('yesterday', 'nethu', 'நேத்து') : say(en`${ago} days ago`, `${ago} naal munnaadi`, `${ago} நாள் முன்னாடி`)}`,
            rows: all.slice(1, 4).map(moneyRow), note: say('The day the next one is given, the owner decides.', 'Adutha panam eppo nu owner dhaan solvaanga.', 'அடுத்த பணம் எப்போன்னு ஓனர்தான் சொல்வாங்க.') });
    }
    case 'rate': {
        const t = wageText(d.worker, today); const e = wageEntryOn(d.worker, today);
        if (!t) return done({ head: say('The salary is not entered yet.', 'Sambalam innum podala.', 'சம்பளம் இன்னும் போடல.'), mood: 'sorry' });
        const monthly = Number(e.perMonth) > 0;
        return done({ head: monthly ? say(en`${t.replace('/month', '')} a month`, `Oru maasathuku ${t.replace('/month', '')}`, `ஒரு மாசத்துக்கு ${t.replace('/month', '')}`) : say(en`${t.replace('/day', '')} a day`, `Oru naaluku ${t.replace('/day', '')}`, `ஒரு நாளைக்கு ${t.replace('/day', '')}`),
            sub: say(en`Since ${shortDate(e.from)}`, `${shortDate(e.from)} mudhal`, `${shortDate(e.from)} முதல்`), note: monthly ? say(en`That is ${inr(wageOn(d.worker, today))} for today. A leave day is cut.`, `Innaiku oru naaluku ${inr(wageOn(d.worker, today))}. Leave naal kazhiyum.`, `இன்னைக்கு ஒரு நாளுக்கு ${inr(wageOn(d.worker, today))}. லீவு நாள் கழியும்.`) : say('A half day is half of it.', 'Arai naaluku paadhi.', 'அரை நாளுக்கு பாதி.') });
    }
    case 'days':
        return done({ head: say(en`${days(m.days)} worked ${when(month)}`, `${up(when(month))} ${days(m.days)} velai`, `${when(month)} ${days(m.days)} வேலை`), sub: [`${m.count.present} ${say('full', 'full', 'முழு நாள்')}`, `${m.count.half} ${say('half', 'arai naal', 'அரை நாள்')}`, `${m.count.absent} ${say('leave', 'leave', 'லீவு')}`, m.count.holiday ? `${m.count.holiday} ${say('holiday', 'vidumurai', 'விடுமுறை')}` : ''].filter(Boolean).join(', '),
            rows: missing.length ? [{ art: 'calendar-check', t: say('Not marked', 'Mark pannaadha naal', 'மார்க் பண்ணாத நாள்'), s: some(missing), e: String(missing.length) }] : [], note: waitNote, mood: m.days ? 'happy' : 'talk' });
    case 'leave': {
        const off = [...m.marks].filter(([, s]) => s === 'absent').map(([day]) => day); const half = [...m.marks].filter(([, s]) => s === 'half').map(([day]) => day);
        return done({ head: off.length ? say(en`${days(off.length)} leave ${when(month)}`, `${up(when(month))} ${days(off.length)} leave`, `${when(month)} ${days(off.length)} லீவு`) : say(en`No leave ${when(month)}.`, `${up(when(month))} leave illa.`, `${when(month)} லீவு இல்ல.`),
            rows: [off.length ? { art: 'calendar-check', t: say('Leave', 'Leave', 'லீவு'), s: some(off, 10), e: String(off.length) } : null, half.length ? { art: 'calendar-check', t: say('Half days', 'Arai naal', 'அரை நாள்'), s: some(half, 10), e: String(half.length) } : null, missing.length ? { art: 'calendar-check', t: say('Not marked', 'Mark pannaadha naal', 'மார்க் பண்ணாத நாள்'), s: some(missing), e: String(missing.length) } : null].filter(Boolean), note: waitNote, mood: off.length ? 'talk' : 'happy' });
    }
    case 'holiday': {
        const l = [...m.marks].filter(([, s]) => s === 'holiday').map(([day]) => day);
        return done({ head: l.length ? say(en`${l.length} holiday${l.length > 1 ? 's' : ''} ${when(month)}`, `${up(when(month))} ${l.length} naal vidumurai`, `${when(month)} ${l.length} நாள் விடுமுறை`) : say(en`No holiday is marked ${when(month)}.`, `${up(when(month))} vidumurai mark pannala.`, `${when(month)} விடுமுறை மார்க் பண்ணல.`), sub: l.length ? some(l, 10) : '' });
    }
    case 'unmarked':
        return done({ head: missing.length ? say(en`${days(missing.length)} not marked ${when(month)}`, `${up(when(month))} ${days(missing.length)} mark pannala`, `${when(month)} ${days(missing.length)} மார்க் பண்ணல`) : say(en`Every day is marked ${when(month)}.`, `${up(when(month))} ellaa naalum mark pannirukku.`, `${when(month)} எல்லா நாளும் மார்க் பண்ணிருக்கு.`), sub: some(missing, 12), note: notes(missing.length && !family ? say('If you worked on one of these days, tell your owner.', 'Indha naal vandhirundhaa owner-ku sollunga.', 'இந்த நாள் வந்திருந்தா ஓனருக்கு சொல்லுங்க.') : '', waitNote), act: missing.length && !family ? 'wrong' : '', mood: missing.length ? 'talk' : 'happy' });
    case 'day': {
        const day = month.from; const s = m.marks.get(day); const told = (d.said || []).find((x) => x[0] === day);
        const given = d.money ? m.money : [];
        const word = s ? say(...STATUS[s]) : '';
        const what = !d.days ? '' : s ? word : told?.[2] === 'new' ? say(en`${say(...(STATUS[told[1]] || ['']))}, waiting for the owner's OK`, `${STATUS[told[1]]?.[1]}, owner OK-ku wait pannudhu`, `${STATUS[told[1]]?.[2]}, ஓனர் OK-க்கு காத்திருக்கு`) : say('not marked', 'mark pannala', 'மார்க் பண்ணல');
        if (!d.days && !given.length) return done({ head: say(en`No money was given ${when(month)}.`, `${up(when(month))} panam kudukala.`, `${when(month)} பணம் குடுக்கல.`) });
        return done({ head: `${shortDate(day)}${what ? `: ${what}` : ''}`, rows: [d.money && s && m.salary ? inrRow('hand-coins', say('Salary of the day', 'Andha naal sambalam', 'அந்த நாள் சம்பளம்'), m.salary) : null, ...given.map(moneyRow)].filter(Boolean), mood: s === 'present' ? 'happy' : 'talk' });
    }
    case 'compare': {
        const a = month; const b = u.vs || before(a, today); const x = m; const y = spanOf(d, b.from, b.to, today);
        const row = (art, t, p, q) => ({ art, t, s: `${up(when(b))}: ${q}`, e: p });
        const k = d.days ? x.days - y.days : x.salary - y.salary; const n = d.days ? days(Math.abs(k)) : inr(Math.abs(k));
        return done({ head: k ? say(en`${up(when(a))}: ${n} ${k > 0 ? 'more' : 'less'} than ${when(b)}`, `${up(when(b))} vida ${n} ${k > 0 ? 'adhigam' : 'kammi'}`, `${when(b)} விட ${n} ${k > 0 ? 'அதிகம்' : 'கம்மி'}`) : say(en`${up(when(a))} is the same as ${when(b)}`, 'Rendum onnu dhaan', 'ரெண்டும் ஒண்ணுதான்'),
            rows: [d.days ? row('calendar-check', say('Days worked', 'Vandha naal', 'வந்த நாள்'), halfDays(x.days), halfDays(y.days)) : null, d.days ? row('calendar-check', say('Leave', 'Leave', 'லீவு'), String(x.count.absent), String(y.count.absent)) : null, d.money ? row('hand-coins', say('Salary', 'Sambalam', 'சம்பளம்'), inr(x.salary), inr(y.salary)) : null, d.money ? row('indian-rupee', say('Given', 'Kuduthadhu', 'குடுத்தது'), inr(x.given), inr(y.given)) : null].filter(Boolean),
            note: notes(a.to > today ? say(en`${up(when(a))} is counted till today only.`, `${up(when(a))} innaiku varaikum mattum.`, `${when(a)} இன்னைக்கு வரைக்கும் மட்டும்.`) : '', d.money ? wageNote(b.from < a.from ? b.from : a.from, today) : '') });
    }
    default: return done({ head: say('I did not understand.', 'Enakku puriyala.', 'எனக்கு புரியல.'), mood: 'sorry', choose: offersMine(d).slice(0, 4) });
    }
}
const up = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const some = (l, n = 6) => (l.length > n ? `${l.slice(0, n).map(dayName).join(', ')} +${l.length - n}` : l.map(dayName).join(', '));
const onlyThis = (say, family, name) => (family ? say(en`I only know the days, salary and advance of ${name}.`, `${name}-oda naal, sambalam, advance mattum dhaan enakku theriyum.`, `${name}-ஓட நாள், சம்பளம், அட்வான்ஸ் மட்டும்தான் எனக்கு தெரியும்.`) : say('I only know your days, salary and advance.', 'Unga naal, sambalam, advance mattum dhaan enakku theriyum.', 'உங்க நாள், சம்பளம், அட்வான்ஸ் மட்டும்தான் எனக்கு தெரியும்.'));

/** The days from the first mark or the joining day till yesterday that nobody marked. */
export function notMarked(d, from, to, today) {
    const start = [d.worker?.joinedOn, d.marks?.[0]?.[0]].filter((x) => /^\d{4}-\d\d-\d\d$/.test(x || '')).sort()[0];
    if (!start) return [];
    const have = new Set((d.marks || []).map(([day]) => day)); const out = [];
    const end = to < today ? to : plusDays(today, -1);
    for (let day = from > start ? from : start; day <= end && out.length < 400; day = plusDays(day, 1)) if (!have.has(day)) out.push(day);
    return out;
}

/** One question, from the sentence to the answer: { u, a }. */
export function askMine(d, given, today, { last = null, id = '', family = false, staleDay = '' } = {}) {
    const text = readDays(given);
    const u = id ? { id, lang: langOf(text), period: null, rest: [] } : readMine(text, today, last);
    const said = within(u.lang, () => ideasIn(toksHere(text)).ideas);
    if (['given', 'lastmoney', 'balance'].includes(u.id)) u.advance = id ? id === 'given' : said.has('advance') || Boolean(last?.advance && u.period && !said.size);
    return { u, a: answerMine(d, u, today, { family, staleDay }) };
}
