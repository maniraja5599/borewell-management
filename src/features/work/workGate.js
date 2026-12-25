// "Fill work details before the next bill" (owner 20 Dec 2026, canvas "Work details" G1; picks 3 + 4):
// ON by default, the owner turns it off in Team (brand.workGate). When someone who fills work
// details opens a NEW bill and the last Final Bill on this rig has none, its work details open, ready to
// save (canvas "Work details after a bore", owner 25 Dec 2026); or, when the owner allows it
// (brand.workSkip: 'owner' default | 'all' | 'none'), Skip this time, which first says what goes
// wrong. A business that never filled any is asked once, never forced: what they get, Try it / Not for me.
// Only bills made after this phone got the feature can stop a new bill, so nobody is blocked
// by an old bill. Saved bills are never changed: a skip is kept on this phone only.
import { isOwnerOrLocal, getCurrentRig } from '../../cloud/access.js';
import { multiRig, billRigId } from '../team/rigFilter.js';
import { el, btn, openSheet } from '../../ui/sheet.js';
import { lineBox, lineRow } from '../../ui/lineRow.js';
import { STORAGE_KEYS } from '../../data/storage.js';
import { openWorkPage, canWork, takesWork } from './workPage.js';
import { isAgent } from '../hire/hireStore.js';
import { askOwner, canAsk, onAllowed } from '../approvals/approvals.js';

const FROM_KEY = 'drillrig_workgate_from';
const SKIP_KEY = 'drillrig_work_skipped';
const INTRO_KEY = 'drillrig_work_intro'; // yes | no | later: this phone was asked once
export const SKIP_WHO = ['owner', 'all', 'none'];

export const gateOn = (brand) => brand?.workGate !== false;
export const skipWho = (brand) => (SKIP_WHO.includes(brand?.workSkip) ? brand.workSkip : 'owner');
/** May this person skip? owner: only the owner; all: owner and managers; none: nobody. */
export const maySkip = (brand, owner) => { const w = skipWho(brand); return w === 'all' || (w === 'owner' && owner); };

