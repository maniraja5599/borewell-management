// "Look of the app" (owner pick A, 1 Jan 2027). Two parts:
//   the colour    belongs to the business (brand.theme, brand.themeColor) and goes to every phone of it
//   this phone    letter size, kind of letters, Sunlight, less movement, buzz: kept on this phone only
// The style files know the green look only; scripts/lookCss.mjs gives every green and grey in them a name at the build and the
// names are set here. Nothing chosen = nothing set = the app as it always was.
import { inIosApp, tapBuzz } from '../platform/iosApp.js';

const KEY = 'drillrig_look';
/** [key, name, main, dark, light, soft, accent] */
export const COLOURS = [
    ['emerald', 'Emerald', '#15803d', '#14532d', '#dcfce7', '#f0fdf4', '#facc15'],
    ['royal', 'Blue', '#1d4ed8', '#1e3a8a', '#dbeafe', '#eff6ff', '#fbbf24'],
    ['crimson', 'Red', '#b91c1c', '#7f1d1d', '#fee2e2', '#fef2f2', '#fde047'],
    ['amber', 'Gold', '#b45309', '#78350f', '#fef3c7', '#fffbeb', '#fde68a'],
    ['violet', 'Violet', '#7c3aed', '#4c1d95', '#ede9fe', '#f5f3ff', '#facc15'],
    ['slate', 'Slate', '#0f172a', '#020617', '#e2e8f0', '#f8fafc', '#38bdf8'],
    ['teal', 'Teal', '#0f766e', '#115e59', '#ccfbf1', '#f0fdfa', '#2dd4bf'],
    ['copper', 'Copper', '#c2410c', '#7c2d12', '#ffedd5', '#fff7ed', '#fb923c'],
    ['indigo', 'Indigo', '#4338ca', '#312e81', '#e0e7ff', '#eef2ff', '#818cf8'],
    ['graphite', 'Graphite', '#334155', '#1e293b', '#f1f5f9', '#f8fafc', '#94a3b8'],
    ['wine', 'Wine', '#9f1239', '#4c0519', '#ffe4e6', '#fff1f2', '#fbbf24'],
    ['navy', 'Navy', '#1e3a5f', '#0b1f3a', '#dbe6f3', '#f2f6fb', '#f5b301'],
    ['ocean', 'Ocean', '#0369a1', '#0c4a6e', '#e0f2fe', '#f0f9ff', '#fde047'],
    ['olive', 'Olive', '#4d7c0f', '#365314', '#ecfccb', '#f7fee7', '#fde047'],
    ['pink', 'Pink', '#be185d', '#831843', '#fce7f3', '#fdf2f8', '#fcd34d'],
    ['coffee', 'Coffee', '#7c4a21', '#44260f', '#f3e5d8', '#fbf6f1', '#fcd34d']
];
export const OWN = 'own';
export const SIZES = [['small', 'Small', 473], ['normal', 'Normal', 430], ['large', 'Large', 391], ['xl', 'Extra large', 358]];
// Whole addresses, so the iPhone app can carry these letters inside (build-ios.mjs looks for them).
export const LETTERS = [
    ['inter', 'Inter', ''],
    ['poppins', 'Poppins', 'https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700;800&display=swap'],
    ['nunito', 'Nunito', 'https://fonts.googleapis.com/css2?family=Nunito:wght@400;500;600;700;800&display=swap'],
    ['lexend', 'Lexend', 'https://fonts.googleapis.com/css2?family=Lexend:wght@400;500;600;700;800&display=swap']
];

