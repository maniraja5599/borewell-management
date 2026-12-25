// Work details of a saved Final Bill — owner and managers (managers change saved ones only when the
// owner allows it), never on the customer's bill (owner pick A, 15 Dec 2026).
// One page, ready to save (owner pick, canvas "Work details after a bore", 25 Dec 2026; before that 3 steps):
//   Hour meter now   the only thing to type. "It was 4,182.5 before this bore" = the last close (locked for managers);
//                    hours and ft/hr of NEW drilling; the compressor's service warnings right here.
//   Operator         one operator, nobody else (the feet and ft/hr are theirs, owner 25 Dec 2026). The other workers and
//                    attendance are not asked here: Staff > Mark today. Bills saved before that keep their helpers.
//   Bit, Hammer      the ones used last on this rig (toolStep.js). Each its own row and its own page.
//                    Change opens that one page (team = the operator / bit / hammer); a tap on an operator, or Done, comes back here.
//   Saved            this bore in numbers, faster or slower than usual, "Needs attention", Make the new bill.
// Opens from the "Bill saved" screen, the saved bill's pop-up, Work log and the New Bill gate.
// Saved on the bill as bill.work (workMath.cleanWork) — old fields (helperIds, 9″ OB hammer, water, bit mm) are kept when present.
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
import { chipName } from '../tools/toolPick.js';
import { toolStep } from './toolStep.js';
import { toolFeet } from '../tools/toolLife.js';
import { shortDate, toolLimits, NEW_BIT_MM } from '../tools/toolsMath.js';
import { cleanWork, checkWork, boreSpeed, speedTone, closeBefore, lastWorkBefore, nextOperator, cachedToolUsage, lastMm, avgSpeed, operatorStats, meterText, boresLeft, toolPoints } from './workMath.js';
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

