// New Bill › customer: the small words and marks (owner, 20 Dec 2026, canvas "New Bill final" step 1).
// Pure helpers, so the list, the search and the picked card all say it the same way.
import { billDay, isInvoice } from '../report/reportMath.js';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** The typed letters marked inside a name or place: "<mark>Mur</mark>ugan". Text is escaped. */
export function markMatch(text, q, esc) {
    const s = String(text || '');
    const needle = String(q || '').trim().toLowerCase();
    const at = needle ? s.toLowerCase().indexOf(needle) : -1;
    if (at < 0) return esc(s);
    return `${esc(s.slice(0, at))}<mark class="nbc-hit">${esc(s.slice(at, at + needle.length))}</mark>${esc(s.slice(at + needle.length))}`;
}

/** Day of the newest final bill ('YYYY-MM-DD'), or '' when there is none. Quotations are not bores. */
export function lastBoreDay(bills) {
    let last = '';
    for (const b of bills || []) {
        if (!isInvoice(b)) continue;
        const d = billDay(b);
        if (d > last) last = d;
    }
    return last;
}

/** '2026-12-02' → '2 Dec' (this year) or '2 Dec 2025'. */
export function dayShort(ymd, thisYear = new Date().getFullYear()) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(ymd || ''));
    if (!m) return '';
    const y = Number(m[1]);
    const txt = `${Number(m[3])} ${MONTHS[Number(m[2]) - 1] || ''}`;
    return y === thisYear ? txt : `${txt} ${y}`;
}

const billsWord = (n) => `${n} ${n === 1 ? 'bill' : 'bills'}`;

/** List row's small line: "Last bore 2 Dec · 1 bill", "2 bills", "No bills yet". */
export function listSubLine({ billsCount = 0, lastDay = '' } = {}, thisYear) {
    if (!billsCount) return 'No bills yet';
    const when = dayShort(lastDay, thisYear);
    return when ? `Last bore ${when} · ${billsWord(billsCount)}` : billsWord(billsCount);
}

/** Picked card's line under the name: "1 bill · last bore 2 Dec", or '' for a new customer. */
export function pickedSubLine({ billsCount = 0, lastDay = '' } = {}, thisYear) {
    if (!billsCount) return '';
    const when = dayShort(lastDay, thisYear);
    return when ? `${billsWord(billsCount)} · last bore ${when}` : billsWord(billsCount);
}

/** "No saved customer named Senthil" / "… with mobile 98421": what the empty search says. */
export function noMatchText(q) {
    const s = String(q || '').trim();
    const isDigits = /^[\d+\s-]+$/.test(s) && /\d{3,}/.test(s);
    return { isDigits, title: isDigits ? 'No saved customer with mobile' : 'No saved customer named', value: s };
}
