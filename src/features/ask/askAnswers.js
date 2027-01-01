// Ask DrillRig: one answer for each question it knows (askMath.js). Every number comes from the functions the pages use
// (Home, Stock, Staff, Expenses …), so an answer is never different from the page it opens. It only reads: nothing is
// saved, sent or deleted here. What this person may not see is said in plain words, never shown.
//   answer = { head, rows: [{ art, t, s, e, go, ask, tone }], note, mood, acts: [{ text, go }] }
//   go = open that page; ask = another question put in the box and asked.
import { can, canSeeBills, currentUser, isOwnerOrLocal, seesAllSpending, visibleRigs, rigById } from '../../cloud/access.js';
import { computeBillTotals, hammerFeetFor } from '../../core/slabEngine.js';
import { boreCount, depthText, newFeet } from '../../core/bores.js';
import { billRigId, multiRig } from '../team/rigFilter.js';
import { isAgent } from '../hire/hireStore.js';
import { billDay, dueOf, isInvoice, totalOf } from '../report/reportMath.js';
import { duesSummary, workFor } from '../home/homeMath.js';
import { openPay, payParts, stockTiles } from '../home/homeCards.js';
import { gotIn, groupOf, inr, moneyFor } from '../money/moneyMath.js';
import { about } from '../money/pnlMath.js';
import { pnlAt } from '../money/pnlStore.js';
import { readCash, me } from '../cash/expenseStore.js';
import { openCash } from '../cash/cashUI.js';
import { cashMonth, entryTitle, holders, LOCAL_HOLDER } from '../cash/cashMath.js';
import { advanceMoney, billsAndAdvances, openList, seesBookings } from '../bookings/bookingStore.js';
import { dayText, lineOf, startWords, titleOf, advanceOf } from '../bookings/bookingMath.js';
import { openBooking } from '../bookings/bookingUI.js';
import { dayFacts } from '../bookings/panchang.js';
import { rigList, stockFor } from '../stock/stockHub.js';
import { NAME5 } from '../stock/pipe5.js';
import { openFivePipes } from '../stock/pipe5Page.js';
import { openPipeStock } from '../stock/stockUI.js';
import { openDieselPage } from '../stock/dieselPage.js';
import { rigVehicles, vehLabel } from '../stock/dieselForm.js';
import { levelOf } from '../stock/dieselUI.js';
import { tankOf } from '../stock/dieselMath.js';
import { readTools, openTools, billOfTool } from '../tools/toolsUI.js';
import { KINDS, chipName, kindOf, toolLimits, toolName, shortDate } from '../tools/toolsMath.js';
import { lifeInfo, toolFeet } from '../tools/toolLife.js';
import { lastMm, operatorStats, toolUsage } from '../work/workMath.js';
import { readWorkers } from '../workers/staffForm.js';
import { readAttendance } from '../workers/attendanceUI.js';
import { byWorker, isActive, ledger, marksOn } from '../workers/attendanceMath.js';
import { typeOf as staffType } from '../workers/workersMath.js';
import { openStaff } from '../workers/staffPage.js';
import { openStaffPerson } from '../workers/staffPerson.js';
import { booksNow, canDealers, dealerMoney } from '../dealers/dealerStore.js';
import { openDealer } from '../dealers/dealersUI.js';
import { dealerLedger } from '../dealers/dealerMath.js';
import { agentsAllowed, getAgents } from '../agents/agentStore.js';
import { agentLedger } from '../agents/agentMath.js';
import { paperSlideItems } from '../units/papersUI.js';
import { matchTopics, artOf, stepsText } from '../help/helpMatch.js';
import { openHelp, openTopic } from '../help/helpGuide.js';
import { sound, tokens } from './askMath.js';
import { allTime, datesText, dayPeriod, daysBetween, monthPeriod, plusDays } from './askTime.js';
import { WORDS } from './askWords.js';
import { THINK } from './askThink.js';
import { nextBit } from '../work/nextBit.js';
import { APP_ANSWERS, APP_IDS, isNextBit } from './askApp.js';
import { APP_ASKABLE } from './askAppList.js';
import { en, sayIn, speaks, whenIn } from './askSay.js';

export const TOP = 5;
export const nf = (n) => Math.round(Number(n) || 0).toLocaleString('en-IN');
export const live = (b) => b && !b.deleted && !b.isSample && !b.sample;
export const join = (...a) => a.filter(Boolean).join(', ');

/** Everything an answer needs. say(en, tl, ta) picks the language of the question. */
export function makeCtx(app, u, today) {
    const lang = u.lang === 'tl' || u.lang === 'ta' || speaks(u.lang) ? u.lang : 'en';
    const say = sayIn(lang);
    const by = placed(u) ? u.places[0].name : ''; // "in Attur": only its bills
    const here = (l) => (by ? l.filter((b) => samePlace(b, by)) : l);
    const bills = here((app.history || []).filter(live));
    const rig = u.rig || null;
    const mine = rig ? bills.filter((b) => billRigId(b) === rig.id) : bills;
    const when = (p) => whenIn(lang, p);
    return { app, u, today, lang, say, bills, mine, rig, when, forRig: rig ? `${rig.name}: ` : '', defaultRig: billRigId({}), cash: readCash(), pre: here(advanceMoney(app)), place: by };
}
export const inside = (p) => (d) => { const x = String(d || '').slice(0, 10); return x >= p.from && x <= p.to; };
export const finals = (list, p) => list.filter((b) => isInvoice(b) && (!p || inside(p)(billDay(b))));
export const no = (c, en, tl, ta) => ({ head: c.say(en, tl, ta), mood: 'sorry', none: true });
export const ownerOnly = (c) => ({ ...no(c, 'Only the owner sees this.', 'Idhu owner-ku mattum theriyum.', 'இது ஓனருக்கு மட்டும் தெரியும்.'), shut: true }); // shut = it did not look
export const notGiven = (c) => ({ ...no(c, 'Your owner has not opened this page for you.', 'Indha page-a owner ungalukku open pannala.', 'இந்த பக்கத்தை ஓனர் உங்களுக்கு திறக்கல.'), shut: true });
const days = (c, n) => c.say(en`${n} day${n === 1 ? '' : 's'}`, `${n} naal`, `${n} நாள்`);
export const bores = (c, n) => c.say(en`${nf(n)} bore${n === 1 ? '' : 's'}`, `${nf(n)} bore`, `${nf(n)} போர்`);
const seeAll = (go) => ({ text: 'See all', go });

