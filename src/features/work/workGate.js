// "Fill work details before the next bill" (owner 20 Dec 2026, canvas "Work details" G1; picks 3 + 4):
// ON by default, the owner turns it off in Team (brand.workGate). When someone who fills work
// details opens a NEW bill and the last Final Bill on this rig has none, "One thing first" shows:
// Fill now (the steps open; "+ New Bill" there goes on to the new bill) or, when the owner allows it
// (brand.workSkip: 'owner' default | 'all' | 'none'), Skip this time — which first says what goes
// wrong. Only bills made after this phone got the feature can stop a new bill, so nobody is blocked
// by an old bill. Saved bills are never changed: a skip is kept on this phone only.
import { isOwnerOrLocal, getCurrentRig } from '../../cloud/access.js';
import { multiRig, billRigId } from '../team/rigFilter.js';
import { el, btn, openSheet } from '../../ui/sheet.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { slot3d } from '../../ui/icons3d.js';
import { openWorkPage, canWork, takesWork } from './workPage.js';
import { isAgent } from '../hire/hireStore.js';
import { askOwner, canAsk, onAllowed } from '../approvals/approvals.js';

const FROM_KEY = 'drillrig_workgate_from';
const SKIP_KEY = 'drillrig_work_skipped';
export const SKIP_WHO = ['owner', 'all', 'none'];

export const gateOn = (brand) => brand?.workGate !== false;
export const skipWho = (brand) => (SKIP_WHO.includes(brand?.workSkip) ? brand.workSkip : 'owner');
/** May this person skip? owner: only the owner; all: owner and managers; none: nobody. */
export const maySkip = (brand, owner) => { const w = skipWho(brand); return w === 'all' || (w === 'owner' && owner); };

/** What goes wrong when work details are skipped (owner pick 4: say it before skipping). */
export const SKIP_PROBLEMS = [
    'Compressor hours stop here, so service reminders come late.',
    'Bit and hammer feet for this bore are not counted.',
    'The team does not get Present for this bore.',
    'This bore is missing in Work log speed and reports.'
];

const keyOf = (b) => `${b.createdAt || ''} ${b.billDate || ''}`;
/**
 * The bill that stops a new one, or null: the LAST Final Bill (made at or after `from`, on this rig)
 * when it has no work details and was not skipped.
 */
export function gateBill(bills, { from = '', skipped = [], onRig = () => true } = {}) {
    let last = null;
    for (const b of bills || []) {
        if (!takesWork(b) || !onRig(b)) continue;
        if (!last || keyOf(b) > keyOf(last)) last = b;
    }
    if (!last || last.work) return null;
    if (from && String(last.createdAt || '') < from) return null;
    if (skipped.includes(last.id)) return null;
    return last;
}

const readSkipped = () => { try { return JSON.parse(localStorage.getItem(SKIP_KEY) || '[]'); } catch { return []; } };
const addSkipped = (id) => { try { localStorage.setItem(SKIP_KEY, JSON.stringify([id, ...readSkipped().filter((x) => x !== id)].slice(0, 50))); } catch { /* ignore */ } };
function gateFrom() {
    try {
        let v = localStorage.getItem(FROM_KEY);
        if (!v) { v = new Date().toISOString(); localStorage.setItem(FROM_KEY, v); }
        return v;
    } catch { return new Date().toISOString(); }
}

/** The bill stopping a new bill on this phone right now, or null. */
export function pendingGate(app) {
    if (!gateOn(app?.brand) || !canWork() || isAgent(app)) return null;
    const rig = multiRig() ? getCurrentRig()?.id : null;
    return gateBill(app?.history || [], { from: gateFrom(), skipped: readSkipped(), onRig: (b) => !rig || billRigId(b) === rig });
}

