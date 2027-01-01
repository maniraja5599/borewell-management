// How a purchase is paid (owner's pick A, 1 Jan 2027), for pipes, bits, hammers and other items: Paid in full /
// Part paid / Pay later. Part paid = type what was paid now, the rest is owed to the shop. Then how (Cash / UPI / Bank)
// and who gave the money. What is paid now always goes to Expenses.
import { STORAGE_KEYS, storage } from '../../data/storage.js';
import { can, isOwnerOrLocal } from '../../cloud/access.js';
import { el, input } from '../../ui/sheet.js';
import { picks } from '../../ui/picks.js';
import { PAID_BY, categories, inr, makeEntry } from './cashMath.js';
import { splitPay } from '../dealers/dealerMath.js';
import { whoGave } from './whoGave.js';

const MODE_PIC = { cash: 'coins', upi: 'qr-code', bank: 'landmark' };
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
 *   { el, refresh(), text() → "cash", entries({ date, note, cat, buyId }) → { payLater, cash: [entry], text } | { error } }
 * What is paid now always goes to Expenses. Someone without Expenses only says Paid / Pay later: no money entry is made.
 */
export function payPart(app, { id, total, dealer, rig = () => null, onChange } = {}) {
    const money = canExpense();
    let when = 'full'; // full | part | later
    let paidBy = 'cash';
    const nowTotal = () => Math.max(0, Math.round(Number(total()) || 0));
    const paid = input(`${id}Paid`, { 'data-money': '1', type: 'number', inputmode: 'numeric', min: '0', step: '1', placeholder: 'Paid now', 'aria-label': 'Paid now in rupees' });
    const left = el('small', { class: 'by-left' });
    const part = el('div', { class: 'by-part' }, [el('label', { class: 'by-lab', for: paid.id, text: 'Paid now' }), el('div', { class: 'by-rs' }, [el('span', { 'aria-hidden': 'true', text: '₹' }), paid]), left]);
    const whenRow = picks('when', money ? [{ key: 'full', label: 'Paid in full' }, { key: 'part', label: 'Part paid' }, { key: 'later', label: 'Pay later' }] : [{ key: 'full', label: 'Paid' }, { key: 'later', label: 'Pay later' }], when, (k) => {
        when = k;
        tell();
        if (k === 'part') paid.focus();
    }, { cols: money ? 3 : 2, label: 'Paid?' });
    const howRow = picks('how', PAID_BY.map((x) => ({ ...x, pic: MODE_PIC[x.key] })), paidBy, (k) => { paidBy = k; tell(); }, { label: 'How was it paid?' });
    const who = money ? whoGave({ rig, onChange: () => tell() }) : null;
    // its own box: the cards draw themselves again when the names arrive, but only show when money is paid now
    const whoBox = el('div', {}, who ? [who.el] : []);
    const paidNow = () => (when === 'later' ? 0 : when === 'part' ? Math.round(Number(paid.value) || 0) : nowTotal());

    function refresh() {
        const rest = nowTotal() - paidNow();
        part.hidden = when !== 'part';
        left.textContent = rest > 0 && paidNow() > 0 ? `${inr(rest)} to pay later` : '';
        howRow.el.hidden = !money || when === 'later';
        if (who) { who.refresh(); whoBox.hidden = when === 'later' || who.el.hidden; }
    }
    const tell = () => { refresh(); onChange?.(); };
    paid.addEventListener('focus', () => paid.select?.());
    paid.addEventListener('input', tell);
    const box = el('div', { class: 'by-pay' }, [el('span', { class: 'by-lab', text: 'Paid?' }), whenRow.el, ...(money ? [part, howRow.el, whoBox] : [])]);
    const mode = () => PAID_BY.find((x) => x.key === paidBy)?.label.replace(/^(Cash|Bank)$/, (x) => x.toLowerCase());
    const text = () => (!money ? (when === 'later' ? 'pay later' : 'paid') : when === 'later' ? 'pay later' : when === 'part' && nowTotal() > paidNow() ? `${inr(paidNow())} ${mode()}, rest later` : mode());

    function entries({ date, note, cat, buyId }) {
        const t = nowTotal();
        if (when === 'part' && !(paidNow() > 0)) { paid.focus(); return { error: 'Type how much you paid now, or tap Paid in full.' }; }
        const s = splitPay({ total: t, paid: paidNow(), dealer: dealer() });
        if (s.error) return s;
        const amount = s.payLater ? s.part : s.full;
        const cash = [];
        if (money && amount > 0) {
            const r = makeEntry({ type: 'expense', category: cat.key, amount, paidBy, date, note, rigId: rig() || null }, { me: who.who(), cats: withBuyCats(app?.brand) });
            if (r.error) return r;
            cash.push({ ...r.entry, dealer: dealer() || '', buyId, ...(s.payLater ? { dealerPay: true } : {}) });
        }
        const rest = s.payLater ? t - s.part : 0;
        return { payLater: s.payLater, cash, text: [cash.length ? `${inr(amount)} in Expenses` : '', rest ? `${inr(rest)} to pay ${dealer()}` : ''].filter(Boolean).join(' · ') };
    }
    refresh();
    return { el: box, refresh, entries, text, typed: () => ({ when, paidBy, paid: paid.value }), set: (v) => { if (!v) return; when = !money && v.when === 'part' ? 'full' : v.when || when; paidBy = v.paidBy || paidBy; paid.value = v.paid || ''; whenRow.set(null, when); howRow.set(null, paidBy); refresh(); } };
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
