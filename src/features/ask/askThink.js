// Ask DrillRig: the answers that need a thought, not only a number (owner, 29 Dec 2026: "give Chittu thinking power").
//   compare   this month against last: the same number of days on both sides, so a month that still runs is not called weak
//   why       what made the difference, the biggest first; says so when it is not less at all
//   average   for a foot and for a bore          enough   tank and pipes against the bores booked
//   todo      what needs you today               topbore, topcust, places, water, pipesused, dieselrate, bank
// Every number is made by the functions of the pages (moneyFor, stockFor, levelOf …). Nothing is guessed: what the app does
// not know is said ("I do not know your bank balance").
import { can, canSeeBills, isOwnerOrLocal, rigById, seesAllSpending, visibleRigs } from '../../cloud/access.js';
import { boreCount, newFeet } from '../../core/bores.js';
import { isHired } from '../../core/hired.js';
import { billRigId } from '../team/rigFilter.js';
import { isAgent } from '../hire/hireStore.js';
import { billDay, dueOf, totalOf } from '../report/reportMath.js';
import { payParts } from '../home/homeCards.js';
import { inr, moneyFor } from '../money/moneyMath.js';
import { about } from '../money/pnlMath.js';
import { bookOf, pnlAt } from '../money/pnlStore.js';
import { openBore } from '../money/pnlUI.js';
import { openCash } from '../cash/cashUI.js';
import { openList, seesBookings } from '../bookings/bookingStore.js';
import { lineOf, titleOf } from '../bookings/bookingMath.js';
import { openBooking } from '../bookings/bookingUI.js';
import { rigList, stockFor } from '../stock/stockHub.js';
import { NAME5 } from '../stock/pipe5.js';
import { openFivePipes } from '../stock/pipe5Page.js';
import { openPipeStock } from '../stock/stockUI.js';
import { pipesUsed } from '../stock/stockMath.js';
import { openDieselPage } from '../stock/dieselPage.js';
import { rigVehicles, vehLabel } from '../stock/dieselForm.js';
import { levelOf } from '../stock/dieselUI.js';
import { tankOf } from '../stock/dieselMath.js';
import { readTools } from '../tools/toolsUI.js';
import { shortDate } from '../tools/toolsMath.js';
import { readWorkers } from '../workers/staffForm.js';
import { readAttendance } from '../workers/attendanceUI.js';
import { isActive, marksOn } from '../workers/attendanceMath.js';
import { openStaff } from '../workers/staffPage.js';
import { paperSlideItems } from '../units/papersUI.js';
import { allTime, before, datesText, fair, monthPeriod, plusDays, rangePeriod } from './askTime.js';
import { sound } from './askMath.js';
import { en } from './askSay.js';
import { TOP, billRow, bores, cap, finals, inside, join, nf, no, notes, gapNote, noticed, notGiven, ownerOnly, sums } from './askAnswers.js';

const thisMonth = (c) => monthPeriod(c.today.slice(0, 7), c.today);
const past = (c) => (c.u.period && c.u.period.from <= c.today ? c.u.period : null);
const maySpend = () => can('expenses') && seesAllSpending();
const mayProfit = () => isOwnerOrLocal() || can('pnl');
const r1 = (n) => Math.round(n * 10) / 10;
/** Everything about a time, each number the way its page counts it. rigId null = all rigs. */
export function factsOf(c, p, rigId = c.rig?.id ?? null) {
    const on = inside(p);
    const m = moneyFor({ bills: c.bills, pre: c.pre, cash: c.cash, tools: readTools(), rig: rigId, defaultRig: c.defaultRig, on });
    const list = finals(rigId === null ? c.bills : c.bills.filter((b) => billRigId(b) === rigId), p);
    const fills = c.cash.filter((e) => e && !e.deleted && e.type === 'diesel' && on(e.date) && (rigId === null || e.rigId === rigId));
    const s = sums(list);
    const pl = mayProfit() ? pnlAt(c.app, { on, rig: rigId, pre: c.pre }) : null; // what the bores cost, not what was paid
    return {
        ...s, got: m.got, spent: m.spent, profit: pl?.profit || 0, cost: pl?.spent || 0, costs: pl?.groups || [], gst: m.gst, groups: m.groups,
        litres: fills.reduce((t, e) => t + (Number(e.litres) || 0), 0), diesel: fills.reduce((t, e) => t + (Math.round(Number(e.payLater ? e.dueAmount : e.amount)) || 0), 0),
        own: Math.round(list.reduce((t, b) => t + (isHired(b) ? 0 : newFeet(b.snapshot)), 0)) // feet our own rigs drilled: our diesel
    };
}
const NAMES = {
    feet: ['Feet', 'Adi', 'அடி', 'ruler'], bores: ['Bores', 'Bore', 'போர்', 'drill'], billed: ['Billed', 'Bill potadhu', 'பில் போட்டது', 'receipt'], got: ['Got', 'Vandhadhu', 'வந்தது', 'hand-coins'],
    spent: ['Spent', 'Selavu', 'செலவு', 'wallet'], cost: ['Cost of the work', 'Velai selavu', 'வேலை செலவு', 'wallet'], profit: ['Profit', 'Laabam', 'லாபம்', 'coins'], litres: ['Diesel', 'Diesel', 'டீசல்', 'fuel'], diesel: ['Diesel cost', 'Diesel selavu', 'டீசல் செலவு', 'fuel'], perFt: ['Billed for a foot', 'Oru adikku bill', 'ஒரு அடிக்கு பில்', 'indian-rupee']
};
const nameOf = (c, k) => c.say(...NAMES[k]);
const show = (k, v) => (k === 'feet' ? `${nf(v)} ft` : k === 'bores' ? nf(v) : k === 'litres' ? `${nf(v)} L` : k === 'perFt' ? `₹${r1(v)}` : inr(k === 'profit' || k === 'cost' ? about(v) : v));
const MAIN = { profit: 'profit', spent: 'spent', got: 'got', work: 'feet', dieselused: 'litres', rate: 'perFt', summary: 'billed' };
const BAD_UP = ['spent', 'cost', 'litres', 'diesel']; // more of it is not good news
const seen = (keys) => keys.filter((k) => (k === 'spent' || k === 'diesel' ? maySpend() : k === 'litres' ? can('stock') : k === 'profit' || k === 'cost' ? mayProfit() : canSeeBills()));
const allowed = (c, topic) => (topic === 'profit' ? mayProfit() || ownerOnly(c) : topic === 'spent' ? maySpend() || notGiven(c) : topic === 'dieselused' ? (can('stock') && !isAgent(c.app)) || notGiven(c) : canSeeBills() || notGiven(c));
const withRate = (f) => ({ ...f, perFt: f.feet ? f.billed / f.feet : 0 });
const pct = (a, b) => (b ? Math.round(((a - b) / Math.abs(b)) * 100) : null);
const sides = (c) => { const p = past(c) || thisMonth(c); const vs = c.u.vs || before(p, c.today); return vs ? fair(p, vs, c.today) : null; };
/** "1 Dec to 29 Dec against 1 Nov to 29 Nov": said whenever the two are not whole, plain months. */
const sidesText = (c, f) => { const [a, b] = [datesText(f.a.from, f.a.to), datesText(f.b.from, f.b.to)]; return c.say(en`${a}, against ${b}`, `${a}, munnadi ${b}`, `${a}, முன்னாடி ${b}`); };

