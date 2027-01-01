// The microphone in the box of Chittu (owner, 1 Jan 2027, look A: "one button: the microphone while the box is empty, the arrow when there are words").
//   • A tap on it: the box itself turns green and listens. It stops by itself when the person has finished.
//   • What it heard stands in the box, all of it, also on two lines. Nothing is asked or written before the arrow is tapped. The small
//     microphone beside the arrow says it again.
//   • The first time: which language, how big the download is, and that the voice stays on this phone.
import { el, btn, openSheet } from '../../ui/sheet.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { noteError } from '../../cloud/errorLog.js';
import { liveFace } from './chittu.js';
import { countAsk } from './askCount.js';
import { canHear, hear, warm } from './voice.js';
import { coming, fetchVoice, isHere, mb, removeVoice, setVoiceLang, sizeOf, toCome, voiceLang } from './voiceStore.js';
import { SPEAK, nameOf } from './voicePacks.js';
import { tidyHeard } from './voiceTidy.js';
import { inIosApp } from '../../platform/iosApp.js';

const WAVES = 17;
const WHY = { net: 'The internet stopped. What came is kept: tap Go on.', full: 'Not enough free space on this phone. Remove a few videos or photos, then tap Go on.', stop: '' };
const clock = (s) => `0:${String(Math.floor(s)).padStart(2, '0')}`;
/** What went wrong with the microphone, in plain words. */
export function micTrouble(e) {
    if (e?.name === 'NotAllowedError' || e?.name === 'SecurityError') return `The microphone is switched off for DrillRig. ${inIosApp() ? 'Open Settings on the iPhone, then DrillRig, and switch on Microphone.' : 'Allow it in the settings of your browser, then tap it again.'}`;
    if (e?.name === 'NotFoundError') return 'No microphone was found on this phone.';
    if (e?.name === 'NotReadableError' || e?.name === 'AbortError') return 'Another app is using the microphone. Close it, then tap it again.';
    return 'Listening did not work just now. Close other apps and try again, or type it.';
}

/** Choose the language and fetch its file. first = the one shown as chosen. onReady(lang) when it can listen. */
export function openVoiceSheet({ first = '', onReady } = {}) {
    let pick = coming()?.lang || voiceLang() || first; let gone = false; let seq = 0;
    const sh = openSheet({ title: 'Speak to Chittu', sub: 'Speak instead of typing', ic: 'sparkles', onClose: () => { gone = true; } });
    sh.body.closest('.tt-sheet').querySelector('.tt-tile.is-head')?.replaceWith(el('span', { class: 'ask-headface', 'aria-hidden': 'true' }, [liveFace()]));
    const langs = el('div', { class: 'vo-langs', role: 'radiogroup', 'aria-label': 'I speak' });
    const size = el('p', { class: 'vo-size' });
    const bar = el('progress', { class: 'vo-bar', max: '100', value: '0', hidden: true, 'aria-label': 'Download' });
    const go = btn('Download', { kind: 'pri', cls: 'tt-wide', onclick: () => start() }); go.id = 'voiceGo';
    const face = (text, off = false) => { go.lastChild.textContent = text; go.disabled = off; };
    const drawLangs = () => langs.replaceChildren(...SPEAK.map(([k, t]) => el('button', { type: 'button', role: 'radio', 'aria-checked': String(k === pick), 'data-lang': k, class: `ask-chip${k === pick ? ' is-on' : ''}`, text: t, disabled: Boolean(coming()), onclick: () => { pick = k; drawLangs(); paint(); } })));
    async function paint() {
        const mine = ++seq; sh.say('');
        if (!pick) { size.textContent = 'Choose the language you speak.'; face('Download', true); return; }
        const left = await toCome(pick); if (gone || mine !== seq || coming()) return;
        const all = sizeOf(pick); const some = left > 0 && left < all * 0.9;
        size.textContent = !left ? `${nameOf(pick)} is on this phone.` : some ? `${mb(all - left)} of ${mb(all)} MB is here already.` : `One download, ${mb(left)} MB. Wi-Fi is best.`;
        bar.hidden = !some; if (some) bar.value = 100 * (1 - left / all);
        face(!left ? 'Start speaking' : some ? 'Go on' : 'Download');
    }
    async function start() {
        if (await isHere(pick)) { setVoiceLang(pick); if (gone) return; sh.close(); onReady?.(pick); return; }
        face('Downloading…', true); bar.hidden = false; sh.say('');
        const done = fetchVoice(pick, (j) => { if (gone) return; bar.value = (100 * j.got) / j.total; size.textContent = `${mb(j.got)} of ${mb(j.total)} MB. You can close this, it goes on.`; });
        drawLangs();
        const why = await done; if (gone) return; // closed meanwhile: it is there at the next tap
        drawLangs(); await paint();
        if (why) { if (WHY[why]) sh.say(WHY[why]); return; }
        warm(pick); sh.close(); onReady?.(pick);
    }
    sh.body.replaceChildren(el('p', { class: 'ask-lbl', text: 'I speak' }), langs, size, bar, el('p', { class: 'ask-note', text: 'Your voice stays on this phone. It works without internet after the download.' }), go);
    drawLangs(); paint(); if (coming()) start();
    paintIcons();
    return sh;
}

