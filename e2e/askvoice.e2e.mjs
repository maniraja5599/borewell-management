// Speaking to Chittu (owner, 30 Dec 2026). The voice service of the phone, and Google behind our server, are stand-ins here.   node e2e/askvoice.e2e.mjs
import { startHarness, wait } from './harness.mjs';
import { askCompany } from './ask-data.mjs';

const h = await startHarness('askvoice');
const { p, OUT, check, app, step, finish, popupProblems, closeSheets } = h;
const shot = (n) => p.screenshot({ path: `${OUT}/${n}.png` });
await p.evaluateOnNewDocument(() => {
    window.__ears = [];
    class Ear { constructor() { window.__ears.push(this); } start() { this.on = true; setTimeout(() => this.onstart?.(), 30); } stop() { this.on = false; setTimeout(() => this.onend?.(), 30); } abort() { this.on = false; this.gone = true; } }
    window.SpeechRecognition = window.webkitSpeechRecognition = Ear;
    window.__say = (...ways) => window.__ears.at(-1).onresult({ results: [Object.assign(ways.map((transcript) => ({ transcript })), { isFinal: true })] });
});
await askCompany(h);
await p.evaluate(() => { if (!window.__say) location.reload(); }); await wait(1500);
const open = async () => { await app(() => document.getElementById('headerDashboardBtn').click()); await wait(600); };
const see = () => app(() => { const v = document.querySelector('.ask-voice'); return { voice: v && !v.hidden ? v.innerText.replace(/\s+/g, ' ') : '', hearing: !!document.querySelector('.is-hearing'), box: document.getElementById('askText')?.value, focus: document.activeElement?.id, ears: window.__ears.length, on: window.__ears.at(-1)?.on, lang: window.__ears.at(-1)?.lang, mode: document.getElementById('askSend')?.dataset.mode, one: document.querySelectorAll('.ask-box button').length, chips: !document.querySelector('.ask-chips')?.hidden }; });
const mic = async () => { await app(() => document.getElementById('askSend').click()); await wait(200); };
const say = (...w) => app((w) => window.__say(...w), w);
const done = async () => { await wait(300); for (let i = 0; i < 40 && await app(() => !!document.querySelector('.ask-busy')); i++) await wait(100); await wait(150); return app(() => { const c = [...document.querySelectorAll('.ask-log > .ask-a')].pop(); return { id: c?.dataset.id, head: c?.querySelector('.ask-head')?.innerText || '', q: [...document.querySelectorAll('.ask-q')].pop()?.innerText }; }); };

