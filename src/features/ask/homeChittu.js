// Chittu comes to the Home page (owner, 29 Dec 2026: "small suggestions on the home page, coming in animated, flying or walking").
// It leaves the button at the top right, flies down in a curve, walks a few steps along the bottom bar and says ONE thing: what it
// noticed (a bore tomorrow, an old due, pipes short), else a question it can answer. Tap = the answer. ✕ or some seconds later it
// flies back to its button. Rules, so that it helps and never disturbs:
//   • only on Home, only after the first bill, never while a popup, the keyboard or another page is there; those send it away at once
//   • when the app is opened, then again after 3 hours at the earliest; closed with ✕ twice in a row: once a day
//   • what Home shows already (next bores, short pipes) is not said again
//   • never the same thing twice in a row; "This is normal" in Ask DrillRig keeps a thing quiet here too
//   • Menu of Chittu (its colour page): "Come to the Home page" can be switched off. With "less motion" it only appears.
import { lessMovement } from '../../ui/look.js';
import { noteError } from '../../cloud/errorLog.js';
import { el } from '../../ui/sheet.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { svg3d } from '../../ui/icons3d.js';
import { hasFirstBill } from '../home/homeMath.js';
import { popupBusy } from '../reminders/openReminders.js';
import { visibleRigs } from '../../cloud/access.js';
import { ASKABLE, answer, mayAsk, noticed } from './askAnswers.js';
import { understandAll } from './askMath.js';
import { noteVisit, readAsk } from './askStore.js';
import { bird } from './chittu.js';

const HOURS = 3; const STAY_MS = 14e3; const SIZE = 104;
const ymd = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const still = () => lessMovement();
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let here = null; // the visit that is on the screen

/** Is it time (pure)? visit = { at, shut } of the last one. */
export const isTime = (visit, now) => !visit?.off && now - (visit?.at || 0) >= (visit?.shut >= 2 ? 24 : HOURS) * 36e5;
// What Home does not show by itself, one after the other. Chittu says the fact, not only the question.
const FACTS = ['compare', 'topcust', 'enough', 'places', 'why', 'operators', 'rigs', 'average', 'topbore', 'pipesused', 'spent'];
/** The one thing to say: { key, t, s, art, go | ask }, else null. */
export function whatToSay(app, now = new Date()) {
    const d = readAsk(now.getTime()); const today = ymd(now); const last = d.visit?.key || '';
    const seen = noticed(app, today).filter((x) => !/^(next|pipe)\|/.test(x.key) && !d.quiet[x.key] && x.key !== last)[0]; // the next bores and short pipes stand on Home already
    if (seen) return seen;
    const list = FACTS.filter((id) => mayAsk(app, id)); const at = list.indexOf(last.replace('ask|', '')) + 1; const know = { today, rigs: visibleRigs(), people: [], places: [], kinds: [] };
    for (const id of [...list.slice(at), ...list.slice(0, at)]) {
        const q = ASKABLE[id][0]; let a = null;
        try { const u = understandAll(q, know)[0]; a = u?.sure && u.id === id ? answer(app, u, q, today) : null; } catch (e) { noteError(e, `chittu fact ${id}`); }
        if (!a || a.none || !a.rows?.length || ['calm', 'sorry'].includes(a.mood)) continue; // nothing to tell yet
        const short = a.head.length <= 84;
        return { key: `ask|${id}`, t: short ? a.head : q, s: short ? `${q.replace(/\?$/, '')}. Tap to see all` : 'Tap, I will tell you', art: ASKABLE[id][1], ask: q, mood: a.mood };
    }
    return null;
}
const homeShown = () => document.getElementById('tab-home')?.classList.contains('active') && document.visibilityState === 'visible' && !document.body.classList.contains('keyboard-open');
const free = (app) => homeShown() && !popupBusy() && hasFirstBill(app.history);

