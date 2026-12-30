// How a purchase is paid (owner, 22 Dec 2026, canvas L6): "Paid now" and "To pay later" side by side,
// for pipes, bits, hammers and other items. Starts as paid in full. Type less = part payment, or tap
// "To pay later" = pay it all later. Then how (Cash / UPI / Bank) and who gave the money.
import { STORAGE_KEYS, storage } from '../../data/storage.js';
import { can, isOwnerOrLocal } from '../../cloud/access.js';
import { el, input, seg } from '../../ui/sheet.js';
import { PAID_BY, categories, inr, makeEntry } from './cashMath.js';
import { splitPay } from '../dealers/dealerMath.js';
import { whoGave } from './whoGave.js';

export const canExpense = () => isOwnerOrLocal() || can('expenses');
export const PIPE_CAT = { key: 'casing_pipes', label: 'Casing pipes' };
// Bits and hammers each on their own (owner, 25 Dec 2026). TOOL_CAT = the name of older entries and of paying an
// old bill that had both: those entries keep it.
export const BIT_CAT = { key: 'bit_buy', label: 'Bits' };
export const HAMMER_CAT = { key: 'hammer_buy', label: 'Hammers' };
export const TOOL_CAT = { key: 'bits_hammers', label: 'Bits & hammers' };
/** n = { bit: 2, hammer: 0 } → under which name the money goes. */
export const toolCat = (n) => (n?.bit && n?.hammer ? TOOL_CAT : n?.hammer ? HAMMER_CAT : BIT_CAT);
export const ITEM_CAT = { key: 'other_items', label: 'Other items' };
/** Paying a bunk for diesel taken on credit (counts as diesel in Money and on Home). */
export const BUNK_CAT = { key: 'diesel_bunk', label: 'Diesel (bunk paid)' };
/** Spending on purchases, whatever the owner did with the category list. */
export const withBuyCats = (brand) => { const list = categories(brand); return [...list, ...[PIPE_CAT, BIT_CAT, HAMMER_CAT, TOOL_CAT, ITEM_CAT, BUNK_CAT].filter((c) => !list.some((x) => x.key === c.key))]; };

/**
 * payPart(app, { id, total(), dealer(), rig(), onChange }) →
 *   { el, refresh(), entries({ date, note, cat, buyId }) → { payLater, cash: [entry], text } | { error } }
 * Someone without Expenses only says Paid / Pay later: their money entries are not allowed.
 */
