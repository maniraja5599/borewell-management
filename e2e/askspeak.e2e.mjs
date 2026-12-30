// Chittu answers aloud with the voice of the phone (owner, 30 Dec 2026). The voice is a stand-in here.   node e2e/askspeak.e2e.mjs
import { startHarness, wait } from './harness.mjs';
import { askCompany } from './ask-data.mjs';

const h = await startHarness('askspeak');
const { p, OUT, check, app, step, finish, closeSheets } = h;
await p.evaluateOnNewDocument(() => {
    try { localStorage.setItem('drillrig_ask_voice', 'ta'); } catch { /* a page without storage */ } // this phone heard Tamil last
    window.__said = []; window.__cut = 0; window.__voices = [['Vani', 'ta-IN'], ['Rishi', 'en-IN'], ['Lekha', 'hi-IN']].map(([name, lang]) => ({ name, lang, localService: true, voiceURI: name }));
    window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: { getVoices: () => window.__voices, speak: (u) => { if (u.text.trim()) window.__said.push(u); }, cancel: () => { window.__cut++; }, resume: () => {} } });
    class Ear { constructor() { window.__ear = this; } start() { setTimeout(() => this.onstart?.(), 20); } stop() { setTimeout(() => this.onend?.(), 20); } abort() { this.gone = true; } }
    window.SpeechRecognition = window.webkitSpeechRecognition = Ear;
});
await askCompany(h);
await p.evaluate(() => { if (!window.__said) location.reload(); }); await wait(1500);
await p.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
const open = async () => { await app(() => document.getElementById('headerDashboardBtn').click()); await wait(600); };
const done = async () => { await wait(300); for (let i = 0; i < 60 && await app(() => !!document.querySelector('.ask-busy')); i++) await wait(100); await wait(150); };
const type = async (q) => { await app((q) => { const b = document.getElementById('askText'); b.value = q; b.dispatchEvent(new Event('input', { bubbles: true })); document.getElementById('askSend').click(); }, q); await done(); };
const speak = async (q) => { await app(() => document.getElementById('askSend').click()); await wait(150);
    await app((q) => { window.__ear.onresult({ results: [Object.assign([{ transcript: q }], { isFinal: true })] }); document.getElementById('askSend').click(); }, q); await done(); };
const see = () => app(() => { const l = [...document.querySelectorAll('.ask-a:not(.ask-saw) .ask-loud')].pop(); const r = l?.getBoundingClientRect(); return { n: window.__said.length, text: window.__said.at(-1)?.text, lang: window.__said.at(-1)?.lang, on: l?.getAttribute('aria-pressed'), size: r && [r.width, r.height].join(), cut: window.__cut, msg: [...document.querySelectorAll('.tt-msg')].pop()?.innerText || '' }; });
const tap = () => app(() => [...document.querySelectorAll('.ask-a:not(.ask-saw) .ask-loud')].pop().click());