// ------------------------------------------------------------------ money that comes, money that goes
function due(c) {
    if (!canSeeBills()) return notGiven(c);
    const { app, say, u } = c; const l = u.limit || {};
    const p = u.period && u.period.from <= c.today ? u.period : null;
    const all = duesSummary(p ? c.mine.filter((b) => inside(p)(billDay(b))) : c.mine, c.today);
    const cut = l.minDays || l.maxDays || l.minAmt || l.maxAmt;
    const few = cut ? all.customers.filter((x) => (!l.minDays || x.days > l.minDays) && (!l.maxDays || x.days < l.maxDays) && (!l.minAmt || x.due > l.minAmt) && (!l.maxAmt || x.due < l.maxAmt)) : all.customers;
    const d = cut ? { ...all, customers: few, count: few.length, total: few.reduce((t, x) => t + x.due, 0), over90: few.filter((x) => x.days > 90).length } : all;
    const of = join(c.rig?.name, c.place, p && say(en`bills ${c.when(p)}`, `${c.when(p)} bill`, `${c.when(p)} பில்`));
    if (!d.count) return { head: cut && all.count ? say('Nobody like that has to pay you.', 'Appadi yaarum thara vendiyadhu illa.', 'அப்படி யாரும் தர வேண்டியது இல்ல.') : say('Nobody has to pay you.', 'Yaarum panam thara vendiyadhu illa.', 'யாரும் பணம் தர வேண்டியது இல்ல.'), s: of, mood: 'happy' };
    const most = u.ideas?.has('best'); const least = u.ideas?.has('least') && !most;
    const list = most ? [...d.customers].sort((a, b) => b.due - a.due) : least ? [...d.customers].sort((a, b) => a.due - b.due) : d.customers;
    const x0 = list[0]; const sum = say(en`${nf(d.count)} ${d.count === 1 ? 'person has' : 'people have'} to pay ${inr(d.total)}`, `${nf(d.count)} peru ${inr(d.total)} tharanum`, `${nf(d.count)} பேர் ${inr(d.total)} தரணும்`);
    return {
        head: (most || least) && d.count > 1 ? say(en`${x0.name} has to pay the ${most ? 'most' : 'least'}, ${inr(x0.due)}`, `${x0.name} dhaan ${most ? 'adhigam' : 'kammi'} tharanum, ${inr(x0.due)}`, `${x0.name} தான் ${most ? 'அதிகம்' : 'கம்மி'} தரணும், ${inr(x0.due)}`) : sum, s: (most || least) && d.count > 1 ? join(of, sum) : of,
        rows: list.slice(0, TOP).map((x) => ({ art: 'users', t: join(x.name, x.place), s: join(days(c, x.days), x.bills > 1 ? `${x.bills} bills` : ''), e: inr(x.due), tone: x.days > 90 ? 'bad' : '', go: () => app.openDueCustomer?.(x) })),
        note: d.over90 && !(l.minDays >= 90) ? say(en`${d.over90} of them for more than 90 days.`, `Adhula ${d.over90} peru 90 naalukku mela.`, `அதுல ${d.over90} பேர் 90 நாளுக்கு மேல.`) : list.length > TOP && cut ? say(en`And ${list.length - TOP} more.`, `Innum ${list.length - TOP} peru.`, `இன்னும் ${list.length - TOP} பேர்.`) : '',
        mood: d.over90 ? 'worry' : 'talk', acts: app.openDues && !cut && !c.place && !c.rig && !p ? [seeAll(() => app.openDues(d))] : []
    };
}
function topay(c) {
    if (!isOwnerOrLocal()) return ownerOnly(c);
    const parts = payParts(c.app);
    const total = parts.reduce((t, x) => t + x.amount, 0);
    if (!total) return { head: c.say('You have nothing to pay now.', 'Ippo neenga kudukka vendiyadhu edhuvum illa.', 'இப்போ நீங்க கொடுக்க வேண்டியது எதுவும் இல்ல.'), mood: 'happy' };
    return { head: c.say(en`You have to pay ${inr(total)}`, `Neenga ${inr(total)} kudukanum`, `நீங்க ${inr(total)} கொடுக்கணும்`), rows: parts.slice(0, 6).map((x) => ({ art: x.art, t: x.name, s: x.sub, e: inr(x.amount), go: x.open })), mood: 'talk', acts: [seeAll(() => openPay(c.app, parts))] };
}
function shops(c) {
    if (!canDealers() || !dealerMoney()) return notGiven(c);
    const min = c.u.limit?.minDays || 0;
    const list = booksNow(c.app).filter((b) => b.due > 0).map((b) => ({ ...b, days: dealerLedger(b, { today: c.today }).oldest?.days ?? null })).filter((b) => !min || (b.days !== null && b.days > min)).sort((a, b) => b.due - a.due);
    const total = list.reduce((t, b) => t + b.due, 0);
    if (!list.length) return { head: min ? c.say('No shop has been waiting that long.', 'Appadi pazhaya kadai baaki illa.', 'அப்படி பழைய கடை பாக்கி இல்ல.') : c.say('No shop has to be paid.', 'Endha kadaikum baaki illa.', 'எந்த கடைக்கும் பாக்கி இல்ல.'), mood: 'happy', acts: c.app.openDealers ? [{ text: 'Dealers', go: () => c.app.openDealers() }] : [] };
    return { head: c.say(en`You have to pay ${inr(total)} to ${list.length} shop${list.length === 1 ? '' : 's'}`, `${list.length} kadaiku ${inr(total)} kudukanum`, `${list.length} கடைக்கு ${inr(total)} கொடுக்கணும்`), rows: list.slice(0, TOP).map((b) => ({ art: 'store', t: join(b.name, b.place), s: b.days ? days(c, b.days) : '', e: inr(b.due), go: () => openDealer(c.app, b.key) })), mood: 'talk', acts: c.app.openDealers ? [seeAll(() => c.app.openDealers())] : [] };
}
const payMode = (x) => { const m = String(x.mode || '').toLowerCase(); return /upi|gpay|google|phone ?pe|paytm|online/.test(m) ? 'upi' : /bank|neft|imps|rtgs|cheque|transfer/.test(m) ? 'bank' : /cash/.test(m) ? 'cash' : 'other'; };
const MODE = { upi: 'UPI', bank: 'Bank', cash: 'Cash', other: 'Other' };
function got(c) {
    if (!canSeeBills()) return notGiven(c);
    const l = c.u.limit || {}; const modes = c.u.modes || []; const cut = modes.length || l.minAmt || l.maxAmt;
    const p = c.u.period || (cut ? monthPeriod(c.today.slice(0, 7), c.today) : dayPeriod(c.today, c.today));
    const on = inside(p);
    const all = c.pre.length ? [...c.bills, ...c.pre] : c.bills;
    const list = all.filter((b) => isInvoice(b) && (!c.rig || billRigId(b) === c.rig.id)).flatMap((b) => (Array.isArray(b.payments) ? b.payments : []).filter((x) => x && !x.agentCommission && Number(x.amount) > 0 && on(String(x.date || '').slice(0, 10) || billDay(b))).map((x) => ({ b, x })))
        .filter(({ x }) => (!modes.length || modes.includes(payMode(x))) && (!l.minAmt || x.amount > l.minAmt) && (!l.maxAmt || x.amount < l.maxAmt))
        .sort((a, b) => String(b.x.date).localeCompare(String(a.x.date)) || b.x.amount - a.x.amount);
    const add = (l) => Math.round(l.reduce((t, { x }) => t + Number(x.amount), 0));
    const sum = cut ? add(list) : gotIn(all, on, c.rig?.id ?? null, c.defaultRig);
    const by = modes.length > 1 ? modes.map((m) => ({ m, v: add(list.filter(({ x }) => payMode(x) === m)), n: list.filter(({ x }) => payMode(x) === m).length })).sort((a, b) => b.v - a.v) : [];
    const one = modes.length === 1 ? `${MODE[modes[0]]} ` : '';
    if (by.length && sum) return { head: c.say(en`${by.map((x) => `${MODE[x.m]} ${inr(x.v)}`).join(', ')} ${c.when(p)}`, `${cap(c.when(p))}: ${by.map((x) => `${MODE[x.m]} ${inr(x.v)}`).join(', ')}`, `${c.when(p)}: ${by.map((x) => `${MODE[x.m]} ${inr(x.v)}`).join(', ')}`), s: join(c.rig?.name, c.place), rows: by.map((x) => ({ art: x.m === 'cash' ? 'wallet' : x.m === 'bank' ? 'landmark' : 'coins', t: MODE[x.m], s: `${x.n} payment${x.n === 1 ? '' : 's'}, ${Math.round((x.v / sum) * 100)}%`, e: inr(x.v) })), mood: 'money' };
    return {
        head: sum ? c.say(one ? en`You got ${inr(sum)} by ${one.trim()} ${c.when(p)}` : en`You got ${inr(sum)} ${c.when(p)}`, `${cap(c.when(p))} ${one && `${one}la `}${inr(sum)} vandhurukku`, `${c.when(p)} ${one && `${one}ல `}${inr(sum)} வந்திருக்கு`) : c.say(one ? en`No ${one.trim()} money came ${c.when(p)}.` : en`No money came ${c.when(p)}.`, `${cap(c.when(p))} ${one}panam varala.`, `${c.when(p)} ${one}பணம் வரல.`), s: join(c.rig?.name, c.place),
        rows: list.slice(0, TOP).map(({ b, x }) => ({ art: 'hand-coins', t: join(b.custName || 'No name', b.custLocation), s: join(x.date ? shortDate(String(x.date).slice(0, 10)) : '', x.mode), e: inr(x.amount), go: b.advanceOnly ? () => openBooking(c.app, b.bookingId) : () => c.app.openBillDetailModal(b.id) })),
        note: list.length > TOP ? c.say(en`And ${list.length - TOP} more payments.`, `Innum ${list.length - TOP} payment irukku.`, `இன்னும் ${list.length - TOP} பேமெண்ட் இருக்கு.`) : '', mood: sum ? 'money' : 'calm'
    };
}
/** Expenses (or diesel) that were not written for a part of the time: said with the number, so nobody takes it for the whole truth. */
export function gapNote(c, times, { diesel = false, topic = 'profit' } = {}) {
    const all = c.cash.filter((e) => groupOf(e) && (!diesel || e.type === 'diesel')).map((e) => String(e.date).slice(0, 10)).sort();
    const list = c.rig ? c.bills.filter((b) => billRigId(b) === c.rig.id) : c.bills;
    for (const p of times.filter(Boolean)) {
        const days = finals(list, p).map(billDay); if (!days.length) continue;
        const none = !all.some(inside(p)); if (!none && !days.some((d) => d < all[0])) continue;
        const [what, w, t] = diesel ? ['Diesel', 'Diesel', 'டீசல்'] : ['Expenses', 'Selavu', 'செலவு'];
        const end = diesel || topic !== 'profit' ? ['', '', ''] : [' So I used the usual cost for them.', ' Adhanaala vazhakkamaana selava eduthen.', ' அதனால வழக்கமான செலவ எடுத்தேன்.'];
        return none ? c.say(en`${what} ${diesel ? 'is' : 'are'} not entered ${c.when(p)}.${end[0]}`, `${cap(c.when(p))} ${w.toLowerCase()} entry podala.${end[1]}`, `${c.when(p)} ${t} என்ட்ரி போடல.${end[2]}`)
            : c.say(en`${what} ${diesel ? 'is' : 'are'} entered only from ${shortDate(all[0])}.${end[0]}`, `${w} entry ${shortDate(all[0])} lirundhu dhaan irukku.${end[1]}`, `${t} என்ட்ரி ${shortDate(all[0])}-ல இருந்து தான் இருக்கு.${end[2]}`);
    }
    return '';
}
export const notes = (...l) => l.filter(Boolean).join(' ');
export const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
/** Spent in a time, by group, counted the way Home and the Money page count it. */
function spentIn(c, p) { const m = moneyFor({ bills: c.bills, cash: c.cash, tools: readTools(), on: inside(p), rig: c.rig?.id ?? null, defaultRig: c.defaultRig }); return { total: m.spent, groups: [...m.groups].sort((a, b) => b.amount - a.amount) }; }
/** Is this expense of the kind that was asked? Its name, its note, and for service the whole group of the Money page. */
const kindWords = new Map();
function ofKind(e, k) {
    if (k.key === 'service' && groupOf(e) === 'service') return true;
    const said = tokens(`${e.categoryLabel || ''} ${String(e.category || '').replace(/_/g, ' ')}${k.key ? ` ${e.note || ''}` : ''}`).map((t) => t.s);
    if (!kindWords.has(k.name)) kindWords.set(k.name, k.key ? (WORDS[`x_${k.key}`] || '').split(',').map((w) => tokens(w).map((t) => t.s)) : [tokens(k.name).map((t) => t.s)]);
    return kindWords.get(k.name).some((w) => w.length && w.every((x) => said.includes(x)));
}
const GROUP_ART = { diesel: 'fuel', hire: 'rig', wages: 'users', emi: 'landmark', service: 'wrench', papers: 'file-text', other: 'receipt', moved: 'package' };
function spent(c) {
    if (!can('expenses')) return notGiven(c);
    const p = c.u.period || monthPeriod(c.today.slice(0, 7), c.today);
    // The page opens on the same time that was asked: a day, a month, a year.
    const side = p.k === 'month' ? { view: 'month', key: p.from.slice(0, 7) } : p.k === 'year' ? { view: 'year', key: p.from.slice(0, 4) } : p.k === 'day' ? { day: p.from } : {};
    const open = { text: 'Expenses', go: () => openCash(c.app, { ...side, ...(c.rig ? { rigId: c.rig.id } : {}) }) };
    if (!seesAllSpending()) {
        const mine = c.cash.filter((e) => e && !e.deleted && e.holderId === me().id && groupOf(e) && inside(p)(e.date)).sort((a, b) => String(b.date).localeCompare(String(a.date)));
        const total = mine.reduce((t, e) => t + Math.round(Number(e.amount)), 0);
        return { head: c.say(en`You spent ${inr(total)} ${c.when(p)}`, `${cap(c.when(p))} neenga ${inr(total)} selavu panninga`, `${c.when(p)} நீங்க ${inr(total)} செலவு பண்ணீங்க`), rows: mine.slice(0, TOP).map((e) => ({ art: GROUP_ART[groupOf(e)], t: entryTitle(e), s: shortDate(e.date), e: inr(e.amount) })), note: c.say('Only what you paid.', 'Neenga kuduthadhu mattum.', 'நீங்க கொடுத்தது மட்டும்.'), mood: 'talk', acts: [open] };
    }
    const l = c.u.limit || {}; const kinds = c.u.kinds || []; const modes = c.u.modes || [];
    if (kinds.length || modes.length || l.minAmt || l.maxAmt) {
        const pick = c.cash.filter((e) => groupOf(e) && (!c.rig || e.rigId === c.rig.id) && (!kinds.length || kinds.some((k) => ofKind(e, k))) && (!modes.length || modes.includes(e.paidBy || 'cash')) && (!l.minAmt || e.amount > l.minAmt) && (!l.maxAmt || e.amount < l.maxAmt)).sort((a, b) => String(b.date).localeCompare(String(a.date)));
        const what = [...new Set([...kinds.map((k) => k.name), ...modes.map((m) => MODE[m])])].join(', ') || c.say('Expenses', 'Selavu', 'செலவு');
        const row = (e) => ({ art: GROUP_ART[groupOf(e)], t: entryTitle(e), s: join(shortDate(e.date), rigById(e.rigId)?.name, e.note), e: inr(e.amount) });
        if (c.u.ideas?.has('when') && !c.u.period) return pick.length ? { head: c.say(en`${what}: last paid on ${shortDate(pick[0].date)}, ${inr(pick[0].amount)}`, `${what}: kadaisiya ${shortDate(pick[0].date)}, ${inr(pick[0].amount)}`, `${what}: கடைசியா ${shortDate(pick[0].date)}, ${inr(pick[0].amount)}`), rows: pick.slice(0, TOP).map(row), mood: 'talk', acts: [open] } : { head: c.say(en`${what}: nothing is entered.`, `${what}: entry edhuvum illa.`, `${what}: என்ட்ரி எதுவும் இல்ல.`), mood: 'calm', acts: [open] };
        const list = pick.filter((e) => inside(p)(e.date)); const sum = list.reduce((t, e) => t + Math.round(Number(e.amount)), 0); const old = !list.length && !c.u.period && pick[0];
        return { head: sum ? c.say(en`${what}: ${inr(sum)} ${c.when(p)}`, `${what}: ${c.when(p)} ${inr(sum)}`, `${what}: ${c.when(p)} ${inr(sum)}`) : c.say(en`${what}: nothing ${c.when(p)}.`, `${what}: ${c.when(p)} edhuvum illa.`, `${what}: ${c.when(p)} எதுவும் இல்ல.`), s: c.rig?.name, rows: list.slice(0, TOP).map(row), note: old ? c.say(en`The last one: ${shortDate(old.date)}, ${inr(old.amount)}.`, `Kadaisiya: ${shortDate(old.date)}, ${inr(old.amount)}.`, `கடைசியா: ${shortDate(old.date)}, ${inr(old.amount)}.`) : list.length > TOP ? c.say(en`And ${list.length - TOP} more.`, `Innum ${list.length - TOP}.`, `இன்னும் ${list.length - TOP}.`) : '', mood: 'talk', acts: [open] };
    }
    const x = spentIn(c, p); const top = c.u.ideas?.has('best') && x.groups[0];
    if (top) return { head: c.say(en`${top.label} is the most ${c.when(p)}, ${inr(top.amount)} of ${inr(x.total)}`, `${cap(c.when(p))} ${top.label} dhaan adhigam, ${inr(x.total)}-la ${inr(top.amount)}`, `${c.when(p)} ${top.label} தான் அதிகம், ${inr(x.total)}-ல ${inr(top.amount)}`), s: c.rig?.name, rows: x.groups.slice(0, 6).map((g) => ({ art: GROUP_ART[g.key], t: g.label, s: `${Math.round((g.amount / x.total) * 100)}%`, e: inr(g.amount) })), mood: 'talk', acts: [open] };
    return {
        head: x.total ? c.say(en`${inr(x.total)} spent ${c.when(p)}`, `${cap(c.when(p))} ${inr(x.total)} selavu`, `${c.when(p)} ${inr(x.total)} செலவு`) : c.say(en`Nothing spent ${c.when(p)}.`, `${cap(c.when(p))} selavu edhuvum illa.`, `${c.when(p)} செலவு எதுவும் இல்ல.`), s: c.rig?.name,
        rows: x.groups.slice(0, 6).map((g) => ({ art: GROUP_ART[g.key], t: g.label, s: x.total ? `${Math.round((g.amount / x.total) * 100)}%` : '', e: inr(g.amount) })), mood: 'talk', acts: [open]
    };
}
/** Profit of a day or a week says little (an EMI falls on one day): it takes the month. Four weeks and more are counted as asked. */
function profit(c) {
    if (!isOwnerOrLocal() && !can('pnl')) return ownerOnly(c);
    const p = c.u.period && c.u.period.from <= c.today ? c.u.period : monthPeriod(c.today.slice(0, 7), c.today);
    const short = p.k !== 'month' && daysBetween(p.from, p.to) < 27;
    const w = short ? monthPeriod(p.from.slice(0, 7), c.today) : p;
    const t = pnlAt(c.app, { on: inside(w), rig: c.rig?.id ?? null, pre: c.pre }); const l = c.u.limit || {}; const sum = inr(about(Math.abs(t.profit)));
    const line = (art, text, v) => (v ? { art, t: text, e: inr(v) } : null);
    if (!t.billed && !t.spent) return { head: c.say(en`No bill and no expense ${c.when(w)}.`, `${cap(c.when(w))} bill-um illa, selavum illa.`, `${c.when(w)} பில்லும் இல்ல, செலவும் இல்ல.`), s: c.rig?.name, mood: 'calm' };
    return {
        head: t.profit >= 0 ? c.say(en`Profit ${c.when(w)} is about ${sum}`, `${cap(c.when(w))} laabam sumaar ${sum}`, `${c.when(w)} லாபம் சுமார் ${sum}`) : c.say(en`Loss ${c.when(w)} is about ${sum}`, `${cap(c.when(w))} nashtam sumaar ${sum}`, `${c.when(w)} நஷ்டம் சுமார் ${sum}`), s: c.rig?.name,
        rows: [line('receipt', c.say('Billed', 'Bill potadhu', 'பில் போட்டது'), t.billed), line('file-text', 'GST', -t.gst), ...t.groups.slice(0, 6).map((g) => line(g.ic, g.label, -g.amount))].filter(Boolean),
        note: l.minAmt || l.maxAmt ? ((l.minAmt ? t.profit > l.minAmt : t.profit < l.maxAmt) ? c.say(en`Yes, ${l.minAmt ? 'above' : 'below'} ${inr(l.minAmt || l.maxAmt)}.`, `Aama, ${inr(l.minAmt || l.maxAmt)}-ku ${l.minAmt ? 'mela' : 'kela'}.`, `ஆமா, ${inr(l.minAmt || l.maxAmt)}-க்கு ${l.minAmt ? 'மேல' : 'கீழ'}.`) : c.say(en`No, not ${l.minAmt ? 'above' : 'below'} ${inr(l.minAmt || l.maxAmt)}.`, `Illa, ${inr(l.minAmt || l.maxAmt)}-ku ${l.minAmt ? 'mela' : 'kela'} illa.`, `இல்ல, ${inr(l.minAmt || l.maxAmt)}-க்கு ${l.minAmt ? 'மேல' : 'கீழ'} இல்ல.`)) : notes(short ? c.say('Profit is counted by month.', 'Laabam maasa kanakku.', 'லாபம் மாச கணக்கு.') : '', gapNote(c, [w])), mood: t.profit >= 0 ? 'happy' : 'worry', acts: c.app.openMoney ? [{ text: 'Profit & Loss', go: () => c.app.openMoney() }] : []
    };
}
function gst(c) {
    if (!isOwnerOrLocal() && !can('reports')) return notGiven(c);
    const p = c.u.period && c.u.period.from <= c.today ? c.u.period : monthPeriod(c.today.slice(0, 7), c.today);
    const list = finals(c.mine, p).filter((b) => b.snapshot?.gstEnabled);
    const sum = list.reduce((t, b) => t + Math.round(Number(b.snapshot.gstAmount) || 0), 0);
    return { head: list.length ? c.say(en`GST ${c.when(p)} is ${inr(sum)}`, `${cap(c.when(p))} GST ${inr(sum)}`, `${c.when(p)} GST ${inr(sum)}`) : c.say(en`No GST bill ${c.when(p)}.`, `${cap(c.when(p))} GST bill illa.`, `${c.when(p)} GST பில் இல்ல.`), s: list.length ? `${list.length} GST bill${list.length === 1 ? '' : 's'}` : '', rows: list.slice(0, TOP).map((b) => billRow(c, b, inr(b.snapshot.gstAmount))), mood: 'talk' };
}
function cashNow(c) {
    if (!can('expenses')) return notGiven(c);
    if (!isOwnerOrLocal()) {
        const m = cashMonth(c.cash, billsAndAdvances(c.app), me().id, c.today.slice(0, 7));
        return { head: c.say(en`Cash with you is ${inr(m.balance)}`, `Unga kaila ${inr(m.balance)} irukku`, `உங்க கையில ${inr(m.balance)} இருக்கு`), mood: 'money', acts: [{ text: 'Expenses', go: () => openCash(c.app) }] };
    }
    const mine = (currentUser() || LOCAL_HOLDER).id;
    const hs = holders(c.cash, billsAndAdvances(c.app), null).filter((h) => h.balance !== 0 || h.id === mine);
    const total = hs.reduce((t, h) => t + h.balance, 0);
    if (!hs.length) return { head: c.say('No cash is entered yet.', 'Cash innum entry podala.', 'கேஷ் இன்னும் என்ட்ரி போடல.'), mood: 'calm', acts: [{ text: 'Expenses', go: () => openCash(c.app) }] };
    return { head: c.say(en`Cash in hand is ${inr(total)}`, `Kaila irukura cash ${inr(total)}`, `கையில இருக்கிற கேஷ் ${inr(total)}`), rows: hs.length === 1 && hs[0].id === mine ? [] : hs.slice(0, 6).map((h) => ({ art: 'wallet', t: h.id === mine ? c.say('With me', 'Enkitta', 'என்கிட்ட') : h.name, e: inr(h.balance), tone: h.balance < 0 ? 'bad' : '', go: () => openCash(c.app, { who: h.id }) })), mood: total < 0 ? 'alert' : 'money', acts: [{ text: 'Expenses', go: () => openCash(c.app) }] };
}

