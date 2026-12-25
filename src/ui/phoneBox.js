// The one mobile number box of the app: the country code in front (India first, the user can choose another), then the
// number (owner, 25 Dec 2026). A number copied or typed with its code ("+91 98765 43210", "+971 50…") goes in the right
// way: the country changes, the box keeps only the number. The customer popup and the WhatsApp preview in index.html
// have the same look and rule (customers/PhoneMixin.js). What is saved: core/phone.js cleanMobile().
import { el, input } from './sheet.js';
import { COUNTRY_DIAL_CODES } from '../config/constants.js';
import { countryOf, INDIA, parseMobile, showMobile } from '../core/phone.js';

/**
 * phoneBox(app, id, { value, std, ...attributes of the box })
 *   std: a landline with its STD code fits too (Company profile)
 * → { el, input, select, id, value, code, set(saved), focus(), onChange(fn) }
 *   value = the number to check and save: as typed for India, with "+code" in front for another country, '' when empty.
 */
export function phoneBox(app, id, { value = '', std = false, ...attrs } = {}) {
    const home = countryOf(app?.defaultCountryCode || INDIA).code;
    const select = el('select', { id: `cc_${id}`, class: 'country-code-select', 'aria-label': 'Country code', title: 'Country code' },
        COUNTRY_DIAL_CODES.map((c) => el('option', { value: c.code, text: `${c.flag} ${c.code}`, 'aria-label': `${c.name} ${c.code}` })));
    const box = input(id, { type: 'tel', inputmode: std ? 'tel' : 'numeric', maxlength: std ? '60' : '20', ...attrs });
    const hint = attrs.placeholder || '';
    const example = () => { const m = countryOf(select.value); box.placeholder = m.indiaRule || !hint ? hint : `${m.maxLen}-digit number`; };
    const local = (p) => (std && p.meta.indiaRule && !/^[6-9]/.test(p.localDigits) ? `0${p.localDigits}` : p.localDigits);
    /** "+971 501234567" typed or pasted: the code goes to the list, the number stays. */
    const sort = () => {
        const text = box.value;
        if (std && /[,;/]/.test(text)) return; // two numbers in one company box: as written
        const p = parseMobile(text, select.value);
        if (!p.hasExplicitCode || p.localDigits.length < p.meta.minLen) return;
        select.value = p.countryCode;
        box.value = local(p);
        example();
    };
    const set = (saved) => {
        const text = String(saved || '').trim();
        const p = parseMobile(text, home);
        const known = p.hasExplicitCode && p.localDigits.length >= p.meta.minLen;
        select.value = known ? p.countryCode : home;
        const v = known ? local(p) : text;
        box.value = countryOf(select.value).indiaRule && !std ? showMobile(v) : v;
        example();
    };
    set(value);
    const group = el('div', { class: 'country-phone-input-group' }, [select, box]);
    box.addEventListener('input', sort);
    select.addEventListener('change', () => { example(); box.dispatchEvent(new Event('input', { bubbles: true })); box.focus(); });
    return {
        el: group, input: box, select, id, set,
        get code() { return select.value; },
        get value() {
            const text = box.value.trim();
            if (!text) return '';
            return select.value === INDIA || /^(\+|00)/.test(text) ? text : `${select.value} ${text}`;
        },
        focus: () => box.focus(),
        onChange: (fn) => box.addEventListener('input', fn)
    };
}
