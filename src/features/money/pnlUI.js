// Profit & Loss (owner only; picked on the canvas 31 Dec 2026: "one place for profit", "it must learn by itself").
//   openPnl(app)          Month · Bores · Price check, in one popup (Menu → Profit & Loss, the last line of the totals on Bills)
//   openBore(app, id)     about how much one bore earned, line by line; a pencil on each line; DrillRig remembers it
//   openLearned(app)      what DrillRig has learned, one question at a time, and how near it was
// The numbers: pnlMath.js (pure) and learn.js. Always "About": a guide for the owner, never an account.
import { getAccess, isOwnerOrLocal, rigById } from '../../cloud/access.js';
import { multiRig, rigFilterOptions } from '../team/rigFilter.js';
import { btn, el, input, openSheet } from '../../ui/sheet.js';
import { rigPick } from '../../ui/rigPick.js';
import { svg3d } from '../../ui/icons3d.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { fileSafe, shareOrSave } from '../../ui/saveFile.js';
import { pdfReady, tablePdf } from '../../ui/tablePdf.js';
import { makeXlsx, XLSX_TYPE } from '../gst/xlsx.js';
import { face } from '../ask/chittu.js';
import { drilledText as depthText } from '../../core/bores.js';
import { readCash, cashChanged, upsertCash } from '../cash/expenseStore.js';
import { editFill } from '../stock/dieselPage.js';
import { openExpenseAdd } from '../cash/expenseAdd.js';
import { openPipeStock, readStock } from '../stock/stockUI.js';
import { openFivePipes } from '../stock/pipe5Page.js';
import { stockSummary } from '../stock/stockMath.js';
import { advanceMoney } from '../bookings/bookingStore.js';
import { todayYmd } from '../workers/workersMath.js';
import { addMonths, inr, monthLong, monthOf, monthShort, thisMonth } from './moneyMath.js';
import { LINES, about, byDepth, known, pnlFor, questions, tryPrice, usualOf, whyLow } from './pnlMath.js';
import { bookOf, checkOf, setFix, setOk } from './pnlStore.js';

export const canSeePnl = () => isOwnerOrLocal();
const LINE = Object.fromEntries(LINES.map((l) => [l.g, l]));
const nf = (n) => Math.round(n).toLocaleString('en-IN');
const ab = (n) => inr(about(n));
const monthFull = (m) => new Date(Number(m.slice(0, 4)), Number(m.slice(5)) - 1, 1).toLocaleDateString('en-IN', { month: 'long' });
const signed = (n) => `${n > 0 ? '+' : ''}${inr(n)}`;
const pic = (ic, size = 32) => { const s = el('span', { class: 'pl-ic', 'aria-hidden': 'true' }); s.innerHTML = svg3d(ic, size); return s; };
const card = (kids, cls = '') => el('section', { class: `pl-card ${cls}`.trim() }, kids);
const h = (text) => el('h3', { class: 'pl-h', text });
const note = (text, cls = '') => el('p', { class: `pl-note ${cls}`.trim(), text });
const hero = (label, big, lines, loss, before = '') => el('section', { class: `pl-hero${loss ? ' is-loss' : ''}` }, [el('p', { text: label }), el('strong', {}, [before ? el('small', { text: `${before} ` }) : null, el('span', { text: big })]), ...lines.filter(Boolean).map((t) => el('span', { text: t }))]);
const shortDay = (ymd) => `${Number(ymd.slice(8, 10))} ${monthShort(ymd.slice(0, 7))}`;
const nameOf = (b) => [b.custName && b.custName !== 'Walk-in Customer' ? b.custName : 'Direct bill', String(b.custLocation || '').split(',')[0].trim()].filter(Boolean).join(', ');
const rigText = (l) => (multiRig() ? rigById(l.rig)?.name || '' : '');
const monthOn = (m) => (day) => monthOf(day) === m;
export const monthPnl = (app, month = thisMonth(), rig = null) => pnlFor(bookOf(app), { on: monthOn(month), rig, pre: advanceMoney(app) });

/** Where a line of a bore comes from, in a few words. */
function source(r, l) {
    if (r.src === 'you') return 'Changed by you';
    const said = {
        attendance: 'From Attendance', entries: 'From Expenses of that day', bill: 'Commission on the bill', paid: `${nf(r.ft || 0)} ft at the price you paid`,
        hours: `${l.hours} compressor hours`, learned: { diesel: `About ${l.hours} compressor hours`, staff: 'Your usual for a day', food: 'Your usual for a day', tools: `Wear of ${nf(l.ft)} ft` }[r.g],
        start: r.g === 'pipes' ? `${nf(r.ft || 0)} ft. No buying price in Stock yet` : 'A usual number, until yours is entered'
    };
    return said[r.src] || '';
}