function compare(c) {
    const topic = c.u.topic in MAIN ? c.u.topic : 'summary';
    const ok = allowed(c, topic); if (ok !== true) return ok;
    const f = sides(c); if (!f) return no(c, 'There is nothing before that to compare with.', 'Adhukku munnadi oppida edhuvum illa.', 'அதுக்கு முன்னாடி ஒப்பிட எதுவும் இல்ல.');
    const now = withRate(factsOf(c, f.a)); const was = withRate(factsOf(c, f.b));
    const k = MAIN[topic]; const d = now[k] - was[k]; const n = pct(now[k], was[k]);
    if (!now[k] && !was[k]) return { head: c.say('Nothing is entered in both times.', 'Rendulayum entry illa.', 'ரெண்டுலயும் என்ட்ரி இல்ல.'), s: sidesText(c, f), mood: 'calm' };
    const keys = seen(topic === 'summary' ? ['feet', 'bores', 'billed', 'got', 'spent', 'profit'] : [k, ...{ profit: ['billed', 'cost'], spent: ['feet'], got: ['billed'], work: ['bores', 'billed'], dieselused: ['diesel', 'feet'], rate: ['feet', 'billed'] }[topic]]);
    const A = c.when(f.a); const B = c.when(f.b); const amt = show(k, Math.abs(d));
    const what = topic === 'summary' ? nameOf(c, 'billed') : nameOf(c, k);
    return {
        bars: two(B, was[k], A, now[k]),
        head: Math.abs(d) < (k === 'perFt' ? 0.5 : 1) ? c.say(en`${what}: the same as ${B}`, `${what}: ${B} maariye`, `${what}: ${B} மாதிரியே`)
            : c.say(en`${what}: ${amt} ${d > 0 ? 'more' : 'less'} than ${B}`, `${what}: ${cap(B)} vida ${amt} ${d > 0 ? 'adhigam' : 'kammi'}`, `${what}: ${B} விட ${amt} ${d > 0 ? 'அதிகம்' : 'கம்மி'}`),
        s: join(c.rig?.name, sidesText(c, f)),
        rows: keys.map((x) => { const p = pct(now[x], was[x]); const up = now[x] >= was[x]; return { art: NAMES[x][3], t: nameOf(c, x), s: c.say(en`before ${show(x, was[x])}`, `munnadi ${show(x, was[x])}`, `முன்னாடி ${show(x, was[x])}`), e: join(show(x, now[x]), p === null || Math.abs(p) > 999 ? '' : `${p > 0 ? '+' : ''}${p}%`), tone: Math.round(now[x]) === Math.round(was[x]) || x === 'bores' ? '' : up === !BAD_UP.includes(x) ? 'good' : 'bad' }; }),
        note: notes(f.cut ? c.say(en`${cap(A)} is not over, so I took the same number of days.`, `${cap(A)} innum mudiyala, adhanaala adhe alavu naal eduthen.`, `${cap(A)} இன்னும் முடியல, அதனால அதே அளவு நாள் எடுத்தேன்.`) : '', gapOf(c, topic, f)),
        mood: d === 0 ? 'calm' : (d > 0) === !BAD_UP.includes(k) ? 'happy' : 'worry', why: SUMS.has(topic) && Boolean(n)
    };
}
const SUMS = new Set(['profit', 'spent', 'got', 'work', 'dieselused']);
/** The two sides as they stand beside Chittu (askProps.js, bars), the older one first. A loss cannot be a bar. */
const two = (a, was, b, now) => (was >= 0 && now >= 0 && was + now > 0 ? [[cap(a), was], [cap(b), now]] : undefined);

/** Is something not written on one of the two sides? */
const gapOf = (c, topic, f) => (topic === 'dieselused' && can('stock') ? gapNote(c, [f.b, f.a], { diesel: true }) : ['profit', 'spent', 'summary'].includes(topic) && maySpend() ? gapNote(c, [f.b, f.a], { topic: topic === 'spent' ? 'spent' : 'profit' }) : '');

function why(c) {
    if (c.u.rigs?.length === 2) return whyRigs(c);
    const topic = SUMS.has(c.u.topic) ? c.u.topic : 'profit';
    const ok = allowed(c, topic); if (ok !== true) return ok;
    const f = sides(c); if (!f) return no(c, 'There is nothing before that to compare with.', 'Adhukku munnadi oppida edhuvum illa.', 'அதுக்கு முன்னாடி ஒப்பிட எதுவும் இல்ல.');
    const now = factsOf(c, f.a); const was = factsOf(c, f.b); const k = MAIN[topic]; const d = Math.round(now[k] - was[k]); const B = c.when(f.b);
    const work = (x) => `${bores(c, x.bores)}, ${nf(x.feet)} ft`;
    const parts = []; // { art, t, s, by }: what each thing did to the number
    const add = (art, t, a, b, sign, s = '') => { if (Math.round(a) !== Math.round(b)) parts.push({ art, t, by: Math.round((a - b) * sign), s: s || `${inr(b)} → ${inr(a)}` }); };
    const groups = (sign, of = 'groups') => { for (const g of [...new Set([...now[of], ...was[of]].map((x) => x.key))]) { const v = (l) => l[of].find((x) => x.key === g)?.amount || 0; const it = [...now[of], ...was[of]].find((x) => x.key === g); add({ diesel: 'fuel', hire: 'rig', wages: 'users', emi: 'landmark', service: 'wrench', papers: 'file-text', moved: 'package' }[g] || (of === 'costs' && it.ic) || 'receipt', it.label, v(now), v(was), sign); } };
    if (topic === 'profit') { add('receipt', nameOf(c, 'billed'), now.billed, was.billed, 1, `${work(was)} → ${work(now)}`); add('file-text', 'GST', now.gst, was.gst, -1); groups(-1, 'costs'); }
    else if (topic === 'spent') groups(1);
    else if (topic === 'work' || topic === 'got' || topic === 'dieselused') {
        for (const r of visibleRigs().filter((r) => !c.rig || r.id === c.rig.id)) { const [a, b] = [factsOf(c, f.a, r.id), factsOf(c, f.b, r.id)]; const u = topic === 'work' ? (n) => `${nf(n)} ft` : topic === 'got' ? inr : (n) => `${nf(n)} L`; if (Math.round(a[k]) !== Math.round(b[k])) parts.push({ art: 'rig', t: r.name || c.say('Work', 'Velai', 'வேலை'), by: Math.round(a[k] - b[k]), s: `${u(b[k])} → ${u(a[k])}` }); }
        if (topic === 'dieselused' && now.own && was.own) parts.push({ art: 'ruler', t: c.say('Litres for a foot', 'Oru adikku litre', 'ஒரு அடிக்கு லிட்டர்'), by: null, s: `${(was.litres / was.own).toFixed(2)} → ${(now.litres / now.own).toFixed(2)}` });
        if (topic === 'got') parts.push({ art: 'receipt', t: nameOf(c, 'billed'), by: null, s: `${inr(was.billed)} → ${inr(now.billed)}` });
    }
    const what = nameOf(c, k); const amt = show(k, Math.abs(d));
    if (!d) return { head: c.say(en`${what} is the same as ${B}.`, `${what} ${B} maariye irukku.`, `${what} ${B} மாதிரியே இருக்கு.`), s: sidesText(c, f), mood: 'calm' };
    const main = parts.filter((x) => x.by !== null && Math.sign(x.by) === Math.sign(d)).sort((a, b) => Math.abs(b.by) - Math.abs(a.by));
    const other = parts.filter((x) => !main.includes(x)).sort((a, b) => Math.abs(b.by || 0) - Math.abs(a.by || 0));
    // They said "less" and it is more, or the other way round: say that first.
    const [low, high] = ['least', 'best'].map((x) => c.u.ideas?.has(x)); const saysLess = low && !high; const saysMore = high && !low; /* "more or less?" says neither */ const wrong = (saysLess && d > 0) || (saysMore && d < 0);
    const word = d > 0 ? ['more', 'adhigam', 'அதிகம்'] : ['less', 'kammi', 'கம்மி'];
    const sign = (x) => (x.by === null ? '' : `${x.by > 0 ? '+' : '−'}${topic === 'work' ? `${nf(Math.abs(x.by))} ft` : topic === 'dieselused' ? `${nf(Math.abs(x.by))} L` : inr(Math.abs(x.by))}`);
    return {
        bars: two(B, was[k], c.when(f.a), now[k]),
        head: wrong ? c.say(en`${what} is not ${saysLess ? 'less' : 'more'}. It is ${amt} ${word[0]} than ${B}.`, `${what} ${saysLess ? 'kammi' : 'adhigam'} illa. ${cap(B)} vida ${amt} ${word[1]}.`, `${what} ${saysLess ? 'கம்மி' : 'அதிகம்'} இல்ல. ${B} விட ${amt} ${word[2]}.`)
            : c.say(main[0] ? en`${what} is ${amt} ${word[0]} than ${B}. The biggest reason: ${main[0].t}` : en`${what} is ${amt} ${word[0]} than ${B}`, `${what} ${B} vida ${amt} ${word[1]}${main[0] ? `. Periya kaaranam: ${main[0].t}` : ''}`, `${what} ${B} விட ${amt} ${word[2]}${main[0] ? `. பெரிய காரணம்: ${main[0].t}` : ''}`),
        s: join(c.rig?.name, sidesText(c, f)),
        rows: [...main.slice(0, 4), ...other.slice(0, main.length ? 2 : 4)].map((x) => ({ art: x.art, t: x.t, s: x.s, e: sign(x), tone: x.by === null || topic === 'work' ? '' : (x.by > 0) === !BAD_UP.includes(k) ? 'good' : 'bad' })),
        note: notes(f.cut ? c.say(en`${cap(c.when(f.a))} is not over, so I took the same number of days.`, `${cap(c.when(f.a))} innum mudiyala, adhanaala adhe alavu naal eduthen.`, `${cap(c.when(f.a))} இன்னும் முடியல, அதனால அதே அளவு நாள் எடுத்தேன்.`) : '', gapOf(c, topic, f)), mood: (d > 0) === !BAD_UP.includes(k) ? 'happy' : 'think'
    };
}

