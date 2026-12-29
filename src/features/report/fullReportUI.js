// The parts of the Full report page (dashboard.html) made for many entries (owner, 29 Dec 2026): the month to look at,
// one line for each month, and the bills folded by month (or day) with a search. Text goes in as text, never as HTML.
import { boreCount } from '../../core/bores.js';
import { el } from '../../ui/sheet.js';
import { icon } from '../../ui/icon.js';
import { addMonths, inr, monthLong } from '../money/moneyMath.js';
import { billDay, dueOf, parseYmd, totalOf } from './reportMath.js';
import { findBills, groupBills } from './monthRows.js';

const many = (n, one, more) => `${n.toLocaleString('en-IN')} ${n === 1 ? one : more}`;
const shortDay = (d) => (d ? parseYmd(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: '2-digit' }) : '');

/** ‹ Dec 2026 › : host gets it once; paint(month or '') after each change. months = monthsWith(). */
export function monthStepper(host, months, onPick) {
    const oldest = months[months.length - 1];
    const newest = months[0];
    let now = '';
    const text = el('strong');
    const list = el('select', { 'aria-label': 'Choose a month', id: 'frMonth', onchange: () => { if (list.value) onPick(list.value); } }, [el('option', { value: '', text: 'Choose a month' }), ...months.map((m) => el('option', { value: m, text: monthLong(m) }))]);
    const step = (n) => { const m = now ? addMonths(now, n) : newest; if (m >= oldest && m <= newest) onPick(m); };
    const back = el('button', { type: 'button', 'aria-label': 'Month before', onclick: () => step(-1) }, [icon('chevron-left')]);
    const next = el('button', { type: 'button', 'aria-label': 'Next month', onclick: () => step(1) }, [icon('chevron-right')]);
    host.replaceChildren(back, el('label', {}, [icon('calendar'), text, icon('chevron-down'), list]), next);
    return (month) => {
        now = month;
        host.classList.toggle('is-on', Boolean(month));
        text.textContent = month ? monthLong(month) : 'Choose a month';
        list.value = months.includes(month) ? month : '';
        back.disabled = Boolean(month) && month <= oldest;
        next.disabled = Boolean(month) && month >= newest;
    };
}

const MONTHS = 12;
/** One line for each month; a tap opens that month. t = periodRows(). */
export function monthList(host, t, { spending = true, onPick }) {
    let shown = MONTHS;
    const nums = (x) => el('span', { class: 'fr-m-sub' }, [el('span', { text: `Received ${inr(x.got)}` }), ...(spending ? [el('span', { text: `Spent ${inr(x.spent)}` }), el('b', { class: x.left < 0 ? 'is-neg' : '', text: `Left ${inr(x.left)}` })] : [el('b', { class: x.due ? 'is-neg' : '', text: x.due ? `To collect ${inr(x.due)}` : 'All paid' })])]);
    const top = (name, x) => el('span', { class: 'fr-m-top' }, [el('strong', { text: name }), el('small', { text: `${many(x.bills, 'bill', 'bills')} · ${x.feet.toLocaleString('en-IN')} ft` }), el('b', { text: inr(x.billed) })]);
    function draw() {
        const left = t.rows.length - shown;
        host.replaceChildren(...[
            ...t.rows.slice(0, shown).map((x) => el('button', { type: 'button', class: 'fr-m', 'data-month': x.key, onclick: () => onPick(x.key) }, [top(x.label, x), nums(x)])),
            left > 0 ? el('button', { type: 'button', class: 'fr-more', text: `Show ${left} older`, onclick: () => { shown = t.rows.length; draw(); } }) : null,
            t.rows.length > 1 ? el('div', { class: 'fr-m is-total' }, [top('Total', t.total), nums(t.total)]) : null
        ].filter(Boolean));
    }
    draw();
}