/** Chittu's own page: the language, its size, change and remove. */
export function voiceLine(redraw) {
    if (!canHear()) return [];
    const lang = voiceLang(); const text = el('small', { text: lang ? ' ' : 'Tap the microphone in the box, or here' });
    if (lang) isHere(lang).then((ok) => { text.textContent = ok ? `${mb(sizeOf(lang))} MB on this phone` : 'To be downloaded'; });
    return [el('p', { class: 'ask-lbl', text: 'Speaking' }), el('div', { class: 'vo-line' }, [
        el('span', { class: 'ask-r-t' }, [el('span', { text: lang ? `I speak ${nameOf(lang)}` : 'Speak instead of typing' }), text]),
        el('button', { type: 'button', class: 'ask-act', id: 'voiceChange', text: lang ? 'Change' : 'Set up', onclick: () => openVoiceSheet({ onReady: () => redraw() }) }),
        lang ? el('button', { type: 'button', class: 'tt-icon-btn', id: 'voiceRemove', 'aria-label': 'Remove the voice file from this phone', onclick: async () => { await removeVoice(); redraw(); } }, [icon('trash-2')]) : null
    ])];
}

/**
 * Put the microphone into the box of the stage (askStage.js). o = { form, box, send, foot, mood(m), rigs() → [{ name }], first() → language }.
 * → { spoken(), sync(), off() }. On a phone that cannot listen nothing changes.
 */
export function addVoice({ form, box, send, foot, mood, rigs, first }) {
    if (!canHear()) return { spoken: () => false, off() {}, end() {} };
    let now = null; let heard = ''; let gone = false; let seq = 0;
    const mic = el('button', { type: 'button', class: 'ask-send ask-mic', id: 'askMic', 'aria-label': 'Speak', onclick: () => tap() }, [icon('mic')]);
    const waves = el('span', { class: 'vo-waves', 'aria-hidden': 'true' }, Array.from({ length: WAVES }, () => el('i')));
    const word = el('b', { text: 'Listening' }); const time = el('span', { class: 'vo-time', text: '0:00' });
    const stop = el('button', { type: 'button', class: 'ask-send vo-stop', id: 'askMicStop', 'aria-label': 'Finished speaking', onclick: () => now?.stop() }, [el('i')]);
    const live = el('div', { class: 'vo-live', role: 'status', hidden: true }, [word, waves, time, stop]);
    const said = el('button', { type: 'button', class: 'vo-said', hidden: true, 'aria-label': 'Change the words', onclick: () => { said.hidden = true; box.hidden = false; box.focus(); } });
    const tell = el('p', { class: 'vo-tell', role: 'status', hidden: true }); foot.prepend(tell);
    box.before(live); box.after(said); send.before(mic);
    const say = (t) => { tell.textContent = t; tell.hidden = !t; };
    const sync = () => {
        const on = Boolean(now); const full = Boolean(box.value.trim());
        if (!box.value) heard = '';
        form.classList.toggle('is-listen', on); live.hidden = !on;
        if (on || !heard) said.hidden = true;
        box.hidden = on || !said.hidden;
        mic.hidden = on || (full && !heard); send.hidden = on || !full; mic.classList.toggle('is-again', full); mic.setAttribute('aria-label', full ? 'Say it again' : 'Speak');
        if (!said.hidden) said.textContent = box.value;
    };
    const off = () => { seq++; now?.cancel(); now = null; say(''); said.hidden = true; if (!gone) sync(); };
    box.addEventListener('input', () => { say(''); sync(); });
    const hide = () => { if (document.hidden && now) { off(); mood('calm'); } }; // a call came, or another app
    document.addEventListener('visibilitychange', hide);

    async function tap() {
        if (now) return;
        const lang = voiceLang(); say(''); box.blur();
        if (coming() || !lang || !await isHere(lang)) { if (!gone) openVoiceSheet({ first: first(), onReady: () => { if (!gone) say('Ready. Tap the microphone and speak.'); } }); return; }
        if (now || gone) return;
        const mine = ++seq; const list = [...waves.children];
        word.textContent = 'One moment'; time.textContent = ''; list.forEach((i) => { i.style.height = ''; });
        now = hear(lang, {
            onStart: () => { word.textContent = 'Listening'; time.textContent = '0:00'; mood('listen'); navigator.vibrate?.(20); },
            onLevel: (v, s) => { list.push(list.shift()); waves.append(list[WAVES - 1]); list[WAVES - 1].style.height = `${Math.round(6 + 24 * Math.sqrt(v))}px`; const t = clock(s); if (time.textContent !== t) time.textContent = t; },
            onRead: () => { word.textContent = 'One moment'; form.classList.add('is-read'); }
        });
        sync();
        let r = null; let bad = null;
        try { r = await now.done; } catch (e) { bad = e; }
        form.classList.remove('is-read');
        if (gone || mine !== seq) return;
        now = null; mood('calm');
        if (bad) {
            sync();
            if (bad.gone) { await removeVoice(); setVoiceLang(lang); openVoiceSheet({ onReady: () => say('Ready. Tap the microphone and speak.') }); return; }
            say(micTrouble(bad)); countAsk({ topic: 'novoice', lang, voice: true, miss: true });
            if (!['NotAllowedError', 'NotFoundError', 'NotReadableError', 'SecurityError'].includes(bad.name)) noteError(bad, 'ask voice');
            return;
        }
        const text = r.off ? '' : tidyHeard(r.text, rigs()).slice(0, box.maxLength > 0 ? box.maxLength : 160);
        if (!text) { sync(); if (!r.off) say('I did not hear any words. Tap the microphone and speak close to the phone.'); return; }
        box.value = text; heard = text; said.hidden = false; box.dispatchEvent(new Event('input', { bubbles: true }));
    }
    sync(); paintIcons();
    return { spoken: () => Boolean(heard), off, end() { off(); gone = true; document.removeEventListener('visibilitychange', hide); } };
}
