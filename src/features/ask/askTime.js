// Ask DrillRig: the days a sentence is about (pure, tests/askMath.test.js). "last 3 months", "dec 1 to 15", "since november",
// "on Monday", "this financial year", "2 months ago", and two times to compare ("this month against last month").
//   span = { k: 'day' | 'month' | 'year' | 'span' | 'all', from, to, label: { en, tl, ta }, dates }
const pad = (n) => String(n).padStart(2, '0');
const iso = (d) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const at = (day) => new Date(`${day}T00:00:00Z`);
export const plusDays = (day, n) => { const d = at(day); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
export const plusMonths = (month, n) => { const [y, m] = month.split('-').map(Number); return iso(new Date(Date.UTC(y, m - 1 + n, 1))).slice(0, 7); };
export const monthEnd = (month) => plusDays(`${plusMonths(month, 1)}-01`, -1);
export const daysBetween = (a, b) => Math.round((at(b) - at(a)) / 864e5);
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEK = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const dayName = (day) => `${Number(day.slice(8))} ${MON[Number(day.slice(5, 7)) - 1]}`;
/** "1 Oct to 29 Dec"; the year is said when the two days are not in one year. */
export const datesText = (from, to) => { const y = from.slice(0, 4) !== to.slice(0, 4); const one = (d) => `${dayName(d)}${y ? ` ${d.slice(0, 4)}` : ''}`; return from === to ? dayName(from) : `${one(from)} to ${one(to)}`; };
const span = (k, from, to, en, tl = en, ta = tl) => ({ k, from, to, label: { en, tl, ta } });
export const dayPeriod = (day, today) => (day === today ? span('day', day, day, 'today', 'innaiku', 'இன்னைக்கு') : day === plusDays(today, -1) ? span('day', day, day, 'yesterday', 'nethu', 'நேத்து') : day === plusDays(today, 1) ? span('day', day, day, 'tomorrow', 'naalaiku', 'நாளைக்கு') : span('day', day, day, `on ${dayName(day)}`, dayName(day)));
export const monthPeriod = (month, today) => (month === today.slice(0, 7) ? span('month', `${month}-01`, monthEnd(month), 'this month', 'intha maasam', 'இந்த மாசம்') : month === plusMonths(today.slice(0, 7), -1) ? span('month', `${month}-01`, monthEnd(month), 'last month', 'pona maasam', 'போன மாசம்')
    : span('month', `${month}-01`, monthEnd(month), `in ${MON[Number(month.slice(5)) - 1]} ${month.slice(0, 4)}`, `${MON[Number(month.slice(5)) - 1]} ${month.slice(0, 4)}`));
/** From one day to another, both counted. */
export function rangePeriod(from, to, today) {
    const [a, b] = from <= to ? [from, to] : [to, from];
    if (a === b) return dayPeriod(a, today);
    if (a.endsWith('-01') && b === monthEnd(a.slice(0, 7))) return monthPeriod(a.slice(0, 7), today);
    const t = datesText(a, b);
    return { ...span('span', a, b, `from ${t}`, t), dates: t };
}
export const allTime = (today) => span('all', '2000-01-01', today, 'till now', 'ithuvaraikum', 'இதுவரைக்கும்');
const week = (mon, en, tl, ta) => span('span', mon, plusDays(mon, 6), en, tl, ta);
const monday = (day) => plusDays(day, -((at(day).getUTCDay() + 6) % 7));
const fyStart = (day) => `${Number(day.slice(0, 4)) - (day.slice(5) < '04-01' ? 1 : 0)}-04-01`;

/** The time of the same length just before: last month for this month, the day before for a day. */
export function before(p, today) {
    if (p.k === 'day') return dayPeriod(plusDays(p.from, -1), today);
    if (p.k === 'month') return monthPeriod(plusMonths(p.from.slice(0, 7), -1), today);
    if (p.k === 'year' || /^\d{4}-04-01$/.test(p.from) && p.to.endsWith('-03-31')) return { ...p, label: p.from.slice(0, 4) === today.slice(0, 4) || p.to > today ? { en: 'last year', tl: 'pona varusham', ta: 'போன வருஷம்' } : { en: 'the year before', tl: 'adhuku munnadi varusham', ta: 'அதுக்கு முந்தின வருஷம்' }, from: `${Number(p.from.slice(0, 4)) - 1}${p.from.slice(4)}`, to: `${Number(p.to.slice(0, 4)) - 1}${p.to.slice(4)}` };
    if (p.k === 'all') return null;
    const n = daysBetween(p.from, p.to) + 1;
    if (n === 7 && at(p.from).getUTCDay() === 1) { const mon = plusDays(p.from, -7); return mon === plusDays(monday(today), -7) ? week(mon, 'last week', 'pona vaaram', 'போன வாரம்') : week(mon, 'the week before', 'adhuku munnadi vaaram', 'அதுக்கு முந்தின வாரம்'); }
    if (p.months) { const m = p.from.slice(0, 7); return rangePeriod(`${plusMonths(m, -p.months)}-01`, plusDays(p.from, -1), today); }
    return rangePeriod(plusDays(p.from, -n), plusDays(p.from, -1), today);
}
/**
 * Two times side by side are only fair when both are the same length: a month that still runs is held against the same days
 * of the other one. → { a, b, cut } (cut: true when they were shortened)
 */
export function fair(a, b, today) {
    if (!b || a.from > today || a.to <= today || a.to === a.from) return { a, b, cut: false };
    const n = daysBetween(a.from, today);
    const to = plusDays(b.from, n) < b.to ? plusDays(b.from, n) : b.to;
    return { a: { ...a, to: today }, b: { ...b, to }, cut: to !== b.to };
}

/** A day without its year: the nearest one, not more than three months ahead. */
function nearDay(m, d, today, y = '') {
    const make = (year) => iso(new Date(Date.UTC(year, m - 1, d)));
    if (y) return make(Number(String(y).length === 2 ? `20${y}` : y));
    const now = Number(today.slice(0, 4));
    const list = [now + 1, now, now - 1].map(make);
    return list.find((x) => x <= plusDays(today, 92)) || list[1];
}
const UNIT = { p_days: 92, p_week: 52, p_month: 36, p_year: 5 };
const NEAR = 2; // words between a time and its "since" / "ago"

/**
 * toks = askMath.tokens, marks[i] = { idea, n } of the word there. → { period, vs, up } or nulls.
 * vs = the other time of a comparison. up = the coming day when a weekday is meant ("Monday": the last one, for bookings the next).
 */
export function timesIn(toks, marks, today, used = new Set(), { cmp = false, count = {}, rigs = 0 } = {}) {
    const id = (i) => marks[i]?.idea || '';
    const digits = (i) => (/^\d{1,4}$/.test(toks[i]?.s || '') && !used.has(i) ? Number(toks[i].s) : 0);
    const num = (i) => digits(i) || (UNIT[id(i + 1)] && !/^(naal|naall|நாள்)$/i.test(toks[i]?.raw || '') ? count[toks[i]?.s] || 0 : 0);
    const dd = (i) => { const n = digits(i); return n >= 1 && n <= 31 && !(id(i - 1) === 'rig' && n <= rigs && !/^n\d$/.test(id(i - 2))) ? n : 0; }; // "rig 2 october" is not the 2nd
    const some = (from, to, k) => { for (let j = from; j <= to; j++) if (id(j) === k) return j; return -1; };
    const take = (...l) => l.forEach((i) => used.add(i));
    const out = [];
    const put = (sp, i0, i1, more = {}) => out.push({ sp, i0, i1, ...more });
    const day0 = at(today).getUTCDay(); const thisMonth = today.slice(0, 7);
    for (let i = 0; i < toks.length; i++) {
        const k = id(i); const end = i + (marks[i]?.n || 1) - 1;
        const x = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?$/.exec(toks[i].raw);
        if (x && Number(x[2]) <= 12 && Number(x[1]) <= 31 && Number(x[1]) && Number(x[2])) { take(i); put(dayPeriod(nearDay(Number(x[2]), Number(x[1]), today, x[3]), today), i, i); continue; }
        if (/^m\d\d$/.test(k)) {
            const m = Number(k.slice(1)); const yearAt = [end + 1, end + 2, i - 1].find((j) => /^20\d\d$/.test(toks[j]?.s || '')); const y = yearAt === undefined ? '' : toks[yearAt].s;
            if (y) take(yearAt);
            if (dd(i - 1)) { // 15 dec; 1 to 15 dec
                const d = dd(i - 1); take(i - 1);
                const b = nearDay(m, d, today, y);
                if (id(i - 2) === 'p_to' && dd(i - 3)) { take(i - 3); put(rangePeriod(`${b.slice(0, 8)}${pad(dd2(toks, i - 3))}`, b, today), i - 3, end, { closed: true }); } else put(dayPeriod(b, today), i - 1, end);
            } else if (dd(end + 1)) { // dec 15; dec 1 to 15
                const d = dd(end + 1); take(end + 1); const a = nearDay(m, d, today, y);
                if (id(end + 2) === 'p_to' && dd(end + 3) && !/^m\d\d$/.test(id(end + 4))) { const b = dd(end + 3); take(end + 3); put(rangePeriod(a, `${a.slice(0, 8)}${pad(b)}`, today), i, end + 3, { closed: true }); } else put(dayPeriod(a, today), i, end + 1);
            } else put(monthPeriod(`${y || (m > Number(today.slice(5, 7)) ? Number(today.slice(0, 4)) - 1 : today.slice(0, 4))}-${pad(m)}`, today), i, end);
            continue;
        }
        if (k === 'p_before2') put(dayPeriod(plusDays(today, -2), today), i, end);
        else if (k === 'p_after') put(dayPeriod(plusDays(today, 2), today), i, end);
        else if (k === 'p_tom') put(dayPeriod(plusDays(today, 1), today), i, end);
        else if (k === 'p_yest') put(dayPeriod(plusDays(today, -1), today), i, end);
        else if (k === 'p_today') put(dayPeriod(today, today), i, end);
        else if (k === 'p_all') put(allTime(today), i, end);
        else if (k === 'p_fy') {
            const s = fyStart(today); const last = some(i - NEAR, i - 1, 'p_last') >= 0; const a = last ? `${Number(s.slice(0, 4)) - 1}-04-01` : s;
            const sp = span('span', a, `${Number(a.slice(0, 4)) + 1}-03-31`, last ? 'last financial year' : 'this financial year', last ? 'pona financial year' : 'intha financial year', last ? 'போன நிதி ஆண்டு' : 'இந்த நிதி ஆண்டு');
            put({ ...sp, dates: datesText(sp.from, sp.to < today ? sp.to : today) }, i, end);
        } else if (/^wd\d$/.test(k)) {
            const w = Number(k.slice(2)); const back = plusDays(today, -((day0 - w + 7) % 7)); const up = plusDays(today, (w - day0 + 7) % 7);
            const name = (d) => ({ ...dayPeriod(d, today), ...(Math.abs(daysBetween(d, today)) > 1 ? { label: { en: `on ${WEEK[w]}, ${dayName(d)}`, tl: `${WEEK[w]} (${dayName(d)})`, ta: `${WEEK[w]} (${dayName(d)})` } } : {}) });
            const last = some(i - 1, i - 1, 'p_last') >= 0 && back === today ? plusDays(back, -7) : back;
            put(some(i - 1, i - 1, 'p_next') >= 0 ? name(up) : name(last), i, end, { up: name(up) });
        } else if (UNIT[k]) {
            const n = num(i - 1);
            if (n > 0 && n <= UNIT[k]) {
                take(i - 1);
                const ago = some(end + 1, end + NEAR, 'p_ago'); const next = some(i - 1 - NEAR, i - 2, 'p_next') >= 0;
                if (ago >= 0) put(k === 'p_days' ? dayPeriod(plusDays(today, -n), today) : k === 'p_week' ? week(plusDays(monday(today), -7 * n), `${n} weeks ago`, `${n} vaaram munnadi`, `${n} வாரம் முன்னாடி`) : monthPeriod(plusMonths(thisMonth, k === 'p_year' ? -12 * n : -n), today), i - 1, ago);
                else {
                    const word = { p_days: ['days', 'naal', 'நாள்'], p_week: ['weeks', 'vaaram', 'வாரம்'], p_month: ['months', 'maasam', 'மாசம்'], p_year: ['years', 'varusham', 'வருஷம்'] }[k];
                    const far = k === 'p_days' ? n - 1 : k === 'p_week' ? n * 7 - 1 : 0;
                    const months = k === 'p_month' ? n : k === 'p_year' ? n * 12 : 0;
                    const [a, b] = next ? [today, months ? monthEnd(plusMonths(thisMonth, months - 1)) : plusDays(today, far)] : [months ? `${plusMonths(thisMonth, 1 - months)}-01` : plusDays(today, -far), today];
                    const one = n === 1 ? word[0].slice(0, -1) : word[0];
                    put({ ...(next ? span('span', a, b, `in the next ${n} ${one}`, `adutha ${n} ${word[1]}`, `அடுத்த ${n} ${word[2]}`) : span('span', a, b, `in the last ${n} ${one}`, `kadaisi ${n} ${word[1]}`, `கடைசி ${n} ${word[2]}`)), dates: datesText(a, b), ...(months ? { months } : {}) }, i - 1, end);
                }
            } else if (k !== 'p_days') {
                const m = ['p_last', 'p_next', 'p_this'].map((w) => some(i - NEAR, i - 1, w)).reduce((best, j, w) => (j > best[0] ? [j, w] : best), [-1, 2])[1];
                const mon = monday(today); const y = Number(today.slice(0, 4));
                put(k === 'p_week' ? [() => week(plusDays(mon, -7), 'last week', 'pona vaaram', 'போன வாரம்'), () => week(plusDays(mon, 7), 'next week', 'adutha vaaram', 'அடுத்த வாரம்'), () => week(mon, 'this week', 'intha vaaram', 'இந்த வாரம்')][m]()
                    : k === 'p_month' ? [() => monthPeriod(plusMonths(thisMonth, -1), today), () => ({ ...monthPeriod(plusMonths(thisMonth, 1), today), label: { en: 'next month', tl: 'adutha maasam', ta: 'அடுத்த மாசம்' } }), () => monthPeriod(thisMonth, today)][m]()
                        : m === 0 ? span('year', `${y - 1}-01-01`, `${y - 1}-12-31`, 'last year', 'pona varusham', 'போன வருஷம்') : span('year', `${y}-01-01`, `${y}-12-31`, 'this year', 'intha varusham', 'இந்த வருஷம்'), i, end);
            }
        }
    }
    if (!out.length) return { period: null, vs: null, up: null };
    const [a, b] = out;
    if (b && !cmp) {
        const joined = some(a.i1 + 1, b.i0 - 1, 'p_to') >= 0 || some(a.i1 + 1, b.i0 - 1, 'p_since') >= 0 || some(a.i0 - 1, a.i0 - 1, 'p_since') >= 0 || (a.i0 > 0 && some(a.i1 + 1, b.i0 - 1, 'n1') >= 0) || some(b.i1 + 1, b.i1 + NEAR, 'p_to') >= 0;
        if (joined) return { period: rangePeriod(a.sp.from, b.sp.to > today && b.sp.k !== 'day' ? today : b.sp.to, today), vs: null, up: null };
    }
    if (b && cmp && a.sp.from !== b.sp.from) { const [now, then] = a.sp.from > b.sp.from ? [a, b] : [b, a]; return { period: now.sp, vs: then.sp, up: null }; }
    const since = some(a.i0 - 1, a.i0 - 1, 'p_since') >= 0 || some(a.i1 + 1, a.i1 + NEAR, 'p_since') >= 0;
    if (since && !a.closed && a.sp.from < today && a.sp.k !== 'all') { const t = datesText(a.sp.from, today); return { period: { ...span('span', a.sp.from, today, `since ${dayName(a.sp.from)}`, `${dayName(a.sp.from)} mudhal`, `${dayName(a.sp.from)} முதல்`), dates: t }, vs: null, up: null }; }
    return { period: a.sp, vs: null, up: a.up || null };
}
const dd2 = (toks, i) => Number(toks[i].s);
