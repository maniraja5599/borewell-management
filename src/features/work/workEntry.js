// Where Work details open (owner pick A, 15 Dec 2026) — owner and managers, Final Bills only:
//  • right after a bill is saved: "🔒 Add work details" under the share buttons;
//  • Bills → Reminders: "N bills need work details" (bills from the day this started, last 30 days);
//  • the saved bill's pop-up (BillDetailMixin) opens the same page.
// The page itself: workPage.js.
import { el } from '../../ui/sheet.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { onAccessChange } from '../../cloud/access.js';
import { openWorkPage, workLine, canWork, canEditWork, takesWork } from './workPage.js';
import { pendingWorkBills } from '../rigwork/workLog.js';

/** Bills before this day never ask for work details (it came back on this day). */
export const WORK_FROM = '2026-12-15';
const dayOf = (b) => String(b?.billDate || b?.createdAt || '').slice(0, 10);

/** Final bills that still need work details, newest first. */
export function workDue(bills) {
    return pendingWorkBills(bills || []).filter((b) => !b.deleted && dayOf(b) >= WORK_FROM);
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
            el('span', { class: 'wkp-after-ic', 'aria-hidden': 'true' }, [icon('hard-hat')]),
            el('span', { class: 'wkp-after-tx' }, [
                el('strong', { text: done ? 'Work details' : 'Add work details' }),
                el('small', { text: done ? workLine(bill.work, bill.snapshot) : 'Hour meter · operator · bit · hammer' })
            ]),
            el('span', { class: 'wkp-after-go', text: done ? (canEditWork(app, bill) ? 'Edit' : 'View') : 'Add ›' })
        );
        after.onclick = () => openWorkPage(app, bill.id);
        paintIcons();
    }

    // ---- Bills → Reminders
    const anchor = document.getElementById('stockLowCard') || document.getElementById('moneyLine') || document.getElementById('unitSetupCard');
    const due = el('button', { type: 'button', class: 'sh-billcard is-work', id: 'workDueCard', hidden: true });
    anchor?.insertAdjacentElement('afterend', due);
    function paintDue() {
        const list = canWork() ? workDue(app.history) : [];
        due.hidden = !list.length;
        if (!list.length) return;
        due.replaceChildren(
            el('span', { 'aria-hidden': 'true', text: '🛠️' }),
            el('span', { class: 'sh-bc-tx', text: `${list.length} bill${list.length === 1 ? ' needs' : 's need'} work details` }),
            el('span', { class: 'sh-bc-go', text: 'Fill ›' })
        );
        due.onclick = () => openWorkPage(app, list[0].id);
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