// ------------------------------------------------------------------ one bore
export function openBore(app, id, { saved = false } = {}) {
    if (!canSeePnl()) return null;
    const first = bookOf(app).lines.get(id);
    if (!first) return null;
    const b = first.bill;
    const sh = openSheet({ title: nameOf(b), sub: [`${b.billNo ? `Bill ${b.billNo}` : 'Bill'}${saved ? ' saved' : ''}`, depthText(b.snapshot), rigText(first), saved ? '' : shortDay(first.day)].filter(Boolean).join(' · '), ic: 'trending-up' });
    let open = '';
    function edit(r, l) {
        const step = r.y >= 5000 || ['diesel', 'pipes'].includes(r.g) ? 500 : 100;
        const box = input('plFix', { type: 'text', 'data-money': '1', inputmode: 'numeric', maxlength: '12', value: String(r.y), 'aria-label': `${LINE[r.g].label}, rupees` });
        const move = (d) => { box.value = String(Math.max(0, (Number(box.value) || 0) + d)); };
        const put = (v) => { if (!setFix(app, l.bill, r.g, v)) { sh.say('Not saved. Try again.'); return; } open = ''; draw(); };
        return el('div', { class: 'pl-edit' }, [
            el('div', { class: 'pl-pm' }, [el('button', { type: 'button', 'aria-label': `${inr(step)} less`, text: '−', onclick: () => move(-step) }), box, el('button', { type: 'button', 'aria-label': `${inr(step)} more`, text: '+', onclick: () => move(step) })]),
            el('div', { class: 'pl-two' }, [r.src === 'you' ? btn("DrillRig's number", { cls: 'pl-back', onclick: () => put(null) }) : btn('Cancel', { cls: 'pl-back', onclick: () => { open = ''; draw(); } }), btn('Save', { kind: 'pri', ic: 'check', onclick: () => put(box.value === '' ? null : Number(box.value)) })])
        ]);
    }
    function draw() {
        const l = bookOf(app).lines.get(id);
        if (!l) { sh.close(); return; }
        const loss = l.profit < 0;
        const low = about(l.low); const high = about(l.high);
        sh.body.replaceChildren(...[
            hero(loss ? 'This bore may have lost' : 'You may have earned on this bore', ab(Math.abs(l.profit)), [`Most likely between ${inr(low)} and ${inr(high)}`], loss, 'About'),
            l.perHour === null ? null : card([el('div', { class: 'pl-hour' }, [pic('gauge', 38), el('div', {}, [el('small', { text: l.perHour < 0 ? 'Every compressor hour cost you' : 'Every compressor hour gave you' }), el('strong', { text: `About ${ab(Math.abs(l.perHour))}` })])]),
                note(`${l.timed ? l.hours : `About ${l.hours}`} hours on this bore. Diesel of the rig and the compressor is taken off. One hour cost you about ${ab(l.hourCost)}.`)]),
            card([h('How we got there'), el('ul', { class: 'pl-list' }, l.rows.map((r) => el('li', { class: open === r.g ? 'is-open' : '' }, [
                el('div', { class: 'pl-row' }, [pic(LINE[r.g].ic, 32), el('span', { class: 'pl-t' }, [el('b', { text: LINE[r.g].label }), el('small', { text: source(r, l) })]), el('strong', { text: inr(r.y) }),
                    el('button', { type: 'button', class: 'pl-pen', 'data-g': r.g, 'aria-label': `Change ${LINE[r.g].label}`, 'aria-expanded': String(open === r.g), onclick: () => { open = open === r.g ? '' : r.g; draw(); } }, [icon(open === r.g ? 'x' : 'pencil')])]),
                open === r.g ? edit(r, l) : null
            ]))), el('div', { class: 'pl-sum' }, [el('span', { text: l.gst ? 'Bill without GST' : 'Bill' }), el('span', { text: inr(l.income) }), el('span', { text: 'Costs' }), el('span', { text: inr(-l.cost) })]), note('Something not right? Tap the pencil. DrillRig remembers it for your next bores.')]),
            btn('Looks right', { kind: 'pri', cls: 'pl-ok', onclick: () => sh.close() }),
            note('A guide for you, not an account. EMI, papers and service are in the month. Only the owner sees this, and the bill does not change.', 'is-mid')
        ].filter(Boolean));
        paintIcons();
    }
    draw();
    return sh;
}