export function payPart(app, { id, total, dealer, rig = () => null, onChange } = {}) {
    const money = canExpense();
    let typed = false; // false = follows the total (paid in full)
    let later = false; // everything later
    let toExp = true;
    let paidBy = 'cash';
    const paid = input(`${id}Paid`, { 'data-money': '1', type: 'number', inputmode: 'numeric', min: '0', step: '1', 'aria-label': 'Paid now in rupees' });
    const laterBtn = el('button', { type: 'button', class: 'lg-later', id: `${id}Later` });
    const who = money ? whoGave({ rig, onChange: () => refresh() }) : null;
    // its own box: the cards draw themselves again when the names arrive, but only show when money is paid now
    const whoBox = el('div', {}, who ? [who.el] : []);
    const how = el('div', {}, [el('span', { class: 'lg-lab', text: 'How was it paid?' }), seg(`${id}How`, PAID_BY, paidBy, (k) => { paidBy = k; })]);
    const exp = el('button', { type: 'button', class: 'sh-toggle is-on', 'aria-pressed': 'true', onclick: () => { toExp = !toExp; refresh(); } }, [el('span', { class: 'sh-sw', 'aria-hidden': 'true' }), el('span', { text: 'Also add to Expenses' })]);
    const only = money ? null : seg(`${id}When`, [{ key: 'now', label: 'Paid now' }, { key: 'later', label: 'Pay later' }], 'now', (k) => { later = k === 'later'; refresh(); });
    const nowTotal = () => Math.max(0, Math.round(Number(total()) || 0));
    const paidNow = () => (later ? 0 : !money || !typed ? nowTotal() : paid.value);

    function refresh() {
        const t = nowTotal();
        if (money) {
            if (later) paid.value = '0'; else if (!typed) paid.value = t ? String(t) : '';
            const left = Math.max(0, t - Math.round(Number(paidNow()) || 0));
            laterBtn.classList.toggle('is-owe', left > 0);
            laterBtn.replaceChildren(document.createTextNode(inr(left)), el('small', { text: left > 0 ? 'Tap: paid in full' : 'Tap: pay all later' }));
            const some = Number(paidNow()) > 0;
            how.hidden = !some;
            who.refresh();
            whoBox.hidden = !some || who.el.hidden;
            // Paid in full: the switch stays, as before. A part payment always goes to Expenses (it is what we owe less).
            exp.hidden = !(some && left === 0);
            exp.classList.toggle('is-on', toExp);
            exp.setAttribute('aria-pressed', String(toExp));
        }
        onChange?.();
    }
    paid.addEventListener('focus', () => paid.select?.());
    paid.addEventListener('input', () => { typed = true; later = false; refresh(); });
    laterBtn.addEventListener('click', () => {
        const left = nowTotal() - Math.round(Number(paidNow()) || 0);
        later = !(left > 0);
        typed = false;
        refresh();
    });
    const box = el('div', { class: 'lg-stack lg-paybox' }, money ? [
        el('div', { class: 'lg-half' }, [
            el('div', {}, [el('label', { class: 'lg-lab', for: paid.id, text: 'Paid now (₹)' }), paid]),
            el('div', {}, [el('span', { class: 'lg-lab', text: 'To pay later' }), laterBtn])
        ]), how, whoBox, exp
    ] : [el('div', {}, [el('span', { class: 'lg-lab', text: 'Payment' }), only])]);

    function entries({ date, note, cat, buyId }) {
        const t = nowTotal();
        const s = splitPay({ total: t, paid: paidNow(), dealer: dealer() });
        if (s.error) return s;
        const amount = s.payLater ? s.part : (toExp ? s.full : 0);
        const cash = [];
        if (money && amount > 0) {
            const r = makeEntry({ type: 'expense', category: cat.key, amount, paidBy, date, note, rigId: rig() || null }, { me: who.who(), cats: withBuyCats(app?.brand) });
            if (r.error) return r;
            cash.push({ ...r.entry, dealer: dealer() || '', buyId, ...(s.payLater ? { dealerPay: true } : {}) });
        }
        const left = s.payLater ? t - s.part : 0;
        return { payLater: s.payLater, cash, text: [cash.length ? `${inr(amount)} in Expenses` : '', left ? `${inr(left)} to pay ${dealer()}` : ''].filter(Boolean).join(' · ') };
    }
    refresh();
    return { el: box, refresh, entries, isLater: () => { const s = splitPay({ total: nowTotal(), paid: paidNow(), dealer: 'x' }); return s.payLater === true; } };
}

/**
 * Save a purchase with its money: money first, then the purchase; if the purchase cannot be saved the
 * money is taken back, so there is never half a purchase. Returns true / false.
 */
export function savePurchase(app, key, records, cash) {
    const save = (k, list) => (app?.saveToStorage ? app.saveToStorage(k, list) : (storage.setList(k, list), true));
    const before = storage.getList(STORAGE_KEYS.cash) || [];
    if (cash.length && !save(STORAGE_KEYS.cash, [...cash, ...before])) return false;
    if (!save(key, [...records, ...(storage.getList(key) || [])])) {
        if (cash.length) save(STORAGE_KEYS.cash, before);
        return false;
    }
    if (cash.length) window.dispatchEvent(new CustomEvent('drillrig:cash-changed'));
    return true;
}
export const newBuyId = (now = new Date()) => `buy_${now.getTime()}_${Math.random().toString(36).slice(2, 7)}`;
