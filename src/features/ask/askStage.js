// The place Chittu talks from: the sky and the bird, the talk below, the box at the bottom (30 Dec 2026). Used by Ask DrillRig
// (askPage.js) and by a staff person's own page (mywork/myAskPage.js), so both look and move the same.
//   • The box writes a question by itself, letter by letter; Enter on the empty box asks the one it shows.
//   • One round button (owner, 30 Dec 2026): the microphone while the box is empty, OK while speaking, the arrow once something is typed.
//   • Chittu does its part to the end, then goes up and the answer has the whole page. The next question brings it back.
//   • Speaking: in one of six languages (asked once; two are a tap away, all under Other), the words come into the box. OK asks them; a tap on the words changes them.
import { el, input } from '../../ui/sheet.js';
import { icon } from '../../ui/icon.js';
import { svg3d } from '../../ui/icons3d.js';
import { SCENE, bird } from './chittu.js';
import { countAsk } from './askCount.js';
import { feelAct } from './acts.js';
import { SAYS, TONGUES, byServer, listen, nameOf, setTongue, tongue, twoTongues } from './askVoice.js';

const SHOW_MS = 3600; // how long a feeling is shown after an answer
const FOLD_MS = 480; // Chittu going up (ask.css, .is-up)
export const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const wait = (ms) => new Promise((r) => setTimeout(r, still() ? 0 : ms));

/** A 3D picture at the left of a line. */
export const pic = (art, px = 30) => { const x = el('span', { class: 'ask-pic', 'aria-hidden': 'true' }); x.innerHTML = svg3d(art, px); return x; };