// ------------------------------------------------------------------ what it has learned
const pillOf = (n) => el('span', { class: `pl-pill ${n >= 6 ? 'is-sure' : n ? 'is-near' : 'is-start'}`, text: n >= 6 ? 'Sure' : n ? 'Close' : 'Start number' });
const from = (n, one, many = `${one}s`) => (n ? `From ${nf(n)} ${n === 1 ? one : many}` : 'Until yours is entered');
function questionCard(app, q, redraw) {
    const ok = (text) => btn(text, { cls: 'pl-half', onclick: () => { setOk(app, q.id); redraw(); } });
    if (q.kind === 'gap') {
        const rig = q.rig ? rigById(q.rig)?.name : '';
        return card([h('One thing looks missing'), el('div', { class: 'pl-row' }, [pic('fuel', 34), el('p', { class: 'pl-say', text: `Little or no diesel is entered${rig ? ` for ${rig}` : ''} from ${shortDay(q.from)} to ${shortDay(q.to)}, but ${q.bores} bores were drilled.` })]),
            el('div', { class: 'pl-two' }, [btn('Add diesel', { kind: 'pri', cls: 'pl-half', onclick: () => openExpenseAdd(app, { place: q.rig, day: q.to, start: 'diesel', onSaved: redraw }) }), ok('Nothing missing')])], 'pl-ask');
    }
    if (q.kind === 'pipe') {
        const size = { p7: '7"', p10: '10"', p5: '5"' }[q.size];
        return card([h('Is this the price of one pipe?'), el('div', { class: 'pl-row' }, [pic('cylinder', 34), el('p', { class: 'pl-say', text: `Stock, ${shortDay(q.day)}: ${inr(q.amount)} for one ${size} pipe. That looks ${q.high ? 'like the price of all the pipes' : 'too low for a whole pipe'}. Until it is right I use a usual price.` })]),
            el('div', { class: 'pl-two' }, [btn('Open Stock', { kind: 'pri', cls: 'pl-half', onclick: () => (q.size === 'p5' ? openFivePipes : openPipeStock)(app, { rigId: q.rig || undefined }) }), ok('It is right')])], 'pl-ask');
    }
    const e = readCash().find((x) => x.id === q.entry && !x.deleted);
    if (!e) return null;
    const fixed = Math.round(q.amount / 10);
    return card([h('One 0 too many?'), el('div', { class: 'pl-row' }, [pic(LINE[q.g].ic, 34), el('p', { class: 'pl-say', text: `${LINE[q.g].label} on ${shortDay(q.day)} is ${inr(q.amount)}. Your usual is about ${ab(q.usual)}.` })]),
        el('div', { class: 'pl-two' }, [e.type === 'diesel' ? btn('Open it', { kind: 'pri', cls: 'pl-half', onclick: () => editFill(app, e) })
            : btn(`Make it ${inr(fixed)}`, { kind: 'pri', cls: 'pl-half', onclick: () => { if (upsertCash(app, { ...e, amount: fixed, updatedAt: new Date().toISOString() })) { cashChanged(); redraw(); } } }), ok('It is right')])], 'pl-ask');
}
export function openLearned(app) {
    if (!canSeePnl()) return null;
    const sh = openSheet({ title: 'What DrillRig has learned', sub: 'From your own entries only', ic: 'target', onClose: () => { for (const e of ['cash', 'stock']) window.removeEventListener(`drillrig:${e}-changed`, draw); window.removeEventListener('drillrig:saved', later); } });
    let soon = 0;
    function draw() {
        const book = bookOf(app);
        const L = book.L;
        const k = known(L);
        const ask = questions(book).map((q) => questionCard(app, q, draw)).find(Boolean);
        const three = [1, 2, 3].map((i) => addMonths(thisMonth(), -i));
        const rest = pnlFor(book, { on: (d) => three.includes(monthOf(d)) }).more;
        const fixed = (key) => { const x = rest.find((r) => r.key === key); return x ? Math.round(x.amount / 3) : 0; };
        const p7 = book.prices.p7.at(-1);
        const rows = [
            ['fuel', 'Diesel', `${nf(k.litres)} litres an hour`, from(L.models.diesel.from, 'entry', 'entries'), L.models.diesel.from],
            ['gauge', 'Speed', `${nf(k.speed)} ft an hour`, from(L.hours.n, 'bore with hours', 'bores with hours'), L.hours.n],
            ['hard-hat', 'Staff', `${ab(k.staff)} a working day`, book.byMarks ? 'From Attendance' : from(L.models.staff.from, 'entry', 'entries'), L.models.staff.from],
            ['utensils', 'Food', `${ab(k.food)} a working day`, from(L.models.food.from, 'entry', 'entries'), L.models.food.from],
            ['drill', 'Bit and hammer', `₹${nf(k.tools)} for every foot`, from(L.models.tools.from, 'purchase'), Math.min(5, L.models.tools.from) + (L.models.tools.from > 8 ? 1 : 0)],
            ['cylinder', 'Casing pipes', p7 ? `${inr(p7.ft)} a foot` : 'No price yet', p7 ? 'The last price you paid' : 'Enter a pipe purchase in Stock', p7 ? 6 : 0],
            fixed('emi') ? ['landmark', 'Loan EMI', `${ab(fixed('emi'))} a month`, 'Last three months', 6] : null,
            fixed('service') ? ['wrench', 'Service and spares', `${ab(fixed('service'))} a month`, 'Last three months, it moves a lot', 3] : null
        ].filter(Boolean);
        const c = checkOf(app);
        sh.body.replaceChildren(...[
            card([el('div', { class: 'pl-row' }, [face(undefined, 'pl-bird'), el('p', { class: 'pl-say is-big', text: 'I learn from what you enter. You do not have to set anything.' })]), note('The more bores you enter, the closer the profit. New entries count more than old ones.')]),
            ask,
            card([h('What DrillRig knows about your cost'), el('ul', { class: 'pl-list' }, rows.map(([ic, t, v, s, n]) => el('li', {}, [el('div', { class: 'pl-row' }, [pic(ic, 32), el('span', { class: 'pl-t' }, [el('small', { text: t }), el('b', { text: v }), el('small', { text: s })]), pillOf(n)])])))]),
            c ? card([h('How near was it?'), el('div', { class: 'pl-pair' }, [el('div', {}, [el('small', { text: 'A month ago it would have said' }), el('strong', { text: ab(c.said) })]), el('div', {}, [el('small', { text: 'You really spent' }), el('strong', { text: ab(c.spent) })])]),
                note(`Diesel${c.staff ? ' and staff' : ''} of your last ${c.bores} bores, in 30 days. ${c.off ? `Off by ₹${c.off} of every ₹100.` : 'Exactly right.'} DrillRig checks itself like this all the time.`)]) : null,
            note('Only the owner sees this. No bill changes.', 'is-mid')
        ].filter(Boolean));
        paintIcons();
    }
    function later() { clearTimeout(soon); soon = setTimeout(() => { if (document.body.contains(sh.body)) draw(); }, 60); }
    draw();
    for (const e of ['cash', 'stock']) window.addEventListener(`drillrig:${e}-changed`, draw);
    window.addEventListener('drillrig:saved', later);
    return sh;
}

