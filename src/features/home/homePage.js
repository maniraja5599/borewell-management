// Home = the Dashboard tab (owner 19 Dec 2026, canvas "Dashboard options").
// v3 (owner 19 Dec 2026: "no question sentences, numbers only; B list with A's bars; compact"):
// v4 (owner's pick A "Money first", 28 Dec 2026, canvas "Home page"), from the top:
//   • N2 bar: the most important reminder; "+N more" opens Notifications.
//   • Cash in hand: the owner sees it with each person, a manager sees their own (homeCards.js).
//   • Next bores: today and tomorrow only, hidden when there is none (bookings/bookingUI.js).
//   • Today: feet, got, spent, at work. Wages not paid yet are never in Spent (owner, 22 Dec 2026).
//   • To collect | To pay, the two oldest dues with Call.
//   • The month, ‹ ›: Money (Got, Spent, Balance) · Feet · Depth (average by place, from own bills); bars only
//     for months with something in them. Others with Reports see Billed and Got.
//   • Stock and tools, three in a row.  • Refer line.  • Full report (dashboard.html). New Bill is in the bottom bar.
// A brand-new user never lands here: the app opens on Home only after the first bill is saved, and
// only when no bill is being typed (owner: a first user must not be confused).
import { onSwMessage } from '../../pwa/swMessages.js';
import { el, openSheet } from '../../ui/sheet.js';
import { readWorkers } from '../workers/workersUI.js';
import { readAttendance } from '../workers/attendanceUI.js';
import { daySummary, isActive } from '../workers/attendanceMath.js';
import { can, isOwnerOrLocal, onAccessChange, visibleRigs, isViewer, seesAllSpending } from '../../cloud/access.js';
import { readCash, openCash } from '../cash/cashUI.js';
import { openExpenseAdd } from '../cash/expenseAdd.js';
import { openStaff } from '../workers/staffPage.js';
import { URGENT_RE } from '../reminders/headerAlerts.js';
import { shownIds } from '../reminders/remindersBox.js';
import { moneyFor, thisMonth, addMonths, monthShort, monthLong, inr } from '../money/moneyMath.js';
import { hasFirstBill, duesSummary, workFor, todayFor, chartMonths, depthByPlace, shortInr, balanceOf } from './homeMath.js';
import { isAgent } from '../hire/hireStore.js';
import { profitCard } from '../hire/agentHome.js';
import { svg3d } from '../../ui/icons3d.js';
import { billOf, subOf } from '../onboarding/finishBill.js';
import { viewOnlyLine } from '../../ui/viewOnly.js';
import { cardHead, cashCard, collectCards, ic3, myCashCard, stockCard } from './homeCards.js';
import { readTools } from '../tools/toolsUI.js';
import { cachedRewards, inr as rupees, loadRewards, needOf, nextFriend, waitDays } from '../team/rewardsStore.js';
import { canRefer, remindText } from '../team/referPage.js';
import { ideaLine } from '../ask/ideaHome.js';
import { nextBoresCard } from '../bookings/bookingUI.js';
import { advanceMoney } from '../bookings/bookingStore.js';

