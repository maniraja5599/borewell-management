// One rule for staff and worker mobile numbers (Indian): 10 digits starting with 6, 7, 8 or 9.
// Accepts "98427 12345", "+91 98427 12345", "919842712345", "09842712345". Returns the 10 digits,
// or '' when it is not a valid mobile number. (Customer numbers keep their own country-code
// handling in customers/PhoneMixin.js, which follows the same rule for India.)
export function indianMobile(raw) {
    let d = String(raw ?? '').replace(/\D/g, '');
    if (d.length === 12 && d.startsWith('91')) d = d.slice(2);
    else if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
    return /^[6-9]\d{9}$/.test(d) ? d : '';
}
export const MOBILE_HELP = 'Enter a 10-digit mobile number starting with 6, 7, 8 or 9.';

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
