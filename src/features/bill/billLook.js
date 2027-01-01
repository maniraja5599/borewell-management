// How the bill looks (owner, 25 and 29 Dec 2026): 8 designs in 8 colours. The one place that knows them.
// The paper itself never changes: a class and three colours on the card, everything else is styles/bill-looks.css.
// So the preview, the PDF, the picture, a saved bill and the admin console look the same, and no amount can change.
//   brand.billLook   '' = Clean, the bill as it always was
//   brand.billColor  '' = the colour theme of the app, as before
export const LOOKS = [
    { key: 'clean', label: 'Clean' },
    { key: 'band', label: 'Colour head' },
    { key: 'book', label: 'Bill book' },
    { key: 'soft', label: 'Soft' },
    { key: 'grid', label: 'Full lines' },
    { key: 'letter', label: 'Letterhead' },
    { key: 'modern', label: 'Modern' },
    { key: 'ink', label: 'Less ink' }
];
/** main colour, dark, light */
export const COLORS = [
    { key: 'green', label: 'Green', c: ['#15803d', '#0f4d27', '#eaf6ee'] },
    { key: 'blue', label: 'Blue', c: ['#1d4ed8', '#173a96', '#eaf0fd'] },
    { key: 'red', label: 'Red', c: ['#b91c1c', '#7f1717', '#fdeeee'] },
    { key: 'orange', label: 'Orange', c: ['#c2410c', '#7c2d12', '#fdf0e8'] },
    { key: 'purple', label: 'Purple', c: ['#7c3aed', '#4c1d95', '#f3eefe'] },
    { key: 'teal', label: 'Teal', c: ['#0f766e', '#134e4a', '#e6f5f3'] },
    { key: 'navy', label: 'Navy', c: ['#1e3a5f', '#12243d', '#e9eff6'] },
    { key: 'black', label: 'Black', c: ['#1f2937', '#0b1220', '#eef0f3'] }
];
const OF_THEME = { emerald: 'green', royal: 'blue', crimson: 'red', amber: 'orange', violet: 'purple', slate: 'black', teal: 'teal', copper: 'orange', indigo: 'navy', graphite: 'navy', wine: 'red', navy: 'navy', ocean: 'blue', olive: 'green', pink: 'red', coffee: 'orange' };
/** An own colour of the app: the bill gets the nearest of its 8. */
function nearest(hex) {
    if (!/^#[0-9a-f]{6}$/i.test(hex || '')) return '';
    const hue = (h) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); const mx = Math.max(r, g, b); const d = mx - Math.min(r, g, b); return d < 24 ? -1 : (mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60; };
    const mine = hue(hex); if (mine < 0) return 'black';
    const far = (x) => { const d = Math.abs(hue(x.c[0]) - mine); return Math.min(d, 360 - d); };
    return COLORS.slice(0, 6).reduce((a, x) => (far(x) < far(a) ? x : a)).key;
}

/** { look, color, own } own = a bill colour was chosen (else the app's theme colours the bill). Anything unknown = as before. */
export function lookOf(brand) {
    const look = LOOKS.some((x) => x.key === brand?.billLook) ? brand.billLook : 'clean';
    const own = COLORS.some((x) => x.key === brand?.billColor);
    return { look, own, color: own ? brand.billColor : OF_THEME[brand?.theme] || (brand?.theme === 'own' && nearest(brand.themeColor)) || 'green' };
}
export const lookText = (brand) => {
    const s = lookOf(brand);
    return `${LOOKS.find((x) => x.key === s.look).label} · ${COLORS.find((x) => x.key === s.color).label}`;
};

/** The colour half way to white, for the lines inside a table. */
const half = (hex) => '#' + [1, 3, 5].map((i) => Math.round((parseInt(hex.slice(i, i + 2), 16) + 255) / 2).toString(16).padStart(2, '0')).join('');

/** Put the look on a bill paper (.bill-receipt-card). */
export function paintLook(card, brand) {
    if (!card?.classList || !card.style?.setProperty) return;
    const s = lookOf(brand);
    for (const x of LOOKS) card.classList.toggle(`look-${x.key}`, x.key === s.look && x.key !== 'clean');
    const [main, dark, light] = COLORS.find((x) => x.key === s.color).c;
    // Clean without its own colour stays exactly on the app's theme colour.
    if (s.own || s.look !== 'clean') card.style.setProperty('--bc-brand', main); else card.style.removeProperty('--bc-brand');
    card.style.setProperty('--bc-dark', dark);
    card.style.setProperty('--bc-light', light);
    card.style.setProperty('--bc-line', half(main));
}
