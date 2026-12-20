// "Give advance" / "Pay wages" form for one worker: the ONE form for staff money (owner rule,
// 20 Dec 2026: one form per thing, other screens link to it). Used by Attendance & wages and by
// the staff person page. Money given here is a cash entry (type 'advance' | 'wage' with workerId),
// so it also leaves the payer's cash in hand.
import { STORAGE_KEYS, storage } from '../../data/storage.js';
import { currentUser } from '../../cloud/access.js';
import { el, btn, field, input, seg } from '../../ui/sheet.js';
import { workerLabel, todayYmd } from './workersMath.js';
import { PAID_BY, LOCAL_HOLDER, makeEntry, inr } from '../cash/cashMath.js';

const readCash = () => storage.getList(STORAGE_KEYS.cash) || [];
const save = (app, key, list) => (app?.saveToStorage ? app.saveToStorage(key, list) : (storage.setList(key, list), true));

/**
 * The form element. onSaved(entry) runs after it is saved; onCancel when Cancel is tapped.
 * suggested = amount filled in (e.g. what is owed on Pay wages).
 */
export function moneyForm(app, w, type, { suggested = '', onCancel, onSaved } = {}) {
    const uid = `${w.id.slice(-6)}${type}`;
    let paidBy = 'cash';
    const amount = input(`atAmt${uid}`, { type: 'number', inputmode: 'numeric', min: '1', step: '1', placeholder: 'e.g. 1000', value: suggested || '' });
    const day = input(`atDay${uid}`, { type: 'date', value: todayYmd(), max: todayYmd() });
    const note = input(`atNote${uid}`, { type: 'text', maxlength: '200', placeholder: 'Optional' });
    const err = el('p', { class: 'tt-msg', role: 'alert', hidden: true });
    return el('div', { class: 'tt-form is-inline' }, [
        el('div', { class: 'tt-fields is-half' }, [field(amount.id, type === 'advance' ? 'Advance (₹)' : 'Wages paid (₹)', amount), field(day.id, 'Date', day)]),
        el('div', { class: 'tt-block' }, [el('span', { class: 'tt-mini', text: 'Paid by' }), seg(`atPaid${uid}`, PAID_BY, paidBy, (k) => { paidBy = k; })]),
        field(note.id, 'Note', note),
        el('p', { class: 'ca-note', text: 'Paid in cash: it comes out of your cash in hand.' }),
        err,
        el('div', { class: 'tt-acts is-two' }, [
            btn('Cancel', { onclick: () => onCancel?.() }),
            btn(type === 'advance' ? 'Give advance' : 'Pay', {
                kind: 'pri', ic: 'check',
                onclick: () => {
                    const res = makeEntry({ type, workerId: w.id, workerName: workerLabel(w), amount: amount.value, date: day.value, paidBy, note: note.value, rigId: w.rigId || null }, { me: currentUser() || LOCAL_HOLDER });
                    if (res.error) { err.hidden = false; err.textContent = res.error; return; }
                    if (!save(app, STORAGE_KEYS.cash, [res.entry, ...readCash()])) return; // storage full: the app says so
                    onSaved?.(res.entry, `${type === 'advance' ? 'Advance' : 'Wages'} ${inr(res.entry.amount)} to ${w.name} saved.`);
                }
            })
        ])
    ]);
}
