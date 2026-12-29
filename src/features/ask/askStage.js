// The place Chittu talks from: the sky and the bird, the talk below, the box at the bottom (30 Dec 2026). Used by Ask DrillRig
// (askPage.js) and by a staff person's own page (mywork/myAskPage.js), so both look and move the same.
//   • The box writes a question by itself, letter by letter; the arrow asks the one it shows.
//   • Chittu does its part to the end, then goes up and the answer has the whole page. The next question brings it back.
import { el, input } from '../../ui/sheet.js';
import { icon } from '../../ui/icon.js';
import { svg3d } from '../../ui/icons3d.js';
import { SCENE, bird } from './chittu.js';

const SHOW_MS = 3600; // how long a feeling is shown after an answer
const FOLD_MS = 480; // Chittu going up (ask.css, .is-up)
export const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const wait = (ms) => new Promise((r) => setTimeout(r, still() ? 0 : ms));

/** A 3D picture at the left of a line. */
export const pic = (art, px = 30) => { const x = el('span', { class: 'ask-pic', 'aria-hidden': 'true' }); x.innerHTML = svg3d(art, px); return x; };

/** idea(n) = the n-th question the box writes. label = the name of the box for a screen reader. onAsk(text). */
export function makeStage(sheet, { hour, label, idea, onAsk }) {
    const root = sheet.body.closest('.tt-sheet');
    root.classList.add('ask-sheet');
    const night = hour >= 19 || hour < 5; const eve = !night && hour >= 16;
    const b = bird({ size: 176, first: 'hello', rest: 'calm' });
    const scene = el('div', { class: `ask-scene${night ? ' is-ngt' : eve ? ' is-eve' : ''}` });
    scene.innerHTML = SCENE; // our own picture, no user text
    scene.append(b.el);
    const log = el('div', { class: 'ask-log', 'aria-live': 'polite' });
    const box = input('askText', { type: 'text', 'aria-label': label, enterkeyhint: 'send', autocapitalize: 'off', spellcheck: 'false', maxlength: '160' });
    let shown = ''; let which = 0; let at = 0; let rest = 0;
    const go = () => onAsk(box.value.trim() || shown);
    const send = el('button', { type: 'button', class: 'ask-send', id: 'askSend', 'aria-label': 'Ask', onclick: go }, [icon('arrow-up')]);
    const chips = el('div', { class: 'ask-chips', role: 'group', 'aria-label': 'Questions' });
    const hints = el('div', { class: 'ask-hints', hidden: true });
    const foot = el('div', { class: 'ask-foot' }, [hints, chips, el('form', { class: 'ask-box', onsubmit: (e) => { e.preventDefault(); go(); } }, [box, send])]);
    root.append(foot);
    sheet.body.replaceChildren(scene, log);

    /** The last question stands right under Chittu, its answer below it: a long answer is read from its top. */
    const down = () => { requestAnimationFrame(() => {
        const page = sheet.scroller; const q = [...log.querySelectorAll('.ask-q')].pop();
        const top = q ? q.getBoundingClientRect().top - page.getBoundingClientRect().top + page.scrollTop - (scene.offsetParent ? (root.classList.contains('is-up') ? 0 : root.classList.contains('is-typing') ? 88 : 124) : 0) - 10 : 0; // the scene while typing, while talking
        page.scrollTo({ top: Math.max(0, top), behavior: still() ? 'auto' : 'smooth' });
    }); };
    let foldT = 0; let held = false; let turn = 0;
    const fold = (on) => { clearTimeout(foldT); root.classList.toggle('is-up', on); };
    /** Chittu shows its feeling to the end, then goes up: the answer gets the whole page. */
    const leaveSoon = () => { clearTimeout(foldT); held = false; const mine = turn; foldT = setTimeout(() => { if (mine !== turn || !scene.isConnected || root.classList.contains('is-typing')) return; fold(true); if (!held) setTimeout(() => { if (mine === turn && !held) down(); }, still() ? 0 : FOLD_MS); }, still() ? 1200 : SHOW_MS + 300); };
    for (const ev of ['pointerdown', 'wheel', 'touchmove']) sheet.scroller.addEventListener(ev, () => { held = true; }, { passive: true }); // they are reading: nothing moves under the finger

    const write = () => {
        if (!box.isConnected || box.value) return;
        const text = idea(which) || '';
        shown = text;
        if (still()) { box.placeholder = text; if (++rest > 70) { rest = 0; which++; } return; }
        if (at < text.length) { at++; box.placeholder = text.slice(0, at); return; }
        if (++rest > 34) { rest = 0; at = 0; which++; }
    };
    const typing = idea(0) ? setInterval(write, 60) : 0;
    box.addEventListener('input', () => { send.classList.toggle('is-on', Boolean(box.value.trim())); if (!box.value) { at = 0; rest = 0; } b.mood(box.value ? 'listen' : 'calm'); });
    box.addEventListener('focus', () => { root.classList.add('is-typing'); fold(false); b.size(80); setTimeout(down, 320); });
    box.addEventListener('blur', () => { root.classList.remove('is-typing'); b.size(root.classList.contains('is-talk') ? 112 : 176); });

    return {
        root, b, log, box, chips, hints, down, leaveSoon, night, eve,
        /** Already talking (opened again), or a question comes: Chittu is small and on top. */
        talk() { root.classList.add('is-talk'); b.size(112); },
        /** A new question: the box is free, the question stands in the talk, Chittu listens. → the "Listening" line */
        take(q) {
            turn++; box.value = ''; box.blur(); at = 0; rest = 0; send.classList.remove('is-on'); hints.hidden = true; chips.hidden = false;
            root.classList.add('is-talk'); fold(false); b.size(112);
            log.querySelectorAll('.ask-offer').forEach((x) => x.remove());
            const dots = el('div', { class: 'ask-busy' }, [el('span', { text: 'Listening' }), el('i'), el('i'), el('i')]);
            log.append(el('p', { class: 'ask-q', text: q }), dots); down();
            return dots;
        },
        /** The answer stands there: its feeling, then Chittu goes up. */
        feel(mood) { b.mood(mood || 'talk', SHOW_MS); b.rest('calm'); leaveSoon(); },
        stop() { turn++; clearTimeout(foldT); clearInterval(typing); foot.remove(); }
    };
}
