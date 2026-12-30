// Work details of a saved Final Bill — owner and managers (managers change saved ones only when the
// owner allows it), never on the customer's bill (owner pick A, 15 Dec 2026).
// One page, ready to save (owner pick, canvas "Work details after a bore", 25 Dec 2026; before that 3 steps):
//   Hour meter now   the only thing to type. "It was 4,182.5 before this bore" = the last close (locked for managers);
//                    hours and ft/hr of NEW drilling; the compressor's service warnings right here.
//   Operator         the one whose turn it is (nextOperator): the other one after every bore; both, or somebody else, with
//                    Change (owner, 29 Dec 2026). The other workers and attendance are not asked here: Staff > Mark today.
//                    Bills saved before 25 Dec 2026 keep their helpers.
//   Bit, Hammer      the ones used last on this rig (toolStep.js). Each its own row and its own page. A bit starts 0.5 mm
//                    smaller than at its last bore and never bigger.
//                    Change opens that one page (team = the operator / bit / hammer); a tap on an operator, or Done, comes back here.
//   Saved            this bore in numbers, faster or slower than usual, "Needs attention", Make the new bill.
// Opens from the "Bill saved" screen, the saved bill's pop-up, Work log and the New Bill gate.
// Saved on the bill as bill.work (workMath.cleanWork) — old fields (helperIds, casing feet, water, bit mm) are kept when present.
// OB hammer (owner, 30 Dec 2026): its row is there when the bill has casing pipe and the rig has one; its feet come from the bill.
import { STORAGE_KEYS } from '../../data/storage.js';
import { isHired } from '../../core/hired.js';
import { isOwnerOrLocal, getRole, can } from '../../cloud/access.js';
import { billRigId, multiRig } from '../team/rigFilter.js';
import { el, openSheet, btn } from '../../ui/sheet.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { monthName } from '../../ui/ledger.js';
import { lineBox, lineBtn, lineRow } from '../../ui/lineRow.js';
import { slot3d } from '../../ui/icons3d.js';
import { compColor } from '../../ui/compressorArt.js';
import { readWorkers, openAddStaff } from '../workers/workersUI.js';
import { workerAvatar } from '../workers/workerLook.js';
import { rigOnDay } from '../workers/attendanceMath.js';
import { readTools, billOfTool } from '../tools/toolsUI.js';
import { toolStep } from './toolStep.js';
import { toolFeet } from '../tools/toolLife.js';
import { KINDS, artOf, chipName, isKind, shortDate, shortName, toolLimits } from '../tools/toolsMath.js';
import { cleanWork, checkWork, boreSpeed, speedTone, SPEED, closeAfter, closeBefore, lastWorkBefore, nextOperator, cachedToolUsage, avgSpeed, operatorStats, meterText, boresLeft, toolPoints } from './workMath.js';
import { readVehicles, putVehicle, unitRigs, canSeeVehicles } from '../units/unitsUI.js';
import { compressorFromWork, compressorOn, meterStartFrom, startReading, unitOf } from '../units/unitMath.js';
import { wasOnRig } from '../../cloud/moved.js';
import { openCompressor, compressorAlerts, compressorRigOf } from '../units/compressorPage.js';
import { rigDiesel, dieselFor, tankAfter } from '../stock/dieselRate.js';
import { vehLabel } from '../stock/dieselForm.js';
import { openOperator, operatorWords } from './operators.js';
import { openBoreReport, canSeeWorkReport } from '../report/boreReportUI.js';

const LOCAL_RIG = 'local';
const isFinal = (b) => (b?.snapshot?.docType || 'QUOTATION') === 'INVOICE';
const n1 = (v) => (Math.round(Number(v) * 10) / 10).toLocaleString('en-IN');
const dayOfBill = (b) => String(b.billDate || b.createdAt || '').slice(0, 10) || todayYmd();
const todayYmd = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

/**
 * The close reading moves the rig's compressor hour meter up (owner, 18 Dec 2026); a rig without a
 * compressor gets one (with its service items on). Only people who may change vehicles (owner,
 * manager, office with Stock). Returns { vehicle, created } after saving, or null.
 */
function compressorMeter(app, bill, work) {
    if (!work || work.compEnd === null || work.compEnd === undefined || !canSeeVehicles()) return null;
    const res = compressorFromWork(readVehicles(), compressorRigOf(bill), work.compEnd, { day: dayOfBill(bill) });
    if (!res.vehicle) return null;
    if (res.changed && !putVehicle(app, res.vehicle)) return null;
    return { vehicle: res.vehicle, created: !!res.created };
}

export const canWork = () => isOwnerOrLocal() || ['manager', 'driver'].includes(getRole());
/** May this person change the work details already saved on a bill? Owner: yes. Manager: only when
 *  the owner switched on "Managers can edit work details" (Team › Rules). Adding new ones: always. */
export const canEditWork = (app, bill) => isOwnerOrLocal() || (canWork() && (!bill?.work || app?.brand?.workEditManagers === true));
/** Does this bill take work details? */
/** A hired rig's bore has no work details of ours (core/hired.js). */
export const takesWork = (bill) => !!bill && !bill.deleted && isFinal(bill) && !isHired(bill);