const PAGE = 30;
/** Bills of these dates. wa(phone) = digits for a link. Keeps its search and "Not paid" while the dates change. */
export function billList(host, { wa, onDraw }) {
    const st = { text: '', state: 'all', key: '', open: new Set(), shown: new Map() };
    let bills = [];
    let range = null;
    const find = el('input', { type: 'search', id: 'frFind', maxlength: '60', placeholder: 'Search name, bill no., place, mobile', 'aria-label': 'Search bills', enterkeyhint: 'search' });
    let timer = null;
    find.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => { st.text = find.value; st.shown.clear(); draw(); }, 150); });
    const chips = [['all', 'All'], ['due', 'Not paid'], ['paid', 'Paid']].map(([k, label]) => el('button', { type: 'button', 'data-state': k, onclick: () => { st.state = k; st.shown.clear(); draw(); } }, [el('span', { text: label }), el('b')]));
    const sum = el('p', { class: 'fr-sum', role: 'status' });
    const list = el('div', { class: 'fr-groups' });
    host.replaceChildren(find, el('div', { class: 'fr-chips', role: 'group', 'aria-label': 'Which bills?' }, chips), sum, list);

    function row(b) {
        const s = b.snapshot || {}; const due = Math.round(dueOf(b)); const no = wa(b.custPhone); const n = boreCount(s);
        const say = `Hello ${b.custName || ''}, a gentle reminder: your borewell bill balance is ${inr(due)}. Thank you.`;
        return el('details', { class: 'bore-item' }, [
            el('summary', {}, [
                el('span', { class: 'fr-b-l' }, [el('strong', { text: b.custName || 'Direct Customer' }), el('small', { text: [b.billNo, shortDay(billDay(b)), b.custLocation].filter(Boolean).join(' · ') })]),
                el('span', { class: 'fr-b-r' }, [el('strong', { text: inr(totalOf(b)) }), el('small', { class: due ? 'is-due' : 'is-paid', text: due ? `To collect ${inr(due)}` : 'Paid' })])
            ]),
            el('div', { class: 'fr-b-more' }, [
                el('span', { text: [n > 1 ? `${n} bores` : s.drillingType === 'repair' ? 'Re-bore' : 'New bore', `${(Number(s.totalDepth) || 0).toLocaleString('en-IN')} ft`, Number(s.pvc7Length) ? `7" pipe ${Number(s.pvc7Length)} ft` : '', Number(s.pvc10Length) ? `10" pipe ${Number(s.pvc10Length)} ft` : ''].filter(Boolean).join(' · ') }),
                no ? el('span', { class: 'fr-b-act' }, [el('a', { href: `tel:+${no}`, text: 'Call' }), due ? el('a', { href: `https://wa.me/${no}?text=${encodeURIComponent(say)}`, target: '_blank', rel: 'noopener', text: 'Remind on WhatsApp' }) : null]) : null
            ])
        ]);
    }
    function group(g, folds) {
        const open = !folds || st.open.has(g.key);
        const max = st.shown.get(g.key) || PAGE;
        const head = [el('strong', { text: g.label }), el('small', { text: many(g.bills.length, 'bill', 'bills') }), el('span', {}, [el('b', { text: inr(g.billed) }), g.due > 0 ? el('small', { class: 'is-due', text: `To collect ${inr(g.due)}` }) : null])];
        const left = g.bills.length - max;
        return el('section', { class: `fr-g${open ? ' is-open' : ''}`, 'data-group': g.key }, [
            folds ? el('button', { type: 'button', class: 'fr-g-h', 'aria-expanded': String(open), onclick: () => { if (open) st.open.delete(g.key); else st.open.add(g.key); draw(); } }, [...head, icon('chevron-down')]) : el('div', { class: 'fr-g-h' }, head),
            ...(open ? [...g.bills.slice(0, max).map(row), left > 0 ? el('button', { type: 'button', class: 'fr-more', text: `Show ${Math.min(PAGE, left)} more (${left.toLocaleString('en-IN')} left)`, onclick: () => { st.shown.set(g.key, max + PAGE); draw(); } }) : null] : [])
        ]);
    }
    let days = PAGE; // one busy month: the days come a page at a time too
    function draw() {
        const byText = findBills(bills, { text: st.text });
        const now = findBills(byText, { state: st.state });
        const due = findBills(byText, { state: 'due' }).length;
        const count = { all: byText.length, due, paid: byText.length - due };
        chips.forEach((c) => { const on = c.dataset.state === st.state; c.classList.toggle('is-on', on); c.setAttribute('aria-pressed', String(on)); c.lastElementChild.textContent = count[c.dataset.state].toLocaleString('en-IN'); });
        const owe = now.reduce((t, b) => t + dueOf(b), 0);
        sum.textContent = now.length ? `${many(now.length, 'bill', 'bills')} · ${inr(now.reduce((t, b) => t + totalOf(b), 0))}${owe ? ` · to collect ${inr(owe)}` : ''}` : bills.length ? 'No bill fits this search.' : 'No final bills in these dates.';
        const groups = groupBills(now, range);
        const folds = !st.text.trim() && groups.length > 1 && groups[0].key.length === 7; // months fold; days, and what a search found, do not
        list.replaceChildren(...groups.slice(0, days).map((g) => group(g, folds)), ...(groups.length > days ? [el('button', { type: 'button', class: 'fr-more', text: 'Show more days', onclick: () => { days += PAGE; draw(); } })] : []));
        onDraw?.();
    }
    return (next, r, key) => {
        bills = next; range = r;
        if (key !== st.key) { st.key = key; st.shown.clear(); days = PAGE; st.open = new Set(next.length ? [billDay(next[0]).slice(0, 7)] : []); } // the newest month is open
        draw();
    };
}
