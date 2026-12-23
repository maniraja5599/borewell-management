// Amount keypad popup (Expenses C, owner 18 Dec 2026): "How much?" with a big ₹ number, a 1–9 keypad,
// Cash / UPI chips (Cash already picked), the date (Today already picked) and "+ Note".
// Only the amount is needed. Used for an expense tile, giving cash and giving cash back.
//   openAmountPad({ title, sub, ic, cats, cat, paid: true, onSave({ amount, paidBy, date, note, category }) })
//   onSave returns an error text (shown, popup stays) or nothing (popup closes).
import { el, btn, input, openSheet } from './sheet.js';
import { paintIcons } from './icon.js';
import { fastBtn } from './fastBtn.js';
import { todayYmd } from '../features/workers/workersMath.js';
import { shortDate } from '../features/tools/toolsMath.js';

const MAX_DIGITS = 8; // ₹9,99,99,999
const inr = (n) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;

export function openAmountPad({ title, sub = '', ic = 'wallet', cats = null, cat = null, paid = true, saveText = 'Save', onSave } = {}) {
    let digits = '';
    let paidBy = 'cash';
    let category = cat || cats?.[0]?.key || null;
    let noteOpen = false;
    const today = todayYmd();
    const dateIn = input('apDate', { type: 'date', value: today, max: today, 'aria-label': 'Date' });
    const noteIn = input('apNote', { type: 'text', maxlength: '200', placeholder: 'Note (optional)' });
    const onKey = (e) => {
        if (e.target === noteIn || e.target === dateIn) return;
        if (/^\d$/.test(e.key)) { press(e.key); e.preventDefault(); } else if (e.key === 'Backspace') { press('⌫'); e.preventDefault(); } else if (e.key === 'Enter') { save(); e.preventDefault(); }
    };
    const sheet = openSheet({ title, sub, ic, onClose: () => document.removeEventListener('keydown', onKey) });
    sheet.body.closest('.tt-sheet')?.classList.add('is-pad');
    document.addEventListener('keydown', onKey);
    const amount = () => Number(digits || 0);

    function press(k) {
        if (k === '⌫') digits = digits.slice(0, -1);
        else if (digits.length < MAX_DIGITS && !(digits === '' && /^0+$/.test(k))) digits = (digits + k).slice(0, MAX_DIGITS);
        sheet.say('');
        paintAmount();
    }
    function save() {
        if (!amount()) { sheet.say('Type the amount.'); return; }
        const err = onSave?.({ amount: amount(), paidBy, date: dateIn.value || today, note: noteIn.value, category });
        if (err) { sheet.say(err); return; }
        sheet.close();
    }
    // Built once: a key press changes only the number and the Save button (owner, 23 Dec 2026: typing must be fast).
    const amtEl = el('strong');
    const saveEl = btn(saveText, { kind: 'pri', ic: 'check', cls: 'ap-save', onclick: () => save() });
    const keysEl = el('div', { class: 'ap-keys' }, ['1', '2', '3', '4', '5', '6', '7', '8', '9', '00', '0', '⌫'].map((k) => fastBtn(el('button', {
        type: 'button', class: `ap-key${k === '⌫' ? ' is-back' : ''}`, text: k, 'aria-label': k === '⌫' ? 'Delete one digit' : k
    }), () => press(k))));
    function paintAmount() {
        amtEl.className = `ap-amt${digits ? '' : ' is-empty'}`;
        amtEl.textContent = inr(amount());
        saveEl.lastElementChild.textContent = `${saveText} ${inr(amount())}`;
        saveEl.disabled = !amount();
    }
    function render() {
        paintAmount();
        const chip = (text, on, onclick, extra = {}) => el('button', { type: 'button', class: `ap-chip${on ? ' is-on' : ''}`, 'aria-pressed': String(on), text, onclick, ...extra });
        const dateText = dateIn.value === today ? 'Today' : shortDate(dateIn.value);
        sheet.body.replaceChildren(...[
            cats && cats.length > 1 ? el('div', { class: 'ap-cats' }, cats.map((c) => chip(c.label, c.key === category, () => { category = c.key; render(); }))) : null,
            el('div', { class: 'ap-show' }, [el('small', { text: 'How much?' }), amtEl]),
            el('div', { class: 'ap-row' }, [
                ...(paid ? [chip('Cash', paidBy === 'cash', () => { paidBy = 'cash'; render(); }), chip('UPI', paidBy === 'upi', () => { paidBy = 'upi'; render(); })] : []),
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
