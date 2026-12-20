// Work log (Menu tile, owner pick 4 + 7-A, 16 Dec 2026): every Final Bill (all rigs this person sees) with its
// work details — operator, compressor hours, ft/hr, bit — and the ones still missing them on top.
// The Bills 🔔 card "N bills need work details · Fill ›" opens it. Tapping a bill opens its
// Work details page (work/workPage.js). Totals per operator / compressor / bit stay on the Dashboard.
import { rigById } from '../../cloud/access.js';
import { multiRig, billRigId } from '../team/rigFilter.js';
import { openWorkPage, workLine } from '../work/workPage.js';
import { el, openSheet, pill, seg } from '../../ui/sheet.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { readWorkers } from '../workers/workersUI.js';
import { readTools } from '../tools/toolsUI.js';
import { shortDate } from '../tools/toolsMath.js';
import { todayYmd } from '../workers/workersMath.js';
import { addDays } from '../workers/attendanceMath.js';
import { openBoreReport, openMonthReport, canSeeWorkReport } from '../report/boreReportUI.js';

const RECENT_DAYS = 30;
/** Bills before this day never ask for work details (it came back on this day). */
export const WORK_FROM = '2026-12-15';
const isFinal = (b) => (b?.snapshot?.docType || 'QUOTATION') === 'INVOICE';
const dayOf = (b) => String(b?.billDate || b?.createdAt || '').slice(0, 10);

/** Final bills from the last 30 days (and from WORK_FROM) without work details, newest first. */
export function pendingWorkBills(bills, { today = todayYmd(), onRig = () => true } = {}) {
    const since = addDays(today, -RECENT_DAYS);
    return (bills || []).filter((b) => b && !b.deleted && isFinal(b) && onRig(b) && !b.work && dayOf(b) >= since && dayOf(b) >= WORK_FROM && dayOf(b) <= today)
        .sort((a, b) => dayOf(b).localeCompare(dayOf(a)));
}
/** Same count as the Bills 🔔 card (every rig this person sees). */
export const workLogPending = (app) => pendingWorkBills(app?.history || []).length;

let openLog = null;
export function openWorkLog(app) {
    if (openLog?.body.isConnected) return openLog;
    let show = 'needs';
    const sheet = openSheet({ title: 'Work log', sub: multiRig() ? 'Every Final bill · all rigs' : 'Every Final bill', ic: 'clipboard-list', onClose: () => { openLog = null; } });
    openLog = sheet;
    const open = (b) => openWorkPage(app, b.id, { onSaved: () => render() });
    function render() {
        const today = todayYmd();
        const workers = readWorkers();
        const tools = readTools();
        const finals = (app.history || []).filter((b) => b && !b.deleted && isFinal(b))
            .sort((a, b) => dayOf(b).localeCompare(dayOf(a)) || String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
        const needs = pendingWorkBills(finals, { today });
        if (show === 'needs' && !needs.length) show = 'month';
        const month = finals.filter((b) => dayOf(b).startsWith(today.slice(0, 7)));
        const list = show === 'needs' ? needs : show === 'month' ? month : finals.slice(0, 100);
        const row = (b) => {
            const s = b.snapshot || {};
            const done = !!b.work;
            const rep = done && canSeeWorkReport(); // owner only: this bore's work report
            return el('div', { class: `tt-item wl-row${rep ? ' has-rep' : ''}` }, [el('button', { type: 'button', class: 'tt-row', onclick: () => open(b) }, [
                el('span', { class: `tt-avatar is-tool ca-av ${done ? 'is-in' : 'is-expense'}`, 'aria-hidden': 'true' }, [icon(done ? 'check' : 'clipboard-pen')]),
                el('span', { class: 'tt-row-main' }, [
                    el('strong', { text: `#${b.billNo || ''} · ${b.custName || 'Customer'}${multiRig() ? ` · ${rigById(billRigId(b))?.name || 'Rig'}` : ''}` }),
                    el('small', { text: done ? workLine(b.work, b.snapshot, workers, tools) : [shortDate(dayOf(b)), b.custLocation, `${Number(s.totalDepth) || 0} ft`, s.drillingType === 'repair' ? 're-bore' : 'new bore'].filter(Boolean).join(' · ') }),
                    // under the text, so the customer's name shows in full (owner, 18 Dec 2026)
                    el('span', { class: 'wl-pill' }, [done ? pill('Done', 'is-ok') : pill('Add details', 'is-warn')])
                ]),
                el('span', { class: 'tt-chev', 'aria-hidden': 'true' }, [icon('chevron-right')])
            ]), rep ? el('button', { type: 'button', class: 'wl-rep', 'aria-label': `Work report #${b.billNo || ''}`, onclick: () => openBoreReport(app, b.id) }, [icon('file-text'), el('span', { text: 'Report' })]) : null]);
        };
        sheet.body.replaceChildren(...[
            canSeeWorkReport() ? el('div', { class: 'wl-top' }, [el('button', { type: 'button', class: 'tt-btn tt-wide wl-month', onclick: () => openMonthReport(app) }, [icon('file-text'), el('span', { text: 'Month report' })])]) : null,
            seg('wlShow', [{ key: 'needs', label: `Needs details (${needs.length})` }, { key: 'month', label: 'This month' }, { key: 'all', label: 'All' }], show, (v) => { show = v; render(); }),
            list.length ? el('div', { class: 'tt-card' }, [el('div', { class: 'tt-list' }, list.map(row))])
                : el('p', { class: 'tt-empty', text: show === 'needs' ? `Every final bill of the last ${RECENT_DAYS} days has its work details.` : 'No final bills yet.' }),
            el('p', { class: 'ca-note', text: 'Tap a bill: it opens with its work details page. The same page opens from the bill screen.' })
        ].filter(Boolean));
        paintIcons();
    }
    render();
    return sheet;
}
