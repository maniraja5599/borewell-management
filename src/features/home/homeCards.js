// Cards of the Home page (owner's picks, 28 Dec 2026: A "Money first", then the look A "Calm", canvas "Home page design"):
//   cashCard     owner: cash in hand now, with me and with each manager; "Received" for cash given back
//   myCashCard   a manager: the cash with them, and how it came to that this month
//   collectCards To collect | To pay side by side, then the two oldest dues with Call
//   stockCard    stock and tools, a ring round each picture; what nobody has counted yet is not shown
// homePage.js puts them in order. Numbers only, no question sentences (owner, 19 Dec 2026).
import { el, openSheet } from '../../ui/sheet.js';
import { svg3d } from '../../ui/icons3d.js';
import { can, currentUser, isOwnerOrLocal, isViewer, rigById, visibleRigs } from '../../cloud/access.js';
import { openCash, openGiveBack } from '../cash/cashUI.js';
import { openExpenseAdd } from '../cash/expenseAdd.js';
import { cashChanged, expensePlaces, isReceiver, me, readCash, rigIdOf, upsertCash } from '../cash/expenseStore.js';
import { cashMonth, holders, LOCAL_HOLDER, markReceived, pendingHandovers } from '../cash/cashMath.js';
import { inr, monthShort, thisMonth } from '../money/moneyMath.js';
import { booksNow, canDealers, dealerMoney } from '../dealers/dealerStore.js';
import { staffToday, openStaff } from '../workers/staffPage.js';
import { readAssets, openEmiPaid } from '../units/assetUI.js';
import { unitRigs } from '../units/unitsUI.js';
import { paperSlideItems } from '../units/papersUI.js';
import { shortYmd } from '../units/unitMath.js';
import { isAgent, showsHire, hireNow } from '../hire/hireStore.js';
import { toPay as hireToPay } from '../hire/hireMath.js';
import { openHires } from '../hire/hireUI.js';
import { multiRig } from '../team/rigFilter.js';
import { stockFor, rigList } from '../stock/stockHub.js';
import { openPipeStock } from '../stock/stockUI.js';
import { NAME5 } from '../stock/pipe5.js';
import { openFivePipes } from '../stock/pipe5Page.js';
import { openDieselPage } from '../stock/dieselPage.js';
import { rigVehicles } from '../stock/dieselForm.js';
import { levelOf } from '../stock/dieselUI.js';
import { tankOf } from '../stock/dieselMath.js';
import { readTools, openTools, billOfTool } from '../tools/toolsUI.js';
import { KINDS, isKind, toolLimits } from '../tools/toolsMath.js';
import { toolFeet, lifeInfo } from '../tools/toolLife.js';
import { toolUsage, lastMm } from '../work/workMath.js';
import { todayYmd } from '../workers/workersMath.js';
import { barTone, bitPct, pctOf } from './homeMath.js';
import { emiToPay, gaveText, holderFacts } from './homePay.js';
import { loadTeam, teamNow } from '../../cloud/teamList.js';

const CASH_ROWS = 4; // people shown under "Cash in hand" before "Show N more people"
const s1 = (n, one, many = `${one}s`) => `${n.toLocaleString('en-IN')} ${n === 1 ? one : many}`;
const go = () => el('span', { class: 'hm-li-go', 'aria-hidden': 'true', text: '›' });
export const ic3 = (art, size = 28) => { const x = el('span', { class: 'hm-ic', 'aria-hidden': 'true' }); x.innerHTML = svg3d(art, size); return x; };
export const cardHead = (title, end = null) => el('div', { class: 'hm-hd' }, [el('h3', { text: title }), end]);
export const headLink = (text, onclick, label = text) => el('button', { type: 'button', class: 'hm-hd-go', 'aria-label': label, text: `${text} ›`, onclick });