/** "Why is rig 2 less than rig 1": the two side by side, and what makes the difference. */
function whyRigs(c) {
    const topic = ['profit', 'spent', 'got'].find((k) => c.u.ideas?.has(k)) || (c.u.ideas?.has('diesel') ? 'dieselused' : 'work');
    const ok = allowed(c, topic); if (ok !== true) return ok;
    const p = past(c) || thisMonth(c); const [r, q] = /\bvida\b|விட/i.test(c.q || '') ? [...c.u.rigs].reverse() : c.u.rigs; /* "rig 1 vida rig 2 kammi" is about rig 2 */ const [a, b] = [r, q].map((x) => factsOf(c, p, x.id)); const k = MAIN[topic]; const d = Math.round(a[k] - b[k]); const w = c.when(p);
    const each = (f) => (f.bores ? Math.round(f.feet / f.bores) : 0);
    const keys = [...new Set([k, 'bores', 'each', ...seen(['feet', 'billed', topic === 'profit' ? 'cost' : 'spent', 'litres'])])]; const val = (f, x) => (x === 'each' ? each(f) : f[x]); const text = (f, x) => (x === 'each' ? `${nf(each(f))} ft` : show(x, f[x]));
    // The reason: fewer bores, or shorter bores? The one that is further apart says it.
    const part = (x, y) => (Math.max(x, y) ? Math.min(x, y) / Math.max(x, y) : 1); const byBores = part(a.bores, b.bores) <= part(each(a), each(b));
    const same = Math.sign(d) === Math.sign(byBores ? a.bores - b.bores : each(a) - each(b));
    const reason = !d || !same || ['spent', 'dieselused'].includes(topic) ? '' : byBores ? c.say(en`${r.name} did ${bores(c, a.bores)}, ${q.name} ${b.bores}`, `${r.name} ${bores(c, a.bores)}, ${q.name} ${b.bores}`, `${r.name} ${bores(c, a.bores)}, ${q.name} ${b.bores}`) : c.say(en`a bore of ${r.name} is ${nf(each(a))} ft on average, of ${q.name} ${nf(each(b))} ft`, `${r.name} bore sarasari ${nf(each(a))} adi, ${q.name} ${nf(each(b))} adi`, `${r.name} போர் சராசரி ${nf(each(a))} அடி, ${q.name} ${nf(each(b))} அடி`);
    const what = nameOf(c, k).toLowerCase(); const amt = show(k, Math.abs(d));
    return {
        bars: two(r.name, a[k], q.name, b[k]),
        head: !d ? c.say(en`${r.name} and ${q.name} are the same ${w}, ${show(k, a[k])}`, `${cap(w)} ${r.name}, ${q.name} rendum onnu dhaan, ${show(k, a[k])}`, `${w} ${r.name}, ${q.name} ரெண்டும் ஒண்ணு தான், ${show(k, a[k])}`)
            : `${c.say(en`${r.name} is ${amt} ${d > 0 ? 'above' : 'below'} ${q.name} in ${what} ${w}`, `${cap(w)} ${r.name} ${what}, ${q.name} vida ${amt} ${d > 0 ? 'adhigam' : 'kammi'}`, `${w} ${r.name} ${what}, ${q.name} விட ${amt} ${d > 0 ? 'அதிகம்' : 'கம்மி'}`)}`,
        rows: keys.filter((x) => val(a, x) || val(b, x)).map((x) => ({ art: x === 'each' ? 'ruler' : NAMES[x][3], t: x === 'each' ? c.say('Feet for a bore', 'Oru borekku adi', 'ஒரு போருக்கு அடி') : nameOf(c, x), s: `${r.name}: ${text(a, x)}, ${q.name}: ${text(b, x)}`, e: `${val(a, x) - val(b, x) < 0 ? '−' : '+'}${x === 'each' ? `${nf(Math.abs(each(a) - each(b)))} ft` : show(x, Math.abs(a[x] - b[x]))}` })),
        note: notes(reason ? c.say(en`Why: ${reason}.`, `Kaaranam: ${reason}.`, `காரணம்: ${reason}.`) : '', topic === 'profit' ? notes(c.say('Expenses without a rig are not in here.', 'Rig podaadha selavu idhula illa.', 'ரிக் போடாத செலவு இதுல இல்ல.'), gapNote(c, [p])) : ''), mood: 'think'
    };
}

