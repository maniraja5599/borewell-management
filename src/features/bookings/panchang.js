// The full day of the Tamil daily calendar (owner's pick A, 26 Dec 2026): good times, times to leave out, tithi, star, Keel Nokku.
// Pure maths, no list to keep up to date and no signal needed.
//   Fixed for each weekday: Nalla Neram, the Gowri table (8 parts of 1½ hours from 6 AM), Rahu Kalam, Yamagandam, Kuligai, Soolam.
//   From the moon: tithi, star, Chandrashtamam, Keel Nokku, Amavasai and Pournami.
import { STAR_ARC, clock, moonLon, monthStarts, sunLon, tamilDate } from './tamilDate.js';

const RAD = Math.PI / 180;
const mod = (x, m = 360) => ((x % m) + m) % m;
const MIN = 6e4;
const HOUR = 36e5;
const DAY = 864e5;
const zero = (day) => Date.parse(`${day}T00:00:00Z`) - 19800e3; // midnight in India
const wd = (day) => new Date(`${day}T00:00:00Z`).getUTCDay();
const plus = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);

// ---- by weekday, Sunday first
const NALLA = [[7.75, 15.25], [6.25, 16.75], [7.75, 16.75], [9.25, 16.75], [10.75, 12.25], [9.25, 16.75], [7.75, 16.75]];
const GOWRI = ['Uthi Amirtham Rogam Laabam Dhanam Sugam Soram Visham', 'Amirtham Visham Rogam Laabam Dhanam Sugam Soram Uthi', 'Rogam Laabam Dhanam Sugam Soram Uthi Visham Amirtham',
    'Laabam Dhanam Sugam Soram Visham Uthi Amirtham Rogam', 'Dhanam Sugam Soram Uthi Amirtham Visham Rogam Laabam', 'Sugam Soram Uthi Visham Amirtham Rogam Laabam Dhanam', 'Soram Uthi Visham Amirtham Rogam Laabam Dhanam Sugam'].map((x) => x.split(' '));
const BAD = ['Rogam', 'Soram', 'Visham'];
const RAHU = [7, 1, 6, 4, 5, 3, 2]; // which of the 8 parts
const YAMA = [4, 3, 2, 1, 0, 6, 5];
const KULI = [6, 5, 4, 3, 2, 1, 0];
const SOOLAM = [['West', 'jaggery'], ['East', 'curd'], ['North', 'milk'], ['North', 'milk'], ['South', 'oil'], ['West', 'jaggery'], ['East', 'curd']];

const hm = (h) => `${Math.floor(h) % 12 || 12}:${String(Math.round((h % 1) * 60)).padStart(2, '0')}`;
const half = (h) => (h < 12 ? 'AM' : 'PM');
/** 7.5, 9 → "7:30 to 9:00 AM"; 10.5, 12 → "10:30 AM to 12:00 PM". */
export const span = (a, b) => (half(a) === half(b) ? `${hm(a)} to ${hm(b)} ${half(b)}` : `${hm(a)} ${half(a)} to ${hm(b)} ${half(b)}`);
const part = (i) => span(6 + i * 1.5, 7.5 + i * 1.5);
/** The good Gowri parts without Rahu Kalam and Yamagandam; two in a row are one time. */
function gowri(w) {
    const out = [];
    GOWRI[w].forEach((name, i) => {
        if (BAD.includes(name) || i === RAHU[w] || i === YAMA[w]) return;
        const a = 6 + i * 1.5;
        if (out.length && out.at(-1)[1] === a) out.at(-1)[1] = a + 1.5; else out.push([a, a + 1.5]);
    });
    return out.map(([a, b]) => span(a, b));
}
/** { nalla, gowri, rahu, yama, kuli, soolam: [side, remedy] }: the same on every Monday. */
export function dayTimes(day) {
    const w = wd(day);
    return { nalla: NALLA[w].map((h) => span(h, h + 1)), gowri: gowri(w), rahu: part(RAHU[w]), yama: part(YAMA[w]), kuli: part(KULI[w]), soolam: SOOLAM[w] };
}

// ---- by the moon
export const STARS = ['Aswini', 'Bharani', 'Karthigai', 'Rohini', 'Mirugaseeridam', 'Thiruvathirai', 'Punarpoosam', 'Poosam', 'Ayilyam', 'Magam', 'Pooram', 'Uthiram', 'Hastham', 'Chithirai', 'Swathi', 'Visakam', 'Anusham', 'Kettai',
    'Moolam', 'Pooradam', 'Uthiradam', 'Thiruvonam', 'Avittam', 'Sadhayam', 'Poorattathi', 'Uthirattathi', 'Revathi'];
