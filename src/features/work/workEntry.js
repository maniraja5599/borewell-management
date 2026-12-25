// Where Work details open (owner pick A, 15 Dec 2026) — owner and managers, Final Bills only:
//  • right after a bill is saved: "🔒 Add work details" under the share buttons;
//  • Bills → Reminders: "N bills need work details" (bills from the day this started, last 30 days) → Work log;
//  • the saved bill's pop-up (BillDetailMixin) opens the same page.
// The page itself: workPage.js.
import { el } from '../../ui/sheet.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { onAccessChange } from '../../cloud/access.js';
import { openWorkPage, workLine, canWork, canEditWork, takesWork } from './workPage.js';
import { pendingWorkBills, openWorkLog, WORK_FROM } from '../rigwork/workLog.js';
import { notForMe } from './workGate.js';
import { workRow } from '../reminders/cardRows.js';

export { WORK_FROM };

/** Final bills that still need work details, newest first (the same list as Work log → Needs details). */
export function workDue(bills) {
    return pendingWorkBills(bills || []);
}

export function initWorkEntry(app) {
    if (typeof document === 'undefined' || !app) return;

    // ---- after save
    const box = document.getElementById('postSaveShareContainer');
    const after = el('button', { type: 'button', class: 'wkp-after', id: 'workAfterSave', hidden: true });
    box?.appendChild(after);
    const savedBill = () => (app.loadedHistoryBillId ? (app.history || []).find((b) => b.id === app.loadedHistoryBillId) : null);
    function paintAfter() {
        const bill = savedBill();
        const show = !!box && canWork() && takesWork(bill) && app.isBillSavedAndReadyToShare !== false;
        after.hidden = !show;
        if (!show) return;
        const done = !!bill.work;
        after.classList.toggle('is-done', done);
        after.replaceChildren(
            el('span', { class: 'wkp-after-ic', 'aria-hidden': 'true' }, [icon('clipboard-list')]),
            el('span', { class: 'wkp-after-tx' }, [
                el('strong', { text: done ? 'Work details' : 'Add work details' }),
                el('small', { text: done ? workLine(bill.work, bill.snapshot) : 'Compressor hours · operator · bit · hammer' })
            ]),
            el('span', { class: 'wkp-after-go', text: done ? (canEditWork(app, bill) ? 'Edit' : 'View') : 'Add ›' })
        );
        after.onclick = () => openWorkPage(app, bill.id);
        paintIcons();
    }

    // ---- Bills → Reminders
    const anchor = document.getElementById('stockLowCard') || document.getElementById('unitSetupCard');
    const due = el('button', { type: 'button', class: 'sh-billcard is-work', id: 'workDueCard', hidden: true });
    anchor?.insertAdjacentElement('afterend', due);
    function paintDue() {
        const list = canWork() && !notForMe(app) ? workDue(app.history) : [];
        due.hidden = !list.length;
        if (!list.length) return;
        due.ntRow = workRow(list.length);
        due.replaceChildren(
            el('span', { 'aria-hidden': 'true', text: '🛠️' }),
            el('span', { class: 'sh-bc-tx', text: `${list.length} bill${list.length === 1 ? ' needs' : 's need'} work details` }),
            el('span', { class: 'sh-bc-go', text: 'Fill ›' })
        );
        due.onclick = () => openWorkLog(app); // owner pick 7-A: the whole list, not only the newest
    }

    const paint = () => { try { paintAfter(); paintDue(); } catch (e) { console.warn('[work]', e); } };
    app.onWorkSaved = () => paint();
    const origCalc = app.calculateAndRender?.bind(app);
    if (origCalc) app.calculateAndRender = (...args) => { const r = origCalc(...args); paint(); return r; };
    const origTab = app.switchTab.bind(app);
    app.switchTab = (tabId, ...rest) => { const r = origTab(tabId, ...rest); if (tabId === 'tab-history') paint(); return r; };
    onAccessChange(paint);
    paint();
}