// ------------------------------------------------------------------ Month · Bores · Price check
const TABS = [['month', 'Month'], ['bores', 'Bores'], ['price', 'Price check']];
const SORTS = [['new', 'Newest'], ['best', 'Best first'], ['lost', 'Lost money']];
const FIRST = 20;
/** A bar left (lost) or right (earned) of one line, all on one scale. */
function duoBar(v, lo, hi) {
    const all = lo + hi || 1;
    const z = (lo / all) * 100; const w = (Math.abs(v) / all) * 100;
    return el('i', { class: `pl-duo${v < 0 ? ' is-loss' : ''}`, 'aria-hidden': 'true' }, [el('b', { style: v < 0 ? `right:${(100 - z).toFixed(1)}%;width:${w.toFixed(1)}%` : `left:${z.toFixed(1)}%;width:${w.toFixed(1)}%` }), el('u', { style: `left:${z.toFixed(1)}%` })]);
}
const scale = (list) => [Math.max(0, ...list.map((v) => -v)), Math.max(0, ...list)];

export function openPnl(app, { tab = 'month', month = thisMonth(), rig = null } = {}) {
    if (!canSeePnl()) return null;
    const st = { tab, month, rig, sort: 'new', all: false, try: null };
    const events = ['drillrig:cash-changed', 'drillrig:pnl-fixed', 'drillrig:saved'];
    let queued = false;
    const later = () => { if (queued) return; queued = true; setTimeout(() => { queued = false; if (document.body.contains(sh.body)) draw(); }, 60); };
    const sh = openSheet({ title: 'Profit & Loss', sub: 'Only the owner sees this', ic: 'trending-up', onClose: () => events.forEach((e) => window.removeEventListener(e, later)) });
    const go = (change, top = true) => { Object.assign(st, change); draw(); if (top) sh.scroller.scrollTop = 0; };

    const tabs = () => el('div', { class: 'pl-tabs', role: 'tablist' }, TABS.map(([k, t]) => el('button', { type: 'button', role: 'tab', 'aria-selected': String(st.tab === k), text: t, onclick: () => go({ tab: k, all: false }) })));
    const months = () => {
        const last = st.month >= thisMonth();
        return el('div', { class: 'pl-months' }, [
            el('button', { type: 'button', 'aria-label': 'Month before', onclick: () => go({ month: addMonths(st.month, -1), all: false }, false) }, [icon('chevron-left')]),
            el('strong', { text: `${monthFull(st.month)} ${st.month.slice(0, 4)}` }),
            el('button', { type: 'button', 'aria-label': 'Next month', disabled: last, onclick: () => go({ month: addMonths(st.month, 1), all: false }, false) }, [icon('chevron-right')])
        ]);
    };
    const rigs = () => (multiRig() ? rigPick('plRig', rigFilterOptions(), st.rig || 'all', (r) => go({ rig: r === 'all' ? null : r }, false), { title: 'Profit of which rig?' }) : null);
    const learnedLink = (n) => el('button', { type: 'button', class: 'pl-link', onclick: () => openLearned(app) }, [pic('target', 30), el('span', { class: 'pl-t' }, [el('b', { text: 'What DrillRig has learned' }), el('small', { text: n ? 'One thing looks wrong or missing' : 'Litres an hour, staff a day, wear of a foot' })]), n ? el('em', { class: 'pl-dot', text: String(n) }) : null, icon('chevron-right')]);

    function monthPage(book) {
        const x = monthPnl(app, st.month, st.rig);
        const now = st.month === thisMonth();
        const trend = Array.from({ length: 6 }, (_, i) => addMonths(st.month, i - 5)).map((m) => { const y = m === st.month ? x : monthPnl(app, m, st.rig); return { m, v: y.profit, has: Boolean(y.billed || y.fixed) }; });
        const shown = trend.slice(Math.max(0, trend.findIndex((t) => t.has)));
        const before = trend[4];
        const empty = !x.billed && !x.fixed && !x.lines.length;
        const name = monthFull(st.month);
        const beside = before.has && !now ? `${x.profit > before.v * 1.05 ? 'better' : x.profit < before.v * 0.95 ? 'less' : 'the same as'} ${x.profit > before.v * 1.05 || x.profit < before.v * 0.95 ? 'than' : ''} ${monthShort(before.m)}`.replace(/\s+/g, ' ') : '';
        const of100 = x.income > 0 ? Math.round((x.profit / x.income) * 100) : 0;
        const q = questions(book).length;
        if (empty) return [months(), rigs(), card([el('p', { class: 'pl-say', text: `No bill and no expense in ${monthLong(st.month)}.` })]), learnedLink(q)];
        const stock = now && (st.rig === null) ? stockSummary({ entries: readStock(), bills: app.history || [], rigId: null }) : null;
        const left = stock?.tracking ? [['casing1', 'p7'], ['casing2', 'p10']].map(([k, p]) => ({ ft: Math.max(0, stock[k].balance), worth: Math.max(0, stock[k].balance) * (book.prices[p].at(-1)?.ft || 0) })) : [];
        const pipes = left.reduce((t, p) => t + p.ft, 0); const worth = left.reduce((t, p) => t + p.worth, 0);
        const row = (ic, label, v, sub = '', strong = false) => el('li', { class: strong ? 'is-sum' : '' }, [el('div', { class: 'pl-row' }, [ic ? pic(ic, 28) : null, el('span', { class: 'pl-t' }, [el('b', { text: label }), sub ? el('small', { text: sub }) : null]), el('strong', { text: v })])]);
        const usedSub = { diesel: `${x.hours >= 1 ? `${nf(x.hours)} compressor hours` : ''}`, pipes: `${nf(x.lines.reduce((t, l) => t + l.pipeFt, 0))} ft`, tools: `Wear of ${nf(x.feet)} ft`, staff: book.byMarks ? 'From Attendance' : 'Working days', food: '', agent: '' };
        const minus = (n) => inr(-n);
        return [
            months(), rigs(),
            hero(x.profit < 0 ? `Your loss in ${name}${now ? ' so far' : ''}` : `Your profit in ${name}${now ? ' so far' : ''}`, ab(Math.abs(x.profit)), [[x.profit > 0 && of100 ? `₹${of100} of every ₹100 billed` : '', beside].filter(Boolean).join(' · ')], x.profit < 0, 'About'),
            q ? learnedLink(q) : null,
            x.toCollect || (pipes && worth) ? card([
                x.toCollect ? el('div', { class: 'pl-row' }, [pic('wallet', 32), el('p', { class: 'pl-say', text: `${inr(x.toCollect)} of these bills is still to collect.` })]) : null,
                pipes && worth ? el('div', { class: 'pl-row' }, [pic('cylinder', 32), el('p', { class: 'pl-say', text: `${nf(pipes)} ft of casing pipe (${ab(worth)}) is still in Stock. It counts when a bore uses it.` })]) : null
            ].filter(Boolean)) : null,
            card([h('How it adds up'), el('ul', { class: 'pl-list is-tight' }, [
                row('receipt', `${x.bores} bore${x.bores === 1 ? '' : 's'} billed`, inr(x.income), x.gst ? 'GST is not counted: it goes to the government' : ''),
                ...x.used.map((g) => row(g.ic, g.label, minus(g.amount), usedSub[g.g])),
                x.hired ? row('rig', 'Paid for rigs you hired', minus(x.groups.find((g) => g.key === 'hire')?.amount || 0), `${x.hired} bore${x.hired === 1 ? '' : 's'}`) : null,
                x.more.length ? row('', 'Bores earned', inr(x.earned + x.hire), '', true) : null,
                ...x.more.map((g) => row(g.ic, g.label, minus(g.amount))),
                row('', x.profit < 0 ? `Loss of ${name}` : `Profit of ${name}`, inr(x.profit), '', true)
            ].filter(Boolean)), note('Diesel, pipes and bits count when a bore uses them, not on the day you pay.')]),
            multiRig() && st.rig === null ? card([h('Each rig'), el('div', { class: 'pl-rigs' }, (getAccess()?.rigs || []).map((r) => ({ r, y: monthPnl(app, st.month, r.id) })).filter(({ r, y }) => !r.archived || y.billed || y.fixed).map(({ r, y }) =>
                el('button', { type: 'button', onclick: () => go({ rig: r.id }) }, [el('small', { text: r.archived ? `${r.name} (hidden)` : r.name }), el('strong', { class: y.profit < 0 ? 'is-loss' : '', text: ab(y.profit) }), el('span', { text: `${y.bores} bore${y.bores === 1 ? '' : 's'} ${y.earned < 0 ? 'lost' : 'earned'} ${ab(Math.abs(y.earned))}` })]))), note('Office money and rigs you hire belong to no rig: they count only under All rigs.')]) : null,
            shown.length > 1 ? card([h(`Last ${shown.length} months`), trendBars(shown)]) : null,
            card([el('details', { class: 'pl-paid' }, [el('summary', {}, [el('span', { text: 'Money that moved' }), el('small', { text: `Got ${inr(x.got)} · paid out ${inr(x.paidOut)}` })]), el('ul', { class: 'pl-list is-tight' }, x.paidGroups.length ? x.paidGroups.map((g) => el('li', {}, [el('div', { class: 'pl-row' }, [el('span', { class: 'pl-t' }, [el('b', { text: g.label })]), el('strong', { text: inr(g.amount) })])])) : [el('li', { class: 'pl-note', text: 'No expense was entered this month.' })]), note('What was paid this month, also for diesel, pipes and bits that later bores will use.')])]),
            el('div', { class: 'pl-two' }, [btn('Excel', { ic: 'download', cls: 'pl-half', onclick: () => saveFile('xlsx', x) }), btn('PDF', { ic: 'download', cls: 'pl-half', onclick: () => saveFile('pdf', x) })]),
            q ? null : learnedLink(0),
            note('A guide for you, not an account.', 'is-mid')
        ];
    }
    function trendBars(list) {
        const [lo, hi] = scale(list.map((t) => t.v)); const all = lo + hi || 1; const H = 116; const z = (hi / all) * H;
        const kilo = (v) => `${v < 0 ? '−' : ''}${Math.abs(v) >= 100000 ? `${(Math.abs(v) / 100000).toFixed(1)}L` : `${Math.round(Math.abs(v) / 1000)}K`}`;
        return el('div', { class: 'pl-bars' }, list.map(({ m, v }) => {
            const tall = Math.max(2, (Math.abs(v) / all) * H); const up = v >= 0;
            return el('button', { type: 'button', 'aria-pressed': String(m === st.month), 'aria-label': `${monthLong(m)}: ${v < 0 ? 'loss' : 'profit'} about ${ab(Math.abs(v))}`, onclick: () => go({ month: m }) }, [
                el('span', { class: 'pl-plot', style: `height:${H + 44}px`, 'aria-hidden': 'true' }, [el('i', { class: up ? '' : 'is-loss', style: `top:${(22 + (up ? z - tall : z)).toFixed(1)}px;height:${tall.toFixed(1)}px` }), el('em', { style: `top:${(up ? 22 + z - tall - 19 : 22 + z + tall + 3).toFixed(1)}px`, text: kilo(v) }), el('u', { style: `top:${(22 + z).toFixed(1)}px` })]),
                el('small', { 'aria-hidden': 'true', text: monthShort(m) })
            ]);
        }));
    }

    function boresPage(book) {
        const x = monthPnl(app, st.month, st.rig);
        if (!x.lines.length) return [months(), rigs(), card([el('p', { class: 'pl-say', text: `No bore of your own rig in ${monthLong(st.month)}.` })]), learnedLink(questions(book).length)];
        const good = x.lines.length - x.lost.length;
        const lostSum = -x.lost.reduce((t, l) => t + l.profit, 0);
        const depth = byDepth(x.lines);
        const [dl, dh] = scale(depth.map((d) => d.perFt)); const [bl, bh] = scale(x.lines.map((l) => l.profit));
        const list = st.sort === 'best' ? [...x.lines].sort((a, b) => b.profit - a.profit) : st.sort === 'lost' ? [...x.lost].sort((a, b) => a.profit - b.profit) : x.lines;
        const shown = st.all ? list : list.slice(0, FIRST);
        return [
            months(), rigs(),
            card([el('div', { class: 'pl-head' }, [el('div', {}, [el('small', { text: `${x.lines.length} bore${x.lines.length === 1 ? '' : 's'} ${x.earned < 0 ? 'lost' : 'earned'} about` }), el('strong', { class: x.earned < 0 ? 'is-loss' : '', text: ab(Math.abs(x.earned)) })]), el('div', { class: 'is-right' }, [el('small', { text: `${good} made money` }), x.lost.length ? el('b', { text: `${x.lost.length} lost ${ab(lostSum)}` }) : null])]), x.hours >= 1 && x.earned > 0 ? note(`About ${ab(x.earned / x.hours)} from every compressor hour.`) : null]),
            depth.length > 1 ? card([h('What each foot earns, by depth'), el('ul', { class: 'pl-depth' }, depth.map((d) => el('li', {}, [el('span', {}, [el('b', { text: d.label }), el('small', { text: `${d.n} bore${d.n === 1 ? '' : 's'}` })]), duoBar(d.perFt, dl, dh), el('strong', { class: d.perFt < 0 ? 'is-loss' : '', text: signed(d.perFt) })])))]) : null,
            el('div', { class: 'pl-chips', role: 'group' }, SORTS.filter(([k]) => k !== 'lost' || x.lost.length).map(([k, t]) => el('button', { type: 'button', 'aria-pressed': String(st.sort === k), text: t, onclick: () => go({ sort: k, all: false }, false) }))),
            card([el('ul', { class: 'pl-list is-bores' }, shown.map((l) => { const why = whyLow(l, book.L); return el('li', {}, [el('button', { type: 'button', class: 'pl-bore', 'data-id': l.id, onclick: () => openBore(app, l.id) }, [
                el('span', { class: 'pl-bt' }, [el('b', { text: nameOf(l.bill) }), el('strong', { class: l.profit < 0 ? 'is-loss' : '', text: signed(about(l.profit)) })]), duoBar(l.profit, bl, bh),
                el('span', { class: 'pl-bt is-sub' }, [el('small', { text: [shortDay(l.day), depthText(l.bill.snapshot), rigText(l)].filter(Boolean).join(' · ') }), l.perHour === null ? null : el('small', { text: `${ab(l.perHour)} an hour` })]),
                why ? el('small', { class: 'pl-why', text: why }) : null
            ])]); }))]),
            list.length > shown.length ? btn(`Show all ${list.length} bores`, { cls: 'pl-more', onclick: () => go({ all: true }, false) }) : null,
            learnedLink(questions(book).length)
        ];
    }

    function pricePage(book) {
        const u = usualOf(book);
        st.try ||= { ft: u.ft, pipe: u.pipe, rate: u.rate };
        const box = el('div', { class: 'pl-out' });
        const paint = () => {
            const t = tryPrice(book, { ...st.try, sell: u.sell, perFt: u.perFt });
            const loss = t.profit < 0;
            box.replaceChildren(...[
                hero(loss ? 'You would lose' : 'You would earn', ab(Math.abs(t.profit)), [loss ? `Ask at least ₹${nf(t.low)} a foot.` : `₹${nf(t.profit / st.try.ft)} from every foot, before EMI and service`], loss, 'About'),
                card([el('div', { class: 'pl-pair' }, [el('div', {}, [el('small', { text: 'Do not go below' }), el('strong', { text: `₹${nf(t.low)}` }), el('small', { text: 'a foot: no profit, no loss' })]), u.perFt > 0 ? el('div', {}, [el('small', { text: 'For your usual profit' }), el('strong', { text: `₹${nf(t.usual)}` }), el('small', { text: 'a foot' })]) : null])]),
                card([h('What this bore will cost you'), el('ul', { class: 'pl-list is-tight' }, [...t.rows.sort((a, b) => b.y - a.y).map((r) => el('li', {}, [el('div', { class: 'pl-row' }, [pic(LINE[r.g].ic, 28), el('span', { class: 'pl-t' }, [el('b', { text: LINE[r.g].label })]), el('strong', { text: ab(r.y) })])])), el('li', { class: 'is-sum' }, [el('div', { class: 'pl-row' }, [el('span', { class: 'pl-t' }, [el('b', { text: 'Total' })]), el('strong', { text: ab(t.cost) })])])]),
                    note(`About ${Math.round(t.hours * 10) / 10} compressor hours. Casing is sold at ₹${nf(u.sell)} a foot, as on your bills. EMI, papers and service are not in here.`)])
            ]);
        };
        const step = (key, label, ic, by, min, max, unit) => {
            const inp = input(`plTry${key}`, { type: 'text', inputmode: 'numeric', maxlength: '5', value: String(st.try[key]), 'aria-label': `${label}, ${unit}`, ...(key === 'rate' ? { 'data-money': '1' } : {}) });
            const set = (v, write = true) => { st.try[key] = Math.min(max, Math.max(min, Math.round(Number(v) || 0))); if (write) inp.value = String(st.try[key]); paint(); };
            inp.addEventListener('input', () => { if (Number(inp.value) >= min) set(inp.value, false); });
            inp.addEventListener('blur', () => set(inp.value));
            return el('div', { class: 'pl-step' }, [pic(ic, 32), el('span', { class: 'pl-t' }, [el('b', { text: label }), el('small', { text: unit })]), el('button', { type: 'button', 'aria-label': `Less: ${label}`, text: '−', onclick: () => set(st.try[key] - by) }), inp, el('button', { type: 'button', 'aria-label': `More: ${label}`, text: '+', onclick: () => set(st.try[key] + by) })]);
        };
        paint();
        return [card([h('A customer asks your price'), step('ft', 'Depth', 'target', 50, 50, 3000, 'feet'), step('pipe', 'Casing', 'cylinder', 20, 0, 1000, 'feet'), step('rate', 'Your price', 'calculator', 5, 1, 2000, 'rupees a foot')]), box, note('From your own bores. A guide for you, not an account.', 'is-mid')];
    }

    async function saveFile(type, x) {
        const name = `DrillRig-Profit-${fileSafe(monthLong(st.month))}.${type}`;
        const where = st.rig ? rigById(st.rig)?.name || '' : multiRig() ? 'All rigs' : '';
        try {
            const did = type === 'xlsx' ? await shareOrSave(app, new Blob([makeXlsx(sheetsOf(x, monthLong(st.month), where))], { type: XLSX_TYPE }), name, XLSX_TYPE)
                : pdfReady() ? await shareOrSave(app, await tablePdf(pdfOf(app, x, monthLong(st.month), where)), name, 'application/pdf') : sh.say('PDF maker not loaded yet. Check the internet and try again.');
            if (did === 'saved') sh.say(`Saved ${name} in Downloads.`, true);
        } catch { sh.say('Could not make the file. Try again.'); }
    }

    function draw() {
        const book = bookOf(app);
        const page = { month: monthPage, bores: boresPage, price: pricePage }[st.tab](book);
        sh.body.replaceChildren(tabs(), ...page.filter(Boolean));
        paintIcons();
    }
    draw();
    events.forEach((e) => window.addEventListener(e, later));
    return sh;
}

