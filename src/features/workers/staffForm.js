// The ONE staff form (owner, 20 Dec 2026: one form per thing; other screens link to it).
// Add staff (Staff page), Edit (staff person page) and the Workers list all use this.
//   Must: name (mobile is optional: some labour have no phone). Work: type, rig (new rigs: only in Menu → Rigs & vehicles),
//   pay per day or per month, joined on, when wages are paid, advance already with them.
//   Address & reference. More details: Aadhaar (kept locked in the cloud, idLock.js), driving licence, + chips (bank / UPI, emergency
//   contact, blood group, date of birth, your own field).
// Logic and checks: workersMath.makeWorker.
import { STORAGE_KEYS, storage } from '../../data/storage.js';
import { getAccess, getRole, visibleRigs, rigById } from '../../cloud/access.js';
import { el, btn, field, input, seg } from '../../ui/sheet.js';
import { phoneBox } from '../../ui/phoneBox.js';
import { rigPick } from '../../ui/rigPick.js';
import { svg3d } from '../../ui/icons3d.js';
import { masked, spaced } from './aadhaar.js';
import { saveId } from './idLock.js';
import { appReady } from './staffAppStore.js';
import { WORKER_TYPES, EXTRA_FIELDS, makeWorker, wageEntryOn, todayYmd } from './workersMath.js';
import { PAY_CYCLES, payCycleOf } from './attendanceMath.js';
import { rigKey } from '../../cloud/moved.js';
import { movedStaff } from '../units/movedSync.js';

export const readWorkers = () => storage.getList(STORAGE_KEYS.workers) || [];

export function saveWorkers(app, list) {
    if (app?.saveToStorage) return app.saveToStorage(STORAGE_KEYS.workers, list);
    storage.setList(STORAGE_KEYS.workers, list);
    return true;
}

const PAY_KINDS = [{ key: 'day', label: 'Per day' }, { key: 'month', label: 'Per month' }];

/**
 * The form element.
 *   existing  the worker being edited (null = new)
 *   rigId     rig picked first for a new person
 *   type      work picked first for a new person (Work details + Add operator: 'operator')
 *   onSaved(worker, isNew)   after saving
 *   onCancel  shows a Cancel button when given
 */
