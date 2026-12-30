// The place Chittu talks from: a small card at the bottom, the bird on its edge, the talk in it, the box below (30 Dec 2026). Used by Ask DrillRig
// (askPage.js) and by a staff person's own page (mywork/myAskPage.js), so both look and move the same.
//   • The box writes a question by itself, letter by letter; Enter on the empty box asks the one it shows.
//   • One round button (owner, 30 Dec 2026): the microphone while the box is empty, OK while speaking, the arrow once something is typed.
//   • Small, the page behind stays in sight (owner, 30 Dec 2026). Before the first question many questions stand on the card as tiles.
//   • While it looks: the real thing beside Chittu, on the edge of the card (askActs.js, askProps.js), and its three steps below. Then the answer is written word by word.
//   • It listens: a white sign with moving bars and rings around the bird.
//   • Speaking: in any of the six languages, nobody is asked which (askVoice.js). The words come into the box. OK asks them; a tap on the words changes them.
//     Not understood by the phone's own service: it asks to say it once more, and Google finds the language. Today's part used up: only then they pick one.
import { el, input } from '../../ui/sheet.js';
import { icon } from '../../ui/icon.js';
import { svg3d } from '../../ui/icons3d.js';
import { bird } from './chittu.js';
import { countAsk } from './askCount.js';
import { noteError } from '../../cloud/errorLog.js';
import { feelAct } from './acts.js';
import { wordsOf } from './askActs.js';
import { drawAct, runUp } from './askProps.js';
import { canSpeak, hushVoice, say, voiceLang, wakeVoice } from './askSpeak.js';
import { openPlayer } from './askHuman.js';
import { SAYS, TONGUES, byServer, canFind, hasOwn, listen, nameOf, setTongue, tongue } from './askVoice.js';

const SHOW_MS = 3600; // how long a feeling is shown after an answer
const BIRD = 112;
const STEP_MS = 540; // one of the three steps while it looks
export const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const wait = (ms) => new Promise((r) => setTimeout(r, still() ? 0 : ms));

/** A 3D picture at the left of a line. */
export const pic = (art, px = 30) => { const x = el('span', { class: 'ask-pic', 'aria-hidden': 'true' }); x.innerHTML = svg3d(art, px); return x; };