// ------------------------------------------------------------------ work
export const billRow = (c, b, end = inr(totalOf(b))) => ({ art: 'receipt', t: join(b.custName && b.custName !== 'Walk-in Customer' ? b.custName : 'Direct bill', b.custLocation), s: join(shortDate(billDay(b)), b.snapshot?.totalDepth ? depthText(b.snapshot) : '', multiRig() && !c.rig ? rigById(billRigId(b))?.name : ''), e: end, go: () => c.app.openBillDetailModal(b.id) });
export const sums = (list) => ({ bores: list.reduce((t, b) => t + boreCount(b.snapshot), 0), feet: Math.round(list.reduce((t, b) => t + newFeet(b.snapshot), 0)), billed: list.reduce((t, b) => t + totalOf(b), 0) });
function work(c) {
    if (!canSeeBills()) return notGiven(c);
    const p = c.u.period || (c.place || Object.keys(c.u.limit || {}).length ? allTime(c.today) : monthPeriod(c.today.slice(0, 7), c.today)); // "bores in Salem", "deeper than 800 ft": till now
    const l = c.u.limit || {}; const ft = (b) => Number(b.snapshot?.totalDepth) / boreCount(b.snapshot);
    const list = finals(c.mine, p).filter((b) => (!l.minFeet || ft(b) > l.minFeet) && (!l.maxFeet || ft(b) < l.maxFeet) && (!l.minAmt || totalOf(b) > l.minAmt) && (!l.maxAmt || totalOf(b) < l.maxAmt)).sort((a, b) => billDay(b).localeCompare(billDay(a)));
    const s = sums(list);
    const head = s.bores ? c.say(en`${bores(c, s.bores)} ${c.when(p)}, ${nf(s.feet)} ft`, `${cap(c.when(p))} ${bores(c, s.bores)}, ${nf(s.feet)} adi`, `${c.when(p)} ${bores(c, s.bores)}, ${nf(s.feet)} அடி`) : c.say(en`No bore ${c.when(p)}.`, `${cap(c.when(p))} bore illa.`, `${c.when(p)} போர் இல்ல.`);
    const rigs = !c.rig && multiRig() && list.length > 1 ? visibleRigs().map((r) => ({ r, x: sums(list.filter((b) => billRigId(b) === r.id)) })).filter((y) => y.x.bores).sort((a, b) => b.x.feet - a.x.feet) : [];
    return {
        head, s: join(c.rig?.name, c.place, s.billed ? c.say(en`billed ${inr(s.billed)}`, `bill ${inr(s.billed)}`, `பில் ${inr(s.billed)}`) : ''),
        rows: rigs.length > 1 ? rigs.slice(0, 6).map(({ r, x }) => ({ art: 'rig', t: r.name, s: bores(c, x.bores), e: `${nf(x.feet)} ft`, ask: `${r.name} ${c.u.period ? c.when(p) : ''} ${c.say('bores', 'bore', 'போர்')}` })) : list.slice(0, TOP).map((b) => billRow(c, b)),
        note: s.bores ? '' : c.say('Final bills are counted, not quotations.', 'Final bill mattum count aagum, quotation illa.', 'ஃபைனல் பில் மட்டும் கணக்கு, கொட்டேஷன் இல்ல.'), mood: s.bores ? 'happy' : 'calm', acts: [{ text: 'Bills', go: () => c.app.switchTab('tab-history') }]
    };
}
function operators(c) {
    if (isAgent(c.app) || !can('workers')) return notGiven(c);
    const p = c.u.period && c.u.period.from <= c.today && c.u.period.k !== 'all' ? c.u.period : null; const few = c.u.ideas?.has('least') && !c.u.ideas?.has('best');
    const name = new Map(readWorkers().map((w) => [w.id, w.name]));
    const list = [...operatorStats(p ? c.mine.filter((b) => inside(p)(billDay(b))) : c.mine, {})].filter(([id]) => name.has(id)).map(([id, x]) => ({ id, name: name.get(id), ...x }));
    const fast = c.u.ideas?.has('speed');
    list.sort((a, b) => (few ? -1 : 1) * (fast ? (b.perHr || 0) - (a.perHr || 0) : b.feet - a.feet));
    if (!list.length) return { head: c.say('No operator is written on the bores yet.', 'Bore-la operator per innum podala.', 'போர்ல ஆபரேட்டர் பேரு இன்னும் போடல.'), note: c.say('Choose the operator in Work details after each bore.', 'Ovvoru bore mudinja piragu Work details-la operator-a select pannunga.', 'ஒவ்வொரு போர் முடிஞ்ச பிறகு Work details-ல ஆபரேட்டரை தேர்வு பண்ணுங்க.'), mood: 'calm' };
    const top = list[0];
    const time = p ? c.when(p) : c.say('till now', 'ithuvaraikum', 'இதுவரைக்கும்');
    return { head: fast && top.perHr ? c.say(en`${top.name} is the fastest, ${top.perHr} ft per hour`, `${top.name} dhaan vegam, oru mani nerathukku ${top.perHr} adi`, `${top.name} தான் வேகம், ஒரு மணி நேரத்துக்கு ${top.perHr} அடி`) : few ? c.say(en`${top.name} drilled the least ${time}, ${nf(top.feet)} ft`, `${cap(time)} ${top.name} kammiya pottaru, ${nf(top.feet)} adi`, `${time} ${top.name} கம்மியா போட்டாரு, ${nf(top.feet)} அடி`) : c.say(en`${top.name} drilled the most ${time}, ${nf(top.feet)} ft`, `${cap(time)} ${top.name} adhigama pottaru, ${nf(top.feet)} adi`, `${time} ${top.name} அதிகமா போட்டாரு, ${nf(top.feet)} அடி`), s: c.rig?.name,
        rows: list.slice(0, 6).map((o) => ({ art: 'hard-hat', t: o.name, s: join(bores(c, o.bores), o.perHr ? `${o.perHr} ft / hr` : ''), e: `${nf(o.feet)} ft`, go: () => openStaffPerson(c.app, o.id) })), mood: 'happy' };
}
function lastbill(c) {
    if (!canSeeBills()) return notGiven(c);
    const b = [...c.mine].filter((x) => isInvoice(x)).sort((x, y) => billDay(y).localeCompare(billDay(x)) || String(y.createdAt || '').localeCompare(String(x.createdAt || '')))[0];
    if (!b) return { head: c.say('No final bill yet.', 'Final bill innum illa.', 'ஃபைனல் பில் இன்னும் இல்ல.'), mood: 'calm' };
    const d = dueOf(b);
    return { head: c.say(en`The last bill is ${join(b.custName || 'Direct bill', b.custLocation)}`, `Kadaisi bill ${join(b.custName || 'Direct bill', b.custLocation)}`, `கடைசி பில் ${join(b.custName || 'Direct bill', b.custLocation)}`), s: join(`#${b.billNo}`, shortDate(billDay(b)), c.rig?.name),
        rows: [{ art: 'ruler', t: c.say('Depth', 'Aazham', 'ஆழம்'), e: depthText(b.snapshot) || '0 ft' }, { art: 'receipt', t: c.say('Total', 'Motham', 'மொத்தம்'), e: inr(totalOf(b)) }, { art: 'hand-coins', t: c.say('To collect', 'Baaki', 'பாக்கி'), e: inr(d), tone: d ? 'bad' : 'good' }], mood: d ? 'talk' : 'happy', acts: [{ text: 'Open the bill', go: () => c.app.openBillDetailModal(b.id) }] };
}
function quotes(c) {
    if (!canSeeBills()) return notGiven(c);
    const from = plusDays(c.today, -60);
    const list = c.mine.filter((b) => !isInvoice(b) && (c.u.period ? inside(c.u.period)(billDay(b)) : billDay(b) >= from)).sort((a, b) => billDay(b).localeCompare(billDay(a)));
    const sum = list.reduce((t, b) => t + totalOf(b), 0);
    const w = c.u.period ? c.when(c.u.period) : c.say('in the last 60 days', 'kadaisi 60 naalla', 'கடைசி 60 நாள்ல');
    return { head: list.length ? c.say(en`${list.length} quotation${list.length === 1 ? '' : 's'} not made into a bill ${w}`, `${cap(w)} ${list.length} quotation innum bill aagala`, `${w} ${list.length} கொட்டேஷன் இன்னும் பில் ஆகல`) : c.say(en`No quotation ${w}.`, `${cap(w)} quotation illa.`, `${w} கொட்டேஷன் இல்ல.`), s: sum ? inr(sum) : '', rows: list.slice(0, TOP).map((b) => billRow(c, b)), mood: 'talk' };
}
export const samePlace = (b, name) => sound(String(b.custLocation || '').replace(/\s+/g, '')) === sound(String(name).replace(/\s+/g, ''));
function depth(c) {
    if (!canSeeBills()) return notGiven(c);
    const place = c.u.places[0]?.name || '';
    const list = finals(c.bills, null).filter((b) => Number(b.snapshot?.totalDepth) > 0 && b.custLocation && (!place || samePlace(b, place)));
    const count = (l) => l.reduce((t, b) => t + boreCount(b.snapshot), 0); // a bill can have several bores
    const avg = (l) => Math.round(l.reduce((t, b) => t + Number(b.snapshot.totalDepth), 0) / count(l));
    if (!list.length) return { head: c.say('No bore of yours there yet.', 'Anga unga bore innum illa.', 'அங்க உங்க போர் இன்னும் இல்ல.'), mood: 'calm' };
    if (!place) {
        const by = new Map();
        for (const b of list) { const k = sound(b.custLocation.replace(/\s+/g, '')); by.set(k, [...(by.get(k) || []), b]); }
        const top = [...by.values()].sort((a, b) => b.length - a.length).slice(0, 6);
        return { head: c.say(en`Your bores are ${nf(avg(list))} ft deep on average`, `Unga bore sarasari ${nf(avg(list))} adi`, `உங்க போர் சராசரி ${nf(avg(list))} அடி`), rows: top.map((l) => ({ art: 'map-pin', t: l[0].custLocation, s: bores(c, count(l)), e: `${nf(avg(l))} ft`, ask: `${l[0].custLocation} ${c.say('depth', 'aazham', 'ஆழம்')}` })), mood: 'talk' };
    }
    const one = list.map((b) => Number(b.snapshot.totalDepth) / boreCount(b.snapshot));
    return { head: c.say(en`In ${list[0].custLocation} your bores went ${nf(avg(list))} ft`, `${list[0].custLocation}-la unga bore sarasari ${nf(avg(list))} adi`, `${list[0].custLocation}-ல உங்க போர் சராசரி ${nf(avg(list))} அடி`), s: c.say(en`${bores(c, count(list))}, from ${nf(Math.min(...one))} to ${nf(Math.max(...one))} ft`, `${bores(c, count(list))}, ${nf(Math.min(...one))} mudhal ${nf(Math.max(...one))} adi varai`, `${bores(c, count(list))}, ${nf(Math.min(...one))} முதல் ${nf(Math.max(...one))} அடி வரை`), rows: list.sort((a, b) => billDay(b).localeCompare(billDay(a))).slice(0, TOP).map((b) => billRow(c, b, `${nf(b.snapshot.totalDepth)} ft`)), mood: 'talk', acts: [{ text: `Price for ${nf(avg(list))} ft`, ask: `${nf(avg(list))} ${c.say('feet price', 'adi evlo aagum', 'அடி எவ்வளவு ஆகும்')}` }] };
}
/** Your own rates, the way New Bill counts them, without GST. */
export function priceOf(rates, feet, casing = 0) {
    const r = computeBillTotals({ pvc7Rate: 0, pvc10Rate: 0, gstPercentage: 18, ...rates }, {
        drillingType: 'new', docType: 'INVOICE', totalDepth: feet, oldBoreDepth: 0, baseDrillingRate: Number(rates.baseDrillingRate) || 90, pvc7Length: casing, pvc10Length: 0, gstEnabled: false,
        collarCapCost: 0, transportSurveyCost: 0, customExtraAmount: 0, discountAmount: 0, advancePaidAmount: 0, extraItems: [], paymentDiscount: 0
    });
    return Math.round(Number(r.grandTotal) || 0);
}
function price(c) {
    if (!can('bills')) return notGiven(c);
    const rates = c.app.getDefaultRateProfile?.()?.rates || c.app.rates || {};
    const near = c.u.places[0] ? finals(c.bills, null).filter((b) => samePlace(b, c.u.places[0].name) && Number(b.snapshot?.totalDepth) > 0) : [];
    const feet = c.u.feet || (near.length ? Math.round(near.reduce((t, b) => t + Number(b.snapshot.totalDepth) / boreCount(b.snapshot), 0) / near.length / 10) * 10 : 0);
    if (!feet) return { head: c.say('For how many feet?', 'Ethana adikku?', 'எத்தனை அடிக்கு?'), picks: [300, 500, 700, 1000].map((n) => ({ text: `${nf(n)} ft`, ask: `${n} ${c.say('feet price', 'adi evlo aagum', 'அடி எவ்வளவு ஆகும்')}` })), mood: 'listen' };
    const used = finals(c.bills, null).filter((b) => (b.snapshot?.drillingType || 'new') === 'new' && Number(b.snapshot?.pvc7Length) > 0).sort((a, b) => billDay(b).localeCompare(billDay(a))).slice(0, 20).map((b) => Number(b.snapshot.pvc7Length) / boreCount(b.snapshot)).sort((a, b) => a - b);
    const casing = used.length ? Math.round(used[Math.floor(used.length / 2)] / 10) * 10 : 0;
    const only = priceOf(rates, feet); const all = casing ? priceOf(rates, feet, casing) : only;
    const c7 = c.app.getCasing1ShortName?.() || '7"'; const ham = hammerFeetFor(rates, {});
    return {
        head: c.say(en`${nf(feet)} ft comes to about ${inr(all)}`, `${nf(feet)} adikku sumaar ${inr(all)} aagum`, `${nf(feet)} அடிக்கு சுமார் ${inr(all)} ஆகும்`), s: near.length && !c.u.feet ? c.say(en`the usual depth in ${near[0].custLocation}`, `${near[0].custLocation}-la vazhakamana aazham`, `${near[0].custLocation}-ல வழக்கமான ஆழம்`) : '',
        rows: casing && all !== only ? [{ art: 'drill', t: c.say('Drilling', 'Bore', 'போர்'), s: `${nf(feet)} ft`, e: inr(only) }, { art: 'cylinder', t: c.say(en`${c7} casing`, `${c7} casing`, `${c7} கேசிங்`), s: c.say(en`${casing} ft, as you usually put`, `${casing} adi, neenga vazhakama podradhu`, `${casing} அடி, நீங்க வழக்கமா போடுறது`), e: inr(all - only) }] : [],
        note: ham ? c.say(en`From your rates now, with ${ham} ft hammer, without GST${casing ? '' : ' and casing'}.`, `Ippo irukura unga rate, hammer ${ham} adi serthu, GST${casing ? '' : ', casing'} illaama.`, `இப்போ இருக்கிற உங்க ரேட், ஹேமர் ${ham} அடி சேர்த்து, GST${casing ? '' : ', கேசிங்'} இல்லாம.`) : c.say(en`From your rates now, without GST${casing ? '' : ' and casing'}.`, `Ippo irukura unga rate, GST${casing ? '' : ', casing'} illaama.`, `இப்போ இருக்கிற உங்க ரேட், GST${casing ? '' : ', கேசிங்'} இல்லாம.`), mood: 'talk', acts: [{ text: 'New Bill', go: () => c.app.switchTab('tab-bill') }]
    };
}
function booking(c) {
    if (!seesBookings()) return notGiven(c);
    const p = c.u.period;
    const open = openList(c.app).filter((b) => (!c.rig || b.rigId === c.rig.id) && (!c.place || samePlace({ custLocation: b.village }, c.place)));
    const list = open.filter((b) => (p ? b.date && inside(p)(b.date) : true)).sort((a, b) => String(a.date || '9').localeCompare(String(b.date || '9')));
    const acts = c.app.openBookings ? [{ text: 'Bookings', go: () => c.app.openBookings() }] : [];
    if (!list.length) return { head: p ? c.say(en`No bore booked ${c.when(p)}.`, `${cap(c.when(p))} booking illa.`, `${c.when(p)} புக்கிங் இல்ல.`) : c.say('No bore is booked now.', 'Ippo booking edhuvum illa.', 'இப்போ புக்கிங் எதுவும் இல்ல.'), s: c.rig?.name, note: p && open.length ? c.say(en`${open.length} booked for other days.`, `Vera naalukku ${open.length} irukku.`, `வேற நாளுக்கு ${open.length} இருக்கு.`) : '', mood: 'calm', acts };
    return { head: p ? c.say(en`${bores(c, list.length)} booked ${c.when(p)}`, `${cap(c.when(p))} ${bores(c, list.length)}`, `${c.when(p)} ${bores(c, list.length)}`) : c.say(en`${bores(c, list.length)} booked`, `${bores(c, list.length)} booking irukku`, `${bores(c, list.length)} புக்கிங் இருக்கு`), s: join(c.rig?.name, c.place), rows: list.slice(0, 6).map((b) => ({ art: 'booking', t: titleOf(b), s: join(b.startedAt ? startWords(b, c.today) : b.date ? dayText(b.date) : 'No date yet', lineOf(b, rigById(b.rigId)?.name)), e: advanceOf(b) > 0 ? inr(advanceOf(b)) : '', tone: b.date && b.date < c.today ? 'bad' : '', go: () => openBooking(c.app, b.id) })), mood: 'happy', acts };
}
function customers(c) {
    if (!canSeeBills()) return notGiven(c);
    const list = (c.app.customers || []).filter((x) => x && !x.deleted);
    const p = c.u.period || monthPeriod(c.today.slice(0, 7), c.today);
    const fresh = list.filter((x) => x.createdAt && inside(p)(x.createdAt));
    return { head: c.say(en`You have ${nf(list.length)} customer${list.length === 1 ? '' : 's'}`, `Ungalukku ${nf(list.length)} customer irukkaanga`, `உங்களுக்கு ${nf(list.length)} கஸ்டமர் இருக்காங்க`), s: fresh.length ? c.say(en`${fresh.length} new ${c.when(p)}`, `${cap(c.when(p))} pudhusa ${fresh.length}`, `${c.when(p)} புதுசா ${fresh.length}`) : c.u.period ? c.say(en`No new one ${c.when(p)}`, `${cap(c.when(p))} pudhusa yaarum illa`, `${c.when(p)} புதுசா யாரும் இல்ல`) : '', rows: fresh.slice(-TOP).reverse().map((x) => ({ art: 'users', t: join(x.name, x.village), go: () => c.app.openCustomerDetailModal(x.id) })), mood: 'talk', acts: [{ text: 'Customers', go: () => c.app.switchTab('tab-customers') }] };
}

