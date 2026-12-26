// Bills card "Phone storage full" (owner 16 Dec 2026: 1-A card in the Reminders box, 2-B also when
// nearly full, 3-A phone message too, and say whether the data is safe in the cloud).
//   full   a save on this phone failed (and a check write still fails, or changes still wait to be written)
//   near   90 % or more of the space the browser gives DrillRig, or of the small store (company
//          profile, logo, settings: about 5 MB). The browser does not tell a website how full the
//          phone itself is, so a full phone shows up as "full" when a save fails.
// The cloud line: signed in and nothing waiting → safe in the cloud; signed in with changes still
// on the phone only → keep the app open with the internet on; not signed in or never synced (test login) → not in the cloud.
import { el } from '../../ui/sheet.js';
import { getAccess, can, isOwnerOrLocal } from '../../cloud/access.js';
import { unsyncedCount, getSyncInfo } from '../../cloud/sync.js';
import { storageRow } from './cardRows.js';
import { storage } from '../../data/storage.js';

export const NEAR = 0.9;
export const SMALL_LIMIT = 5_000_000; // characters a browser keeps for one site in localStorage
const FREE = 'Free space on the phone (old photos, videos, apps you do not use).';

/** The card text: null (all fine) | { level: 'full' | 'near', title, text }. */
export function storageWarn({ failed = false, full = true, pct = 0, signedIn = false, unsent = 0 } = {}) {
    if (!failed && !(pct >= NEAR * 100)) return null;
    const cloud = !signedIn
        ? (failed ? 'Not in the cloud: download a backup now.' : 'Not in the cloud: download a backup soon.')
        : unsent > 0
            ? `${unsent} change${unsent === 1 ? ' is' : 's are'} not in the cloud yet: keep DrillRig open with the internet on until ${unsent === 1 ? 'it goes' : 'they go'}.`
            : 'Your bills and data are safe in the cloud.';
    if (failed && !full) return { level: 'full', title: '⚠ Not saved on this phone yet', text: `${cloud} DrillRig tries again by itself.` };
    if (failed) return { level: 'full', title: '⚠ Phone storage full: not saved on this phone', text: `${cloud} ${FREE}` };
    return { level: 'near', title: `Phone storage ${Math.min(99, Math.round(pct))}% full`, text: `${cloud} ${FREE}` };
}

/** Characters in localStorage (the small store). */
export function smallUsed(ls) {
    let n = 0;
    try { for (let i = 0; i < ls.length; i++) { const k = ls.key(i); n += k.length + (ls.getItem(k) || '').length; } } catch { /* ignore */ }
    return n;
}

let failed = false;
let isFull = true; // false: the phone closed its storage for a moment, it is not full
let paint = null;
/** A save on this phone failed (storage error handler / saveToStorage). */
export function markStorageFailed(full = true) { isFull = full; failed = true; setTimeout(() => paint?.(true), 0); }

/** Does writing still fail? A 20 kB check write in localStorage, and changes still waiting for IndexedDB. */
function stillFailing() {
    try {
        localStorage.setItem('drillrig_space_check', 'x'.repeat(20000));
        localStorage.removeItem('drillrig_space_check');
    } catch { return true; }
    return storage.pending() > 0;
}

async function usedPct() {
    let pct = 0;
    try {
        const e = await navigator.storage?.estimate?.();
        if (e?.quota > 0) pct = (e.usage / e.quota) * 100;
    } catch { /* ignore */ }
    try { pct = Math.max(pct, (smallUsed(localStorage) / SMALL_LIMIT) * 100); } catch { /* ignore */ }
    return pct;
}

export function initStorageCard(app) {
    if (typeof document === 'undefined' || !app) return;
    const anchor = document.getElementById('paperDueCard') || document.getElementById('unitSetupCard') || document.getElementById('toolLifeCard') || document.getElementById('stockLowCard');
    if (!anchor) return;
    const cardEl = el('button', { type: 'button', class: 'sh-billcard st-full', id: 'storageCard', hidden: true });
    anchor.insertAdjacentElement('beforebegin', cardEl);
    let busy = false;
    let again = false; // asked while busy: paint once more after
    let unsentAt = 0;
    let unsentN = 0;
    // Changes not in the cloud yet: counting them goes through every record, so at most every 30 s
    // (the card can stay for days at 90 %); a failed save counts again at once.
    const unsentNow = (fresh) => {
        if (fresh || Date.now() - unsentAt > 30000) { unsentN = unsyncedCount(app); unsentAt = Date.now(); }
        return unsentN;
    };
    paint = async (fresh = false) => {
        if (busy) { again = true; return; }
        busy = true;
        try {
            if (failed && !stillFailing()) failed = false; // saves work again
            const pct = await usedPct();
            // In the cloud only when sync runs for this phone and has finished once (the test login and
            // a phone that never synced are not).
            const signedIn = Boolean(getAccess() && getSyncInfo()?.lastSyncAt);
            const unsent = (failed || pct >= NEAR * 100) && signedIn ? unsentNow(fresh) : 0;
            const w = storageWarn({ failed, full: isFull, pct, signedIn, unsent });
            if (!w) { cardEl.hidden = true; return; }
            cardEl.ntRow = storageRow(w);
            cardEl.classList.toggle('is-full', w.level === 'full');
            cardEl.replaceChildren(
                el('span', { 'aria-hidden': 'true', text: '💾' }),
                el('span', { class: 'sh-bc-tx' }, [el('strong', { text: w.title }), el('small', { text: w.text })]),
                el('span', { class: 'sh-bc-go', text: 'Backup ›' })
            );
            // Backup only for those who have it in the Menu (owner, Bills tick); others get the Menu.
            const backup = can('bills') || isOwnerOrLocal();
            cardEl.onclick = () => { app.switchTab('tab-brand'); if (backup) setTimeout(() => app.switchSettingsView?.('set-view-vault'), 50); };
            cardEl.hidden = false;
        } catch { /* ignore */ } finally {
            busy = false;
            if (again) { again = false; setTimeout(() => paint(true), 0); }
        }
    };
    const orig = app.switchTab.bind(app);
    app.switchTab = (tabId, ...rest) => { const res = orig(tabId, ...rest); if (tabId === 'tab-history') paint(); return res; };
    window.addEventListener('drillrig:storage-failed', (e) => markStorageFailed(e.detail?.full !== false));
    window.addEventListener('drillrig:sync-status', () => { if (!cardEl.hidden) paint(); });
    window.addEventListener('online', () => paint());
    setTimeout(() => paint(), 2500);
    setInterval(() => { if (failed || !cardEl.hidden) paint(); }, 60000);
}