/** idea(n) = the n-th question the box writes. label = the name of the box for a screen reader. onAsk(text, spoken). clear(text) = it would know this one. */
export function makeStage(sheet, { hour, label, idea, onAsk, clear = () => true }) {
    const root = sheet.body.closest('.tt-sheet');
    wakeVoice(); root.classList.add('ask-sheet'); root.parentElement.classList.add('ask-over');
    const night = hour >= 19 || hour < 5; const eve = !night && hour >= 16;
    const b = bird({ size: BIRD, first: 'hello', rest: 'calm', alive: true });
    const scene = el('div', { class: 'ask-scene' });
    scene.append(el('span', { class: 'ask-rings', 'aria-hidden': 'true' }, [el('i'), el('i')]), b.el, el('span', { class: 'ask-ear', 'aria-hidden': 'true' }, [...Array.from({ length: 5 }, () => el('i')), el('b', { text: 'Listening' })]));
    const log = el('div', { class: 'ask-log', 'aria-live': 'polite' });
    const box = input('askText', { type: 'text', 'aria-label': label, enterkeyhint: 'send', autocapitalize: 'off', spellcheck: 'false', maxlength: '160' });
    let shown = ''; let which = 0; let at = 0; let rest = 0;
    let ear = null; // listening now
    let said = false; // the words in the box were spoken and not touched since
    let ok = false; // OK was tapped while still listening
    const go = () => { if (ear) { ok = true; ear.stop(); } else onAsk(box.value.trim() || shown, said); };
    const send = el('button', { type: 'button', class: 'ask-send', id: 'askSend', onclick: () => { button(); if (send.dataset.mode === 'mic') speak(); else { if (send.dataset.mode === 'ok') openPlayer(); go(); } } }, [icon('mic', 'is-mic'), el('b', { text: 'OK', 'aria-hidden': 'true' }), icon('arrow-up', 'is-arrow')]);
    const NAMES = { mic: 'Speak', ok: 'OK, ask this', send: 'Ask' };
    const button = () => { const mode = ear ? 'ok' : !box.value.trim() ? 'mic' : said ? 'ok' : 'send'; send.dataset.mode = mode; send.setAttribute('aria-label', NAMES[mode]); };
    const chips = el('div', { class: 'ask-chips', role: 'group', 'aria-label': 'Questions' });
    const hints = el('div', { class: 'ask-hints', hidden: true });
    const voice = el('div', { class: 'ask-voice', hidden: true, role: 'status' });
    const foot = el('div', { class: 'ask-foot' }, [hints, voice, chips, el('form', { class: 'ask-box', onsubmit: (e) => { e.preventDefault(); go(); } }, [box, send])]);
    root.append(scene, foot);
    sheet.body.replaceChildren(log);

    /** The last question stands on top, its answer below it: a long answer is read from its top. */
    const down = () => { requestAnimationFrame(() => {
        const page = sheet.scroller; const q = [...log.querySelectorAll('.ask-q')].pop();
        const top = q ? q.getBoundingClientRect().top - page.getBoundingClientRect().top + page.scrollTop - 10 : 0;
        const pad = parseFloat(page.style.paddingBottom) || 14; page.style.paddingBottom = `${Math.max(14, Math.round(top + page.clientHeight - (page.scrollHeight - pad)))}px`; // a short answer has room below, so its question can come up
        page.scrollTo({ top: Math.max(0, top), behavior: still() ? 'auto' : 'smooth' });
    }); };
    let turn = 0;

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
    box.addEventListener('focus', () => { root.classList.add('is-typing'); setTimeout(down, 320); });
    box.addEventListener('blur', () => { root.classList.remove('is-typing'); });

    // ---- speaking
    const hush = () => { ear?.drop(); ear = null; ok = false; root.classList.remove('is-hearing'); voice.hidden = true; button(); };
    const tell = (text, note = '', more = null) => { voice.replaceChildren(...[el('p', { text }), note ? el('small', { text: note }) : null, more].filter(Boolean)); voice.hidden = false; hints.hidden = true; chips.hidden = true; };
    /** Only when Google cannot find it (used up for today, no recorder): the phone's own service must be told the language. */
    const pickTongue = (text) => tell(text, '', el('div', { class: 'ask-tongues is-all', role: 'group', 'aria-label': 'I speak' }, TONGUES.map(([k]) => el('button', { type: 'button', class: `ask-chip${k === tongue() ? ' is-on' : ''}`, 'data-tongue': k, 'aria-pressed': String(k === tongue()), text: nameOf(k), onclick: () => { setTongue(k); speak(); } }))));
    const waits = (words) => { box.value = words; box.scrollLeft = box.scrollWidth; said = true; button(); tell('Tap OK to ask'); }; // it stopped by itself: the person says OK
    /** first = what the phone's own service made of it, not understood: they say it once more, now in any language. */
    function speak(first = '') {
        hushVoice(); box.value = ''; said = false; hush(); box.blur();
        const now = first ? '' : tongue();
        if (!now && !canFind() && hasOwn()) { pickTongue('Which language will you speak?'); return; }
        root.classList.add('is-hearing'); b.mood('listen');
        box.placeholder = 'One moment'; at = 0; rest = 0; // the phone may ask for the microphone first
        const keep = first ? el('button', { type: 'button', class: 'ask-chip', id: 'askKeep', text: `Use "${first}"`, onclick: () => { hush(); b.mood('calm'); waits(first); } }) : null;
        const speakNow = (server) => tell(first ? 'I did not get that. Say it once more, in any language.' : server ? 'Speak in any language, then tap OK' : 'Speak, then tap OK', server ? 'Google writes your voice down. We do not keep it.' : '', keep);
        speakNow(byServer() || !now);
        ear = listen({ lang: now, onReady: (server) => { if (!box.value) box.placeholder = 'Speak now'; if (server) speakNow(true); }, onBusy: () => { box.placeholder = 'Writing it down'; b.mood('think'); tell('One moment, I am writing it down'); }, onText: (t) => { box.value = t; box.scrollLeft = box.scrollWidth; }, onEnd: (guesses, why, server) => {
            const send = ok; ear = null; box.value = ''; hush();
            if (!box.isConnected) return;
            if (why) {
                if (why !== 'quiet') countAsk({ topic: 'novoice', lang: now || tongue(), voice: true });
                b.mood('calm');
                if (first) { waits(first); return; } // the second time gave nothing: the first words stand there, to be asked or changed
                if (why === 'full' && hasOwn()) { pickTongue('Finding the language is used up for today. Which one will you speak?'); return; }
                tell(SAYS[why] || SAYS.none); chips.hidden = false; return;
            }
            const known = guesses.find((g) => clear(g));
            if (!known && !server && canFind()) { speak(guesses[0].slice(0, 160)); return; } // another language than the one this phone was told, or badly heard
            const words = (known || guesses[0]).slice(0, 160); // the guess Chittu knows, else the best one
            if (send) { chips.hidden = false; onAsk(words, true); return; }
            waits(words);
        } });
        button();
    }
    button();
    box.addEventListener('pointerdown', () => { if (ear) { hush(); chips.hidden = Boolean(box.value); button(); } }); // they want to type: the words stay
    box.addEventListener('input', () => { if (!voice.hidden) { hush(); chips.hidden = Boolean(box.value); } });
    /** What it understood so far, above the box: green words that jump up while they type. [{ art, text }] */
    const got = el('div', { class: 'ask-got', hidden: true }); foot.prepend(got);
    const heard = (l) => { const old = new Map([...got.children].map((x) => [x.dataset.t, x])); got.hidden = !l.length; got.replaceChildren(...l.map((x) => old.get(x.text) || el('span', { 'data-t': x.text }, [x.art ? pic(x.art, 22) : null, x.text]))); };

    // ---- looking, and writing the answer
    const rest0 = () => { scene.querySelector('.ask-prop')?.remove(); root.classList.remove('is-work'); };
    const clean = () => { rest0(); log.querySelectorAll('.ask-do, .ask-busy:not(.ask-a)').forEach((x) => x.remove()); };
    const away = () => { if (document.hidden) hushVoice(); if (document.hidden && ear) { box.value = ''; hush(); chips.hidden = false; b.mood('calm'); } };
    document.addEventListener('visibilitychange', away);

    return {
        root, b, log, box, chips, hints, down, night, eve, heard,
        /** Nobody has asked yet: the questions are tiles on the page. */
        home() { root.classList.add('is-home'); log.append(el('p', { class: 'ask-many ask-offer', text: 'Tap a question. Swipe up for more.' }), chips); },
        /** Already talking (opened again), or a question comes: the questions go below, in one row. */
        talk() { root.classList.remove('is-home'); foot.querySelector('.ask-box').before(chips); root.classList.add('is-talk'); },
        /** A new question: the box is free, the question stands in the talk, Chittu listens. → the "Listening" line */
        take(q) {
            hushVoice(); turn++; box.value = ''; said = false; hush(); box.blur(); at = 0; rest = 0; hints.hidden = true; chips.hidden = false;
            clean(); heard([]); this.talk();
            log.querySelectorAll('.ask-offer').forEach((x) => x.remove());
            const dots = el('div', { class: 'ask-busy' }, [el('span', { text: 'Listening' }), el('i'), el('i'), el('i')]);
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
        /** The speaker of an answer. words() = { text, lang } when it is said. .play(tap) says it; without a tap it stays quiet when the phone has no voice. */
        speaker(words) {
            if (!canSpeak()) return null;
            const btn = el('button', { type: 'button', class: 'ask-loud', 'aria-label': 'Read it aloud', 'aria-pressed': 'false', onclick: () => { if (btn.getAttribute('aria-pressed') === 'true') hushVoice(); else btn.play(true); } }, [icon('volume-2', 'is-off'), icon('square', 'is-on')]);
            const on = (yes) => { btn.setAttribute('aria-pressed', String(yes)); btn.setAttribute('aria-label', yes ? 'Stop' : 'Read it aloud'); };
            btn.play = (tap = false) => {
                const { text, lang } = words();
                on(true);
                say(text, lang, { tap, onStart: () => { btn.classList.add('is-talking'); if (root.isConnected) b.mood('talk', 60000); }, onEnd: (why) => {
                    on(false); btn.classList.remove('is-talking'); if (root.isConnected && !ear && !why) b.mood('calm');
                    if (why && tap) sheet.say(navigator.onLine === false ? `No signal, and this phone has no ${nameOf(voiceLang(lang))} voice.` : `No ${nameOf(voiceLang(lang))} voice just now. Try again in a few minutes.`);
                } });
            };
            return btn;
        },
        stop() { hushVoice(); turn++; hush(); document.removeEventListener('visibilitychange', away); clearInterval(typing); scene.remove(); foot.remove(); }
    };
}
