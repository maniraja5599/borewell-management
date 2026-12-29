// The moving parts of a festival wish (owner's pick, 29 Dec 2026): New Year crackers, the Pongal pot, Christmas snow and lights, the Deepavali lamp.
// Only CSS moves (styles/wish.css), about 10 seconds, then it rests. Nothing moves on a phone set to "less motion". No text of a user comes in here.
import { el } from '../../ui/sheet.js';

const C = ['#fbbf24', '#f472b6', '#5eead4', '#ffffff', '#fb923c'];
const dot = (style) => { const i = el('i'); for (const [k, v] of Object.entries(style)) i.style.setProperty(k, v); return i; };
const many = (n, f) => Array.from({ length: n }, (_, i) => dot(f(i)));
const box = (cls, kids, style = {}) => { const s = el('span', { class: cls }, kids); for (const [k, v] of Object.entries(style)) s.style.setProperty(k, v); return s; };
const burst = (x, y, c, d) => box('wf-burst', many(12, (i) => ({ '--a': `${i * 30}deg`, '--d': `${d}s`, background: C[c] })), { left: `${x}%`, top: `${y}%` });

/** back = behind the words, over the whole strip; on = on the picture (54 x 54). */
const FX = {
    'f-newyear': { back: () => [[30, 30, 0, 0], [52, 72, 1, 0.5], [70, 28, 2, 1], [84, 66, 3, 1.5], [43, 18, 4, 1.9]].map((b) => burst(...b)) },
    'f-christmas': {
        back: () => [box('wf-snow', many(20, (i) => ({ left: `${(i * 37) % 100}%`, width: `${3 + (i % 4)}px`, height: `${3 + (i % 4)}px`, '--t': `${3 + (i % 3)}s`, '--d': `${((i * 0.31) % 3).toFixed(2)}s`, '--x': `${((i % 5) - 2) * 9}px` })))],
        on: () => [box('wf-lights', [[24, 16, 0], [31, 24, 1], [18, 28, 2], [28, 34, 4], [36, 36, 1], [15, 38, 0]].map(([x, y, c], i) => dot({ left: `${x}px`, top: `${y}px`, background: C[c], '--d': `${(i * 0.18).toFixed(2)}s` })))]
    },
    'f-pongal': {
        back: () => [box('wf-sun', [])],
        on: () => [box('wf-steam', many(3, (i) => ({ left: `${18 + i * 8}px`, '--d': `${i * 0.5}s` }))),
            box('wf-froth', [-16, -10, -4, 4, 10, 16, -13, 13].map((x, i) => dot({ '--x': `${x}px`, '--d': `${(i * 0.27).toFixed(2)}s` })))]
    },
    'f-deepavali': {
        back: () => [burst(62, 30, 0, 0.4), burst(82, 64, 1, 1.3)],
        on: () => [box('wf-glow', []), box('wf-spark', many(14, (i) => ({ background: C[i % 3], '--x': `${Math.round(Math.cos(i * 2.4) * 30)}px`, '--y': `${-14 - ((i * 11) % 30)}px`, '--d': `${(i * 0.1).toFixed(1)}s` })))]
    }
};
export const wishBack = (pic) => (FX[pic]?.back ? [box('wf-back', FX[pic].back())] : []);
export const wishOn = (pic) => FX[pic]?.on?.() || [];
/** Its own ground colour: 'newyear' … or '' (the usual light one). */
export const wishGround = (pic) => (FX[pic] ? pic.slice(2) : '');
