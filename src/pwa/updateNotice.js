// "Update ready" pill (owner, 1 Dec 2026: "new update vantha live la katanum").
//
// Phones keep DrillRig open for days, so a new build pushed to drillrig.in is only picked up on
// the next full reload. Each build writes version.json ({ version, build }, vite.config.js).
// We check it when the app comes back on screen, when the phone gets signal again and every
// 10 minutes. If a newer build is live, a pill offers "Update"; tapping it saves the bill being
// typed (persistCurrentSession) and reloads. Nothing reloads by itself: a half-typed bill is
// never cut off. After the reload a message says which version is now running.
// The new files come while the pill is on the screen (public/sw.js), so Update opens the new version at once.

import { APP_BUILD_ID, APP_VERSION } from '../config/version.js';
import { toastIcon3dSvg } from '../ui/toastIcons3d.js';

const CHECK_EVERY_MS = 10 * 60 * 1000;
const MIN_GAP_MS = 60 * 1000;
const UPDATED_KEY = 'drillrig-updated-from';

const READY_MS = 12000;

/** The service worker gets the new version with all its files: true when they are on the phone. */
function getReady() {
    return new Promise((done) => {
        const sw = navigator.serviceWorker?.controller;
        if (!sw) { done(false); return; }
        const line = new MessageChannel();
        line.port1.onmessage = (e) => done(e.data === true);
        setTimeout(() => done(false), READY_MS);
        sw.postMessage({ type: 'drillrig-get-update' }, [line.port2]);
    });
}

export function initUpdateNotice(app) {
    if (!APP_BUILD_ID || !import.meta.env.PROD) return;

    // Just updated? Say so once.
    try {
        const from = sessionStorage.getItem(UPDATED_KEY);
        if (from) {
            sessionStorage.removeItem(UPDATED_KEY);
            if (from !== APP_BUILD_ID) setTimeout(() => app?.showToast?.(`✅ Updated to v${APP_VERSION}`), 1500); // "What's new" follows (help/helpGuide.js)
        }
    } catch { /* private mode */ }

    let lastCheck = 0;
    let shownFor = '';

    async function check(force = false) {
        if (document.visibilityState !== 'visible' || !navigator.onLine) return;
        if (!force && Date.now() - lastCheck < MIN_GAP_MS) return;
        lastCheck = Date.now();
        try {
            const r = await fetch(`./version.json?t=${Date.now()}`, { cache: 'no-store' });
            if (!r.ok) return;
            const live = await r.json();
            if (live?.build && Number(live.build) > Number(APP_BUILD_ID) && shownFor !== live.build) {
                shownFor = live.build;
                show(live.version, live.headline);
            }
        } catch { /* offline or blocked: try again later */ }
    }

    function show(version, headline = '') {
        const ready = getReady();
        document.getElementById('appUpdatePill')?.remove();
        const pill = document.createElement('div');
        pill.id = 'appUpdatePill';
        pill.className = 'app-update-pill';
        pill.setAttribute('role', 'status');
        const icon = document.createElement('span');
        icon.className = 'toast-icon is-3d';
        icon.setAttribute('aria-hidden', 'true');
        icon.innerHTML = toastIcon3dSvg('update');
        const text = document.createElement('span');
        text.className = 'aup-text';
        const strong = document.createElement('strong');
        strong.textContent = 'New update ready';
        const small = document.createElement('small');
        // Say what is new when the build says it (version.json headline, from whatsNew.json).
        small.textContent = headline ? `New: ${String(headline).slice(0, 60)}` : version && version !== APP_VERSION ? `v${APP_VERSION} → v${version}` : 'Tap Update to get it';
        text.append(strong, small);
        const go = document.createElement('button');
        go.type = 'button';
        go.className = 'aup-go';
        go.textContent = 'Update';
        const later = document.createElement('button');
        later.type = 'button';
        later.className = 'aup-later';
        later.setAttribute('aria-label', 'Later');
        later.textContent = '✕';
        pill.append(icon, text, go, later);

        go.addEventListener('click', () => {
            go.disabled = true;
            go.textContent = '…';
            try { app?.persistCurrentSession?.(); } catch { /* still update */ }
            try { sessionStorage.setItem(UPDATED_KEY, APP_BUILD_ID); } catch { /* ignore */ }
            const reload = () => window.location.reload();
            // Weak signal when the pill came: one more try. Then reload either way (it opens the version on the phone).
            navigator.serviceWorker?.getRegistration?.().then((reg) => reg?.update()).catch(() => {});
            ready.then((ok) => ok || getReady()).then(() => setTimeout(reload, 150));
            setTimeout(reload, READY_MS + 2500);
        });
        // "Later": hide it; it comes back the next time the app is opened from the background.
        later.addEventListener('click', () => { pill.remove(); shownFor = ''; lastCheck = Date.now(); });

        document.body.appendChild(pill);
    }

    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
    window.addEventListener('online', () => check(true));
    setInterval(() => check(true), CHECK_EVERY_MS);
    setTimeout(() => check(true), 8000);

    // For checks in the browser (e2e): window.__drillrigCheckUpdate()
    window.__drillrigCheckUpdate = () => check(true);
}
