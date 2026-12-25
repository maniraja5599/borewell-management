// 1f Money view (owner only): Menu → Money, and this month's profit as the last row of the totals card on Bills. Picked on the canvas 13 and 23 Dec 2026.
// Reads the bills and cash entries already on the phone; nothing new is typed or synced.
import { getAccess, isOwnerOrLocal, onAccessChange } from '../../cloud/access.js';
import { billRigId, multiRig, rigFilterOptions } from '../team/rigFilter.js';
import { el, openSheet } from '../../ui/sheet.js';
import { rigPick } from '../../ui/rigPick.js';
import { svg3d } from '../../ui/icons3d.js';
import { readCash } from '../cash/cashUI.js';
import { readTools } from '../tools/toolsUI.js';
import { isAgent } from '../hire/hireStore.js';
import { agentMonth } from '../hire/hireMath.js';
import { advanceMoney } from '../bookings/bookingStore.js';
import { moneyFor, profitSum, profitTrend, moneyLine, thisMonth, addMonths, monthShort, monthLong, inr } from './moneyMath.js';

const data = (app) => ({ bills: app?.history || [], pre: advanceMoney(app), cash: readCash(), tools: readTools(), defaultRig: billRigId({}) });
export const canSeeMoney = () => isOwnerOrLocal();

function chips(items, on, pick) {
    return el('div', { class: 'mn-chips', role: 'group' }, items.map(([key, label]) =>
        el('button', { type: 'button', class: `mn-chip${key === on ? ' is-on' : ''}`, 'aria-pressed': String(key === on), text: label, onclick: () => pick(key) })));
}
const box = (label, value, cls, sub) => el('div', { class: `mn-box ${cls}` }, [el('small', { text: label }), el('strong', { text: value }), sub ? el('span', { text: sub }) : null]);

export function openMoney(app) {
    if (!canSeeMoney()) return;
    const st = { month: thisMonth(), rig: null };
    const sh = openSheet({ title: 'Money', sub: 'From your bills and expenses · only you see this', ic: 'trending-up' });
    const draw = () => {
        const d = data(app);
        const x = moneyFor({ ...d, month: st.month, rig: st.rig });
        const months = [0, 1, 2, 3].map((i) => addMonths(thisMonth(), -i));
        const many = multiRig();
        const maxG = Math.max(1, ...x.groups.map((g) => g.amount));
        const trend = profitTrend({ ...d, month: st.month, rig: st.rig });
        const maxT = Math.max(1, ...trend.map((t) => Math.abs(t.profit)));
        const pct = x.billed ? Math.round((x.profit / x.billed) * 100) : 0;
        sh.body.replaceChildren(...[
            chips(months.map((m, i) => [m, i === 0 ? monthLong(m) : monthShort(m)]), st.month, (m) => { st.month = m; draw(); }),
            many ? rigPick('mnRig', rigFilterOptions(), st.rig || 'all', (r) => { st.rig = r === 'all' ? null : r; draw(); }, { title: 'Money of which rig?' }) : null,
            el('div', { class: `mn-profit${x.profit < 0 ? ' is-loss' : ''}` }, [
                el('small', { text: `${x.profit < 0 ? 'Loss' : 'Profit'} · ${monthLong(st.month)}` }),
                el('strong', { text: inr(x.profit) }),
                el('span', { text: `${profitSum(x)}${x.billed && x.profit > 0 ? ` · ${pct}% of billed` : ''}` })
            ]),
            el('div', { class: 'mn-boxes' }, [
                box('Billed', inr(x.billed), '', `${x.bores} bore${x.bores === 1 ? '' : 's'}`),
                box('Got', inr(x.got), 'is-got', 'payments this month'),
                box('To collect', inr(x.toCollect), 'is-due', x.dueCount ? `${x.dueCount} customer${x.dueCount === 1 ? '' : 's'}` : 'nothing due')
            ]),
            el('div', { class: 'mn-card' }, [
                el('h3', { text: `Spent · ${inr(x.spent)}` }),
                x.groups.length ? el('div', {}, x.groups.map((g) => el('div', { class: 'mn-line' }, [
                    el('span', { class: 'mn-ic', 'aria-hidden': 'true', text: g.ic }),
                    el('span', { class: 'mn-lt' }, [el('span', { text: g.label }), el('i', { class: 'mn-bar' }, [el('b', { style: `width:${Math.max(3, Math.round((g.amount / maxG) * 100))}%` })])]),
                    el('strong', { text: inr(g.amount) })
                ]))) : el('p', { class: 'mn-empty', text: 'No expenses this month. Add diesel, wages and other costs in Cash.' })
            ]),
            el('div', { class: 'mn-card' }, [
                el('h3', { text: 'Profit, last 6 months' }),
                el('div', { class: 'mn-trend' }, trend.map((t) => el('div', { class: `mn-col${t.month === st.month ? ' is-on' : ''}${t.profit < 0 ? ' is-loss' : ''}`, title: `${monthLong(t.month)}: ${inr(t.profit)}` }, [
                    el('i', { style: `height:${Math.max(3, Math.round((Math.abs(t.profit) / maxT) * 64))}px` }),
                    el('small', { text: monthShort(t.month) })
                ])))
            ]),
            many && st.rig === null ? el('div', { class: 'mn-card' }, [
                el('h3', { text: 'Each rig' }),
                // a hidden rig only when it had money this month, so the rows add up to the total above
                ...(getAccess()?.rigs || []).map((r) => ({ r, y: moneyFor({ ...d, month: st.month, rig: r.id }) })).filter(({ r, y }) => !r.archived || y.billed || y.spent || y.refunds).map(({ r, y }) => {
                    return el('button', { type: 'button', class: 'mn-rig', onclick: () => { st.rig = r.id; draw(); } }, [
                        el('span', {}, [el('strong', { text: r.archived ? `${r.name} (hidden)` : r.name }), el('small', { text: `Billed ${inr(y.billed)} · spent ${inr(y.spent)}` })]),
                        el('b', { class: y.profit < 0 ? 'is-loss' : '', text: inr(y.profit) })
                    ]);
                }),
                el('p', { class: 'mn-note', text: 'Office expenses (no rig) and rigs you hire count only under All rigs.' })
            ]) : null,
            el('p', { class: 'mn-note', text: 'Profit = final bills of the month − money spent (diesel, wages, advances, EMI, papers, service and other expenses).' + (x.gst ? ' GST on the bills is left out: it goes to the government.' : '') })
        ].filter(Boolean)); // no "null" text for the parts left out (one rig)
    };
    draw();
    return sh;
}