// ------------------------------------------------------------------ cash
const wallet = () => { const x = el('span', { class: 'hm-cash-pic', 'aria-hidden': 'true' }); x.innerHTML = svg3d('wallet', 44); return x; };
/** First letters on the person's colour; their Google picture over it when the server knows one (it needs internet, so the letters stay below). */
function face(name, tone, photo) {
    const x = el('span', { class: `hm-cash-av is-c${tone}`, 'aria-hidden': 'true', text: name.slice(0, 2) });
    if (photo) x.append(el('img', { src: photo, alt: '', width: 34, height: 34, referrerpolicy: 'no-referrer', onerror: (e) => e.target.remove() }));
    return x;
}
/** Owner only. Null when there is no cash line yet. st.allCash: every person is shown. */
export function cashCard(app, d, st, redraw) {
    if (!isOwnerOrLocal() || !can('expenses')) return null;
    const meNow = currentUser() || LOCAL_HOLDER;
    const bills = d.pre?.length ? [...d.bills, ...d.pre] : d.bills; // advances of bookings are cash in hand too
    const hs = holders(d.cash, bills, null).filter((h) => h.balance !== 0 || h.pendingCount || h.id === meNow.id);
    if (!hs.length) return null;
    const total = hs.reduce((s, h) => s + h.balance, 0);
    const waiting = pendingHandovers(d.cash);
    const facts = holderFacts(d.cash, bills);
    const today = todayYmd();
    // A manager on each of 12 rigs: me and the most cash first, the others behind one line.
    const sorted = [...hs.filter((h) => h.id === meNow.id), ...hs.filter((h) => h.id !== meNow.id)];
    const some = hs.length > CASH_ROWS + 1 && !st.allCash ? sorted.slice(0, CASH_ROWS) : sorted;
    const rest = hs.filter((h) => !some.includes(h));
    const alone = hs.length === 1 && hs[0].id === meNow.id;
    // Pictures come with the team list, asked from the server once a session; drawn again only when one is new.
    const photos = () => new Map(teamNow().filter((p) => p.photo).map((p) => [p.id, p.photo]));
    const pic = photos();
    if (!alone && currentUser()) loadTeam().then(() => { if ([...photos()].some(([id, url]) => pic.get(id) !== url)) redraw(); }).catch(() => { /* letters stay */ });
    const tone = new Map(sorted.map((h, i) => [h.id, i % 6]));
    const plus = some.filter((h) => h.balance > 0);
    const restPlus = rest.reduce((s, h) => s + Math.max(0, h.balance), 0);
    const share = !alone && plus.length + (restPlus > 0 ? 1 : 0) > 1 ? el('div', { class: 'hm-cash-sh', 'aria-hidden': 'true' }, [
        ...plus.map((h) => el('i', { class: `is-c${tone.get(h.id)}`, style: `flex-grow:${Math.round(h.balance)}` })), restPlus > 0 ? el('i', { style: `flex-grow:${Math.round(restPlus)}` }) : null]) : null;
    const line = (h) => {
        const mine = h.id === meNow.id;
        const f = facts.get(h.id);
        const sub = mine ? '' : [multiRig() ? rigById(f?.rigId)?.name : '', gaveText(f?.gave, today)].filter(Boolean).join(', ');
        return el('button', { type: 'button', class: 'hm-cash-r', onclick: () => openCash(app, { who: h.id, rigId: f?.rigId || null }) }, [
            face(mine ? 'Me' : h.name, tone.get(h.id), pic.get(h.id)),
            el('span', { class: 'hm-cash-n' }, [el('span', { text: mine ? 'Me' : h.name }), sub ? el('small', { text: sub }) : null]),
            el('strong', { class: h.balance < 0 ? 'is-red' : '', text: inr(h.balance) }), go()
        ]);
    };
    const took = (e) => { if (upsertCash(app, markReceived(e, me()))) { app.showToast?.(`${inr(e.amount)} from ${e.holderName || 'them'} received`); cashChanged(); } };
    return el('section', { class: 'hm-card hm-cash', 'aria-label': 'Cash in hand' }, [
        // With names below, the total is only a number: a name opens that person's cash.
        el(alone ? 'button' : 'div', { ...(alone ? { type: 'button', onclick: () => openCash(app, { who: meNow.id, rigId: facts.get(meNow.id)?.rigId || null }) } : {}), class: 'hm-cash-top' }, [el('small', { text: 'Cash in hand now' }), el('strong', { class: total < 0 ? 'is-red' : '', text: inr(total) })]), wallet(), share,
        ...(alone ? [] : some.map(line)),
        rest.length ? el('button', { type: 'button', class: 'hm-cash-r is-more', onclick: () => { st.allCash = true; redraw(); } }, [
            el('span', { class: 'hm-cash-n', text: `Show ${rest.length} more people` }), el('strong', { text: inr(rest.reduce((s, h) => s + h.balance, 0)) }), go()
        ]) : null,
        waiting.length ? el('div', { class: 'hm-cash-wait' }, [
            el('span', { text: waiting.length === 1 ? `${waiting[0].holderName || 'Someone'} gave you ${inr(waiting[0].amount)}` : `${waiting.length} people gave you ${inr(waiting.reduce((t, e) => t + (Number(e.amount) || 0), 0))}` }),
            el('button', { type: 'button', text: waiting.length === 1 ? 'Received' : 'See them', onclick: () => (waiting.length === 1 ? took(waiting[0]) : openCash(app)) })
        ]) : null
    ]);
}

