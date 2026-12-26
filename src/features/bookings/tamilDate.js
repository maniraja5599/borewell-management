// The Tamil date beside the English one, Ashtami / Navami and Rahu Kalam (owner, 25 Dec 2026: "tamil date venum").
// Pure maths, no list to keep up to date and no signal needed.
//   Month starts: the printed daily calendars still follow the old sun table (Surya Siddhanta). The month starts on the
//   day the sun changes its sign, or on the next day when that is late in the evening. EVENING = that limit for each
//   month, set so that every printed sheet looked at (30 sheets, 2007 to 2027) comes out right; tests/tamilDate.test.js.
//   Ashtami, Navami: the moon's 8th and 9th day. The name sits on the day it holds at sunrise; the time says the rest.
//   Rahu Kalam: a fixed time for each weekday.
// The rest of the day (Nalla Neram, Gowri, star, tithi, Keel Nokku): panchang.js.
const RAD = Math.PI / 180;
const mod = (x, m = 360) => ((x % m) + m) % m;
const DAY = 864e5;
const HOUR = 36e5;
const IST = 19800e3;

/** One star of the moon's way, in degrees. */
export const STAR_ARC = 360 / 27;
export const TAMIL_MONTHS = ['Chithirai', 'Vaikasi', 'Aani', 'Aadi', 'Aavani', 'Purattasi', 'Aippasi', 'Karthigai', 'Margazhi', 'Thai', 'Maasi', 'Panguni'];
const EVENING = [21.3, 22.2, 22.7, 22.9, 22.8, 22.4, 21.4, 20.8, 20.4, 20.5, 20.5, 20.7];

// ---- the old sun table
const YEAR = 365 + 279457 / 1080000;
const START = -1132959 - 1955880000 * YEAR;
const ANOMALY = 1577917828000 / (4320000000 - 387);
const meanPos = (t, period) => 360 * mod((t - START) / period, 1);
/** Which of the 12 signs the sun is in, for an Indian clock time (ms as if UTC). */
function signAt(ist) {
    const t = (ist - (82.5 - 75.7683) * 4 * 6e4) / DAY + 719163; // the table's own place is Ujjain
    const mean = meanPos(t, YEAR);
    const off = Math.sin(meanPos(t, ANOMALY) * RAD);
    const c = (Math.abs(off) / 42) * (14 / 360);
    return Math.floor(mod(mean - Math.asin(off * (14 / 360 - c)) / RAD) / 30);
}

const ymd = (ms) => new Date(ms).toISOString().slice(0, 10);
const msOf = (day) => Date.parse(`${day}T00:00:00Z`);
const starts = new Map(); // year → [{ day, month }]
/** First days of the Tamil months that begin in this English year. */
export function monthStarts(year) {
    if (starts.has(year)) return starts.get(year);
    const out = [];
    // One change in each English month, between the 12th and the 19th.
    for (let m = 0; m < 12; m++) {
        let a = Date.UTC(year, m, 11);
        let b = Date.UTC(year, m, 21);
        const before = signAt(a);
        while (b - a > 6e4) { const mid = (a + b) / 2; if (signAt(mid) === before) a = mid; else b = mid; }
        const month = signAt(b);
        const hour = (b - Date.UTC(year, m, new Date(b).getUTCDate())) / HOUR;
        out.push({ day: ymd(b + (hour >= EVENING[month] ? DAY : 0)), month });
    }
    starts.set(year, out);
    return out;
}

/** '2027-01-18' → { month: 'Thai', day: 4 }; null when it is not a day. */
export function tamilDate(day) {
    const at = msOf(day);
    if (!Number.isFinite(at)) return null;
    const y = new Date(at).getUTCFullYear();
    const s = [...monthStarts(y - 1).slice(-1), ...monthStarts(y)].filter((x) => x.day <= day).pop();
    return { month: TAMIL_MONTHS[s.month], day: Math.round((at - msOf(s.day)) / DAY) + 1 };
}
export const tamilText = (day) => { const t = tamilDate(day); return t ? `${t.month} ${t.day}` : ''; };
/** Under the name of an English month: "Margazhi, Thai from 15 Jan". */
export function tamilMonthLine(month) {
    const [y, m] = month.split('-').map(Number);
    const s = monthStarts(y)[m - 1];
    const was = tamilDate(`${month}-01`);
    const mon = new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' });
    return `${was.month}, ${TAMIL_MONTHS[s.month]} from ${Number(s.day.slice(8))} ${mon}`;
}

