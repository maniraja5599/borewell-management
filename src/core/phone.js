// Phone numbers, one rule for the whole app (owner, 25 Dec 2026: a country code in front of every number box, India
// first, a number copied with its code goes in the right way). Pure: no page, no app.
//   parseMobile(raw, code)  "+91 98765 43210", "0091…", "098765 43210", "971 50…" → { countryCode, localDigits, meta, hasExplicitCode }
//   cleanMobile(raw, code)  what is saved with a person or a shop: India "9842712345", another country "+971501234567", '' = not valid
//   dialMobile(saved)       "+919842712345" for a call, WhatsApp and the server
//   showMobile(saved)       "98427 12345" / "+971 501234567"
// Customers keep theirs as "+91 9842712345" (customers/PhoneMixin.js, the same rule).
import { COUNTRY_DIAL_CODES } from '../config/constants.js';

export const INDIA = '+91';
export const countryOf = (code) => COUNTRY_DIAL_CODES.find((c) => c.code === String(code || '').trim()) || COUNTRY_DIAL_CODES[0];
// Longest dial code first so +971 / +966 match before +91 / +1
const BY_LENGTH = [...COUNTRY_DIAL_CODES].sort((a, b) => b.dial.length - a.dial.length);

export function parseMobile(raw, code = INDIA) {
    const home = countryOf(code);
    const found = (c, localDigits, hasExplicitCode) => ({ countryCode: c.code, localDigits, meta: c, hasExplicitCode });
    let str = String(raw || '').trim();
    if (str.startsWith('00')) str = `+${str.slice(2).trim()}`;
    if (str.startsWith('+')) {
        const after = str.slice(1).trim();
        for (const c of BY_LENGTH) {
            if (!after.startsWith(c.dial)) continue;
            let rest = after.slice(c.dial.length).replace(/\D/g, '');
            if (rest.length === c.maxLen + 1 && rest.startsWith('0')) rest = rest.slice(1); // +91 098765 43210
            return found(c, rest.slice(0, c.maxLen), true);
        }
    }
    let digits = str.replace(/\D/g, '');
    if (!digits) return found(home, '', false);
    if (digits.length === home.dial.length + home.maxLen + 1 && digits.startsWith(`0${home.dial}`)) digits = digits.slice(1); // 091 98765 43210
    // The whole number without "+" (919876543210, 971501234567)
    for (const c of BY_LENGTH) {
        if (digits.length === c.dial.length + c.maxLen && digits.startsWith(c.dial) && (c.code === home.code || digits.length > home.maxLen)) {
            return found(c, digits.slice(c.dial.length), true);
        }
    }
    if (digits.length === home.maxLen + 1 && digits.startsWith('0')) digits = digits.slice(1);
    return found(home, digits.slice(0, home.maxLen), false);
}

/** 10 digits starting with 6, 7, 8 or 9 ('' = not a valid Indian mobile). Stricter than parseMobile: nothing is cut off. */
export function indianMobile(raw) {
    let d = String(raw ?? '').replace(/\D/g, '');
    if (d.length === 12 && d.startsWith('91')) d = d.slice(2);
    else if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
    return /^[6-9]\d{9}$/.test(d) ? d : '';
}
export function cleanMobile(raw, code = INDIA) {
    const p = parseMobile(raw, code);
    const all = String(raw ?? '').replace(/\D/g, '');
    if (p.localDigits.length < p.meta.minLen || !new RegExp(`^0{0,2}(${p.meta.dial})?0?${p.localDigits}$`).test(all)) return '';
    if (p.meta.indiaRule) return /^[6-9]/.test(p.localDigits) ? p.localDigits : '';
    return `${p.countryCode}${p.localDigits}`;
}
export const MOBILE_HELP = 'Enter a 10-digit mobile number starting with 6, 7, 8 or 9.';
/** What to say when cleanMobile() gave nothing. */
export const mobileHelp = (raw, code = INDIA) => {
    const m = parseMobile(raw, code).meta;
    return m.indiaRule ? MOBILE_HELP : `Enter ${m.minLen === m.maxLen ? m.minLen : `${m.minLen} or ${m.maxLen}`} digits for ${m.name} (${m.code}).`;
};
export const dialMobile = (saved) => { const c = cleanMobile(saved); return !c ? '' : c.startsWith('+') ? c : `${INDIA}${c}`; };
/** For wa.me links: only digits. */
export const waMobile = (saved) => dialMobile(saved).slice(1);
export const showMobile = (saved) => {
    const c = cleanMobile(saved);
    if (!c) return String(saved || '');
    if (!c.startsWith('+')) return `${c.slice(0, 5)} ${c.slice(5)}`;
    const p = parseMobile(c);
    return `${p.countryCode} ${p.localDigits}`;
};

/**
 * Company phone numbers (one or more, any separator): the ones that are neither an Indian mobile
 * nor a landline with its STD code (0 + 10 digits, e.g. 04286 220011). [] = all fine.
 * Only for India (+91); other country codes are not checked.
 */
export function badPhonesInList(text, countryCode = '+91') {
    if (countryCode && countryCode !== '+91') return [];
    const parts = String(text ?? '').split(/[,/;|\n]+|\s{2,}|\s+(?:or|and)\s+/i).map((s) => s.trim()).filter(Boolean);
    return parts.filter((p) => {
        const d = p.replace(/\D/g, '');
        if (!d) return false;
        if (indianMobile(p)) return false;
        if (/^0[1-8]\d{9}$/.test(d)) return false;        // landline with STD code: 0 + 10 digits (04286 220011)
        if (/^91[1-8]\d{9}$/.test(d)) return false;       // the same written as +91 4286 220011
        return true;
    });
}