/** A manager (or office person without the company's cash): the cash in their own hand. */
export function myCashCard(app, d) {
    if (isReceiver() || isViewer() || !can('expenses')) return null;
    const c = cashMonth(d.cash, d.pre?.length ? [...d.bills, ...d.pre] : d.bills, me().id, thisMonth());
    const line = (text, v, sign) => (v ? el('div', { class: 'hm-cash-l' }, [el('span', { text }), el('b', { text: `${(v < 0) === (sign === '+') ? '−' : '+'} ${inr(Math.abs(v))}` })]) : null);
    return el('section', { class: 'hm-card hm-cash', 'aria-label': 'Cash with me' }, [
        el('button', { type: 'button', class: 'hm-cash-top', onclick: () => openCash(app) }, [el('small', { text: 'Cash with me' }), el('strong', { class: c.balance < 0 ? 'is-red' : '', text: inr(c.balance) })]), wallet(),
        line(`Left from before ${monthShort(thisMonth())}`, c.before, '+'),
        line('Got from customers', c.customers, '+'),
        line(c.fromOwner ? 'Got from the owner' : 'Cash given to me', c.given, '+'),
        line('Put right by the owner', c.fixed, '+'),
        line('Spent', c.spent, '-'),
        line('Given to the owner', c.back, '-'),
        c.pendingCount ? el('div', { class: 'hm-cash-wait' }, [el('span', { text: `${inr(c.pending)} given to the owner, not marked received yet` })]) : null,
        el('div', { class: 'hm-cash-b' }, [
            el('button', { type: 'button', text: '+ Expense', onclick: () => openExpenseAdd(app) }),
            el('button', { type: 'button', class: 'is-line', text: 'Give to owner', onclick: () => openGiveBack(app, { rigId: rigIdOf(expensePlaces().start) }) })
        ])
    ]);
}

// ------------------------------------------------------------------ to collect, to pay
/** What the business has to pay: [{ key, art, name, sub, amount, open }], only the parts with money in them. Owner only. */
export function payParts(app) {
    if (!isOwnerOrLocal()) return [];
    const parts = [];
    if (showsHire(app)) { const t = hireToPay(hireNow(app)); parts.push({ key: 'hire', word: 'rigs', art: 'rig', name: 'Rigs I hire', sub: s1(t.rigs, 'rig'), amount: t.total, open: () => openHires(app) }); }
    if (canDealers() && dealerMoney() && app.openDealers) {
        const due = booksNow(app).filter((b) => b.due > 0);
        parts.push({ key: 'shops', word: 'shops', art: 'store', name: 'Shops', sub: s1(due.length, 'shop'), amount: due.reduce((t, b) => t + b.due, 0), open: () => app.openDealers() });
    }
    if (can('workers')) { const t = staffToday(); parts.push({ key: 'staff', word: 'salary', art: 'users', name: 'Staff salary', sub: s1(t.toPayN, 'person', 'people'), amount: t.toPay, open: () => openStaff(app) }); }
    if (!isAgent(app)) {
        const rigs = unitRigs();
        for (const x of emiToPay(readAssets(), rigs.map((r) => r.id), todayYmd())) {
            parts.push({ key: `emi-${x.rigId}`, word: 'EMI', art: 'landmark', name: `EMI${rigs.length > 1 ? `, ${rigs.find((r) => r.id === x.rigId)?.name || 'Rig'}` : ''}`, sub: [x.bank, x.months > 1 ? `${x.months} months` : 'this month'].filter(Boolean).join(', '), amount: x.amount, open: () => openEmiPaid(app, x.rigId) });
        }
    }
    return parts.filter((p) => p.amount > 0).map((p) => ({ ...p, amount: Math.round(p.amount) }));
}

export function openPay(app, parts = payParts(app)) {
    const sh = openSheet({ title: 'To pay', sub: 'Shops, salary, EMI', ic: 'wallet' });
    const total = parts.reduce((t, p) => t + p.amount, 0);
    sh.body.replaceChildren(
        el('div', { class: 'hm-card' }, [el('small', { class: 'hm-lbl', text: 'Total to pay' }), el('strong', { class: 'hm-big is-amber', text: inr(total) })]),
        parts.length ? el('div', { class: 'hm-card hm-list hm-pays' }, parts.map((p) => el('button', { type: 'button', class: 'hm-li', id: `hmPay-${p.key}`, onclick: () => { sh.close(); p.open(); } }, [
            ic3(p.art), el('span', { class: 'hm-li-tx' }, [el('span', { class: 'hm-li-top' }, [el('strong', { text: p.name }), el('b', { text: inr(p.amount) })]), el('small', { text: p.sub })]), go()
        ]))) : el('p', { class: 'hm-empty', text: 'Nothing to pay now. What you buy to pay later, salary and EMI show here.' }));
}

