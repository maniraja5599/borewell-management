// The booking calendar (canvas boards 18H, 18I, 19, 19A): a month with a dot in each rig's colour, or a week with one line
// for each rig. The Tamil date, Rahu Kalam and Ashtami / Navami can be shown or hidden, on this phone only.
// Nalla Neram is not here: it has no fixed rule, it is copied from one printed calendar (owner's pick is open).
import { el, openSheet } from '../../ui/sheet.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { rigColor } from '../../ui/rigArt.js';
import { todayYmd } from '../workers/workersMath.js';
import { addDays, dayText, isOpen, monthGrid, moveMonth, nameOf, onDay, weekOf, weekday } from './bookingMath.js';
import { bookRigs, canBook, hasBillFor, readBookings, shownRig } from './bookingStore.js';
import { bookRow, card, rigName, rigPic, wide } from './bookingKit.js';
import { moonOf, rahuKalam, tamilDate, tamilMonthLine, tamilText } from './tamilDate.js';

const KEY = 'drillrig_calendar';
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** Until the person chooses: Tamil date is on for a company in Tamil Nadu or Puducherry, off for the others. */
function tamilHome(app) {
    const b = app?.brand || {};
    const place = [b.state, b.companyState, b.address, b.companyAddress, b.city].filter(Boolean).join(' ');
    return /tamil\s*nadu|puducherry|pondicherry/i.test(place) || /^3[34]/.test(String(b.gstNumber || b.gstin || '')) || (typeof navigator !== 'undefined' && (navigator.languages || []).some((l) => /^ta\b/i.test(l)));
}
export function readShow(app) {
    let s = null;
    try { s = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { /* damaged: the usual ones */ }
    return { tamil: typeof s?.tamil === 'boolean' ? s.tamil : tamilHome(app), rahu: s?.rahu !== false, moon: s?.moon !== false };
}
const writeShow = (s) => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* phone full: only not remembered */ } };

/** 19A: show or hide each one. */
export function openShow(app, onChange) {
    const sheet = openSheet({ title: 'Show in the calendar', sub: 'On this phone. Change it any time', ic: 'booking' });
    sheet.body.classList.add('bk');
    const draw = () => {
        const s = readShow(app);
        const row = (key, title, text, off = false) => el('button', { type: 'button', role: 'switch', 'aria-checked': String(s[key] && !off), disabled: off, 'data-key': key, class: `bk-sw${s[key] && !off ? ' is-on' : ''}`, onclick: () => { writeShow({ ...s, [key]: !s[key] }); draw(); onChange(); } }, [
            el('span', { class: 'bk-row-tx' }, [el('strong', { text: title }), el('small', { text })]), el('i')]);
        const t = todayYmd();
        sheet.body.replaceChildren(
            card([row('tamil', 'Tamil date', `${tamilText(t)} beside ${dayText(t).slice(4)}`), row('rahu', 'Rahu Kalam', 'The time to leave out', !s.tamil), row('moon', 'Ashtami, Navami', 'Written on the day', !s.tamil)], 'is-list'),
            wide('Done', () => sheet.close(), { cls: 'is-pri is-stay' })
        );
    };
    draw();
}

const dot = (rigId) => el('i', { class: `bk-dot${rigId ? ` c-${rigColor(rigId)}` : ' is-none'}` });
const arrow = (dir, label, onclick) => el('button', { type: 'button', class: 'bk-arrow', 'aria-label': label, onclick }, [icon(dir > 0 ? 'chevron-right' : 'chevron-left')]);
const words = (list) => (list.length ? `${list.length} booking${list.length === 1 ? '' : 's'}` : 'No booking');

