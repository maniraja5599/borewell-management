// Chittu, the face of Ask DrillRig (owner, 29 Dec 2026: 3D bird, the name, Rig gold to start, the colour is changed here).
// The big bird is drawn by the phone (bird3d.js, WebGL). It is loaded only when the page opens, and drawn only there.
// The small one on the button and in the page's title (owner: "no background, moving, in the popup and in the app") is a
// moving picture made from the same bird (session-tools/canvas/bird3d/live.mjs): it waves, blinks and looks round without
// the graphics chip. It comes after the page is up; until then, with "less motion" or no signal, the still one stands there.
import { lessMovement } from '../../ui/look.js';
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
import { IDLE, ON_EDGE, REST_MS, TAPPED, bagOf, idleBag } from './acts.js';

const FACE = { amber, violet, dark, green, blue, teal };
const LIVE = { amber: amberLive, violet: violetLive, dark: darkLive, green: greenLive, blue: blueLive, teal: tealLive };
export const LOOKS = [['amber', 'Rig gold'], ['violet', 'Violet'], ['dark', 'Charcoal'], ['green', 'Leaf green'], ['blue', 'Water blue'], ['teal', 'Deep teal']];
export const lookNow = () => { const l = readAsk().look; return FACE[l] ? l : 'amber'; };
/** The still one, no background. */
export const face = (look = lookNow(), cls = '') => el('img', { class: `ask-face${cls ? ` ${cls}` : ''}`, src: FACE[look], alt: '', width: '44', height: '44', draggable: 'false' });

const here = new Set(); // moving pictures already on this phone
/** The address of the small moving one. */
export const liveUrl = (look = lookNow()) => LIVE[look];
export const calmWanted = () => lessMovement() || navigator.connection?.saveData === true;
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
const RESTING = new Set(['calm', 'alert', 'sleep']); // it plays between these; with something to say, or at night, it goes back to it
const canDraw = () => { try { return Boolean(document.createElement('canvas').getContext('webgl')); } catch { return false; } };
/** true once the moving bird can be used. */
export function loadBird() {
    loading ||= (canDraw() ? import('./bird3d.js').then(() => window.DrillBird.prepare()).then((ok) => ok !== false && Boolean(customElements.get('drill-bird'))) : Promise.resolve(false)).catch((e) => { loading = null; noteError(e, 'ask bird'); return false; });
    return loading;
}
/**
 * The bird on the page: { el, mood(name, ms), look(name), size(px) }. mood(…, ms) goes back to the resting mood after ms.
 * alive: 'edge' = it stands on the edge of a card and may be naughty there too.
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
    const set = (m) => { now = m; tag?.setAttribute('mood', m); box.classList.toggle('is-pace', ON_EDGE.has(m)); box.classList.toggle('is-behind', m === 'peek' || m === 'slip'); };
    const next = alive === 'edge' ? idleBag() : bagOf(IDLE);  const poked = bagOf(TAPPED); let from = performance.now() + REST_MS;
    const idle = () => { // not while it is busy, small (the keyboard is open), out of sight, or when the phone asks for less motion
        if (!box.isConnected) { clearInterval(every); return; }
        const quiet = now === back && RESTING.has(now);
        if (!quiet || !tag || px < 100 || box.closest('.is-typing') || document.hidden || box.offsetParent === null || calmWanted()) { from = performance.now() + (back === 'calm' ? REST_MS : 5200); return; }
        if (performance.now() < from) return;
        const [m, ms] = next();
        clearTimeout(timer); set(m); timer = setTimeout(() => set(back), ms);
    };
    const every = alive ? setInterval(idle, 400) : 0;
    return {
        el: box,
        mood(m, ms = 0) { clearTimeout(timer); set(m); if (ms) timer = setTimeout(() => set(back), ms); else back = m; },
        rest(m) { back = m; },
        /** A finger on it: it does something, each time another thing. Not while it looks for an answer. */
        poke() { if (!tag || calmWanted() || ['think', 'write', 'listen', 'talk'].includes(now)) return; const [m, ms] = poked(); clearTimeout(timer); set('calm'); set(m); timer = setTimeout(() => set(back), ms); },
        look(l) { look = l; if (tag) tag.setAttribute('look', l); else box.querySelector('img').src = FACE[l]; },
        size(n) { px = n; fit(); tag?.setAttribute('size', n); }
    };
}
