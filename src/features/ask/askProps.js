// The thing that stands beside Chittu while it looks (askActs.js says which one): papers, tank, pipes, calendar, map, rig …
// Drawn with plain boxes and moved by the browser (transform and opacity only), so it stays light on an old phone. Styles: ask-acts.css.
// Names come from the business: they are put in as text, never as HTML.
import { el } from '../../ui/sheet.js';
import { svg3d } from '../../ui/icons3d.js';

const WAVE = 'M0 12V6q16-10 32.500 0t32.500 0 32.500 0 32.500 0 32.500 0 32.500 0 32.500 0 32.500 0V12Z';
const GLASS = '<svg viewBox="0 0 82 82"><path d="M54 54L74 74" stroke="#7a4b1e" stroke-width="11" stroke-linecap="round"/><circle cx="34" cy="34" r="27" fill="#d9f1ff66" stroke="#17503f" stroke-width="6"/><path d="M20 28q5-11 16-12" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round"/></svg>';
const TICK = '<svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="8" fill="#15803d"/><path d="M4.500 8.300l2.500 2.500 4.500-5" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** One box: class, style, and either our own drawing (html) or somebody's words (text). */
const box = (cls, style = '', { html, text, kids } = {}) => { const x = el('div', { class: cls, style: style || undefined, text }, kids || []); if (html) x.innerHTML = html; return x; };
const art = (name, px, cls, style) => box(cls, style, { html: svg3d(name, px) });
const paper = (cls, style) => box(`cp-pp ${cls}`, style, { html: '<u></u><u></u><u></u><u></u><u></u>' });
const first = (name) => [...String(name).trim()][0]?.toUpperCase() || '';

