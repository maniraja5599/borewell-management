// Chittu, the face of Ask DrillRig (owner, 29 Dec 2026: 3D bird, the name, Rig gold to start, the colour is changed here).
// The big bird is drawn by the phone (bird3d.js, WebGL). It is loaded only when the page opens, and drawn only there.
// The small one on the button and in the page's title (owner: "no background, moving, in the popup and in the app") is a
// moving picture made from the same bird (session-tools/canvas/bird3d/live.mjs): it waves, blinks and looks round without
// the graphics chip. It comes after the page is up; until then, with "less motion" or no signal, the still one stands there.
import { el } from '../../ui/sheet.js';
import { noteError } from '../../cloud/errorLog.js';
import amber from './faces/amber.webp?inline';
import violet from './faces/violet.webp?inline';
import dark from './faces/dark.webp?inline';
import green from './faces/green.webp?inline';
import blue from './faces/blue.webp?inline';
import teal from './faces/teal.webp?inline';
import amberLive from './faces/amber-live.webp?url';
import violetLive from './faces/violet-live.webp?url';
import darkLive from './faces/dark-live.webp?url';
import greenLive from './faces/green-live.webp?url';
import blueLive from './faces/blue-live.webp?url';
import tealLive from './faces/teal-live.webp?url';
import { readAsk } from './askStore.js';
import { IDLE_EVERY, idleAct } from './acts.js';

const FACE = { amber, violet, dark, green, blue, teal };
const LIVE = { amber: amberLive, violet: violetLive, dark: darkLive, green: greenLive, blue: blueLive, teal: tealLive };
export const LOOKS = [['amber', 'Rig gold'], ['violet', 'Violet'], ['dark', 'Charcoal'], ['green', 'Leaf green'], ['blue', 'Water blue'], ['teal', 'Deep teal']];
export const lookNow = () => { const l = readAsk().look; return FACE[l] ? l : 'amber'; };
/** The still one, no background. */
export const face = (look = lookNow(), cls = '') => el('img', { class: `ask-face${cls ? ` ${cls}` : ''}`, src: FACE[look], alt: '', width: '44', height: '44', draggable: 'false' });

const here = new Set(); // moving pictures already on this phone
const calmWanted = () => matchMedia('(prefers-reduced-motion: reduce)').matches || navigator.connection?.saveData === true;
/** The small moving one: the still picture at once, the moving one when it has come. */
export function liveFace(look = lookNow()) {
    const img = face(look, 'is-live');
    if (calmWanted()) return img;
    if (here.has(look)) { img.src = LIVE[look]; return img; }
    const get = () => { const x = new Image(); x.onload = () => { here.add(look); img.src = LIVE[look]; }; x.src = LIVE[look]; };
    setTimeout(get, document.readyState === 'complete' ? 60 : 2500); // the first page comes first
    return img;
}

let loading = null;
const canDraw = () => { try { return Boolean(document.createElement('canvas').getContext('webgl')); } catch { return false; } };
/** true once the moving bird can be used. */
export function loadBird() {
    loading ||= (canDraw() ? import('./bird3d.js').then(() => window.DrillBird.prepare()).then((ok) => ok !== false && Boolean(customElements.get('drill-bird'))) : Promise.resolve(false)).catch((e) => { loading = null; noteError(e, 'ask bird'); return false; });
    return loading;
}
/**
 * The bird on the page: { el, mood(name, ms), look(name), size(px) }. mood(…, ms) goes back to the resting mood after ms.
 * The still face stands there till the drawn one is ready. alive = it does something small by itself while it rests (acts.js).
 */
export function bird({ size, look = lookNow(), rest = 'calm', first = rest, alive = false }) {
    const box = el('span', { class: 'ask-bird', 'aria-hidden': 'true' }, [face(look)]);
    let tag = null; let now = first; let back = rest; let timer = 0; let px = size;
    const fit = () => { box.style.width = box.style.height = `${px}px`; };
    fit();
    loadBird().then((ok) => {
        if (!ok) return;
        tag = document.createElement('drill-bird');
        for (const [k, v] of Object.entries({ size: px, mood: now, look })) tag.setAttribute(k, v);
        box.replaceChildren(tag);
    });
    const set = (m) => { now = m; tag?.setAttribute('mood', m); };
    let count = Math.floor(Math.random() * 5);
    const idle = () => { // not while it is busy, small (the keyboard is open), out of sight, or when the phone asks for less motion
        if (!box.isConnected) { clearInterval(every); return; }
        if (now !== 'calm' || !tag || px < 100 || document.hidden || box.offsetParent === null || calmWanted()) return;
        const [m, ms] = idleAct(count++);
        clearTimeout(timer); set(m); timer = setTimeout(() => set(back), ms);
    };
    const every = alive ? setInterval(idle, IDLE_EVERY) : 0;
    return {
        el: box,
        mood(m, ms = 0) { clearTimeout(timer); set(m); if (ms) timer = setTimeout(() => set(back), ms); else back = m; },
        rest(m) { back = m; },
        look(l) { look = l; if (tag) tag.setAttribute('look', l); else box.querySelector('img').src = FACE[l]; },
        size(n) { px = n; fit(); tag?.setAttribute('size', n); }
    };
}
/** The hills, the rig and the coconut tree behind it; the sky goes with the hour (css: is-eve, is-ngt). */
export const SCENE = `<svg viewBox="0 0 411 420" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><circle class="sun" cx="322" cy="92" r="34"/><g class="st"><circle cx="50" cy="206" r="2"/><circle cx="132" cy="216" r="1.500"/><circle cx="196" cy="208" r="2"/><circle cx="262" cy="222" r="1.500"/><circle cx="384" cy="210" r="2"/><circle cx="22" cy="228" r="1.500"/></g>
<g class="cl"><path d="M30 178a16 16 0 0 1 28-12a20 20 0 0 1 37 5a12 12 0 0 1 2 24H38a9 9 0 0 1-8-17Z"/><path d="M300 176a12 12 0 0 1 21-9a15 15 0 0 1 28 4a9 9 0 0 1 1 18H306a7 7 0 0 1-6-13Z"/></g>
<path class="h1" d="M0 270C60 214 116 220 166 250S280 226 330 238S396 262 411 252V420H0Z"/>
<g class="fr"><path d="M54 292L64 176H70L80 292H74L72 270H62L60 292ZM64 262H70L69 246H65ZM65 236H69L68.500 220H65.500Z"/><rect x="36" y="288" width="82" height="13" rx="3"/><path d="M100 288V272H112L118 282V288Z"/><circle cx="50" cy="303" r="6"/><circle cx="66" cy="303" r="6"/><circle cx="106" cy="303" r="6"/>
<path d="M352 306C356 280 356 262 350 240L355 239C361 262 362 284 360 306Z"/><path d="M352 240C338 226 324 228 316 240C330 236 342 238 352 242C344 246 338 254 338 264C346 254 352 248 354 242C362 246 370 252 374 264C376 250 368 242 358 239C368 232 380 234 390 242C384 226 368 222 356 236C356 226 348 216 336 216C344 222 350 230 352 240Z"/></g>
<path class="h2" d="M0 312C90 286 180 304 250 300S370 290 411 304V420H0Z"/><path class="h3" d="M0 352C110 326 300 326 411 352V420H0Z"/></svg>`;