/** Under the month: the chosen day, its good and bad times, and its bores. */
function dayPart(app, st, list, show, { open, book, multi }) {
    const day = st.day;
    const m = show.tamil && show.moon ? moonOf(day) : null;
    const can = canBook() && day >= todayYmd();
    return [
        show.tamil ? card([
            el('div', { class: 'bk-day-top' }, [el('strong', { text: `${dayText(day, todayYmd())}, ${tamilText(day)}` }), el('span', { text: words(list) })]),
            show.rahu || m?.text ? el('div', { class: 'bk-times' }, [
                show.rahu ? el('span', { class: 'is-bad' }, [el('small', { text: 'Rahu Kalam' }), el('strong', { text: rahuKalam(day) })]) : null,
                m?.text ? el('span', { class: 'is-moon' }, [el('small', { text: 'Moon' }), el('strong', { text: m.text })]) : null
            ]) : null
        ].filter(Boolean), 'is-day') : el('div', { class: 'bk-dayhead' }, [el('h3', { text: dayText(day, todayYmd()) }), el('span', { text: can ? 'Tap a day twice to book' : words(list) })]),
        list.length ? card(list.map((b) => bookRow(app, b, { onOpen: open, multi })), 'is-list') : null,
        can ? wide(`Book on ${dayText(day)}`, () => book({ date: day }), { cls: 'is-soft', id: 'bkBookDay' }) : list.length ? null : el('p', { class: 'bk-say', text: 'No bore on this day.' })
    ];
}

