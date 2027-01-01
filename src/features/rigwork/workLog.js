// Work log (Menu tile; owner's pick A, 1 Jan 2027, before that a list with "Needs details"): the month first, in three numbers;
// then the bores that wait for details, with one button that fills them one by one, oldest first; then every bore by day with
// its feet per hour. "All bores" = the same list without the month. The Bills 🔔 card "N bills need work details · Fill ›" opens it.
// A bore opens its Work details page (work/workPage.js); the owner has its Work report there and on Saved.
import { isHired } from '../../core/hired.js';
import { boreCount } from '../../core/bores.js';
import { rigById } from '../../cloud/access.js';
import { multiRig, billRigId, matchesRigFilter, rigFilterOptions } from '../team/rigFilter.js';
import { rigPick } from '../../ui/rigPick.js';
import { openWorkPage, openWorkQueue } from '../work/workPage.js';
import { openOperators } from '../work/operators.js';
import { boreSpeed, newDrillFeet, speedTone } from '../work/workMath.js';
import { el, openSheet } from '../../ui/sheet.js';
import { paintIcons } from '../../ui/icon.js';
import { picks, pic3d } from '../../ui/picks.js';
import { monthName } from '../../ui/ledger.js';
import { readWorkers } from '../workers/workersUI.js';
import { dayWords } from '../work/workStart.js';
import { todayYmd } from '../workers/workersMath.js';
import { addDays } from '../workers/attendanceMath.js';
import { openMonthReport, canSeeWorkReport } from '../report/boreReportUI.js';

const RECENT_DAYS = 30;
const STEP = 60; // rows drawn at a time
/** Bills before this day never ask for work details (it came back on this day). */
export const WORK_FROM = '2026-12-15';
const isFinal = (b) => (b?.snapshot?.docType || 'QUOTATION') === 'INVOICE';
const dayOf = (b) => String(b?.billDate || b?.createdAt || '').slice(0, 10);
const n0 = (n) => Math.round(Number(n) || 0).toLocaleString('en-IN');
const TONE = { good: 'good', slow: 'slow', low: 'very slow' };

/** Final bills from the last 30 days (and from WORK_FROM) without work details, newest first. */
export function pendingWorkBills(bills, { today = todayYmd(), onRig = () => true } = {}) {
    const since = addDays(today, -RECENT_DAYS);
    return (bills || []).filter((b) => b && !b.deleted && isFinal(b) && !isHired(b) && onRig(b) && !b.work && dayOf(b) >= since && dayOf(b) >= WORK_FROM && dayOf(b) <= today)
        .sort((a, b) => dayOf(b).localeCompare(dayOf(a)));
}
/** Same count as the Bills 🔔 card (every rig this person sees). */
export const workLogPending = (app) => pendingWorkBills(app?.history || []).length;

/** The three numbers: { bores, feet, perHr } (perHr = null without an hour meter; feet = new drilling). */
export function logSum(bills) {
    let bores = 0; let feet = 0; let timed = 0; let hours = 0;
    for (const b of bills || []) {
        bores += boreCount(b.snapshot); feet += newDrillFeet(b.snapshot);
        const s = boreSpeed(b.work, b.snapshot);
        if (s.hours > 0 && s.newFt > 0) { hours += s.hours; timed += s.newFt; }
    }
    return { bores, feet: Math.round(feet), perHr: hours > 0 ? Math.round(timed / hours) : null };
}