await step('V1 the language is asked once', async () => {
    await open(); const m = await app(() => { const r = document.getElementById('askSend').getBoundingClientRect(); return [r.width, r.height]; }); const s0 = await see(); check('V1 one button, the microphone, 44 px', m.join() === '44,44' && s0.one === 1 && s0.mode === 'mic', [m, s0]);
    await mic(); let s = await see(); check('V1b it asks which language, nothing listens yet', /Which language will you speak\? Tamil English Kannada Hindi Telugu Malayalam/.test(s.voice) && !s.ears && !s.hearing, s); await shot('v1');
    await app(() => document.querySelector('[data-tongue="ta"]').click()); await wait(200); s = await see(); check('V1c Tamil: it listens, the keyboard stays closed', s.hearing && s.on && s.lang === 'ta-IN' && s.focus !== 'askText' && /Speak, then tap OK/.test(s.voice) && s.mode === 'ok', s); await shot('v1c');
    const pr = await popupProblems('voice'); check('V1d nothing on top of a button', !pr.length, pr);
});
await step('V2 the words come into the box, and wait for OK', async () => {
    await say('டீசல்'); await wait(100); check('V2 while speaking', (await see()).box === 'டீசல்'); await say('டீசல் எவ்வளவு இருக்கு'); await wait(4200); const w = await see(); check('V2a it stopped by itself: the words wait, nothing is asked', w.box === 'டீசல் எவ்வளவு இருக்கு' && w.mode === 'ok' && !w.hearing && /Tap OK to ask/.test(w.voice) && await app(() => !document.querySelector('.ask-q')), w); await shot('v2a'); await mic();
    const a = await done(); const s = await see(); check('V2b asked and answered in Tamil', a.id === 'diesel' && a.q === 'டீசல் எவ்வளவு இருக்கு' && /[஀-௿]/.test(a.head), a); check('V2c the box is free again', !s.box && !s.hearing && !s.voice && s.chips && s.mode === 'mic', s); await shot('v2');
});
await step('V3 next time it listens at once; the guess it knows is taken', async () => {
    await mic(); let s = await see(); check('V3 at once', s.hearing && s.lang === 'ta-IN' && s.ears === 2, s);
    await app(() => document.querySelector('[data-tongue="en"]').click()); await wait(200); s = await see(); check('V3b English: the old one is let go, a new one listens', s.lang === 'en-IN' && s.ears === 3 && await app(() => window.__ears[1].gone), s);
    await say('gosh in hen', 'cash in hand'); await app(() => document.getElementById('askSend').click()); const a = await done(); check('V3c OK while still listening = that was all', a.id === 'cash' && a.q === 'cash in hand', a);
});
await step('V4 when it does not work, it says why and typing works', async () => {
    for (const [error, re] of [['not-allowed', /not allowed/], ['network', /needs internet/], ['no-speech', /did not hear/]]) { await mic(); await app((error) => { const e = window.__ears.at(-1); e.onerror({ error }); e.onend(); }, error); await wait(150); const s = await see(); check(`V4 ${error}`, re.test(s.voice) && !s.hearing, s); if (error === 'not-allowed') { await shot('v4'); const wide = await app(() => document.documentElement.scrollWidth - innerWidth); check('V4b nothing sticks out', wide <= 0, wide); } }
    await app(() => { const b = document.getElementById('askText'); b.value = 'today bores'; b.dispatchEvent(new Event('input', { bubbles: true })); }); const ty = await see(); check('V4c typing: the message goes, the button is the arrow', !ty.voice && ty.mode === 'send', ty); await shot('v4c');
    await app(() => document.getElementById('askSend').click()); check('V4d and it answers', (await done()).id === 'work');
});
await step('V4e iPhone: the app records, Google writes it down through our server', async () => {
    await app(() => {
        Object.defineProperty(navigator, 'vendor', { value: 'Apple Computer, Inc.', configurable: true });
        const s = { access_token: 'x.y.z', refresh_token: 'r', token_type: 'bearer', expires_in: 90000, expires_at: Math.round(Date.now() / 1000) + 90000, user: { id: 'u1', aud: 'authenticated', email: 'a@example.com' } };
        window.__keep = localStorage.getItem('drillrig_auth'); localStorage.setItem('drillrig_auth', JSON.stringify(s));
        window.__mics = []; window.__sent = []; window.__level = 0.002; window.__reply = { text: 'கேஷ் எவ்வளவு இருக்கு' };
        Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: async () => { const c = new AudioContext(); const o = c.createOscillator(); const g = c.createGain(); const d = c.createMediaStreamDestination(); g.gain.value = window.__level; o.connect(g).connect(d); o.start(); window.__gain = g; const m = d.stream; window.__mics.push(m); return m; } } });
        const f = window.fetch.bind(window); window.fetch = async (u, o) => { if (!String(u?.url || u).includes('/functions/v1/drillrig-hear')) return f(u, o); const h = new Headers(o.headers); window.__sent.push({ lang: h.get('x-lang'), sound: h.get('x-sound'), auth: !!h.get('authorization'), size: o.body.size }); await new Promise((r) => setTimeout(r, 700)); return new Response(JSON.stringify(window.__reply), { status: 200, headers: { 'Content-Type': 'application/json' } }); };
    });
    const loud = (v) => app((v) => { window.__gain.gain.value = v; }, v);
    const ears = await app(() => window.__ears.length);
    await mic(); await app(() => document.querySelector('[data-tongue="ta"]').click()); await wait(500);
    let s = await see(); check('V4e it listens in Tamil, the phone\'s own service is not touched, it says who writes it down', s.hearing && s.ears === ears && /Speak, then tap OK Google writes your voice down\. We do not keep it\. Tamil/.test(s.voice), s); await shot('v4e');
    const pr = await popupProblems('iphone'); check('V4f nothing on top of a button', !pr.length, pr);
    await loud(0.3); await wait(1200); await loud(0.002); await wait(2150); s = await see(); check('V4g quiet again: it stops by itself and writes it down, the microphone is let go', /writing it down/.test(s.voice) && await app(() => window.__mics.at(-1).getTracks().every((x) => x.readyState === 'ended')), s); await shot('v4g');
    await wait(1100); s = await see(); check('V4h the words wait for OK', s.box === 'கேஷ் எவ்வளவு இருக்கு' && s.mode === 'ok' && /Tap OK to ask/.test(s.voice), s);
    await app(() => document.getElementById('askSend').click()); check('V4i and it answers', (await done()).id === 'cash');
    const sent = await app(() => window.__sent); check('V4j sent once: Tamil, a kind of sound Google knows, signed in, small', sent.length === 1 && sent[0].lang === 'ta' && /^audio\/(mp4|webm|ogg)$/.test(sent[0].sound) && sent[0].auth && sent[0].size > 200 && sent[0].size < 60000, sent);
    const asked = () => app(() => document.querySelectorAll('.ask-q').length); const n0 = await asked(); await mic(); await wait(400); await loud(0.3); await wait(700); await mic(); await wait(1100); const a = await done(); check('V4k OK while speaking asks it at once, a second time too', a.id === 'cash' && await app(() => window.__sent.length === 2) && await asked() === n0 + 1, a);
    await app(() => { window.__reply = { why: 'full' }; }); await mic(); await wait(400); await loud(0.3); await wait(500); await mic(); await wait(1100); s = await see(); check('V4l used up for today: it says so, typing stays', /used up for today/.test(s.voice) && s.chips && s.mode === 'mic', s); await shot('v4l');
    await mic(); await wait(400); await closeSheets(); await wait(600); check('V4m closed while listening: the microphone is let go, nothing is sent', await app(() => window.__mics.at(-1).getTracks().every((x) => x.readyState === 'ended') && window.__sent.length === 3));
    await app(() => { Object.defineProperty(navigator, 'vendor', { value: 'Google Inc.', configurable: true }); if (window.__keep === null) localStorage.removeItem('drillrig_auth'); else localStorage.setItem('drillrig_auth', window.__keep); }); await open();
    await mic(); await app(() => document.querySelector('[data-tongue="en"]')?.click()); await wait(150); await app(() => window.__say('cash in hand')); await app(() => document.getElementById('askSend').click()); check('V4n Android: its own service as before', (await done()).id === 'cash' && await app((n) => window.__ears.length > n, ears));
});
await step('V5 tap on the box while listening: the words stay to be changed; closing stops it', async () => {
    await mic(); await say('diesel lef'); await app(() => document.getElementById('askText').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))); await wait(150); const s = await see(); await app(() => { const b = document.getElementById('askText'); b.value = ''; b.dispatchEvent(new Event('input', { bubbles: true })); }); check('V5c emptied: the microphone again', (await see()).mode === 'mic'); check('V5 words stay, it stopped', s.box === 'diesel lef' && s.mode === 'send' && !s.hearing && await app(() => window.__ears.at(-1).gone), s);
    await mic(); const n = await app(() => document.querySelectorAll('.ask-q').length); await say('cash'); await closeSheets(); await wait(2500); check('V5b closed: let go, nothing asked later', await app(() => window.__ears.at(-1).gone && !document.querySelector('.ask-sheet')), n);
});
await step('V6 every width', async () => {
    for (const w of [320, 360, 411, 430]) { await p.setViewport({ width: w, height: 780, deviceScaleFactor: 1, isMobile: true, hasTouch: true }); await wait(300); await open(); await mic(); const v = await app(() => ({ wide: document.documentElement.scrollWidth - innerWidth, out: [...document.querySelectorAll('.ask-foot button')].filter((b) => b.offsetWidth && !b.closest('.ask-chips') && (b.getBoundingClientRect().right > innerWidth || b.getBoundingClientRect().height < 44)).length, box: document.getElementById('askText').offsetWidth })); check(`V6 ${w}`, v.wide <= 0 && !v.out && v.box > 140, v); await shot(`v6_${w}`); await closeSheets(); await wait(300); }
});
await finish();