const TITHI = ['Prathamai', 'Dwitiyai', 'Tritiyai', 'Chaturthi', 'Panchami', 'Sashti', 'Saptami', 'Ashtami', 'Navami', 'Dasami', 'Ekadasi', 'Dwadasi', 'Trayodasi', 'Chaturdasi'];
const KEEL = [1, 2, 8, 9, 10, 15, 18, 19, 24]; // the stars that look down: for wells and bores
const MEL = [3, 5, 7, 11, 20, 21, 22, 23, 25]; // the stars that look up: for buildings
/** 0 to 29: 14 = Pournami, 29 = Amavasai. */
export const tithiAt = (ms) => Math.floor(mod(moonLon(ms) - sunLon(ms)) / 12);
/** Against the stars (Lahiri), as every Tamil calendar counts. */
const sidereal = (lon, ms) => mod(lon - (23.85305 + 1.39697 * (ms / DAY + 2440587.5 - 2451545) / 36525));
const starAt = (ms) => Math.floor(sidereal(moonLon(ms), ms) / STAR_ARC);
const tithiName = (k) => (k === 14 ? 'Pournami' : k === 29 ? 'Amavasai' : TITHI[k % 15]);

/** What holds from a to b: [{ k, from, till }], to the minute. */
function partsOf(at, a, b) {
    const out = [{ k: at(a), from: a, till: b }];
    for (let t = a; t < b; t += HOUR) {
        const e = Math.min(t + HOUR, b);
        if (at(e) === at(t)) continue;
        let x = t; let y = e;
        while (y - x > MIN / 2) { const mid = (x + y) / 2; if (at(mid) === at(t)) x = mid; else y = mid; }
        out.at(-1).till = y;
        out.push({ k: at(e), from: y, till: b });
    }
    return out;
}
const when = (ms, day) => `${clock(ms)}${ms >= zero(day) + DAY ? ' next day' : ''}`;
/** { name, more }: "Dasami", "till 10:27 AM, then Ekadasi". */
function line(parts, name, day) {
    const rest = parts.slice(1).map((p) => name(p.k));
    return { name: name(parts[0].k), more: rest.length ? `till ${when(parts[0].till, day)}, then ${rest.join(', then ')}` : 'all day' };
}

/** Sunrise and sunset in the middle of Tamil Nadu (Trichy); other places differ by a few minutes. */
export function sunTimes(day) {
    const noon = zero(day) + 12 * HOUR;
    const L = sunLon(noon) * RAD;
    const eps = 23.436 * RAD;
    const dec = Math.asin(Math.sin(eps) * Math.sin(L));
    const T = (noon / DAY + 2440587.5 - 2451545) / 36525;
    const ra = Math.atan2(Math.cos(eps) * Math.sin(L), Math.cos(L)) / RAD;
    const eot = mod(280.46646 + 36000.76983 * T - ra + 180) - 180; // degrees
    const lat = 10.8 * RAD;
    const arc = Math.acos((Math.sin(-0.833 * RAD) - Math.sin(lat) * Math.sin(dec)) / (Math.cos(lat) * Math.cos(dec))) / RAD;
    const mid = noon + (82.5 - 78.7 - eot) * 4 * MIN;
    return { rise: mid - arc * 4 * MIN, set: mid + arc * 4 * MIN };
}
const riseOf = (day) => zero(day) + 6.3 * HOUR; // as for Ashtami / Navami

/** 'new', 'full' or '': the first day it holds at sunrise, or the day it passes between two sunrises. */
export function moonSign(day) {
    const now = tithiAt(riseOf(day)); const next = tithiAt(riseOf(plus(day, 1))); const was = tithiAt(riseOf(plus(day, -1)));
    for (const [k, name] of [[14, 'full'], [29, 'new']]) {
        if ((now === k && was !== k) || (now === k - 1 && next === mod(k + 1, 30))) return name;
    }
    return '';
}

/** { text } on a day these stars hold before 6 in the evening, else null. */
function lookOf(day, stars, good) {
    const rise = riseOf(day); const end = zero(day) + DAY;
    let from = 0; let till = 0;
    for (const p of partsOf(starAt, rise, end)) {
        if (!stars.includes(p.k)) continue;
        if (!from) { from = p.from; till = p.till; } else if (p.from === till) till = p.till;
    }
    if (!from || from > zero(day) + 18 * HOUR) return null;
    const t = [from > rise ? `from ${clock(from)}` : '', till < end ? `till ${clock(till)}` : ''].filter(Boolean).join(' ');
    return { text: `${good}, ${t || 'all day'}` };
}
/** Keel Nokku (looks down) and Mel Nokku (looks up). A day can have both, one after the other. */
export const keelOf = (day) => lookOf(day, KEEL, 'Good for a new bore');
export const melOf = (day) => lookOf(day, MEL, 'Good for building work');