/** For a foot and for a bore. A month with fewer than 3 bores says little: then the last 3 months. */
function average(c) {
    const topic = c.u.topic || 'summary'; const ok = allowed(c, topic === 'rate' || topic === 'summary' ? 'work' : topic); if (ok !== true) return ok;
    let p = past(c) || thisMonth(c); let f = factsOf(c, p); let wide = false;
    if (!past(c) && f.bores < 3) { p = { ...rangePeriod(`${plusDays(`${c.today.slice(0, 7)}-01`, -40).slice(0, 7)}-01`, c.today, c.today), label: { en: 'in the last 3 months', tl: 'kadaisi 3 maasam', ta: 'கடைசி 3 மாசம்' } }; f = factsOf(c, p); wide = true; }
    if (!f.bores || !f.feet) return { head: c.say(en`No bore ${c.when(p)}.`, `${cap(c.when(p))} bore illa.`, `${c.when(p)} போர் இல்ல.`), mood: 'calm' };
    const dry = topic === 'dieselused' ? gapNote(c, [p], { diesel: true }) : '';
    if (dry) return { head: c.say('I cannot say yet how much diesel a foot takes.', 'Oru adikku evlo diesel nu innum solla mudiyala.', 'ஒரு அடிக்கு எவ்வளவு டீசல்னு இன்னும் சொல்ல முடியல.'), s: join(c.rig?.name, `${cap(c.when(p))}: ${nf(f.litres)} L, ${nf(f.feet)} ft`), note: notes(dry, c.say('When every fill is entered, I can tell it.', 'Ovvoru murai diesel podum bodhum entry potta solluven.', 'ஒவ்வொரு முறை டீசல் போடும் போதும் என்ட்ரி போட்டா சொல்லுவேன்.')), mood: 'think', acts: [{ text: 'Diesel page', go: () => openDieselPage(c.app, { rigId: c.rig?.id }) }] };
    const perBore = c.u.ideas?.has('perbore') || (!c.u.ideas?.has('perfoot') && ['work', 'profit'].includes(topic));
    const k = { profit: 'profit', spent: 'spent', got: 'got', dieselused: 'litres', work: 'feet' }[topic] || 'billed';
    const each = (x, by) => (x === 'litres' ? (by === 'bore' ? `${nf(f.litres / f.bores)} L` : `${(f.litres / (f.own || f.feet)).toFixed(2)} L`) : x === 'feet' ? `${nf(f.feet / f.bores)} ft` : by === 'bore' ? inr(f[x] / f.bores) : `₹${r1(f[x] / f.feet)}`);
    const by = perBore || k === 'feet' ? 'bore' : 'foot';
    const keys = seen([...new Set([k, 'billed', ...(topic === 'spent' || !mayProfit() ? ['spent'] : ['cost', 'profit']), 'litres'])]).filter((x) => x === k || f[x]);
    return {
        head: by === 'bore' ? c.say(en`${nameOf(c, k)} for a bore: ${each(k, 'bore')}`, `Oru borekku ${nameOf(c, k).toLowerCase()}: ${each(k, 'bore')}`, `ஒரு போருக்கு ${nameOf(c, k)}: ${each(k, 'bore')}`) : c.say(en`${k === 'billed' ? 'Billed' : nameOf(c, k)} for a foot: ${each(k, 'foot')}`, `Oru adikku ${k === 'billed' ? 'bill' : nameOf(c, k).toLowerCase()}: ${each(k, 'foot')}`, `ஒரு அடிக்கு ${k === 'billed' ? 'பில்' : nameOf(c, k)}: ${each(k, 'foot')}`),
        s: join(c.rig?.name, `${cap(c.when(p))}: ${bores(c, f.bores)}, ${nf(f.feet)} ft`),
        rows: keys.map((x) => ({ art: NAMES[x === 'billed' ? 'billed' : x][3], t: nameOf(c, x), s: x === 'feet' ? '' : c.say(en`${each(x, 'bore')} for a bore`, `oru borekku ${each(x, 'bore')}`, `ஒரு போருக்கு ${each(x, 'bore')}`), e: x === 'feet' ? each(x, 'bore') : `${each(x, 'foot')} / ft`, tone: x === 'profit' ? (f.profit >= 0 ? 'good' : 'bad') : '' })),
        note: notes(wide ? c.say('Too few bores this month, so I took 3 months.', 'Intha maasam bore kammi, adhanaala 3 maasam eduthen.', 'இந்த மாசம் போர் கம்மி, அதனால 3 மாசம் எடுத்தேன்.') : '', ['profit', 'spent', 'summary'].includes(topic) && maySpend() ? gapNote(c, [p], { topic: topic === 'spent' ? 'spent' : 'profit' }) : ''), mood: 'talk'
    };
}

