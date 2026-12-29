// The messages from DrillRig on top of the app, one at a time (owner's pick A, 29 Dec 2026): a swipe up brings the next one, a swipe down the one
// before, and they change by themselves every 6 seconds until each was seen twice. One message only: it stands still, as before.
import { el } from '../../ui/sheet.js';
import { icon } from '../../ui/icon.js';
import { wishBack, wishGround, wishOn } from './wishFx.js';

const STAY = 6000; const ROUNDS = 2; const SWIPE = 18; // px

/** strip = the box; pic(ic, size) draws a picture; onClose(id) = the cross. show(list) with [{ id, pic, fest, title, body, action }]. */
export function createWishStrip(strip, { pic, onClose }) {
    let cards = []; let at = 0; let left = 0; let timer = 0; let dots = null; let from = null; let swiped = false;
    const stop = () => { clearTimeout(timer); timer = 0; };
    const wait = () => { stop(); if (cards.length > 1 && left > 0) timer = setTimeout(() => { if (!strip.hidden && !document.hidden) { left -= 1; turn(1); } else wait(); }, STAY); };
    function place(way = 0) {
        cards.forEach((c, i) => {
            const on = i === at; const was = c.classList.contains('is-on');
            c.classList.toggle('is-on', on);
            c.classList.toggle('is-up', !on && (was ? way > 0 : way < 0)); // where it waits: above or below
            c.inert = !on;
        });
        strip.classList.toggle('on-dark', cards[at]?.classList.contains('is-dark') || false);
        if (dots) { [...dots.children].forEach((d, i) => d.classList.toggle('is-on', i === at)); dots.setAttribute('aria-label', `Next message, this is ${at + 1} of ${cards.length}`); }
    }
    function turn(way) {
        if (cards.length < 2) return;
        const next = (at + way + cards.length) % cards.length;
        // The one that comes in starts on its own side, without being seen on the way there.
        const c = cards[next]; c.classList.add('no-move'); c.classList.toggle('is-up', way < 0); void c.offsetHeight; c.classList.remove('no-move');
        at = next; place(way); wait();
    }
    const card = (m) => {
        const ground = wishGround(m.pic);
        return el('div', { class: `qm-card${m.fest ? ' is-fest' : ''}${ground ? ` on-${ground}` : ''}${['newyear', 'christmas', 'deepavali'].includes(ground) ? ' is-dark' : ''}`, 'data-id': m.id }, [
            ...wishBack(m.pic),
            el('span', { class: 'qm-pic', 'aria-hidden': 'true' }, [pic(m.pic, m.fest ? 54 : 34), ...wishOn(m.pic)]),
            el('span', { class: 'qm-tx' }, [el('strong', { text: m.title }), m.body ? el('small', { text: m.body }) : null, m.action || null]),
            el('button', { type: 'button', class: 'qm-x', 'aria-label': 'Close message', onclick: () => onClose(m.id) }, [icon('x')])]);
    };
    // the finger: only when there is more than one, else the page scrolls as usual
    strip.addEventListener('pointerdown', (e) => { swiped = false; if (cards.length > 1) { from = e.clientY; stop(); } });
    const up = (e) => {
        if (from === null) return;
        const d = e.type === 'pointerup' ? e.clientY - from : 0; from = null;
        if (Math.abs(d) > SWIPE) { swiped = true; setTimeout(() => { swiped = false; }, 60); left = 0; turn(d < 0 ? 1 : -1); } else wait();
    };
    window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
    strip.addEventListener('click', (e) => { if (swiped) { swiped = false; e.stopPropagation(); e.preventDefault(); } }, true); // a swipe over the button is not a tap

    return {
        stop,
        /** The one on the screen stays there when it is still in the list. */
        show(list) {
            const now = cards[at]?.dataset.id;
            cards = list.map(card);
            at = Math.max(0, list.findIndex((m) => String(m.id) === now));
            left = list.length > 1 ? list.length * ROUNDS : 0;
            dots = list.length > 1 ? el('button', { type: 'button', class: 'qm-dots', onclick: () => { left = 0; turn(1); } }, list.map(() => el('i'))) : null;
            strip.classList.toggle('is-many', list.length > 1);
            strip.replaceChildren(...cards, ...(dots ? [dots] : []));
            place(); wait();
        }
    };
}