/** What goes wrong when work details are skipped (owner pick 4: say it before skipping). */
export const SKIP_PROBLEMS = [
    'Compressor hours stop here, so service reminders come late.',
    'Bit and hammer feet for this bore are not counted.',
    'This bore\'s feet do not count for its operator.',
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

const introAnswer = () => { try { return localStorage.getItem(INTRO_KEY) || ''; } catch { return ''; } };
const answerIntro = (v) => { try { localStorage.setItem(INTRO_KEY, v); } catch { /* ignore */ } };
/** Nobody here filled work details on any bill yet. */
export const neverFilled = (bills) => !(bills || []).some((b) => b && !b.deleted && b.work);
/** They said Not for me (or the owner turned it off) and never filled any: no reminder of it either. */
export const notForMe = (app) => neverFilled(app?.history) && (!gateOn(app?.brand) || introAnswer() === 'no');

/** The bill stopping a new bill on this phone right now, or null. */
export function pendingGate(app) {
    if (!gateOn(app?.brand) || !canWork() || isAgent(app)) return null;
    const rig = multiRig() ? getCurrentRig()?.id : null;
    // Asked once and never tried it: nothing stops a new bill, unless the owner switched the rule on in Team.
    if (app.brand?.workGate !== true && introAnswer() && neverFilled(app.history)) return null;
    return gateBill(app?.history || [], { from: gateFrom(), skipped: readSkipped(), onRig: (b) => !rig || billRigId(b) === rig });
}

let openGate = null;
const ENTRY = [
    ['trending-up', 'Feet per hour', 'Which bore was slow, and why'],
    ['fuel', 'Diesel for each bore', 'Litres and rupees, worked out for you'],
    ['drill', 'Bit life', 'A message before the bit gets too small'],
    ['hammer', 'Hammer life', 'How many feet it has run'],
    ['worker-operator', 'Each operator', 'Feet drilled and average feet per hour']
];
/** The first time only: what they get for it. Closing it goes on to the new bill, and it does not ask again. */
function showIntro(app, bill) {
    const owner = isOwnerOrLocal();
    let answer = 'later';
    const sheet = openSheet({ title: 'What each bore costs', sub: 'About 10 seconds a bore. Never on the customer’s bill', ic: 'clipboard-list', onClose: () => { openGate = null; answerIntro(answer); if (answer === 'yes') showFill(app, bill); } });
    openGate = sheet;
    sheet.body.closest('.tt-sheet')?.classList.add('is-wk');
    sheet.body.append(
        lineBox(ENTRY.map(([art, title, sub]) => lineRow({ art, title, sub })), 'wg-gets'),
        el('div', { class: 'wg-acts' }, [
            btn('Try it on the last bore', { kind: 'pri', cls: 'tt-wide wg-fill', onclick: () => { answer = 'yes'; sheet.close(); } }),
            btn('Not for me', { cls: 'tt-wide wg-no', onclick: () => {
                answer = 'no';
                if (owner) { app.brand.workGate = false; app.saveToStorage(STORAGE_KEYS.brand, app.brand); }
                sheet.close();
            } })
        ]),
        el('p', { class: 'wg-mini', text: owner ? 'You can turn it on later in Menu, Team.' : 'You can still add it on a saved bill.' })
    );
    return sheet;
}

/** What goes wrong, before a skip counts (owner pick 4, 20 Dec 2026). */
function askSkip(onSkip) {
    const sheet = openSheet({ title: 'If you skip', sub: 'You can still fill it later from Work log', ic: 'clipboard-list' });
    sheet.body.append(
        el('ul', { class: 'wg-list' }, SKIP_PROBLEMS.map((t) => el('li', { text: t }))),
        el('div', { class: 'wg-acts' }, [
            btn('Go back and fill it', { kind: 'pri', cls: 'tt-wide', onclick: () => sheet.close() }),
            btn('Skip anyway', { kind: 'danger', cls: 'tt-wide wg-skip', onclick: () => { sheet.close(); onSkip(); } })
        ])
    );
}

/** The last bore's work details, with Skip this time under Save. */
function showFill(app, bill) {
    let passed = false;
    const owner = isOwnerOrLocal();
    const pass = (msg) => { addSkipped(bill.id); passed = true; openGate?.close(); app.showToast?.(msg); };
    const may = maySkip(app.brand, owner);
    const ask = !may && skipWho(app.brand) === 'owner' && canAsk(app, 'skip_work');
    const skip = may ? { text: 'Skip this time', go: () => askSkip(() => pass(`#${bill.billNo || ''} skipped. It stays in Work log.`)) }
        : ask ? { text: 'Ask the owner to skip', go: () => askOwner(app, { kind: 'skip_work', bill: bill.id, info: { billNo: bill.billNo, cust: bill.custName }, onYes: () => pass(`✅ Owner said yes. #${bill.billNo || ''} skipped. Make the new bill.`) }) }
            : { note: owner ? 'Skipping is off (Team › Rules).' : skipWho(app.brand) === 'none' ? 'Your owner turned this on for everyone.' : 'Your owner turned this on. Only the owner can skip.' };
    openGate = openWorkPage(app, bill.id, {
        title: `Last bore: ${(Number(bill.snapshot?.totalDepth) || 0).toLocaleString('en-IN')} ft`, skip,
        onNewBill: () => { passed = true; app.startNewBill?.({ fresh: true }); },
        // Closed with nothing saved: back to the bills, the new one still waits.
        onClose: () => { openGate = null; if (!passed && !app.isBillFormInProgress?.() && pendingGate(app)) app.switchTab?.('tab-history'); }
    });
    return openGate;
}

export function showGate(app, bill) {
    if (openGate) return openGate;
    return app.brand?.workGate !== true && neverFilled(app.history) && !introAnswer() ? showIntro(app, bill) : showFill(app, bill);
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
