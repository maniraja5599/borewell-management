// Money boxes (owner, 30 Dec 2026): the commas come while typing (50,00,000) and the amount in words stands below it
// ("Fifty lakh rupees"), so one zero too many is seen at once.
//   Which boxes: data-money on the box, in index.html or from moneyIn() in sheet.js. Nothing else to do there.
// A number box cannot hold a comma, so the box becomes a text box. The app still reads and writes plain digits: `box.value`
// is "5000000" as before; only the eye (and the browser below it) has "50,00,000".
//   The words: under the box when it stands on its own line (.tt-field, .bk-f, .field-group.is-money), or where
//   <small data-words-for="id"> is. In the narrow rows only our number pad says them (numPad.js).
import { numberToIndianWords } from '../core/amountWords.js';
import { digitLimit, tooLong } from './typeLimit.js';

const WORDS_FROM = 1000; // "Ninety rupees" helps nobody and makes the page jump

/** What the app sees: digits and one point. "₹ 50,00,000" → "5000000". */
export function plainMoney(text, decimal = false) {
    const t = String(text ?? '').replace(/[^\d.]/g, '');
    const [whole, ...rest] = t.split('.');
    return decimal && rest.length ? `${whole || '0'}.${rest.join('')}` : whole;
}

/** What the eye sees: "5000000" → "50,00,000"; "1250.5" → "1,250.5"; what is not a number yet stays. */
export function commaMoney(plain) {
    const [whole, rest] = String(plain ?? '').split('.');
    const w = whole.length > 3 ? `${whole.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${whole.slice(-3)}` : whole;
    return rest === undefined ? w : `${w}.${rest}`;
}

/** "Fifty lakh rupees"; '' for a small number. */
export function moneyWords(plain) {
    const n = Math.floor(Number(plain) || 0);
    if (n < WORDS_FROM) return '';
    const w = numberToIndianWords(n).toLowerCase();
    return `${w[0].toUpperCase()}${w.slice(1)} rupees`;
}

/** Where the cursor goes: after the same digit as before. */
export function caretAfter(shown, digits) {
    if (digits <= 0) return 0;
    let n = 0;
    for (let i = 0; i < shown.length; i += 1) if (shown[i] !== ',' && (n += 1) === digits) return i + 1;
    return shown.length;
}

function wordsLine(box) {
    const own = box.id && document.querySelector(`[data-words-for="${box.id}"]`);
    if (own) return own;
    const home = box.closest('.tt-field, .bk-f, .field-group.is-money');
    if (!home) return null;
    let line = home.querySelector('.mb-words');
    if (!line) {
        line = document.createElement('small');
        line.className = 'mb-words';
        line.setAttribute('aria-live', 'polite');
        // right below the box, above its hint
        const at = [...home.children].find((c) => c.contains(box));
        at.after(line);
    }
    return line;
}

/** Make one box a money box. The app may set box.value at any time: the commas and the words follow. */
export function makeMoney(box) {
    if (box.dataset.moneyOn) return;
    box.dataset.moneyOn = '1';
    const proto = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
    const start = proto.get.call(box);
    const decimal = box.inputMode === 'decimal' || box.dataset.np === 'decimal' || box.step === 'any';
    box.dataset.digits = String(digitLimit(box)); // the commas are not counted
    box.removeAttribute('maxlength');
    if (box.type === 'number') box.type = 'text';
    if (!box.inputMode) box.inputMode = decimal ? 'decimal' : 'numeric';
    let plain = '';
    let line; // looked for once: the box may not be in its popup yet
    const words = () => {
        line = line?.isConnected ? line : wordsLine(box);
        const t = moneyWords(plain);
        if (line && line.textContent !== t) line.textContent = t;
    };
    const show = (v) => {
        plain = plainMoney(v, decimal);
        const shown = commaMoney(plain);
        if (proto.get.call(box) !== shown) proto.set.call(box, shown);
        words();
    };
    Object.defineProperty(box, 'value', { configurable: true, enumerable: true, get: () => plainMoney(proto.get.call(box), decimal), set: show });
    // A typed or pasted text gets its commas. (box.value is right for everybody before this too.)
    box.addEventListener('input', () => {
        const raw = proto.get.call(box);
        const at = box.selectionStart ?? raw.length;
        const digits = plainMoney(raw.slice(0, at), decimal).length;
        const was = plain;
        const now = plainMoney(raw, decimal);
        show(tooLong(now, was, Number(box.dataset.digits)) ? was : now);
        if (document.activeElement === box) { const c = caretAfter(proto.get.call(box), digits); try { box.setSelectionRange(c, c); } catch { /* not a text box */ } }
    }, true);
    show(start);
}

export function initMoneyBoxes() {
    if (initMoneyBoxes.done || typeof document === 'undefined') return;
    initMoneyBoxes.done = true;
    const SEL = 'input[data-money]:not([data-money-on])';
    let queued = false;
    const mark = () => { queued = false; for (const b of document.querySelectorAll(SEL)) makeMoney(b); };
    new MutationObserver(() => { if (!queued) { queued = true; queueMicrotask(mark); } }).observe(document.body, { childList: true, subtree: true });
    mark();
}