/** Two boxes for the owner, one for the others; then the two oldest dues. */
export function collectCards(app, dues, { dueRow, openDues }) {
    const box = (label, amount, sub, cls, onclick, id) => el('button', { type: 'button', class: `hm-due ${cls}`, id, onclick }, [ic3(cls === 'is-in' ? 'hand-coins' : 'store', 34), el('small', { text: label }), el('strong', { class: amount ? '' : 'is-none', text: inr(amount) }), el('span', { text: `${sub} ›` })]);
    const collect = box('To collect', dues.total, dues.count ? `${s1(dues.count, 'customer')}${dues.over90 ? `, ${dues.over90} over 90 days` : ''}` : 'All paid', 'is-in', () => openDues(dues), 'hmCollect');
    let second = null;
    if (isOwnerOrLocal()) {
        const parts = payParts(app);
        const words = [...new Set(parts.map((p) => p.word))].join(', ');
        second = box('To pay', parts.reduce((t, p) => t + p.amount, 0), words ? words[0].toUpperCase() + words.slice(1) : 'Nothing now', 'is-out', () => openPay(app, parts), 'hmPay');
    }
    return [
        el('div', { class: `hm-two${second ? '' : ' is-one'}` }, [collect, second]),
        dues.count ? el('section', { class: 'hm-card hm-olds', 'aria-label': 'Oldest dues' }, [cardHead('Oldest dues', dues.count > 2 ? headLink('See all', () => openDues(dues), 'See all who owe') : null), ...dues.customers.slice(0, 2).map((x) => dueRow(x))]) : null
    ];
}

