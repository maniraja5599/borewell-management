// The microphone of Chittu (owner, 1 Jan 2027, look A): the first time, the download, listening, the words in the box, the answer, and all
// that can go wrong. The sound is voice-en.wav ("How much diesel is left in rig one?", said by a computer), given to the page in place of
// a microphone; the ear is the real one. Needs the language files in the build: node scripts/voiceFiles.mjs dist
import fs from 'node:fs';
import { startHarness, wait } from './harness.mjs';
import { askCompany } from './ask-data.mjs';

const h = await startHarness('voice');
const { p, OUT, check, app, step, finish, popupProblems, closeSheets } = h;
const shot = (n) => p.screenshot({ path: `${OUT}/${n}.png` });
const until = async (fn, ms = 20000, ...a) => { for (let t = 0; t < ms; t += 100) { const v = await app(fn, ...a); if (v) return v; await wait(100); } return null; };
const open = async () => { await app(() => document.getElementById('headerDashboardBtn').click()); await wait(600); };
const see = () => app(() => { const on = (s) => { const e = document.querySelector(s); return Boolean(e && e.getClientRects().length); }; return { mic: on('#askMic'), send: on('#askSend'), live: on('.vo-live'), said: on('.vo-said') ? document.querySelector('.vo-said').innerText : '', tell: on('.vo-tell') ? document.querySelector('.vo-tell').innerText : '', box: document.getElementById('askText')?.value, sheet: document.querySelector('.vo-langs') ? document.querySelector('.vo-size').innerText : '' }; });
const wav = fs.readFileSync(new URL('./voice-en.wav', import.meta.url)).toString('base64');
/** What the microphone gives: 'speech', 'quiet' or an error's name. */
const mic = (kind) => app((kind, wav) => {
    window.micOpen = 0;
    navigator.mediaDevices.getUserMedia = async () => {
        if (!['speech', 'quiet'].includes(kind)) throw new DOMException('no', kind);
        const ctx = new AudioContext(); const to = ctx.createMediaStreamDestination(); const g = ctx.createGain(); g.gain.value = 0.002;
        const o = ctx.createOscillator(); o.connect(g).connect(to); o.start(); // a room is never fully still
        if (kind === 'speech') { const s = ctx.createBufferSource(); s.buffer = await ctx.decodeAudioData(Uint8Array.from(atob(wav), (c) => c.charCodeAt(0)).buffer); s.connect(to); s.start(ctx.currentTime + 0.4); }
        const t = to.stream.getTracks()[0]; const stop = t.stop.bind(t); window.micOpen++; t.stop = () => { window.micOpen--; stop(); ctx.close(); };
        return to.stream;
    };
}, kind, wav);

await askCompany(h);
await app(() => window.boreBillApp.switchTab('tab-home', false, false)); await wait(400);
await p.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);