/** The usual pipe of a bore: the middle one of the last 20 that took any. */
function usualPipe(c, key, rigId) {
    const of = (b) => { const u = pipesUsed(b); return key === 'casing1' ? u.p1 : key === 'casing2' ? u.p2 : isHired(b) ? 0 : Number(b.snapshot?.pvc5Length) || 0; };
    const take = (l) => l.map((b) => of(b) / boreCount(b.snapshot)).filter((n) => n > 0).slice(0, 20).sort((a, b) => a - b);
    const list = finals(c.bills, null).sort((a, b) => billDay(b).localeCompare(billDay(a)));
    const mine = take(list.filter((b) => billRigId(b) === rigId)); const l = mine.length >= 3 ? mine : take(list);
    return l.length ? l[Math.floor(l.length / 2)] : 0;
}
/** Tank and pipes against the bores that are booked (the day asked, else the next 7 days). */
function enough(c) {
    if (isAgent(c.app) || !can('stock')) return notGiven(c);
    const p = c.u.period && c.u.period.to >= c.today ? c.u.period : { ...rangePeriod(c.today, plusDays(c.today, 6), c.today), label: { en: 'in the next 7 days', tl: 'adutha 7 naalla', ta: 'அடுத்த 7 நாள்ல' } };
    const books = seesBookings() ? openList(c.app).filter((b) => b.date && b.date >= c.today && inside(p)(b.date)) : [];
    const what = c.u.topic || ''; const memo = {}; const rows = []; let unknown = false;
    for (const r of rigList().filter((x) => !c.rig || x.id === c.rig.id || x.id === null)) {
        const need = books.filter((b) => r.id === null || b.rigId === r.id || (!b.rigId && rigList().length === 1)).length;
        if (what !== 'pipes') {
            const tanks = rigVehicles(r.id).filter((v) => tankOf(v)).map((v) => { try { return { v, lv: levelOf(c.app, v, memo) }; } catch { return null; } }).filter((x) => x?.lv);
            const known = tanks.filter((x) => Number.isFinite(x.lv.boresLeft) && x.lv.boresLeft !== null);
            if (!known.length) { unknown = unknown || tanks.length > 0 || what === 'diesel'; }
            for (const x of known) rows.push({ art: 'fuel', t: vehLabel(x.v), left: x.lv.boresLeft, need, s: `${nf(x.lv.level)} L`, go: () => openDieselPage(c.app, { rigId: r.id }) });
        }
        if (what !== 'diesel') {
            const st = stockFor(c.app, r.id);
            for (const k of ['casing1', 'pvc5', 'casing2']) {
                if (c.u.pipe ? !c.u.pipe.includes(k) : k === 'casing2') continue;
                if (!(k === 'pvc5' ? st.s.pvc5?.tracking : st.s.tracking)) continue;
                const per = usualPipe(c, k, r.id); if (!per) continue;
                const name = k === 'pvc5' ? NAME5 : k === 'casing1' ? c.app.getCasing1ShortName?.() || '7"' : c.app.getCasing2ShortName?.() || '10"'; const ft = st.s[k]?.balance || 0;
                rows.push({ art: 'cylinder', t: join(r.name, `${name} ${c.say('pipes', 'pipe', 'பைப்')}`), left: Math.max(0, Math.floor(ft / per)), need, s: c.say(en`${nf(ft)} ft, ${nf(per)} ft a bore`, `${nf(ft)} adi, oru borekku ${nf(per)}`, `${nf(ft)} அடி, ஒரு போருக்கு ${nf(per)}`), go: () => (k === 'pvc5' ? openFivePipes : openPipeStock)(c.app, { rigId: r.id }) });
            }
        }
    }
    if (!rows.length) return { head: c.say('I cannot say yet.', 'Innum solla mudiyala.', 'இன்னும் சொல்ல முடியல.'), note: c.say('Put the litres in the tank and the pipe count once (Stock, Adjust). After a few bores I know how many more it is for.', 'Tank litre-um pipe count-um oru murai podunga (Stock, Adjust). Sila bore piragu innum ethanaikku podhum nu solluven.', 'டேங்க் லிட்டரும் பைப் கணக்கும் ஒரு முறை போடுங்க (Stock, Adjust). சில போர் பிறகு இன்னும் எத்தனைக்கு போதும்னு சொல்லுவேன்.'), mood: 'sorry', acts: c.app.openStock ? [{ text: 'Stock', go: () => c.app.openStock() }] : [] };
    const short = rows.filter((x) => x.left < x.need).sort((a, b) => (a.left - a.need) - (b.left - b.need)); const least = [...rows].sort((a, b) => a.left - b.left)[0]; const w = c.when(p);
    const head = short.length ? short[0].left < 1 ? c.say(en`${short[0].t}: not enough for a bore. ${bores(c, short[0].need)} booked ${w}`, `${short[0].t}: oru borekku kooda podhaadhu. ${cap(w)} ${bores(c, short[0].need)} booking`, `${short[0].t}: ஒரு போருக்கு கூட போதாது. ${w} ${bores(c, short[0].need)} புக்கிங்`)
        : c.say(en`${short[0].t}: enough for ${bores(c, short[0].left)}, but ${short[0].need} booked ${w}`, `${short[0].t}: ${bores(c, short[0].left)} varaikum dhaan podhum, ${w} ${short[0].need} booking`, `${short[0].t}: ${bores(c, short[0].left)} வரைக்கும் தான் போதும், ${w} ${short[0].need} புக்கிங்`)
        : books.length ? c.say(en`Yes, enough for the ${bores(c, books.length)} booked ${w}`, `Podhum, ${w} booking ${bores(c, books.length)}`, `போதும், ${w} புக்கிங் ${bores(c, books.length)}`)
            : c.say(en`${least.t}: enough for about ${bores(c, least.left)}`, `${least.t}: innum sumaar ${bores(c, least.left)} podhum`, `${least.t}: இன்னும் சுமார் ${bores(c, least.left)} போதும்`);
    return { head, s: c.rig?.name, rows: rows.sort((a, b) => (a.left - a.need) - (b.left - b.need)).slice(0, 8).map((x) => ({ art: x.art, t: x.t, s: x.s, e: bores(c, x.left), tone: x.left < x.need ? 'bad' : x.need ? 'good' : '', go: x.go })), note: join(books.length ? '' : c.say(en`No bore is booked ${w}.`, `${cap(w)} booking illa.`, `${w} புக்கிங் இல்ல.`), unknown ? c.say('The level of one tank is not known yet.', 'Oru tank-oda alavu innum theriyala.', 'ஒரு டேங்கோட அளவு இன்னும் தெரியல.') : ''), mood: short.length ? 'alert' : 'happy' };
}

/** What needs you today: work first, then what is late, then what is low. */
function todo(c) {
    const rows = []; const add = (fn) => { try { const x = fn(); if (x) rows.push(...[].concat(x)); } catch { /* the others still show */ } };
    if (seesBookings()) add(() => { const l = openList(c.app).filter((b) => b.date && b.date <= c.today).sort((a, b) => b.date.localeCompare(a.date)); return l.slice(0, 3).map((b) => ({ art: 'booking', t: titleOf(b), s: join(b.date === c.today ? c.say('Bore today', 'Innaiku bore', 'இன்னைக்கு போர்') : c.say(en`Booked for ${shortDate(b.date)}, still open`, `${shortDate(b.date)} booking, innum open`, `${shortDate(b.date)} புக்கிங், இன்னும் open`), lineOf(b, rigById(b.rigId)?.name)), tone: b.date < c.today ? 'bad' : '', go: () => openBooking(c.app, b.id) })); });
    if (!isAgent(c.app) && can('workers')) add(() => { const l = readWorkers().filter((w) => isActive(w) && !w.deleted); const m = marksOn(readAttendance(), c.today); const left = l.filter((w) => !m.get(w.id)).length; return left ? { art: 'hard-hat', t: c.say('Attendance is not marked', 'Attendance podala', 'வருகை போடல'), s: c.say(en`${left} of ${l.length} people today`, `Innaiku ${l.length} perla ${left} peru`, `இன்னைக்கு ${l.length} பேர்ல ${left} பேர்`), go: () => openStaff(c.app) } : null; });
    if (isOwnerOrLocal()) {
        add(() => paperSlideItems(c.today).filter((x) => x.state !== 'ok').slice(0, 2).map((p) => ({ art: 'file-text', t: `${p.paper.label} ${c.say('to renew', 'renew pannanum', 'புதுப்பிக்கணும்')}`, s: rigById(p.rigId)?.name || '', e: shortDate(p.paper.till), tone: 'bad', go: () => c.app.openPapers?.() })));
        add(() => payParts(c.app).filter((x) => x.key.startsWith('emi-')).slice(0, 2).map((x) => ({ art: x.art, t: x.name, s: x.sub, e: inr(x.amount), go: x.open })));
    }
    add(() => noticed(c.app, c.today).map((x) => ({ art: x.art, t: x.t, s: x.s, tone: x.mood === 'alert' ? 'bad' : '', go: x.go })));
    const n = rows.length;
    return n ? { head: c.say(en`${n} thing${n === 1 ? ' needs' : 's need'} you today`, `Innaiku ${n} vishayam paakanum`, `இன்னைக்கு ${n} விஷயம் பார்க்கணும்`), rows: rows.slice(0, 8), mood: 'talk' } : { head: c.say('Nothing is waiting for you now.', 'Ippo edhuvum baaki illa.', 'இப்போ எதுவும் பாக்கி இல்ல.'), mood: 'happy' };
}

