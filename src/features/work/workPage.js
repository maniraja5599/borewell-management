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
// Easier (owner's pick A, 1 Jan 2027):
//   Only the last 2 digits of the hour meter are typed (meterShort.js).
//   One by one       openWorkQueue: the bores that wait, oldest first, in one popup; Save goes to the next one.
//   One reading      bores before this one have no reading: the hours are shared by their feet, "Save all 3 bores" (shareSave.js).
//   Saved            what the bore earned first, then the bit for the next bore (nextBit.js); the rest behind "More about this bore".
// Opens from the "Bill saved" screen, the saved bill's pop-up, Work log and the New Bill gate.
// Saved on the bill as bill.work (workMath.cleanWork) — old fields (helperIds, casing feet, water, bit mm) are kept when present.
// OB hammer (owner, 30 Dec 2026): its row is there when the bill has casing pipe and the rig has one; its feet come from the bill.
import { STORAGE_KEYS } from '../../data/storage.js';
import { isHired } from '../../core/hired.js';
import { isOwnerOrLocal, can } from '../../cloud/access.js';
import { billRigId } from '../team/rigFilter.js';
import { el, openSheet, btn } from '../../ui/sheet.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { monthName } from '../../ui/ledger.js';
import { lineBox, lineBtn, lineRow } from '../../ui/lineRow.js';
import { slot3d } from '../../ui/icons3d.js';
import { compColor } from '../../ui/compressorArt.js';
import { readWorkers, openAddStaff } from '../workers/workersUI.js';
import { workerAvatar } from '../workers/workerLook.js';
import { readTools, billOfTool } from '../tools/toolsUI.js';
import { toolStep } from './toolStep.js';
import { toolFeet } from '../tools/toolLife.js';
import { KINDS, artOf, chipName, isKind, shortDate, shortName } from '../tools/toolsMath.js';
import { cleanWork, checkWork, boreSpeed, speedTone, SPEED, closeAfter, cachedToolUsage, avgSpeed, operatorStats, meterText, boresLeft, toolPoints } from './workMath.js';
import { readVehicles, putVehicle, unitRigs, canSeeVehicles } from '../units/unitsUI.js';
import { compressorFromWork } from '../units/unitMath.js';
import { openCompressor, compressorAlerts, compressorRigOf } from '../units/compressorPage.js';
import { rigDiesel, dieselFor, tankAfter } from '../stock/dieselRate.js';
import { vehLabel } from '../stock/dieselForm.js';
import { openOperator, operatorWords } from './operators.js';
import { clockHours } from '../bookings/bookingMath.js';
import { workStart, canWork, dayOfBill, dayWords, rigOf, isOperator, nextBitDay, setNextBit } from './workStart.js';
import { emptyLead, shortMeter } from './meterShort.js';
import { shareHours, waitingBefore } from './shareHours.js';
import { saveShared, sharePlan } from './shareSave.js';
import { nextBit, nextBitFor, nextBitPage, nextBitRow } from './nextBit.js';
import { openBoreReport, canSeeWorkReport } from '../report/boreReportUI.js';

const isFinal = (b) => (b?.snapshot?.docType || 'QUOTATION') === 'INVOICE';
const n1 = (v) => (Math.round(Number(v) * 10) / 10).toLocaleString('en-IN');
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

export { canWork };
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
const hours = (h) => `${n1(h)} hour${Number(h) === 1 ? '' : 's'}`;
const feet = (n) => `${(Number(n) || 0).toLocaleString('en-IN')} ft`;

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
 * queue: { ids, at, done } = one of several bores, one after the other; share: start with one reading for all of them.
 * host: the popup of the bore before (the queue stays in one popup).
 */