// ---- the moon's day: today's astronomy (Meeus, a few terms: right to a minute or two)
const centuries = (ms) => (ms / DAY + 2440587.5 - 2451545 + 0.0008) / 36525;
export function sunLon(ms) {
    const T = centuries(ms);
    const M = (357.52911 + 35999.05029 * T) * RAD;
    return mod(280.46646 + 36000.76983 * T + 0.0003032 * T * T + (1.914602 - 0.004817 * T) * Math.sin(M) + 0.019993 * Math.sin(2 * M) + 0.000289 * Math.sin(3 * M) - 0.00569);
}
export function moonLon(ms) {
    const T = centuries(ms);
    const D = (297.8501921 + 445267.1114034 * T) * RAD;
    const M = (357.5291092 + 35999.0502909 * T) * RAD;
    const m = (134.9633964 + 477198.8675055 * T) * RAD;
    const F = (93.272095 + 483202.0175233 * T) * RAD;
    const s = Math.sin;
    return mod(218.3164477 + 481267.88123421 * T + 6.288774 * s(m) + 1.274027 * s(2 * D - m) + 0.658314 * s(2 * D) + 0.213618 * s(2 * m)
        - 0.185116 * s(M) - 0.114332 * s(2 * F) + 0.058793 * s(2 * D - 2 * m) + 0.057066 * s(2 * D - M - m) + 0.053322 * s(2 * D + m)
        + 0.045758 * s(2 * D - M) - 0.040923 * s(M - m) - 0.03472 * s(D) - 0.030383 * s(M + m) + 0.015327 * s(2 * D - 2 * F)
        - 0.012528 * s(m + 2 * F) + 0.01098 * s(m - 2 * F) + 0.010675 * s(4 * D - m) + 0.010034 * s(3 * m) + 0.008548 * s(4 * D - 2 * m)
        - 0.007888 * s(2 * D + M - m) - 0.006766 * s(2 * D + M) - 0.005163 * s(D - m) + 0.004987 * s(D + M) + 0.004036 * s(2 * D - M + m));
}
/** 0 to 14 in each half of the moon's month; 7 = Ashtami, 8 = Navami. */
const moonDay = (ms) => Math.floor(mod(moonLon(ms) - sunLon(ms)) / 12) % 15;
const NAMES = { 7: 'Ashtami', 8: 'Navami' };
export const clock = (ms) => { const d = new Date(ms + IST); const h = d.getUTCHours(); return `${h % 12 || 12}:${String(d.getUTCMinutes()).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };
const moonMemo = new Map();
/**
 * Ashtami / Navami on a day: { name, text }.
 *   name = what the calendar cell says ('' when neither holds at sunrise)
 *   text = "Ashtami till 1:45 PM, then Navami" ('' on every other day)
 */
export function moonOf(day) {
    if (moonMemo.has(day)) return moonMemo.get(day);
    const rise = msOf(day) - IST + 6.3 * HOUR;
    const night = msOf(day) - IST + 21 * HOUR;
    const parts = [{ k: moonDay(rise), from: null }];
    // A change in the moon's day between sunrise and 9 at night (never more than two).
    for (let t = rise; t < night; t += HOUR) {
        const end = Math.min(t + HOUR, night);
        if (moonDay(t) === moonDay(end)) continue;
        let a = t; let b = end;
        while (b - a > 3e4) { const mid = (a + b) / 2; if (moonDay(mid) === moonDay(t)) a = mid; else b = mid; }
        parts.push({ k: moonDay(end), from: b });
    }
    const said = [];
    parts.forEach((p, i) => {
        const name = NAMES[p.k];
        if (!name) return;
        const till = parts[i + 1]?.from;
        if (said.length) said.push(`then ${name}`);
        else said.push(`${name}${p.from ? ` from ${clock(p.from)}` : ''}${till ? ` till ${clock(till)}` : ''}`);
    });
    const out = { name: NAMES[parts[0].k] || '', text: said.join(', ') };
    if (moonMemo.size > 800) moonMemo.clear();
    moonMemo.set(day, out);
    return out;
}

const RAHU = ['4:30 to 6:00 PM', '7:30 to 9:00 AM', '3:00 to 4:30 PM', '12:00 to 1:30 PM', '1:30 to 3:00 PM', '10:30 AM to 12:00 PM', '9:00 to 10:30 AM'];
export const rahuKalam = (day) => RAHU[new Date(msOf(day)).getUTCDay()] || '';