/** idea(n) = the n-th question the box writes. label = the name of the box for a screen reader. onAsk(text, spoken). clear(text) = it would know this one. */
export function makeStage(sheet, { hour, label, idea, onAsk, clear = () => true }) {
    const root = sheet.body.closest('.tt-sheet');
    root.classList.add('ask-sheet');
    const night = hour >= 19 || hour < 5; const eve = !night && hour >= 16;
    const b = bird({ size: 176, first: 'hello', rest: 'calm', alive: true });
    const scene = el('div', { class: `ask-scene${night ? ' is-ngt' : eve ? ' is-eve' : ''}` });
    scene.innerHTML = SCENE; // our own picture, no user text
    scene.append(b.el);
    const log = el('div', { class: 'ask-log', 'aria-live': 'polite' });
    const box = input('askText', { type: 'text', 'aria-label': label, enterkeyhint: 'send', autocapitalize: 'off', spellcheck: 'false', maxlength: '160' });
    let shown = ''; let which = 0; let at = 0; let rest = 0;
    let ear = null; // listening now
    let said = false; // the words in the box were spoken and not touched since
    let ok = false; // OK was tapped while still listening
    const go = () => { if (ear) { ok = true; ear.stop(); } else onAsk(box.value.trim() || shown, said); };
    const send = el('button', { type: 'button', class: 'ask-send', id: 'askSend', onclick: () => { button(); if (send.dataset.mode === 'mic') speak(); else go(); } }, [icon('mic', 'is-mic'), el('b', { text: 'OK', 'aria-hidden': 'true' }), icon('arrow-up', 'is-arrow')]);
    const NAMES = { mic: 'Speak', ok: 'OK, ask this', send: 'Ask' };
    const button = () => { const mode = ear ? 'ok' : !box.value.trim() ? 'mic' : said ? 'ok' : 'send'; send.dataset.mode = mode; send.setAttribute('aria-label', NAMES[mode]); };
    const chips = el('div', { class: 'ask-chips', role: 'group', 'aria-label': 'Questions' });
    const hints = el('div', { class: 'ask-hints', hidden: true });
    const voice = el('div', { class: 'ask-voice', hidden: true, role: 'status' });
    const foot = el('div', { class: 'ask-foot' }, [hints, voice, chips, el('form', { class: 'ask-box', onsubmit: (e) => { e.preventDefault(); go(); } }, [box, send])]);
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
        if (!box.isConnected || box.value || ear) return;
        const text = idea(which) || '';
        shown = text;
        if (still()) { box.placeholder = text; if (++rest > 70) { rest = 0; which++; } return; }
        if (at < text.length) { at++; box.placeholder = text.slice(0, at); return; }
        if (++rest > 34) { rest = 0; at = 0; which++; }
    };
    const typing = idea(0) ? setInterval(write, 60) : 0;
    box.addEventListener('input', () => { said = false; button(); if (!box.value) { at = 0; rest = 0; } b.mood(box.value ? 'listen' : 'calm'); });
    box.addEventListener('focus', () => { root.classList.add('is-typing'); fold(false); b.size(80); setTimeout(down, 320); });
    box.addEventListener('blur', () => { root.classList.remove('is-typing'); b.size(root.classList.contains('is-talk') ? 112 : 176); });

    // ---- speaking
    const hush = () => { ear?.drop(); ear = null; ok = false; root.classList.remove('is-hearing'); voice.hidden = true; button(); };
    const askTongue = () => { box.value = ''; said = false; hush(); b.mood('calm'); tell('Which language will you speak?', tongue(), TONGUES.map(([k]) => k)); };
    const tongues = (now, list) => el('div', { class: `ask-tongues${list.length > 2 ? ' is-all' : ''}`, role: 'group', 'aria-label': 'I speak' }, [...list.map((k) => el('button', { type: 'button', class: `ask-chip${k === now ? ' is-on' : ''}`, 'data-tongue': k, 'aria-pressed': String(k === now), text: nameOf(k), onclick: () => { setTongue(k); speak(); } })), list.length > 2 ? null : el('button', { type: 'button', class: 'ask-chip', 'data-tongue': 'more', text: 'Other', onclick: askTongue })]);
    const tell = (text, now, list = twoTongues(), note = '') => { voice.replaceChildren(...[el('p', { text }), note ? el('small', { text: note }) : null, list.length ? tongues(now, list) : null].filter(Boolean)); voice.hidden = false; hints.hidden = true; chips.hidden = true; };
    function speak() {
        box.value = ''; said = false; hush(); box.blur();
        const now = tongue();
        if (!now) { askTongue(); return; }
        root.classList.add('is-hearing'); fold(false); clearTimeout(foldT); b.mood('listen');
        box.placeholder = 'One moment'; at = 0; rest = 0; // the phone may ask for the microphone first
        const speakNow = (server) => tell('Speak, then tap OK', now, twoTongues(), server ? 'Google writes your voice down. We do not keep it.' : '');
        speakNow(byServer());
        ear = listen({ lang: now, onReady: (server) => { if (!box.value) box.placeholder = 'Speak now'; if (server) speakNow(true); }, onBusy: () => { box.placeholder = 'Writing it down'; b.mood('think'); tell('One moment, I am writing it down', now, []); }, onText: (t) => { box.value = t; box.scrollLeft = box.scrollWidth; }, onEnd: (guesses, why) => {
            const send = ok; ear = null; box.value = ''; hush();
            if (!box.isConnected) return;
            if (why) { if (why !== 'quiet') countAsk({ topic: 'novoice', lang: now, voice: true }); b.mood('calm'); tell(SAYS[why] || SAYS.none, now, ['quiet', 'lang'].includes(why) ? twoTongues() : []); chips.hidden = false; return; }
            const words = (guesses.find((g) => clear(g)) || guesses[0]).slice(0, 160); // the guess Chittu knows, else the best one
            if (send) { chips.hidden = false; onAsk(words, true); return; }
            box.value = words; box.scrollLeft = box.scrollWidth; said = true; button(); // it stopped by itself: the person says OK
            tell('Tap OK to ask', now);
        } });
        button();
    }
    button();
    box.addEventListener('pointerdown', () => { if (ear) { hush(); chips.hidden = Boolean(box.value); button(); } }); // they want to type: the words stay
    box.addEventListener('input', () => { if (!voice.hidden) { hush(); chips.hidden = Boolean(box.value); } });
    const away = () => { if (document.hidden && ear) { box.value = ''; hush(); chips.hidden = false; b.mood('calm'); } };
    document.addEventListener('visibilitychange', away);

    return {
        root, b, log, box, chips, hints, down, leaveSoon, night, eve,
        /** Already talking (opened again), or a question comes: Chittu is small and on top. */
        talk() { root.classList.add('is-talk'); b.size(112); },
        /** A new question: the box is free, the question stands in the talk, Chittu listens. → the "Listening" line */
        take(q) {
            turn++; box.value = ''; said = false; hush(); box.blur(); at = 0; rest = 0; hints.hidden = true; chips.hidden = false;
            root.classList.add('is-talk'); fold(false); b.size(112);
            log.querySelectorAll('.ask-offer').forEach((x) => x.remove());
            const dots = el('div', { class: 'ask-busy' }, [el('span', { text: 'Listening' }), el('i'), el('i'), el('i')]);
            log.append(el('p', { class: 'ask-q', text: q }), dots); down();
            return dots;
        },
        /** The answer stands there: its feeling, then Chittu goes up. */
        feel(mood, id = '') { b.mood(feelAct(mood, id, turn), SHOW_MS); b.rest('calm'); leaveSoon(); },
        stop() { turn++; hush(); document.removeEventListener('visibilitychange', away); clearTimeout(foldT); clearInterval(typing); foot.remove(); }
    };
}
