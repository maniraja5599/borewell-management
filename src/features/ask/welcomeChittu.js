// A new person has just signed in: Chittu flies in, stands on the edge of the first question and says welcome with their name
// (owner's pick A, 30 Dec 2026). No screen of its own and no extra tap: the question under it can be answered at any moment, and
// Chittu goes with it. No room above the card (a small phone lying down), or something breaks: the old "Welcome, Ravi!" stays.
import { lessMovement } from '../../ui/look.js';
import { noteError } from '../../cloud/errorLog.js';
import { el } from '../../ui/sheet.js';
import { bird, loadBird } from './chittu.js';

const SIZE = 132; const ROOM = 170; // px above the card for the bird and what it says
const still = () => lessMovement();
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const BUSINESS = /bore|rig\b|rigs|drill|enterprise|trader|agenc|service|compan|works|industr|earth|mover|&/i;
const nice = (w) => (w === w.toUpperCase() || w === w.toLowerCase() ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() : w); // "RAVI" → "Ravi"; "McDonald" and Tamil stay
/**
 * What to call them (pure): the first real name, never an initial ("K. Ravi" → "Ravi"); a business keeps its whole name.
 * Without a name the letters at the start of the mail; nothing useful there = ''.
 */
export function callName({ name, email } = {}) {
    const all = String(name || '').normalize('NFC').replace(/[^\p{L}\p{M}\p{N}\s.&'-]/gu, ' ').trim();
    const list = all.split(/[\s.]+/).filter((w) => /\p{L}/u.test(w));
    if (list.length && BUSINESS.test(all)) return list.map(nice).reduce((s, w) => (`${s} ${w}`.length <= 32 ? `${s} ${w}` : s)).slice(0, 32); // whole words only
    const letters = (w) => w.match(/\p{L}/gu).length;
    const one = list.find((w) => letters(w) > 2 || (/[^\u0000-\u024f]/.test(w) && letters(w) > 1)) || list.sort((a, b) => b.length - a.length)[0];
    if (one) return nice(one).slice(0, 24);
    const mail = (String(email || '').split('@')[0].match(/^[a-z]+/i) || [''])[0];
    return mail.length > 2 && mail.length <= 14 && !BUSINESS.test(mail) ? nice(mail) : '';
}

/** → { bye() }, or null when there is no room: then the card keeps its own welcome. */
export function flyInWelcome(overlay, card, name) {
    if (card.offsetTop < ROOM) return null;
    const b = bird({ size: SIZE, first: still() ? 'hello' : 'fly', rest: 'calm', alive: true });
    const mover = el('div', { class: 'wc-bird', onclick: () => b.mood('happy', 1400) }, [b.el]);
    const say = el('div', { class: 'wc-say', role: 'status' }, []);
    let gone = false;
    const place = () => { // on the edge of the card, wherever it is now
        if (gone) return;
        if (card.offsetTop < ROOM) { bye(); return; }
        const left = card.offsetLeft + 6;
        mover.style.left = `${left}px`; mover.style.top = `${card.offsetTop - SIZE * 0.9}px`;
        say.style.left = `${left + SIZE - 10}px`; say.style.bottom = `${overlay.clientHeight - card.offsetTop + 58}px`;
        say.style.maxWidth = `${Math.min(250, overlay.clientWidth - left - SIZE - 4)}px`;
    };
    const seen = new ResizeObserver(place);
    function bye() { if (gone) return; gone = true; seen.disconnect(); for (const x of [mover, say]) { x.classList.add('is-gone'); setTimeout(() => x.remove(), 260); } }
    mover.style.visibility = 'hidden';
    overlay.append(mover, say); place(); seen.observe(card); seen.observe(overlay);
    (async () => {
        await Promise.race([loadBird(), wait(1500)]); // a slow signal: the still picture flies
        for (let i = 0; i < 60 && document.querySelector('#appSplashScreen:not(.fade-out)'); i++) await wait(100); // not behind the opening picture
        if (gone) return;
        mover.style.visibility = '';
        if (!still()) {
            const x = overlay.clientWidth - mover.offsetLeft - SIZE * 0.5; const y = -mover.offsetTop - 10;
            const at = (k, m, s, r) => ({ transform: `translate(${Math.round(x * k)}px, ${Math.round(y * m)}px) rotate(${r}deg) scale(${s})` });
            await mover.animate([at(1, 1, 0.35, 0), at(0.7, 0.85, 0.55, -8), at(0.9, 0.5, 0.75, 6), at(0.5, 0.18, 0.92, -6), at(0, 0, 1, 0)], { duration: 1900, easing: 'cubic-bezier(.35, .1, .35, 1)', fill: 'backwards' }).finished.catch(() => {});
        }
        if (gone) return;
        say.append(el('b', { text: name ? `Welcome, ${name}!` : 'Welcome!' }), el('small', { text: 'I am Chittu. I will help you with every bill.' }));
        say.classList.add('is-on');
        b.mood('hello', 2600); await wait(2700);
        if (!gone) b.mood('happy', 1400);
    })().catch((e) => { noteError(e, 'chittu welcome'); bye(); });
    return { bye };
}
