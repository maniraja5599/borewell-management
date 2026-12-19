// Home = the Dashboard tab (owner 19 Dec 2026, canvas "Dashboard options" → D in the B look,
// N2 bar, Home after the first bill, bottom bar Home · Bills · + New Bill · Rates · Menu).
//   • One fixed bar on top: the most important reminder; "+N more" opens Notifications.
//   • ◀ Month ▶ and three boxes: Profit · To collect · Spent (owner). Others with Reports: Billed · To collect · Got.
//   • Question buttons, each with See → its own page: Who owes me money? · Where did money go? ·
//     How much work? · Month by month.  • Big + New Bill.  • Full report (dashboard.html).
// A brand-new user never lands here: the app opens on Home only after the first bill is saved, and
// only when no bill is being typed (owner: a first user must not be confused).
import { el, openSheet } from '../../ui/sheet.js';
import { can, isOwnerOrLocal, onAccessChange } from '../../cloud/access.js';
import { readCash } from '../cash/cashUI.js';
import { readTools } from '../tools/toolsUI.js';
import { URGENT_RE } from '../reminders/headerAlerts.js';
import { shownIds } from '../reminders/remindersBox.js';
import { moneyFor, profitTrend, thisMonth, addMonths, monthShort, monthLong, inr } from '../money/moneyMath.js';
import { hasFirstBill, duesSummary, workFor, billedTrend, shortInr } from './homeMath.js';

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

