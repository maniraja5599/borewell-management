// The idea of the day on the screen (owner, 31 Dec 2026, picked B "one line"): a line on Home above Cash in hand, its page, and the same in Chittu.
// What is said: askIdea.js. Made once a day on this phone, kept with what Chittu keeps (askStore.js); only for the owner.
import { isOwnerOrLocal, visibleRigs } from '../../cloud/access.js';
import { noteError } from '../../cloud/errorLog.js';
import { btn, el, openSheet } from '../../ui/sheet.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { newFeet } from '../../core/bores.js';
import { readCash } from '../cash/expenseStore.js';
import { BIT_CAT, BUNK_CAT, HAMMER_CAT, ITEM_CAT, PIPE_CAT, TOOL_CAT } from '../cash/payPart.js';
import { isHired } from '../../core/hired.js';
import { duesSummary } from '../home/homeMath.js';
import { byDepth } from '../money/pnlMath.js';
import { bookReady, pnlAt } from '../money/pnlStore.js';
import { billDay, isInvoice, totalOf } from '../report/reportMath.js';
import { isFive } from '../stock/pipe5.js';
import { openDieselPage } from '../stock/dieselPage.js';
import { readStock } from '../stock/stockUI.js';
import { PIPE_FT } from '../stock/stockMath.js';
import { billRigId } from '../team/rigFilter.js';
import { FIRST_BILLS, ideasOf, pickIdea, resultOf } from './askIdea.js';
import { plusDays } from './askTime.js';
import { readAsk, saveIdea } from './askStore.js';
import { liveFace } from './chittu.js';

const ymd = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const BUYS = new Set([PIPE_CAT, BIT_CAT, HAMMER_CAT, TOOL_CAT, ITEM_CAT, BUNK_CAT].map((c) => c.key)); // bought for the stock: not every month
const num = (v) => Number(v) || 0;
const live = (b) => b && !b.deleted && !b.isSample && !b.sample;

/** The lists of this phone, as askIdea.js reads them. */
export function ideaFacts(app, today = ymd()) {
    const from = plusDays(today, -200); const all = (app.history || []).filter(live);
    const bills = all.filter((b) => isInvoice(b) && !isHired(b)).map((b) => ({ day: billDay(b), rig: billRigId(b), ft: newFeet(b.snapshot), total: totalOf(b), disc: num(b.snapshot?.discountAmount) + num(b.snapshot?.paymentDiscount), place: String(b.custLocation || '').trim() }));
    const cash = readCash().filter((e) => e && !e.deleted && String(e.date || '') >= from);
    const stock = readStock().filter((e) => e && !e.deleted);
    let depth = [];
    try { if (bookReady(app)) depth = byDepth(pnlAt(app, { on: (d) => d >= plusDays(today, -89) && d <= today }).lines); } catch (e) { noteError(e, 'idea depth'); } // learned already on this phone: no waiting for it
    return {
        today, bills, depth, rigs: visibleRigs().map((r) => ({ id: r.id, name: r.name })), quotes: all.filter((b) => !isInvoice(b)).map((b) => ({ day: billDay(b), total: totalOf(b) })),
        diesel: cash.filter((e) => e.type === 'diesel').map((e) => ({ day: e.date, rig: e.rigId || null, amt: num(e.payLater ? e.dueAmount : e.amount) })),
        spend: cash.filter((e) => e.type === 'expense' && !BUYS.has(e.category)).map((e) => ({ day: e.date, key: e.category, label: e.categoryLabel || e.category, amt: num(e.amount) })),
        buys: stock.flatMap((e) => {
            if (isFive(e)) return e.kind === 'purchase' && num(e.costPipe) > 0 ? [{ day: String(e.day || '').slice(0, 10), shop: e.dealer || '', size: '5 inch', ft: Math.abs(num(e.qty)), amt: num(e.costPipe) * (Math.abs(num(e.qty)) / (num(e.pipeFt) || PIPE_FT)) }] : [];
            if (e.type !== 'purchase') return [];
            return [['casing1Pipes', 'cost1', '7 inch'], ['casing2Pipes', 'cost2', '10 inch']].filter(([p, c]) => num(e[p]) > 0 && num(e[c]) > 0).map(([p, c, size]) => ({ day: String(e.date || '').slice(0, 10), shop: e.dealer || '', size, ft: num(e[p]) * (num(e.pipeFt) || PIPE_FT), amt: num(e[p]) * num(e[c]) }));
        }),
        dues: duesSummary(app.history || [], today).customers.map((c) => ({ name: c.name, due: c.due, days: c.days, id: c.custId || '' }))
    };
}
/** The idea of today: kept, or worked out once. null = nothing to say. */
export function todayIdea(app, today = ymd()) {
    if (!isOwnerOrLocal()) return null;
    const mem = readAsk().idea;
    if (mem.day === today) return mem.done ? null : mem.now;
    if ((app.history || []).filter((b) => live(b) && isInvoice(b)).length < FIRST_BILLS) return null; // a new user: not a word, and it is looked at again
    let now = null; let drop = '';
    try {
        const f = ideaFacts(app, today); const r = resultOf(mem, f);
        if (r?.drop) drop = r.drop;
        now = r && !r.drop ? r : pickIdea(ideasOf(f), mem, today);
    } catch (e) { noteError(e, 'idea'); }
    saveIdea((m) => {
        m.day = today; m.now = now; m.done = false; if (now) m.seen = { ...m.seen, [now.id]: today };
        const over = now?.kind === 'result' ? now.of : drop; if (over) m.doing = m.doing.filter((x) => x.id !== over);
    });
    return now;
}
const close = () => { saveIdea((m) => { m.done = true; }); window.dispatchEvent(new CustomEvent('drillrig:idea')); };
export function willDo(x, today = ymd()) { if (x.kind !== 'result') saveIdea((m) => { m.doing = [...m.doing.filter((y) => y.id !== x.id), { id: x.id, kind: x.kind, day: today, m: x.m, unit: x.unit, what: x.what || '', art: x.art, go: x.go, look: x.look }].slice(-8); m.no = { ...m.no, [x.kind]: 0 }; }); close(); }
export function notUseful(x) { if (x.kind !== 'result') saveIdea((m) => { m.no = { ...m.no, [x.kind]: Math.min(5, (m.no[x.kind] || 0) + 1) }; }); close(); }

