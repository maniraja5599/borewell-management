import { initInstall, installAsleep, openInstall, isApple } from './installPopup.js';
import { anyPopupOpen } from '../ui/scrollLock.js';
import { notePopup, popupToday, waitsOnce } from '../ui/popupDay.js';
import { isFirstDay } from '../features/onboarding/firstDay.js';
import { isInstalledApp } from '../platform/appFeel.js';

export function initPWAAndZoomLock() {
    // 1. Prevent Multi-Touch Pinch-to-Zoom on Mobile
    document.addEventListener('touchmove', (e) => {
        if (e.touches && e.touches.length > 1) {
            e.preventDefault();
        }
    }, { passive: false });

    // 2. Prevent iOS / WebKit Pinch & Rotation Gestures
    ['gesturestart', 'gesturechange', 'gestureend'].forEach((evtName) => {
        document.addEventListener(evtName, (e) => {
            e.preventDefault();
        }, { passive: false });
    });

    // 3. Prevent Rapid Double-Tap Zoom while allowing fast Stepper clicks
    let lastTouchEnd = 0;
    document.addEventListener('touchend', (e) => {
        const now = Date.now();
        if (now - lastTouchEnd <= 280) {
            const tag = (e.target?.tagName || '').toLowerCase();
            if (e.cancelable && tag !== 'input' && tag !== 'textarea' && !e.target.closest('.step-btn')) {
                e.preventDefault();
            }
        }
        lastTouchEnd = now;
    }, { passive: false });

    // 4. Prevent Desktop / Tablet Ctrl + Wheel & Ctrl + (+/-) Zoom
    window.addEventListener('wheel', (e) => {
        if (e.ctrlKey) {
            e.preventDefault();
        }
    }, { passive: false });

    window.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && (e.key === '+' || e.key === '-' || e.key === '=' || e.key === '0')) {
            e.preventDefault();
        }
    });

    // Ask the browser not to auto-clear our localStorage (Safari/Chrome may evict data of rarely used sites)
    try {
        if (navigator.storage && typeof navigator.storage.persist === 'function') {
            navigator.storage.persisted().then((already) => {
                if (!already) navigator.storage.persist().catch(() => {});
            }).catch(() => {});
        }
    } catch (_) {}

    // 5. Register Offline-Capable Service Worker (sw.js)
    if ('serviceWorker' in navigator && import.meta.env.PROD) {
        navigator.serviceWorker.register('./sw.js').then((reg) => {
            if (reg) {
                reg.update().catch(() => {}); // no signal: it asks again next time
            }
        }).catch(() => {});
    }

    // 6. "Put DrillRig on your phone" (installPopup.js), by itself in the app: after the sign-in, from the second day, when no
    //    other popup is open; "Later" = a week without it. The front page has its own turn (watchFrontInstall).
    initInstall();
    if (isInstalledApp() || installAsleep()) return;

    const signedIn = () => {
        try {
            const s = JSON.parse(localStorage.getItem('drillrig_auth') || 'null');
            return !!(s?.user?.id || s?.currentSession?.user?.id);
        } catch { return false; }
    };
    const busy = () => !!window.__drillrigSetupBusy || !!window.__drillrigRemindersPending || !!window.__drillrigFinishPending || !!window.__drillrigFinishShown ||
        anyPopupOpen() || // any app popup on screen (Today's reminders, What's new, sheets)
        ['.signin-gate', '#profilePromptOverlay.show'].some((q) => { const n = document.querySelector(q); return !!n && !n.hidden && getComputedStyle(n).display !== 'none'; });
    let free = 0; // the screen is free for this long
    const fits = () => signedIn() && !isFirstDay() && (isApple() || Boolean(window.deferredInstallPrompt));
    waitsOnce('install', fits()); window.addEventListener('drillrig:install-ready', () => waitsOnce('install', fits() && !isInstalledApp() && !installAsleep()));
    const t = setInterval(() => {
        // A brand-new user's first day: welcome and first bill only; Install waits till day 2 (owner 19 Dec 2026).
        if (isInstalledApp() || installAsleep() || isFirstDay() || popupToday()) { clearInterval(t); return; } // one popup a day
        free = signedIn() && !busy() && !document.hidden ? free + 1 : 0;
        if (free < 4) return; // about 6 seconds
        clearInterval(t); waitsOnce('install', false);
        if (openInstall({ auto: true, signedIn: true }) !== false) notePopup();
    }, 1500);
}
