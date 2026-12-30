// The Month and Year side of the Expenses page (owner picked A, 30 Dec 2026, canvas "Chittu alive and Expenses by month"):
//   ‹ December 2026 ›, what was spent beside the time before, where it went, then every day (Year: every month).
//   A tap on a day opens that day, on a month that month, on a thing (Tea) its lines.
// The numbers: spendPeriods.js. The page itself, the rig, the person and Add expense: expensesPage.js.
import { icon, paintIcons } from '../../ui/icon.js';
import { el, label, openSheet } from '../../ui/sheet.js';
import { shortDate } from '../tools/toolsMath.js';
import { entryLine, entryTitle, inr } from './cashMath.js';
import { groupKey, keyOf, monthName, stepKey, titleOf } from './spendPeriods.js';
import { namePic } from './expenseStore.js';

export const VIEWS = [{ key: 'day', label: 'Day' }, { key: 'month', label: 'Month' }, { key: 'year', label: 'Year' }];
const THINGS = 8; // the most money first; the small ones wait under "Show all"
const LINES = 60;
const many = (n, one, more) => `${n.toLocaleString('en-IN')} ${n === 1 ? one : more}`;
/** A big sum on a 360 px phone: smaller letters, never cut. */
export const bigSum = (v) => { const t = inr(v); return el('strong', { class: `ex-big${t.length > 12 ? ' is-xl' : t.length > 9 ? ' is-l' : ''}`, text: t }); };
const bar = (part, all) => el('span', { class: 'ex-w-bar', 'aria-hidden': 'true' }, [el('i', { style: `width:${all > 0 && part > 0 ? Math.max(1.5, Math.min(100, (part / all) * 100)).toFixed(1) : 0}%` })]);

/** ‹ December 2026 ›; a tap on the name of a month opens its year (every month in one list). */
export function periodBar({ view, key, today, first, go, openYear }) {
    const now = keyOf(view, today);
    const arrow = (n, off, text) => el('button', { type: 'button', class: 'tt-icon-btn', 'aria-label': text, disabled: off, onclick: () => go(stepKey(view, key, n)) }, [icon(n < 0 ? 'chevron-left' : 'chevron-right')]);
    const name = view === 'month'
        ? el('button', { type: 'button', class: 'ex-date-l', 'aria-label': `${titleOf(view, key)}. Show the year`, onclick: () => openYear(key.slice(0, 4)) }, [el('span', { text: titleOf(view, key) })])
        : el('div', { class: 'ex-date-l' }, [el('span', { text: key })]);
    return el('div', { class: 'ex-date' }, [arrow(-1, !first || key <= first, view === 'year' ? 'Year before' : 'Month before'), name, arrow(1, key >= now, view === 'year' ? 'Next year' : 'Next month')]);
}

