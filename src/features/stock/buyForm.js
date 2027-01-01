// The parts every "Buy …" page is made of (owner's pick A, 1 Jan 2027): one order for pipes, bits, hammers, diesel and
// other items. What → how many and the price → which shop → paid how → Save at the bottom, saying what it saves.
//   card(kids)                                 a white box
//   shopPick(app, { value, kind, onChange })   the last two shops of this kind, "+ New" or "All shops"
//   dayBill({ id, date, billNo, extra })       "Today" and "Bill number" as two buttons; a box opens only when needed
//   buyFoot({ cls, onSave })                   what and how much on the left, Save on the right
import { el, input } from '../../ui/sheet.js';
import { icon } from '../../ui/icon.js';
import { inr } from '../../ui/ledger.js';
import { picks, pic3d } from '../../ui/picks.js';
import { todayYmd } from '../workers/workersMath.js';
import { shortDate } from '../tools/toolsMath.js';
import { openDealerForm, openDealerList } from '../dealers/dealerPick.js';
import { booksNow, dealerMoney } from '../dealers/dealerStore.js';
import { cleanName, findBook } from '../dealers/dealerMath.js';

export const card = (kids, cls = '') => el('div', { class: `by-card${cls ? ` ${cls}` : ''}` }, kids.filter(Boolean));
export const lab = (text, id = '') => (id ? el('label', { class: 'by-lab', for: id, text }) : el('span', { class: 'by-lab', text }));
export const two = (a, b) => el('div', { class: 'by-two' }, [a, b]);
export const cell = (text, box, id = '') => el('div', { class: 'by-cell' }, [lab(text, id), box]);
/** ₹ before the number. */
export const rupeeBox = (inp) => el('div', { class: 'by-rs' }, [el('span', { 'aria-hidden': 'true', text: '₹' }), inp]);

/** value: null = the person took the shop off; '' = not said yet, then the last shop of this kind is on. */
export function shopPick(app, { value = '', kind = '', onChange, text = 'Shop' } = {}) {
    let name = cleanName(value || '');
    const all = () => booksNow(app).filter((b) => !b.hidden || cleanName(b.name) === name);
    const fits = (b) => (kind && b.sells.includes(kind) ? 0 : 1);
    if (!name && value !== null) name = all().find((b) => !fits(b))?.name || '';
    const due = el('p', { class: 'by-due' });
    const set = (n) => { name = cleanName(n); paint(); onChange?.(name); };
    const row = picks('shop', [], '', (k) => { name = k; paint(); onChange?.(name); }, { off: true, label: 'Which shop?' });
    function paint() {
        const books = all();
        const mine = name ? findBook(books, name) : null;
        if (mine) name = mine.name;
        const top = [...books].sort((a, b) => fits(a) - fits(b)).slice(0, 2);
        if (name && !top.some((b) => b.name === name)) top.splice(top.length > 1 ? 1 : 0, 1, { name });
        const few = books.length < 3;
        row.set([...top.map((b) => ({ key: b.name, label: b.name })), { key: '+', label: few ? '+ New' : 'All shops', more: () => (few ? openDealerForm(app, { kind, onSaved: (d) => set(d.name) }) : openDealerList(app, { value: name, kind, onPick: set })) }], name);
        due.hidden = !(mine?.due > 0 && dealerMoney());
        due.textContent = due.hidden ? '' : `${inr(mine.due)} to pay here already`;
    }
    paint();
    return { el: el('div', {}, [lab(text), row.el, due]), value: () => name, set, refresh: paint };
}

/** Two buttons in one row; a box under them opens only when it is asked for. */
export function dayBill({ id, date = '', billNo = '', noteText = 'Bill number', max = '30', placeholder = 'e.g. A-118', dateId = `${id}Date`, textId = `${id}Bill`, extra = [] } = {}) {
    const dateIn = input(dateId, { type: 'date', class: 'by-date', value: date || todayYmd(), max: todayYmd(), 'aria-label': 'Date' });
    const textIn = input(textId, { type: 'text', maxlength: max, placeholder, value: billNo, 'aria-label': noteText });
    const dayText = el('b');
    const day = () => { if (dateIn.min && dateIn.value && dateIn.value < dateIn.min) dateIn.value = dateIn.min; const d = dateIn.value || todayYmd(); dayText.textContent = d === todayYmd() ? 'Today' : shortDate(d); };
    dateIn.addEventListener('input', day);
    dateIn.addEventListener('change', () => { if (!dateIn.value) dateIn.value = todayYmd(); day(); }); // Reset in the phone's calendar: today again
    const billText = el('b');
    const paintText = () => { const v = textIn.value.trim(); billText.textContent = v && textIn.hidden ? v : noteText; open.classList.toggle('is-on', !textIn.hidden || Boolean(v)); };
    const open = el('button', { type: 'button', class: 'by-chip', onclick: () => { textIn.hidden = !textIn.hidden; paintText(); if (!textIn.hidden) textIn.focus(); } }, [pic3d('receipt', 22), billText]);
    textIn.hidden = !billNo;
    day(); paintText();
    return {
        el: el('div', { class: 'by-day' }, [el('div', { class: 'by-chips' }, [el('label', { class: 'by-chip' }, [pic3d('calendar-check', 22), dayText, dateIn]), open, ...extra]), textIn]),
        dateIn, textIn, refresh: day
    };
}

/** The bar at the bottom: "10 pipes, cash" over the amount, and Save. set(what, amount | text). */
export function buyFoot({ cls = '', onSave, text = 'Save' } = {}) {
    const what = el('small');
    const sum = el('strong');
    const save = el('button', { type: 'button', class: `by-save ${cls}`.trim(), onclick: onSave, text });
    return {
        el: el('div', { class: 'by-foot' }, [el('span', { class: 'by-sum' }, [what, sum]), save]), save,
        set: (w, n) => { what.textContent = w; sum.textContent = typeof n === 'number' ? inr(n) : n; }
    };
}
/** Under a form that was opened from "What did you buy?". */
export const otherLink = (onclick) => el('button', { type: 'button', class: 'by-other', onclick }, [icon('chevron-left'), el('span', { text: 'Bought something else' })]);