export function initHome(app) {
    if (typeof document === 'undefined' || !app) return;
    const panel = document.getElementById('tab-home');
    if (!panel) return;
    const st = { month: thisMonth() };

    const data = () => ({ bills: app.history || [], cash: readCash(), tools: readTools() });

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

    const box = (label, value, cls) => el('div', { class: `hm-box ${cls}` }, [el('small', { text: label }), el('strong', { text: value })]);
    const ask = (q, value, sub, cls, onclick) => el('button', { type: 'button', class: `hm-q ${cls}`, onclick }, [
        el('span', { class: 'hm-q-bar', 'aria-hidden': 'true' }),
        el('span', { class: 'hm-q-tx' }, [el('span', { class: 'hm-q-ask', text: q }), el('strong', { text: value }), sub ? el('small', { text: sub }) : null]),
        el('span', { class: 'hm-q-see', text: 'See' })
    ]);

    function render() {
        if (!panel.classList.contains('active')) return;
        if (!canSeeHome()) { panel.replaceChildren(el('div', { class: 'hm-wrap' }, [el('p', { class: 'hm-empty', text: 'Your owner has not given you reports.' })])); return; }
        const d = data();
        const owner = isOwnerOrLocal();
        if (!hasFirstBill(d.bills)) {
            panel.replaceChildren(el('div', { class: 'hm-wrap' }, [
                el('div', { class: 'hm-first' }, [el('strong', { text: 'Make your first bill' }), el('span', { text: 'Your numbers show here after the first bill.' })]),
                el('button', { type: 'button', class: 'hm-newbill', text: '+ New Bill', onclick: () => app.switchTab('tab-bill') })
            ]));
            return;
        }
        const now = thisMonth();
        const m = moneyFor({ ...d, month: st.month });
        const dues = duesSummary(d.bills, ymd());
        const w = workFor({ ...d, month: st.month });
        const top = m.groups[0];
        const ml = monthLong(st.month);
        const atNow = st.month >= now;
        panel.replaceChildren(el('div', { class: 'hm-wrap' }, [
            noticeBar(),
            el('div', { class: 'hm-month' }, [
                el('button', { type: 'button', class: 'hm-arrow', 'aria-label': 'Month before', text: '◀', onclick: () => { st.month = addMonths(st.month, -1); render(); } }),
                el('strong', { text: ml }),
                el('button', { type: 'button', class: 'hm-arrow', 'aria-label': 'Next month', text: '▶', disabled: atNow, onclick: () => { if (!atNow) { st.month = addMonths(st.month, 1); render(); } } })
            ]),
            el('div', { class: 'hm-boxes' }, owner ? [
                box(m.profit < 0 ? 'Loss' : 'Profit', shortInr(m.profit), m.profit < 0 ? 'is-red' : 'is-green'),
                box('To collect', shortInr(dues.total), 'is-red'),
                box('Spent', shortInr(m.spent), 'is-amber')
            ] : [
                box('Billed', shortInr(m.billed), ''),
                box('To collect', shortInr(dues.total), 'is-red'),
                box('Got', shortInr(m.got), 'is-green')
            ]),
            ask('Who owes me money?', inr(dues.total), dues.count ? `${dues.count} customer${dues.count === 1 ? '' : 's'}${dues.over90 ? ` · ${dues.over90} over 90 days` : ''}` : 'Nobody. All paid.', 'is-red', () => openDues(dues)),
            owner ? ask('Where did money go?', inr(m.spent), top ? `${top.label} the most: ${inr(top.amount)}` : `No expenses in ${monthShort(st.month)}`, 'is-amber', () => openSpent(m)) : null,
            ask('How much work?', `${w.bores} bore${w.bores === 1 ? '' : 's'} · ${w.feet.toLocaleString('en-IN')} ft`, w.feet ? `${inr(w.perFt)} per ft${w.dieselPerFt ? ` · diesel ${inr(w.dieselPerFt)} per ft` : ''}` : `No final bills in ${monthShort(st.month)}`, 'is-blue', () => openWork(w)),
            ask('Month by month', owner ? 'Profit of last 6 months' : 'Billed, last 6 months', owner ? lossLine(d) : '', 'is-grey', () => openMonths(d)),
            el('button', { type: 'button', class: 'hm-newbill', text: '+ New Bill', onclick: () => app.switchTab('tab-bill') }),
            el('a', { class: 'hm-full', href: 'dashboard.html', text: 'Full report ›' })
        ]));
    }

    function lossLine(d) {
        const t = profitTrend({ ...d, month: st.month });
        const loss = t.filter((x) => x.profit < 0);
        return loss.length ? `${loss.length} loss month${loss.length === 1 ? '' : 's'} (${loss.map((x) => monthShort(x.month)).join(', ')})` : 'No loss month';
    }

    function openDues(dues) {
        const sh = openSheet({ title: 'Who owes me money?', sub: 'All final bills, oldest first', ic: 'wallet' });
        const b = dues.buckets;
        const chip = (t, cls) => el('span', { class: `hm-chip ${cls}`, text: t });
        sh.body.replaceChildren(
            el('div', { class: 'hm-card' }, [
                el('small', { class: 'hm-lbl', text: 'Total to collect' }),
                el('strong', { class: 'hm-big is-red', text: inr(dues.total) }),
                el('div', { class: 'hm-chips' }, [chip(`0–30 days ${shortInr(b.fresh)}`, 'is-green'), chip(`31–90 days ${shortInr(b.mid)}`, 'is-amber'), chip(`90+ days ${shortInr(b.old)}`, 'is-red')])
            ]),
            dues.customers.length ? el('div', { class: 'hm-card hm-list' }, dues.customers.map((c) => el('div', { class: 'hm-row' }, [
                el('button', { type: 'button', class: 'hm-row-tx', onclick: () => { if (c.custId && app.openCustomerDetailModal) { sh.close(); app.openCustomerDetailModal(c.custId); } } }, [
                    el('strong', { text: c.name }),
                    el('small', { class: c.days > 90 ? 'is-red' : c.days > 30 ? 'is-amber' : '', text: `${inr(c.due)} · ${c.days} day${c.days === 1 ? '' : 's'} old${c.bills > 1 ? ` · ${c.bills} bills` : ''}` })
                ]),
                c.phone ? el('a', { class: 'hm-call', href: `tel:${c.phone.replace(/\s+/g, '')}`, 'aria-label': `Call ${c.name}`, text: 'Call' }) : null
            ]))) : el('p', { class: 'hm-empty', text: 'Nobody owes you money. All bills are paid.' })
        );
    }

    function openSpent(m) {
        const sh = openSheet({ title: 'Where did money go?', sub: monthLong(st.month), ic: 'wallet' });
        const max = Math.max(1, ...m.groups.map((g) => g.amount));
        sh.body.replaceChildren(
            el('div', { class: 'hm-card' }, [
                el('small', { class: 'hm-lbl', text: `Spent · ${monthLong(st.month)}` }),
                el('strong', { class: 'hm-big is-amber', text: inr(m.spent) }),
                el('span', { class: 'hm-sub', text: `Billed ${inr(m.billed)} − Spent ${inr(m.spent)}${m.refunds ? ` + Refunds ${inr(m.refunds)}` : ''} = ${m.profit < 0 ? 'Loss' : 'Profit'} ${inr(m.profit)}` })
            ]),
            m.groups.length ? el('div', { class: 'hm-card hm-list' }, m.groups.map((g) => el('div', { class: 'hm-sp' }, [
                el('div', { class: 'hm-sp-top' }, [el('span', { text: g.label }), el('strong', { text: `${inr(g.amount)} · ${m.spent ? Math.round((g.amount / m.spent) * 100) : 0}%` })]),
                el('i', { class: 'hm-sp-bar' }, [el('b', { style: `width:${Math.max(3, Math.round((g.amount / max) * 100))}%` })])
            ]))) : el('p', { class: 'hm-empty', text: 'No expenses this month. Add diesel, wages and other costs in Expenses.' }),
            app.openMoney ? el('button', { type: 'button', class: 'hm-link', text: 'Open Money (rig-wise) ›', onclick: () => { sh.close(); app.openMoney(); } }) : null
        );
    }

    function openWork(w) {
        const sh = openSheet({ title: 'How much work?', sub: monthLong(st.month), ic: 'clipboard-list' });
        const t = (label, value, sub) => el('div', { class: 'hm-tile' }, [el('small', { text: label }), el('strong', { text: value }), sub ? el('span', { text: sub }) : null]);
        sh.body.replaceChildren(el('div', { class: 'hm-tiles' }, [
            t('Bores', String(w.bores), 'final bills'),
            t('Feet drilled', `${w.feet.toLocaleString('en-IN')} ft`, w.bores ? `avg ${w.avgDepth.toLocaleString('en-IN')} ft` : ''),
            t('Rate per ft', w.feet ? inr(w.perFt) : '—', 'billed ÷ feet'),
            t('Diesel per ft', w.dieselPerFt ? inr(w.dieselPerFt) : '—', w.diesel ? `${inr(w.diesel)} diesel` : 'no diesel entered')
        ]), el('a', { class: 'hm-link', href: 'dashboard.html', text: 'Full report: operators, bits, depth ›' }));
    }

    function openMonths(d) {
        const owner = isOwnerOrLocal();
        const sh = openSheet({ title: 'Month by month', sub: owner ? 'Profit or loss, last 6 months' : 'Billed, last 6 months', ic: 'trending-up' });
        const rows = owner ? profitTrend({ ...d, month: st.month }).map((x) => ({ month: x.month, v: x.profit, sub: `Billed ${inr(x.billed)} · Spent ${inr(x.spent)}` }))
            : billedTrend(d.bills, st.month, 6, addMonths).map((x) => ({ month: x.month, v: x.billed, sub: `${x.bores} bore${x.bores === 1 ? '' : 's'}` }));
        const max = Math.max(1, ...rows.map((r) => Math.abs(r.v)));
        sh.body.replaceChildren(
            el('div', { class: 'hm-card' }, [el('div', { class: 'hm-chart', role: 'img', 'aria-label': rows.map((r) => `${monthShort(r.month)} ${inr(r.v)}`).join(', ') }, rows.map((r) => el('div', { class: `hm-col${r.v < 0 ? ' is-loss' : ''}${r.month === st.month ? ' is-on' : ''}` }, [
                el('em', { text: shortInr(r.v) }),
                el('i', { style: `height:${Math.max(4, Math.round((Math.abs(r.v) / max) * 90))}px` }),
                el('small', { text: monthShort(r.month) })
            ])))]),
            el('div', { class: 'hm-card hm-list' }, rows.slice().reverse().map((r) => el('button', { type: 'button', class: 'hm-mrow', onclick: () => { st.month = r.month; sh.close(); render(); } }, [
                el('span', {}, [el('strong', { text: monthLong(r.month) }), el('small', { text: r.sub })]),
                el('b', { class: r.v < 0 ? 'is-red' : 'is-green', text: `${owner ? (r.v < 0 ? 'Loss ' : 'Profit ') : ''}${inr(r.v)}` })
            ]))),
            el('p', { class: 'hm-hint', text: 'Tap a month to see it on Home.' })
        );
    }

    app.renderHome = render;
    app.openHome = () => app.switchTab('tab-home');
    // Fresh numbers whenever Home is opened, a bill is saved or a reminder changes.
    const orig = app.switchTab.bind(app);
    app.switchTab = (tabId, ...rest) => { const r = orig(tabId, ...rest); if (tabId === 'tab-home') { st.month = thisMonth(); render(); } return r; };
    const box2 = document.getElementById('remindersBox');
    if (box2 && typeof MutationObserver !== 'undefined') {
        let t = 0;
        new MutationObserver(() => { clearTimeout(t); t = setTimeout(render, 300); }).observe(box2, { subtree: true, childList: true, attributes: true, attributeFilter: ['hidden'] });
    }
    ['drillrig:cash-changed', 'drillrig:tool-saved', 'drillrig:history-changed', 'storage'].forEach((ev) => window.addEventListener(ev, () => render()));
    onAccessChange(render);
    // ⊞ Dashboard in the top bar opens Home (one Dashboard, not two).
    const dash = document.getElementById('headerDashboardBtn');
    if (dash) dash.addEventListener('click', (e) => { if (!canSeeHome()) return; e.preventDefault(); app.switchTab('tab-home'); });
    if (shouldStartHome(app)) app.switchTab('tab-home', false, false);
}