// ------------------------------------------------------------------ files
const cell = (g, l) => l.rows.find((r) => r.g === g)?.y || 0;
/** Excel: how the month adds up, and every bore. */
export function sheetsOf(x, month, where) {
    return [
        { name: 'Month', widths: [36, 16], rows: [[`Profit & Loss ${month}${where ? `, ${where}` : ''}`, 'Rupees'], ['Billed without GST', x.income], ...x.used.map((g) => [g.label, -g.amount]), ...(x.hired ? [['Paid for rigs you hired', -(x.groups.find((g) => g.key === 'hire')?.amount || 0)]] : []), ['Bores earned', x.earned + x.hire], ...x.more.map((g) => [g.label, -g.amount]), [x.profit < 0 ? 'Loss' : 'Profit', x.profit], ['', ''], ['A guide, not an account: diesel, pipes and bits count when a bore uses them.', '']] },
        { name: 'Bores', widths: [12, 12, 24, 10, 12, 12, 12, 14, 12, 12, 12, 12, 12], rows: [['Date', 'Bill no', 'Customer', 'Feet', 'Hours', 'Bill', ...LINES.map((g) => g.label), 'Profit'], ...x.lines.map((l) => [l.day.split('-').reverse().join('/'), l.bill.billNo || '', nameOf(l.bill), l.ft, l.hours, l.income, ...LINES.map((g) => cell(g.g, l)), Math.round(l.profit)])] }
    ];
}
export function pdfOf(app, x, month, where) {
    const c = (label, w, num = false) => ({ label, w, num });
    const f = (g) => x.lines.reduce((t, l) => t + cell(g, l), 0);
    return {
        company: app.brand?.companyName || 'Profit & Loss', sub: where, title: 'Profit & Loss', period: month,
        boxes: [['Billed', inr(x.income)], ['Bores earned', inr(x.earned + x.hire)], ...x.more.slice(0, 3).map((g) => [g.label, inr(-g.amount)]), [x.profit < 0 ? 'Loss' : 'Profit', `About ${ab(Math.abs(x.profit))}`]],
        cols: [c('Date', 9), c('Bill no', 9), c('Customer', 19), c('Feet', 7, true), c('Bill', 10, true), ...LINES.map((g) => c(g.label, 10, true)), c('Profit', 10, true)],
        rows: x.lines.map((l) => [l.day.split('-').reverse().join('/'), l.bill.billNo || '', nameOf(l.bill), nf(l.ft), inr(l.income), ...LINES.map((g) => inr(cell(g.g, l))), inr(l.profit)]),
        foot: ['Total', '', `${x.lines.length} bores`, nf(x.feet), inr(x.lines.reduce((t, l) => t + l.income, 0)), ...LINES.map((g) => inr(f(g.g))), inr(x.earned)],
        note: `${x.more.length ? `Not in a bore: ${x.more.map((g) => `${g.label} ${inr(g.amount)}`).join(', ')}. ` : ''}${x.profit < 0 ? 'Loss' : 'Profit'} of the month: ${inr(x.profit)}. A guide, not an account: diesel, pipes and bits count when a bore uses them.`
    };
}
