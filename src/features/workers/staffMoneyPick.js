// Expenses "Staff advance" and "Wages" tiles (owner 20 Dec 2026, canvas Daily expense A2):
// pick who → the ONE money form (moneyForm.js, the same as Give advance / Pay wages on a person's
// page) opens under the names. The entry lands in Expenses for the day AND in that person's account.
// Many people (10 rigs = 40+): a search box, the names rig by rig, and only the picked one stays on
// screen above the money form (tap Change for the list again).
import { can, lockedText, visibleRigs, rigById } from '../../cloud/access.js';
import { el, openSheet, btn, input, label, seg } from '../../ui/sheet.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { STORAGE_KEYS, storage } from '../../data/storage.js';
import { readWorkers, openAddStaff, groupByRig } from './workersUI.js';
import { isActive, ledger, byWorker } from './attendanceMath.js';
import { workerLabel } from './workersMath.js';
import { workerAvatar } from './workerLook.js';
import { moneyForm } from './moneyForm.js';
import { balanceWords } from './staffPerson.js';

const readAttendance = () => storage.getList(STORAGE_KEYS.attendance) || [];
const readCash = () => storage.getList(STORAGE_KEYS.cash) || [];
/** The people who are given money most often come first (last 60 days); the others stay in their order. (pure) */
export function mostPaidFirst(people, cash, today = new Date()) {
    const from = new Date(today.getTime() - 60 * 864e5).toISOString().slice(0, 10);
    const n = new Map();
    for (const e of cash) if (e && !e.deleted && e.workerId && (e.type === 'advance' || e.type === 'wage') && e.date >= from) n.set(e.workerId, (n.get(e.workerId) || 0) + 1);
    return [...people].sort((a, b) => (n.get(b.id) || 0) - (n.get(a.id) || 0));
}
const MANY = 9; // from this many people: search, and only the picked one above the form

/**
 * type 'advance' | 'wage'. place: a rig id, 'office' (no rig) or null (everyone this phone sees).
 * both = Advance and Wages side by side on top (the Staff picture of Add expense); worker: known already.
 * start = typed already: { amount, paidBy, date, note }; it stays when another person or Wages is tapped (29 Dec 2026).
 * existing = the entry this one is written over (Change).
 * onSaved(entry, text) after the money is saved (the sheet closes itself).
 */
export function openStaffMoneyPick(app, type, { place = null, both = false, start = {}, existing = null, worker = null, onSaved } = {}) {
    if (!can('workers')) { app?.showToast?.(lockedText('Staff')); return null; }
    let picked = worker;
    let typed = start;
    let form = null;
    const sheet = openSheet({ title: both ? 'Money to staff' : type === 'advance' ? 'Staff advance' : 'Wages', sub: 'Who?', ic: type === 'advance' ? 'hand-coins' : 'indian-rupee' });
    const here = (w) => !place || (place === 'office' ? !w.rigId : w.rigId === place);
    let query = '';
    const find = input('smpFind', { type: 'search', placeholder: 'Search name, ID or mobile', 'aria-label': 'Search staff' });
    const names = el('div', { class: 'smp-names' });
    let drawNames = () => {};
    find.addEventListener('input', () => { query = find.value.trim().toLowerCase(); drawNames(); });

    function render() {
        if (form) typed = form.typed();
        const mine = byWorker(readAttendance(), readCash());
        const people = mostPaidFirst(readWorkers().filter((w) => w && isActive(w) && here(w)), readCash());
        const w = people.find((x) => x.id === picked) || null;
        const bal = w ? ledger(w, ...mine(w.id)).balance : 0;
        sheet.setSub(w ? workerLabel(w) : 'Who?');
        const one = (p) => {
            const b = balanceWords(ledger(p, ...mine(p.id)).balance);
            return el('button', { type: 'button', class: `smp-p${p.id === picked ? ' is-on' : ''}`, 'aria-pressed': String(p.id === picked), onclick: () => { picked = p.id; render(); } }, [
                workerAvatar(p, 'sf-av', 28),
                el('span', { class: 'smp-t' }, [el('strong', { text: p.name }), el('small', { class: `sf-money ${b.cls}`, text: `${b.label} ${b.amount}` })])
            ]);
        };
        const many = people.length >= MANY;
        drawNames = () => {
            const hit = query ? people.filter((p) => `${p.name} ${p.code || ''} ${p.phone || ''}`.toLowerCase().includes(query)) : people;
            const groups = many && !place && visibleRigs().length > 1 ? groupByRig(hit) : [['', hit]];
            names.replaceChildren(...(hit.length
                ? groups.flatMap(([rig, list]) => [rig ? label(rig, list.length) : null, el('div', { class: 'smp-grid' }, list.map(one))]).filter(Boolean)
                : [el('p', { class: 'tt-empty', text: 'Nobody with this name.' })]));
        };
        const chosen = () => el('button', { type: 'button', class: 'rp-line smp-one', 'aria-label': `${workerLabel(w)}. Choose another person`, onclick: () => { picked = null; query = find.value = ''; render(); } }, [
            workerAvatar(w, 'sf-av', 28),
            el('strong', { text: [w.name, w.rigId && visibleRigs().length > 1 ? rigById(w.rigId)?.name : ''].filter(Boolean).join(' · ') }),
            el('small', { text: 'Change' }), icon('chevron-down')
        ]);
        if (people.length && !(many && w)) drawNames();
        form = w ? moneyForm(app, w, type, {
            start: typed, existing,
            suggested: type === 'wage' && bal > 0 ? bal : '',
            onCancel: () => { picked = null; render(); },
            onSaved: (entry, text) => {
                sheet.close();
                window.dispatchEvent(new CustomEvent('drillrig:cash-changed'));
                onSaved?.(entry, text);
            }
        }) : null;
        sheet.body.replaceChildren(...[
            both ? seg('smpType', [{ key: 'advance', label: 'Advance' }, { key: 'wage', label: 'Wages' }], type, (k) => { type = k; render(); }) : null,
            many && !w ? find : null,
            people.length ? (many && w ? chosen() : names) : el('div', {}, [
                el('p', { class: 'tt-empty', text: 'No staff here yet.' }),
                btn('Add staff', { kind: 'pri', ic: 'user-plus', cls: 'tt-wide', onclick: () => openAddStaff(app, { rigId: place && place !== 'office' ? place : null, onDone: (x) => { picked = x.id; render(); } }) })
            ]),
            form
        ].filter(Boolean));
        paintIcons();
        if (w) setTimeout(() => sheet.body.querySelector('input[id^="atAmt"]')?.focus(), 60);
    }
    render();
    return sheet;
}