const nums = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const hexOf = (q) => '#' + q.map((n) => Math.round(Math.min(255, Math.max(0, n))).toString(16).padStart(2, '0')).join('');
/** part = how much of the second colour. */
export const mix = (a, b, part) => { const x = nums(a); const y = nums(b); return hexOf(x.map((n, i) => n + (y[i] - n) * part)); };
const lum = (hex) => { const [r, g, b] = nums(hex).map((n) => { const c = n / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
export const isHex = (v) => /^#[0-9a-f]{6}$/i.test(String(v || ''));
/** The steps of an own colour. Too light for white words on it = made darker until they can be read. */
export function ownSteps(hex) {
    let main = hex.toLowerCase();
    for (let i = 0; i < 40 && contrast(main, '#ffffff') < 5; i++) main = mix(main, '#000000', 0.06);
    return [OWN, 'My own', main, mix(main, '#000000', 0.38), mix(main, '#ffffff', 0.86), mix(main, '#ffffff', 0.94), '#fde047'];
}
/** The steps of the business's colour. Anything unknown (an older or newer app) = green. */
export function colourOf(brand) {
    if (brand?.theme === OWN && isHex(brand.themeColor)) return ownSteps(brand.themeColor);
    return COLOURS.find((c) => c[0] === brand?.theme) || COLOURS[0];
}
const STEP_NAMES = ['deep', 'dark', 'main', 'mid', 'light', 'soft'];
/** { '--t-main': '#…', … } for one colour; empty for the green look. */
export function colourVars([key, , main, dark, light, soft, accent]) {
    if (key === 'emerald') return {};
    const deep = mix(dark, '#000000', 0.28); const out = {
        '--brand-primary': main, '--brand-primary-dark': dark, '--brand-primary-light': light, '--brand-primary-soft': soft, '--brand-accent': accent,
        '--brand-gradient': `linear-gradient(135deg, ${deep} 0%, ${dark} 50%, ${main} 100%)`
    };
    [deep, dark, main, mix(main, '#ffffff', 0.25), light, soft].forEach((c, i) => { out[`--t-${STEP_NAMES[i]}`] = c; out[`--t-${STEP_NAMES[i]}-n`] = nums(c).join(', '); });
    return out;
}
const ALL_VARS = Object.keys(colourVars(COLOURS[1]));
export function paintColour(brand) {
    const c = colourOf(brand); const root = document.documentElement; const vars = colourVars(c);
    root.setAttribute('data-theme', c[0]);
    if (root.style?.setProperty) for (const k of ALL_VARS) { if (vars[k]) root.style.setProperty(k, vars[k]); else root.style.removeProperty(k); }
    document.getElementById('metaThemeColor')?.setAttribute('content', c[2]);
    return c;
}

const NORMAL = { size: 'normal', letters: 'inter', sun: false, calm: false, buzz: false };
/** What is chosen on this phone. */
export function phoneLook() {
    let s = {}; try { s = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { /* as normal */ }
    return { size: SIZES.some((x) => x[0] === s.size) ? s.size : 'normal', letters: LETTERS.some((x) => x[0] === s.letters) ? s.letters : 'inter', sun: s.sun === true, calm: s.calm === true, buzz: s.buzz === true };
}
export const isNormal = (s = phoneLook()) => Object.keys(NORMAL).every((k) => s[k] === NORMAL[k]);
/** How wide the page is drawn for this letter size, 1 = as always. A smaller page on the same glass = bigger letters. */
export const sizeShare = (key = phoneLook().size) => (SIZES.find((x) => x[0] === key)?.[2] || 430) / 430;
export const letterNames = (key = phoneLook().letters) => LETTERS.find((x) => x[0] === key)?.[1] || 'Inter';

/** Less movement: chosen here or in the phone's own settings. */
export const lessMovement = () => phoneLook().calm || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
/** A computer shows its pages at its own width: letter size is Ctrl and + there. */
export const isPhone = () => (navigator.maxTouchPoints || 0) > 0 && typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
export const canBuzz = () => inIosApp() || (isPhone() && typeof navigator.vibrate === 'function');

export function loadLetters(key) {
    const url = LETTERS.find((x) => x[0] === key)?.[2];
    if (!url || [...document.querySelectorAll('link[data-letters]')].some((l) => l.dataset.letters === key)) return;
    const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = url; l.dataset.letters = key; document.head.append(l);
}
function paintPhone() {
    const s = phoneLook(); const root = document.documentElement;
    root.classList.toggle('is-sun', s.sun); root.classList.toggle('is-calm', s.calm);
    loadLetters(s.letters);
    for (const k of ['--f-body', '--f-head']) { if (s.letters === 'inter') root.style.removeProperty(k); else root.style.setProperty(k, `"${letterNames(s.letters)}"`); }
}
/** Keep and show. fitText, the bottom bar and the page width listen to "resize". */
export function setPhoneLook(patch) {
    const s = { ...phoneLook(), ...patch };
    try { if (isNormal(s)) localStorage.removeItem(KEY); else localStorage.setItem(KEY, JSON.stringify(s)); } catch { return false; }
    paintPhone();
    window.dispatchEvent(new CustomEvent('drillrig:look'));
    window.dispatchEvent(new Event('resize'));
    return true;
}
const BUTTONS = 'button, [role="button"], [role="switch"], summary, .menu-tile, label.switch';
/** First thing of all (main.js), before the page is drawn: no green flash in a blue business. */
export function initLook(brandKey = 'borebill_brand') {
    try { paintColour(JSON.parse(localStorage.getItem(brandKey) || '{}')); } catch { /* green */ }
    try { paintPhone(); } catch { /* as normal */ }
    document.addEventListener('click', (e) => { if (e.isTrusted && phoneLook().buzz && e.target?.closest?.(BUTTONS)) buzz(); }, { capture: true, passive: true });
}
export function buzz() { try { if (inIosApp()) tapBuzz(); else navigator.vibrate?.(14); } catch { /* no buzz on this phone */ } }