/** "Kumar · 6.5 hrs · 100 ft/hr · KB-1023" for rows and the saved bill. */
export function workLine(work, snap, workers = readWorkers(), tools = readTools()) {
    if (!work) return '';
    const parts = [];
    const op = workers.find((w) => w.id === work.operatorId);
    if (op) parts.push(op.name);
    const sp = boreSpeed(work, snap);
    if (sp.hours !== null) parts.push(`${n1(sp.hours)} hrs`, `${sp.perHr} ft/hr`);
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
    const keepActive = (id, kind) => (id && tools().some((t) => t.id === id && t.tool === kind) ? id : '');
    const firstOf = (kind) => (tools().filter((t) => t.tool === kind && (kind === 'bit' || (t.size || '6.5') === '6.5'))[0]?.id || '');
    const lastBit = prev ? [...(prev.bits || [])].reverse().find((b) => b?.toolId)?.toolId : '';
    const lastHammer = prev ? (prev.hammer2Id || prev.hammerId) : '';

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
        operatorId: old.operatorId || '',
        hammerId: old.hammerId || '', hammerChangeFt: old.hammerChangeFt ?? '', hammer2Id: old.hammer2Id || '',
        bits: (old.bits || []).length ? old.bits.map((b) => ({ ...b })) : [{ toolId: '' }],
        note: old.note || ''
    } : {
        compStart: autoStart ?? '', compEnd: '',
        operatorId: '',
        hammerId: keepActive(lastHammer, 'hammer') || firstOf('hammer'), hammerChangeFt: '', hammer2Id: '',
        bits: [{ toolId: keepActive(lastBit, 'bit') || firstOf('bit') }],
        note: ''
    };
    if (!old) d.operatorId = nextOperator(app.history, bill0, staff().filter(wasHere).map((w) => w.id), { rigOf }) || '';
    d.compStart = d.compStart === null || d.compStart === undefined ? '' : String(d.compStart);
    d.compEnd = d.compEnd === null || d.compEnd === undefined ? '' : String(d.compEnd);
    const startWasAuto = !old && d.compStart !== '';
    // Start is locked for managers once it has a value: the last close on this rig, or what is saved
    // (owner pick 2-A, 16 Dec 2026). Only the owner changes it. First bore on a rig: anyone types it.
    const startLocked = !isOwnerOrLocal() && (old ? (old.compStart !== null && old.compStart !== undefined && old.compStart !== '') : startWasAuto);

    const ro = !canEditWork(app, bill0);
    const limits = toolLimits(app.brand);
    const usage = cachedToolUsage(app.history, app._bigListVersion || 0);
    const toolById = (id) => readTools().find((t) => t.id === id);
    /** A bit's size to start from: what this bill had, else its last measured size, else new size / 165. */
    const startMm = (id) => {
        const t = toolById(id);
        return t ? (lastMm(t, usage) ?? limits.newBitMm ?? NEW_BIT_MM['6.5']) : '';
    };
    /** The bit's size at its point before this bill (owner 19 Dec 2026: show the change, ask nothing). */
    const prevPoint = (id) => {
        const t = toolById(id);
        if (!t) return null;
        const m = (usage[id]?.mm || []).filter((x) => x.billNo !== bill0?.billNo && x.day <= day);
        const last = m[m.length - 1];
        return last ? { mm: last.mm, billNo: last.billNo } : (Number(t.newMm) > 0 ? { mm: Number(t.newMm), billNo: null } : null);
    };
    for (const b of d.bits) if (b.toolId && (b.mm === null || b.mm === undefined || b.mm === '')) b.mm = startMm(b.toolId);

    let step = ro ? 'view' : 'home'; // home | team | bit | hammer | done | view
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
        onBack: () => { if (['team', 'bit', 'hammer'].includes(step)) { go('home'); return true; } return false; }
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
            res = el('p', { class: `wk-res${sp.hours > 24 ? ' is-warn' : ''}`, 'data-speed': speedTone(sp) || null }, [el('strong', { text: `${n1(sp.hours)} hrs · ${speed}` }),
                sp.hours > 24 ? el('small', { text: 'More than 24 hrs for one bore. Check the reading.' }) : null]);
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
    function operatorRow() {
        const w = readWorkers().find((x) => x.id === d.operatorId);
        return lineRow({
            art: w ? workerAvatar(w, 'wk-av') : 'worker-operator', cls: 'is-people',
            title: w ? w.name : 'Operator',
            sub: w ? operatorWords(opStats().get(w.id), monthWords()) : staff().length ? 'Nobody chosen' : 'No operator on this rig yet',
            end: change(w, 'the operator', () => go('team'))
        });
    }
    function toolRow(kind) {
        const bit = kind === 'bit';
        const bits = d.bits.filter((b) => b.toolId);
        const id = bit ? bits[0]?.toolId : d.hammerId;
        const many = bit ? bits.length : d.hammerId && d.hammer2Id ? 2 : id ? 1 : 0;
        const t = toolById(id);
        const name = t ? chipName(t) : bit ? 'Old bit' : 'Old hammer';
        const mm = bit ? bits[0]?.mm : null;
        const low = bits.some((b) => b.mm !== null && b.mm !== '' && Number(b.mm) <= limits.bitWarnMm);
        const run = id ? step3.ran(id) : 0;
        const max = !bit && t ? (limits.hammerWarnFt[t.size || '6.5'] || limits.hammerWarnFt['6.5']) : 0;
        const sub = !id ? `No ${kind} chosen` : bit && low ? `At your warning size (${limits.bitWarnMm} mm)` : max > 0 && run >= max ? `Past ${max.toLocaleString('en-IN')} ft` : id === (bit ? lastBit : lastHammer) ? `Same ${kind} as last time` : `${run.toLocaleString('en-IN')} ft run`;
        return lineRow({
            art: bit ? 'drill' : 'hammer', cls: `is-${kind}`,
            title: !id ? (bit ? 'Bit' : 'Hammer') : many > 1 ? `${many} ${kind}s in this bore` : `${/\b(bit|hammer)\b/i.test(name) ? '' : bit ? 'Bit ' : 'Hammer '}${name}${mm ? `, ${mm} mm` : ''}`,
            sub, end: change(id, `the ${kind}`, () => (id ? go(kind) : step3.choose(kind)))
        });
    }
    function home() {
        const note = noteOpen ? el('input', { type: 'text', class: 'tt-input wk-note', id: 'wkNote', maxlength: '200', value: d.note, placeholder: 'Note: hard rock at 300 ft, water at 380 ft …', 'aria-label': 'Note' }) : null;
        note?.addEventListener('input', () => { d.note = note.value; });
        return [
            meterCard(), lineBox([operatorRow(), toolRow('bit'), toolRow('hammer')], 'wk-known'),
            note || el('button', { type: 'button', class: 'wk-link', text: '+ Note (water, rock …)', onclick: () => { noteOpen = true; render(); setTimeout(() => document.getElementById('wkNote')?.focus(), 30); } }),
            foot([saveBtn, skip?.go ? btn(skip.text, { cls: 'tt-wide wg-later', onclick: () => skip.go() }) : null, skip?.note ? el('p', { class: 'wg-mini', text: skip.note }) : null])
        ];
    }
    const doneBtn = (onclick = () => go('home')) => btn('Done', { kind: 'pri', cls: 'tt-wide wk-ok', onclick });

    // ---- the operator: a tap picks one and goes back
    function pickOperator(id) { d.operatorId = id; go('home'); }
    function teamPage() {
        const ops = staff();
        // Saved before with someone who has left, is on another rig or has another job now: still shown.
        const was = d.operatorId && !ops.some((w) => w.id === d.operatorId) && readWorkers().find((x) => x.id === d.operatorId);
        if (was) ops.unshift(was);
        const stats = opStats();
        const opRow = (w) => {
            const on = w.id === d.operatorId;
            const r = lineRow({ art: workerAvatar(w, 'op-av'), title: w.name, sub: operatorWords(stats.get(w.id), monthWords()), end: el('span', { class: 'wk-radio', 'aria-hidden': 'true' }), cls: `wk-op${on ? ' is-on' : ''}`, onclick: () => pickOperator(w.id) });
            r.setAttribute('role', 'radio'); r.setAttribute('aria-checked', String(on));
            return r;
        };
        const opBox = ops.length ? lineBox(ops.map(opRow), 'wk-ops') : null;
        if (opBox) { opBox.setAttribute('role', 'radiogroup'); opBox.setAttribute('aria-label', 'Operator'); }
        return [
            el('h3', { class: 'wk-title', text: 'Who was the operator?' }),
            el('p', { class: 'wk-sub', text: ops.length ? 'Tap one. The feet of this bore count for them.' : 'No operator on this rig yet.' }),
            opBox,
            btn('Add operator', { ic: 'plus', cls: 'tt-wide wk-addop', onclick: () => openAddStaff(app, { type: 'operator', rigId: billRigId(bill0) || null, onDone: (w) => { if (isOp(w)) pickOperator(w.id); else render(); } }) }),
            d.operatorId ? el('button', { type: 'button', class: 'wk-link wk-noop', text: 'None of them', onclick: () => pickOperator('') }) : null
        ];
    }

    // ---- the bit's page, the hammer's page (toolStep.js)
    const step3 = toolStep({
        app, bill: bill0, d, limits, usage, tools, startMm, prevPoint, here: (t) => onRig(t) || then(t),
        lastHammer: old ? '' : lastHammer, rigId: billRigId(bill0) || null, canChange: !ro && can('stock'), render: () => render()
    });
    const toolPage = (kind) => [step3.card(kind), foot([doneBtn(() => { const why = step3.problem(kind); if (why) sheet.say(why); else go('home'); })])];

    // ---- after Save / view only
    /** Things to look at now: compressor services, the bit at its size, the hammer past its feet. */
    function attention(work, comp) {
        const out = [];
        for (const a of compressorAlerts(comp)) out.push({ art: 'compressor', color: compColor(comp), state: a.state === 'over' ? 'bad' : 'warn', t: 'Compressor', s: a.text, go: () => openCompressor(app, { rigId: compressorRigOf(bill0) }) });
        const usage2 = cachedToolUsage(app.history, app._bigListVersion || 0);
        for (const b of (work?.bits || []).filter((x) => x.toolId)) {
            if (b.mm !== null && b.mm <= limits.bitWarnMm) { const t = toolById(b.toolId); out.push({ art: 'drill', state: 'warn', t: `Bit ${t ? chipName(t) : ''}`, s: `${b.mm} mm · at your warning size (${limits.bitWarnMm} mm)` }); }
        }
        const feet = toolFeet(readTools(), app.history, { sameRig: billOfTool });
        for (const id of [work?.hammerId, work?.hammer2Id].filter(Boolean)) {
            const t = toolById(id);
            const max = t ? (limits.hammerWarnFt[t.size || '6.5'] || limits.hammerWarnFt['6.5']) : 0;
            const r = feet[id]?.feet || usage2[id]?.feet || 0;
            if (t && max > 0 && r >= max) out.push({ art: 'hammer', state: 'warn', t: `Hammer ${chipName(t)}`, s: `${r.toLocaleString('en-IN')} ft · past ${max.toLocaleString('en-IN')} ft` });
        }
        return out;
    }
    const attRow = (x) => el(x.go ? 'button' : 'div', { class: `wk-att is-${x.state}`, ...(x.go ? { type: 'button', onclick: x.go } : {}) }, [
        art(x.art, 34, 'wk-att-art', x.color), el('span', { class: 'wk-att-t' }, [el('small', { text: x.t }), el('strong', { text: x.s })]), x.go ? el('span', { class: 'wk-att-go', 'aria-hidden': 'true', text: '›' }) : null
    ]);

    function shareText(rec) {
        const sp = boreSpeed(rec.work, rec.snapshot || {});
        const names = [rec.work.operatorId, ...(rec.work.helperIds || [])].map((id) => readWorkers().find((w) => w.id === id)?.name).filter(Boolean);
        const bit = toolById((rec.work.bits || [])[0]?.toolId);
        const ham = toolById(rec.work.hammerId);
        return [`Work details #${rec.billNo || ''} · ${rec.custName || ''}`, `${Number(rec.snapshot?.totalDepth) || 0} ft${sp.hours !== null ? ` · ${n1(sp.hours)} hrs · ${sp.perHr} ft/hr` : ''}`,
            rec.work.compEnd !== null ? `Hour meter ${n1(rec.work.compStart ?? rec.work.compEnd)} → ${n1(rec.work.compEnd)}` : '',
            names.length ? `Team: ${names.join(', ')}` : '', bit ? `Bit ${chipName(bit)}${(rec.work.bits || [])[0]?.mm ? ` · ${rec.work.bits[0].mm} mm` : ''}` : '', ham ? `Hammer ${chipName(ham)}` : '',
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
            tiles.push([`${n1(sp.hours)} hrs`, 'compressor']);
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
        const op = w?.operatorId && readWorkers().find((x) => x.id === w.operatorId);
        if (op) {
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
        const names = [w.operatorId, ...(w.helperIds || [])].map((id) => readWorkers().find((x) => x.id === id)?.name).filter(Boolean);
        const bits = (w.bits || []).filter((b) => b.toolId).map((b) => { const t = toolById(b.toolId); return `${t ? chipName(t) : 'Bit'}${b.mm ? ` · ${b.mm} mm` : ''}${b.atFt ? ` (from ${b.atFt} ft)` : ''}`; });
        const hams = [w.hammerId, w.hammer2Id].filter(Boolean).map((id) => { const t = toolById(id); return t ? chipName(t) : 'Hammer'; });
        const row = (a, t, v) => el('div', { class: 'wk-att' }, [art(a, 34, 'wk-att-art', a === 'compressor' ? compColor(compressor()) : undefined), el('span', { class: 'wk-att-t' }, [el('small', { text: t }), el('strong', { text: v || '—' })])]);
        return [
            row('compressor', 'Hour meter', w.compEnd !== null && w.compEnd !== undefined ? `${n1(w.compStart ?? w.compEnd)} → ${n1(w.compEnd)}${sp.hours !== null ? ` · ${n1(sp.hours)} hrs · ${sp.perHr} ft/hr` : ''}` : ''),
            row('hard-hat', 'Team', names.join(', ')),
            row('drill', 'Bit', bits.join(' · ')),
            row('hammer', 'Hammer', hams.join(' · ')),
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
            operatorId: d.operatorId,
            compStart: d.compStart, compEnd: d.compEnd,
            hammerId: d.hammerId,
            hammer2Id: d.hammer2Id,
            hammerChangeFt: d.hammer2Id ? d.hammerChangeFt : '',
            bits: d.bits.filter((x, i) => i === 0 || x.toolId),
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