let openLog = null;
export function openWorkLog(app) {
    if (openLog?.body.isConnected) return openLog;
    let show = 'month';
    let rig = 'all';
    let max = STEP;
    const sheet = openSheet({ title: 'Work log', sub: '', ic: 'clipboard-list', onClose: () => { openLog = null; } });
    sheet.body.closest('.tt-sheet')?.classList.add('is-wl');
    openLog = sheet;
    const open = (b) => openWorkPage(app, b.id, { onSaved: () => render() });

    /** The operators who drilled it; the rig when more than one is shown. */
    const under = (b, workers) => {
        const names = [b.work?.operatorId, b.work?.operator2Id].map((id) => id && workers.find((w) => w.id === id)?.name).filter(Boolean).join(' and ');
        const s = boreSpeed(b.work, b.snapshot);
        const rigText = rig === 'all' && multiRig() ? rigById(billRigId(b))?.name || 'Rig' : '';
        return [rigText, names, `${n0(b.snapshot?.totalDepth)} ft${s.hours > 0 ? ` in ${s.hours.toLocaleString('en-IN')} hr${s.hours === 1 ? '' : 's'}` : ''}${b.snapshot?.drillingType === 'repair' ? ', re-bore' : ''}`].filter(Boolean).join(', ');
    };
    function row(b, workers) {
        const s = boreSpeed(b.work, b.snapshot);
        const tone = speedTone(s);
        const end = !b.work ? el('span', { class: 'wl-add', text: 'Add' })
            : s.hours > 0 && s.perHr > 0 ? el('span', { class: `wl-sp is-${tone || 'odd'}` }, [el('strong', { text: `${n0(s.perHr)} ft/hr` }), el('small', { text: !tone ? 'check hours' : b.work.shared ? 'about' : TONE[tone] })])
                : el('span', { class: 'wl-sp' }, [el('strong', { text: 'Done' }), el('small', { text: s.hours > 0 && !s.newFt ? 'no new feet' : 'no hours' })]);
        return el('button', { type: 'button', class: 'wl-row', 'data-bill': b.billNo || '', onclick: () => open(b) }, [
            pic3d('rig', 34, 'wl-pic'),
            el('span', { class: 'wl-t' }, [el('strong', { text: [b.custName && b.custName !== 'Walk-in Customer' ? b.custName : `Bill ${b.billNo || ''}`.trim(), b.custLocation].filter(Boolean).join(', ') }), el('small', { text: under(b, workers) })]), end
        ]);
    }
    /** Every day with its feet, then its bores. */
    function days(list, workers) {
        const out = [];
        let day = null;
        for (const b of list.slice(0, max)) {
            if (dayOf(b) !== day) {
                day = dayOf(b);
                out.push(el('div', { class: 'wl-day' }, [el('span', { text: day === todayYmd() ? 'Today' : `${new Date(`${day}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'short' })}, ${dayWords(day)}` }), el('span', { text: `${n0(list.filter((x) => dayOf(x) === day).reduce((n, x) => n + newDrillFeet(x.snapshot), 0))} ft` })]));
            }
            out.push(row(b, workers));
        }
        return out;
    }
    const stat = (v, text, cls = '') => el('span', { class: `wl-stat${cls}` }, [el('strong', { text: v }), el('small', { text })]);
    const small = (pic, text, onclick, cls) => el('button', { type: 'button', class: `by-chip ${cls}`, onclick }, [pic3d(pic, 24), el('b', { text })]);

    function render() {
        const today = todayYmd();
        const workers = readWorkers();
        const every = (app.history || []).filter((b) => b && !b.deleted && isFinal(b) && !isHired(b))
            .sort((a, b) => dayOf(b).localeCompare(dayOf(a)) || String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
        const needAll = pendingWorkBills(every, { today });
        const onRig = (b) => matchesRigFilter(b, rig);
        const finals = every.filter(onRig);
        const needs = needAll.filter(onRig);
        const list = show === 'month' ? finals.filter((b) => dayOf(b).startsWith(today.slice(0, 7))) : finals;
        const waiting = (id) => { const n = needAll.filter((b) => id === 'all' || billRigId(b) === id).length; return n ? `${n} bill${n === 1 ? ' needs' : 's need'} details` : ''; };
        const rigs = multiRig() ? rigFilterOptions().map((o) => ({ ...o, sub: waiting(o.key) })) : [];
        const sum = logSum(list);
        const names = [...needs].reverse().map((b) => b.custName || 'Customer');
        sheet.setSub([show === 'month' ? monthName(today.slice(0, 7)) : 'Every final bill', rig !== 'all' ? rigById(rig)?.name : ''].filter(Boolean).join(', '));
        sheet.body.replaceChildren(...[
            rigs.length ? rigPick('wlRig', rigs, rig, (v) => { rig = v; max = STEP; render(); }, { title: 'Bills of which rig?' }) : null,
            picks('wlShow', [{ key: 'month', label: 'This month' }, { key: 'all', label: 'All bores' }], show, (v) => { show = v; max = STEP; render(); }, { cols: 2, label: 'Which bores?' }).el,
            list.length ? el('div', { class: 'wl-card wl-stats' }, [stat(n0(sum.bores), sum.bores === 1 ? 'bore' : 'bores'), stat(n0(sum.feet), 'feet'), stat(sum.perHr === null ? '-' : n0(sum.perHr), 'ft an hour', ' is-g')]) : null,
            needs.length ? el('div', { class: 'wl-wait' }, [
                el('div', { class: 'wl-wait-h' }, [pic3d('clock', 38), el('span', {}, [el('strong', { text: needs.length === 1 ? '1 bore waits for details' : `${needs.length} bores wait for details` }), el('small', { text: `${names.slice(0, 3).join(', ')}${names.length > 3 ? ` and ${names.length - 3} more` : ''}` })])]),
                el('button', { type: 'button', class: 'tt-btn is-pri tt-wide wl-fill', text: needs.length === 1 ? 'Fill it now' : 'Fill them now, one by one', onclick: () => openWorkQueue(app, needs, { onSaved: () => render() }) })
            ]) : null,
            list.length ? el('div', { class: 'wl-card' }, [...days(list, workers), list.length > max ? el('button', { type: 'button', class: 'lg-next', text: `Show more, ${list.length - max} left`, onclick: () => { max += STEP; render(); } }) : null].filter(Boolean))
                : el('p', { class: 'tt-empty', text: finals.length ? 'No bore this month yet.' : 'No final bills yet.' }),
            el('div', { class: 'by-chips' }, [
                small('worker-operator', 'Operators', () => openOperators(app, { rig, openBill: (b, done) => openWorkPage(app, b.id, { onSaved: () => { render(); done(); } }) }), 'op-open'),
                canSeeWorkReport() ? small('file-text', 'Month report', () => openMonthReport(app), 'wl-month') : null
            ].filter(Boolean))
        ].filter(Boolean));
        paintIcons();
    }
    render();
    return sheet;
}
