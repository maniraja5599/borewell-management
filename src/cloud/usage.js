// How long the app is really used: minutes on the screen per India day and how many times it was opened
// (server: drillrig_used, 0040). The super admin's Usage page shows it. Only the minutes and the count are
// sent, never what was done. Kept on the phone until the server has it, so a rig without signal is counted too.
import { getSupabase, getCurrentAccount } from './auth.js';
import { storage } from '../data/storage.js';

const KEY = 'drillrig_usage_wait';
const TICK_MS = 15e3;
const IDLE_MS = 2 * 60e3;    // no touch for 2 minutes = the phone is only lying there
const SEND_MS = 5 * 60e3;
const REOPEN_MS = 5 * 60e3;  // back within 5 minutes (WhatsApp, a call) is the same visit

export const indiaDay = (t) => new Date(t + 5.5 * 3600e3).toISOString().slice(0, 10);

/** Adds seconds / an open to the day's waiting total; days older than a week are dropped (pure). */
export function addUse(wait, day, { secs = 0, opens = 0 } = {}) {
    const oldest = indiaDay(Date.parse(`${day}T00:00:00Z`) - 6 * 864e5);
    const next = Object.fromEntries(Object.entries(wait || {}).filter(([d]) => d >= oldest));
    const was = next[day] || { secs: 0, opens: 0 };
    next[day] = { secs: was.secs + secs, opens: was.opens + opens };
    return next;
}
/** What can go now: whole minutes and opens; the odd seconds stay for the next time (pure). */
export function toSend(wait) {
    return Object.entries(wait || {}).map(([day, x]) => ({ day, minutes: Math.floor((x.secs || 0) / 60), opens: x.opens || 0 }))
        .filter((x) => x.minutes || x.opens);
}
/** The waiting total after the server took one line (pure). */
export function afterSent(wait, { day, minutes, opens }) {
    const x = wait?.[day];
    return x ? { ...wait, [day]: { secs: Math.max(0, x.secs - minutes * 60), opens: Math.max(0, x.opens - opens) } } : wait;
}

const read = () => { try { return JSON.parse(storage.getRaw(KEY) || '{}') || {}; } catch { return {}; } };
const save = (w) => { try { storage.setRaw(KEY, JSON.stringify(w)); } catch { /* storage full: skip */ } };

let sending = false;
async function send() {
    if (sending || navigator.onLine === false || !toSend(read()).length) return;
    sending = true;
    try {
        if (!await getCurrentAccount()) return;
        const sb = await getSupabase();
        for (const line of toSend(read())) {
            const { error } = await sb.rpc('drillrig_used', { p_day: line.day, p_minutes: line.minutes, p_opens: line.opens });
            if (error) return;
            save(afterSent(read(), line));
        }
    } catch { /* offline: it waits */ } finally { sending = false; }
}

let started = false;
/** Call once after sign-in. Never throws. */
export function startUsage() {
    if (started || typeof document === 'undefined') return;
    started = true;
    let touched = Date.now();
    let hiddenAt = 0;
    let lastTick = Date.now();
    let lastSend = 0;
    const add = (x) => save(addUse(read(), indiaDay(Date.now()), x));
    ['pointerdown', 'keydown', 'scroll', 'touchmove'].forEach((e) => document.addEventListener(e, () => { touched = Date.now(); }, { passive: true, capture: true }));
    const tick = () => {
        const now = Date.now();
        const secs = Math.min(TICK_MS, now - lastTick) / 1000;
        lastTick = now;
        if (!document.hidden && now - touched < IDLE_MS) add({ secs: Math.round(secs) });
        if (now - lastSend >= SEND_MS) { lastSend = now; send(); }
    };
    document.addEventListener('visibilitychange', () => {
        const now = Date.now();
        if (document.hidden) { tick(); hiddenAt = now; lastSend = now; send(); return; }
        lastTick = now; touched = now;
        if (hiddenAt && now - hiddenAt >= REOPEN_MS) add({ opens: 1 });
    });
    add({ opens: 1 });
    setInterval(tick, TICK_MS);
    tick();
}
