// Home = the Dashboard tab (owner 19 Dec 2026, canvas "Dashboard options").
// v3 (owner 19 Dec 2026: "no question sentences, numbers only; B list with A's bars; compact"):
//   • N2 bar: the most important reminder; "+N more" opens Notifications.
//   • Today: feet, got, spent (owner, 22 Dec 2026, Home A: "something new to see every time").
//     Spent = Diesel, Staff, Other; under it today's wages from the attendance, which are earned and not
//     money out yet, so they are never added to Spent (owner, 22 Dec 2026).
//   • Chart card, ◀ Month ▶, 6 months, tap a bar = that month: Money (Got / Spent, Balance next to the
//     month before, Billed · Got · Spent) · Feet · Depth (average by place, from own bills).
//     Others with Reports see Got only.
//   • To collect (all bills) with the two oldest dues and Call; tap = who owes and how old.
//   • Cash in hand (owner, 20 Dec 2026): company cash now, with whom (me, each manager); tap a name =
//     Expenses with only their lines; hand-overs waiting for "Received ✓".
//   • Stock & tools (with "stock"): Diesel tank bar, casing pipes left, bits (size), hammer (feet left).
//   • Refer line: the friend closest to the money.  • Big + New Bill.  • Full report (dashboard.html).
// A brand-new user never lands here: the app opens on Home only after the first bill is saved, and
// only when no bill is being typed (owner: a first user must not be confused).
import { el, btn, openSheet } from '../../ui/sheet.js';
import { readWorkers } from '../workers/workersUI.js';
import { readAttendance } from '../workers/attendanceUI.js';
import { daySummary, isActive } from '../workers/attendanceMath.js';
import { can, isOwnerOrLocal, onAccessChange, visibleRigs, currentUser, rigById, isViewer, seesAllSpending } from '../../cloud/access.js';
import { readCash, openCash } from '../cash/cashUI.js';
import { openExpenseAdd } from '../cash/expenseAdd.js';
import { holders, pendingHandovers, LOCAL_HOLDER } from '../cash/cashMath.js';
import { URGENT_RE } from '../reminders/headerAlerts.js';
import { shownIds } from '../reminders/remindersBox.js';
import { moneyFor, profitSum, thisMonth, addMonths, monthShort, monthLong, inr } from '../money/moneyMath.js';
import { hasFirstBill, duesSummary, workFor, todayFor, chartMonths, depthByPlace, shortInr, balanceOf, pctOf, bitPct, barTone } from './homeMath.js';
import { isAgent, showsHire } from '../hire/hireStore.js';
import { payRigsCard, profitCard } from '../hire/agentHome.js';
import { svg3d } from '../../ui/icons3d.js';
import { billOf, subOf } from '../onboarding/finishBill.js';
import { viewOnlyLine } from '../../ui/viewOnly.js';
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
import { toolLimits } from '../tools/toolsMath.js';
import { toolFeet, lifeInfo } from '../tools/toolLife.js';
import { toolUsage, lastMm } from '../work/workMath.js';
import { cachedRewards, inr as rupees, loadRewards, needOf, nextFriend, waitDays } from '../team/rewardsStore.js';
import { canRefer, remindText } from '../team/referPage.js';
import { nextBoresCard } from '../bookings/bookingUI.js';
import { advanceMoney } from '../bookings/bookingStore.js';

export const HOME_OFF_KEY = 'drillrig_home_start_off'; // tests only: keep New Bill as the start screen
const ymd = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const CASH_ROWS = 4; // people shown under "Cash in hand" before "Show N more people"

export const canSeeHome = () => can('reports') || isOwnerOrLocal();

/** Open on Home when the app starts? After the first bill, with Reports, and no bill half typed. */
export function shouldStartHome(app) {
    try { if (localStorage.getItem(HOME_OFF_KEY) === '1') return false; } catch { /* ignore */ }
    if (!app || !canSeeHome() || !hasFirstBill(app.history)) return false;
    const st = app.state || {};
    if (app.loadedHistoryBillId) return false;
    if (app.isBillFormInProgress ? app.isBillFormInProgress() : (String(st.custName || '').trim() || Number(st.totalDepth) > 0)) return false; // a bill is being typed
    return true;
}

const LAST_TAB = 'drillrig_last_tab'; // this window only
function cameBackTo() {
    try { return performance.getEntriesByType('navigation')[0]?.type === 'back_forward' ? sessionStorage.getItem(LAST_TAB) : null; } catch { return null; }
}