// ------------------------------------------------------------------ the most, the least, by place
const byLimit = (c) => (b) => { const l = c.u.limit || {}; const ft = Number(b.snapshot?.totalDepth) / boreCount(b.snapshot); const amt = totalOf(b); return (!l.minFeet || ft > l.minFeet) && (!l.maxFeet || ft < l.maxFeet) && (!l.minAmt || amt > l.minAmt) && (!l.maxAmt || amt < l.maxAmt); };
/** The bores that earned the most (or the least), by Profit & Loss. */
function topprofit(c) {
    if (!mayProfit()) return ownerOnly(c);
    const p = past(c); const w = c.when(p || allTime(c.today)); const few = c.u.ideas?.has('least') && !c.u.ideas?.has('best');
    const book = bookOf(c.app); const list = finals(c.mine, p).filter(byLimit(c)).map((b) => book.lines.get(b.id)).filter(Boolean).sort((a, b) => (few ? a.profit - b.profit : b.profit - a.profit));
    if (!list.length) return { head: c.say(en`No bore ${w}.`, `${cap(w)} bore illa.`, `${w} போர் இல்ல.`), mood: 'calm' };
    const who = join(list[0].bill.custName || 'Direct bill', list[0].bill.custLocation); const v = show('profit', list[0].profit);
    return { head: few ? c.say(en`The bore that gave the least ${w}: about ${v}, ${who}`, `${cap(w)} kammi laabam: sumaar ${v}, ${who}`, `${w} கம்மி லாபம்: சுமார் ${v}, ${who}`) : c.say(en`The bore that gave the most ${w}: about ${v}, ${who}`, `${cap(w)} adhiga laabam: sumaar ${v}, ${who}`, `${w} அதிக லாபம்: சுமார் ${v}, ${who}`), s: c.rig?.name,
        rows: list.slice(0, TOP).map((l) => ({ ...billRow(c, l.bill, show('profit', l.profit)), tone: l.profit < 0 ? 'bad' : '', ...(isOwnerOrLocal() ? { go: () => openBore(c.app, l.id) } : {}) })), mood: list[0].profit < 0 ? 'worry' : 'happy' };
}
function topbore(c) {
    if (c.u.ideas?.has('profit')) return topprofit(c);
    if (!canSeeBills()) return notGiven(c);
    const p = past(c); const deep = c.u.ideas?.has('deepest') || c.u.ideas?.has('depth') || c.u.ideas?.has('feet'); const w = c.when(p || allTime(c.today));
    const ft = (b) => (Number(b.snapshot?.totalDepth) || 0) / boreCount(b.snapshot);
    const list = finals(c.mine, p).filter(byLimit(c)).sort((a, b) => (deep ? ft(b) - ft(a) : totalOf(b) - totalOf(a)));
    if (!list.length) return { head: c.say(en`No bore ${w}.`, `${cap(w)} bore illa.`, `${w} போர் இல்ல.`), mood: 'calm' };
    const b = list[0]; const who = join(b.custName || 'Direct bill', b.custLocation);
    return { head: deep ? c.say(en`The deepest bore ${w}: ${nf(ft(b))} ft, ${who}`, `${cap(w)} rombha aazham: ${nf(ft(b))} adi, ${who}`, `${w} ரொம்ப ஆழம்: ${nf(ft(b))} அடி, ${who}`) : c.say(en`The biggest bill ${w}: ${inr(totalOf(b))}, ${who}`, `${cap(w)} periya bill: ${inr(totalOf(b))}, ${who}`, `${w} பெரிய பில்: ${inr(totalOf(b))}, ${who}`), s: c.rig?.name, rows: list.slice(0, TOP).map((x) => billRow(c, x, deep ? `${nf(ft(x))} ft` : inr(totalOf(x)))), mood: 'happy' };
}
const placeKey = (b) => sound(String(b.custLocation || '').replace(/\s+/g, ''));
function grouped(list, keyOf) { const by = new Map(); for (const b of list) { const k = keyOf(b); if (k) by.set(k, [...(by.get(k) || []), b]); } return [...by.values()]; }
function topcust(c) {
    if (!canSeeBills()) return notGiven(c);
    const p = past(c); const w = c.when(p || allTime(c.today));
    const all = grouped(finals(c.mine, p).filter((b) => b.custName && b.custName !== 'Walk-in Customer'), (b) => b.customerId || `${sound(b.custName)}|${String(b.custPhone || '').slice(-10)}`).map((l) => ({ l, sum: l.reduce((t, b) => t + totalOf(b), 0) })).sort((a, b) => b.sum - a.sum);
    if (!all.length) return { head: c.say(en`No bill ${w}.`, `${cap(w)} bill illa.`, `${w} பில் இல்ல.`), mood: 'calm' };
    return { head: c.say(en`${all[0].l[0].custName} gave the most work ${w}, ${inr(all[0].sum)}`, `${cap(w)} ${all[0].l[0].custName} dhaan adhigam, ${inr(all[0].sum)}`, `${w} ${all[0].l[0].custName} தான் அதிகம், ${inr(all[0].sum)}`), rows: all.slice(0, TOP).map(({ l, sum }) => ({ art: 'users', t: join(l[0].custName, l[0].custLocation), s: bores(c, sums(l).bores), e: inr(sum), go: l[0].customerId ? () => c.app.openCustomerDetailModal(l[0].customerId) : null })), mood: 'happy' };
}
function places(c) {
    if (!canSeeBills()) return notGiven(c);
    const p = past(c); const w = c.when(p || allTime(c.today)); const has = (k) => c.u.ideas?.has(k);
    const k = has('booking') && !has('bore') ? 'booking' : has('due') ? 'due' : has('bill') || has('money') || has('got') ? 'billed' : has('depth') ? 'depth' : has('bore') && !has('feet') ? 'bores' : 'feet';
    if (k === 'booking' && !seesBookings()) return notGiven(c);
    const src = k === 'booking' ? openList(c.app).map((b) => ({ ...b, custLocation: b.village })).filter((b) => !p || (b.date && inside(p)(b.date))) : finals(c.mine, p).filter((b) => b.custLocation);
    const all = grouped(src, placeKey).map((l) => ({ l, v: k === 'booking' ? l.length : k === 'due' ? l.reduce((t, b) => t + Math.max(0, dueOf(b)), 0) : k === 'depth' ? sums(l).feet / Math.max(1, sums(l).bores) : sums(l)[k] })).filter((x) => x.v > 0).sort((a, b) => (has('least') && !has('best') ? a.v - b.v : b.v - a.v) || sums(b.l).feet - sums(a.l).feet);
    if (!all.length) return { head: c.say(en`Nothing to show ${w}.`, `${cap(w)} edhuvum illa.`, `${w} எதுவும் இல்ல.`), mood: 'calm' };
    const t = (x) => (k === 'booking' ? c.say(en`${x.v} booked`, `${x.v} booking`, `${x.v} புக்கிங்`) : k === 'bores' ? bores(c, x.v) : k === 'feet' || k === 'depth' ? `${nf(x.v)} ft` : inr(x.v)); const name = all[0].l[0].custLocation; const few = has('least') && !has('best');
    return { head: k === 'due' ? c.say(en`${name} has the ${few ? 'least' : 'most'} dues, ${t(all[0])}`, `${name}-la dhaan ${few ? 'kammi' : 'adhigam'} baaki, ${t(all[0])}`, `${name}-ல தான் ${few ? 'கம்மி' : 'அதிகம்'} பாக்கி, ${t(all[0])}`) : c.say(en`${few ? 'The least' : 'The most'} ${w}: ${name}, ${t(all[0])}`, `${cap(w)} ${few ? 'kammi' : 'adhigam'}: ${name}, ${t(all[0])}`, `${w} ${few ? 'கம்மி' : 'அதிகம்'}: ${name}, ${t(all[0])}`), s: c.rig?.name, rows: all.slice(0, 6).map((x) => ({ art: 'map-pin', t: x.l[0].custLocation, s: k === 'booking' ? '' : k === 'bores' ? `${nf(sums(x.l).feet)} ft` : bores(c, sums(x.l).bores), e: t(x), ask: `${x.l[0].custLocation} ${k === 'due' ? c.say('dues', 'baaki', 'பாக்கி') : c.say('depth', 'aazham', 'ஆழம்')}` })), note: k === 'booking' ? c.say('Bookings that are open now.', 'Ippo open-la irukura booking.', 'இப்போ open-ல இருக்கிற புக்கிங்.') : '', mood: 'talk' };
}
/** Water is what the work details say. A bore without a word about water is not called dry. */
function water(c) {
    if (!canSeeBills()) return notGiven(c);
    const p = past(c); const w = c.when(p || allTime(c.today)); const list = finals(c.mine, p).filter(byLimit(c)); const inch = (b) => Number(b.work?.waterIn) || 0;
    if (!list.length) return { head: c.say(en`No bore ${w}.`, `${cap(w)} bore illa.`, `${w} போர் இல்ல.`), mood: 'calm' };
    const wet = list.filter((b) => inch(b) > 0); const note = c.say('Water is taken from Work details. A bore without it is not counted as dry: DrillRig does not mark dry bores yet.', 'Work details-la potta thanni alavu idhu. Podaadha bore-a "dry" nu solla maaten: DrillRig-la dry bore kuripu innum illa.', 'Work details-ல போட்ட தண்ணி அளவு இது. போடாத போரை "dry"னு சொல்ல மாட்டேன்: DrillRig-ல dry bore குறிப்பு இன்னும் இல்ல.');
    if (!wet.length) return { head: c.say(en`Water is not written on any of the ${bores(c, list.length)} ${w}.`, `${cap(w)} ${bores(c, list.length)}, edhulayum thanni alavu podala.`, `${w} ${bores(c, list.length)}, எதுலயும் தண்ணி அளவு போடல.`), note, mood: 'calm' };
    if (c.u.ideas?.has('village')) { const by = grouped(list.filter((b) => b.custLocation), placeKey).map((l) => ({ l, n: l.filter((b) => inch(b) > 0).length })).filter((x) => x.n).sort((a, b) => b.n - a.n); if (by.length) return { head: c.say(en`Water was written most in ${by[0].l[0].custLocation}, ${by[0].n} of ${bores(c, by[0].l.length)}`, `${by[0].l[0].custLocation}-la dhaan adhigam thanni, ${by[0].l.length} bore-la ${by[0].n}`, `${by[0].l[0].custLocation}-ல தான் அதிகம் தண்ணி, ${by[0].l.length} போர்ல ${by[0].n}`), rows: by.slice(0, 6).map((x) => ({ art: 'map-pin', t: x.l[0].custLocation, e: c.say(en`${x.n} of ${x.l.length}`, `${x.l.length}-la ${x.n}`, `${x.l.length}-ல ${x.n}`) })), note, mood: 'talk' }; }
    return { head: c.say(en`Water is written on ${wet.length} of ${bores(c, list.length)} ${w}`, `${cap(w)} ${bores(c, list.length)}-la ${wet.length}-ku thanni alavu irukku`, `${w} ${bores(c, list.length)}-ல ${wet.length}-க்கு தண்ணி அளவு இருக்கு`), s: c.rig?.name, rows: wet.sort((a, b) => billDay(b).localeCompare(billDay(a))).slice(0, TOP).map((b) => billRow(c, b, `${inch(b)} inch`)), note, mood: 'talk' };
}

