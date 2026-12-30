// "Give advance" / "Pay wages" form for one worker: the ONE form for staff money (owner rule,
// 20 Dec 2026: one form per thing, other screens link to it). Used by Attendance & wages, the Expenses
// tiles and the staff person page. Money given here is a cash entry (type 'advance' | 'wage' with
// workerId), so it also leaves the giver's cash in hand.
// 22 Dec 2026 (canvas L2): amount big, "Who gave the money?" (owner / office only: whoGave.js), how, date,
// note, and one line that says whose cash it leaves.
import { STORAGE_KEYS, storage } from '../../data/storage.js';
import { el, btn, field, input, seg, openSheet } from '../../ui/sheet.js';
import { paintIcons } from '../../ui/icon.js';
import { workerLabel, todayYmd } from './workersMath.js';
import { PAID_BY, askTwice, entryTitle, makeEntry, inr, twiceText } from '../cash/cashMath.js';
import { whoGave, cashHint } from '../cash/whoGave.js';

const readCash = () => storage.getList(STORAGE_KEYS.cash) || [];
const save = (app, key, list) => (app?.saveToStorage ? app.saveToStorage(key, list) : (storage.setList(key, list), true));
const WORD = { advance: 'advance', wage: 'wages' };

/**
 * The form element. onSaved(entry) runs after it is saved; onCancel when Cancel is tapped.
 * suggested = amount filled in (e.g. what is owed on Pay wages). start = typed already, on another person or in Add
 * expense: { amount, paidBy, date, note, who }. existing = the entry this one is written over (Add expense, Change).
 * The element's typed() gives what is in the form now.
 */
export function moneyForm(app, w, type, { suggested = '', start = {}, existing = null, onCancel, onSaved } = {}) {
    const uid = `${String(w.id || '').slice(-6)}${type}`;
    let paidBy = start.paidBy || 'cash';
    let byHand = Boolean(start.amount);
    let saved = false;
    const twice = askTwice();
    const amount = input(`atAmt${uid}`, { 'data-money': '1', type: 'number', inputmode: 'numeric', min: '1', step: '1', placeholder: '0', value: start.amount || suggested || '', 'aria-label': 'Amount in rupees' });
    const day = input(`atDay${uid}`, { type: 'date', value: start.date || todayYmd(), max: todayYmd() });
    const note = input(`atNote${uid}`, { type: 'text', maxlength: '200', placeholder: 'Optional', value: start.note || '' });
    const err = el('p', { class: 'tt-msg', role: 'alert', hidden: true });
    const hint = el('p', { class: 'lg-hint' });
    const memo = new Map();
    const who = whoGave({ start: start.who, rig: () => w.rigId || null, onChange: () => paint() });
    const go = btn('Save', {
        kind: 'pri', ic: 'check', cls: 'lg-wide at-save',
        onclick: () => {
            if (saved) return; // two quick taps = one entry
            const res = makeEntry({ type, workerId: w.id, workerName: workerLabel(w), amount: amount.value, date: day.value, paidBy, note: note.value, rigId: w.rigId || null }, { me: who.who(), existing });
            if (res.error) { err.hidden = false; err.textContent = res.error; return; }
            const hit = twice(readCash(), res.entry);
            if (hit) { err.hidden = false; err.textContent = twiceText(hit, entryTitle(hit), who.who()); return; }
            if (!save(app, STORAGE_KEYS.cash, [res.entry, ...readCash().filter((x) => x.id !== res.entry.id)])) return; // storage full: the app says so
            saved = true;
            onSaved?.(res.entry, `${type === 'advance' ? 'Advance' : 'Wages'} ${inr(res.entry.amount)} to ${w.name} saved.`);
        }
    });
    const goText = go.querySelector('span');
    function paint() {
        const n = Math.round(Number(amount.value) || 0);
        goText.textContent = `Save ${n > 0 ? `${inr(n)} ` : ''}${WORD[type]}`;
        hint.textContent = cashHint(app, { amount: n, paidBy, who: who.who(), memo });
        err.hidden = true;
    }
    amount.addEventListener('input', () => { byHand = Boolean(amount.value); paint(); });
    paint();
    const form = el('div', { class: 'lg-stack at-money' }, [
        el('div', {}, [el('label', { class: 'lg-lab', for: amount.id, text: 'Amount' }), el('div', { class: 'lg-amtbox' }, [el('span', { 'aria-hidden': 'true', text: '₹' }), amount])]),
        who.el,
        el('div', {}, [el('span', { class: 'lg-lab', text: 'How?' }), seg(`atPaid${uid}`, PAID_BY, paidBy, (k) => { paidBy = k; paint(); })]),
        el('div', { class: 'tt-fields is-half' }, [field(day.id, 'Date', day), field(note.id, 'Note', note)]),
        hint, err, go,
        onCancel ? btn('Cancel', { cls: 'tt-wide', onclick: () => onCancel() }) : null
    ]);
    form.typed = () => ({ amount: byHand ? amount.value : '', paidBy, date: day.value, note: note.value, who: who.who().id });
    return form;
}

/** The same form as its own popup (staff page). */
export function openMoneyForm(app, w, type, { sub = '', suggested = '', onSaved } = {}) {
    const sheet = openSheet({ title: type === 'advance' ? 'Give advance' : 'Pay wages', sub: sub || workerLabel(w), ic: type === 'advance' ? 'hand-coins' : 'indian-rupee', save: { head: false, onSave: () => sheet.body.querySelector('.at-save')?.click() } });
    sheet.body.append(moneyForm(app, w, type, { suggested, onSaved: (entry, text) => { sheet.close(); onSaved?.(entry, text); } }));
    paintIcons();
    setTimeout(() => sheet.body.querySelector('input[id^="atAmt"]')?.focus(), 80);
    return sheet;
}