// ------------------------------------------------------------------ stock
const NO_STOCK = (c) => (isAgent(c.app) || !can('stock') ? notGiven(c) : null);
const rigsOf = (c) => (c.rig ? rigList().filter((r) => r.id === c.rig.id || r.id === null) : rigList());
function diesel(c) {
    const stop = NO_STOCK(c); if (stop) return stop;
    const memo = {}; const list = [];
    for (const r of rigsOf(c)) for (const v of rigVehicles(r.id)) {
        if (!tankOf(v)) continue;
        let lv = null; try { lv = levelOf(c.app, v, memo); } catch { lv = null; }
        if (lv && lv.level !== null && lv.level !== undefined) list.push({ v, lv, rigId: r.id });
    }
    list.sort((a, b) => (a.lv.pct ?? 101) - (b.lv.pct ?? 101));
    const month = rigsOf(c).reduce((t, r) => t + (stockFor(c.app, r.id).d.litres || 0), 0);
    const open = { text: 'Diesel page', go: () => openDieselPage(c.app, { rigId: list[0]?.rigId ?? c.rig?.id ?? rigList()[0]?.id ?? null }) };
    if (!list.length) return { head: c.say('I do not know the tank level yet.', 'Tank-la evlo irukku nu innum theriyala.', 'டேங்க்ல எவ்வளவு இருக்குன்னு இன்னும் தெரியல.'), s: month ? c.say(en`${nf(month)} L filled this month`, `Intha maasam ${nf(month)} L pottadhu`, `இந்த மாசம் ${nf(month)} L போட்டது`) : '', note: c.say('Open the diesel page and tap Adjust once with the litres in the tank. After that I count it.', 'Diesel page-la Adjust thatti, tank-la irukura litre-a oru murai podunga. Apram naan kanakku pannuven.', 'Diesel page-ல Adjust தட்டி, டேங்க்ல இருக்கிற லிட்டரை ஒரு முறை போடுங்க. அப்புறம் நான் கணக்கு பண்ணுவேன்.'), mood: 'sorry', acts: [open] };
    const t = list[0]; const low = list.filter((x) => x.lv.state === 'low');
    return {
        level: t.lv.pct,
        head: c.say(en`${vehLabel(t.v)} has about ${nf(t.lv.level)} L left`, `${vehLabel(t.v)}-la sumaar ${nf(t.lv.level)} L irukku`, `${vehLabel(t.v)}-ல சுமார் ${nf(t.lv.level)} L இருக்கு`),
        rows: list.slice(0, 6).map(({ v, lv, rigId }) => ({ art: 'fuel', t: vehLabel(v), s: join(`${lv.pct}%`, Number.isFinite(lv.boresLeft) && lv.boresLeft !== null ? c.say(en`enough for ${bores(c, lv.boresLeft)}`, `innum ${bores(c, lv.boresLeft)} podhum`, `இன்னும் ${bores(c, lv.boresLeft)} போதும்`) : ''), e: `${nf(lv.level)} L`, tone: lv.state === 'low' ? 'bad' : '', go: () => openDieselPage(c.app, { rigId }) })),
        note: low.length ? c.say('Fill it soon.', 'Seekiram diesel podunga.', 'சீக்கிரம் டீசல் போடுங்க.') : '', mood: low.length ? 'alert' : 'happy', acts: [open]
    };
}
function dieselused(c) {
    const stop = NO_STOCK(c); if (stop) return stop;
    const p = c.u.period && c.u.period.from <= c.today ? c.u.period : monthPeriod(c.today.slice(0, 7), c.today);
    const on = inside(p);
    const fills = c.cash.filter((e) => e && !e.deleted && e.type === 'diesel' && on(e.date) && (!c.rig || e.rigId === c.rig.id));
    const cost = (e) => Math.round(Number(e.payLater ? e.dueAmount : e.amount) || 0);
    const lit = (l) => l.reduce((t, e) => t + (Number(e.litres) || 0), 0); const amt = (l) => l.reduce((t, e) => t + cost(e), 0);
    const by = c.rig ? [] : visibleRigs().map((r) => ({ r, l: fills.filter((e) => e.rigId === r.id) })).filter((x) => x.l.length);
    const ft = sums(finals(c.mine, p)).feet; const L = lit(fills);
    if (c.u.ideas?.has('when') && !c.u.period) {
        const l = c.cash.filter((e) => e && !e.deleted && e.type === 'diesel' && (!c.rig || e.rigId === c.rig.id)).sort((a, b) => String(b.date).localeCompare(String(a.date)));
        if (l.length) return { head: c.say(en`Diesel was last filled on ${shortDate(l[0].date)}, ${nf(l[0].litres)} L`, `Diesel kadaisiya ${shortDate(l[0].date)}, ${nf(l[0].litres)} L`, `டீசல் கடைசியா ${shortDate(l[0].date)}, ${nf(l[0].litres)} L`), s: c.rig?.name, rows: l.slice(0, TOP).map((e) => ({ art: 'fuel', t: shortDate(e.date), s: join(rigById(e.rigId)?.name, e.bunk || ''), e: `${nf(e.litres)} L` })), mood: 'talk' };
    }
    const acts = [{ text: 'Diesel page', go: () => openDieselPage(c.app, { rigId: c.rig?.id ?? rigList()[0]?.id ?? null }) }];
    if (!fills.length) return { head: c.say(en`No diesel entered ${c.when(p)}.`, `${cap(c.when(p))} diesel entry illa.`, `${c.when(p)} டீசல் என்ட்ரி இல்ல.`), s: c.rig?.name, mood: 'calm', acts };
    return { head: c.say(en`${nf(L)} L of diesel ${c.when(p)}, ${inr(amt(fills))}`, `${cap(c.when(p))} diesel ${nf(L)} L, ${inr(amt(fills))}`, `${c.when(p)} டீசல் ${nf(L)} L, ${inr(amt(fills))}`), s: join(c.rig?.name, ft > 0 ? `${(L / ft).toFixed(2)} L / ft` : ''), rows: by.length > 1 ? by.sort((a, b) => lit(b.l) - lit(a.l)).slice(0, 6).map(({ r, l }) => ({ art: 'fuel', t: r.name, s: `${nf(lit(l))} L`, e: inr(amt(l)) })) : [...fills].sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, TOP).map((e) => ({ art: 'fuel', t: shortDate(e.date), s: e.bunk || '', e: `${nf(e.litres)} L` })), mood: 'talk', acts };
}
function pipes(c) {
    if (!can('stock')) return notGiven(c);
    const name = { pvc5: NAME5, casing1: c.app.getCasing1ShortName?.() || '7"', casing2: c.app.getCasing2ShortName?.() || '10"' };
    const rows = [];
    for (const r of rigsOf(c)) {
        const x = stockFor(c.app, r.id);
        for (const k of ['casing1', 'casing2', 'pvc5']) {
            if (c.u.pipe && !c.u.pipe.includes(k)) continue;
            if (!(k === 'pvc5' ? x.s.pvc5?.tracking : x.s.tracking)) continue;
            const ft = x.s[k]?.balance || 0; const n = Math.floor(Math.abs(ft) / (x.st.pipeFt || 20)); const low = x.low.some((w) => w.key === k);
            rows.push({ k, ft, n: ft < 0 ? -n : n, low, art: 'cylinder', t: join(r.name, `${name[k]} ${c.say('pipes', 'pipe', 'பைப்')}`), s: low ? c.say('low', 'kammiya irukku', 'கம்மியா இருக்கு') : '', e: ft < 0 ? c.say(en`short ${nf(-ft)} ft`, `${nf(-ft)} ft kammi`, `${nf(-ft)} ft கம்மி`) : c.say(en`${nf(n)} pipes`, `${nf(n)} pipe`, `${nf(n)} பைப்`), tone: low || ft < 0 ? 'bad' : '', go: () => (k === 'pvc5' ? openFivePipes : openPipeStock)(c.app, { rigId: r.id }) });
        }
    }
    const open = { text: 'Pipe stock', go: () => openPipeStock(c.app, { rigId: c.rig?.id ?? rigList()[0]?.id }) };
    if (!rows.length) return { head: c.say('Your pipes are not counted yet.', 'Pipe innum count podala.', 'பைப் இன்னும் கணக்கு போடல.'), note: c.say('Put the count once. Each bill then takes its pipes from it.', 'Oru murai count podunga. Apram ovvoru bill-um adhula irundhu kazhikkum.', 'ஒரு முறை கணக்கு போடுங்க. அப்புறம் ஒவ்வொரு பில்லும் அதுல இருந்து கழிக்கும்.'), mood: 'calm', acts: [open] };
    const size = c.u.pipe && !c.u.pipe.includes('casing1') ? c.u.pipe.split(' ')[0] : rows.some((x) => x.k === 'casing1') ? 'casing1' : rows[0].k; const main = rows.filter((x) => x.k === size); const total = main.reduce((t, x) => t + Math.max(0, x.n), 0); // a rig that is short takes nothing from the pipes of another
    const lows = rows.filter((x) => x.low);
    return { head: c.say(en`${nf(total)} pipes of ${name[size]} left`, `${name[size]} pipe ${nf(total)} irukku`, `${name[size]} பைப் ${nf(total)} இருக்கு`), rows: rows.sort((a, b) => Number(b.low) - Number(a.low)).slice(0, 8), note: rows.some((x) => x.ft < 0) ? c.say('Short: add the pipes you bought, or tap Adjust in Pipe stock.', 'Kammi: vaangina pipe-a podunga, illa Pipe stock-la Adjust thattunga.', 'கம்மி: வாங்கின பைப்பை போடுங்க, இல்ல Pipe stock-ல Adjust தட்டுங்க.') : lows.length ? c.say('Buy soon.', 'Seekiram vaangunga.', 'சீக்கிரம் வாங்குங்க.') : '', mood: lows.length ? 'alert' : 'happy', acts: [open] };
}
const activeTools = (c, kind) => { const ids = new Set(visibleRigs().map((r) => r.id)); return readTools().filter((t) => t && !t.deleted && t.tool === kind && (t.status || 'active') === 'active' && (!multiRig() || t.rigId === 'local' || ids.has(t.rigId)) && (!c.rig || t.rigId === c.rig.id)); };
/** "Which bit for the next bore?": the same choice as after Save in Work details (work/nextBit.js), for each rig when there are several. */
function bitNext(c, open) {
    const rigs = !multiRig() ? [null] : c.rig ? [c.rig] : visibleRigs();
    const all = rigs.map((r) => ({ r, x: nextBit(c.app, r?.id ?? null) })).filter((y) => y.x); if (!all.length) return null;
    const ft = (n) => `${nf(n)} ft`; const { r, x } = all[0]; const best = x.rows[0]; const name = chipName(best.tool);
    const row = (b, rig) => ({ art: 'drill', t: chipName(b.tool), s: join(rig?.name, `${b.mm} mm`), e: ft(b.left), tone: b.enough ? '' : 'bad', go: () => openTools(c.app, { kind: 'bit', rigId: b.tool.rigId, show: b.id }) });
    if (all.length > 1) return { head: c.say('The bit for the next bore of each rig', 'Ovvoru rig-ukum adutha bore bit', 'ஒவ்வொரு ரிக்குக்கும் அடுத்த போர் பிட்'), rows: all.slice(0, 8).map((y) => row(y.x.rows[0], y.r)), note: c.say('Feet = about how much is left in the bit.', 'Adi = bit-la innum evlo irukku-nu oru kanakku.', 'அடி = பிட்ல இன்னும் எவ்வளவு இருக்குன்னு ஒரு கணக்கு.'), mood: all.some((y) => !y.x.rows[0].enough) ? 'alert' : 'happy', acts: [open] };
    return best.enough
        ? { head: c.say(en`Take bit ${name} for the next bore`, `Adutha bore-ku ${name} bit edunga`, `அடுத்த போருக்கு ${name} பிட் எடுங்க`), s: c.say(en`About ${ft(best.left)} left, the bore needs about ${ft(x.need)}`, `Bit-la sumaar ${ft(best.left)} irukku, bore-ku sumaar ${ft(x.need)} venum`, `பிட்ல சுமார் ${ft(best.left)} இருக்கு, போருக்கு சுமார் ${ft(x.need)} வேணும்`), rows: x.rows.slice(0, 6).map((b) => row(b, r)), mood: 'happy', acts: [open] }
        : { head: c.say('Keep one more bit ready for the next bore', 'Adutha bore-ku innoru bit ready-a vechukonga', 'அடுத்த போருக்கு இன்னொரு பிட் ரெடியா வெச்சுக்கோங்க'), s: c.say(en`${name} has about ${ft(best.left)} left, the bore needs about ${ft(x.need)}`, `${name}-la sumaar ${ft(best.left)} irukku, bore-ku sumaar ${ft(x.need)} venum`, `${name}-ல சுமார் ${ft(best.left)} இருக்கு, போருக்கு சுமார் ${ft(x.need)} வேணும்`), rows: x.rows.slice(0, 6).map((b) => row(b, r)), mood: 'alert', acts: [open] };
}
function bits(c) {
    const stop = NO_STOCK(c); if (stop) return stop;
    if (isNextBit(c.q)) { const a = bitNext(c, { text: 'Bits', go: () => openTools(c.app, { rigId: c.rig?.id, kind: 'bit' }) }); if (a) return a; }
    const lim = toolLimits(c.app.brand); const usage = toolUsage(c.app.history || []);
    const list = activeTools(c, 'bit').map((t) => ({ t, mm: lastMm(t, usage) })).sort((a, b) => (a.mm ?? 999) - (b.mm ?? 999));
    const open = { text: 'Bits', go: () => openTools(c.app, { rigId: c.rig?.id, kind: 'bit' }) };
    if (!list.length) return { head: c.say('No bit in use is entered.', 'Use-la irukura bit entry illa.', 'யூஸ்ல இருக்கிற பிட் என்ட்ரி இல்ல.'), mood: 'calm', acts: [open] };
    const w = list[0]; const low = list.filter((x) => x.mm !== null && x.mm <= lim.bitWarnMm).length;
    return { head: w.mm === null ? c.say(en`${list.length} bits in use`, `${list.length} bit use-la irukku`, `${list.length} பிட் யூஸ்ல இருக்கு`) : list.length > 1 && list.every((x) => x.mm === w.mm) ? c.say(en`All ${list.length} bits are ${w.mm} mm`, `${list.length} bit-um ${w.mm} mm`, `${list.length} பிட்டும் ${w.mm} mm`) : c.say(en`The smallest bit is ${w.mm} mm`, `Rombha thenjadhu ${w.mm} mm`, `ரொம்ப தேஞ்சது ${w.mm} mm`), s: low ? c.say(en`${low} at or below ${lim.bitWarnMm} mm: change soon`, `${low} bit ${lim.bitWarnMm} mm-ku keela, seekiram maathunga`, `${low} பிட் ${lim.bitWarnMm} mm-க்கு கீழ, சீக்கிரம் மாத்துங்க`) : '', rows: list.slice(0, 6).map(({ t, mm }) => ({ art: 'drill', t: toolName(t), s: rigById(t.rigId)?.name || '', e: mm === null ? '' : `${mm} mm`, tone: mm !== null && mm <= lim.bitWarnMm ? 'bad' : '', go: () => openTools(c.app, { kind: 'bit', rigId: t.rigId, show: t.id }) })), mood: low ? 'alert' : 'happy', acts: [open] };
}
const OB_WORD = /(^|[^a-z])o\.?\s?b([^a-z]|$)|ஓ\s?பி|ओ\s?बी|ಓ\s?ಬಿ|ఓ\s?బి|ഒ\s?ബി|ഓ\s?ബി/i;
function hammers(c) {
    const stop = NO_STOCK(c); if (stop) return stop;
    const tools = readTools(); const feet = toolFeet(tools, c.app.history || [], { sameRig: billOfTool }); const lim = toolLimits(c.app.brand);
    // The hammer first; the OB hammer below it, or on its own when it is the one asked about (30 Dec 2026).
    const all = activeTools(c, 'hammer').map((t) => ({ t, i: lifeInfo(t, tools, feet, lim) })).sort((a, b) => b.i.pct - a.i.pct);
    const run = all.filter((x) => kindOf(x.t) === 'hammer'); const obs = all.filter((x) => kindOf(x.t) === 'ob');
    const ob = OB_WORD.test(c.q || ''); const list = ob ? obs : [...run, ...obs]; const K = KINDS[ob || (!run.length && obs.length) ? 'ob' : 'hammer'];
    const open = { text: K.page, go: () => openTools(c.app, { rigId: c.rig?.id, kind: kindOf(list[0]?.t || { tool: 'hammer', size: ob ? '9' : '6.5' }) }) };
    if (!list.length && ob) return { head: c.say('No OB hammer in use is entered.', 'Use-la irukura OB hammer entry illa.', 'யூஸ்ல இருக்கிற OB ஹேமர் என்ட்ரி இல்ல.'), mood: 'calm', acts: [open] };
    if (!list.length) return { head: c.say('No hammer in use is entered.', 'Use-la irukura hammer entry illa.', 'யூஸ்ல இருக்கிற ஹேமர் என்ட்ரி இல்ல.'), mood: 'calm', acts: [open] };
    const w = list[0]; const low = list.some((x) => x.i.warn);
    return { head: c.say(en`${chipName(w.t)} has ${nf(w.i.left)} ft left`, `${chipName(w.t)}-ku innum ${nf(w.i.left)} adi irukku`, `${chipName(w.t)}-க்கு இன்னும் ${nf(w.i.left)} அடி இருக்கு`), rows: list.slice(0, 6).map(({ t, i }) => ({ art: KINDS[kindOf(t)].art, t: chipName(t), s: join(rigById(t.rigId)?.name, c.say(en`drilled ${nf(i.used)} ft`, `${nf(i.used)} adi pottuchu`, `${nf(i.used)} அடி போட்டுச்சு`)), e: `${nf(i.left)} ft`, tone: i.warn ? 'bad' : '', go: () => openTools(c.app, { kind: kindOf(t), rigId: t.rigId, show: t.id }) })), mood: low ? 'alert' : 'happy', acts: [open] };
}
function stock(c) {
    if (!can('stock')) return notGiven(c);
    const t = stockTiles(c.app); const low = t.filter((x) => x.low);
    const acts = c.app.openStock ? [{ text: 'Stock', go: () => c.app.openStock() }] : [];
    if (!t.length) return { head: c.say('Nothing in stock is counted yet.', 'Stock innum count podala.', 'ஸ்டாக் இன்னும் கணக்கு போடல.'), mood: 'calm', acts };
    return { head: low.length ? c.say(en`${low.length} thing${low.length === 1 ? ' is' : 's are'} low`, `${low.length} kammiya irukku`, `${low.length} கம்மியா இருக்கு`) : c.say('Your stock is fine.', 'Stock ellam sariya irukku.', 'ஸ்டாக் எல்லாம் சரியா இருக்கு.'), rows: [...low, ...t.filter((x) => !x.low)].slice(0, 8).map((x) => ({ art: x.art, t: x.name, s: x.sub || '', e: x.value, tone: x.low ? 'bad' : '', go: x.open })), mood: low.length ? 'alert' : 'happy', acts };
}