export function openWorkPage(app, billId, { onSaved, onNewBill, onClose, title = 'Work details', skip = null, queue = null, share = false, host = {} } = {}) {
    if (!canWork()) return null;
    const bill0 = (app.history || []).find((b) => b.id === billId);
    if (!takesWork(bill0)) return null;
    const snap = bill0.snapshot || {};
    const day = dayOfBill(bill0);

    const old = bill0.work || null;
    // The reading before, whose turn it is, the bit and hammer of the last bore (workStart.js).
    const st = workStart(app, bill0);
    const byClock = clockHours(st.booked, bill0); // "Start" was tapped on Home
    const { rig, onRig, prev, then, tools, keepActive, firstOf, lastBit, lastHammer, obNow, compressor, staff, limits } = st;
    const autoStart = old ? null : st.autoStart();
    const isOp = isOperator;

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
        bits: [{ toolId: st.bitNow() }],
        note: ''
    };
    const turn = old ? '' : st.turn();
    if (!old) d.operatorId = turn;
    d.compStart = d.compStart === null || d.compStart === undefined ? '' : String(d.compStart);
    d.compEnd = d.compEnd === null || d.compEnd === undefined ? '' : String(d.compEnd);
    const startWasAuto = !old && d.compStart !== '';
    const nextClose = closeAfter(app.history, bill0, { rigOf }); // this bore is typed in late, or changed later
    // Start is locked for managers once it has a value: the last close on this rig, or what is saved
    // (owner pick 2-A, 16 Dec 2026). Only the owner changes it. First bore on a rig: anyone types it.
    const startLocked = !isOwnerOrLocal() && (old ? (old.compStart !== null && old.compStart !== undefined && old.compStart !== '') : startWasAuto);

    const ro = !canEditWork(app, bill0);
    const toolById = (id) => readTools().find((t) => t.id === id);
    // Bores before this one without a reading: this reading is for all of them.
    const group = old || ro ? [] : waitingBefore(app.history, bill0, { rigOf, counts: takesWork });
    const all = [...group, bill0]; // oldest first
    const canShare = group.length > 0 && autoStart !== null && Number(autoStart) === st.before?.value && group.every((b) => canEditWork(app, b)) && shareHours(all, 0, 1).length > 0;
    let step = ro ? 'view' : canShare && (share || !queue) ? 'share' : 'home'; // home | share | team | bit | hammer | ob | done | nextbit | view
    let startOpen = d.compStart === '' && !startLocked; // the reading before this bore is asked too
    let noteOpen = !!d.note;
    let saved = null; // { rec, comp, created } after Save
    const go = (to) => { step = to; sheet.say(''); render(); sheet.scroller?.scrollTo?.({ top: 0 }); };

    const rigText = rig ? unitRigs().find((r) => r.id === rig)?.name || '' : '';
    const head = queue ? `${title}, ${queue.at + 1} of ${queue.ids.length}` : title;
    const sub = queue ? [bill0.custName || 'Customer', bill0.custLocation, feet(snap.totalDepth), dayWords(day), rigText].filter(Boolean).join(', ')
        : [`#${bill0.billNo || ''}`, bill0.custName || 'Customer', title === 'Work details' ? feet(snap.totalDepth) : shortDate(day)].join(' · ');
    host.close = () => onClose?.();
    // Phone back: from Team, Bit or Hammer to the page.
    host.back = () => { if (['team', 'bit', 'hammer', 'ob'].includes(step)) { go('home'); return true; } if (step === 'nextbit') { go('done'); return true; } return false; };
    if (host.sheet) { host.sheet.say(''); host.sheet.setHead(head, 'clipboard-list'); host.sheet.setSub(sub); } else {
        host.sheet = openSheet({ title: head, sub, ic: 'clipboard-list', onClose: () => host.close(), onBack: () => host.back() }); // Work details = Work log's picture; hard-hat is for people
        host.sheet.body.closest('.tt-sheet')?.classList.add('is-wk');
        // A red line ("type a depth between ...") goes as soon as the number is changed.
        host.sheet.body.addEventListener('input', () => host.sheet.say(''));
        host.sheet.body.addEventListener('click', (e) => { if (e.target.closest?.('.wkp-step')) host.sheet.say(''); });
    }
    const sheet = host.sheet;
    const again = (id, o = {}) => openWorkPage(app, id, { onSaved, onNewBill, onClose, host, ...o });

    const speedNow = () => boreSpeed({ compStart: d.compStart === '' ? null : d.compStart, compEnd: d.compEnd === '' ? null : d.compEnd }, snap);
    let typed = d.compEnd; // what is in the box: the whole number, or its last 2 digits
    let going = false; // in the middle of typing the whole number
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
    const more = queue ? queue.at + 1 < queue.ids.length : false; // another bore after this one
    const saveBtn = btn('Save', { kind: 'pri', ic: 'check', cls: 'tt-wide wk-save', onclick: () => (step === 'share' ? saveAll() : save()) });
    saveBtn.id = 'wkSave';
    const lead = el('span', { class: 'wk-lead', 'aria-hidden': 'true' });
    const paintLead = (box) => { const t = typed ? shortMeter(typed, d.compStart).lead : emptyLead(d.compStart); lead.textContent = t; box.placeholder = t ? '··' : '0.0'; box.parentElement?.classList.toggle('is-short', Boolean(t)); };
    const meterOut = el('div', { class: 'wk-out', 'aria-live': 'polite' });
    /** Hours and ft/hr under the box; painted alone while a number is typed, the box is never replaced. */
    function paintMeter() {
        const sp = speedNow();
        const bad = closeBad();
        const plan = step === 'share' ? shareHours(all, d.compStart, d.compEnd) : [];
        const tip = [emptyLead(d.compStart) ? 'Type only the last 2 digits' : '', byClock && step !== 'share' ? `About ${n1(byClock)} hrs from Start to the bill` : ''].filter(Boolean);
        const hint = tip.length ? el('p', { class: 'wk-res is-muted' }, [el('span', { text: tip[0] }), tip[1] ? el('small', { text: tip[1] }) : null]) : null;
        let res;
        if (step === 'share') paintShare(plan);
        if (going) res = el('p', { class: 'wk-res is-muted', text: 'Go on typing' });
        else if (step === 'share' && plan.length && !bad) {
            const n = Math.round((Number(d.compEnd) - Number(d.compStart)) * 10) / 10;
            const odd = n > 24 * all.length ? `More than ${24 * all.length} hours for ${all.length} bores. Check the reading.` : Math.max(...plan.map((r) => r.perHr)) > SPEED.most ? `Too fast for ${all.length} bores. Check the reading.` : nextClose && Number(d.compEnd) > nextClose.value ? `Bill #${nextClose.billNo} after this one ended at ${n1(nextClose.value)}. Check the reading.` : '';
            res = el('p', { class: `wk-res${odd ? ' is-warn' : ''}` }, [el('strong', { text: `${hours(n)} for ${all.length} bores` }), el('small', { text: odd || 'Shared by their feet' })]);
        } else if (bad) res = el('p', { class: 'wk-res is-bad', text: 'Less than before this bore. Check the reading.' });
        else if (sp.hours !== null) {
            const speed = sp.newFt > 0 ? `${sp.perHr.toLocaleString('en-IN')} ft an hour` : 'no new drilling';
            const odd = nextClose && Number(d.compEnd) > nextClose.value ? `Bill #${nextClose.billNo} after this one ended at ${n1(nextClose.value)}. Check the reading.`
                : sp.hours > 24 ? 'More than 24 hrs for one bore. Check the reading.'
                    : byClock && sp.hours > byClock + 1 ? `Only ${n1(byClock)} hrs from Start to the bill. Check the reading.`
                    : sp.perHr > SPEED.most ? 'Too fast for a rig. Check the reading.' : '';
            res = el('p', { class: `wk-res${odd ? ' is-warn' : ''}`, 'data-speed': odd ? null : speedTone(sp) || null }, [el('strong', { text: `${hours(sp.hours)}, ${speed}` }), odd ? el('small', { text: odd }) : null]);
        } else res = sp.newFt > 0 ? hint : el('p', { class: 'wk-res is-muted', text: 'No new drilling on this bill: only the hours count.' });
        meterOut.replaceChildren(...(res ? [res] : []));
        saveBtn.disabled = bad || going || (step === 'share' && !plan.length);
        saveBtn.querySelector('span').textContent = step === 'share' ? `Save all ${all.length} bores` : d.compEnd === '' ? 'Save without the hour meter' : more ? 'Save, next bore' : 'Save';
    }
    function meterBox(id, label, key) {
        const now = key === 'compEnd';
        const box = el('input', { type: 'text', inputmode: 'decimal', id, class: 'wk-meter', value: now ? typed : d[key], maxlength: '9', placeholder: '0.0', autocomplete: 'off', 'aria-label': label, ...(now ? { 'data-zero': '1', 'data-save': 'wkSave' } : {}) });
        const close = () => { const r = shortMeter(typed, d.compStart); d.compEnd = r.value; going = r.going; const b = document.getElementById('wkClose') || (now ? box : null); if (b) paintLead(b); };
        box.addEventListener('input', () => {
            const v = meterText(box.value, { zero: now });
            if (v !== box.value) box.value = v;
            if (now) typed = v; else d[key] = v;
            close(); sheet.say(''); paintMeter();
        });
        if (!now) return box;
        const wrap = el('div', { class: 'wk-mbox', onclick: () => box.focus() }, [lead, box]);
        paintLead(box);
        return wrap;
    }
    function meterCard() {
        const c = compressor();
        const before = startOpen ? null : el(startLocked ? 'p' : 'button', { class: 'wk-startline', ...(startLocked ? {} : { type: 'button', 'aria-label': 'Change the reading before this bore', onclick: () => { startOpen = true; render(); document.getElementById('wkStart')?.focus({ preventScroll: true }); } }) }, [
            startLocked ? icon('lock') : null, el('span', { text: `It was ${n1(d.compStart)} before ${step === 'share' ? `these ${all.length} bores` : 'this bore'}${startLocked ? '. Only the owner can change it' : ''}` }), startLocked ? null : icon('pencil')
        ]);
        return el('section', { class: 'wk-card' }, [
            el('div', { class: 'wk-comp' }, [art('compressor', 52, 'wk-art', compColor(c)), el('span', {}, [el('label', { class: 'wk-h', for: 'wkClose', text: queue && step !== 'share' ? 'Hour meter after this bore' : 'Hour meter now' }), before || el('small', { text: `Compressor, ${rigName()}` })])]),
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
        const s = opStats().get(ops[0].id); // without this bore: 0 = this one is the first
        return s?.bores ? operatorWords(s, monthWords()) : `First bore ${monthWords()}`;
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
        if (queue) return [
            el('div', { class: 'wk-dots', role: 'img', 'aria-label': `Bore ${queue.at + 1} of ${queue.ids.length}` }, queue.ids.map((_, i) => el('i', { class: i <= queue.at ? 'is-on' : '' }))),
            meterCard(), el('div', { class: `wk-minis${ob ? ' is-4' : ''}` }, [operatorTile(), toolTile('bit'), toolTile('hammer'), ob ? toolTile('ob') : null].filter(Boolean)),
            note || el('button', { type: 'button', class: 'wk-link', text: '+ Note (water, rock …)', onclick: () => { noteOpen = true; render(); setTimeout(() => document.getElementById('wkNote')?.focus(), 30); } }),
            foot([saveBtn, more ? btn('Not this one, next bore', { cls: 'tt-wide wk-pass', onclick: () => nextInQueue(false) }) : null]),
            onlyLast ? el('button', { type: 'button', class: 'wk-link wk-onlylast', text: `Only the last reading known? Share it between ${onlyLast.n} bores`, onclick: () => again(onlyLast.id, { queue: { ...queue, at: queue.ids.indexOf(onlyLast.id) }, share: true }) }) : null
        ];
        return [
            meterCard(), lineBox([operatorRow(), toolRow('bit'), toolRow('hammer'), ob ? toolRow('ob') : null].filter(Boolean), 'wk-known'),
            ob ? el('p', { class: 'wk-obnote', text: 'The casing feet come from the bill. Nothing to type here.' }) : null,
            note || el('button', { type: 'button', class: 'wk-link', text: '+ Note (water, rock …)', onclick: () => { noteOpen = true; render(); setTimeout(() => document.getElementById('wkNote')?.focus(), 30); } }),
            foot([saveBtn, old && canSeeWorkReport() ? btn('Work report', { ic: 'file-text', cls: 'tt-wide wl-rep', onclick: () => openBoreReport(app, billId) }) : null, skip?.go ? btn(skip.text, { cls: 'tt-wide wg-later', onclick: () => skip.go() }) : null, skip?.note ? el('p', { class: 'wg-mini', text: skip.note }) : null])
        ];
    }
    // ---- several bores, one after the other: small tiles, so all of it stands above the number pad
    const longWord = (t) => Math.max(...String(t).split(' ').map((x) => x.length)); // "Venkatasubramanian" in one piece, not broken in the middle
    const mini = (pic, t, sub, onclick, cls = '') => el('button', { type: 'button', class: `wk-mini${cls}${longWord(t) > 15 ? ' is-xlong' : longWord(t) > 11 ? ' is-long' : ''}`, onclick }, [pic, el('strong', { text: t }), el('small', { text: sub })]);
    function operatorTile() {
        const ops = opsOf(d);
        return mini(ops.length ? faces(ops, 'wk-av') : art('worker-operator', 30), ops.length ? and(ops) : 'Operator', !ops.length ? 'Choose' : ops.length > 1 ? 'Both' : ops[0].id === turn && staff().length > 1 ? 'Next turn' : 'Operator', () => go('team'), ' is-people');
    }
    function toolTile(kind) {
        const id = kind === 'bit' ? d.bits.find((b) => b.toolId)?.toolId : kind === 'ob' ? d.obHammerId : d.hammerId;
        const t = toolById(id);
        const mm = kind === 'bit' ? d.bits.find((b) => b.toolId)?.mm : null;
        const low = kind === 'bit' ? mm && Number(mm) <= limits.bitWarnMm : t && step3.ran(id) >= (limits.hammerWarnFt[t.size || '6.5'] || limits.hammerWarnFt['6.5']);
        return mini(art(KINDS[kind].art, 30), t ? shortName(t) : KINDS[kind].name, !id ? 'Choose' : mm ? `${mm} mm` : low ? 'Change soon' : id === (kind === 'ob' ? prev?.obHammerId : lastHammer) ? 'Same' : KINDS[kind].name, () => (id ? go(kind) : step3.choose(kind)), ` is-${kind}${low ? ' is-low' : ''}`);
    }
    /** Nobody wrote the readings down: the last bore of the list on this rig takes the one reading for all before it. */
    const onlyLast = (() => {
        if (!queue || old) return null;
        const last = queue.ids.map((id) => app.history.find((b) => b.id === id)).filter((b) => b && !b.work && rigOf(b) === rig).at(-1);
        if (!last || last.id === billId) return null;
        const before = waitingBefore(app.history, last, { rigOf, counts: takesWork });
        return before.some((b) => b.id === billId) && before.every((b) => canEditWork(app, b)) ? { id: last.id, n: before.length + 1 } : null;
    })();
    function nextInQueue(saved1) {
        const q = { ...queue, at: queue.at + 1, done: (queue.done || 0) + saved1 };
        const waits = (b) => takesWork(b) && !b.work;
        while (q.at < q.ids.length && !waits(app.history.find((b) => b.id === q.ids[q.at]))) q.at += 1; // filled in or deleted on another phone, or shared
        if (q.at < q.ids.length) { again(q.ids[q.at], { queue: q }); return true; }
        if (!saved1) sheet.close();
        return false;
    }

    // ---- one reading for several bores
    const shareList = el('div', { class: 'wk-share' });
    let turns = null; // who drilled each bore
    function paintShare(plan) {
        turns ??= sharePlan(app, all, 0, 1).map((r) => and(opsOf(r.work))); // the same for every number that is typed
        shareList.replaceChildren(...all.map((b, i) => {
            const r = plan[i]; const by = turns[i];
            return el('div', { class: 'wk-share-r' }, [art('rig', 34, 'wk-share-p'), el('span', { class: 'wk-share-t' }, [el('strong', { text: `${b.custName || 'Customer'}, ${feet(b.snapshot?.totalDepth)}` }), el('small', { text: [dayWords(dayOfBill(b)).replace(/^t/, 'T'), by].filter(Boolean).join(', ') })]),
                r ? el('span', { class: 'wk-share-n' }, [el('strong', { text: hrs(r.hours) }), el('small', { text: r.perHr ? `${r.perHr} ft/hr` : 'no new feet' })]) : null]);
        }));
    }
    const sharePage = () => [
        meterCard(), shareList,
        el('p', { class: 'wk-obnote', text: 'Operators by their turn, the same bit and hammer. Open a bore in Work log to change it.' }),
        foot([saveBtn, btn('I know each reading', { cls: 'tt-wide wk-each', onclick: () => again(all[0].id, { queue: { ids: all.map((b) => b.id), at: 0, done: 0 } }) }),
            skip?.go ? btn(skip.text, { cls: 'tt-wide wg-later', onclick: () => skip.go() }) : null, skip?.note ? el('p', { class: 'wg-mini', text: skip.note }) : null])
    ];
    function saveAll() {
        const now = all.map((b) => app.history.find((x) => x.id === b.id));
        if (now.some((b, i) => !b || b.deleted || JSON.stringify(b.work || null) !== JSON.stringify(all[i].work || null))) { again(billId, { queue }); sheet.say('One of these bores was changed on another phone. Look once more.'); return; }
        const recs = saveShared(app, sharePlan(app, all, d.compStart, d.compEnd));
        const rec = recs.at(-1);
        if (!rec) return;
        for (const r of recs) onSaved?.(r);
        finish(rec, recs.length);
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
        const { rec, comp, created, many } = saved;
        const w = rec.work;
        const rid = compressorRigOf(bill0);
        const sp = boreSpeed(w || {}, rec.snapshot || {});
        const toComp = () => openCompressor(app, { rigId: rid });
        const tiles = []; const facts = [];
        if (w && sp.hours > 0) {
            const r = canSeeVehicles() ? rigDiesel(app, rid) : null;
            const use = r ? dieselFor(sp.hours, r) : null;
            tiles.push([hrs(sp.hours), 'compressor']);
            if (sp.perHr > 0) tiles.push([sp.perHr.toLocaleString('en-IN'), 'ft an hour', speedTone(sp)]);
            if (use) tiles.push([`${use.litres.toLocaleString('en-IN')} L`, 'diesel, about', '', toComp]);
            if (use) facts.push(['fuel', `Diesel about ${n1(r.perHr)} L an hour${use.amount ? `, ₹${use.amount.toLocaleString('en-IN')} for this bore` : ''}`, 'From the hours of the compressor', toComp]);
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
        const bits = w && last ? nextBit(app, rig) : null;
        return [
            el('p', { class: 'wk-saved' }, [icon('circle-check'), el('strong', { text: !w ? 'Work details cleared' : many > 1 ? `Work details of ${many} bores saved` : 'Work details saved' })]),
            w ? app.workProfitRow?.(rec, { big: true }) : null, // owner only: what this bore earned, now with its hours and diesel
            tiles.length ? el('div', { class: `wk-tiles${tiles.length === 3 ? ' is-3' : ''}` }, tiles.map(([a, b, tone, onclick]) => el(onclick ? 'button' : 'div', { class: 'wk-tile', 'data-speed': tone || null, ...(onclick ? { type: 'button', onclick } : {}) }, [el('strong', { text: a }), el('small', { text: b })]))) : null,
            items.length ? el('div', { class: 'wk-lbl', text: `Needs attention · ${items.length}` }) : null,
            ...items.map(attRow),
            bits ? lineBox([nextBitRow(bits, rig, last.toolId, () => go('nextbit'))], 'wk-next') : null,
            facts.length ? el('details', { class: 'wk-more' }, [el('summary', { text: 'More about this bore' }), lineBox(facts.map(([pic, t, s, onclick]) => lineRow({ art: pic, title: t, sub: s, onclick })), 'wk-facts')]) : null,
            foot([
                btn('New bill', { kind: 'pri', ic: 'plus', cls: 'tt-wide wk-newbill', onclick: () => { sheet.close(); if (onNewBill) onNewBill(); else app.startNewBill?.({ fresh: true }); } }),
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
        const nb = step === 'nextbit' ? nextBit(app, rig) : null;
        const kids = (step === 'share' ? sharePage() : step === 'nextbit' ? nextBitPage(nb, rig, (id) => { setNextBit(rig, id); go('done'); }) : step === 'view' ? viewOnly() : step === 'done' ? doneView() : step === 'team' ? teamPage() : step === 'home' ? home() : toolPage(step)).filter(Boolean);
        sheet.body.replaceChildren(...kids);
        sheet.body.dataset.step = step;
        if (step === 'home' || step === 'share') paintMeter();
        sheet.setHead(step === 'nextbit' ? 'Which bit?' : step === 'done' && queue ? title : head, step === 'nextbit' ? 'drill' : 'clipboard-list');
        sheet.setSub(nb ? nextBitFor(nb) : sub);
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
            note: d.note,
            shared: Boolean(old?.shared) && Number(d.compEnd) === old.compEnd && Number(d.compStart) === old.compStart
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
        onSaved?.(rec);
        finish(rec, 1);
    }
    /** Saved: the compressor's own meter goes up, then the next bore of the list, or this one in numbers. */
    function finish(rec, n) {
        const cm = compressorMeter(app, rec, rec.work);
        const comp = cm?.vehicle || compressor();
        if (!old && nextBitDay(rig) <= day) setNextBit(rig, ''); // the bit chosen for the next bore was for this one (an older bore typed in late leaves it)
        app.onWorkSaved?.(rec);
        if (queue && nextInQueue(n)) return;
        saved = { rec, comp, created: !!cm?.created, many: queue ? (queue.done || 0) + n : n };
        go('done');
    }

    render();
    if (queue && step === 'home') setTimeout(() => document.getElementById('wkClose')?.focus({ preventScroll: true }), 60); // the number pad is there at once
    return sheet;
}

/** The bores that wait for details, one by one: each rig's oldest first, so every reading starts where the one before ended. */
export function openWorkQueue(app, bills, o = {}) {
    const key = (b) => `${rigOf(b) || ''} ${dayOfBill(b)} ${b.createdAt || ''}`;
    const ids = [...bills].filter((b) => takesWork(b) && !b.work).sort((a, b) => key(a).localeCompare(key(b))).map((b) => b.id);
    if (!ids.length) return null;
    return openWorkPage(app, ids[0], ids.length > 1 ? { ...o, queue: { ids, at: 0, done: 0 } } : o);
}