// ------------------------------------------------------------------ stock over a time
function pipesused(c) {
    if (!can('stock') || !canSeeBills()) return notGiven(c);
    const p = past(c) || thisMonth(c); const list = finals(c.mine, p); const st = stockFor(c.app, c.rig?.id ?? rigList()[0]?.id ?? null).st?.pipeFt || 20;
    const name = { casing1: c.app.getCasing1ShortName?.() || '7"', casing2: c.app.getCasing2ShortName?.() || '10"', pvc5: NAME5 };
    const of = { casing1: (b) => pipesUsed(b).p1, casing2: (b) => pipesUsed(b).p2, pvc5: (b) => (isHired(b) ? 0 : Number(b.snapshot?.pvc5Length) || 0) };
    const kinds = (c.u.pipe ? c.u.pipe.split(' ') : ['casing1', 'casing2', 'pvc5']).map((k) => ({ k, ft: list.reduce((t, b) => t + of[k](b), 0), n: list.filter((b) => of[k](b) > 0).length })); const w = c.when(p); const some = kinds.filter((x) => x.ft > 0).sort((a, b) => b.ft - a.ft);
    if (!some.length) return { head: c.say(kinds.length === 1 ? en`No ${name[kinds[0].k]} pipe on the bills ${w}.` : en`No pipe on the bills ${w}.`, `${cap(w)} bill-la ${kinds.length === 1 ? `${name[kinds[0].k]} ` : ''}pipe illa.`, `${w} பில்ல ${kinds.length === 1 ? `${name[kinds[0].k]} ` : ''}பைப் இல்ல.`), s: c.rig?.name, mood: 'calm' };
    const text = (x) => c.say(en`${nf(x.ft / st)} pipes`, `${nf(x.ft / st)} pipe`, `${nf(x.ft / st)} பைப்`);
    return { head: c.say(en`${name[some[0].k]}: ${text(some[0])} used ${w}, ${nf(some[0].ft)} ft`, `${cap(w)} ${name[some[0].k]} ${text(some[0])} pochu, ${nf(some[0].ft)} adi`, `${w} ${name[some[0].k]} ${text(some[0])} போச்சு, ${nf(some[0].ft)} அடி`), s: join(c.rig?.name, c.say(en`from ${bores(c, list.length)}`, bores(c, list.length), bores(c, list.length))), rows: some.length > 1 || kinds.length > 1 ? kinds.filter((x) => x.ft || c.u.pipe).map((x) => ({ art: 'cylinder', t: `${name[x.k]} ${c.say('pipes', 'pipe', 'பைப்')}`, s: bores(c, x.n), e: `${nf(x.ft)} ft` })) : list.filter((b) => of[some[0].k](b) > 0).slice(0, TOP).map((b) => billRow(c, b, `${nf(of[some[0].k](b))} ft`)), mood: 'talk' };
}
function dieselrate(c) {
    if (isAgent(c.app) || !can('stock')) return notGiven(c);
    const good = (e) => e && !e.deleted && e.type === 'diesel' && Number(e.litres) > 0 && Number(e.rate) > 0 && (!c.rig || e.rigId === c.rig.id);
    const all = c.cash.filter(good).sort((a, b) => String(b.date).localeCompare(String(a.date))); const p = past(c); const list = p ? all.filter((e) => inside(p)(e.date)) : all;
    if (!list.length) return { head: c.say(p ? en`No diesel rate entered ${c.when(p)}.` : 'No diesel rate entered.', `${p ? `${cap(c.when(p))} d` : 'D'}iesel rate entry illa.`, `${p ? `${c.when(p)} ` : ''}டீசல் ரேட் என்ட்ரி இல்ல.`), mood: 'calm' };
    const avg = (l) => l.reduce((t, e) => t + Number(e.rate) * Number(e.litres), 0) / l.reduce((t, e) => t + Number(e.litres), 0); const rs = (n) => `₹${(Math.round(n * 100) / 100).toLocaleString('en-IN')}`;
    const other = c.u.vs || c.u.ideas?.has('cmp') ? (c.u.vs || before(p || thisMonth(c), c.today)) : null; const old = other ? all.filter((e) => inside(other)(e.date)) : [];
    const row = (e) => ({ art: 'fuel', t: shortDate(e.date), s: join(e.bunk || '', `${nf(e.litres)} L`), e: rs(e.rate) });
    if (old.length) { const d = avg(list) - avg(old); return { head: Math.abs(d) < 0.01 ? c.say(en`The diesel rate is the same, ${rs(avg(list))}`, `Diesel rate adhe dhaan, ${rs(avg(list))}`, `டீசல் ரேட் அதே தான், ${rs(avg(list))}`) : c.say(en`Diesel is ${rs(Math.abs(d))} a litre ${d > 0 ? 'more' : 'less'} than ${c.when(other)}`, `Diesel litre-ku ${c.when(other)} vida ${rs(Math.abs(d))} ${d > 0 ? 'adhigam' : 'kammi'}`, `டீசல் லிட்டருக்கு ${c.when(other)} விட ${rs(Math.abs(d))} ${d > 0 ? 'அதிகம்' : 'கம்மி'}`), rows: [[p || thisMonth(c), list], [other, old]].map(([x, l]) => ({ art: 'fuel', t: cap(c.when(x)), s: `${nf(l.reduce((t, e) => t + Number(e.litres), 0))} L`, e: rs(avg(l)) })), mood: d > 0 ? 'think' : 'happy' }; }
    if (c.u.ideas?.has('best') || c.u.ideas?.has('least')) { const s = [...list].sort((a, b) => (c.u.ideas.has('least') ? a.rate - b.rate : b.rate - a.rate)); const low = c.u.ideas.has('least'); return { head: c.say(en`The ${low ? 'lowest' : 'highest'} diesel rate: ${rs(s[0].rate)} on ${shortDate(s[0].date)}`, `${low ? 'Kammi' : 'Adhiga'} diesel rate: ${rs(s[0].rate)}, ${shortDate(s[0].date)}`, `${low ? 'கம்மி' : 'அதிக'} டீசல் ரேட்: ${rs(s[0].rate)}, ${shortDate(s[0].date)}`), rows: s.slice(0, TOP).map(row), mood: 'talk' }; }
    return { head: p ? c.say(en`Diesel ${c.when(p)}: ${rs(avg(list))} a litre on average`, `${cap(c.when(p))} diesel sarasari litre ${rs(avg(list))}`, `${c.when(p)} டீசல் சராசரி லிட்டர் ${rs(avg(list))}`) : c.say(en`The last diesel was ${rs(list[0].rate)} a litre, ${shortDate(list[0].date)}`, `Kadaisi diesel litre ${rs(list[0].rate)}, ${shortDate(list[0].date)}`, `கடைசி டீசல் லிட்டர் ${rs(list[0].rate)}, ${shortDate(list[0].date)}`), s: p ? c.say(en`${nf(list.reduce((t, e) => t + Number(e.litres), 0))} L filled`, `${nf(list.reduce((t, e) => t + Number(e.litres), 0))} L pottadhu`, `${nf(list.reduce((t, e) => t + Number(e.litres), 0))} L போட்டது`) : c.say('What you entered, not the price at the bunk today.', 'Neenga potta rate, innaiku bunk rate illa.', 'நீங்க போட்ட ரேட், இன்னைக்கு பங்க் ரேட் இல்ல.'), rows: list.slice(0, TOP).map(row), mood: 'talk' };
}
const bank = (c) => ({ ...no(c, 'I do not know your bank balance. DrillRig counts only the cash in hand.', 'Unga bank balance enakku theriyaadhu. DrillRig kaila irukura cash mattum dhaan kanakku vekkum.', 'உங்க பேங்க் பேலன்ஸ் எனக்கு தெரியாது. DrillRig கையில இருக்கிற கேஷ் மட்டும் தான் கணக்கு வைக்கும்.'), acts: can('expenses') ? [{ text: 'Cash in hand', ask: c.say('cash in hand', 'kaila evlo cash', 'கையில எவ்வளவு கேஷ்') }, { text: 'Expenses', go: () => openCash(c.app) }] : [] });