/** The operators of a bore, one or two of them. */
const opsOf = (work, workers = readWorkers()) => [work?.operatorId, work?.operator2Id].map((id) => id && workers.find((w) => w.id === id)).filter(Boolean);
const and = (list) => list.map((w) => w.name).join(' and ');

const hrs = (h) => `${n1(h)} ${Number(h) === 1 ? 'hr' : 'hrs'}`;

/** "Kumar · 6.5 hrs · 100 ft/hr · KB-1023" for rows and the saved bill. */
export function workLine(work, snap, workers = readWorkers(), tools = readTools()) {
    if (!work) return '';
    const parts = [];
    const ops = opsOf(work, workers);
    if (ops.length) parts.push(and(ops));
    const sp = boreSpeed(work, snap);
    if (sp.hours !== null) parts.push(hrs(sp.hours), `${sp.perHr} ft/hr`);
    const bits = (work.bits || []).filter((b) => b?.toolId);
    const bit = bits[0] && tools.find((t) => t.id === bits[0].toolId);
    if (bit) parts.push(chipName(bit) + (bits.length > 1 ? ` +${bits.length - 1}` : ''));
    return parts.join(' · ') || 'Filled';
}

/** A 3D picture (the thing's one picture everywhere) or its line icon. */
const art = (name, size, cls = 'wk-art', color) => slot3d(cls, name, size, color) || el('span', { class: cls }, [icon(name)]);

/**
 * title: another title for the popup (the New Bill gate). skip: { text, go } = a second button under Save
 * (Skip this time), or { note } = a small line there.
 */