const monthName = (m) => new Date(Number(m.slice(0, 4)), Number(m.slice(5)) - 1, 1).toLocaleDateString('en-IN', { month: 'long' });
/** Menu tile data: { title, sub } or null when this person must not see money. */
export function moneyTileSub(app) {
    if (!canSeeMoney()) return null;
    const x = moneyFor({ ...data(app), month: thisMonth() });
    return `${monthShort(x.month)}: ${moneyLine(x)}`;
}

/** One line on Bills (owner only) once there is something to show. */
export function initMoneyLine(app) {
    if (typeof document === 'undefined' || !app) return;
    app.openMoney = () => openMoney(app);
    const card = document.getElementById('historyTotalsStrip'); // Billed / Received / Due: the last row of the same card
    if (!card) return;
    const line = el('button', { type: 'button', class: 'mn-billsline', id: 'moneyLine', hidden: true, onclick: () => (isAgent(app) ? app.switchTab('tab-home') : openMoney(app)) });
    card.append(line);
    const render = () => {
        // An agent sees the same profit here as on Home (rig cost and pipes used, not only money paid).
        const x = canSeeMoney() ? (isAgent(app) ? agentMonth : moneyFor)({ ...data(app), month: thisMonth() }) : null;
        line.hidden = !x || (!x.billed && !x.spent && !x.other);
        if (line.hidden) return;
        line.innerHTML = '';
        const ic = el('span', { class: 'mn-bl-ic', 'aria-hidden': 'true' });
        ic.innerHTML = svg3d('trending-up', 28);
        line.append(ic, el('span', { class: 'mn-bl-tx', text: `${monthName(x.month)} ${x.profit < 0 ? 'loss' : 'profit'}` }),
            el('strong', { class: x.profit < 0 ? 'is-loss' : '', text: inr(Math.abs(x.profit)) }), el('span', { class: 'mn-bl-go', 'aria-hidden': 'true' }));
    };
    const orig = app.switchTab.bind(app);
    app.switchTab = (tabId, ...rest) => { const r = orig(tabId, ...rest); if (tabId === 'tab-history') { try { render(); } catch { /* ignore */ } } return r; };
    window.addEventListener('drillrig:cash-changed', render);
    onAccessChange(() => { try { render(); } catch { /* ignore */ } });
    render();
}