function monthPart(app, st, redraw, acts) {
    const today = todayYmd();
    const show = readShow(app);
    const rigs = bookRigs();
    const all = readBookings().filter((b) => !st.rig || (b.rigId || '') === st.rig);
    const by = new Map();
    for (const b of all) { if (b.status === 'cancelled' || !b.date) continue; if (!by.has(b.date)) by.set(b.date, []); by.get(b.date).push(b); }
    const go = (n) => { st.month = moveMonth(st.month, n); st.day = st.month === today.slice(0, 7) ? today : `${st.month}-01`; redraw(); };
    const cell = (d) => {
        if (!d) return el('span', { 'aria-hidden': 'true' });
        const list = by.get(d) || [];
        const t = show.tamil ? tamilDate(d) : null;
        const moon = show.tamil && show.moon ? moonOf(d).name : '';
        return el('button', {
            type: 'button', 'data-day': d, 'aria-pressed': String(d === st.day),
            class: `bk-cell${d === st.day ? ' is-on' : ''}${d === today ? ' is-today' : ''}${weekday(d) === 0 ? ' is-sun' : ''}`,
            'aria-label': [dayText(d), t ? `${t.month} ${t.day}` : '', moon, words(list)].filter(Boolean).join(', '),
            onclick: () => { if (st.day === d && d >= today && canBook()) { acts.book({ date: d }); return; } st.day = d; redraw(); }
        }, [
            el('span', { class: 'bk-num' }, [el('b', { text: String(Number(d.slice(8))) }), t ? el('small', { text: String(t.day) }) : null]),
            el('span', { class: 'bk-dots' }, list.slice(0, 4).map((b) => dot(shownRig(b)))),
            moon ? el('em', { text: moon }) : null
        ]);
    };
    const [y, m] = st.month.split('-').map(Number);
    return [
        card([
            el('div', { class: 'bk-mon' }, [arrow(-1, 'Month before', () => go(-1)), el('span', {}, [el('strong', { text: `${MONTHS[m - 1]} ${y}` }), show.tamil ? el('small', { text: tamilMonthLine(st.month) }) : null]), arrow(1, 'Next month', () => go(1))]),
            el('div', { class: `bk-grid${show.tamil ? ' is-tamil' : ''}` }, [
                ...['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((x) => el('span', { class: 'bk-wd', text: x })),
                ...monthGrid(st.month).flat().map(cell)
            ])
        ], 'is-cal'),
        rigs.length > 1 && !st.rig ? el('div', { class: 'bk-key' }, [...rigs.slice(0, 6).map((r) => el('span', {}, [dot(r.id), r.name])), rigs.length > 6 ? el('span', { text: `+ ${rigs.length - 6} more` }) : null, el('span', {}, [dot(''), 'No rig yet'])]) : null,
        ...dayPart(app, st, onDay(all, st.day), show, { ...acts, multi: rigs.length > 1 })
    ];
}

function weekPart(app, st, redraw, { open, book }) {
    const today = todayYmd();
    const days = weekOf(st.day);
    const all = readBookings().filter((b) => b.status !== 'cancelled' && b.date >= days[0] && b.date <= days[6]);
    const has = hasBillFor(app);
    const go = (n) => { st.day = addDays(st.day, n * 7); st.month = st.day.slice(0, 7); redraw(); };
    const short = (b) => nameOf(b).split(/\s+/)[0];
    const choose = (list, rigId, day) => { // two or more on one rig on one day
        const sheet = openSheet({ title: rigId ? rigName(rigId) : 'No rig yet', sub: `${dayText(day, today)}, ${words(list)}`, ic: 'booking' });
        sheet.body.classList.add('bk');
        sheet.body.replaceChildren(...[card(list.map((b) => bookRow(app, b, { onOpen: (x) => { sheet.close(); open(x); } })), 'is-list'), canBook() && day >= today ? wide('Book one more', () => { sheet.close(); book({ date: day, rigId }); }, { cls: 'is-soft' }) : null].filter(Boolean));
        paintIcons();
    };
    const line = (rigId, head) => el('div', { class: 'bk-wk' }, [head, ...days.map((d) => {
        const list = onDay(all, d, rigId);
        const free = !list.length;
        const may = canBook() && d >= today;
        const what = list.length > 1 ? `${short(list[0])} +${list.length - 1}` : free ? '' : short(list[0]);
        return el('button', { type: 'button', class: `bk-slot${d === today ? ' is-today' : ''}`, disabled: free && !may, 'data-rig': rigId, 'data-day': d,
            'aria-label': `${rigId ? rigName(rigId) : 'No rig yet'}, ${dayText(d)}, ${free ? 'free' : list.map(nameOf).join(', ')}`,
            onclick: () => (free ? book({ date: d, rigId }) : list.length > 1 ? choose(list, rigId, d) : open(list[0])) },
        [free ? el('span', { class: 'bk-plus', text: may ? '+' : '' }) : el('span', { class: `bk-name${rigId ? ` c-${rigColor(rigId)}` : ' is-none'}${isOpen(list[0], has) ? '' : ' is-done'}${short(list[0]).length > 6 ? ' is-long' : ''}`, text: what })]);
    })]);
    const wk = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const a = days[0]; const z = days[6];
    return [
        card([
            el('div', { class: 'bk-mon' }, [arrow(-1, 'Week before', () => go(-1)), el('span', {}, [el('strong', { text: `${a.slice(5, 7) === z.slice(5, 7) ? Number(a.slice(8)) : dayText(a).slice(4)} to ${dayText(z).slice(4)}` })]), arrow(1, 'Next week', () => go(1))]),
            el('div', { class: 'bk-wk is-head' }, [el('span'), ...days.map((d, i) => el('span', { class: d === today ? 'is-today' : i === 6 ? 'is-sun' : '' }, [wk[i], el('b', { text: String(Number(d.slice(8))) })]))]),
            line('', el('span', { class: 'bk-wk-rig is-none', text: 'No rig yet' })),
            ...bookRigs().filter((r) => !st.rig || r.id === st.rig).map((r) => line(r.id, el('span', { class: 'bk-wk-rig' }, [rigPic(r.id, 30), el('b', { text: r.name })])))
        ], 'is-cal'),
        el('p', { class: 'bk-say', text: canBook() ? 'Tap a name to open it. Tap + to book that rig on that day.' : 'Tap a name to open it.' })
    ];
}

/** The calendar half of the Bookings page. st = { mode, day, month, rig }. */
export function calendarPart(app, st, redraw, acts) {
    const many = bookRigs().length > 1;
    if (!many) st.mode = 'month';
    const show = readShow(app);
    const chip = (text, on, onclick, id) => el('button', { type: 'button', id, class: `bk-chip${on ? ' is-on' : ''}`, 'aria-pressed': String(on), text, onclick });
    return [
        el('div', { class: 'bk-chips' }, [
            many ? chip('Month', st.mode === 'month', () => { st.mode = 'month'; redraw(); }) : null,
            many ? chip('By rig', st.mode === 'rig', () => { st.mode = 'rig'; redraw(); }) : null,
            st.mode === 'month' ? chip('Tamil date', show.tamil, () => openShow(app, redraw), 'bkTamil') : null
        ].filter(Boolean)),
        ...(st.mode === 'rig' ? weekPart(app, st, redraw, acts) : monthPart(app, st, redraw, acts))
    ].filter(Boolean);
}