export function initHome(app) {
    if (typeof document === 'undefined' || !app) return;
    const panel = document.getElementById('tab-home');
    if (!panel) return;
    const st = { month: thisMonth(), view: 'money' };

    const data = () => ({ bills: app.history || [], pre: advanceMoney(app), cash: readCash(), tools: readTools() });

    // N2: the same reminders the 🔔 counts, most urgent (red) first; set-up to-dos last.
    function noticeBar() {
        let cards = [];
        try { cards = shownIds().map((id) => document.getElementById(id)).filter(Boolean).map((c) => ({ el: c, text: (c.textContent || '').replace(/\s+/g, ' ') })); } catch { cards = []; }
        if (!cards.length) return null;
        cards.forEach((c) => { c.urgent = URGENT_RE.test(c.text); });
        const top = cards.find((c) => c.urgent) || cards[0];
        const txt = (top.el.querySelector('.sh-bc-tx, strong')?.textContent || top.text).replace(/\s+/g, ' ').replace(/Open ›|›/g, '').trim();
        const more = cards.length - 1;
        return el('div', { class: `hm-note ${top.urgent ? 'is-red' : 'is-amber'}` }, [
            el('button', { type: 'button', class: 'hm-note-tx', text: txt, onclick: () => top.el.click() }),
            el('button', { type: 'button', class: 'hm-note-more', text: more ? `+${more} more ›` : 'Open ›', onclick: () => app.openNotifications?.() })
        ]);
    }

    const ic3 = (art) => { const x = el('span', { class: 'hm-ic', 'aria-hidden': 'true' }); x.innerHTML = svg3d(art, 28); return x; };
    const bar = (pct, tone) => (pct === null ? null : el('i', { class: `hm-bar ${tone || ''}` }, [el('b', { style: `width:${Math.max(3, pct)}%` })]));
    // One list row: 3D picture · name + small line + bar · value on the right.
    const row = ({ art, name, sub, value, valueCls = '', pct = null, tone = '', onclick, cls = '' }) => el(onclick ? 'button' : 'div', { type: onclick ? 'button' : undefined, class: `hm-li ${cls}`, onclick }, [
        art ? ic3(art) : null,
        el('span', { class: 'hm-li-tx' }, [
            el('span', { class: 'hm-li-top' }, [el('strong', { text: name }), el('b', { class: valueCls, text: value })]),
            sub ? el('small', { text: sub }) : null,
            bar(pct, tone)
        ]),
        el('span', { class: 'hm-li-go', 'aria-hidden': 'true', text: onclick ? '›' : '' })
    ]);

    // Stock & tools of every rig this person can see, the most worn thing first.
    function stockRows() {
        const n = { pvc5: NAME5, casing1: app.getCasing1ShortName?.() || '7"', casing2: app.getCasing2ShortName?.() || '10"' };
        const rigs = rigList();
        const per = rigs.map((r) => ({ r, x: stockFor(app, r.id) }));
        const rn = (id) => (rigs.length > 1 && rigById(id)?.name) || ''; // which rig a number is about
        const out = [];
        // Diesel: lowest known tank, money of this month
        let litres = 0; let amount = 0; let worst = null;
        const memo = {};
        for (const { r, x } of per) {
            litres += x.d.litres || 0; amount += x.d.amount || 0;
            for (const v of rigVehicles(r.id)) {
                if (!tankOf(v)) continue;
                let lv = null;
                try { lv = levelOf(app, v, memo); } catch { lv = null; }
                if (lv && lv.pct !== null && (!worst || lv.pct < worst.pct)) worst = { pct: lv.pct, rigId: r.id, low: lv.state === 'low' };
            }
        }
        out.push(row({
            art: 'fuel', name: 'Diesel', value: worst ? `Tank ${worst.pct}%` : `${Math.round(litres).toLocaleString('en-IN')} L`, valueCls: worst?.low ? 'is-red' : '',
            sub: `${worst && rn(worst.rigId) ? `${rn(worst.rigId)} is the lowest · ` : ''}${monthShort(thisMonth())}: ${Math.round(litres).toLocaleString('en-IN')} L · ${inr(amount)}`,
            pct: worst ? worst.pct : null, tone: worst ? (worst.low ? 'is-red' : barTone(worst.pct)) : '',
            onclick: () => openDieselPage(app, { rigId: worst?.rigId ?? rigs[0]?.id ?? null })
        }));
        // Casing pipes: pipes left of what came in
        for (const key of [...(per.some(({ x }) => x.s.pvc5) ? ['pvc5'] : []), 'casing1', 'casing2']) {
            const tracking = per.some(({ x }) => (key === 'pvc5' ? x.s.pvc5.tracking : x.s.tracking));
            const bal = per.reduce((t, { x }) => t + (x.s[key].balance || 0), 0);
            const inn = per.reduce((t, { x }) => t + (x.s[key].in || 0), 0);
            const pipeFt = per[0]?.x.st.pipeFt || 20;
            const lows = per.filter(({ x }) => x.low.some((w) => w.key === key)).sort((p, q) => p.x.s[key].balance - q.x.s[key].balance);
            const lowAt = lows[0];
            const pipes = Math.floor(Math.max(0, bal) / pipeFt);
            const pct = tracking ? pctOf(Math.max(0, bal), inn) : null;
            out.push(row({
                art: 'cylinder', name: `Pipes ${n[key]}`, value: tracking ? `${pipes} pipe${pipes === 1 ? '' : 's'}` : '—', valueCls: lowAt ? 'is-red' : '',
                sub: !tracking ? 'Tap to count the pipes' : `${bal < 0 ? `short by ${(-bal).toLocaleString('en-IN')} ft` : `${bal.toLocaleString('en-IN')} ft left`}${lowAt ? ` · low${rn(lowAt.r.id) ? ` on ${lows.length > 1 ? `${lows.length} rigs` : rn(lowAt.r.id)}` : ''}` : ''}`,
                pct, tone: lowAt ? 'is-red' : barTone(pct),
                onclick: () => (key === 'pvc5' ? openFivePipes : openPipeStock)(app, { rigId: lowAt?.r.id ?? rigs[0]?.id })
            }));
        }
        if (isAgent(app)) return out.slice(1); // no diesel, bits or hammers of his own
        // Bits (size) and hammers (feet)
        const ids = new Set(visibleRigs().map((r) => r.id));
        const tools = readTools();
        const mine = tools.filter((t) => t && !t.deleted && (t.status || 'active') === 'active' && (!multiRig() || t.rigId === 'local' || ids.has(t.rigId)));
        const lim = toolLimits(app.brand);
        const bits = mine.filter((t) => t.tool === 'bit');
        const usage = toolUsage(app.history || []);
        const withMm = bits.map((t) => ({ t, mm: lastMm(t, usage) })).filter((x) => x.mm !== null).sort((p, q) => p.mm - q.mm);
        const wb = withMm[0];
        const bp = wb ? bitPct(wb.mm, lim.newBitMm, lim.bitWarnMm) : null;
        const bitWarn = wb && wb.mm <= lim.bitWarnMm;
        out.push(row({
            art: 'drill', name: 'Bits', value: `${bits.length} in use`, valueCls: bitWarn ? 'is-red' : '',
            sub: !bits.length ? 'No bit in use · tap to add' : wb ? `${rn(wb.t.rigId) ? `${rn(wb.t.rigId)}: smallest` : 'Smallest'} ${wb.mm} mm · warn at ${lim.bitWarnMm} mm` : 'Size not written yet',
            pct: bp, tone: bitWarn ? 'is-red' : barTone(bp),
            onclick: () => openTools(app, { rigId: wb?.t.rigId ?? bits[0]?.rigId, kind: 'bit' })
        }));
        const hams = mine.filter((t) => t.tool === 'hammer');
        const feet = toolFeet(tools, app.history || [], { sameRig: billOfTool });
        const wh = hams.map((t) => ({ t, i: lifeInfo(t, tools, feet, lim) })).sort((p, q) => q.i.pct - p.i.pct)[0];
        const hp = wh ? Math.max(0, 100 - wh.i.pct) : null;
        out.push(row({
            art: 'hammer', name: 'Hammer', value: wh ? `${wh.i.left.toLocaleString('en-IN')} ft left` : `${hams.length} in use`, valueCls: wh?.i.warn ? 'is-red' : '',
            sub: wh ? `${rn(wh.t.rigId) ? `${rn(wh.t.rigId)}: ran` : 'Ran'} ${wh.i.used.toLocaleString('en-IN')} of ${wh.i.life.toLocaleString('en-IN')} ft${hams.length > 1 ? ` · ${hams.length} in use` : ''}` : 'No hammer in use · tap to add',
            pct: hp, tone: wh?.i.warn ? 'is-red' : barTone(hp),
            onclick: () => openTools(app, { rigId: wh?.t.rigId ?? hams[0]?.rigId, kind: 'hammer' })
        }));
        return out;
    }

    /** Cash in hand now: everyone holding company cash (owner only). Null when there is no cash yet. */
    function cashCard(d) {
        if (!isOwnerOrLocal() || !can('expenses')) return null;
        const meNow = currentUser() || LOCAL_HOLDER;
        const hs = holders(d.cash, d.bills, null).filter((h) => h.balance !== 0 || h.pendingCount || h.id === meNow.id);
        if (!hs.length) return null;
        const total = hs.reduce((s, h) => s + h.balance, 0);
        const waiting = pendingHandovers(d.cash);
        // A manager on each of 12 rigs: me and the most cash first, the others behind one line.
        const some = hs.length > CASH_ROWS + 1 && !st.allCash ? [...hs.filter((h) => h.id === meNow.id), ...hs.filter((h) => h.id !== meNow.id)].slice(0, CASH_ROWS) : hs;
        const rest = hs.filter((h) => !some.includes(h));
        return el('div', { class: 'hm-card hm-cash' }, [
            el('div', { class: 'hm-cash-top' }, [el('small', { class: 'hm-lbl', text: 'Cash in hand · now' }), el('strong', { class: total < 0 ? 'is-red' : '', text: inr(total) })]),
            ...some.map((h) => el('button', { type: 'button', class: 'hm-cash-r', onclick: () => openCash(app, { who: h.id }) }, [
                el('span', { class: 'hm-cash-av', 'aria-hidden': 'true', text: (h.id === meNow.id ? 'Me' : h.name).slice(0, 2).toUpperCase() }),
                el('span', { class: 'hm-cash-n', text: h.id === meNow.id ? 'Me (owner)' : h.name }),
                el('strong', { class: h.balance < 0 ? 'is-red' : '', text: inr(h.balance) }),
                el('span', { class: 'hm-li-go', 'aria-hidden': 'true', text: '›' })
            ])),
            rest.length ? el('button', { type: 'button', class: 'hm-cash-r is-more', onclick: () => { st.allCash = true; render(); } }, [
                el('span', { class: 'hm-cash-n', text: `Show ${rest.length} more people` }), el('strong', { text: inr(rest.reduce((s, h) => s + h.balance, 0)) }), el('span', { class: 'hm-li-go', 'aria-hidden': 'true', text: '›' })
            ]) : null,
            waiting.length ? el('button', { type: 'button', class: 'hm-cash-wait', onclick: () => openCash(app) }, [
                el('span', { text: waiting.length === 1 ? `${waiting[0].holderName || 'Someone'} gave back ${inr(waiting[0].amount)}` : `${waiting.length} cash hand-overs waiting` }),
                el('strong', { text: 'Tick Received ✓ ›' })
            ]) : null
        ]);
    }

    function todayCard(d, owner) {
        const t = todayFor({ ...d, day: ymd() });
        const box = (v, l) => el('span', {}, [el('strong', { text: v }), el('small', { text: l })]);
        const staff = owner ? readWorkers().filter(isActive) : [];
        const day = staff.length ? daySummary(staff, readAttendance(), ymd()) : null;
        const atWork = day ? day.present + day.half : 0;
        const wages = atWork && day.wages > 0 ? day.wages : 0;
        const none = !t.bores && !t.got && !(owner && t.spent) && !wages;
        const line = (text, amount, note) => el('div', {}, [el('span', {}, [text, note ? el('small', { text: note }) : null]), el('strong', { text: inr(amount) })]);
        const rows = !owner ? [] : [
            ...(t.spent ? [['Diesel', t.split.diesel], ['Staff', t.split.staff, 'Wages and advances given'], ['Other', t.split.other]].filter((x) => x[1]).map((x) => line(...x)) : []),
            wages ? line('Staff wages for today', wages, `${atWork} at work · not in Spent until you pay`) : null
        ].filter(Boolean);
        return el('div', { class: 'hm-card hm-today' }, [
            el('small', { class: 'hm-lbl', text: 'Today' }),
            none ? el('p', { class: 'hm-empty', text: 'Nothing entered yet today.' }) : el('div', { class: 'hm-t3' }, [
                box(`${t.feet.toLocaleString('en-IN')} ft`, `${t.bores} bore${t.bores === 1 ? '' : 's'}`), box(inr(t.got), 'Got'), owner ? box(inr(t.spent), 'Spent') : null]),
            rows.length ? el('div', { class: 'hm-split' }, rows) : null,
            can('expenses') && !isViewer() ? btn('Add expense', { kind: 'soft', ic: 'plus', cls: 'tt-wide', onclick: () => openExpenseAdd(app) }) : null
        ]);
    }

    const setMonth = (m) => { st.month = m; render(); };
    /** 6 months of bars; every month is a button (its numbers are read out), the chosen one is bold. */
    function bars(months, series, label, valueOf) {
        const max = Math.max(1, ...months.flatMap((m) => series.map((x) => x.of(m))));
        return el('div', { class: 'hm-ch' }, months.map((m) => {
            const on = m === st.month;
            return el('button', { type: 'button', class: `hm-ch-m${on ? ' is-on' : ''}`, 'aria-pressed': String(on), 'aria-label': `${monthLong(m)}: ${label(m)}`, onclick: () => setMonth(m) }, [
                el('span', { class: 'hm-ch-b', 'aria-hidden': 'true' }, [
                    on ? el('em', { text: valueOf(m) }) : null,
                    ...series.map((x) => { const v = Math.max(0, x.of(m)); return el('i', { class: x.cls, style: `height:${v ? Math.max(2, (v / max) * 84).toFixed(1) : 0}%` }); })
                ]),
                el('small', { 'aria-hidden': 'true', text: monthShort(m) })
            ]);
        }));
    }
    const diff = (now, was, prev, show) => el('span', { class: `hm-diff${now > was ? ' is-green' : ''}`, text: now === was ? `Same as ${monthShort(prev)}` : `${show(Math.abs(now - was))} ${now > was ? 'more' : 'less'} than ${monthShort(prev)}` });

    function chartCard(d, owner) {
        const now = thisMonth();
        const atNow = st.month >= now;
        const prev = addMonths(st.month, -1);
        const months = chartMonths(st.month, now);
        const memo = new Map();
        const of = (m) => { if (!memo.has(m)) memo.set(m, { ...moneyFor({ ...d, month: m }), work: workFor({ ...d, month: m }) }); return memo.get(m); };
        const m = of(st.month);
        const w = m.work;
        const tab = (k, text) => el('button', { type: 'button', 'aria-pressed': String(st.view === k), class: st.view === k ? 'is-on' : '', text, onclick: () => { st.view = k; render(); } });
        const monthBar = el('div', { class: 'hm-month' }, [
            el('button', { type: 'button', class: 'hm-arrow', 'aria-label': 'Month before', text: '◀', onclick: () => setMonth(prev) }),
            el('strong', { text: monthLong(st.month) }),
            el('button', { type: 'button', class: 'hm-arrow', 'aria-label': 'Next month', text: '▶', disabled: atNow, onclick: () => { if (!atNow) setMonth(addMonths(st.month, 1)); } })
        ]);
        const key = (cls, text) => el('span', {}, [el('i', { class: cls, 'aria-hidden': 'true' }), text]);
        const big = (label, value, cls, sub) => el('div', { class: 'hm-num' }, [el('small', { class: 'hm-lbl', text: label }), el('strong', { class: cls, text: value }), sub]);
        let body;
        if (st.view === 'depth') {
            const list = depthByPlace(d.bills);
            const max = Math.max(1, ...list.map((x) => x.avg));
            body = [big('Average depth by place', '', 'is-off', el('span', { class: 'hm-diff', text: 'From your own bills. See it before you tell a price.' })),
                ...(list.length ? list.map((x) => el('div', { class: 'hm-pl' }, [
                    el('span', {}, [el('strong', { text: x.place }), el('small', { text: `${x.n} bore${x.n === 1 ? '' : 's'}` })]),
                    el('i', { 'aria-hidden': 'true' }, [el('b', { style: `width:${Math.max(3, Math.round((x.avg / max) * 100))}%` })]),
                    el('strong', { text: `${x.avg.toLocaleString('en-IN')} ft` })
                ])) : [el('p', { class: 'hm-empty', text: 'Write the place in your bills. The average depth shows here.' })])];
        } else if (st.view === 'feet') {
            const ft = (x) => `${x.toLocaleString('en-IN')} ft`;
            body = [monthBar, big('Drilled', ft(w.feet), '', diff(w.feet, of(prev).work.feet, prev, ft)),
                bars(months, [{ cls: 'is-got', of: (x) => of(x).work.feet }], (x) => `${ft(of(x).work.feet)}, ${of(x).work.bores} bores`, (x) => of(x).work.feet.toLocaleString('en-IN')),
                row({ name: 'Bores', value: String(w.bores), sub: w.bores ? `${ft(w.avgDepth)} deep on average · ${inr(w.perFt)} per ft` : '', onclick: () => openWork(w) })];
        } else {
            const v = owner ? balanceOf(m) : m.got;
            const was = owner ? balanceOf(of(prev)) : of(prev).got;
            body = [monthBar,
                big(owner ? 'Balance (Got − Spent)' : 'Got', inr(v), v < 0 ? 'is-red' : '', diff(v, was, prev, inr)),
                bars(months, [{ cls: 'is-got', of: (x) => of(x).got }, ...(owner ? [{ cls: 'is-spent', of: (x) => of(x).spent }] : [])],
                    (x) => `Got ${inr(of(x).got)}${owner ? `, Spent ${inr(of(x).spent)}` : ''}`, (x) => shortInr(of(x).got)),
                owner ? el('div', { class: 'hm-key' }, [key('is-got', 'Got'), key('is-spent', 'Spent')]) : null,
                row({ name: 'Billed', value: inr(m.billed), sub: `${w.bores} bore${w.bores === 1 ? '' : 's'} · ${w.feet.toLocaleString('en-IN')} ft`, onclick: () => openWork(w) }),
                owner ? row({ name: 'Got', value: inr(m.got) }) : null,
                owner ? row({ name: 'Spent', value: inr(m.spent), sub: m.groups[0] ? `Most: ${m.groups[0].label} ${inr(m.groups[0].amount)}` : '', onclick: () => openSpent(m) }) : isViewer() && can('expenses') ? row({ name: 'Spent', value: inr(m.spent), sub: 'Without staff salary', onclick: () => openSpent(m) }) : null];
        }
        return el('div', { class: 'hm-card hm-mcard' }, [
            el('div', { class: 'hm-tabs', role: 'group', 'aria-label': 'Charts' }, [tab('money', 'Money'), tab('feet', 'Feet'), tab('depth', 'Depth')]), ...body.filter(Boolean)]);
    }

    /** A customer who owes: the customer page, or their unpaid bills when they are not in the customer book. */
    function openDue(c) {
        const inBook = (id) => (app.customers || []).some((x) => x?.id && x.id === id);
        const id = inBook(c.custId) ? c.custId : app.findCustomerIdForBill(c.name, c.phone);
        if (id) { app.openCustomerDetailModal(id); return; }
        const find = document.getElementById('historySearchInput');
        if (find) find.value = c.name === 'No name' ? '' : c.name;
        Object.assign(app, { historyDocFilter: 'INVOICE', historyGstView: false, historyRigFilter: null });
        app.resetHistoryFilters(false);
        app.historyPayFilter = 'unpaid';
        app.renderHistoryList(find?.value || '');
        app.switchTab('tab-history');
    }

    /** One customer who owes: Home (two oldest) and the To collect page. */
    function dueRow(c, before = () => {}) {
        return el('div', { class: 'hm-row' }, [
            el('button', { type: 'button', class: 'hm-row-tx', onclick: () => { before(); openDue(c); } }, [
                el('strong', { text: c.name }),
                el('small', { class: c.days > 90 ? 'is-red' : c.days > 30 ? 'is-amber' : '', text: `${inr(c.due)} · ${c.days} day${c.days === 1 ? '' : 's'} old${c.bills > 1 ? ` · ${c.bills} bills` : ''}` })
            ]),
            c.phone ? el('a', { class: 'hm-call', href: `tel:${c.phone.replace(/\s+/g, '')}`, 'aria-label': `Call ${c.name}`, text: 'Call' }) : null
        ]);
    }

    /** Refer line: my own joining gift first, then the friend closest to theirs, then one light line (after 3 bills). */
    function referRow(d) {
        if (!canRefer() || !app.openRefer) return null;
        loadRewards().catch(() => { /* no signal: last known numbers */ });
        const r = cachedRewards();
        if (!r?.rules) return null;
        const line = (title, sub, side) => el('div', { class: 'hm-card hm-refer' }, [ic3('gift'),
            el('button', { type: 'button', class: 'hm-row-tx', onclick: () => app.openRefer() }, [el('strong', { text: title }), el('small', { text: sub })]), side || null]);
        const g = r.referred_by;
        const bills = (n) => (n > 0 ? `${n} more bill${n === 1 ? '' : 's'}` : '1 more bill on another day');
        if (g?.status === 'pending') return line(needOf(g, r) - g.bills <= 0 && !g.other_day && waitDays(g) ? `Bills done · ${waitDays(g)} day${waitDays(g) === 1 ? '' : 's'} to go` : bills(needOf(g, r) - g.bills), g.rupees ? `Then you get ${rupees(g.rupees)} off your plan` : g.will_get ? `Then you get ${g.will_get} free days` : `Then ${g.name} gets a gift`);
        const f = nextFriend(r);
        if (f) return line(`${f.x.name}: ${f.left > 0 ? `${f.left} bill${f.left === 1 ? '' : 's'} left` : f.x.other_day || !waitDays(f.x) ? '1 more day' : `bills done, ${waitDays(f.x)} day${waitDays(f.x) === 1 ? '' : 's'} to go`}`, f.money ? `Then you get ${rupees(f.money)} off your plan` : 'Then they get their gift',
            f.left > 0 || f.x.other_day ? el('a', { class: 'hm-call', href: `https://wa.me/?text=${encodeURIComponent(remindText(f.left))}`, target: '_blank', rel: 'noopener', text: 'Remind' }) : null);
        return d.bills.filter((b) => b && !b.deleted && !b.isSample && !b.sample).length >= 3 && r.me.left > 0 ? line(`${rupees(r.me.each)} for each friend`, 'Share DrillRig with another rig owner', el('span', { class: 'hm-li-go', 'aria-hidden': 'true', text: '›' })) : null;
    }

    function render() {
        if (!panel.classList.contains('active')) return;
        if (!canSeeHome()) { panel.replaceChildren(el('div', { class: 'hm-wrap' }, [el('p', { class: 'hm-empty', text: 'Your owner has not given you reports.' })])); return; }
        const d = data();
        const owner = seesAllSpending();
        if (!hasFirstBill(d.bills)) {
            if (isViewer()) { panel.replaceChildren(el('div', { class: 'hm-wrap' }, [viewOnlyLine(), el('p', { class: 'hm-empty', text: 'No bills yet. They show here after the first one.' })])); return; }
            const booked = nextBoresCard(app); // a booking can come before the first bill
            const top = booked?.busy ? [booked.el] : [];
            const c = app.waitingBill?.();
            if (c) {
                const pic = el('span', { 'aria-hidden': 'true' });
                pic.innerHTML = svg3d('file-text', 40);
                panel.replaceChildren(el('div', { class: 'hm-wrap' }, [
                    ...top,
                    el('div', { class: 'hm-first hm-fin' }, [
                        el('div', { class: 'hm-fin-top' }, [pic, el('span', {}, [el('strong', { text: billOf(c.name) }), el('span', { text: subOf(c) })])]),
                        el('button', { type: 'button', class: 'hm-newbill', text: 'Finish the bill', onclick: () => app.openFinishBill() })
                    ]),
                    el('button', { type: 'button', class: 'hm-other', text: 'New bill for another customer', onclick: () => app.startNewBill({ fresh: true }) }),
                    el('p', { class: 'hm-empty', text: 'Your numbers show here after the first bill.' })
                ]));
                return;
            }
            panel.replaceChildren(el('div', { class: 'hm-wrap' }, [
                ...top,
                el('div', { class: 'hm-first' }, [el('strong', { text: 'Make your first bill' }), el('span', { text: 'Your numbers show here after the first bill.' })]),
                el('button', { type: 'button', class: 'hm-newbill', text: '+ New Bill', onclick: () => app.switchTab('tab-bill') })
            ]));
            return;
        }
        const agent = isAgent(app) && isOwnerOrLocal(); // hires rigs: his month is the profit card (canvas 23 Dec 2026)
        const dues = duesSummary(d.bills, ymd());
        const bores = nextBoresCard(app);
        panel.replaceChildren(el('div', { class: 'hm-wrap' }, [
            noticeBar(),
            viewOnlyLine(),
            bores?.busy ? bores.el : null, // Next bores (25 Dec 2026): first when something is booked
            agent ? profitCard(app, d, st.month, setMonth) : todayCard(d, owner),
            bores && !bores.busy ? bores.el : null,
            agent ? null : chartCard(d, owner),
            el('div', { class: 'hm-card hm-collect' }, [
                el('button', { type: 'button', class: 'hm-due', onclick: () => openDues(dues) }, [
                    ic3('hand-coins'),
                    el('span', { class: 'hm-due-tx' }, [
                        el('small', { text: 'To collect · all bills' }),
                        el('strong', { class: dues.total ? '' : 'is-none', text: inr(dues.total) }),
                        el('span', { text: dues.count ? `${dues.count} customer${dues.count === 1 ? '' : 's'}${dues.over90 ? ` · ${dues.over90} over 90 days` : ''}` : 'Nobody owes you. All paid.' })
                    ]),
                    el('span', { class: 'hm-li-go', 'aria-hidden': 'true', text: '›' })
                ]),
                ...dues.customers.slice(0, 2).map((x) => dueRow(x))
            ]),
            showsHire(app) ? payRigsCard(app) : null,
            cashCard(d),
            can('stock') ? el('div', { class: 'hm-card hm-stock' }, [el('small', { class: 'hm-lbl', text: isAgent(app) ? 'My pipes' : 'Stock & tools' }), ...stockRows()]) : null,
            owner ? referRow(d) : null,
            isViewer() ? null : el('button', { type: 'button', class: 'hm-newbill', text: '+ New Bill', onclick: () => app.switchTab('tab-bill') }),
            el('a', { class: 'hm-full', href: 'dashboard.html', text: 'Full report ›' })
        ]));
    }

    function openDues(dues) {
        const sh = openSheet({ title: 'To collect', sub: 'All final bills, oldest first', ic: 'wallet' });
        const b = dues.buckets;
        const chip = (t, cls) => el('span', { class: `hm-chip ${cls}`, text: t });
        sh.body.replaceChildren(
            el('div', { class: 'hm-card' }, [
                el('small', { class: 'hm-lbl', text: 'Total to collect' }),
                el('strong', { class: 'hm-big is-red', text: inr(dues.total) }),
                el('div', { class: 'hm-chips' }, [chip(`0–30 days ${shortInr(b.fresh)}`, 'is-green'), chip(`31–90 days ${shortInr(b.mid)}`, 'is-amber'), chip(`90+ days ${shortInr(b.old)}`, 'is-red')])
            ]),
            dues.customers.length ? el('div', { class: 'hm-card hm-list' }, dues.customers.map((c) => dueRow(c, () => sh.close()))) : el('p', { class: 'hm-empty', text: 'Nobody owes you money. All bills are paid.' })
        );
    }

    function openSpent(m) {
        const sh = openSheet({ title: 'Spent', sub: monthLong(st.month), ic: 'wallet' });
        const max = Math.max(1, ...m.groups.map((g) => g.amount));
        sh.body.replaceChildren(...[
            el('div', { class: 'hm-card' }, [
                el('small', { class: 'hm-lbl', text: `Spent · ${monthLong(st.month)}` }),
                el('strong', { class: 'hm-big is-amber', text: inr(m.spent) }),
                isViewer() ? null : el('span', { class: 'hm-sub', text: `${profitSum(m)} = ${m.profit < 0 ? 'Loss' : 'Profit'} ${inr(m.profit)}` })
            ]),
            m.groups.length ? el('div', { class: 'hm-card hm-list' }, m.groups.map((g) => el('div', { class: 'hm-sp' }, [
                el('div', { class: 'hm-sp-top' }, [el('span', { text: g.label }), el('strong', { text: `${inr(g.amount)} · ${m.spent ? Math.round((g.amount / m.spent) * 100) : 0}%` })]),
                el('i', { class: 'hm-sp-bar' }, [el('b', { style: `width:${Math.max(3, Math.round((g.amount / max) * 100))}%` })])
            ]))) : el('p', { class: 'hm-empty', text: isViewer() ? 'No expenses this month.' : 'No expenses this month. Add diesel, wages and other costs in Expenses.' }),
            app.openMoney && !isViewer() ? el('button', { type: 'button', class: 'hm-link', text: 'Open Money (rig-wise) ›', onclick: () => { sh.close(); app.openMoney(); } }) : null
        ].filter(Boolean)); // a null here is written on the screen as the word "null"
    }

    function openWork(w) {
        const sh = openSheet({ title: 'Work', sub: monthLong(st.month), ic: 'clipboard-list' });
        const t = (label, value, sub) => el('div', { class: 'hm-tile' }, [el('small', { text: label }), el('strong', { text: value }), sub ? el('span', { text: sub }) : null]);
        sh.body.replaceChildren(el('div', { class: 'hm-tiles' }, [
            t('Bores', String(w.bores), 'final bills'),
            t('Feet drilled', `${w.feet.toLocaleString('en-IN')} ft`, w.bores ? `avg depth ${w.avgDepth.toLocaleString('en-IN')} ft` : ''),
            t('Rate per ft', w.feet ? inr(w.perFt) : '—', 'billed ÷ feet'),
            t('Diesel per ft', w.dieselPerFt ? inr(w.dieselPerFt) : '—', w.diesel ? `${inr(w.diesel)} diesel` : 'no diesel entered')
        ]), el('a', { class: 'hm-link', href: 'dashboard.html', text: 'Full report: operators, bits, depth ›' }));
    }

    app.renderHome = render;
    app.openHome = () => app.switchTab('tab-home');
    // Tap on "Today's total" (8 PM message) with the app open.
    navigator.serviceWorker?.addEventListener?.('message', (e) => { if (e.data?.type === 'drillrig-open-home' && canSeeHome()) app.openHome(); });
    // Fresh numbers whenever Home is opened, a bill is saved or a reminder changes.
    const orig = app.switchTab.bind(app);
    app.switchTab = (tabId, ...rest) => { const r = orig(tabId, ...rest); try { sessionStorage.setItem(LAST_TAB, tabId); } catch { /* ignore */ } if (tabId === 'tab-home') { st.month = thisMonth(); st.view = 'money'; render(); } return r; };
    const box2 = document.getElementById('remindersBox');
    if (box2 && typeof MutationObserver !== 'undefined') {
        let t = 0;
        new MutationObserver(() => { clearTimeout(t); t = setTimeout(render, 300); }).observe(box2, { subtree: true, childList: true, attributes: true, attributeFilter: ['hidden'] });
    }
    ['drillrig:cash-changed', 'drillrig:tool-saved', 'drillrig:history-changed', 'drillrig:bookings-changed', 'drillrig:dealers-changed', 'drillrig:work-as', 'drillrig:rewards-changed', 'drillrig:firstbill-changed', 'storage'].forEach((ev) => window.addEventListener(ev, () => render()));
    onAccessChange(render);
    // Phone back from another page (Full report, a website): open where the person left, not Home (owner, 23 Dec 2026).
    const came = cameBackTo();
    if (came && came !== 'tab-home' && document.getElementById(came)) app.switchTab(came, false, false);
    else if (shouldStartHome(app)) app.switchTab('tab-home', false, false);
}
