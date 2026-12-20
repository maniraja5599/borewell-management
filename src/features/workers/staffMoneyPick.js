// Expenses "Staff advance" and "Wages" tiles (owner 20 Dec 2026, canvas Daily expense A2):
// pick who → the ONE money form (moneyForm.js, the same as Give advance / Pay wages on a person's
// page) opens under the names. The entry lands in Expenses for the day AND in that person's account.
import { can, lockedText } from '../../cloud/access.js';
import { el, openSheet } from '../../ui/sheet.js';
import { paintIcons } from '../../ui/icon.js';
import { STORAGE_KEYS, storage } from '../../data/storage.js';
import { readWorkers, openAddStaff } from './workersUI.js';
import { isActive, ledger } from './attendanceMath.js';
import { workerLabel } from './workersMath.js';
import { moneyForm } from './moneyForm.js';
import { balanceWords } from './staffPerson.js';
import { btn } from '../../ui/sheet.js';

const readAttendance = () => storage.getList(STORAGE_KEYS.attendance) || [];
const readCash = () => storage.getList(STORAGE_KEYS.cash) || [];

/**
 * type 'advance' | 'wage'. place: a rig id, 'office' (no rig) or null (everyone this phone sees).
 * onSaved(entry, text) after the money is saved (the sheet closes itself).
 */
export function openStaffMoneyPick(app, type, { place = null, onSaved } = {}) {
    if (!can('workers')) { app?.showToast?.(lockedText('Staff')); return null; }
    let picked = null;
    const sheet = openSheet({ title: type === 'advance' ? 'Staff advance' : 'Wages', sub: 'Who?', ic: type === 'advance' ? 'hand-coins' : 'indian-rupee' });
    const here = (w) => !place || (place === 'office' ? !w.rigId : w.rigId === place);

    function render() {
        const att = readAttendance();
        const cash = readCash();
        const people = readWorkers().filter((w) => w && isActive(w) && here(w));
        const w = people.find((x) => x.id === picked) || null;
        const bal = w ? ledger(w, att, cash).balance : 0;
        sheet.setSub(w ? workerLabel(w) : 'Who?');
        sheet.body.replaceChildren(...[
            people.length ? el('div', { class: 'smp-grid' }, people.map((p) => {
                const b = balanceWords(ledger(p, att, cash).balance);
                return el('button', { type: 'button', class: `smp-p${p.id === picked ? ' is-on' : ''}`, 'aria-pressed': String(p.id === picked), onclick: () => { picked = p.id; render(); } }, [
                    el('span', { class: 'sf-av', 'aria-hidden': 'true', text: String(p.name || '?').trim().slice(0, 2).toUpperCase() }),
                    el('span', { class: 'smp-t' }, [el('strong', { text: p.name }), el('small', { class: `sf-money ${b.cls}`, text: `${b.label} ${b.amount}` })])
                ]);
            })) : el('div', {}, [
                el('p', { class: 'tt-empty', text: 'No staff here yet.' }),
                btn('Add staff', { kind: 'pri', ic: 'user-plus', cls: 'tt-wide', onclick: () => openAddStaff(app, { rigId: place && place !== 'office' ? place : null, onDone: (x) => { picked = x.id; render(); } }) })
            ]),
            w ? moneyForm(app, w, type, {
                suggested: type === 'wage' && bal > 0 ? bal : '',
                onCancel: () => { picked = null; render(); },
                onSaved: (entry, text) => {
                    sheet.close();
                    window.dispatchEvent(new CustomEvent('drillrig:cash-changed'));
                    onSaved?.(entry, text);
                }
            }) : null
        ].filter(Boolean));
        paintIcons();
        if (w) setTimeout(() => sheet.body.querySelector('input[id^="atAmt"]')?.focus(), 60);
    }
    render();
    return sheet;
}