/** Rigs side by side, by what was asked: feet, money got, spent, profit or diesel. */
export function rigs(c) {
    if (c.u.ideas?.has('why') && c.u.rigs?.length === 2) return whyRigs(c);
    const has = (k) => c.u.ideas?.has(k); const topic = has('profit') ? 'profit' : has('spent') || c.u.kinds?.length ? 'spent' : has('got') ? 'got' : has('diesel') ? 'dieselused' : 'work';
    const ok = allowed(c, topic); if (ok !== true) return ok;
    const p = past(c) || thisMonth(c); const w = c.when(p); const k = MAIN[topic]; const few = has('least') && !has('best');
    const chosen = visibleRigs().filter((r) => !c.u.rigs?.length || c.u.rigs.some((x) => x.id === r.id));
    const all = chosen.map((r) => ({ r, f: factsOf(c, p, r.id) })).sort((a, b) => (few ? a.f[k] - b.f[k] : b.f[k] - a.f[k]));
    if (!all.some((x) => x.f[k] || x.f.bores)) return { head: c.say(en`No bore ${w}.`, `${cap(w)} bore illa.`, `${w} போர் இல்ல.`), mood: 'calm' };
    const t = all[0]; const v = show(k, t.f[k]); const word = few ? ['the least', 'kammi', 'கம்மி'] : ['the most', 'adhigam', 'அதிகம்'];
    const what = topic === 'work' ? ['drilled', 'pottadhu', 'போட்டது'] : topic === 'profit' ? ['made', 'laabam', 'லாபம்'] : topic === 'spent' ? ['spent', 'selavu', 'செலவு'] : topic === 'got' ? ['brought in', 'vasool', 'வசூல்'] : ['used', 'diesel', 'டீசல்'];
    return { head: all.length === 1 ? `${t.r.name}: ${v}` : c.say(en`${t.r.name} ${what[0]} ${word[0]} ${w}, ${v}`, `${cap(w)} ${t.r.name} ${what[1]} ${word[1]}, ${v}`, `${w} ${t.r.name} ${what[2]} ${word[2]}, ${v}`), rows: all.slice(0, 8).map(({ r, f }) => ({ art: 'rig', t: r.name, s: join(bores(c, f.bores), topic === 'work' ? (f.billed ? inr(f.billed) : '') : `${nf(f.feet)} ft`), e: show(k, f[k]), tone: topic === 'profit' && f.profit < 0 ? 'bad' : '' })), note: topic === 'profit' ? c.say('Expenses without a rig are not in here.', 'Rig podaadha selavu idhula illa.', 'ரிக் போடாத செலவு இதுல இல்ல.') : '', mood: 'happy' };
}

export const THINK = { compare, why, average, enough, todo, topbore, topcust, places, water, pipesused, dieselrate, bank, rigs };