export const HOME_OFF_KEY = 'drillrig_home_start_off'; // tests only: keep New Bill as the start screen
const ymd = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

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

    /** Feet, got, spent, at work. The manager's "+ Expense" is on the cash card. */
    function todayCard(d, owner, plus) {
        const t = todayFor({ ...d, day: ymd() });
        const box = (art, v, l, cls = '', onclick = null) => el(onclick ? 'button' : 'span', { type: onclick ? 'button' : undefined, onclick }, [ic3(art), el('strong', { class: cls, text: v }), el('small', { text: l })]);
        const staff = can('workers') && !isAgent(app) ? readWorkers().filter(isActive) : [];
        const day = staff.length ? daySummary(staff, readAttendance(), ymd()) : null;
        const rigs = visibleRigs();
        return el('section', { class: 'hm-card hm-today', 'aria-label': 'Today' }, [
            cardHead(!isOwnerOrLocal() && rigs.length === 1 ? `Today, ${rigs[0].name}` : 'Today', plus && can('expenses') && !isViewer() ? el('button', { type: 'button', class: 'hm-pill', text: '+ Expense', onclick: () => openExpenseAdd(app) }) : null),
            el('div', { class: 'hm-t3' }, [
                box('drill', `${t.feet.toLocaleString('en-IN')} ft`, `${t.bores} bore${t.bores === 1 ? '' : 's'}`), box('coins', inr(t.got), 'Got', t.got ? 'is-green' : ''),
                owner ? box('receipt', inr(t.spent), 'Spent', '', can('expenses') ? () => openCash(app) : null) : null,
                day ? box('users', `${day.present + day.half} of ${staff.length}`, day.unmarked === staff.length ? 'Not marked' : 'At work', '', () => openStaff(app)) : null])
        ]);
    }

    const setMonth = (m) => { st.month = m; render(); };
    /** Up to 6 months of bars, from the first one with something in it; one month alone needs no picture.
     *  Every month is a button (its numbers are read out), the chosen one is bold. */
    function bars(all, series, label) {
        const first = all.findIndex((m) => m === st.month || series.some((x) => x.of(m) > 0));
        const months = all.slice(Math.max(0, first));
        if (months.length < 2) return null;
        const max = Math.max(1, ...months.flatMap((m) => series.map((x) => x.of(m))));
        return el('div', { class: 'hm-ch' }, months.map((m) => {
            const on = m === st.month;
            return el('button', { type: 'button', class: `hm-ch-m${on ? ' is-on' : ''}`, 'aria-pressed': String(on), 'aria-label': `${monthLong(m)}: ${label(m)}`, onclick: () => setMonth(m) }, [
                el('span', { class: 'hm-ch-b', 'aria-hidden': 'true' }, series.filter((x) => x.of(m) > 0).map((x) => el('i', { class: x.cls, style: `height:${Math.max(3, (x.of(m) / max) * 100).toFixed(1)}%` }))),
                el('small', { 'aria-hidden': 'true', text: monthShort(m) })
            ]);
        }));
    }

    function chartCard(d, owner) {
        const now = thisMonth();
        const atNow = st.month >= now;
        const months = chartMonths(st.month, now);
        const memo = new Map();
        const of = (m) => { if (!memo.has(m)) memo.set(m, { ...moneyFor({ ...d, month: m }), work: workFor({ ...d, month: m }) }); return memo.get(m); };
        const m = of(st.month);
        const w = m.work;
        const ft = (x) => `${x.toLocaleString('en-IN')} ft`;
        const bores = `${w.bores} bore${w.bores === 1 ? '' : 's'}`;
        const tab = (k, text) => el('button', { type: 'button', 'aria-pressed': String(st.view === k), class: st.view === k ? 'is-on' : '', text, onclick: () => { st.view = k; render(); } });
        // One big number on the left, two lines on the right; the dot is the colour of the bars. A tap there opens "Spent".
        const nums = (label, v, cls, lines, open = null) => el('div', { class: 'hm-bal' }, [
            el('span', { class: 'hm-bal-big' }, [el('small', { text: label }), el('strong', { class: cls, text: v })]),
            el(open ? 'button' : 'span', { type: open ? 'button' : undefined, class: 'hm-bal-r', onclick: open }, [
                el('span', {}, lines.map(([text, dot]) => el('span', { class: 'hm-bal-l' }, [dot ? el('i', { class: dot, 'aria-hidden': 'true' }) : null, el('span', { text })]))), open ? el('span', { class: 'hm-li-go', 'aria-hidden': 'true', text: '›' }) : null])
        ]);
        const more = (text, open) => el('button', { type: 'button', class: 'hm-more', onclick: open }, [el('span', { text }), el('span', { class: 'hm-li-go', 'aria-hidden': 'true', text: '›' })]);
        const depth = st.view === 'depth';
        let body;
        if (depth) {
            const list = depthByPlace(d.bills);
            const max = Math.max(1, ...list.map((x) => x.avg));
            body = list.length ? list.map((x) => el('div', { class: 'hm-pl' }, [
                el('span', {}, [el('strong', { text: x.place }), el('small', { text: `${x.n} bore${x.n === 1 ? '' : 's'}` })]),
                el('i', { 'aria-hidden': 'true' }, [el('b', { style: `width:${Math.max(3, Math.round((x.avg / max) * 100))}%` })]),
                el('strong', { text: ft(x.avg) })
            ])) : [el('p', { class: 'hm-empty', text: 'Write the place in your bills. The average depth shows here.' })];
        } else if (st.view === 'feet') {
            body = [nums('Drilled', ft(w.feet), '', [[bores], [`Average ${ft(w.avgDepth)}`]]),
                bars(months, [{ cls: 'is-got', of: (x) => of(x).work.feet }], (x) => `${ft(of(x).work.feet)}, ${of(x).work.bores} bores`),
                w.bores ? more(`${inr(w.perFt)} for each foot`, () => openWork(w)) : null];
        } else {
            const v = balanceOf(m);
            const spent = () => openSpent(m);
            const got = [`Got ${inr(m.got)}`, 'is-got'];
            const seesSpent = !owner && isViewer() && can('expenses');
            body = [owner ? nums('Balance', inr(v), v < 0 ? 'is-red' : '', [got, [`Spent ${inr(m.spent)}`, 'is-spent']], spent)
                : nums('Billed', inr(m.billed), '', [got, [seesSpent ? `Spent, no salary ${inr(m.spent)}` : `${bores}, ${ft(w.feet)}`]], seesSpent ? spent : null),
                bars(months, [{ cls: 'is-got', of: (x) => of(x).got }, ...(owner ? [{ cls: 'is-spent', of: (x) => of(x).spent }] : [])], (x) => `Got ${inr(of(x).got)}${owner ? `, Spent ${inr(of(x).spent)}` : ''}`),
                w.bores ? more(owner ? `Billed ${inr(m.billed)}, ${bores}` : `${bores}, ${ft(w.feet)}`, () => openWork(w)) : null];
        }
        return el('section', { class: 'hm-card hm-mcard', 'aria-label': 'The month' }, [
            el('div', { class: 'hm-mtop' }, [
                depth ? el('strong', { text: 'Average depth' }) : el('div', { class: 'hm-month' }, [
                    el('button', { type: 'button', class: 'hm-arrow', 'aria-label': 'Month before', text: '‹', onclick: () => setMonth(addMonths(st.month, -1)) }),
                    el('strong', { text: monthLong(st.month) }),
                    el('button', { type: 'button', class: 'hm-arrow', 'aria-label': 'Next month', text: '›', disabled: atNow, onclick: () => { if (!atNow) setMonth(addMonths(st.month, 1)); } })
                ]),
                el('div', { class: 'hm-tabs', role: 'group', 'aria-label': 'Charts' }, [tab('money', 'Money'), tab('feet', 'Feet'), tab('depth', 'Depth')])
            ]), ...body.filter(Boolean)]);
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
                el('small', { class: c.days > 90 ? 'is-red' : c.days > 30 ? 'is-amber' : '', text: `${inr(c.due)}, ${c.days} day${c.days === 1 ? '' : 's'}${c.bills > 1 ? `, ${c.bills} bills` : ''}` })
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
            const top = booked ? [booked] : [];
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
        const myCash = agent ? null : myCashCard(app, d);
        const bores = nextBoresCard(app);
        panel.replaceChildren(el('div', { class: 'hm-wrap' }, [
            noticeBar(),
            viewOnlyLine(),
            ideaLine(app, render), // one idea a day (owner, 31 Dec 2026)
            cashCard(app, d, st, render),
            isOwnerOrLocal() ? null : bores, // a manager's next bore comes before their cash
            myCash,
            isOwnerOrLocal() ? bores : null,
            agent ? profitCard(app, d, st.month, setMonth) : todayCard(d, owner, !myCash),
            ...collectCards(app, dues, { dueRow, openDues }),
            agent ? null : chartCard(d, owner),
            stockCard(app),
            owner ? referRow(d) : null,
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
                isViewer() ? null : el('span', { class: 'hm-sub', text: 'Money paid this month. Profit counts what each bore used.' })
            ]),
            m.groups.length ? el('div', { class: 'hm-card hm-list' }, m.groups.map((g) => el('div', { class: 'hm-sp' }, [
                el('div', { class: 'hm-sp-top' }, [el('span', { text: g.label }), el('strong', { text: `${inr(g.amount)} · ${m.spent ? Math.round((g.amount / m.spent) * 100) : 0}%` })]),
                el('i', { class: 'hm-sp-bar' }, [el('b', { style: `width:${Math.max(3, Math.round((g.amount / max) * 100))}%` })])
            ]))) : el('p', { class: 'hm-empty', text: isViewer() ? 'No expenses this month.' : 'No expenses this month. Add diesel, wages and other costs in Expenses.' }),
            app.openMoney && !isViewer() ? el('button', { type: 'button', class: 'hm-link', text: 'Open Profit & Loss ›', onclick: () => { sh.close(); app.openMoney(); } }) : null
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
    app.openDues = (dues = duesSummary(app.history || [], ymd())) => openDues(dues); // Ask DrillRig opens the same page
    app.openDueCustomer = openDue;
    app.openHome = () => app.switchTab('tab-home');
    // Tap on "Today's total" (8 PM message) with the app open.
    onSwMessage((e) => { if (e.data?.type === 'drillrig-open-home' && canSeeHome()) app.openHome(); });
    // Fresh numbers whenever Home is opened, a bill is saved or a reminder changes.
    const orig = app.switchTab.bind(app);
    app.switchTab = (tabId, ...rest) => { const r = orig(tabId, ...rest); try { sessionStorage.setItem(LAST_TAB, tabId); } catch { /* ignore */ } if (tabId === 'tab-home') { st.month = thisMonth(); st.view = 'money'; render(); } return r; };
    const box2 = document.getElementById('remindersBox');
    if (box2 && typeof MutationObserver !== 'undefined') {
        let t = 0;
        new MutationObserver(() => { clearTimeout(t); t = setTimeout(render, 300); }).observe(box2, { subtree: true, childList: true, attributes: true, attributeFilter: ['hidden'] });
    }
    ['drillrig:idea', 'drillrig:cash-changed', 'drillrig:tool-saved', 'drillrig:history-changed', 'drillrig:bookings-changed', 'drillrig:dealers-changed', 'drillrig:work-as', 'drillrig:rewards-changed', 'drillrig:firstbill-changed', 'storage'].forEach((ev) => window.addEventListener(ev, () => render()));
    onAccessChange(render);
    // Phone back from another page (Full report, a website): open where the person left, not Home (owner, 23 Dec 2026).
    const came = cameBackTo();
    if (came && came !== 'tab-home' && document.getElementById(came)) app.switchTab(came, false, false);
    else if (shouldStartHome(app)) app.switchTab('tab-home', false, false);
}