// ------------------------------------------------------------------ people
const staffNow = (c) => readWorkers().filter((w) => isActive(w) && !w.deleted && (!c.rig || w.rigId === c.rig.id));
const noStaff = (c) => ({ head: c.say('No staff is added yet.', 'Staff innum add pannala.', 'ஸ்டாஃப் இன்னும் சேர்க்கல.'), mood: 'calm', acts: [{ text: 'Staff', go: () => openStaff(c.app) }] });
/** Days worked and leaves of each person in a time. */
const askedLeave = (q) => /leav|absent|varala|varla|வரல|லீவ/i.test(q);
function staffDays(c, list) {
    const p = c.u.period || monthPeriod(c.today.slice(0, 7), c.today); const off = askedLeave(c.q); const att = readAttendance(); const few = c.u.ideas?.has('least') && !c.u.ideas?.has('best');
    const all = list.map((w) => { const t = ledger(w, att, [], { from: p.from, until: p.to < c.today ? p.to : c.today }); return { w, days: t.days, off: t.absent, half: t.half }; }).filter((x) => x.days || x.off || x.half).sort((a, b) => (few ? -1 : 1) * (off ? b.off - a.off || a.days - b.days : b.days - a.days));
    const w = c.when(p); if (!all.length) return { head: c.say(en`Attendance is not marked ${w}.`, `${cap(w)} attendance podala.`, `${w} வருகை போடல.`), mood: 'calm', acts: [{ text: 'Staff', go: () => openStaff(c.app) }] };
    const t = all[0]; const sum = all.reduce((n, x) => n + x.off, 0);
    return { head: off ? (sum ? c.say(en`${t.w.name}: ${days(c, t.off)} of leave ${w}${few ? '' : ', the most'}`, `${cap(w)} ${t.w.name} ${days(c, t.off)} leave${few ? '' : ', adhu dhaan adhigam'}`, `${w} ${t.w.name} ${days(c, t.off)} லீவ்${few ? '' : ', அது தான் அதிகம்'}`) : c.say(en`Nobody was on leave ${w}.`, `${cap(w)} yaarum leave podala.`, `${w} யாரும் லீவ் போடல.`)) : c.say(en`${t.w.name} worked ${days(c, t.days)} ${w}${few ? ', the least' : ', the most'}`, `${cap(w)} ${t.w.name} ${days(c, t.days)} vandhaar${few ? ', kammi' : ', adhigam'}`, `${w} ${t.w.name} ${days(c, t.days)} வந்தார்${few ? ', கம்மி' : ', அதிகம்'}`), s: c.rig?.name,
        rows: all.slice(0, 8).map((x) => ({ art: 'hard-hat', t: x.w.name || 'No name', s: off ? c.say(en`came ${days(c, x.days)}`, `${days(c, x.days)} vandhaar`, `${days(c, x.days)} வந்தார்`) : x.off ? c.say(en`leave ${days(c, x.off)}`, `leave ${days(c, x.off)}`, `லீவ் ${days(c, x.off)}`) : '', e: days(c, off ? x.off : x.days), go: () => openStaffPerson(c.app, x.w.id) })), note: c.say('Only the days that are marked.', 'Mark panna naal mattum.', 'மார்க் பண்ணின நாள் மட்டும்.'), mood: 'talk', acts: [{ text: 'Staff', go: () => openStaff(c.app) }] };
}
function staff(c) {
    if (isAgent(c.app) || !can('workers')) return notGiven(c);
    const list = staffNow(c); if (!list.length) return noStaff(c);
    if ((c.u.period && c.u.period.k !== 'day' && c.u.period.from <= c.today) || ((c.u.ideas?.has('best') || c.u.ideas?.has('least')) && !c.u.period)) return staffDays(c, list);
    const p = c.u.period && c.u.period.k === 'day' && c.u.period.from <= c.today ? c.u.period : dayPeriod(c.today, c.today);
    const marks = marksOn(readAttendance(), p.from);
    const word = { present: c.say('Came', 'Vandhaar', 'வந்தார்'), half: c.say('Half day', 'Arai naal', 'அரை நாள்'), absent: c.say('Did not come', 'Varala', 'வரல'), holiday: c.say('Holiday', 'Leave', 'விடுமுறை'), '': c.say('Not marked', 'Podala', 'போடல') };
    const came = list.filter((w) => ['present', 'half'].includes(marks.get(w.id))).length;
    const order = ['absent', 'half', 'present', 'holiday', ''];
    const rows = list.map((w) => ({ w, m: marks.get(w.id) || '' })).sort((a, b) => order.indexOf(a.m) - order.indexOf(b.m));
    const none = rows.every((r) => !r.m);
    return { head: none ? c.say(en`Attendance ${c.when(p)} is not marked yet.`, `${cap(c.when(p))} attendance innum podala.`, `${c.when(p)} வருகை இன்னும் போடல.`) : c.say(en`${came} of ${list.length} came ${c.when(p)}`, `${cap(c.when(p))} ${list.length} perla ${came} peru vandhaanga`, `${c.when(p)} ${list.length} பேர்ல ${came} பேர் வந்தாங்க`), s: c.rig?.name, rows: none ? [] : rows.slice(0, 8).map(({ w, m }) => ({ tick: m === 'present' || m === 'half', art: 'hard-hat', t: w.name || 'No name', s: staffType(w.type).label, e: word[m], tone: m === 'absent' ? 'bad' : '', go: () => openStaffPerson(c.app, w.id) })), mood: none ? 'listen' : 'talk', acts: [{ text: 'Staff', go: () => openStaff(c.app) }] };
}
function salary(c) {
    if (isAgent(c.app) || !can('workers')) return notGiven(c);
    const list = staffNow(c); if (!list.length) return noStaff(c);
    if (c.u.ideas?.has('advance') || (c.u.ideas?.has('paid') && !c.u.ideas?.has('due') && !c.u.ideas?.has('mustpay')) || (c.u.period && c.u.period.from <= c.today && c.u.period.to < c.today)) { // what went out in a time, and what is still open
        const p = c.u.period && c.u.period.from <= c.today ? c.u.period : monthPeriod(c.today.slice(0, 7), c.today); const ids = new Map(list.map((w) => [w.id, w]));
        const out = c.cash.filter((e) => e && !e.deleted && ['wage', 'advance'].includes(e.type) && Number(e.amount) > 0 && inside(p)(e.date) && (!c.rig || e.rigId === c.rig.id));
        const add = (l) => Math.round(l.reduce((t, e) => t + Number(e.amount), 0)); const adv = out.filter((e) => e.type === 'advance'); const only = c.u.ideas?.has('advance') && !c.u.ideas?.has('salary'); const use = only ? adv : out;
        const who = [...new Set(use.map((e) => e.workerId))].map((id) => ({ w: ids.get(id), v: add(use.filter((e) => e.workerId === id)), id })).sort((a, b) => (c.u.ideas?.has('least') && !c.u.ideas?.has('best') ? a.v - b.v : b.v - a.v));
        const open = add(list.map((w) => ({ amount: Math.max(0, ledger(w, ...byWorker(readAttendance(), c.cash)(w.id)).balance) })));
        return { head: only ? c.say(en`${inr(add(adv))} advance given ${c.when(p)}`, `${cap(c.when(p))} ${inr(add(adv))} advance kuduthadhu`, `${c.when(p)} ${inr(add(adv))} அட்வான்ஸ் கொடுத்தது`) : c.say(en`${inr(add(out))} paid to staff ${c.when(p)}`, `${cap(c.when(p))} staff-ku ${inr(add(out))} kuduthadhu`, `${c.when(p)} ஸ்டாஃப்க்கு ${inr(add(out))} கொடுத்தது`), s: only || !adv.length ? c.rig?.name : join(c.rig?.name, c.say(en`${inr(add(adv))} of it as advance`, `adhula ${inr(add(adv))} advance`, `அதுல ${inr(add(adv))} அட்வான்ஸ்`)),
            rows: who.slice(0, 6).map((x) => ({ art: 'hard-hat', t: x.w?.name || use.find((e) => e.workerId === x.id)?.workerName || 'Staff', s: x.w ? staffType(x.w.type).label : '', e: inr(x.v), go: x.w ? () => openStaffPerson(c.app, x.id) : null })), note: open ? c.say(en`Still to pay now: ${inr(open)}.`, `Innum kudukka vendiyadhu: ${inr(open)}.`, `இன்னும் கொடுக்க வேண்டியது: ${inr(open)}.`) : c.say('No salary is open now.', 'Ippo sambala baaki illa.', 'இப்போ சம்பள பாக்கி இல்ல.'), mood: 'talk', acts: [{ text: 'Staff', go: () => openStaff(c.app) }] };
    }
    const of = byWorker(readAttendance(), c.cash);
    const owed = list.map((w) => ({ w, bal: ledger(w, ...of(w.id)).balance })).filter((x) => x.bal > 0).sort((a, b) => b.bal - a.bal);
    const total = owed.reduce((t, x) => t + x.bal, 0);
    return { head: total ? c.say(en`${inr(total)} salary to pay, ${owed.length} ${owed.length === 1 ? 'person' : 'people'}`, `${owed.length} perukku ${inr(total)} sambalam kudukanum`, `${owed.length} பேருக்கு ${inr(total)} சம்பளம் கொடுக்கணும்`) : c.say('No salary has to be paid now.', 'Ippo sambala baaki illa.', 'இப்போ சம்பள பாக்கி இல்ல.'), s: c.rig?.name, rows: owed.slice(0, 6).map(({ w, bal }) => ({ art: 'hard-hat', t: w.name || 'No name', s: staffType(w.type).label, e: inr(bal), go: () => openStaffPerson(c.app, w.id) })), mood: total ? 'talk' : 'happy', acts: [{ text: 'Staff', go: () => openStaff(c.app) }] };
}
function agents(c) {
    if (!agentsAllowed()) return notGiven(c);
    const all = getAgents().map((a) => ({ a, l: agentLedger(a, c.app.history || []) }));
    const we = all.filter((x) => x.l.weOwe > 0).sort((x, y) => y.l.weOwe - x.l.weOwe); const they = all.filter((x) => x.l.heOwes > 0).sort((x, y) => y.l.heOwes - x.l.heOwes);
    const w = we.reduce((t, x) => t + x.l.weOwe, 0); const h = they.reduce((t, x) => t + x.l.heOwes, 0);
    const row = (x, v, s) => ({ art: 'handshake', t: join(x.a.name, x.a.place), s, e: inr(v), go: () => c.app.openAgentAccount?.(x.a.id) });
    return { head: w ? c.say(en`${inr(w)} commission to give`, `${inr(w)} commission kudukanum`, `${inr(w)} கமிஷன் கொடுக்கணும்`) : c.say('No commission has to be given.', 'Commission baaki illa.', 'கமிஷன் பாக்கி இல்ல.'), s: h ? c.say(en`Agents have to pay you ${inr(h)}`, `Agent unga kitta ${inr(h)} tharanum`, `ஏஜென்ட் உங்களுக்கு ${inr(h)} தரணும்`) : '', rows: [...we.slice(0, 4).map((x) => row(x, x.l.weOwe, c.say('to give', 'kudukanum', 'கொடுக்கணும்'))), ...they.slice(0, 4).map((x) => row(x, x.l.heOwes, c.say('to collect', 'varanum', 'வரணும்')))], mood: 'talk', acts: c.app.openAgentsList ? [{ text: 'Agents', go: () => c.app.openAgentsList() }] : [] };
}
/** The one named: customer, staff, dealer, agent, or a manager with cash. More than one = which one? */
function person(c) {
    const has = (...i) => i.some((k) => c.u.ideas?.has(k));
    const only = has('agent') ? 'agent' : has('shop') ? 'dealer' : has('salary', 'staff', 'advance', 'camein') ? 'staff' : has('cash', 'inhand') ? 'cash' : has('mustpay', 'due') && !has('me', 'whom') ? 'customer' : '';
    const kept = c.u.people.length > 1 && only ? c.u.people.filter((x) => x.kind === only) : []; // "Ravi has to pay": the customer, not the driver
    const list = kept.length ? kept : c.u.people;
    if (list.length > 1) return { head: c.say('Which one?', 'Yaaru?', 'யாரு?'), rows: list.slice(0, 8).map((x) => ({ art: PERSON_ART[x.kind], t: join(x.name, x.place), s: PERSON_WORD[x.kind], one: x })), note: list.length > 8 ? c.say(en`${list.length} have this name. Type the place too.`, `${list.length} peru irukkaanga. Oorum serthu type pannunga.`, `${list.length} பேர் இருக்காங்க. ஊரும் சேர்த்து டைப் பண்ணுங்க.`) : '', mood: 'listen' };
    const x = list[0];
    return x ? PERSON[x.kind](c, x) : no(c, 'I do not know this name.', 'Indha per theriyala.', 'இந்த பேர் தெரியல.');
}
const PERSON_ART = { customer: 'users', staff: 'hard-hat', dealer: 'store', agent: 'handshake', cash: 'wallet' };
const PERSON_WORD = { customer: 'Customer', staff: 'Staff', dealer: 'Dealer', agent: 'Agent', cash: 'Cash in hand' };
const PERSON = {
    customer(c, x) {
        const cust = (c.app.customers || []).find((k) => k?.id === x.id);
        const a = c.app.getCustomerAggregates(cust);
        const open = { text: 'Open', go: () => c.app.openCustomerDetailModal(x.id) };
        const bills = [...(a.matchingBills || [])].filter((b) => b && !b.deleted).sort((p, q) => billDay(q).localeCompare(billDay(p)));
        const tel = String(cust?.phone || '').replace(/\s+/g, ''); const has = (...i) => i.some((k) => c.u.ideas?.has(k)); const call = tel ? [{ text: 'Call', href: `tel:${tel}` }] : [];
        if (has('phone')) return { head: tel ? `${x.name}: ${cust.phone}` : c.say(en`${x.name} has no number here.`, `${x.name} number podala.`, `${x.name} நம்பர் போடல.`), s: x.place, mood: 'talk', acts: [...call, open] };
        const pays = (a.matchingBills || []).filter((b) => b && !b.deleted && isInvoice(b)).flatMap((b) => (Array.isArray(b.payments) ? b.payments : []).filter((y) => y && !y.agentCommission && Number(y.amount) > 0).map((y) => ({ b, y, day: String(y.date || '').slice(0, 10) || billDay(b) }))).filter((y) => !c.u.period || inside(c.u.period)(y.day)).sort((p, q) => q.day.localeCompare(p.day));
        if (has('when', 'paid', 'got', 'upi', 'cash', 'bank') && !has('mustpay')) {
            const w = c.u.period ? ` ${c.when(c.u.period)}` : ''; const due = a.totalPending; const rows = pays.slice(0, TOP).map(({ b, y, day }) => ({ art: 'hand-coins', t: shortDate(day), s: join(y.mode, `#${b.billNo}`), e: inr(y.amount), go: () => c.app.openBillDetailModal(b.id) }));
            const s = due > 0 ? c.say(en`Still to pay: ${inr(due)}`, `Innum tharanum: ${inr(due)}`, `இன்னும் தரணும்: ${inr(due)}`) : bills.length ? c.say('Everything is paid.', 'Ellaam kuduthachu.', 'எல்லாம் குடுத்தாச்சு.') : '';
            return { head: pays.length ? c.say(en`${x.name} last paid ${inr(pays[0].y.amount)} on ${shortDate(pays[0].day)}`, `${x.name} kadaisiya ${shortDate(pays[0].day)}, ${inr(pays[0].y.amount)} kuduthaar`, `${x.name} கடைசியா ${shortDate(pays[0].day)}, ${inr(pays[0].y.amount)} கொடுத்தார்`) : c.say(w ? en`No payment from ${x.name} ${c.when(c.u.period)}.` : en`No payment from ${x.name}.`, `${x.name} kitta irundhu${w} panam varala.`, `${x.name} கிட்ட இருந்து${w} பணம் வரல.`), s: join(x.place, s), rows, mood: due > 0 ? 'talk' : 'happy', acts: [open, ...(due > 0 ? call : [])] };
        }
        return { head: a.totalPending > 0 ? c.say(en`${x.name} has to pay ${inr(a.totalPending)}`, `${x.name} ${inr(a.totalPending)} tharanum`, `${x.name} ${inr(a.totalPending)} தரணும்`) : bills.length ? c.say(en`${x.name} has nothing to pay.`, `${x.name}-ku baaki illa.`, `${x.name}-க்கு பாக்கி இல்ல.`) : c.say(en`${x.name} has no bill yet.`, `${x.name}-ku bill innum illa.`, `${x.name}-க்கு பில் இன்னும் இல்ல.`), s: x.place, rows: bills.slice(0, 4).map((b) => billRow(c, b, isInvoice(b) ? (dueOf(b) > 0 ? c.say(en`${inr(dueOf(b))} due`, `${inr(dueOf(b))} baaki`, `${inr(dueOf(b))} பாக்கி`) : 'Paid') : 'Quotation')), mood: a.totalPending > 0 ? 'talk' : 'happy', acts: [open, ...(a.totalPending > 0 && tel ? [{ text: 'Call', href: `tel:${tel}` }] : [])] };
    },
    staff(c, x) {
        const w = readWorkers().find((k) => k?.id === x.id); const tel = String(w?.phone || '').replace(/\s+/g, '');
        if (c.u.ideas?.has('phone')) return { head: tel ? `${x.name}: ${w.phone}` : c.say(en`${x.name} has no number here.`, `${x.name} number podala.`, `${x.name} நம்பர் போடல.`), s: staffType(w.type).label, mood: 'talk', acts: [...(tel ? [{ text: 'Call', href: `tel:${tel}` }] : []), { text: 'Open', go: () => openStaffPerson(c.app, x.id) }] };
        if (c.u.ideas?.has('camein') && !c.u.ideas?.has('salary')) {
            const p = c.u.period && c.u.period.from <= c.today ? c.u.period : monthPeriod(c.today.slice(0, 7), c.today); const acts = [{ text: 'Open', go: () => openStaffPerson(c.app, x.id) }];
            if (p.k === 'day') { const m = marksOn(readAttendance(), p.from).get(x.id); return { head: m === 'present' ? c.say(en`Yes, ${x.name} came ${c.when(p)}.`, `Aama, ${x.name} ${c.when(p)} vandhaar.`, `ஆமா, ${x.name} ${c.when(p)} வந்தார்.`) : m === 'half' ? c.say(en`${x.name} came for half a day ${c.when(p)}.`, `${x.name} ${c.when(p)} arai naal vandhaar.`, `${x.name} ${c.when(p)} அரை நாள் வந்தார்.`) : m ? c.say(en`No, ${x.name} did not come ${c.when(p)}.`, `Illa, ${x.name} ${c.when(p)} varala.`, `இல்ல, ${x.name} ${c.when(p)} வரல.`) : c.say(en`${x.name} is not marked ${c.when(p)}.`, `${x.name}-ku ${c.when(p)} attendance podala.`, `${x.name}-க்கு ${c.when(p)} வருகை போடல.`), mood: 'talk', acts }; }
            const t = ledger(w, readAttendance(), [], { from: p.from, until: p.to < c.today ? p.to : c.today });
            return { head: askedLeave(c.q) ? c.say(en`${x.name} was on leave ${days(c, t.absent)} ${c.when(p)}`, `${x.name} ${c.when(p)} ${days(c, t.absent)} leave`, `${x.name} ${c.when(p)} ${days(c, t.absent)} லீவ்`) : c.say(en`${x.name} worked ${days(c, t.days)} ${c.when(p)}`, `${x.name} ${c.when(p)} ${days(c, t.days)} vandhaar`, `${x.name} ${c.when(p)} ${days(c, t.days)} வந்தார்`), s: join(c.say(en`came ${days(c, t.days)}`, `${days(c, t.days)} vandhaar`, `${days(c, t.days)} வந்தார்`), c.say(en`leave ${days(c, t.absent)}`, `leave ${days(c, t.absent)}`, `லீவ் ${days(c, t.absent)}`)), note: c.say('Only the days that are marked.', 'Mark panna naal mattum.', 'மார்க் பண்ணின நாள் மட்டும்.'), mood: 'talk', acts };
        }
        const l = ledger(w, readAttendance(), c.cash); const m = ledger(w, readAttendance(), c.cash, { from: `${c.today.slice(0, 7)}-01`, until: c.today });
        return { head: l.balance > 0 ? c.say(en`${x.name} has to get ${inr(l.balance)}`, `${x.name}-ku ${inr(l.balance)} kudukanum`, `${x.name}-க்கு ${inr(l.balance)} கொடுக்கணும்`) : l.balance < 0 ? c.say(en`${x.name} took ${inr(-l.balance)} more as advance`, `${x.name} ${inr(-l.balance)} advance adhigama vaangirukaar`, `${x.name} ${inr(-l.balance)} அட்வான்ஸ் அதிகமா வாங்கிருக்கார்`) : c.say(en`${x.name}: nothing to pay.`, `${x.name}-ku baaki illa.`, `${x.name}-க்கு பாக்கி இல்ல.`), s: join(staffType(w?.type).label, rigById(w?.rigId)?.name), rows: [{ art: 'booking', t: c.say('Worked this month', 'Intha maasam vela', 'இந்த மாசம் வேலை'), e: days(c, m.days) }, { art: 'hand-coins', t: c.say('Taken this month', 'Intha maasam vaanginadhu', 'இந்த மாசம் வாங்கினது'), e: inr(m.advances + m.paid) }], mood: 'talk', acts: [{ text: 'Open', go: () => openStaffPerson(c.app, x.id) }] };
    },
    dealer(c, x) {
        const b = booksNow(c.app).find((k) => k.key === x.id); const tel = String(b?.phone || '').replace(/\s+/g, '');
        if (c.u.ideas?.has('phone')) return { head: tel ? `${x.name}: ${b.phone}` : c.say(en`${x.name} has no number here.`, `${x.name} number podala.`, `${x.name} நம்பர் போடல.`), s: x.place, mood: 'talk', acts: [...(tel ? [{ text: 'Call', href: `tel:${tel}` }] : []), { text: 'Open', go: () => openDealer(c.app, x.id) }] };
        if ((c.u.ideas?.has('when') || c.u.ideas?.has('paid')) && b && dealerMoney()) { const l = dealerLedger(b, { today: c.today }).lines.filter((y) => y.kind === 'pay'); if (l.length) return { head: c.say(en`${x.name} was last paid ${inr(-l[0].effect)} on ${shortDate(l[0].date)}`, `${x.name}-ku kadaisiya ${shortDate(l[0].date)}, ${inr(-l[0].effect)} kuduthadhu`, `${x.name}-க்கு கடைசியா ${shortDate(l[0].date)}, ${inr(-l[0].effect)} கொடுத்தது`), s: b.due > 0 ? c.say(en`Still to pay: ${inr(b.due)}`, `Innum kudukanum: ${inr(b.due)}`, `இன்னும் கொடுக்கணும்: ${inr(b.due)}`) : '', rows: l.slice(0, TOP).map((y) => ({ art: 'store', t: shortDate(y.date), e: inr(-y.effect) })), mood: 'talk', acts: [{ text: 'Open', go: () => openDealer(c.app, x.id) }] }; }
        return { head: b?.due > 0 && dealerMoney() ? c.say(en`You have to pay ${x.name} ${inr(b.due)}`, `${x.name}-ku ${inr(b.due)} kudukanum`, `${x.name}-க்கு ${inr(b.due)} கொடுக்கணும்`) : c.say(en`Nothing to pay ${x.name}.`, `${x.name}-ku baaki illa.`, `${x.name}-க்கு பாக்கி இல்ல.`), s: x.place, mood: 'talk', acts: [{ text: 'Open', go: () => openDealer(c.app, x.id) }] };
    },
    agent(c, x) {
        const l = agentLedger(getAgents().find((k) => k.id === x.id), c.app.history || []);
        return { head: l.weOwe > 0 ? c.say(en`${inr(l.weOwe)} commission to give ${x.name}`, `${x.name}-ku ${inr(l.weOwe)} commission kudukanum`, `${x.name}-க்கு ${inr(l.weOwe)} கமிஷன் கொடுக்கணும்`) : l.heOwes > 0 ? c.say(en`${x.name} has to pay ${inr(l.heOwes)}`, `${x.name} ${inr(l.heOwes)} tharanum`, `${x.name} ${inr(l.heOwes)} தரணும்`) : c.say(en`${x.name}: all settled.`, `${x.name} kanakku mudinjadhu.`, `${x.name} கணக்கு முடிஞ்சது.`), s: x.place, mood: 'talk', acts: [{ text: 'Open', go: () => c.app.openAgentAccount?.(x.id) }] };
    },
    cash(c, x) {
        const h = holders(c.cash, billsAndAdvances(c.app), null).find((k) => k.id === x.id);
        return { head: c.say(en`${x.name} has ${inr(h?.balance)} cash`, `${x.name} kitta ${inr(h?.balance)} cash irukku`, `${x.name} கிட்ட ${inr(h?.balance)} கேஷ் இருக்கு`), mood: 'money', acts: [{ text: 'Open', go: () => openCash(c.app, { who: x.id }) }] };
    }
};
/** Every name this person may ask about: { kind, id, name, place }. */
export function peopleOf(app) {
    const out = [];
    const add = (fn) => { try { out.push(...fn()); } catch { /* one list that fails never takes the others along */ } };
    if (canSeeBills()) add(() => (app.customers || []).filter((x) => x && !x.deleted && x.name).map((x) => ({ kind: 'customer', id: x.id, name: x.name, place: x.village || '' })));
    if (can('workers') && !isAgent(app)) add(() => readWorkers().filter((w) => w && !w.deleted && w.name).map((w) => ({ kind: 'staff', id: w.id, name: w.name, place: rigById(w.rigId)?.name || '' })));
    if (canDealers()) add(() => booksNow(app).map((b) => ({ kind: 'dealer', id: b.key, name: b.name, place: b.place || '' })));
    if (agentsAllowed()) add(() => getAgents().map((a) => ({ kind: 'agent', id: a.id, name: a.name, place: a.place || '' })));
    if (isOwnerOrLocal() && can('expenses')) add(() => holders(readCash(), app.history || [], null).filter((h) => h.id !== (currentUser() || LOCAL_HOLDER).id && h.name !== 'Someone').map((h) => ({ kind: 'cash', id: h.id, name: h.name, place: '' })));
    return out;
}
/** Places with a bore of ours: [{ name, n }], each once. */
export function placesOf(app) {
    const by = new Map();
    if (canSeeBills()) for (const b of app.history || []) { const name = String(b?.custLocation || '').trim(); if (!live(b) || !name) continue; const k = sound(name.replace(/\s+/g, '')); const x = by.get(k) || { name, n: 0 }; x.n += 1; by.set(k, x); }
    return [...by.values()].sort((a, b) => b.n - a.n);
}

