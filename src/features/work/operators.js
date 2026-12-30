// Who drilled how much (owner, 25 Dec 2026): one operator drills a bore, so its feet and its feet per hour are theirs.
//   Operators       a month (or all): every operator with bores, feet, hours and the average, most feet first.
//   One operator    their bores of that month, newest first; a tap opens the bore's work details.
// Opens from Work log, from a staff person's page and from "Work details saved". No money here.
import { el, openSheet } from '../../ui/sheet.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { lineBox, lineRow } from '../../ui/lineRow.js';
import { periodLine, pickFrom, monthName } from '../../ui/ledger.js';
import { matchesRigFilter } from '../team/rigFilter.js';
import { readWorkers } from '../workers/workersUI.js';
import { workerAvatar } from '../workers/workerLook.js';
import { todayYmd } from '../workers/workersMath.js';
import { shortDate } from '../tools/toolsMath.js';
import { boreSpeed, operatorShare, operatorStats, speedTone, workDay } from './workMath.js';

const nf = (n) => (Number(n) || 0).toLocaleString('en-IN');
const STEP = 60; // rows drawn at a time
const bores = (n) => `${nf(n)} bore${n === 1 ? '' : 's'}`;
/** "3,240 ft this month, 104 ft per hour" / "No bores this month". */
export const operatorWords = (s, when = 'this month') => (s?.bores ? `${nf(s.feet)} ft ${when}${s.perHr ? `, ${nf(s.perHr)} ft per hour` : ''}` : `No bores ${when}`);
/** The average as a number on the right, in the speed's colour. */
const speedEnd = (perHr, hours = 1) => el('span', { class: 'op-avg', 'data-speed': speedTone({ hours: Math.min(hours, 1), perHr }) || null }, perHr ? [el('strong', { text: nf(perHr) }), el('small', { text: 'ft/hr' })] : [el('small', { text: 'no hours' })]);
const nameOf = (id) => readWorkers().find((w) => w.id === id)?.name || 'Removed operator';
const face = (id) => { const w = readWorkers().find((x) => x.id === id); return w ? workerAvatar(w, 'op-av') : 'worker-helper'; };
const whenOf = (month) => (month ? monthName(month) : 'All months');

function pickMonth(bills, value, onPick) {
    const months = [...new Set([todayYmd().slice(0, 7), ...bills.filter((b) => b?.work?.operatorId && !b.deleted).map((b) => workDay(b).slice(0, 7))])].filter(Boolean).sort().reverse();
    pickFrom({ title: 'Which month?', ic: 'calendar-check', value, onPick, options: [{ key: '', label: 'All months' }, ...months.map((m) => ({ key: m, label: monthName(m) }))] });
}

/** Every operator, most feet first. rig = a rig's id, or 'all'. */
export function openOperators(app, { rig = 'all', openBill = null } = {}) {
    let month = todayYmd().slice(0, 7);
    const sheet = openSheet({ title: 'Operators', sub: 'Who drilled how much', ic: 'worker-operator' });
    sheet.body.closest('.tt-sheet')?.classList.add('is-op');
    const bills = () => (app.history || []).filter((b) => matchesRigFilter(b, rig));
    function render() {
        const rows = [...operatorStats(bills(), { month }).entries()].sort((a, b) => b[1].feet - a[1].feet || nameOf(a[0]).localeCompare(nameOf(b[0])));
        sheet.body.replaceChildren(
            periodLine(whenOf(month), 'Change month', () => pickMonth(bills(), month, (m) => { month = m; render(); })),
            rows.length ? lineBox(rows.map(([id, s]) => lineRow({
                art: face(id), title: nameOf(id), sub: [`${nf(s.feet)} ft`, bores(s.bores), s.hours ? `${nf(s.hours)} hrs` : ''].filter(Boolean).join(' · '),
                end: speedEnd(s.perHr), cls: 'op-row', onclick: () => openOperator(app, id, { month, rig, openBill })
            })), 'op-list') : el('p', { class: 'tt-empty', text: `No work details with an operator in ${month ? monthName(month) : 'any month'}.` }),
            el('p', { class: 'ca-note', text: 'New drilling only. The average counts bores with the hour meter.' })
        );
        paintIcons();
    }
    render();
    return sheet;
}

/** One operator's bores. openBill(bill, done): opens its work details. */
export function openOperator(app, id, { month = todayYmd().slice(0, 7), rig = 'all', openBill = null } = {}) {
    let max = STEP;
    const sheet = openSheet({ title: nameOf(id), sub: 'Bores drilled', ic: 'worker-operator' });
    sheet.body.closest('.tt-sheet')?.classList.add('is-op');
    const bills = () => (app.history || []).filter((b) => matchesRigFilter(b, rig));
    function render() {
        const mine = bills().filter((b) => b.work && [b.work.operatorId, b.work.operator2Id].includes(id));
        const s = operatorStats(mine, { month }).get(id);
        const list = mine.filter((b) => s?.ids.includes(b.id)).sort((a, b) => workDay(b).localeCompare(workDay(a)) || String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
        sheet.body.replaceChildren(...[
            periodLine(whenOf(month), 'Change month', () => pickMonth(mine, month, (m) => { month = m; max = STEP; render(); })),
            s ? el('div', { class: 'op-tiles' }, [[`${nf(s.feet)} ft`, bores(s.bores)], [s.perHr ? `${nf(s.perHr)} ft` : '–', 'per hour, average', speedTone({ hours: 1, perHr: s.perHr })]].map(([a, b, tone]) => el('div', { class: 'op-tile', 'data-speed': tone || null }, [el('strong', { text: a }), el('small', { text: b })]))) : null,
            list.length ? lineBox(list.slice(0, max).map((b) => {
                const sp = boreSpeed(b.work, b.snapshot || {});
                const part = operatorShare(b.work, sp.newFt).find((x) => x.id === id);
                return lineRow({ art: 'clipboard-list', title: `${nf(part ? part.feet : sp.newFt)} ft · ${b.custName || 'Customer'}`, sub: [`#${b.billNo || ''}`, shortDate(workDay(b)), sp.hours ? `${nf(sp.hours)} hrs` : '', part?.half ? `half of ${nf(sp.newFt)} ft` : ''].filter(Boolean).join(' · '), end: speedEnd(sp.hours > 0 ? sp.perHr : null, sp.hours), cls: 'op-row', onclick: openBill ? () => openBill(b, render) : null });
            }), 'op-list') : el('p', { class: 'tt-empty', text: month ? `No bores in ${monthName(month)}. Tap Change month to see the others.` : 'No bores yet.' }),
            list.length > max ? el('button', { type: 'button', class: 'lg-next', text: `Show more · ${list.length - max} left`, onclick: () => { max += STEP; render(); } }) : null
        ].filter(Boolean));
        paintIcons();
    }
    render();
    return sheet;
}

/** A button for them (Work log, a staff person). */
export const operatorsButton = (text, onclick) => el('button', { type: 'button', class: 'tt-btn tt-wide op-open', onclick }, [icon('gauge'), el('span', { text })]);