const DRAW = {
    bills(p, a) { // a pile of papers: most fly away, four stay in the hand
        p.append(paper('is-pile'));
        for (let i = 0, k = 0; i < 12; i++) { const keep = i % 3 === 2; p.append(paper(keep ? 'is-stay' : 'is-go', `animation-delay:${i * 120}ms;z-index:${keep ? 20 + k : 15 - i};${keep ? `--x:${74 + k * 23}px;--y:${-6 + Math.abs(k - 1.5) * 5}px;--r:${-12 + k * 8}deg` : ''}`)); if (keep) k++; }
        if (a.bills > 1) return { n: a.bills, pre: '', post: ' bills', dec: 0 };
    },
    tank(p, a) { p.append(box('cp-stick'), box('cp-tank', '', { html: `<div style="top:${100 - a.level}%"><svg viewBox="0 0 260 12"><path d="${WAVE}"/></svg></div><u style="top:30px"></u><u style="top:62px"></u><u style="top:94px"></u>` })); },
    pipes(p) { for (let r = 0, k = 0; r < 4; r++) for (let i = 0; i < 5 - r; i++) p.append(box('cp-pi', `left:${6 + i * 38 + r * 19}px;bottom:${4 + r * 33}px;animation-delay:${k++ * 90}ms`)); },
    bars(p, a) { // the real sizes, side by side
        const n = a.bars.length; const w = 194 / n; const top = Math.max(...a.bars.map((x) => x[1])) || 1; const best = a.bars.findIndex((x) => x[1] === top);
        a.bars.forEach(([t, v], i) => { const h = Math.max(6, Math.round(v / top * 116)); p.append(box(`cp-bar${i === best ? ' is-top' : ''}`, `left:${6 + i * w + w * .14}px;width:${w * .72}px;height:${h}px;animation-delay:${i * 260}ms`), box('cp-bl', `left:${6 + i * w + 1}px;width:${w - 2}px`, { kids: [el('span', { text: t })] })); });
        if (n === 2) { const [x, y] = a.bars.map((b) => Math.max(6, Math.round(b[1] / top * 116))); if (Math.abs(x - y) > 5) p.append(box('cp-gap', `left:${6 + (x < y ? 0 : w) + w * .14}px;width:${w * .72}px;bottom:${36 + Math.min(x, y)}px;height:${Math.abs(x - y)}px`)); }
    },
    search(p, a) { // a list of names, the glass stops on the right one
        const names = [...new Set([...a.names.filter((x) => x !== a.hit).slice(0, a.hit ? 4 : 5)])]; if (a.hit) names.splice(Math.min(3, names.length), 0, a.hit); while (names.length < 5) names.push('');
        const at = names.indexOf(a.hit || '\n'); const rows = names.slice(0, 5).map((x, i) => box('cp-nm', `top:${36 + i * 33}px`, { kids: x ? [el('span', { text: x })] : [el('u')] })); p.append(...rows);
        const glass = box('cp-lens', '', { html: GLASS }); p.append(glass);
        const y = (i) => 14 + i * 33; const end = at >= 0 ? [112, y(at) + 6] : [70, y(2)];
        glass.animate([[70, y(0)], [20, y(1)], [104, y(2)], [40, y(4)], [60, y(3)], end].map(([x, v]) => ({ transform: `translate(${x}px,${v}px)`, easing: 'ease-in-out' })), { duration: 1400, fill: 'forwards' });
        if (at >= 0) setTimeout(() => rows[at].classList.add('is-hit'), 1400);
    },
    people(p, a) { // they come one by one and are ticked
        const l = a.lines.length ? a.lines : ['', '', '', '', '', ''];
        l.forEach((t, i) => p.append(box('cp-man', `left:${8 + (i % 3) * 66}px;top:${40 + Math.floor(i / 3) * 80}px;animation-delay:${i * 190}ms`, { kids: [t ? el('b', { text: first(t) }) : art('worker-helper', 44, 'man-a'), a.ticks[i] === false ? null : box('cp-tk', `animation-delay:${i * 190 + 420}ms`, { html: TICK })].filter(Boolean) })));
    },
    coins(p) { // notes fall on the pile, coins beside it
        for (let i = 0; i < 7; i++) p.append(box('cp-note', `bottom:${6 + i * 11}px;left:${8 + (i % 2) * 5}px;--r:${(i % 3 - 1) * 2.5}deg;animation-delay:${i * 150}ms`, { text: '₹' }));
        for (let i = 0; i < 6; i++) p.append(box('cp-coin', `bottom:${5 + i * 9}px;left:${144 + (i % 2) * 3}px;animation-delay:${250 + i * 170}ms`));
    },
    calc(p) { // the keys go down one after the other
        const keys = [4, 0, 9, 5, 2, 11, 7, 3, 10]; const pad = box('cp-cal-k'); for (let i = 0; i < 12; i++) { const k = keys.indexOf(i); pad.append(el('i', { class: i === 11 ? 'is-eq' : undefined, style: k < 0 ? undefined : `animation:cp-key .3s ${k * 165}ms both` })); }
        p.append(box('cp-cal', '', { kids: [box('cp-cal-s', '', { kids: [el('u'), el('u'), el('u')] }), pad] }));
    },
    calendar(p, a) { // a real month: the ring goes over the days and stops on the day of the answer
        const [y, m, d] = a.day.split('-').map(Number); const lead = new Date(y, m - 1, 1).getDay(); const days = new Date(y, m, 0).getDate(); const grid = box('cp-mon-g');
        for (let i = 0; i < lead; i++) grid.append(el('i')); for (let i = 1; i <= days; i++) grid.append(el('i', { text: String(i), class: i === d ? 'is-day' : undefined }));
        const ring = box('cp-ring'); const at = (n) => { const i = lead + n - 1; return `translate(${(i % 7) * 26}px,${Math.floor(i / 7) * 21}px)`; };
        p.append(box('cp-mon', '', { kids: [box('cp-mon-t', '', { text: MON[m - 1] }), box('cp-mon-b', '', { kids: [grid, ring] })] }));
        ring.animate([1, Math.min(days, 11), Math.min(days, 24), Math.max(1, d > 14 ? d - 9 : d + 9), d].map((n) => ({ transform: at(n), easing: 'ease-in-out' })), { duration: 1400, fill: 'both' });
        setTimeout(() => grid.querySelector('.is-day')?.classList.add('is-on'), 1400);
    },
    map(p, a) { // pins drop on the places
        const spots = [[34, 26], [118, 52], [70, 88]]; const names = a.lines.slice(0, 3);
        p.append(box('cp-land', '', { html: '<svg viewBox="0 0 196 150"><path d="M0 40Q50 20 98 38T196 30V150H0Z" fill="#cfe9d4"/><path d="M0 96Q60 70 110 92T196 84V150H0Z" fill="#b3dbbd"/><path d="M-6 128C40 96 74 122 104 84S150 40 204 58" fill="none" stroke="#fff" stroke-width="9"/><path d="M-6 128C40 96 74 122 104 84S150 40 204 58" fill="none" stroke="#e0b64a" stroke-width="2" stroke-dasharray="8 7"/></svg>' }));
        spots.forEach(([x, y], i) => p.append(box('cp-pin', `left:${x}px;top:${y}px;animation-delay:${200 + i * 380}ms`, { kids: [art('map-pin', 46, 'pin-a'), names[i] ? el('span', { text: names[i] }) : null].filter(Boolean) })));
    },
    rig(p, a) { // the rod goes down through the ground; for water it comes up
        p.append(box('cp-mast', '', { html: svg3d('rig', 104) }), box(`cp-soil${a.water ? ' is-wet' : ''}`, '', { kids: [el('i'), el('i'), el('i'), box('cp-rod'), a.water ? box('cp-wet') : null].filter(Boolean) }));
        if (a.water) for (let i = 0; i < 6; i++) p.append(box('cp-jet', `--x:${-34 + i * 13}px;animation-delay:${900 + i * 90}ms`));
    },
    shelf(p, a) { // the things of the answer are put on the shelf
        const l = a.arts.length ? a.arts : [a.art]; const six = Array.from({ length: 6 }, (_, i) => l[i % l.length]);
        p.append(box('cp-rack')); six.forEach((x, i) => p.append(art(x, 48, 'cp-thing', `left:${14 + (i % 3) * 62}px;top:${44 + Math.floor(i / 3) * 74}px;animation-delay:${i * 200}ms`)));
    },
    bit(p) { p.append(art('drill', 104, 'cp-big is-bit'), box('cp-jaw is-l'), box('cp-jaw is-r'), box('cp-scale')); }, // two jaws close on the bit
    hammer(p) { p.append(art('hammer', 104, 'cp-big is-ham'), box('cp-rock')); for (let i = 0; i < 5; i++) p.append(box('cp-chip', `--x:${-52 + i * 26}px;--y:${-34 - (i % 2) * 22}px;animation-delay:${i % 2 * 110}ms`)); },
    gauge(p) { p.append(art('compressor', 76, 'cp-big is-gau'), box('cp-dial', '', { html: '<svg viewBox="0 0 120 70"><path d="M10 62A50 50 0 0 1 110 62" fill="#fff" stroke="#17503f" stroke-width="7" stroke-linecap="round"/><path d="M88 24A50 50 0 0 1 110 62" fill="none" stroke="#e59a1c" stroke-width="7" stroke-linecap="round"/></svg>', }), box('cp-hand')); },
    book(p, a) { p.append(box('cp-book', '', { kids: [box('cp-leaf is-l', '', { html: '<u></u><u></u><u></u><u></u><u></u>' }), box('cp-leaf is-r', '', { kids: [art(a.art, 54, 'leaf-a')] }), ...[0, 1, 2].map((i) => box('cp-turn', `animation-delay:${i * 420}ms`))] })); }
};

