// At most one popup a day that opens by itself (owner, 1 Jan 2027: "not too many popups for the user").
// Finish the bill · Today's reminders · Play Store app · Install take the day; everything else waits for the person's tap.
import { todayYmd } from '../features/workers/workersMath.js';

export const DAY_POPUP_KEY = 'drillrig_auto_popup_day';
export const popupToday = () => { try { return localStorage.getItem(DAY_POPUP_KEY) === todayYmd(); } catch { return false; } };
export const notePopup = () => { try { localStorage.setItem(DAY_POPUP_KEY, todayYmd()); } catch { /* private window */ } };

// Popups that come once (Play Store app, Install). The reminders come every day: they leave them every second day at most.
const once = new Set();
export const waitsOnce = (name, yes) => { if (yes) once.add(name); else once.delete(name); };
/** The reminders had yesterday and something else waits: today is its day. (day = last day of the reminders) */
export function leaveToday(day, today = todayYmd(), waiting = once.size) {
    if (!waiting || !day) return false;
    const d = new Date(`${today}T12:00:00`); d.setDate(d.getDate() - 1);
    return day === `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