// ------------------------------------------------------------------ the rest
function papers(c) {
    if (!isOwnerOrLocal()) return ownerOnly(c);
    const full = paperSlideItems(c.today).filter((x) => (!c.rig || x.rigId === c.rig.id) && (!c.u.rigs?.length || c.u.rigs.some((r) => r.id === x.rigId)));
    const said = new Set(tokens(c.q).map((t) => t.s)); const only = full.filter((x) => tokens(x.paper.label).some((t) => said.has(t.s) || (t.s === 'fk' && [...said].some((w) => /^(fk|fitnes|efsi|epsi|efs)/.test(w)))));
    const all = only.length ? only : full;
    const soon = all.filter((x) => x.state !== 'ok');
    const acts = c.app.openPapers ? [{ text: 'Papers', go: () => c.app.openPapers() }] : [];
    if (!all.length) return { head: c.say('No paper dates are entered yet.', 'Papers date innum podala.', 'பேப்பர் தேதி இன்னும் போடல.'), mood: 'calm', acts };
    const x = all[0];
    return { head: soon.length ? c.say(en`${soon.length} paper${soon.length === 1 ? '' : 's'} to renew`, `${soon.length} paper renew pannanum`, `${soon.length} பேப்பர் புதுப்பிக்கணும்`) : c.say(en`Next is ${x.paper.label}, ${shortDate(x.paper.till)}`, `Adutha ${x.paper.label}, ${shortDate(x.paper.till)}`, `அடுத்தது ${x.paper.label}, ${shortDate(x.paper.till)}`), rows: all.slice(0, TOP).map((p) => ({ art: 'file-text', t: p.paper.label, s: rigById(p.rigId)?.name || '', e: shortDate(p.paper.till), tone: p.state === 'ok' ? '' : 'bad', go: () => c.app.openPapers?.({ rigId: p.rigId }) })), mood: soon.length ? 'alert' : 'happy', acts };
}
function emi(c) {
    if (!isOwnerOrLocal()) return ownerOnly(c);
    const list = payParts(c.app).filter((x) => x.key.startsWith('emi-'));
    const total = list.reduce((t, x) => t + x.amount, 0);
    return { head: total ? c.say(en`EMI to pay: ${inr(total)}`, `EMI ${inr(total)} kattanum`, `EMI ${inr(total)} கட்டணும்`) : c.say('No EMI has to be paid now.', 'Ippo EMI edhuvum kattavendiyadhu illa.', 'இப்போ EMI எதுவும் கட்ட வேண்டியது இல்ல.'), rows: list.map((x) => ({ art: x.art, t: x.name, s: x.sub, e: inr(x.amount), go: x.open })), mood: total ? 'talk' : 'happy' };
}
function panchang(c) {
    const day = c.u.period?.k === 'day' ? c.u.period.from : c.today;
    const f = dayFacts(day); const w = c.when(dayPeriod(day, c.today));
    const text = (v) => (Array.isArray(v) ? v.join(', ') : String(v || ''));
    return { head: c.say(en`Nalla Neram ${w}: ${text(f.nalla)}`, `${cap(w)} nalla neram: ${text(f.nalla)}`, `${w} நல்ல நேரம்: ${text(f.nalla)}`), rows: [{ art: 'clock', t: c.say('Rahu Kalam', 'Raagu kaalam', 'ராகு காலம்'), e: f.rahu, tone: 'bad' }, { art: 'clock', t: c.say('Yamagandam', 'Yamagandam', 'எமகண்டம்'), e: f.yama, tone: 'bad' }, f.keel ? { art: 'drill', t: c.say('Keel Nokku day', 'Keel nokku naal', 'கீழ் நோக்கு நாள்'), s: f.keel.text, tone: 'good' } : null].filter(Boolean), mood: 'talk', acts: c.app.openBookings ? [{ text: 'Calendar', go: () => c.app.openBookings({ view: 'cal' }) }] : [] };
}
function howto(c) {
    const t = matchTopics(c.q, 3);
    return t.length ? { head: c.say('This shows you how', 'Ippadi pannalaam', 'இப்படி பண்ணலாம்'), rows: t.map((x) => ({ art: artOf(x), t: x.title, s: stepsText(x), go: () => openTopic(c.app, x) })), mood: 'happy', acts: [{ text: 'Help guide', go: () => openHelp(c.app) }] } : { head: c.say('I did not find the steps for this.', 'Idhukku steps kidaikala.', 'இதுக்கு வழி கிடைக்கல.'), mood: 'sorry', acts: [{ text: 'Help guide', go: () => openHelp(c.app) }] };
}
function summary(c) {
    if (!canSeeBills()) return notGiven(c);
    const p = c.u.period && c.u.period.from <= c.today ? c.u.period : dayPeriod(c.today, c.today);
    const s = p.k === 'month' && !c.rig ? workFor({ bills: c.bills, cash: c.cash, month: p.from.slice(0, 7) }) : sums(finals(c.mine, p));
    const g = gotIn(c.pre.length ? [...c.bills, ...c.pre] : c.bills, inside(p), c.rig?.id ?? null, c.defaultRig);
    const sp = seesAllSpending() && can('expenses') ? spentIn(c, p).total : null;
    const again = (w) => `${c.rig ? `${c.rig.name} ` : ''}${c.when(p)} ${w}`;
    return { head: c.say(en`${cap(c.when(p))}: ${bores(c, s.bores)}, ${nf(s.feet)} ft`, `${cap(c.when(p))} ${bores(c, s.bores)}, ${nf(s.feet)} adi`, `${c.when(p)} ${bores(c, s.bores)}, ${nf(s.feet)} அடி`), s: c.rig?.name, rows: [
        { art: 'receipt', t: c.say('Billed', 'Bill potadhu', 'பில் போட்டது'), e: inr(s.billed), ask: again(c.say('bores', 'bore', 'போர்')) }, { art: 'hand-coins', t: c.say('Got', 'Vandhadhu', 'வந்தது'), e: inr(g), tone: g ? 'good' : '', ask: again(c.say('collection', 'vasool', 'வசூல்')) },
        ...(sp === null ? [] : [{ art: 'wallet', t: c.say('Spent', 'Selavu', 'செலவு'), e: inr(sp), ask: again(c.say('expenses', 'selavu', 'செலவு')) }, { art: 'coins', t: c.say('Got minus spent', 'Selavu pona meedhi', 'செலவு போன மீதி'), e: inr(g - sp), tone: g - sp < 0 ? 'bad' : '' }])], mood: s.bores || g ? 'happy' : 'calm' };
}
const hello = (c) => ({ head: c.say('Hello! What do you want to know?', 'Vanakkam! Enna theriyanum?', 'வணக்கம்! என்ன தெரியணும்?'), mood: 'hello', chips: true });
const thanks = (c) => ({ head: c.say('Happy to help!', 'Sandhosham! Eppo venumnaalum kelunga.', 'சந்தோஷம்! எப்போ வேணும்னாலும் கேளுங்க.'), mood: 'happy' });
const whoru = (c) => ({ head: c.say('I am Chittu. I know your DrillRig numbers.', 'Naan Chittu. Unga DrillRig kanakku ellam enakku theriyum.', 'நான் சிட்டு. உங்க DrillRig கணக்கு எல்லாம் எனக்கு தெரியும்.'), note: c.say('Ask about dues, bores, diesel, pipes, staff, profit or a person. I only read your numbers. I never save, send or delete anything.', 'Baaki, bore, diesel, pipe, staff, laabam, oruthar per: edhu venumnaalum kelunga. Naan padikka mattum seiven. Save, send, delete panna maaten.', 'பாக்கி, போர், டீசல், பைப், ஸ்டாஃப், லாபம், ஒருத்தர் பேர்: எது வேணும்னாலும் கேளுங்க. நான் படிக்க மட்டும் செய்வேன். சேவ், அனுப்புறது, அழிக்கிறது பண்ண மாட்டேன்.'), mood: 'hello', chips: true });

