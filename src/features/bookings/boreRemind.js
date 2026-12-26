// The day's bores as a phone message (owner, 25 Dec 2026, canvas boards 21 to 21D): in the morning at the hour this phone
// chose (6 AM), and, only when somebody switches it on, the evening before at 7 PM.
//   localStorage drillrig_bore_remind = { morning, hour, evening }   this phone only, like Phone alerts
// boreItems() goes up with the other reminders (phoneReminders.js). The server reads the bookings itself at that hour
// (push function, boresMessage), so a booking made on another phone at night is in it, and a day without a bore is quiet.
// Never in the message: the mobile number and the advance.
export const BORE_KEY = 'drillrig_bore_remind';
export const BORE_HOURS = [5, 6, 7]; // quick picks; any full hour can be chosen
export const EVENING_HOUR = 19;

const okHour = (h) => (Number.isInteger(h) && h >= 0 && h <= 23 ? h : 6);
/** What is saved → { morning, hour, evening }. Nothing saved = morning on at 6 AM, evening off. (pure when given a value) */
export function readBoreRemind(raw = null) {
    let s = raw;
    if (!s) try { s = JSON.parse(localStorage.getItem(BORE_KEY) || '{}'); } catch { s = null; }
    return { morning: s?.morning !== false, hour: okHour(s?.hour), evening: s?.evening === true };
}
export function saveBoreRemind(s) {
    try { localStorage.setItem(BORE_KEY, JSON.stringify(readBoreRemind(s))); } catch { return false; }
    window.dispatchEvent(new CustomEvent('drillrig:bore-remind'));
    return true;
}
/** For the server: at this hour, tell the bores of today (day 0) or tomorrow (day 1). (pure) */
export const boreItems = (s) => [
    ...(s.morning ? [{ kind: 'bores', at: s.hour, day: 0, title: 'Today\'s bores' }] : []),
    ...(s.evening ? [{ kind: 'bores', at: EVENING_HOUR, day: 1, title: 'Tomorrow\'s bores' }] : [])
];