let openGate = null;
export function showGate(app, bill) {
    if (openGate) return openGate;
    let resolved = false;
    let asking = false;
    const sheet = openSheet({
        title: 'One thing first', sub: 'Work details', ic: 'clipboard-list',
        onClose: () => { openGate = null; if (!resolved) backToBills(); }
    });
    openGate = sheet;
    const owner = isOwnerOrLocal();
    const skip = maySkip(app.brand, owner);
    const ask = !skip && skipWho(app.brand) === 'owner' && canAsk(app, 'skip_work');
    const day = String(bill.billDate || bill.createdAt || '').slice(0, 10).split('-').reverse().slice(0, 2).join('/');
    function backToBills() {
        if (!app.isBillFormInProgress?.() && pendingGate(app)) app.switchTab?.('tab-history');
    }
    function fill() {
        resolved = true;
        sheet.close();
        openWorkPage(app, bill.id, {
            onNewBill: () => app.startNewBill?.({ fresh: true }),
            onClose: () => backToBills()
        });
    }
    function render() {
        sheet.body.replaceChildren(...(asking ? [
            el('div', { class: 'wg-top' }, [el('span', { class: 'wg-ic is-warn' }, [icon('triangle-alert')]), el('strong', { class: 'wg-h', text: 'If you skip' })]),
            el('ul', { class: 'wg-list' }, SKIP_PROBLEMS.map((t) => el('li', { text: t }))),
            el('p', { class: 'wg-sub', text: 'You can still fill it later from Work log.' }),
            el('div', { class: 'wg-acts' }, [
                btn('Fill now', { kind: 'pri', ic: 'check', cls: 'tt-wide', onclick: fill }),
                btn('Skip anyway', { kind: 'danger', cls: 'tt-wide wg-skip', onclick: () => { addSkipped(bill.id); resolved = true; sheet.close(); app.showToast?.(`#${bill.billNo || ''} skipped. It stays in Work log.`); } })
            ])
        ] : [
            el('div', { class: 'wg-top' }, [slot3d('wg-art', 'clipboard-list', 72) || el('span', { class: 'wg-ic' }, [icon('clipboard-list')]),
                el('strong', { class: 'wg-h', text: 'Fill the work details first' }),
                el('p', { class: 'wg-sub' }, [el('span', { text: 'Last bill ' }), el('b', { text: `#${bill.billNo || ''} · ${bill.custName || 'Customer'}` }), el('span', { text: ` (${day}) has no work details.` })]),
                el('p', { class: 'wg-mini', text: 'Takes about 20 seconds.' })]),
            el('div', { class: 'wg-acts' }, [
                btn('Fill now', { kind: 'pri', ic: 'clipboard-list', cls: 'tt-wide wg-fill', onclick: fill }),
                skip ? btn('Skip this time', { cls: 'tt-wide wg-later', onclick: () => { asking = true; render(); } }) : null,
                ask ? btn('Ask the owner to skip', { cls: 'tt-wide wg-ask', onclick: () => askOwner(app, {
                    kind: 'skip_work', bill: bill.id, info: { billNo: bill.billNo, cust: bill.custName },
                    onYes: () => { addSkipped(bill.id); resolved = true; sheet.close(); app.showToast?.(`✅ Owner said yes. #${bill.billNo || ''} skipped. Make the new bill.`); }
                }) }) : null
            ].filter(Boolean)),
            skip || ask ? null : el('p', { class: 'wg-mini', text: owner ? 'Skipping is off (Team › Rules).' : skipWho(app.brand) === 'none' ? 'Your owner turned this on for everyone.' : 'Your owner turned this on. Only the owner can skip.' })
        ]).filter(Boolean));
        paintIcons();
    }
    render();
    return sheet;
}

export function initWorkGate(app) {
    if (typeof document === 'undefined' || !app?.switchTab) return;
    gateFrom(); // bills from now on can stop a new bill
    // The owner's yes came later, with this page closed: the skip counts all the same.
    onAllowed('skip_work', (row) => { addSkipped(row.bill); app.showToast?.(`✅ ${row.answered_by || 'The owner'} said yes: #${row.info?.billNo || ''} skipped. You can make a new bill.`); });
    const started = Date.now();
    const orig = app.switchTab.bind(app);
    app.switchTab = (tabId, ...rest) => {
        const r = orig(tabId, ...rest);
        // Not while the app is opening (first user calm), not on a saved bill or a bill being typed.
        // window.__e2eNoWorkGate: the browser tests that are not about this gate turn it off.
        if (tabId === 'tab-bill' && !window.__e2eNoWorkGate && Date.now() - started > 2500 && !app.loadedHistoryBillId && !app.isBillFormInProgress?.()) {
            try { const b = pendingGate(app); if (b) setTimeout(() => showGate(app, b), 60); } catch (e) { console.warn('[work gate]', e); }
        }
        return r;
    };
}
