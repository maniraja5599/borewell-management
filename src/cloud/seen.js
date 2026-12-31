// Tells the server, at most once a day per phone and per way of opening, how this user opens DrillRig:
// the Play Store app, installed to the home screen, or a plain browser tab (server: drillrig_seen, 0024).
// Super admin uses it to see who has the app on their phone. No phone number or hardware id is sent:
// the device id is a random id kept in this browser.
import { getSupabase } from './auth.js';
import { storage } from '../data/storage.js';
import { isViewer } from './access.js';
import { APP_VERSION } from '../config/version.js';

const DEVICE_KEY = 'drillrig_device_id';
const PLAY_KEY = 'drillrig_opened_from_play';
const sentKey = (as) => `drillrig_seen_${as}`;
const DAY_MS = 864e5;

/** 'play' | 'installed' | 'browser' (pure: used by the tests). */
export function openedAs({ referrer = '', fromPlay = false, standalone = false } = {}) {
    if (fromPlay || String(referrer).startsWith('android-app://in.drillrig.app')) return 'play';
    return standalone ? 'installed' : 'browser';
}

/** android | ios | windows | mac | linux | other, from the browser line (pure). */
export function osOf(ua = '') {
    const s = String(ua);
    if (/Android/i.test(s)) return 'android';
    if (/iPhone|iPad|iPod/i.test(s)) return 'ios';
    if (/Windows/i.test(s)) return 'windows';
    if (/Macintosh|Mac OS X/i.test(s)) return 'mac';
    if (/Linux|CrOS/i.test(s)) return 'linux';
    return 'other';
}

// The Play app only shows its referrer on the first page of a launch: remember it for this launch.
try {
    if (typeof document !== 'undefined' && String(document.referrer).startsWith('android-app://in.drillrig.app')) {
        sessionStorage.setItem(PLAY_KEY, '1');
    }
} catch { /* storage blocked */ }

export function deviceId() {
    let id = null;
    try { id = storage.getRaw(DEVICE_KEY); } catch { /* ignore */ }
    if (!id || id.length < 8) {
        id = (globalThis.crypto?.randomUUID?.() || `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`);
        try { storage.setRaw(DEVICE_KEY, id); } catch { /* ignore */ }
    }
    return id;
}

/** How the app is open now. */
export function openedNow() {
    let fromPlay = false;
    try { fromPlay = sessionStorage.getItem(PLAY_KEY) === '1'; } catch { /* ignore */ }
    return openedAs({ referrer: document.referrer, fromPlay, standalone: window.navigator?.standalone === true || !!window.matchMedia?.('(display-mode: standalone)').matches });
}

/** Call after a successful sync (signed in, online). Never throws. */
export async function reportSeen() {
    try {
        if (typeof window === 'undefined') return;
        const as = openedNow();
        const last = Number(storage.getRaw(sentKey(as)) || 0);
        // View only: the owner sees in Team when they last opened it, so hourly.
        if (Date.now() - last < (isViewer() ? 36e5 : DAY_MS)) return;
        const sb = await getSupabase();
        const { error } = await sb.rpc('drillrig_seen', {
            p_device: deviceId(), p_opened_as: as, p_os: osOf(navigator.userAgent), p_version: String(APP_VERSION).slice(0, 20)
        });
        // Before 0024 the function is missing: try again tomorrow, quietly.
        if (!error || /drillrig_seen|function|schema cache/i.test(error.message || '')) storage.setRaw(sentKey(as), String(Date.now()));
    } catch { /* offline or blocked: next time */ }
}