// ------------------------------------------------------------------ stock and tools
/** What is left, over every rig this person sees; the lowest one is named. Only things somebody has counted. */
export function stockTiles(app) {
    const n = { pvc5: NAME5, casing1: app.getCasing1ShortName?.() || '7"', casing2: app.getCasing2ShortName?.() || '10"' };
    const rigs = rigList();
    const per = rigs.map((r) => ({ r, x: stockFor(app, r.id) }));
    const rn = (id) => (rigs.length > 1 && rigById(id)?.name) || ''; // which rig a number is about
    const out = [];
    const agent = isAgent(app);
    if (!agent) {
        let litres = 0; let worst = null;
        const memo = {};
        for (const { r, x } of per) {
            litres += x.d.litres || 0;
            for (const v of rigVehicles(r.id)) {
                if (!tankOf(v)) continue;
                let lv = null;
                try { lv = levelOf(app, v, memo); } catch { lv = null; }
                if (lv && lv.pct !== null && (!worst || lv.pct < worst.pct)) worst = { pct: lv.pct, rigId: r.id, low: lv.state === 'low' };
            }
        }
        const open = () => openDieselPage(app, { rigId: worst?.rigId ?? rigs[0]?.id ?? null });
        if (worst) out.push({ art: 'fuel', name: 'Diesel tank', value: `${worst.pct}%`, sub: rn(worst.rigId), pct: worst.pct, low: worst.low, open });
        else if (litres > 0) out.push({ art: 'fuel', name: `Diesel, ${monthShort(thisMonth())}`, value: `${Math.round(litres).toLocaleString('en-IN')} L`, open });
    }
    for (const key of ['pvc5', 'casing1', 'casing2']) {
        const on = per.filter(({ x }) => (key === 'pvc5' ? x.s.pvc5?.tracking : x.s.tracking));
        if (!on.length) continue;
        const bal = per.reduce((t, { x }) => t + (x.s[key]?.balance || 0), 0);
        const inn = per.reduce((t, { x }) => t + (x.s[key]?.in || 0), 0);
        const lows = per.filter(({ x }) => x.low.some((w) => w.key === key)).sort((p, q) => p.x.s[key].balance - q.x.s[key].balance);
        out.push({
            art: 'cylinder', name: `Pipes ${n[key]}`, value: bal < 0 ? `short ${(-bal).toLocaleString('en-IN')} ft` : s1(Math.floor(bal / (per[0]?.x.st.pipeFt || 20)), 'pipe'),
            sub: lows.length > 1 ? `low on ${lows.length} rigs` : !lows.length ? '' : rn(lows[0].r.id) ? `low on ${rn(lows[0].r.id)}` : bal < 0 ? '' : 'low', pct: pctOf(Math.max(0, bal), inn), low: lows.length > 0 || bal < 0,
            open: () => (key === 'pvc5' ? openFivePipes : openPipeStock)(app, { rigId: lows[0]?.r.id ?? rigs[0]?.id })
        });
    }
    if (agent) return out; // no diesel, bits or hammers of their own
    const ids = new Set(visibleRigs().map((r) => r.id));
    const tools = readTools();
    const mine = tools.filter((t) => t && !t.deleted && (t.status || 'active') === 'active' && (!multiRig() || t.rigId === 'local' || ids.has(t.rigId)));
    const lim = toolLimits(app.brand);
    const bits = mine.filter((t) => t.tool === 'bit');
    if (bits.length) {
        const usage = toolUsage(app.history || []);
        const wb = bits.map((t) => ({ t, mm: lastMm(t, usage) })).filter((x) => x.mm !== null).sort((p, q) => p.mm - q.mm)[0];
        out.push({ art: 'drill', name: 'Bit', value: wb ? `${wb.mm} mm` : `${bits.length} in use`, sub: wb ? rn(wb.t.rigId) : '', pct: wb ? bitPct(wb.mm, lim.newBitMm, lim.bitWarnMm) : null, low: Boolean(wb) && wb.mm <= lim.bitWarnMm, open: () => openTools(app, { rigId: wb?.t.rigId ?? bits[0].rigId, kind: 'bit' }) });
    }
    // the hammer and the OB hammer, each with its own feet (30 Dec 2026)
    const feet = mine.some((t) => t.tool === 'hammer') ? toolFeet(tools, app.history || [], { sameRig: billOfTool }) : {};
    for (const k of ['hammer', 'ob']) {
        const hams = mine.filter((t) => isKind(t, k));
        if (!hams.length) continue;
        const wh = hams.map((t) => ({ t, i: lifeInfo(t, tools, feet, lim) })).sort((p, q) => q.i.pct - p.i.pct)[0];
        out.push({ art: KINDS[k].art, name: `${KINDS[k].name} left`, value: `${wh.i.left.toLocaleString('en-IN')} ft`, sub: rn(wh.t.rigId), pct: Math.max(0, 100 - wh.i.pct), low: wh.i.warn, open: () => openTools(app, { rigId: wh.t.rigId, kind: k }) });
    }
    const paper = paperSlideItems()[0];
    if (paper) out.push({ art: 'file-text', name: paper.paper.label, value: shortYmd(paper.paper.till, paper.paper.till.slice(0, 4) !== todayYmd().slice(0, 4) && paper.state === 'expired'), sub: rn(paper.rigId), low: paper.state !== 'ok', open: () => app.openPapers?.() });
    return out;
}

/** The picture with a ring round it: how much is left. No ring line for a thing without a "full" (litres of the month, a paper). */
function ring(t) {
    const x = ic3(t.art, 28);
    x.className = 'hm-ring';
    const line = (cls, dash = '') => `<circle class="${cls}" cx="29" cy="29" r="26" fill="none" stroke-width="5"${dash}/>`;
    const has = t.pct !== null && t.pct !== undefined;
    x.insertAdjacentHTML('afterbegin', `<svg class="hm-ring-l" viewBox="0 0 58 58">${line('is-bg')}${has ? line(t.low ? 'is-red' : barTone(t.pct), ` pathLength="100" stroke-dasharray="${Math.min(100, Math.max(3, t.pct))} 100" stroke-linecap="round" transform="rotate(-90 29 29)"`) : ''}</svg>`);
    return x;
}

export function stockCard(app) {
    if (!can('stock')) return null;
    const tiles = stockTiles(app);
    return el('section', { class: 'hm-card hm-stock', 'aria-label': 'Stock and tools' }, [
        cardHead(isAgent(app) ? 'My pipes' : 'Stock and tools', app.openStock ? headLink('All', () => app.openStock(), 'All stock') : null),
        tiles.length ? el('div', { class: `hm-st${tiles.length === 4 ? ' is-4' : ''}` }, tiles.map((t) => el('button', { type: 'button', class: `hm-st-b${t.low ? ' is-low' : ''}`, onclick: t.open }, [
            ring(t), el('b', { text: t.value }), el('small', { text: t.name }), t.sub ? el('small', { class: 'hm-st-sub', text: t.sub }) : null
        ]))) : el('p', { class: 'hm-empty', text: isAgent(app) ? 'Count your pipes once. Each bill takes its pipe from here.' : 'Count your pipes, diesel and bits once. They show here, and you are told when one is low.' })
    ]);
}
