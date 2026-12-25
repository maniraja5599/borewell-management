// "Mark today's attendance" reminder (owner, 25 Dec 2026): work details no longer mark anybody, so the day is
// marked in Staff, and each phone can be reminded of it at the hour its user chose. Off until they choose one.
//   localStorage drillrig_attend_remind = { on, hour }   this phone only, like Phone alerts
// In the app: a card for the 🔔 page from that hour on, while somebody is not marked (attendRemindUI.js).
// Phone message: attendItem() goes up with the other reminders (phoneReminders.js); the server looks at the day's
// marks itself at that hour, so it stays quiet when another phone has marked them.
export const ATTEND_KEY = 'drillrig_attend_remind';
export const ATTEND_HOURS = [8, 13, 18, 19, 20]; // quick picks; any full hour can be chosen
const MAX_IDS = 100;

const okHour = (h) => (Number.isInteger(h) && h >= 0 && h <= 23 ? h : 19);
/** What is saved → { on, hour }. Anything odd = off, 7 PM. (pure) */
export function readReminder(raw = null) {
    let s = raw;
    if (!s) try { s = JSON.parse(localStorage.getItem(ATTEND_KEY) || '{}'); } catch { s = null; }
    return { on: s?.on === true, hour: okHour(s?.hour) };
}
export function saveReminder(s) {
    try { localStorage.setItem(ATTEND_KEY, JSON.stringify(readReminder(s))); } catch { return false; }
    window.dispatchEvent(new CustomEvent('drillrig:attend-reminder'));
    return true;
}
/** Is it time, and is somebody still not marked? (pure) */
export const attendDue = (s, { active, unmarked, hour }) => Boolean(s.on && active > 0 && unmarked > 0 && hour >= s.hour);
/** The row on the 🔔 page. (pure) */
export const attendRow = ({ active, unmarked, day }) => ({
    title: 'Mark today\'s attendance', sub: `${day}: ${unmarked === active ? (active === 1 ? 'not marked yet' : 'nobody is marked yet') : `${unmarked} of ${active} not marked yet`}`,
    art: 'calendar-check', chip: 'Today', tone: 'amber'
});
/** For the server: send at this hour unless every one of these people has a mark that day. (pure) */
export const attendItem = (s, ids) => (s.on && ids.length ? { kind: 'attendance', at: s.hour, ids: ids.slice(0, MAX_IDS), title: 'Mark today\'s attendance' } : null);
