// Hearing where the phone has no voice service that works (owner, 30 Dec 2026: "take the Google key yourself"): every iPhone, and any
// browser without one. An iPhone's own service knows no Tamil and hears only once: after that its microphone gives silence
// (iOS 27.3, WebKit bug 321436, measured on a real iPhone). So there it is never started: the page records the question, our server
// (supabase/functions/drillrig-hear) gives it to Google to be written down, and only the words come back. We keep neither.
import { getSupabase } from '../../cloud/auth.js';

const TYPES = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus'];
const TICK_MS = 50;
const QUIET_MS = 1800; // quiet this long after speaking: that was the question
const FIRST_MS = 9000; // nothing said at all
const LOUD = 0.02; // a voice near the phone is louder than this
const VOICE_MS = 300; // and lasts at least this long; a knock does not
const MOST_MS = 15000; // a question is short
const ASK_MS = 60000; // the phone is asking "Allow the microphone?": that time is theirs
const WAIT_MS = 20000; // for the words to come back

/**
 * Loudness, a little at a time → 'wait' | 'talk' | 'done' | 'none' | 'most' (pure). A rig running behind is the floor; a voice stands out of it.
 * Measured on a real iPhone (30 Dec 2026): a room gives 0.003 to 0.02, a knock or the phone put down one loud moment, a voice 0.06 to 0.2
 * for a second or more. So a knock is not a question; and somebody very soft is still sent after 9 s, never told "nothing heard".
 */
export function meter() {
    let floor = 0.04; let run = 0; let gap = 0; let soft = 0; let voice = 0; let quiet = 0; let all = 0; let peak = 0; let spoke = false;
    return {
        add(v, ms = TICK_MS) {
            all += ms; peak = Math.max(peak, v);
            floor = v < floor ? v : spoke ? floor : floor + (v - floor) * 0.004;
            const heard = Math.max(0.01, floor * 2.5);
            if (v > heard) soft += ms;
            if (v > Math.max(LOUD, heard)) { run += ms; gap = 0; } else { gap += ms; if (gap > 200) run = 0; }
            if (run >= VOICE_MS) spoke = true;
            if (run >= VOICE_MS || spoke) voice = Math.max(voice * 0.995, v);
            // After a voice the room beside it is quiet, also when a rig or a fan goes on.
            quiet = v > Math.max(heard, voice * 0.12) ? 0 : quiet + ms;
            if (spoke) return quiet >= QUIET_MS ? 'done' : all >= MOST_MS ? 'most' : 'talk';
            if (all >= FIRST_MS) return soft >= 600 ? 'most' : 'none';
            return 'wait';
        },
        /** A dead microphone gives exactly nothing: not worth sending. */
        dead: () => peak < 0.0005
    };
}

export const canRecord = () => Boolean(window.MediaRecorder && navigator.mediaDevices?.getUserMedia);

/** The recording → the words. */
async function words(blob, lang) {
    const sb = await getSupabase();
    const { data: s } = await sb.auth.getSession();
    if (!s?.session) return { why: 'sign' };
    const late = new Promise((r) => setTimeout(() => r({ error: true }), WAIT_MS));
    const { data, error } = await Promise.race([sb.functions.invoke('drillrig-hear', { body: blob, headers: { 'x-lang': lang, 'x-sound': blob.type.split(';')[0] } }), late]);
    if (error) return { why: 'signal' };
    return { text: String(data?.text || '').replace(/\s+/g, ' ').trim(), why: data?.why || '' };
}

/** Listen once, as askVoice.listen. onBusy() = it stopped listening, the words are on their way. whyMic(error name) = what to say when there is no microphone. */
export function record({ lang, onEnd, onReady = () => {}, onBusy = () => {}, whyMic }) {
    let over = false; let sent = false; let stream = null; let rec = null; let tick = 0; let asked = 0; let sound = null; let wants = false;
    const m = meter();
    const off = () => { clearInterval(tick); clearTimeout(asked); stream?.getTracks().forEach((t) => t.stop()); sound?.close?.().catch(() => {}); stream = null; sound = null; };
    const finish = (list, why = '') => { if (over) return; over = true; off(); onEnd(list, why); };
    const stop = () => { wants = true; if (over || sent || !rec) return; sent = true; clearInterval(tick); try { rec.stop(); } catch { finish([], 'none'); } };
    const drop = () => { if (over) return; over = true; try { if (rec?.state === 'recording') rec.stop(); } catch { /* it had stopped */ } off(); };
    // Made in the tap itself: an iPhone lets it run only then.
    try { sound = new (window.AudioContext || window.webkitAudioContext)(); } catch { /* it stops with OK, or after 15 s */ }
    (async () => {
        asked = setTimeout(() => finish([], 'quiet'), ASK_MS);
        try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); } catch (e) { finish([], whyMic(e?.name)); return; }
        clearTimeout(asked);
        if (over) { off(); return; } // closed while the phone was asking
        const type = TYPES.find((t) => MediaRecorder.isTypeSupported?.(t));
        const parts = [];
        rec = new MediaRecorder(stream, { ...(type ? { mimeType: type } : {}), audioBitsPerSecond: 32000 });
        rec.ondataavailable = (e) => { if (e.data?.size) parts.push(e.data); };
        rec.onstop = async () => {
            if (over) return;
            const dead = Boolean(tick) && m.dead();
            off();
            if (!parts.length || dead) { finish([], dead ? 'stuck' : 'quiet'); return; }
            onBusy();
            const r = await words(new Blob(parts, { type: rec.mimeType || type || 'audio/mp4' }), lang).catch(() => ({ why: 'signal' }));
            finish(r.text ? [r.text] : [], r.text ? '' : r.why || 'quiet');
        };
        rec.start();
        onReady();
        if (sound) {
            const ear = sound.createAnalyser(); ear.fftSize = 1024; sound.createMediaStreamSource(stream).connect(ear); sound.resume?.().catch(() => {});
            const wave = new Float32Array(ear.fftSize);
            tick = setInterval(() => {
                ear.getFloatTimeDomainData(wave);
                const now = m.add(Math.sqrt(wave.reduce((t, x) => t + x * x, 0) / wave.length));
                if (now === 'none') { sent = true; finish([], m.dead() ? 'stuck' : 'quiet'); } else if (now === 'done' || now === 'most') stop();
            }, TICK_MS);
        } else asked = setTimeout(stop, MOST_MS);
        if (wants) stop();
    })().catch(() => finish([], 'none'));
    return { stop, drop };
}