const ANSWERS = { due, topay, shops, salary, staff, work, operators, profit, got, spent, gst, diesel, dieselused, stock, pipes, bits, hammers, cash: cashNow, booking, depth, price, quotes, lastbill, papers, emi, agents, customers, panchang, howto, summary, person, hello, thanks, whoru };
/** What each question can use of a sentence. Anything else that was said is told ("I did not use …"), never passed over in silence. */
const DAYS = ['minDays', 'maxDays']; const AMT = ['minAmt', 'maxAmt']; const FT = ['minFeet', 'maxFeet'];
const USES = {
    due: ['period', 'rig', 'place', ...DAYS, ...AMT], shops: DAYS, salary: ['period', 'rig'], staff: ['period', 'rig'], work: ['period', 'rig', 'place', ...FT, ...AMT], operators: ['period', 'rig'], rigs: ['period', 'rigs', 'kinds'],
    profit: ['period', 'rig', ...AMT], got: ['period', 'rig', 'place', 'modes', ...AMT], spent: ['period', 'rig', 'kinds', 'modes', ...AMT], gst: ['period', 'rig', 'place'], diesel: ['rig'], dieselused: ['period', 'rig'], dieselrate: ['period', 'rig'],
    pipes: ['rig', 'pipe'], pipesused: ['period', 'rig', 'place', 'pipe'], bits: ['rig'], hammers: ['rig'], booking: ['period', 'rig', 'place'], depth: ['place'], price: ['feet', 'place'], quotes: ['period', 'rig', 'place'], lastbill: ['rig', 'place'], papers: ['rig', 'rigs'],
    customers: ['period'], topbore: ['period', 'rig', 'place', ...FT, ...AMT], topcust: ['period', 'rig', 'place'], places: ['period', 'rig'], water: ['period', 'rig', 'place', ...FT], person: ['period', 'place', 'modes'], panchang: ['period'], summary: ['period', 'rig', 'place'], enough: ['period', 'rig', 'pipe'],
    vehicles: ['rig'], meter: ['rig'], value: ['rig'], people: ['rig'], hours: ['period', 'rig'], bought: ['period', 'rig'], toolinfo: ['rig'], billcount: ['period', 'rig', 'place'], discount: ['period', 'rig', 'place'], bestmonth: ['rig', 'place'], spendmonths: ['rig'], smallbore: ['period', 'rig', 'place'], rebore: ['period', 'rig', 'place'], custin: ['place'], hire: ['period'],
    compare: ['period', 'vs', 'rig', 'place'], why: ['period', 'vs', 'rig', 'rigs', 'place'], average: ['period', 'rig', 'place']
};
const FREE = ['howto', 'hello', 'thanks', 'whoru', 'todo', 'plan', 'refer', 'support', 'company', 'team', 'approvals', 'backup', 'version', 'bin', 'booklink', 'rates', 'billno', 'open'];
const MONEY_ONLY = ['profit', 'spent', 'dieselused']; // kept by rig, not by village
/** Does "in Attur" change this answer? */
function placed(u) { return Boolean(u.places?.length) && (USES[u.id] || []).includes('place') && !['depth', 'price', 'person'].includes(u.id) && !MONEY_ONLY.includes(u.topic); }
const nameOfLimit = (k, v) => ({ minDays: `More than ${v} days`, maxDays: `Less than ${v} days`, minAmt: `Above ${inr(v)}`, maxAmt: `Below ${inr(v)}`, minFeet: `Deeper than ${v} ft`, maxFeet: `Less than ${v} ft` })[k];
const PIPE = { casing1: '7" pipe', casing2: '10" pipe', pvc5: '5" pipe' };
/** The parts of a sentence it understood, as short words: { tags: [those it used], left: [those it could not use] }. */
export function partsOf(u, today) {
    const uses = USES[u.id] || []; const tags = []; const left = [];
    if (FREE.includes(u.id)) return { tags, left };
    if (u.fixed?.length) tags.push(...u.fixed.map((x) => `${x.from} = ${x.to}`)); // a word that was spelled wrong, and how it was read
    const put = (slot, text, ok = true) => { if (text) (uses.includes(slot) && ok ? tags : left).push(text); };
    if (u.rig) put('rig', u.rig.name);
    if (u.rigs?.length) put('rigs', u.rigs.map((r) => r.name).join(', '));
    if (u.places?.length) put('place', u.places[0].name, ['depth', 'price', 'person'].includes(u.id) || placed(u));
    if (u.period) { const p = u.period; const now = p.from <= today && p.to >= today; if (uses.includes('period')) put('period', p.dates || (p.k === 'day' || p.k === 'month' ? cap(p.label.en) : p.k === 'all' ? '' : datesText(p.from, p.to < today || p.from > today ? p.to : today))); else if (!now) left.push(p.dates || p.label.en); }
    for (const [k, v] of Object.entries(u.limit || {})) put(k, nameOfLimit(k, v));
    if (u.modes?.length && !['cash', 'bank', 'due'].includes(u.id)) put('modes', u.modes.map((m) => MODE[m]).join(', '));
    if (u.kinds?.length && u.id !== 'stock') put('kinds', [...new Set(u.kinds.map((k) => k.name))].join(', '));
    if (u.pipe) put('pipe', u.pipe.split(' ').map((k) => PIPE[k]).join(', '), true);
    const said = (k) => u.ideas?.has(k); // how it was asked, when this answer does not do that
    if (said('why') && u.id !== 'why' && !(u.id === 'rigs' && u.rigs?.length === 2)) left.push('why');
    if ((said('cmp') || u.vs) && !['compare', 'rigs', 'why', 'places'].includes(u.id)) left.push('the comparison');
    if ((said('perfoot') || said('perbore')) && !['average', 'depth', 'price', 'why'].includes(u.id)) left.push(said('perfoot') ? 'for one foot' : 'for one bore');
    // "hammer life", "bit life": that is what the answer tells
    const rest = (u.rest || '').split(' ').filter((w) => w && !(['bits', 'hammers'].includes(u.id) && /^(life|lifetime|span)$/.test(w)));
    if (rest.length) left.push(...rest.slice(0, 3).map((w) => `“${w}”`));
    return { tags: [...new Set(tags)], left: [...new Set(left)] };
}
/** The answer to an understood sentence (askMath.understand). */
export function answer(app, u, q, today) {
    const c = makeCtx(app, u, today); c.q = q;
    const a = (ANSWERS[u.id] || THINK[u.id] || APP_ANSWERS[u.id])(c);
    const { tags, left } = partsOf(u, today);
    const plainTime = tags.length === 1 && u.period && ['day', 'month'].includes(u.period.k); // "today" is already in the answer
    const skipped = left.length && !a.none ? c.say(en`I did not use: ${left.join(', ')}.`, `Idha paakala: ${left.join(', ')}.`, `இதை பாக்கல: ${left.join(', ')}.`) : '';
    return { id: u.id, lang: c.lang, tags: plainTime || a.none ? [] : tags, skipped, ...a };
}