const GO = {
    diesel: ['Open Diesel', (app) => openDieselPage(app)], pnl: ['Open Profit & Loss', (app) => app.openMoney?.()], bills: ['Open Bills', (app) => app.switchTab('tab-history')], customers: ['Open Customers', (app) => app.switchTab('tab-customers')],
    expenses: ['Open Expenses', (app) => app.switchTab('tab-expenses')], dealers: ['Open Dealers', (app) => (app.menuPages?.() || []).find((p) => p.title === 'Dealers')?.open()],
    due: ['Open Customers', (app, x) => { const id = String(x.of || x.id).split('|').slice(-1)[0]; const c = duesSummary(app.history || [], ymd()).customers.find((d) => (d.custId || d.name) === id); if (c && app.openDueCustomer) app.openDueCustomer(c); else app.switchTab('tab-customers'); }]
};
export const goOf = (app, x) => { const g = GO[x.go]; return g ? { text: g[0], go: () => g[1](app, x) } : null; };

/** Its page: the numbers, what to look at, and two answers. */
export function openIdea(app, x = todayIdea(app)) {
    if (!x) return null;
    const sheet = openSheet({ title: x.kind === 'result' ? 'How it went' : 'Idea of the day', sub: 'From your own numbers', ic: x.art });
    sheet.body.closest('.tt-sheet').classList.add('is-idea');
    const top = Math.max(1, ...x.rows.map((r) => num(r.v))); const go = goOf(app, x);
    const end = (fn, text) => () => { fn(x); sheet.close(); if (text) app.showToast?.(text); };
    sheet.body.replaceChildren(...[
        el('div', { class: 'id-top' }, [el('span', { class: 'id-face', 'aria-hidden': 'true' }, [liveFace()]), el('div', {}, [el('h3', { text: x.head }), x.s ? el('p', { text: x.s }) : null])]),
        x.rows.length ? el('section', { class: 'id-box' }, [x.title ? el('h4', { text: x.title }) : null, ...x.rows.map((r) => el('div', { class: `id-row${r.bad ? ' is-bad' : ''}` }, [el('span', {}, [r.t, r.s ? el('small', { text: r.s }) : null]), el('b', { text: r.e }), el('i', { 'aria-hidden': 'true' }, [el('i', { style: `width:${Math.max(4, Math.round((num(r.v) / top) * 100))}%` })])]))]) : null,
        x.look.length ? el('section', { class: 'id-box' }, [el('h4', { text: x.kind === 'result' ? 'Next' : 'What to look at' }), el('ol', { class: 'id-look' }, x.look.map((t) => el('li', { text: t })))]) : null,
        go ? el('button', { type: 'button', class: 'id-go', onclick: () => { sheet.close(); setTimeout(go.go, 60); } }, [go.text, icon('chevron-right')]) : null,
        el('div', { class: 'id-btns' }, x.kind === 'result' ? [btn('OK', { kind: 'pri', onclick: end(willDo) })] : [btn('Not useful', { onclick: end(notUseful, 'OK. That kind comes less often.') }), btn('I will do it', { kind: 'pri', onclick: end(willDo, x.m > 0 ? 'Good! After 7 days I tell you if it came down.' : 'Good! A new idea comes tomorrow.') })]),
        el('p', { class: 'id-note', text: 'Only from what you wrote in the app. Rock and depth can make a difference too.' })
    ].filter(Boolean));
    paintIcons();
    return sheet;
}
