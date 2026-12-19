// The first day on this phone (owner 19 Dec 2026: a first user is like a child, one thing at a time).
// On the first day only the welcome and the first-bill steps show; the Install box waits till day 2.
// A phone that already has bills (an old user getting this update) counts as past its first day.
import { storage, STORAGE_KEYS } from '../../data/storage.js';

const KEY = 'drillrig_first_open_day';
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

function hasBills() {
    try { const h = JSON.parse(storage.getRaw(STORAGE_KEYS.history) || '[]'); return Array.isArray(h) && h.length > 0; } catch { return false; }
}

/** 'YYYY-MM-DD' this phone first opened the app (set on the first call). */
export function firstOpenDay() {
    let d = null;
    try { d = localStorage.getItem(KEY); } catch { /* ignore */ }
    if (!d) {
        d = hasBills() ? '2000-01-01' : today();
        try { localStorage.setItem(KEY, d); } catch { /* ignore */ }
    }
    return d;
}

/** Still the very first day on this phone? */
export const isFirstDay = () => firstOpenDay() === today();