await step('V1 one button: the microphone, then the arrow when there are words', async () => {
    await open(); let v = await see(); check('V1 empty box: only the microphone', v.mic && !v.send, v); await shot('v1');
    await app(() => { const b = document.getElementById('askText'); b.value = 'cash'; b.dispatchEvent(new Event('input', { bubbles: true })); }); v = await see(); check('V1b words: only the arrow', !v.mic && v.send, v);
    await app(() => { const b = document.getElementById('askText'); b.value = ''; b.dispatchEvent(new Event('input', { bubbles: true })); }); v = await see(); check('V1c empty again: the microphone', v.mic && !v.send, v);
});
await step('V2 the first time: the language, the size, and a signal that goes away', async () => {
    await app(() => document.getElementById('askMic').click()); await until(() => document.querySelector('.vo-langs')); await wait(300);
    check('V2 nothing chosen, so nothing is fetched', await app(() => document.getElementById('voiceGo').disabled && /Choose/.test(document.querySelector('.vo-size').innerText) && document.querySelectorAll('.vo-langs button').length === 6));
    await app(() => document.querySelector('[data-lang="en"]').click()); await until(() => !document.getElementById('voiceGo').disabled);
    const pr = await popupProblems('voice'); check('V2b it says how much, and that the voice stays here', !pr.length && await app(() => /36 MB\. Wi-Fi/.test(document.querySelector('.vo-size').innerText) && /stays on this phone/.test(document.querySelector('.tt-content .ask-note').innerText)), [pr, await see()]); await shot('v2');
    await app(() => { const f = window.fetch; window.realFetch = f; window.asked = 0; window.fetch = (u, o) => { if (/\/voice\//.test(String(u))) { window.asked++; if (window.asked > 4) return Promise.reject(new TypeError('no signal')); } return f(u, o); }; document.getElementById('voiceGo').click(); });
    const no = await until(() => { const m = document.querySelector('.tt-msg:not([hidden])'); return m && m.innerText; }, 30000);
    const some = await app(() => document.querySelector('.vo-size').innerText + '|' + document.getElementById('voiceGo').innerText); check('V2c the signal goes: what came is kept, Go on', /internet stopped/.test(no || '') && /of 36 MB is here already\.\|Go on/.test(some), [no, some]); await shot('v2c');
    await app(() => { const f = window.realFetch; window.parts = []; window.fetch = (u, o) => { if (/\/voice\//.test(String(u))) window.parts.push(o.headers.Range); return f(u, o); }; document.getElementById('voiceGo').click(); });
    const gone = await until(() => !document.querySelector('.vo-langs'), 30000); const parts = await app(() => window.parts);
    check('V2d it goes on with the rest only, then it is ready', gone && parts.length && !parts.includes('bytes=0-4194303') && /Ready/.test((await see()).tell), [parts, await see()]);
});
await step('V3 speak: it stops by itself, the words stand in the box, nothing is asked yet', async () => {
    await mic('speech'); await app(() => document.getElementById('askMic').click());
    const on = await until(() => document.querySelector('.vo-time')?.innerText === '0:01'); const v = await see(); check('V3 the box listens, no other button', on && v.live && !v.mic && !v.send, v); await shot('v3');
    const t = await until(() => document.querySelector('.vo-said:not([hidden])')?.innerText, 30000); const w = await see();
    check('V3b the words', /diesel/i.test(t || '') && /rig (1|one)/i.test(t || ''), t); check('V3c the arrow, and the small microphone to say it again; nothing asked', w.mic && w.send && !await app(() => document.querySelector('.ask-q')), w); await shot('v3b');
    check('V3d the microphone is closed', await app(() => window.micOpen === 0));
    await app(() => document.getElementById('askSend').click()); const a = await until(() => document.querySelector('.ask-log > .ask-a[data-id]:not(.ask-busy)')?.dataset.id);
    check('V3e the diesel answer, the box is free', a === 'diesel' && (await see()).mic && !(await see()).said, [a, await see()]); await shot('v3e');
    const c = await app(() => localStorage.getItem('drillrig_ask_count') || ''); check('V3f counted as spoken, without the words', !c || (/\|en\|1/.test(c) && !/much/.test(c)), c);
});
await step('V4 tap the words to change them; a long sentence takes two lines', async () => {
    await mic('speech'); await app(() => document.getElementById('askMic').click()); await until(() => document.querySelector('.vo-said:not([hidden])')?.innerText, 30000);
    await app(() => { const b = document.getElementById('askText'); b.value = 'How much diesel is left in Rig 1 and how many casing pipes are there'; b.dispatchEvent(new Event('input', { bubbles: true })); }); await wait(150);
    const z = await app(() => { const s = document.querySelector('.vo-said'); const b = document.querySelector('.ask-box').getBoundingClientRect(); return [s.scrollHeight <= s.clientHeight + 1, Math.round(b.height), b.right <= innerWidth]; }); check('V4 all of it is seen', z[0] && z[1] > 54 && z[2], z); await shot('v4');
    await app(() => document.querySelector('.vo-said').click()); await wait(100); check('V4b a tap: the same words to change', await app(() => document.activeElement.id === 'askText' && document.querySelector('.vo-said').hidden));
    await app(() => { const b = document.getElementById('askText'); b.value = ''; b.dispatchEvent(new Event('input', { bubbles: true })); }); const v = await see(); check('V4c emptied: as at the start', v.mic && !v.send && !v.said, v);
});
await step('V5 what can go wrong', async () => {
    for (const [k, re] of [['NotAllowedError', /switched off/], ['NotFoundError', /No microphone/], ['NotReadableError', /Another app/]]) { await mic(k); await app(() => document.getElementById('askMic').click()); await wait(500); const v = await see(); check(`V5 ${k}`, re.test(v.tell) && v.mic && !v.live, v); }
    await shot('v5');
    await mic('quiet'); await app(() => document.getElementById('askMic').click()); await wait(800); await app(() => document.getElementById('askMicStop').click()); await until(() => !document.querySelector('.vo-tell').hidden); let v = await see(); check('V5b nobody spoke', /did not hear/.test(v.tell) && v.mic, v);
    await app(() => document.getElementById('askMic').click()); await wait(700); await app(() => document.querySelector('.ask-chip[data-ask]').click()); await wait(600); v = await see(); check('V5c a question is tapped while it listens: it stops listening', !v.live && await app(() => window.micOpen === 0), v);
    await app(() => document.getElementById('askMic').click()); await wait(700); await closeSheets(); await wait(300); check('V5d Chittu is closed: the microphone too', await app(() => window.micOpen === 0));
});
await step('V6 Chittu\'s own page: change and remove', async () => {
    await open(); await app(() => document.querySelector('.ask-headface').click()); await wait(500); const t = await app(() => document.querySelector('.vo-line').innerText.replace(/\s+/g, ' ')); check('V6 the language and its size', /I speak English 36 MB on this phone/.test(t), t); await app(() => document.querySelector('.vo-line').scrollIntoView({ block: 'center' })); await wait(200); await shot('v6');
    await app(() => document.getElementById('voiceRemove').click()); await wait(500); check('V6b removed: nothing left on the phone', await app(async () => !(await caches.keys()).includes('voice-pack') && /Set up/.test(document.querySelector('.vo-line').innerText)));
    await closeSheets(); await closeSheets(); await open(); await app(() => document.getElementById('askMic').click()); check('V6c the next time it asks again', await until(() => document.querySelector('.vo-langs')));
});
await step('V7 a phone that cannot listen: the arrow, as it always was', async () => {
    await closeSheets(); await closeSheets(); await app(() => { window.keep = window.AudioWorkletNode; window.AudioWorkletNode = undefined; }); await open(); await wait(700);
    const v = await see(); check('V7 no microphone, the arrow on the empty box', !v.mic && v.send && !await app(() => document.getElementById('askMic')), v); await shot('v7');
    await app(() => document.getElementById('askSend').click()); check('V7b it asks the question that stands there', await until(() => document.querySelector('.ask-q')?.innerText));
    await app(() => document.querySelector('.ask-headface').click()); await wait(400); check('V7c no line about speaking on its page', await app(() => !document.querySelector('.vo-line') && !!document.querySelector('.ask-looks')));
    await app(() => { window.AudioWorkletNode = window.keep; });
});
await finish();
