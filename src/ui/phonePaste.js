// A copied number comes with its country code ("+91 98765 43210"). A phone box keeps only the number: the code
// is already beside the box. The phone itself cut the text to the size of the box first ("+91 98765"), so this
// looks at the whole copied text before it goes in (owner, 24 Dec 2026). One place for every phone box.

/** The one number in a copied text, or null when it is not a whole number (then the phone pastes as always).
 *  parse: app.parsePhoneWithCountryCode · code: the country beside the box · std: this box takes landlines with a 0. */
export function pastedNumber(text, parse, code = '+91', { std = false } = {}) {
    const found = String(text ?? '').replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, '').replace(/[\r\n]+/g, ' ; ').match(/\+?\d[\d\s().\-‐-―]*\d/g) || [];
    const raw = found.find((x) => x.replace(/\D/g, '').length >= 8);
    if (!raw) return null;
    const p = parse(raw, code);
    const all = raw.replace(/\D/g, '');
    // In front of the number only: 00 or 0, the country's code, 0. Anything else is not one phone number.
    if (p.localDigits.length < p.meta.minLen || !all.endsWith(p.localDigits)) return null;
    if (!new RegExp(`^0{0,2}(${p.meta.dial})?0?$`).test(all.slice(0, -p.localDigits.length))) return null;
    if (std && !p.hasExplicitCode) return null; // "04286 220011" stays as it was written
    if (p.countryCode !== code) return `${p.countryCode} ${p.localDigits}`;
    return std && p.meta.indiaRule && !/^[6-9]/.test(p.localDigits) ? `0${p.localDigits}` : p.localDigits;
}

const codeOf = (box, app) => (box.closest('.country-phone-input-group')?.querySelector('select') || (/^cpPhone/.test(box.id) ? document.getElementById('cpCode') : null))?.value || app.defaultCountryCode || '+91';

export function initPhonePaste(app) {
    const put = (e, text) => {
        const box = e.target;
        if (!box?.matches?.('input[type="tel"]') || box.disabled || !text) return;
        const std = /^cpPhone/.test(box.id);
        if (std && (text.match(/\d{5}[\s-]?\d{5}/g) || []).length > 1) return; // two numbers in one company box: as copied
        const n = pastedNumber(text, (raw, code) => app.parsePhoneWithCountryCode(raw, code), codeOf(box, app), { std });
        if (!n) return;
        e.preventDefault();
        box.value = n; // another country goes in with its code: the customer box then changes its own country list
        box.dispatchEvent(new Event('input', { bubbles: true }));
    };
    document.addEventListener('paste', (e) => put(e, e.clipboardData?.getData('text')), true);
    // The copied number offered above a phone's keyboard comes as typing, all at once.
    document.addEventListener('beforeinput', (e) => { if (String(e.data || '').length >= 8) put(e, e.data); }, true);
}