export function staffForm(app, { existing = null, rigId: firstRig = null, type: firstType = 'operator', onSaved, onCancel } = {}) {
    const uid = existing ? String(existing.id || '').slice(-6) : 'new';
    const id = (k) => `sf${k}${uid}`;
    const manager = getRole() === 'manager';
    let type = existing?.type || firstType;
    let payCycle = existing ? payCycleOf(existing) : 'daily';
    const wageNow = existing ? wageEntryOn(existing) : null;
    let payKind = Number(wageNow?.perMonth) > 0 ? 'month' : 'day';
    let rigId = existing ? (existing.rigId || '') : (firstRig || visibleRigs()[0]?.id || '');

    const name = input(id('Name'), { type: 'text', maxlength: '80', placeholder: 'e.g. Kumar', value: existing?.name || '' });
    const phone = phoneBox(app, id('Phone'), { placeholder: 'Leave empty if no phone', value: existing?.phone });
    const amount = input(id('Amt'), { 'data-money': '1', type: 'number', inputmode: 'numeric', min: '0', step: '10', placeholder: 'e.g. 800', value: wageNow ? (Number(wageNow.perMonth) || Number(wageNow.perDay) || '') : '' });
    const amountLabel = el('label', { for: amount.id });
    const payHint = el('small', { class: 'tt-hint' });
    const paintPay = () => {
        amountLabel.textContent = payKind === 'month' ? 'Monthly salary (₹)' : 'Daily wage (₹)';
        amount.placeholder = payKind === 'month' ? 'e.g. 15000' : 'e.g. 800';
        payHint.textContent = payKind === 'month' ? 'Only absent days are cut (salary ÷ days in the month). Holidays are paid.' : '';
        payHint.hidden = payKind !== 'month';
    };
    paintPay();
    const joined = input(id('Join'), { type: 'date', value: existing?.joinedOn || todayYmd(), max: todayYmd() });
    const wageFrom = existing ? input(id('From'), { type: 'date', value: todayYmd() }) : null;
    const opening = input(id('Open'), { 'data-money': '1', type: 'number', inputmode: 'numeric', min: '0', step: '100', placeholder: 'e.g. 5000 (leave empty if none)', value: existing?.opening?.amount || '' });
    const address = input(id('Addr'), { type: 'text', maxlength: '200', placeholder: 'e.g. 12, North Street, Kangeyam', value: existing?.address || '' });
    const refName = input(id('RefN'), { type: 'text', maxlength: '80', placeholder: 'Who sent them', value: existing?.refName || '' });
    const refPhone = phoneBox(app, id('RefP'), { placeholder: 'Optional', value: existing?.refPhone });
    // The full number is never on the phone: the box is empty, with the last 4 digits as a hint.
    const kept = masked(existing);
    let dropId = false;
    const aadhaar = input(id('Aad'), { type: 'text', inputmode: 'numeric', maxlength: '14', placeholder: kept || '12 digits' });
    aadhaar.addEventListener('input', () => { const at = aadhaar.selectionStart === aadhaar.value.length; if (at) aadhaar.value = spaced(aadhaar.value).slice(0, 14); });
    const idHint = el('small', { class: 'tt-hint' });
    const idOff = kept ? el('button', { type: 'button', class: 'sf-id-off', onclick: () => { dropId = !dropId; paintId(); } }) : null;
    function paintId() {
        aadhaar.disabled = dropId;
        if (dropId) aadhaar.value = '';
        aadhaar.placeholder = dropId ? 'Removed when you save' : kept || '12 digits';
        idHint.textContent = !getAccess() ? 'Sign in to keep it: it is locked in the cloud, never on a phone.' : kept && !dropId ? 'Locked in the cloud. Type 12 digits only to change it.' : 'Kept locked in the cloud, only the owner can open it. Needs signal.';
        if (idOff) idOff.textContent = dropId ? 'Keep it' : 'Remove it';
    }
    paintId();
    const licence = input(id('Lic'), { type: 'text', maxlength: '30', placeholder: 'e.g. TN39 2019 0012345', value: existing?.licence || '' });

    // Rig: the rigs this person may use (managers keep staff on their own rigs).
    const rigBox = el('div', { class: 'sf-rigs' });
    const moveHint = el('p', { class: 'tt-hint sf-move', hidden: true });
    const newRig = () => (type === 'office' && !manager ? null : rigId || null);
    /** Another rig picked for someone who is here already: say from when, and that their money goes along. */
    function paintMove() {
        const moves = Boolean(existing) && rigKey(existing.rigId) !== rigKey(newRig());
        moveHint.hidden = !moves;
        if (moves) moveHint.textContent = `From today. Days before stay with ${existing.rigId ? rigById(existing.rigId)?.name || 'the old rig' : 'Office'}; the advance or salary still open goes along.`;
    }
    function paintRigs() {
        drawRigs();
        paintMove();
    }
    function drawRigs() {
        const rigs = visibleRigs();
        // Office staff work in the office: no rig question, saved with no rig (a manager keeps staff on their own rigs).
        if (type === 'office' && !manager) { rigBox.replaceChildren(el('p', { class: 'tt-hint sf-office', text: 'Works in the office. No rig needed. Salary goes under Office.' })); return; }
        // One rig: nothing to ask, they work on it. (Someone saved without a rig keeps the question.)
        if (rigs.length === 1 && rigId === rigs[0].id) { rigBox.replaceChildren(); return; }
        const options = [...rigs.map((r) => ({ key: r.id, label: r.name })), ...(manager ? [] : [{ key: '', label: rigs.length ? 'Office' : 'No rig' }])];
        if (!options.some((o) => o.key === rigId)) rigId = options[0]?.key ?? '';
        rigBox.replaceChildren(...[
            rigs.length ? el('span', { class: 'tt-mini', text: 'Rig' }) : null,
            options.length > 1 ? rigPick(id('Rig'), options, rigId, (v) => { rigId = v; paintMove(); }, { title: 'Works on which rig?' }) : null
        ].filter(Boolean));
    }
    paintRigs();

    // + chips: each opens its box; a box with a value is open from the start.
    const extraInputs = {};
    const extraBoxes = EXTRA_FIELDS.map((f) => {
        const ph = f.type === 'mobile' ? phoneBox(app, id(f.key), { placeholder: 'Optional', value: existing?.[f.key] }) : null;
        const inp = ph?.input || input(id(f.key), { type: f.type || 'text', maxlength: String(f.max), placeholder: f.placeholder || '', value: existing?.[f.key] || '' });
        extraInputs[f.key] = ph || inp;
        const box = field(inp.id, f.label, ph?.el || inp);
        box.hidden = !existing?.[f.key] && !existing?.[f.with];
        return { f, box };
    });
    const ownList = el('div', { class: 'sf-own' });
    const ownRow = (o = { label: '', value: '' }) => {
        const n = ownList.children.length;
        const lab = input(id(`OwnL${n}`), { type: 'text', maxlength: '40', placeholder: 'e.g. PAN', value: o.label, 'aria-label': 'Field name' });
        const val = input(id(`OwnV${n}`), { type: 'text', maxlength: '100', placeholder: 'Value', value: o.value, 'aria-label': 'Value' });
        const row = el('div', { class: 'sf-own-row' }, [lab, val, el('button', { type: 'button', class: 'tt-icon-btn', 'aria-label': 'Remove this field', text: '✕', onclick: () => row.remove() })]);
        ownList.append(row);
        return lab;
    };
    (existing?.own || []).forEach((o) => ownRow(o));
    const chips = el('div', { class: 'sf-chips' });
    const paintChips = () => chips.replaceChildren(
        ...extraBoxes.filter((x) => x.box.hidden && !x.f.with).map((x) => el('button', { type: 'button', class: 'sf-chip-add', text: `+ ${x.f.label}`, onclick: () => { extraBoxes.forEach((y) => { if (y === x || y.f.with === x.f.key) y.box.hidden = false; }); paintChips(); extraInputs[x.f.key].focus(); } })),
        el('button', { type: 'button', class: 'sf-chip-add', text: '+ Your own field', onclick: () => ownRow().focus() })
    );
    paintChips();

    const err = el('p', { class: 'tt-msg', role: 'alert', hidden: true });
    const save = btn(existing ? 'Save' : 'Add staff', {
        kind: 'pri', ic: 'check', cls: 'tt-wide',
        onclick: async () => {
            const list = readWorkers();
            const extra = Object.fromEntries(EXTRA_FIELDS.map((f) => [f.key, extraInputs[f.key].value]));
            const own = [...ownList.querySelectorAll('.sf-own-row')].map((r) => { const [l, v] = r.querySelectorAll('input'); return { label: l.value, value: v.value }; });
            const res = makeWorker({
                name: name.value, type, phone: phone.value, rigId: newRig(),
                payKind, amount: amount.value, wageFrom: wageFrom ? wageFrom.value : joined.value, joinedOn: joined.value, payCycle,
                opening: opening.value, address: address.value, refName: refName.value, refPhone: refPhone.value,
                aadhaar: aadhaar.value, licence: licence.value, ...extra, own
            }, { existing, workers: list });
            if (res.error) { err.hidden = false; err.textContent = res.error; err.scrollIntoView?.({ block: 'center', behavior: 'smooth' }); return; }
            // Another rig: where they were, what is open there and today's mark go along (units/movedSync.js).
            // The Aadhaar number first: it goes to the cloud, the record gets only its last 4 digits. No signal: the rest is saved.
            let idNote = '';
            const typed = aadhaar.value.trim() || (dropId ? '' : existing?.aadhaar || '');
            if (typed || dropId) {
                save.disabled = true;
                try {
                    const last = await saveId(res.worker.id, typed);
                    delete res.worker.aadhaar;
                    if (last) res.worker.aadhaarLast4 = last; else delete res.worker.aadhaarLast4;
                } catch (e) { idNote = `The Aadhaar number was not ${dropId ? 'removed' : 'kept'}. ${e.message}`; }
                save.disabled = false;
                if (!save.isConnected) return; // closed while it was sending: nothing else was saved
            }
            const { worker, attendance } = movedStaff(existing, res.worker, { attendance: storage.getList(STORAGE_KEYS.attendance) || [], cash: storage.getList(STORAGE_KEYS.cash) || [] });
            const now = readWorkers(); // again: something may have come while the number was sent
            const next = existing ? now.map((w) => (w.id === existing.id ? worker : w)) : [worker, ...now];
            if (!saveWorkers(app, next)) return;
            if (attendance) { if (app?.saveToStorage) app.saveToStorage(STORAGE_KEYS.attendance, attendance); else storage.setList(STORAGE_KEYS.attendance, attendance); }
            onSaved?.(worker, !existing);
            if (idNote) app?.showToast?.(`⚠️ ${idNote}`);
        }
    });

    const typeSeg = seg(id('Type'), WORKER_TYPES.map((t) => ({ key: t.key, label: t.label })), type, (v) => { type = v; paintRigs(); });
    typeSeg.classList.add('wrk-seg');
    typeSeg.querySelectorAll('label').forEach((l) => {
        const key = l.querySelector('input').value;
        l.classList.add(`wrk-${key}`);
        l.querySelector('span').insertAdjacentHTML('beforebegin', svg3d(`worker-${key}`, 24));
    });
    const sec = (t) => el('span', { class: 'sf-sec', text: t });
    return el('div', { class: 'tt-form sf-form' }, [
        field(name.id, 'Name *', name),
        field(phone.id, 'Mobile number (optional)', phone.el),
        sec('Work'),
        typeSeg,
        rigBox,
        moveHint,
        el('span', { class: 'tt-mini', text: 'Pay' }),
        seg(id('Kind'), PAY_KINDS, payKind, (v) => { payKind = v; paintPay(); }),
        el('div', { class: 'tt-fields is-half' }, [
            el('div', { class: 'tt-field' }, [amountLabel, amount]),
            wageFrom ? field(wageFrom.id, 'New pay from', wageFrom) : field(joined.id, 'Joined on', joined)
        ]),
        payHint,
        el('span', { class: 'tt-mini', text: 'Wages paid' }),
        seg(id('Cycle'), PAY_CYCLES, payCycle, (v) => { payCycle = v; }),
        existing ? field(joined.id, 'Joined on', joined) : null,
        field(opening.id, 'Advance already with them (₹)', opening, 'Money they took before you added them here. It does not come out of today’s cash.'),
        sec('Address & reference'),
        field(address.id, 'Address', address),
        field(refName.id, 'Reference name', refName), field(refPhone.id, 'Reference mobile', refPhone.el),
        sec('More details (only if you want)'),
        el('div', { class: 'tt-field' }, [el('span', { class: 'sf-id-top' }, [el('label', { for: aadhaar.id, text: 'Aadhaar number' }), idOff]), aadhaar, idHint]),
        field(licence.id, 'Driving licence number', licence),
        ...extraBoxes.map((x) => x.box),
        ownList,
        chips,
        existing || !appReady() ? null : el('p', { class: 'ln-p sf-app-hint', text: getRole() === 'owner' ? 'They can see their own days and salary on their phone, every day. After you save, send them the link.' : 'They can see their own days and salary on their phone, every day. The owner sends them the link.' }),
        err,
        onCancel ? el('div', { class: 'tt-acts is-two' }, [btn('Cancel', { onclick: () => onCancel() }), save]) : save
    ]);
}