/** Ask from outside (tests, after the start): comes when it may. */
export async function visitHome(app, { force = false } = {}) {
    if (here || !free(app)) return false;
    const now = Date.now();
    if (!force && !isTime(readAsk().visit, now)) return false;
    let say = null;
    try { say = whatToSay(app); } catch (e) { noteError(e, 'chittu visit'); }
    if (!say) return false;
    const bar = document.querySelector('.bottom-nav'); const door = document.getElementById('headerDashboardBtn');
    if (!door?.getClientRects().length) return false;
    const low = () => { const r = bar?.getBoundingClientRect(); return r && r.height && r.top > innerHeight / 2 ? innerHeight - r.top : 0; }; // on a computer the bar is at the side
    const left = Math.max(6, (document.getElementById('tab-home').getBoundingClientRect().left || 0) + 2);

    const b = bird({ size: SIZE, first: still() ? 'tell' : 'fly', rest: 'calm' });
    const mover = el('div', { class: 'cv-bird' }, [b.el]);
    const text = el('button', { type: 'button', class: 'cv-say', onclick: () => leave('tap') }, [el('span', { class: 'cv-pic', 'aria-hidden': 'true' }), el('span', { class: 'cv-t' }, [el('b', { text: say.t }), say.s ? el('small', { text: say.s }) : null])]);
    text.firstChild.innerHTML = svg3d(say.art, 30);
    const bubble = el('div', { class: 'cv-bubble', role: 'status', hidden: true }, [text, el('button', { type: 'button', class: 'cv-x', 'aria-label': 'Close', onclick: () => leave('shut') }, [icon('x')])]);
    const box = el('div', { class: 'cv', id: 'chittuVisit' }, [mover, bubble]);
    box.style.bottom = `${low() + 6}px`; box.style.left = `${left}px`;
    document.body.append(box); paintIcons();
    noteVisit(say.key, now);
    door.classList.add('is-out'); // it is not at home now

    let gone = false; let timer = 0; let move = null;
    /** From its button to its place here, and back: a curve, small and far away first. */
    const path = () => {
        const d = door.getBoundingClientRect(); const m = box.getBoundingClientRect(); const x = d.left + d.width / 2 - (m.left + SIZE / 2); const y = d.top + d.height / 2 - (m.bottom - SIZE / 2);
        const at = (px, py, s, r = 0) => `translate(${Math.round(px)}px, ${Math.round(py)}px) rotate(${r}deg) scale(${s})`;
        const land = Math.min(x * 0.62, 190);
        return { land, walk: at(land, 0, 1), air: [at(x, y, 0.42), at(x * 0.72, y * 0.86, 0.6, -8), at(x * 0.95, y * 0.52, 0.8, 6), at(x * 0.9, y * 0.2, 0.95, -6), at(land, 0, 1)] };
    };
    const play = (frames, ms, easing) => { move?.cancel(); move = mover.animate(frames.map((transform) => ({ transform })), { duration: ms, easing, fill: 'both' }); return move.finished.catch(() => {}); };
    const watch = setInterval(() => { if (!free(app)) leave('away'); }, 250);
    async function leave(how) {
        if (gone) return; gone = true; clearTimeout(timer); clearInterval(watch); bubble.hidden = true;
        if (how !== 'away') noteVisit(say.key, now, how);
        if (how === 'tap') { b.mood('happy'); if (say.ask) app.openAsk({ q: say.ask }); else say.go?.(); }
        if (how === 'shut' || how === 'time') { if (!still()) { b.mood('flyoff'); await play(path().air.slice().reverse(), 1150, 'ease-in'); } }
        else { box.classList.add('is-gone'); await wait(260); }
        box.remove(); door.classList.remove('is-out'); if (here === me) here = null;
    }
    const me = { leave, say }; here = me;
    if (!still()) {
        const p = path();
        await play(p.air, 1700, 'cubic-bezier(.35, .1, .35, 1)'); if (gone) return true;
        b.mood('walk'); await play([p.walk, 'translate(0, 0)'], Math.max(700, p.land * 9), 'linear'); if (gone) return true;
    }
    b.mood(say.mood && say.mood !== 'sleep' ? say.mood : 'tell', 3600); b.rest('calm');
    bubble.hidden = false;
    timer = setTimeout(() => leave('time'), STAY_MS);
    return true;
}
/** Called once after the start: looks every few seconds whether it may come. */
export function startVisits(app) {
    app.chittuVisit = (o) => visitHome(app, o);
    if (navigator.webdriver) return; // a test calls it itself; it must not walk through the pictures of the other suites
    const look = () => { visitHome(app).catch((e) => noteError(e, 'chittu visit')); };
    setInterval(() => { if (document.visibilityState === 'visible') look(); }, 5000);
    setTimeout(look, 1500);
}