/** Puts the act into the scene. → { el, plate } ; plate = the small sign above it, its number runs up once. */
export function drawAct(scene, act) {
    const sign = el('span', { class: 'prop-sign', text: act.label }); const p = el('div', { class: `ask-prop is-${act.kind}`, 'aria-hidden': 'true' }, [sign]);
    const own = DRAW[act.kind](p, act) || act.plate; // the drawing may know a better number (how many bills)
    scene.append(p);
    if (own) runUp(sign, own, 1300);
    return p;
}
export const amountText = (n, x) => `${x.pre || ''}${Number(n).toLocaleString('en-IN', { minimumFractionDigits: x.dec || 0, maximumFractionDigits: x.dec || 0 })}${x.post || ''}`;
/** A number that runs up to its end and stands there. */
export function runUp(node, x, ms) {
    const t0 = performance.now(); const step = (t) => { if (!node.isConnected) return; const q = Math.min(1, Math.max(0, (t - t0) / ms)); node.textContent = amountText(q < 1 ? Math.floor(x.n * (1 - (1 - q) ** 2) * 10 ** (x.dec || 0)) / 10 ** (x.dec || 0) : x.n, x); if (q < 1) requestAnimationFrame(step); };
    node.textContent = amountText(0, x); requestAnimationFrame(step);
}