const YEARS = ['Prabhava', 'Vibhava', 'Sukla', 'Pramodhootha', 'Prajorpathi', 'Aangirasa', 'Srimukha', 'Bhava', 'Yuva', 'Thaathu', 'Eesvara', 'Vehudhanya', 'Pramathi', 'Vikrama', 'Vishu', 'Chitrabhanu', 'Subhanu', 'Dharana', 'Parthiba', 'Viya',
    'Sarvajith', 'Sarvadhari', 'Virodhi', 'Vikruthi', 'Kara', 'Nandhana', 'Vijaya', 'Jaya', 'Manmatha', 'Dhunmuki', 'Hevilambi', 'Vilambi', 'Vikari', 'Sarvari', 'Plava', 'Subhakrith', 'Sobhakrith', 'Krodhi', 'Visvavasu', 'Parabhava',
    'Plavanga', 'Keelaka', 'Saumya', 'Sadharana', 'Virodhikrith', 'Paridhavi', 'Pramadhicha', 'Anandha', 'Rakshasa', 'Nala', 'Pingala', 'Kalayukthi', 'Siddharthi', 'Raudhri', 'Dhunmathi', 'Dhundubhi', 'Rudhrodhgari', 'Rakthakshi', 'Krodhana', 'Akshaya'];
export function tamilYear(day) {
    const y = Number(day.slice(0, 4));
    const first = monthStarts(y).find((x) => x.month === 0).day;
    return YEARS[mod((day >= first ? y : y - 1) - 1987, 60)];
}

/** Everything of one day. */
export function dayFacts(day) {
    const rise = riseOf(day);
    const star = partsOf(starAt, rise, rise + DAY);
    const sun = sunTimes(day);
    return { ...dayTimes(day), tithi: line(partsOf(tithiAt, rise, rise + DAY), tithiName, day), star: line(star, (k) => STARS[k], day), chandra: STARS[mod(star[0].k - 16, 27)], keel: keelOf(day), mel: melOf(day),
        rise: clock(sun.rise), set: clock(sun.set), year: tamilYear(day) };
}

// ---- festivals: the ones with a fixed day, and two the moon decides. Ayudha Pooja, Ramzan and Bakrid are not here: no rule
// gives the day people really keep, and a wrong day is worse than none.
const FIXED = { '01-01': ['f-newyear', 'New Year'], '01-26': ['f-flag', 'Republic Day'], '05-01': ['f-mayday', 'May Day'], '08-15': ['f-flag', 'Independence Day'], '12-25': ['f-christmas', 'Christmas'] };
const signAt = (ms) => Math.floor(sidereal(sunLon(ms), ms) / 30);
/** The new moon near ms + days: the moon gains about 12.19 degrees a day on the sun. */
function newMoon(ms, dir) {
    let t = ms;
    let gap = mod(moonLon(t) - sunLon(t));
    t += (dir > 0 ? 360 - gap : -gap) / 12.1908 * DAY;
    for (let i = 0; i < 5; i++) { gap = mod(moonLon(t) - sunLon(t) + 180) - 180; t -= gap / 12.1908 * DAY; }
    return t;
}
const MOON = [ // the sun's sign when the moon's month ends, the tithi, the hour it must hold, picture, name
    [5, 3, 13.3, 'f-ganesh', 'Vinayagar Chaturthi'], [6, 28, 5, 'f-deepavali', 'Deepavali']];
/** [picture, name] or null. */
export function festivalOf(day) {
    const t = tamilDate(day);
    if (!t) return null;
    if (t.day === 1 && t.month === 'Thai') return ['f-pongal', 'Pongal'];
    if (t.day === 1 && t.month === 'Chithirai') return ['f-lamp', 'Tamil New Year'];
    const near = Number(day.slice(5, 7));
    if (near >= 8 && near <= 11) for (const [sign, k, h, pic, name] of MOON) {
        const ms = zero(day) + h * HOUR;
        const was = tithiAt(ms - DAY); const now = tithiAt(ms);
        if (!(now === k && was !== k) && !(now === k + 1 && was === k - 1)) continue; // the second: a short one, between the two
        const end = signAt(newMoon(ms, 1));
        if (end === sign && signAt(newMoon(ms, -1)) !== sign) return [pic, name]; // not in the extra month
    }
    return FIXED[day.slice(5)] || null;
}