/** What people ask next after this answer: [{ text, u: the parts that change }]. The new question keeps the rest. */
export function nextAsks(app, u, a, today) {
    if (a.none || ['hello', 'thanks', 'whoru', 'howto', 'panchang', 'bank'].includes(u.id) || APP_IDS.includes(u.id)) return [];
    const out = []; const add = (text, change, id = u.id) => { if (mayAsk(app, id, change.topic ?? u.topic)) out.push({ text, u: { id, ...change } }); };
    const month = today.slice(0, 7); const last = monthPeriod(`${plusDays(`${month}-01`, -1).slice(0, 7)}`, today); const sum = ['profit', 'spent', 'got', 'work', 'dieselused'].includes(u.id);
    const big = !u.period || ['month', 'span', 'year'].includes(u.period.k);
    if (u.id === 'compare' && a.why) add('Why?', { topic: u.topic }, 'why');
    if (sum && big && u.period?.k !== 'all') { add('Against the time before', { topic: u.id, vs: null, kinds: [], modes: [], limit: {} }, 'compare'); add('Why?', { topic: u.id, vs: null, kinds: [], modes: [], limit: {} }, 'why'); }
    if (sum && (!u.period || u.period.from.slice(0, 7) === month) && u.id !== 'got') add('Last month', { period: last });
    if (u.id === 'got' && u.period?.k !== 'month') add('This month', { period: monthPeriod(month, today) });
    if (u.id === 'got' && !u.modes?.length) add('Cash and UPI', { modes: ['cash', 'upi', 'bank'], period: u.period || monthPeriod(month, today) });
    if (['work', 'spent', 'profit'].includes(u.id) && u.period?.k !== 'day') add('For a foot', { topic: u.id }, 'average');
    if (u.id === 'due') { if (!u.limit?.minDays) add('More than 90 days', { limit: { ...u.limit, minDays: 90 } }); if (!u.limit?.minAmt) add('Above ₹50,000', { limit: { ...u.limit, minAmt: 50000 } }); add('By village', { ideas: new Map([['due', 0], ['village', 1], ['best', 2]]), limit: {}, places: [] }, 'places'); }
    if (['diesel', 'pipes'].includes(u.id)) add('Enough for the next bores?', { topic: u.id }, 'enough');
    if (u.id === 'diesel') add('Diesel used this month', { period: null }, 'dieselused');
    if (u.id === 'pipes') add('Pipes used this month', { period: null }, 'pipesused');
    if (u.id === 'dieselused') add('Rate of diesel', { period: null }, 'dieselrate');
    if (u.id === 'summary') { add('What needs me today?', { period: null }, 'todo'); add('Against the time before', { topic: 'summary', vs: null }, 'compare'); }
    if (u.id === 'todo') { add('Next bookings', { period: null }, 'booking'); add('Who has to pay?', { period: null }, 'due'); }
    if (u.id === 'booking') add('Is the diesel enough?', { topic: '', period: null }, 'enough');
    if (u.id === 'enough') add('Next bookings', { period: null }, 'booking');
    if (u.id === 'staff') add('Salary to pay', { period: null }, 'salary');
    if (u.id === 'salary') add('Who came today?', { period: null, ideas: new Map() }, 'staff');
    if (u.id === 'cash') add('Spent this month', { period: null, modes: [], kinds: [] }, 'spent');
    if (u.id === 'topay') add('Cash in hand', {}, 'cash');
    if (u.id === 'average') add('Against the time before', { topic: u.topic === 'spent' || u.topic === 'profit' ? u.topic : 'rate', vs: null }, 'compare');
    if (u.id === 'lastbill') add('Bores this month', { period: null }, 'work');
    if (u.id === 'person' && u.people?.[0]?.kind === 'customer') { if (!['when', 'paid', 'got'].some((k) => u.ideas?.has(k))) add('Last payment', { ideas: new Map([['when', 0]]) }); if (!u.ideas?.has('phone')) add('Phone number', { ideas: new Map([['phone', 0]]) }); }
    if (u.id === 'person' && u.people?.[0]?.kind === 'staff') { add('Days worked', { ideas: new Map([['camein', 0]]) }); if (!u.ideas?.has('phone')) add('Phone number', { ideas: new Map([['phone', 0]]) }); }
    if (multiRig() && u.id !== 'rigs' && (USES[u.id] || []).includes('rig') && !u.rigs?.length) for (const r of visibleRigs().filter((r) => r.id !== u.rig?.id).slice(0, u.rig ? 1 : 2)) add(r.name, { rig: { id: r.id, name: r.name } });
    if (u.id === 'rigs') { const has = (k) => u.ideas?.has(k); if (!has('profit')) add('By profit', { ideas: new Map([['profit', 0], ['best', 1]]) }); if (!has('diesel')) add('By diesel', { ideas: new Map([['diesel', 0], ['best', 1]]) }); if (has('profit') || has('diesel')) add('By feet', { ideas: new Map([['feet', 0], ['best', 1]]) }); }
    return out.slice(0, 5);
}

// ------------------------------------------------------------------ what to offer
/** Name of a question on a button, and what is asked when it is tapped. All buttons are in English (owner). */
export const ASKABLE = {
    due: ['Who has to pay?', 'hand-coins'], topay: ['What do I have to pay?', 'wallet'], work: ['Bores this month', 'drill'], got: ['Money that came today', 'coins'], spent: ['Spent this month', 'receipt'], profit: ['Profit this month', 'indian-rupee'], diesel: ['Diesel left', 'fuel'], dieselused: ['Diesel used this month', 'fuel'],
    pipes: ['Pipes left', 'cylinder'], bits: ['Bit size', 'drill'], hammers: ['Hammer life', 'hammer'], cash: ['Cash in hand', 'wallet'], staff: ['Who came today?', 'hard-hat'], salary: ['Salary to pay', 'users'], booking: ['Next bookings', 'booking'], depth: ['Depth in each place', 'map-pin'], price: ['Price for 700 feet', 'indian-rupee'],
    summary: ['How is today?', 'bar-chart-3'], lastbill: ['Last bill', 'receipt'], quotes: ['Quotations open', 'file-text'], operators: ['Best operator', 'hard-hat'], rigs: ['Best rig', 'rig'], shops: ['Shop dues', 'store'], agents: ['Agent commission', 'handshake'], papers: ['Papers to renew', 'file-text'], emi: ['EMI to pay', 'landmark'], stock: ['Stock now', 'package'], gst: ['GST this month', 'file-text'], customers: ['How many customers?', 'users'], panchang: ['Nalla Neram today', 'clock'], howto: ['How to use the app', 'list-checks'], person: ['About this person', 'users'],
    compare: ['This month against last month', 'bar-chart-3'], why: ['Why is the profit more or less?', 'coins'], average: ['Average for a bore and a foot', 'ruler'], enough: ['Is the diesel and pipe enough?', 'fuel'], todo: ['What needs me today?', 'list-checks'], topbore: ['Biggest bill', 'receipt'], topcust: ['Best customer', 'users'], places: ['Work by village', 'map-pin'], water: ['Water in the bores', 'drill'], ...APP_ASKABLE, pipesused: ['Pipes used this month', 'cylinder'], dieselrate: ['Rate of diesel', 'fuel'], bank: ['Bank balance', 'landmark']
};
/** May this person ask it? */
export function mayAsk(app, id, topic = '') {
    const agent = isAgent(app);
    if (['compare', 'why', 'average'].includes(id)) return mayAsk(app, topic === 'rate' || !topic || topic === 'summary' ? (id === 'why' ? 'profit' : 'work') : topic);
    if (id === 'enough' || id === 'dieselrate') return can('stock') && !agent;
    if (id === 'pipesused') return can('stock') && canSeeBills();
    if (id === 'todo' || id === 'bank') return true;
    if (['topay', 'papers', 'emi'].includes(id)) return isOwnerOrLocal() && !(agent && id !== 'topay');
    if (id === 'profit') return isOwnerOrLocal() || can('pnl');
    if (id === 'gst') return isOwnerOrLocal() || can('reports');
    if (['diesel', 'dieselused', 'bits', 'hammers'].includes(id)) return can('stock') && !agent;
    if (['pipes', 'stock'].includes(id)) return can('stock');
    if (['staff', 'salary', 'operators'].includes(id)) return can('workers') && !agent;
    if (['cash', 'spent'].includes(id)) return can('expenses');
    if (id === 'shops') return canDealers() && dealerMoney();
    if (id === 'agents') return agentsAllowed();
    if (id === 'booking') return seesBookings();
    if (id === 'price') return can('bills');
    if (['panchang', 'howto', 'hello', 'thanks', 'whoru', 'person'].includes(id) || APP_IDS.includes(id)) return true; // the app's own subjects say it themselves
    return canSeeBills();
}
const DAYTIME = { morning: ['todo', 'booking', 'enough', 'due', 'diesel', 'staff', 'pipes', 'topay', 'cash', 'work'], day: ['due', 'work', 'got', 'diesel', 'compare', 'price', 'cash', 'pipes', 'enough', 'profit'], evening: ['summary', 'got', 'spent', 'booking', 'due', 'cash', 'compare', 'staff', 'profit'] };
/** Questions to tap: by the hour, the ones this person asks most first. */
export function offers(app, hour, asked = [], max = 6) {
    const base = DAYTIME[hour < 11 ? 'morning' : hour < 17 ? 'day' : 'evening'];
    const n = new Map();
    for (const x of asked) if (ASKABLE[x.id] && !['person', 'howto'].includes(x.id)) n.set(x.id, (n.get(x.id) || 0) + 1);
    const often = [...n].filter(([, k]) => k >= 3).sort((a, b) => b[1] - a[1]).map(([id]) => id).slice(0, 3);
    return [...new Set([...often, ...base, ...Object.keys(ASKABLE)])].filter((id) => !['howto', 'person', 'bank', 'billno', 'custin', 'open', 'about', 'cancelled'].includes(id) && mayAsk(app, id)).slice(0, max);
}

/** What it sees by itself on opening: [{ key, art, t, s, go, ask, mood }], the most pressing first. */
export function noticed(app, today) {
    const out = [];
    const add = (fn) => { try { const x = fn(); if (x) out.push(...[].concat(x)); } catch { /* the greeting still shows */ } };
    const month = today.slice(0, 7);
    if (seesBookings()) add(() => {
        const list = openList(app).filter((b) => b.date === plusDays(today, 1));
        if (!list.length) return null;
        return { key: `next|${list[0].date}`, art: 'booking', t: list.length === 1 ? `Tomorrow: ${titleOf(list[0])}` : `${list.length} bores tomorrow`, s: list.length === 1 ? lineOf(list[0], rigById(list[0].rigId)?.name) : list.map(titleOf).slice(0, 2).join(' and '), go: list.length === 1 ? () => openBooking(app, list[0].id) : () => app.openBookings?.() };
    });
    if (canSeeBills()) add(() => {
        const x = duesSummary(app.history || [], today).customers.filter((c) => c.days >= 60).sort((a, b) => b.due - a.due)[0];
        return x && { key: `due|${x.custId || x.name}|${month}`, art: 'hand-coins', t: `${x.name} has not paid for ${x.days} days`, s: inr(x.due), mood: 'worry', go: () => app.openDueCustomer?.(x) };
    });
    if (can('stock')) add(() => rigList().flatMap((r) => { const x = stockFor(app, r.id); return x.low.filter((w) => w.key !== 'casing2').slice(0, 1).map((w) => ({ key: `pipe|${r.id}|${w.key}|${month}`, art: 'cylinder', t: `${r.name ? `${r.name}: ` : ''}${w.key === 'casing1' ? '7"' : w.key === 'pvc5' ? NAME5 : ''} pipes ${w.negative ? `short by ${nf(-w.balance)} ft` : `only ${nf(w.balance)} ft left`}`.replace('  ', ' '), s: w.negative ? 'Add what you bought, or tap Adjust' : 'Buy before the next bore', mood: 'alert', go: () => (w.key === 'pvc5' ? openFivePipes : openPipeStock)(app, { rigId: r.id }) })); }).slice(0, 1));
    if (can('stock') && !isAgent(app)) add(() => {
        // Litres for a foot this month against the three months before, with enough bores in both to mean something.
        const cash = readCash(); const bills = (app.history || []).filter((b) => live(b) && isInvoice(b));
        const use = (rigId, from, to) => { const p = { from, to }; const l = cash.filter((e) => e && !e.deleted && e.type === 'diesel' && e.rigId === rigId && inside(p)(e.date)).reduce((t, e) => t + (Number(e.litres) || 0), 0); const b = bills.filter((x) => billRigId(x) === rigId && inside(p)(billDay(x))); return { l, n: b.length, ft: sums(b).feet }; };
        const back = plusDays(`${month}-01`, -1); const start = `${plusDays(`${back.slice(0, 7)}-01`, -62).slice(0, 7)}-01`;
        return visibleRigs().map((r) => { const now = use(r.id, `${month}-01`, today); const was = use(r.id, start, back); if (now.n < 4 || was.n < 6 || !now.ft || !was.ft || !now.l || !was.l) return null; const more = Math.round(((now.l / now.ft) / (was.l / was.ft) - 1) * 100); return more >= 25 && more < 300 ? { key: `diesel|${r.id}|${month}`, art: 'fuel', t: `${r.name} used ${more}% more diesel for a foot`, s: 'This month against the months before', mood: 'alert', go: () => openDieselPage(app, { rigId: r.id }) } : null; }).filter(Boolean).slice(0, 1);
    });
    return out;
}
