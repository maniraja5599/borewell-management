// Amount keypad popup: "How much?" with a big ₹ number, a 1–9 keypad, the date (Today already picked) and "+ Note".
// Only the amount is needed. Used for giving cash and giving cash back (an expense: features/cash/expenseAdd.js).
//   openAmountPad({ title, sub, ic, onSave({ amount, date, note }) })
//   onSave returns an error text (shown, popup stays) or nothing (popup closes).
import { el, btn, input, openSheet } from './sheet.js';
import { paintIcons } from './icon.js';
import { fastBtn } from './fastBtn.js';
import { moneyWords } from './moneyBox.js';
import { todayYmd } from '../features/workers/workersMath.js';
import { shortDate } from '../features/tools/toolsMath.js';

export const MAX_DIGITS = 8; // ₹9,99,99,999
const inr = (n) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;

/** The typed digits after one more key. */
export const nextDigits = (digits, k) => (k === '⌫' ? digits.slice(0, -1) : digits.length < MAX_DIGITS && !(digits === '' && /^0+$/.test(k)) ? (digits + k).slice(0, MAX_DIGITS) : digits);
// A key keeps the focus where it is (fastBtn), so a note box that still had the cursor opened the phone's own keyboard
// again over our keys (Android, real phone, 25 Dec 2026). The cursor leaves the note with the first key.
const leaveNote = () => { const a = document.activeElement; if (a?.matches?.('input, textarea')) a.blur(); };
/** A note box: the ✓ on the phone's keyboard closes the keyboard. */
export const noteBoxIn = (id, attrs) => input(id, { type: 'text', maxlength: '200', enterkeyhint: 'done', onkeydown: (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); e.stopPropagation(); e.target.blur(); } }, ...attrs });
/** The twelve keys. */
export const keypad = (press) => el('div', { class: 'ap-keys' }, ['1', '2', '3', '4', '5', '6', '7', '8', '9', '00', '0', '⌫'].map((k) => fastBtn(el('button', {
    type: 'button', class: `ap-key${k === '⌫' ? ' is-back' : ''}`, text: k, 'aria-label': k === '⌫' ? 'Delete one digit' : k
}), () => { leaveNote(); press(k); })));

export function openAmountPad({ title, sub = '', ic = 'wallet', saveText = 'Save', onSave } = {}) {
    let digits = '';
    let noteOpen = false;
    const today = todayYmd();
    const dateIn = input('apDate', { type: 'date', value: today, max: today, 'aria-label': 'Date' });
    const noteIn = noteBoxIn('apNote', { placeholder: 'Note (optional)' });
    const onKey = (e) => {
        if (e.target === noteIn || e.target === dateIn) return;
        if (/^\d$/.test(e.key)) { press(e.key); e.preventDefault(); } else if (e.key === 'Backspace') { press('⌫'); e.preventDefault(); } else if (e.key === 'Enter') { save(); e.preventDefault(); }
    };
    const sheet = openSheet({ title, sub, ic, onClose: () => document.removeEventListener('keydown', onKey) });
    sheet.body.closest('.tt-sheet')?.classList.add('is-pad');
    document.addEventListener('keydown', onKey);
    const amount = () => Number(digits || 0);

    function press(k) {
        digits = nextDigits(digits, k);
        sheet.say('');
        paintAmount();
    }
    function save() {
        if (!amount()) { sheet.say('Type the amount.'); return; }
        const err = onSave?.({ amount: amount(), date: dateIn.value || today, note: noteIn.value });
        if (err) { sheet.say(err); return; }
        sheet.close();
    }
    // Built once: a key press changes only the number and the Save button (owner, 23 Dec 2026: typing must be fast).
    const amtEl = el('strong');
    const wordsEl = el('small', { class: 'mb-words', 'aria-live': 'polite' }); // "Fifty lakh rupees" (30 Dec 2026)
    const saveEl = btn(saveText, { kind: 'pri', ic: 'check', cls: 'ap-save', onclick: () => save() });
    const keysEl = keypad(press);
    function paintAmount() {
        amtEl.className = `ap-amt${digits ? '' : ' is-empty'}`;
        amtEl.textContent = inr(amount());
        wordsEl.textContent = moneyWords(digits);
        saveEl.lastElementChild.textContent = `${saveText} ${inr(amount())}`;
        saveEl.disabled = !amount();
    }
    function render() {
        paintAmount();
        const chip = (text, on, onclick, extra = {}) => el('button', { type: 'button', class: `ap-chip${on ? ' is-on' : ''}`, 'aria-pressed': String(on), text, onclick, ...extra });
        const dateText = dateIn.value === today ? 'Today' : shortDate(dateIn.value);
        sheet.body.replaceChildren(...[
            el('div', { class: 'ap-show' }, [el('small', { text: 'How much?' }), amtEl, wordsEl]),
            el('div', { class: 'ap-row' }, [
                el('label', { class: 'ap-chip ap-date' }, [el('span', { text: `${dateText} ▾` }), dateIn]),
                chip(noteOpen ? 'Note' : '+ Note', noteOpen, () => { noteOpen = !noteOpen; render(); if (noteOpen) noteIn.focus(); })
            ]),
            noteOpen ? el('div', { class: 'sh-box ap-note' }, [noteIn]) : null,
            keysEl,
            saveEl
        ].filter(Boolean));
        paintIcons();
    }
    dateIn.addEventListener('change', () => render());
    render();
    return sheet;
}
