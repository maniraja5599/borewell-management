// The place Chittu talks from: a small card at the bottom, the bird on its edge, the talk in it, the box below (30 Dec 2026). Used by Ask DrillRig
// (askPage.js) and by a staff person's own page (mywork/myAskPage.js), so both look and move the same.
//   • The box writes a question by itself, letter by letter; Enter on the empty box asks the one it shows.
//   • One round button: the microphone while the box is empty, the arrow when there are words (owner, 1 Jan 2027; voiceUi.js). A phone that cannot
//     listen has the arrow always: on an empty box it asks the question the box shows. Chittu never speaks aloud (owner, 31 Dec 2026).
//   • Small, the page behind stays in sight (owner, 30 Dec 2026). Before the first question many questions stand on the card as tiles.
//   • While it looks: the real thing beside Chittu, on the edge of the card (askActs.js, askProps.js), and its three steps below. Then the answer is written word by word.
import { lessMovement } from '../../ui/look.js';
import { el, input } from '../../ui/sheet.js';
import { icon } from '../../ui/icon.js';
import { svg3d } from '../../ui/icons3d.js';
import { bird } from './chittu.js';
import { noteError } from '../../cloud/errorLog.js';
import { feelAct } from './acts.js';
import { wordsOf } from './askActs.js';
import { drawAct, runUp } from './askProps.js';
import { addVoice } from './voiceUi.js';

const SHOW_MS = 3600; // how long a feeling is shown after an answer
const BIRD = 112;
const STEP_MS = 540; // one of the three steps while it looks
export const still = () => lessMovement();
export const wait = (ms) => new Promise((r) => setTimeout(r, still() ? 0 : ms));

/** A 3D picture at the left of a line. */
export const pic = (art, px = 30) => { const x = el('span', { class: 'ask-pic', 'aria-hidden': 'true' }); x.innerHTML = svg3d(art, px); return x; };