/** The lines of one thing (Tea in December 2026); a tap on a line opens its day. */
function openThing(list, { title, when, pic, holderId, place, onDay }) {
    const lines = list.slice().sort((a, b) => b.date.localeCompare(a.date) || String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    const sheet = openSheet({ title, sub: `${when} · ${inr(lines.reduce((t, e) => t + (Number(e.amount) || 0), 0))}`, ic: 'wallet' });
    const card = el('div', { class: 'tt-card ex-lines' });
    let n = 0;
    const more = el('button', { type: 'button', class: 'lg-next', onclick: () => draw() });
    const draw = () => {
        for (const e of lines.slice(n, n + LINES)) {
            const own = entryTitle(e);
            card.append(el('button', { type: 'button', class: 'ex-ln', onclick: () => { sheet.close(); onDay(e.date); } }, [
                pic(e), el('span', { class: 'tt-row-main' }, [el('strong', { text: shortDate(e.date) }), el('small', { text: [own === title ? '' : own, place(e), !holderId && e.holderName ? `by ${e.holderName}` : '', entryLine(e)].filter(Boolean).join(' · ') })]),
                el('b', { text: e.type === 'diesel' && !e.amount ? `${e.litres} L` : inr(e.amount) }), icon('chevron-right')
            ]));
        }
        n += LINES;
        if (lines.length > n) more.textContent = `Show more · ${lines.length - n} left`; else more.remove();
        paintIcons();
    };
    sheet.body.append(card, more);
    draw();
    sheet.scroller.scrollTop = 0;
}

/**
 * Everything under the bar. list = the entries of the chosen rig (or all rigs); st = { pick, allThings } kept by the page.
 * art(e) = the picture name of an expense; place(e) = the rig's name when all rigs are shown.
 */
export function periodBody({ list, data, view, key, holderId, art, place, st, again, onDay, onMonth }) {
    const { sum, before, parts, top, span } = data;
    const name = view === 'year' ? key : monthName(key);
    const diff = sum.total - before.total;
    const prevName = view === 'year' ? before.key : monthName(before.key);
    const out = [el('div', { class: 'ex-hero' }, [
        el('div', {}, [el('small', { text: `Spent in ${name}` }), bigSum(sum.total), el('span', { text: many(sum.count, 'entry', 'entries') })]),
        el('div', { class: 'ex-prev' }, [el('small', { text: before.till ? `${prevName}, till ${view === 'year' ? shortDate(before.till).replace(/ \d{4}$/, '') : Number(before.till.slice(8))}` : prevName }), bigSum(before.total),
            el('span', { text: !before.total ? 'Nothing spent' : !diff ? 'The same' : `${inr(Math.abs(diff))} ${diff > 0 ? 'more' : 'less'} ${span.running ? 'now' : `in ${name}`}` })])
    ])];
    if (sum.moved) out.push(el('p', { class: 'ex-month', text: `${sum.moved > 0 ? 'Stock from other rigs' : 'Stock to other rigs'} ${inr(sum.moved)} is in it, not cash` }));
    if (!sum.count) return [...out, label(`Where it went`), el('p', { class: 'tt-empty', text: `Nothing was spent in ${titleOf(view, key)}.` })];

    // every month of the year first: a list, the latest on top
    if (view === 'year') {
        out.push(label('Month by month'), el('div', { class: 'tt-card ex-where' }, parts.map((m) => el('button', { type: 'button', class: `ex-w is-month${m === top ? ' is-top' : ''}`, 'data-month': m.key, onclick: () => onMonth(m.key) }, [
            el('span', { class: 'ex-w-m' }, [el('span', { class: 'ex-w-t' }, [el('strong', { text: monthName(m.key) }), el('b', { text: inr(m.amount) })]), bar(m.amount, top?.amount || 0), el('small', { text: `${many(m.count, 'entry', 'entries')}${m === top && parts.length > 1 ? ' · the most' : ''}` })]), icon('chevron-right')
        ]))));
    }

    // where it went
    const inIt = list.filter((e) => e.date >= span.start && e.date <= span.end && groupKey(e) && (!holderId || e.holderId === holderId));
    const firstOf = new Map();
    for (const e of inIt) if (!firstOf.has(groupKey(e))) firstOf.set(groupKey(e), e);
    const pic = (e, n = 30) => namePic(e.type === 'expense' ? { label: e.categoryLabel, ic: art(e) } : { ic: e.type === 'diesel' ? 'fuel' : 'hand-coins' }, n);
    const all = sum.total - sum.moved;
    const things = st.allThings ? sum.byCategory : sum.byCategory.slice(0, THINGS);
    out.push(label('Where it went'), el('div', { class: 'tt-card ex-where' }, things.map((g) => el('button', {
        type: 'button', class: 'ex-w', 'data-thing': g.key,
        onclick: () => openThing(inIt.filter((e) => groupKey(e) === g.key), { title: g.label, when: titleOf(view, key), pic, holderId, place, onDay })
    }, [pic(firstOf.get(g.key)), el('span', { class: 'ex-w-m' }, [
        el('span', { class: 'ex-w-t' }, [el('strong', { text: g.label }), el('b', { text: inr(g.amount) })]), bar(g.amount, all),
        el('small', { text: [g.key === 'diesel' && sum.diesel.litres ? `${sum.diesel.litres.toLocaleString('en-IN')} L` : '', many(g.count, 'entry', 'entries'), all > 0 && g.amount ? `${Math.max(1, Math.round((g.amount / all) * 100))}%` : ''].filter(Boolean).join(' · ') })
    ])]))));
    if (things.length < sum.byCategory.length) out.push(el('button', { type: 'button', class: 'lg-next', text: `Show all · ${sum.byCategory.length - things.length} more`, onclick: () => { st.allThings = true; again(); } }));

    // every day of the month: a tap picks the day, the line below opens it (31 bars are too thin to open one by mistake)
    if (view === 'year' || !top) return out;
    const picked = parts.find((d) => d.key === st.pick) || top;
    const say = el('button', { type: 'button', class: 'ex-dayline' });
    const bars = parts.map((d) => el('button', { type: 'button', class: `ex-d${d === top ? ' is-top' : ''}`, tabindex: '-1', 'data-day': d.key, 'aria-label': `${shortDate(d.key)} ${inr(d.amount)}`, onclick: () => { st.pick = d.key; show(d); } }, [el('i', { style: `height:${d.amount > 0 ? Math.max(5, (d.amount / top.amount) * 100).toFixed(1) : 2}%` })]));
    const show = (d) => {
        bars.forEach((b) => b.classList.toggle('is-on', b.dataset.day === d.key));
        say.replaceChildren(el('span', {}, [el('strong', { text: `${Number(d.key.slice(8))} ${name}` }), el('small', { text: d === top ? 'the most in one day' : d.amount ? 'spent on this day' : 'nothing spent' })]), el('b', { text: inr(d.amount) }), icon('chevron-right'));
        say.setAttribute('aria-label', `${shortDate(d.key)} ${inr(d.amount)}. Open this day`);
        say.onclick = () => onDay(d.key);
        paintIcons();
    };
    show(picked);
    const n = parts.length;
    out.push(label('Day by day'), el('div', { class: 'tt-card ex-days' }, [el('div', { class: 'ex-bars', style: `grid-template-columns:repeat(${n},minmax(0,1fr))` }, bars),
        el('div', { class: 'ex-axis', 'aria-hidden': 'true' }, [1, 10, 20, n].map((x) => el('span', { text: String(x), style: `left:${(((x - 0.5) / n) * 100).toFixed(1)}%` }))), say]));
    return out;
}