export function openWorkPage(app, billId, { onSaved, onNewBill, onClose, title = 'Work details', skip = null } = {}) {
    if (!canWork()) return null;
    const bill0 = (app.history || []).find((b) => b.id === billId);
    if (!takesWork(bill0)) return null;
    const snap = bill0.snapshot || {};
    const rigOf = (b) => (multiRig() ? billRigId(b) : null);
    const rig = rigOf(bill0);
    const onRig = (x) => !multiRig() || !x.rigId || x.rigId === LOCAL_RIG || x.rigId === rig;
    const day = dayOfBill(bill0);

    const old = bill0.work || null;
    const prev = lastWorkBefore(app.history, bill0, { rigOf });
    // Typed in later: what was on this rig on the day of the bore comes first, then what is on it now.
    // (A manager with one rig: only something that moved can have been on another rig that day.)
    const then = (t) => (t.rigLog?.length ? wasOnRig(t, billRigId(bill0), day) : onRig(t));
    const tools = () => readTools().filter((t) => t && (t.status || 'active') === 'active' && (onRig(t) || then(t))).sort((a, b) => then(b) - then(a));
    const keepActive = (id, kind) => (id && tools().some((t) => t.id === id && isKind(t, kind)) ? id : '');
    const firstOf = (kind, ok = () => true) => (tools().filter((t) => isKind(t, kind) && ok(t))[0]?.id || '');
    const lastBit = prev ? [...(prev.bits || [])].reverse().find((b) => b?.toolId)?.toolId : '';
    const lastHammer = prev ? (prev.hammer2Id || prev.hammerId) : '';
    // The OB hammer comes by itself: the one of the bore before, else the rig's own if it was there on the day of this bore.
    const obNow = () => keepActive(prev?.obHammerId, 'ob') || firstOf('ob', (t) => String(t.firstUsedOn || t.purchasedOn || '') <= day);

    // First bore with work details on this rig: Start comes from the compressor in Vehicles.
    const fromVehicles = () => {
        if (!canSeeVehicles()) return null;
        if ((app.history || []).some((b) => b && !b.deleted && b.work && b.work.compEnd !== null && b.work.compEnd !== undefined && b.work.compEnd !== '' && rigOf(b) === rig)) return null;
        if (!unitRigs().length) return null;
        return meterStartFrom(compressorOn(readVehicles(), compressorRigOf(bill0), day), day);
    };
    // Start = the close of the rig's bore before; another compressor since then = that one's own meter.
    const seeComp = canSeeVehicles() && unitRigs().length > 0;
    const compressor = () => (seeComp ? compressorOn(readVehicles(), compressorRigOf(bill0), day) : null);
    const autoStart = old ? null : startReading(compressor(), closeBefore(app.history, bill0, { rigOf }), day, seeComp ? unitOf(readVehicles(), compressorRigOf(bill0))?.compLeft : '') ?? fromVehicles();

    // Operators of this rig, now or on the day of the bore.
    const isOp = (w) => (w?.type || 'operator') === 'operator';
    const wasHere = (w) => (w.rigLog?.length ? rigOnDay(w, day) === billRigId(bill0) : onRig(w));
    const staff = () => readWorkers().filter((w) => w && isOp(w) && w.status !== 'left' && (onRig(w) || wasHere(w)))
        .sort((a, b) => String(a.name).localeCompare(String(b.name)));

    // What the page holds (strings, like the inputs).
    const d = old ? {
        compStart: old.compStart ?? '', compEnd: old.compEnd ?? '',
        operatorId: old.operatorId || '', operator2Id: old.operator2Id || '',
        hammerId: old.hammerId || '', hammerChangeFt: old.hammerChangeFt ?? '', hammer2Id: old.hammer2Id || '',
        obHammerId: old.obHammerId || obNow(),
        bits: (old.bits || []).length ? old.bits.map((b) => ({ ...b, sure: b.mm })) // saved before: asked only when it is changed
             : [{ toolId: '' }],
        note: old.note || ''
    } : {
        compStart: autoStart ?? '', compEnd: '',
        operatorId: '', operator2Id: '',
        hammerId: keepActive(lastHammer, 'hammer') || firstOf('hammer'), hammerChangeFt: '', hammer2Id: '', obHammerId: obNow(),
        bits: [{ toolId: keepActive(lastBit, 'bit') || firstOf('bit') }],
        note: ''
    };
    const turn = old ? '' : nextOperator(app.history, bill0, staff().filter(wasHere).map((w) => w.id), { rigOf }) || '';
    if (!old) d.operatorId = turn;
    d.compStart = d.compStart === null || d.compStart === undefined ? '' : String(d.compStart);
    d.compEnd = d.compEnd === null || d.compEnd === undefined ? '' : String(d.compEnd);
    const startWasAuto = !old && d.compStart !== '';
    const nextClose = closeAfter(app.history, bill0, { rigOf }); // this bore is typed in late, or changed later
    // Start is locked for managers once it has a value: the last close on this rig, or what is saved
    // (owner pick 2-A, 16 Dec 2026). Only the owner changes it. First bore on a rig: anyone types it.
    const startLocked = !isOwnerOrLocal() && (old ? (old.compStart !== null && old.compStart !== undefined && old.compStart !== '') : startWasAuto);

    const ro = !canEditWork(app, bill0);
    const limits = toolLimits(app.brand);
    const toolById = (id) => readTools().find((t) => t.id === id);
    let step = ro ? 'view' : 'home'; // home | team | bit | hammer | ob | done | view
    let startOpen = d.compStart === '' && !startLocked; // the reading before this bore is asked too
    let noteOpen = !!d.note;
    let saved = null; // { rec, comp, created } after Save
    const go = (to) => { step = to; sheet.say(''); render(); sheet.scroller?.scrollTo?.({ top: 0 }); };

    const sheet = openSheet({
        title,
        sub: [`#${bill0.billNo || ''}`, bill0.custName || 'Customer', title === 'Work details' ? `${Number(snap.totalDepth) || 0} ft` : shortDate(day)].join(' · '),
        ic: 'clipboard-list', // Work details = Work log's picture; hard-hat is for people
        onClose: () => onClose?.(),
        // Phone back: from Team, Bit or Hammer to the page.
        onBack: () => { if (['team', 'bit', 'hammer', 'ob'].includes(step)) { go('home'); return true; } return false; }
    });
    sheet.body.closest('.tt-sheet')?.classList.add('is-wk');
    // A red line ("type a depth between ...") goes as soon as the number is changed.
    sheet.body.addEventListener('input', () => sheet.say(''));
    sheet.body.addEventListener('click', (e) => { if (e.target.closest?.('.wkp-step')) sheet.say(''); });

    const speedNow = () => boreSpeed({ compStart: d.compStart === '' ? null : d.compStart, compEnd: d.compEnd === '' ? null : d.compEnd }, snap);
    const closeBad = () => d.compStart !== '' && d.compEnd !== '' && Number(d.compEnd) < Number(d.compStart);

    function foot(kids) { return el('div', { class: 'wk-foot' }, kids.filter(Boolean)); }
    /** One warning row (same look for compressor, bit and hammer). */
    function warn(state, artName, title, sub, action = null) {
        return el(action ? 'button' : 'div', { class: `wk-warn is-${state}`, ...(action ? { type: 'button', onclick: action.go } : {}) }, [
            art(artName, 30, 'wk-warn-art'),
            el('span', { class: 'wk-warn-t' }, [el('strong', { text: title }), sub ? el('small', { text: sub }) : null]),
            action ? el('span', { class: 'wk-warn-go', text: action.text }) : null
        ]);
    }
    const rigName = () => (unitRigs().find((r) => r.id === compressorRigOf(bill0))?.name || 'Rig 1');

    // ---- the page: the meter, then what is known already
    const saveBtn = btn('Save', { kind: 'pri', ic: 'check', cls: 'tt-wide wk-save', onclick: () => save() });
    const meterOut = el('div', { class: 'wk-out', 'aria-live': 'polite' });
    /** Hours and ft/hr under the box; painted alone while a number is typed, the box is never replaced. */
    function paintMeter() {
        const sp = speedNow();
        const bad = closeBad();
        let res;
        if (bad) res = el('p', { class: 'wk-res is-bad', text: 'Less than before this bore. Check the reading.' });
        else if (sp.hours !== null) {
            const speed = sp.newFt > 0 ? `${sp.perHr.toLocaleString('en-IN')} ft/hr` : '0 ft/hr (no new drilling)';
            const odd = nextClose && Number(d.compEnd) > nextClose.value ? `Bill #${nextClose.billNo} after this one ended at ${n1(nextClose.value)}. Check the reading.`
                : sp.hours > 24 ? 'More than 24 hrs for one bore. Check the reading.'
                    : sp.perHr > SPEED.most ? 'Too fast for a rig. Check the reading.' : '';
            res = el('p', { class: `wk-res${odd ? ' is-warn' : ''}`, 'data-speed': odd ? null : speedTone(sp) || null }, [el('strong', { text: `${hrs(sp.hours)} · ${speed}` }), odd ? el('small', { text: odd }) : null]);
        } else res = sp.newFt > 0 ? null : el('p', { class: 'wk-res is-muted', text: 'No new drilling on this bill: only the hours count.' });
        meterOut.replaceChildren(...(res ? [res] : []));
        saveBtn.disabled = bad;
        saveBtn.querySelector('span').textContent = d.compEnd === '' ? 'Save without the hour meter' : 'Save';
    }
    function meterBox(id, label, key) {
        const box = el('input', { type: 'text', inputmode: 'decimal', id, class: 'wk-meter', value: d[key], maxlength: '9', placeholder: '0.0', autocomplete: 'off', 'aria-label': label });
        box.addEventListener('input', () => { const v = meterText(box.value); if (v !== box.value) box.value = v; d[key] = v; sheet.say(''); paintMeter(); });
        return box;
    }
    function meterCard() {
        const c = compressor();
        const before = startOpen ? null : el(startLocked ? 'p' : 'button', { class: 'wk-startline', ...(startLocked ? {} : { type: 'button', 'aria-label': 'Change the reading before this bore', onclick: () => { startOpen = true; render(); document.getElementById('wkStart')?.focus({ preventScroll: true }); } }) }, [
            startLocked ? icon('lock') : null, el('span', { text: `It was ${n1(d.compStart)} before this bore${startLocked ? '. Only the owner can change it' : ''}` }), startLocked ? null : icon('pencil')
        ]);
        return el('section', { class: 'wk-card' }, [
            el('div', { class: 'wk-comp' }, [art('compressor', 52, 'wk-art', compColor(c)), el('span', {}, [el('label', { class: 'wk-h', for: 'wkClose', text: 'Hour meter now' }), before || el('small', { text: `Compressor, ${rigName()}` })])]),
            startOpen ? el('div', { class: 'wk-two' }, [el('span', {}, [el('label', { for: 'wkStart', text: 'Before this bore' }), meterBox('wkStart', 'Hour meter before this bore', 'compStart')]), el('span', {}, [el('label', { for: 'wkClose', text: 'Now' }), meterBox('wkClose', 'Hour meter now', 'compEnd')])])
                : meterBox('wkClose', 'Hour meter now', 'compEnd'),
            meterOut,
            ...compressorAlerts(c).slice(0, 2).map((a) => warn(a.state === 'over' ? 'bad' : 'warn', 'compressor', a.text, c?.hrs ? `Hour meter ${n1(c.hrs.now)} hrs` : '', { text: 'Details ›', go: () => openCompressor(app, { rigId: compressorRigOf(bill0) }) }))
        ].filter(Boolean));
    }
    const change = (has, what, onclick) => { const b = lineBtn(has ? 'Change' : 'Choose', onclick, 'wk-chg'); b.setAttribute('aria-label', `${has ? 'Change' : 'Choose'} ${what}`); return b; };
    /** The operator's feet of the month of this bore, without this bore. */
    const month = day.slice(0, 7);
    const monthWords = () => (month === todayYmd().slice(0, 7) ? 'this month' : `in ${monthName(month)}`);
    const opStats = () => operatorStats(app.history, { month, exceptId: billId });
    const faces = (ops, cls) => (ops.length > 1 ? el('span', { class: 'op-two' }, ops.map((w) => workerAvatar(w, cls))) : workerAvatar(ops[0], cls));
    /** Why they are the one: "Next turn, Selvam drilled the last bore". Saved before: their feet of the month. */
    function operatorSub(ops) {
        if (ops.length > 1) return 'Both drilled this bore';
        const last = old ? [] : opsOf(prev);
        if (last.length && !last.some((w) => w.id === ops[0].id)) return `${ops[0].id === turn ? 'Next turn, ' : ''}${and(last)} drilled the last bore`;
        if (last.length === 1 && staff().length > 1) return 'Drilled the last bore too';
        return operatorWords(opStats().get(ops[0].id), monthWords());
    }
    function operatorRow() {
        const ops = opsOf(d);
        return lineRow({
            art: ops.length ? faces(ops, 'wk-av') : 'worker-operator', cls: 'is-people',
            title: ops.length ? and(ops) : 'Operator',
            sub: ops.length ? operatorSub(ops) : staff().length ? 'Nobody chosen' : 'No operator on this rig yet',
            end: change(ops.length, 'the operator', () => go('team'))
        });
    }
    function toolRow(kind) {
        const bit = kind === 'bit';
        const bits = d.bits.filter((b) => b.toolId);
        const K = KINDS[kind];
        const id = bit ? bits[0]?.toolId : kind === 'ob' ? d.obHammerId : d.hammerId;
        const many = bit ? bits.length : kind === 'hammer' && d.hammerId && d.hammer2Id ? 2 : id ? 1 : 0;
        const t = toolById(id);
        const name = t ? chipName(t) : `Old ${K.one}`;
        const mm = bit ? bits[0]?.mm : null;
        const low = bits.some((b) => b.mm !== null && b.mm !== '' && Number(b.mm) <= limits.bitWarnMm);
        const run = id ? step3.ran(id) : 0;
        const max = !bit && t ? (limits.hammerWarnFt[t.size || '6.5'] || limits.hammerWarnFt['6.5']) : 0;
        const was = bit && id && id === lastBit && !old ? step3.sizes(id, 0).before : null;
        const less = was?.kind === 'bore' && mm ? Math.round((was.mm - mm) * 2) / 2 : 0;
        const sub = !id ? `No ${K.one} chosen` : bit && low ? `At your warning size (${limits.bitWarnMm} mm)` : max > 0 && run >= max ? `Past ${max.toLocaleString('en-IN')} ft` : less > 0 ? `Same bit, ${less} mm less than last time` : kind === 'ob' || (kind === 'hammer' && step3.cased) ? step3.span(kind) : id === (bit ? lastBit : lastHammer) ? `Same ${kind} as last time` : `${run.toLocaleString('en-IN')} ft run`;
        return lineRow({
            art: K.art, cls: `is-${kind}`,
            title: !id ? K.name : many > 1 ? `${many} ${K.many} in this bore` : `${/\b(bit|hammer)\b/i.test(name) ? '' : `${K.name} `}${name}${mm ? `, ${mm} mm` : ''}`,
            sub, end: change(id, `the ${K.one}`, () => (id ? go(kind) : step3.choose(kind)))
        });
    }
    /** Is there an OB hammer to show: casing pipe on the bill, and one on this rig (or picked before). */
    const hasOb = () => step3.cased > 0 && Boolean(d.obHammerId || tools().some((t) => isKind(t, 'ob')));
    function home() {
        const note = noteOpen ? el('input', { type: 'text', class: 'tt-input wk-note', id: 'wkNote', maxlength: '200', value: d.note, placeholder: 'Note: hard rock at 300 ft, water at 380 ft …', 'aria-label': 'Note' }) : null;
        note?.addEventListener('input', () => { d.note = note.value; });
        const ob = hasOb();
        return [
            meterCard(), lineBox([operatorRow(), toolRow('bit'), toolRow('hammer'), ob ? toolRow('ob') : null].filter(Boolean), 'wk-known'),
            ob ? el('p', { class: 'wk-obnote', text: 'The casing feet come from the bill. Nothing to type here.' }) : null,
            note || el('button', { type: 'button', class: 'wk-link', text: '+ Note (water, rock …)', onclick: () => { noteOpen = true; render(); setTimeout(() => document.getElementById('wkNote')?.focus(), 30); } }),
            foot([saveBtn, skip?.go ? btn(skip.text, { cls: 'tt-wide wg-later', onclick: () => skip.go() }) : null, skip?.note ? el('p', { class: 'wg-mini', text: skip.note }) : null])
        ];
    }
    const doneBtn = (onclick = () => go('home')) => btn('Done', { kind: 'pri', cls: 'tt-wide wk-ok', onclick });

    // ---- the operator: a tap picks one (or both) and goes back
    let two = false; // more than two operators on the rig: which two drilled this bore?
    function pickOperator(id, id2 = '') { d.operatorId = id; d.operator2Id = id2; two = false; go('home'); }
    function teamPage() {
        const ops = staff();
        // Saved before with someone who has left, is on another rig or has another job now: still shown.
        for (const id of [d.operator2Id, d.operatorId]) {
            const was = id && !ops.some((w) => w.id === id) && readWorkers().find((x) => x.id === id);
            if (was) ops.unshift(was);
        }
        const stats = opStats();
        const picked = [d.operatorId, d.operator2Id].filter(Boolean);
        const many = two || (picked.length > 1 && ops.length > 2);
        const mark = (cls = '') => el('span', { class: `wk-radio${cls}`, 'aria-hidden': 'true' });
        const row = (art, title, sub, on, onclick) => {
            const r = lineRow({ art, title, sub, end: mark(many ? ' is-many' : ''), cls: `wk-op${on ? ' is-on' : ''}`, onclick });
            r.setAttribute('role', many ? 'checkbox' : 'radio'); r.setAttribute('aria-checked', String(on));
            return r;
        };
        /** Two of them: a third tap takes the place of the one tapped first. */
        const toggle = (id) => {
            const next = picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id].slice(-2);
            [d.operatorId, d.operator2Id] = [next[0] || '', next[1] || ''];
            two = true;
            render();
        };
        const rows = ops.map((w) => row(workerAvatar(w, 'op-av'), w.name, operatorWords(stats.get(w.id), monthWords()), many ? picked.includes(w.id) : picked.length === 1 && picked[0] === w.id, () => (many ? toggle(w.id) : pickOperator(w.id))));
        if (ops.length === 2) {
            // The one whose turn it is first: the next bore goes on from there.
            const pair = picked[0] === ops[1].id ? [ops[1], ops[0]] : ops;
            rows.push(row(faces(ops, 'op-av'), 'Both', `${and(ops)} drilled this bore`, picked.length > 1, () => pickOperator(pair[0].id, pair[1].id)));
        }
        const opBox = ops.length ? lineBox(rows, 'wk-ops') : null;
        if (opBox) { opBox.setAttribute('role', many ? 'group' : 'radiogroup'); opBox.setAttribute('aria-label', 'Operator'); }
        const link = (text, onclick, cls = '') => el('button', { type: 'button', class: `wk-link${cls}`, text, onclick });
        return [
            el('h3', { class: 'wk-title', text: many ? 'Which two drilled this bore?' : 'Who was the operator?' }),
            el('p', { class: 'wk-sub', text: many ? 'Tap two. The feet of this bore are shared, half each.' : ops.length ? 'Tap one. The feet of this bore count for them.' : 'No operator on this rig yet.' }),
            opBox,
            ops.length > 2 ? (many ? link('Only one drilled this bore', () => { two = false; d.operator2Id = ''; render(); }, ' wk-optwo') : link('Two of them drilled this bore', () => { two = true; render(); }, ' wk-optwo')) : null,
            many ? foot([doneBtn(() => { if (picked.length === 1) sheet.say('Tap one more, or "Only one drilled this bore".'); else pickOperator(d.operatorId, d.operator2Id); })]) : null,
            many ? null : btn('Add operator', { ic: 'plus', cls: 'tt-wide wk-addop', onclick: () => openAddStaff(app, { type: 'operator', rigId: billRigId(bill0) || null, onDone: (w) => { if (isOp(w)) pickOperator(w.id); else render(); } }) }),
            d.operatorId && !many ? link('None of them', () => pickOperator(''), ' wk-noop') : null
        ];
    }

    // ---- the bit's page, the hammer's page (toolStep.js)
    const step3 = toolStep({
        app, bill: bill0, d, limits, tools, here: (t) => onRig(t) || then(t),
        lastHammer: old ? '' : lastHammer, rigId: billRigId(bill0) || null, canChange: !ro && can('stock'), render: () => render()
    });
    d.bits.forEach((b, i) => { if (b.toolId && (b.mm === null || b.mm === undefined || b.mm === '')) { b.mm = step3.sizeAt(b.toolId, i); delete b.sure; } });
    const toolPage = (kind) => [step3.card(kind), foot([doneBtn(() => { const why = step3.problem(kind); if (why) sheet.say(why); else go('home'); })])];

    // ---- after Save / view only
    /** Things to look at now: compressor services, the bit at its size, the hammer past its feet. */
    function attention(work, comp) {
        const out = [];
        for (const a of compressorAlerts(comp)) out.push({ art: 'compressor', color: compColor(comp), state: a.state === 'over' ? 'bad' : 'warn', t: 'Compressor', s: a.text, go: () => openCompressor(app, { rigId: compressorRigOf(bill0) }) });
        const usage2 = cachedToolUsage(app.history, app._bigListVersion || 0);
        for (const b of (work?.bits || []).filter((x) => x.toolId)) {
            if (b.mm !== null && b.mm <= limits.bitWarnMm) { const t = toolById(b.toolId); out.push({ art: 'drill', state: 'warn', t: `Bit ${t ? shortName(t) : ''}`, s: `${b.mm} mm · at your warning size (${limits.bitWarnMm} mm)` }); }
        }
        const feet = toolFeet(readTools(), app.history, { sameRig: billOfTool });
        for (const id of [work?.hammerId, work?.hammer2Id, work?.obHammerId].filter(Boolean)) {
            const t = toolById(id);
            const max = t ? (limits.hammerWarnFt[t.size || '6.5'] || limits.hammerWarnFt['6.5']) : 0;
            const r = feet[id]?.feet || usage2[id]?.feet || 0;
            if (t && max > 0 && r >= max) out.push({ art: artOf(t), state: 'warn', t: chipName(t), s: `${r.toLocaleString('en-IN')} ft · past ${max.toLocaleString('en-IN')} ft` });
        }
        return out;
    }
    const attRow = (x) => el(x.go ? 'button' : 'div', { class: `wk-att is-${x.state}`, ...(x.go ? { type: 'button', onclick: x.go } : {}) }, [
        art(x.art, 34, 'wk-att-art', x.color), el('span', { class: 'wk-att-t' }, [el('small', { text: x.t }), el('strong', { text: x.s })]), x.go ? el('span', { class: 'wk-att-go', 'aria-hidden': 'true', text: '›' }) : null
    ]);

    function shareText(rec) {
        const sp = boreSpeed(rec.work, rec.snapshot || {});
        const names = [rec.work.operatorId, rec.work.operator2Id, ...(rec.work.helperIds || [])].map((id) => readWorkers().find((w) => w.id === id)?.name).filter(Boolean);
        const bit = toolById((rec.work.bits || [])[0]?.toolId);
        const hams = [rec.work.hammerId, rec.work.obHammerId].map(toolById).filter(Boolean);
        return [`Work details #${rec.billNo || ''} · ${rec.custName || ''}`, `${Number(rec.snapshot?.totalDepth) || 0} ft${sp.hours !== null ? ` · ${n1(sp.hours)} hrs · ${sp.perHr} ft/hr` : ''}`,
            rec.work.compEnd !== null ? `Hour meter ${n1(rec.work.compStart ?? rec.work.compEnd)} → ${n1(rec.work.compEnd)}` : '',
            names.length ? `Team: ${names.join(', ')}` : '', bit ? `Bit ${chipName(bit)}${(rec.work.bits || [])[0]?.mm ? ` · ${rec.work.bits[0].mm} mm` : ''}` : '', ...hams.map(chipName),
            rec.work.note ? `Note: ${rec.work.note}` : ''].filter(Boolean).join('\n');
    }

    /** What came back for the 10 seconds: this bore in numbers and in words. */
    function doneView() {
        const { rec, comp, created } = saved;
        const w = rec.work;
        const rid = compressorRigOf(bill0);
        const sp = boreSpeed(w || {}, rec.snapshot || {});
        const toComp = () => openCompressor(app, { rigId: rid });
        const tiles = []; const facts = [];
        if (w && sp.hours > 0) {
            const r = canSeeVehicles() ? rigDiesel(app, rid) : null;
            const use = r ? dieselFor(sp.hours, r) : null;
            if (sp.perHr > 0) tiles.push([`${sp.perHr.toLocaleString('en-IN')} ft`, 'per hour', speedTone(sp)]);
            tiles.push([hrs(sp.hours), 'compressor']);
            if (use) tiles.push([`${use.litres.toLocaleString('en-IN')} L`, `diesel, about (${n1(r.perHr)} L/hr)`, '', toComp]);
            if (use?.amount) tiles.push([`₹${use.amount.toLocaleString('en-IN')}`, 'diesel cost, about', '', toComp]);
            const avg = avgSpeed(app.history, { rig, rigOf, exceptId: rec.id });
            if (sp.perHr > 0 && avg) facts.push(['trending-up', sp.perHr > avg ? 'Faster than usual' : sp.perHr < avg ? 'Slower than usual' : 'Same as usual', `Your usual is ${avg.toLocaleString('en-IN')} ft per hour`]);
            const left = r ? tankAfter(app, rid, bill0, w) : null;
            if (left) facts.push(['fuel', `About ${left.level.toLocaleString('en-IN')} L diesel left`, vehLabel(left.vehicle)]);
        }
        const last = (w?.bits || []).filter((b) => b.toolId).at(-1);
        const bit = last && toolById(last.toolId);
        if (bit && last.mm !== null && last.mm > limits.bitWarnMm) {
            const n = boresLeft(toolPoints(app.history)[bit.id], { newMm: bit.newMm, warnMm: limits.bitWarnMm });
            facts.push(['drill', `Bit ${last.mm} mm${n ? `, good for about ${n} more bore${n === 1 ? '' : 's'}` : ''}`, `A message comes at ${limits.bitWarnMm} mm`]);
        }
        for (const op of opsOf(w)) {
            facts.push([workerAvatar(op, 'op-av'), op.name, operatorWords(operatorStats(app.history, { month }).get(op.id), monthWords()), () => openOperator(app, op.id, { month })]);
        }
        const items = w ? attention(w, comp) : [];
        // A rig without a compressor got one from this reading: say so, and where its services go.
        if (created && comp) items.unshift({ art: 'compressor', color: compColor(comp), state: 'new', t: `Compressor added · ${n1(comp.hrs?.now ?? 0)} hrs`, s: 'Add its last service', go: toComp });
        return [
            el('p', { class: 'wk-saved' }, [icon('circle-check'), el('strong', { text: w ? 'Work details saved' : 'Work details cleared' })]),
            tiles.length ? el('div', { class: 'wk-tiles' }, tiles.map(([a, b, tone, onclick]) => el(onclick ? 'button' : 'div', { class: 'wk-tile', 'data-speed': tone || null, ...(onclick ? { type: 'button', onclick } : {}) }, [el('strong', { text: a }), el('small', { text: b })]))) : null,
            items.length ? el('div', { class: 'wk-lbl', text: `Needs attention · ${items.length}` }) : null,
            ...items.map(attRow),
            facts.length ? lineBox(facts.map(([pic, t, s, onclick]) => lineRow({ art: pic, title: t, sub: s, onclick })), 'wk-facts') : null,
            foot([
                btn('Make the new bill', { kind: 'pri', ic: 'plus', cls: 'tt-wide wk-newbill', onclick: () => { sheet.close(); if (onNewBill) onNewBill(); else app.startNewBill?.({ fresh: true }); } }),
                // Owner only (owner pick 20 Dec 2026): the bore's work report, like a bill.
                canSeeWorkReport() && w ? btn('Work report', { ic: 'file-text', cls: 'tt-wide wk-report', onclick: () => openBoreReport(app, rec.id) }) : null,
                !isOwnerOrLocal() && w ? el('a', { class: 'tt-btn tt-wide wk-wa', href: `https://wa.me/?text=${encodeURIComponent(shareText(rec))}`, target: '_blank', rel: 'noopener' }, [icon('message-circle'), el('span', { text: 'Send to owner on WhatsApp' })]) : null,
                btn('Close', { cls: 'tt-wide', onclick: () => sheet.close() })
            ])
        ];
    }

    function viewOnly() {
        const w = old || {};
        const sp = boreSpeed(w, snap);
        const names = [w.operatorId, w.operator2Id, ...(w.helperIds || [])].map((id) => readWorkers().find((x) => x.id === id)?.name).filter(Boolean);
        const bits = (w.bits || []).filter((b) => b.toolId).map((b) => { const t = toolById(b.toolId); return `${t ? shortName(t) : 'Bit'}${b.mm ? ` · ${b.mm} mm` : ''}${b.atFt ? ` (from ${b.atFt} ft)` : ''}`; });
        const hams = [w.hammerId, w.hammer2Id].filter(Boolean).map((id) => { const t = toolById(id); return t ? shortName(t) : 'Hammer'; });
        const obh = toolById(w.obHammerId);
        const row = (a, t, v) => el('div', { class: 'wk-att' }, [art(a, 34, 'wk-att-art', a === 'compressor' ? compColor(compressor()) : undefined), el('span', { class: 'wk-att-t' }, [el('small', { text: t }), el('strong', { text: v || '—' })])]);
        return [
            row('compressor', 'Hour meter', w.compEnd !== null && w.compEnd !== undefined ? `${n1(w.compStart ?? w.compEnd)} → ${n1(w.compEnd)}${sp.hours !== null ? ` · ${n1(sp.hours)} hrs · ${sp.perHr} ft/hr` : ''}` : ''),
            row('hard-hat', 'Team', names.join(', ')),
            row('drill', 'Bit', bits.join(' · ')),
            row('hammer', 'Hammer', hams.join(' · ')),
            obh ? row(KINDS.ob.art, KINDS.ob.name, shortName(obh)) : null,
            w.note ? row('clipboard-list', 'Note', w.note) : null,
            el('p', { class: 'wkp-ro' }, [icon('eye'), el('span', { text: 'View only. The owner can let managers edit saved work details (Team › Rules).' })]),
            foot([btn('Close', { cls: 'tt-wide', onclick: () => sheet.close() })])
        ];
    }

    function render() {
        const kids = (step === 'view' ? viewOnly() : step === 'done' ? doneView() : step === 'team' ? teamPage() : step === 'home' ? home() : toolPage(step)).filter(Boolean);
        sheet.body.replaceChildren(...kids);
        sheet.body.dataset.step = step;
        if (step === 'home') paintMeter();
        paintIcons();
    }

    function save() {
        const idx = (app.history || []).findIndex((b) => b.id === billId);
        if (idx < 0) { sheet.close(); return; }
        const bill = app.history[idx];
        const s = bill.snapshot || {};
        if (startLocked) d.compStart = old ? String(old.compStart ?? '') : String(autoStart ?? ''); // never changed by a manager
        if (closeBad()) { go('home'); sheet.say('The hour meter is less than before this bore.'); return; }
        const repair = s.drillingType === 'repair';
        const work = cleanWork({
            ...(old || {}),
            operatorId: d.operatorId, operator2Id: d.operator2Id,
            compStart: d.compStart, compEnd: d.compEnd,
            hammerId: d.hammerId,
            hammer2Id: d.hammer2Id,
            hammerChangeFt: d.hammer2Id ? d.hammerChangeFt : '',
            bits: d.bits.filter((x, i) => i === 0 || x.toolId),
            obHammerId: hasOb() ? d.obHammerId : old?.obHammerId,
            obFeet: repair ? null : (old?.obFeet ?? null),
            note: d.note
        });
        if (d.bits.some((x) => x.toolId && (x.mm === '' || x.mm === null || x.mm === undefined))) { go('bit'); sheet.say('Enter the bit size (mm).'); return; }
        const bad = ['bit', 'hammer'].find((k) => step3.problem(k));
        if (bad) { go(bad); sheet.say(step3.problem(bad)); return; }
        const problem = checkWork(work, { totalDepth: Number(s.totalDepth) || 0 });
        if (problem) { sheet.say(problem); return; }
        const rec = { ...bill };
        if (work) rec.work = work; else delete rec.work;
        rec.updatedAt = new Date().toISOString();
        app.history[idx] = rec;
        app.saveToStorage(STORAGE_KEYS.history, app.history, []);
        const cm = compressorMeter(app, rec, work);
        const comp = cm?.vehicle || compressor();
        onSaved?.(rec);
        app.onWorkSaved?.(rec);
        saved = { rec, comp, created: !!cm?.created };
        go('done');
    }

    render();
    return sheet;
}