/** idea(n) = the n-th question the box writes. label = the name of the box for a screen reader. onAsk(text, spoken). rigs(), speaks(): for the microphone. */
export function makeStage(sheet, { hour, label, idea, onAsk, rigs = () => [], speaks = () => '' }) {
    const root = sheet.body.closest('.tt-sheet');
    root.classList.add('ask-sheet'); root.parentElement.classList.add('ask-over');
    const night = hour >= 19 || hour < 5; const eve = !night && hour >= 16;
    const b = bird({ size: BIRD, first: 'hello', rest: 'calm', alive: 'edge' });
    const scene = el('div', { class: 'ask-scene' });
    scene.append(b.el); b.el.addEventListener('click', () => b.poke());
    // On its way down from the edge it lets the finger through: a tap on it then must not close the page behind it.
    root.parentElement.addEventListener('click', (e) => {
        const r = b.el.getBoundingClientRect();
        if (e.target !== e.currentTarget || !r.width || e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return;
        e.stopImmediatePropagation(); b.poke();
    }, true);
    const log = el('div', { class: 'ask-log', 'aria-live': 'polite' });
    const box = input('askText', { type: 'text', 'aria-label': label, enterkeyhint: 'send', autocapitalize: 'off', spellcheck: 'false', maxlength: '160' });
    let shown = ''; let which = 0; let at = 0; let rest = 0;
    const go = () => { const spoken = voice.spoken(); voice.off(); onAsk(box.value.trim() || shown, spoken); };
    const send = el('button', { type: 'submit', class: 'ask-send', id: 'askSend', 'aria-label': 'Ask' }, [icon('arrow-up')]);
    const chips = el('div', { class: 'ask-chips', role: 'group', 'aria-label': 'Questions' });
    const hints = el('div', { class: 'ask-hints', hidden: true });
    const form = el('form', { class: 'ask-box', onsubmit: (e) => { e.preventDefault(); go(); } }, [box, send]);
    const foot = el('div', { class: 'ask-foot' }, [hints, chips, form]);
    const voice = addVoice({ form, box, send, foot, mood: (m) => b.mood(m), rigs, first: speaks });
    root.append(scene, foot);
    sheet.body.replaceChildren(log);

    /** The last question stands on top, its answer below it: a long answer is read from its top. */
    const down = (card = null) => { requestAnimationFrame(() => {
        const page = sheet.scroller; const q = [...log.querySelectorAll('.ask-q')].pop();
        const top = q ? q.getBoundingClientRect().top - page.getBoundingClientRect().top + page.scrollTop - 10 : 0;
        const c = card?.getBoundingClientRect?.(); const at = c ? c.top - page.getBoundingClientRect().top + page.scrollTop : 0; // something to decide (Yes, No, Undo): its buttons are in sight
        const show = c ? Math.max(top, at + c.height + 10 - page.clientHeight) : top;
        const pad = parseFloat(page.style.paddingBottom) || 14; page.style.paddingBottom = `${Math.max(14, Math.round(top + page.clientHeight - (page.scrollHeight - pad)))}px`; // a short answer has room below, so its question can come up
        page.scrollTo({ top: Math.max(0, show), behavior: still() ? 'auto' : 'smooth' });
    }); };
    let turn = 0;

    const write = () => {
        if (!box.isConnected || box.value) return;
        const text = idea(which) || '';
        shown = text;
        if (still()) { box.placeholder = text; if (++rest > 70) { rest = 0; which++; } return; }
        if (at < text.length) { at++; box.placeholder = text.slice(0, at); return; }
        if (++rest > 34) { rest = 0; at = 0; which++; }
    };
    const typing = idea(0) ? setInterval(write, 60) : 0;
    box.addEventListener('input', () => { if (!box.value) { at = 0; rest = 0; } b.mood(box.value ? 'listen' : 'calm'); });
    box.addEventListener('focus', () => { root.classList.add('is-typing'); setTimeout(() => down(), 320); });
    box.addEventListener('blur', () => { root.classList.remove('is-typing'); });

    /** What it understood so far, above the box: green words that jump up while they type. [{ art, text }] */
    const got = el('div', { class: 'ask-got', hidden: true }); foot.prepend(got);
    const heard = (l) => { const old = new Map([...got.children].map((x) => [x.dataset.t, x])); got.hidden = !l.length; got.replaceChildren(...l.map((x) => old.get(x.text) || el('span', { 'data-t': x.text }, [x.art ? pic(x.art, 22) : null, x.text]))); };

    // ---- looking, and writing the answer
    const rest0 = () => { scene.querySelector('.ask-prop')?.remove(); root.classList.remove('is-work'); };
    const clean = () => { rest0(); log.querySelectorAll('.ask-do, .ask-busy:not(.ask-a)').forEach((x) => x.remove()); };
    return {
        root, b, log, box, chips, hints, down, night, eve, heard,
        /** Nobody has asked yet: the questions are tiles on the page. */
        home() { root.classList.add('is-home'); log.append(el('p', { class: 'ask-many ask-offer', text: 'Tap a question. Swipe up for more.' }), chips); },
        /** Already talking (opened again), or a question comes: the questions go below, in one row. */
        talk() { root.classList.remove('is-home'); foot.querySelector('.ask-box').before(chips); root.classList.add('is-talk'); },
        /** A new question: the box is free, the question stands in the talk, Chittu listens. → the "One moment" line */
        take(q) {
            turn++; box.value = ''; voice.off(); box.blur(); at = 0; rest = 0; hints.hidden = true; chips.hidden = false;
            clean(); heard([]); this.talk();
            log.querySelectorAll('.ask-offer').forEach((x) => x.remove());
            const dots = el('div', { class: 'ask-busy' }, [el('span', { text: 'One moment' }), el('i'), el('i'), el('i')]);
            log.append(el('p', { class: 'ask-q', text: q }), dots); down();
            return dots;
        },
        /** It looks: act = askActs.actOf(…), tags = what it understood, mood = what the bird does. alive() false = another question came. */
        async look(act, tags, mood, alive) {
            clean();
            if (!act.kind || still()) return;
            const steps = act.steps.map((t) => el('li', {}, [el('i'), t])); const card = el('div', { class: 'ask-do ask-busy' }, [tags.length ? el('p', { class: 'ask-tags' }, tags.map((t) => el('span', { text: t }))) : null, el('ul', {}, steps)]);
            log.append(card); b.mood(mood);
            if (root.getBoundingClientRect().top > 170) { root.classList.add('is-work'); try { drawAct(scene, act); } catch (e) { noteError(e, `ask act ${act.kind}`); } }
            down();
            for (const s of steps) { s.className = 'is-now'; await wait(STEP_MS); if (!alive()) return; s.className = 'is-ok'; }
            await wait(220); if (alive()) clean();
        },
        /** The answer is written: the words, the amount runs up, then line after line. All of it stands there from the start, so nothing jumps. */
        async write(card) {
            const head = card.querySelector('.ask-head'); if (still() || !head) return;
            const text = head.textContent; const l = wordsOf(text); const step = Math.min(80, 800 / l.length); let t = 160;
            card.classList.add('ask-busy', 'is-writing'); b.mood('talk');
            head.replaceChildren(...l.flatMap((w, i) => { const s = el('span', { class: 'ask-w', style: `animation-delay:${Math.round(t)}ms`, text: w.t }); if (w.n) { const at = t; t += 380; setTimeout(() => { if (!s.isConnected) return; s.style.minWidth = `${s.offsetWidth}px`; runUp(s, w, 420); }, at); } t += step; return i ? [' ', s] : [s]; }));
            [...card.querySelectorAll('.ask-sub, .ask-r, .su-row, .ask-note, .ask-picks, .ask-acts')].forEach((x, i) => { x.classList.add('is-line'); x.style.animationDelay = `${Math.round(t)}ms`; if (i < 6) t += 110; });
            await wait(t + 260);
            head.textContent = text; card.classList.remove('ask-busy', 'is-writing'); card.querySelectorAll('.is-line').forEach((x) => { x.classList.remove('is-line'); x.style.animationDelay = ''; });
        },
        feel(mood, id = '') { b.mood(feelAct(mood, id, turn), SHOW_MS); b.rest('calm'); },
        stop() { turn++; voice.end(); clearInterval(typing); scene.remove(); foot.remove(); }
    };
}