await step('S1 typed: quiet, the speaker reads it', async () => {
    await open(); await type('who has to pay'); let s = await see(); check('S1 typed: nothing is said by itself', s.n === 0 && s.on === 'false' && s.size === '44,44', s);
    await tap(); s = await see(); check('S1b a tap says it in words', s.n === 1 && s.on === 'true' && /people have to pay \d+ rupees/.test(s.text) && s.lang === 'en-IN' && !/[₹,]\d/.test(s.text), s); await p.screenshot({ path: `${OUT}/s1.png` });
    await tap(); s = await see(); check('S1c a second tap stops it', s.on === 'false' && s.cut > 0, s);
    await tap(); await app(() => window.__said.at(-1).onend()); s = await see(); check('S1d finished: the button is back', s.on === 'false', s);
});
await step('S2 asked by voice: it answers aloud', async () => {
    let n = (await see()).n; await speak('கேஷ் எவ்வளவு இருக்கு'); let s = await see(); check('S2 said by itself, in Tamil', s.n === n + 1 && s.lang === 'ta-IN' && /[஀-௿]/.test(s.text) && /ரூபாய்/.test(s.text) && s.on === 'true', s);
    const cut = s.cut; await app(() => document.getElementById('askSend').click()); await wait(200); s = await see(); check('S2b the microphone: it stops talking', s.cut > cut && s.on === 'false', s);
    await app(() => { const b = document.getElementById('askText'); b.value = 'x'; b.dispatchEvent(new Event('input', { bubbles: true })); });
    await type('cash evlo iruku'); n = (await see()).n; await tap(); s = await see(); check('S2c Tanglish is said from the Tamil sentence', s.n === n + 1 && s.lang === 'ta-IN' && /[஀-௿]/.test(s.text), s);
    const c2 = s.cut; await closeSheets(); await wait(300); check('S2d closed: quiet', await app((c) => window.__cut > c, c2));
});
await step('S3 no voice for a language, and the switch', async () => {
    await open(); await type('कितना डीजल बचा है'); await app(() => { window.__voices = window.__voices.filter((v) => v.lang !== 'hi-IN'); }); const n = (await see()).n; await tap(); let s = await see(); check('S3 it says that the phone has no Hindi voice', s.n === n && s.on === 'false' && /^No Hindi voice just now/.test(s.msg), s);
    await app(() => document.querySelector('.ask-headface').click()); await wait(500); check('S3b the switch is on', await app(() => document.getElementById('askAloud').getAttribute('aria-checked') === 'true')); await p.screenshot({ path: `${OUT}/s3.png` });
    await app(() => document.getElementById('askAloud').click()); await app(() => [...document.querySelectorAll('.tt-sheet')].pop().querySelector('.is-close').click()); await wait(400);
    await speak('கேஷ் எவ்வளவு இருக்கு'); s = await see(); check('S3c switched off: quiet after a voice question too', s.n === n, s);
});
await step('S4 every width', async () => {
    for (const w of [320, 360, 411, 430]) { await p.setViewport({ width: w, height: 780, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); await wait(300); const v = await app(() => { const a = [...document.querySelectorAll('.ask-a')].pop(); const l = a.querySelector('.ask-loud').getBoundingClientRect(); const c = a.getBoundingClientRect(); return { wide: document.documentElement.scrollWidth - innerWidth, out: l.right > c.right || l.left < c.left }; }); check(`S4 ${w}`, v.wide <= 0 && !v.out, v); await p.screenshot({ path: `${OUT}/s4-${w}.png` }); }
});
await step('S5 the human voice: from our server, played in the page', async () => {
    await p.setViewport({ width: 411, height: 780, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); await wait(300);
    await app(() => {
        localStorage.setItem('drillrig_auth', JSON.stringify({ access_token: 'x.y.z', refresh_token: 'r', token_type: 'bearer', expires_in: 90000, expires_at: Math.round(Date.now() / 1000) + 90000, user: { id: 'u1', aud: 'authenticated', email: 'a@example.com' } }));
        window.__asked = []; window.__why = ''; window.__plays = []; const real = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () { window.__plays.push(this); return real.call(this); };
        const n = 8000; const v = new DataView(new ArrayBuffer(44 + n)); const put = (at, t) => [...t].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0))); // one second of a tone
        put(0, 'RIFF'); v.setUint32(4, 36 + n, true); put(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); put(36, 'data'); v.setUint32(40, n, true); for (let i = 0; i < n; i++) v.setUint8(44 + i, 128 + Math.round(40 * Math.sin(i / 3)));
        const f = window.fetch.bind(window); window.fetch = async (u, o) => { if (!String(u?.url || u).includes('/functions/v1/drillrig-say')) return f(u, o); window.__asked.push(JSON.parse(o.body)); await new Promise((r) => setTimeout(r, 500)); return window.__why ? new Response(JSON.stringify({ why: window.__why }), { status: 200, headers: { 'Content-Type': 'application/json' } }) : new Response(v.buffer, { status: 200, headers: { 'Content-Type': 'application/octet-stream' } }); };
    });
    await app(() => { const t = Date.now; Date.now = () => t() + 20 * 60000; }); // the rest after "not signed in" is over
    const n = (await see()).n; await type('cash evlo iruku'); await tap(); await wait(150);
    let s = await app(() => { const l = [...document.querySelectorAll('.ask-a:not(.ask-saw) .ask-loud')].pop(); return { on: l.getAttribute('aria-pressed'), talk: l.classList.contains('is-talking') }; }); check('S5 the sound is on its way: the button waits', s.on === 'true' && !s.talk, s);
    await wait(900); s = await app(() => { const l = [...document.querySelectorAll('.ask-a:not(.ask-saw) .ask-loud')].pop(); const a = window.__plays.at(-1); return { on: l.getAttribute('aria-pressed'), talk: l.classList.contains('is-talking'), asked: window.__asked, at: a?.currentTime, src: a?.src.slice(0, 5), long: a?.duration, err: a?.error?.message }; });
    check('S5b it really plays (also with the page rules of the live site)', s.talk && s.at > 0.05 && s.src === 'blob:' && !s.err, s); check('S5i the bird: a chirp, then the one-second tone 1.3 times as fast', Math.abs(s.long - 1.1) < 0.05, s.long);
    check('S5c words, not digits; the Tamil sentence', s.asked.length === 1 && s.asked[0].lang === 'ta' && /ரூபா/.test(s.asked[0].text) && !/\d/.test(s.asked[0].text), s.asked); check('S5d the phone voice is quiet', (await see()).n === n);
    await wait(1300); check('S5e finished: the button is back', (await see()).on === 'false'); await tap(); await wait(400); check('S5f the same again: not asked twice', await app(() => window.__asked.length === 1 && document.querySelector('.ask-loud.is-talking') !== null)); await tap(); check('S5g a tap stops the sound', (await see()).on === 'false' && await app(() => window.__plays.at(-1).paused));
    await app(() => { window.__why = 'full'; }); await type('who has to pay'); await tap(); await wait(900); const e = await see(); check('S5h used up for today: the phone says it', e.n === n + 1 && e.lang === 'en-IN' && e.on === 'true', e);
});
await finish();
