// Work details of a saved Final Bill — owner and managers (managers change saved ones only when the
// owner allows it), never on the customer's bill (owner pick A, 15 Dec 2026).
// Three steps, one question each (owner pick A "steps", 20 Dec 2026, canvas "Work details"):
//   1 Hour meter now?   big number + keypad; Start = last close (locked for managers); hours and
//                       ft/hr of NEW drilling; the compressor's own picture and its service warnings
//                       right here ("Details ›" = Compressor page).
//   2 Who worked today? everyone on the rig ticked (owner 5: all Present, one tap to untick); the
//                       operator among them; "+ Add" = the one staff form. On save each ticked person
//                       gets Present on the bill's day (a mark already there is kept).
//   3 Same bit and hammer? the ones used last on this rig, bit size − / + 0.5 mm, warnings (bit at
//                       the owner's size, hammer past its feet); "Changed bit or hammer" opens the
//                       lists ("+ Bit changed" / "+ Hammer changed" at a depth, "+ New bit / hammer").
//   Saved               speed vs the rig's usual, "Needs attention" (compressor service, bit, hammer),
//                       + New Bill.
// Opens from the "Bill saved" screen, the saved bill's pop-up, Work log and the New Bill gate.
// Saved on the bill as bill.work (workMath.cleanWork) — the same data as before plus helperIds, so
// old fields (9″ OB hammer, water, bit mm) are kept when present.
import { STORAGE_KEYS, storage } from '../../data/storage.js';
import { isHired } from '../../core/hired.js';
import { isOwnerOrLocal, getRole, can, currentUser, seesRig } from '../../cloud/access.js';
import { billRigId, multiRig } from '../team/rigFilter.js';
import { el, openSheet, btn } from '../../ui/sheet.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { fastBtn } from '../../ui/fastBtn.js';
import { slot3d } from '../../ui/icons3d.js';
import { compColor } from '../../ui/compressorArt.js';
import { readWorkers, openAddStaff } from '../workers/workersUI.js';
import { workerAvatar, workerPill } from '../workers/workerLook.js';
import { markDay, upsertAll, rigOnDay } from '../workers/attendanceMath.js';
import { readTools, billOfTool } from '../tools/toolsUI.js';
import { openBuyBill } from '../tools/buyBill.js';
import { toolFeet } from '../tools/toolLife.js';
import { toolLimits, NEW_BIT_MM } from '../tools/toolsMath.js';
import { cleanWork, checkWork, boreSpeed, closeBefore, lastWorkBefore, nextOperator, cachedToolUsage, lastMm, halfMm, avgSpeed, teamPresent } from './workMath.js';
import { readVehicles, putVehicle, unitRigs, canSeeVehicles } from '../units/unitsUI.js';
import { compressorFromWork, compressorOn, meterStartFrom, startReading, unitOf } from '../units/unitMath.js';
import { wasOnRig } from '../../cloud/moved.js';
import { openCompressor, compressorAlerts, compressorRigOf } from '../units/compressorPage.js';
import { rigDiesel, dieselFor, tankAfter } from '../stock/dieselRate.js';
import { vehLabel } from '../stock/dieselForm.js';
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

/** Short chip name: bit = its ID; hammer = size + brand (+ number). */
function chipName(t) {
    if (t.tool === 'bit') return String(t.code || '').trim() || `${t.size || '6.5'}″ bit`;
    return [`${t.size || '6.5'}″`, String(t.brand || '').trim() || 'Hammer', t.code ? `No. ${t.code}` : ''].filter(Boolean).join(' ');
}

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

export function openWorkPage(app, billId, { onSaved, onNewBill, onClose } = {}) {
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

    // The team: staff of this rig, now or on the day of the bore. New work details: everyone who was here that day ticked
    // (owner 20 Dec 2026, pick 5), but not the office staff: they do not go to the bores.
    const wasHere = (w) => (w.rigLog?.length ? rigOnDay(w, day) === billRigId(bill0) : onRig(w));
    const staff = () => readWorkers().filter((w) => w && w.status !== 'left' && (onRig(w) || wasHere(w)))
        .sort((a, b) => ((a.type || 'operator') === 'operator' ? 0 : 1) - ((b.type || 'operator') === 'operator' ? 0 : 1) || String(a.name).localeCompare(String(b.name)));
    const isOp = (w) => (w?.type || 'operator') === 'operator';
    const team = new Set(old ? [old.operatorId, ...(old.helperIds || [])].filter(Boolean) : staff().filter((w) => wasHere(w) && w.type !== 'office').map((w) => w.id));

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
    if (!old) {
        const ops = staff().filter((w) => isOp(w) && wasHere(w));
        d.operatorId = nextOperator(app.history, bill0, ops.map((w) => w.id), { rigOf }) || '';
    }
    d.compStart = d.compStart === null || d.compStart === undefined ? '' : String(d.compStart);
    d.compEnd = d.compEnd === null || d.compEnd === undefined ? '' : String(d.compEnd);
    const startWasAuto = !old && d.compStart !== '';
    // Start is locked for managers once it has a value: the last close on this rig, or what is saved
    // (owner pick 2-A, 16 Dec 2026). Only the owner changes it. First bore on a rig: anyone types it.
    const startLocked = !isOwnerOrLocal() && (old ? (old.compStart !== null && old.compStart !== undefined && old.compStart !== '') : startWasAuto);
    let showHm2 = !!(d.hammer2Id || d.hammerChangeFt !== '');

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

    let step = ro ? 'view' : 1;
    let target = d.compStart === '' && !startLocked ? 'start' : 'close'; // what the keypad types into
    let showTools = !!(old && ((old.bits || []).length > 1 || old.hammer2Id)); // the lists of step 3
    let noteOpen = !!d.note;
    let saved = null; // { rec, comp } after Save

    const sheet = openSheet({
        title: 'Work details',
        sub: `#${bill0.billNo || ''} · ${bill0.custName || 'Customer'} · ${Number(snap.totalDepth) || 0} ft`,
        ic: 'clipboard-list', // Work details = Work log's picture; hard-hat is for people
        onClose: () => { clearTimeout(meterLater); document.removeEventListener('keydown', onKey); onClose?.(); },
        // Phone back: one step back inside the steps.
        onBack: () => { if (typeof step === 'number' && step > 1) { step -= 1; render(); return true; } return false; }
    });
    sheet.body.closest('.tt-sheet')?.classList.add('is-wk');

    const onKey = (e) => {
        if (step !== 1 || e.target?.tagName === 'INPUT') return;
        if (/^\d$/.test(e.key) || e.key === '.') { press(e.key); e.preventDefault(); } else if (e.key === 'Backspace') { press('⌫'); e.preventDefault(); } else if (e.key === 'Enter') { next(); e.preventDefault(); }
    };
    document.addEventListener('keydown', onKey);

    function press(k) {
        const key = target === 'start' ? 'compStart' : 'compEnd';
        if (target === 'start' && startLocked) return;
        let v = d[key];
        if (k === '⌫') v = v.slice(0, -1);
        else if (k === '.') { if (!v.includes('.')) v = `${v || '0'}.`; } else {
            const [a, b = null] = v.split('.');
            if (b !== null && b.length >= 1) return; // one decimal (0.1 hr)
            if (b === null && a.replace(/^0+/, '').length >= 7) return;
            v = v === '0' ? k : v + k;
        }
        d[key] = v;
        sheet.say('');
        // The number at once; hours, ft/hr, diesel and the service lines a moment later, once for quick presses.
        const big = sheet.body.querySelector('.wk-big');
        if (big) { big.textContent = v === '' ? '0.0' : v; big.classList.toggle('is-empty', v === ''); }
        clearTimeout(meterLater);
        meterLater = setTimeout(render, 120);
    }
    let meterLater = 0;
    // One set of keys for the whole visit: never replaced under a finger.
    const meterKeys = el('div', { class: 'wk-keys' }, ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '⌫'].map((k) => fastBtn(el('button', { type: 'button', class: 'wk-key', 'aria-label': k === '⌫' ? 'Delete' : k, text: k }), () => press(k))));

    const speedNow = () => boreSpeed({ compStart: d.compStart === '' ? null : d.compStart, compEnd: d.compEnd === '' ? null : d.compEnd }, snap);
    const closeBad = () => d.compStart !== '' && d.compEnd !== '' && Number(d.compEnd) < Number(d.compStart);

    function top(n) {
        return el('div', { class: 'wk-top' }, [
            el('span', { class: 'wk-step', text: `Step ${n} of 3` }),
            el('div', { class: 'wk-dots', 'aria-hidden': 'true' }, [1, 2, 3].map((i) => el('i', { class: i <= n ? 'is-on' : '' })))
        ]);
    }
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

    /** Diesel this bore took: litres, about how many rupees, what is left in the tank (owner, 22 Dec 2026). */
    function dieselLine(sp, work) {
        if (!(sp.hours > 0) || !canSeeVehicles()) return null;
        const rid = compressorRigOf(bill0);
        const r = rigDiesel(app, rid);
        const use = dieselFor(sp.hours, r);
        const left = tankAfter(app, rid, bill0, work);
        return el('button', { type: 'button', class: 'wk-diesel', onclick: () => openCompressor(app, { rigId: rid }) }, [
            art('fuel', 32),
            el('span', { class: 'wk-diesel-t' }, [
                el('strong', { text: `Diesel ≈ ${use.litres.toLocaleString('en-IN')} L${use.amount ? ` · ≈ ₹${use.amount.toLocaleString('en-IN')}` : ''}` }),
                el('small', { text: `${n1(sp.hours)} hrs × ${n1(r.perHr)} L/hr${r.rupees ? ` × ₹${r.rupees.toLocaleString('en-IN')}` : ''}` }),
                left ? el('small', { text: `${vehLabel(left.vehicle)}: about ${left.level.toLocaleString('en-IN')} L left` }) : null
            ]),
            el('span', { class: 'wk-diesel-go', text: 'L/hr ›' })
        ]);
    }

    // ---- step 1: hour meter
    function stepMeter() {
        const sp = speedNow();
        const bad = closeBad();
        const val = target === 'start' ? d.compStart : d.compEnd;
        let res = null;
        if (bad) res = el('p', { class: 'wk-res is-bad', text: 'Close is less than start — check the reading' });
        else if (sp.hours !== null) {
            const speed = sp.newFt > 0 ? `${sp.perHr.toLocaleString('en-IN')} ft/hr` : '0 ft/hr (no new drilling)';
            res = el('p', { class: `wk-res${sp.hours > 24 ? ' is-warn' : ''}` }, [el('strong', { text: `${n1(sp.hours)} hrs · ${speed}` }),
                sp.hours > 24 ? el('small', { text: 'More than 24 hrs for one bore — check the reading' }) : null]);
        } else res = el('p', { class: 'wk-res is-muted', text: sp.newFt > 0 ? `${sp.newFt.toLocaleString('en-IN')} ft new drilling` : 'No new drilling on this bill · note the hours only' });
        const startLine = d.compStart === '' && target !== 'start'
            ? el('button', { type: 'button', class: 'wk-startline', onclick: () => { target = 'start'; render(); } }, [el('span', { text: 'Start reading: tap to type' })])
            : el(startLocked || target === 'start' ? 'p' : 'button', {
                class: `wk-startline${target === 'start' ? ' is-on' : ''}`,
                ...(startLocked || target === 'start' ? {} : { type: 'button', onclick: () => { target = 'start'; render(); } })
            }, [startLocked ? icon('lock') : null, el('span', { text: target === 'start' ? 'Typing the START reading' : `Started at ${n1(d.compStart)}${startLocked ? ' · only the owner can change it' : ''}` })]);
        const c = compressor();
        const alerts = compressorAlerts(c).slice(0, 2);
        return [
            top(1),
            el('div', { class: 'wk-comp' }, [art('compressor', 52, 'wk-art', compColor(compressor())), el('span', {}, [el('small', { text: `Compressor · ${rigName()}` }), el('strong', { class: 'wk-h', text: target === 'start' ? 'Hour meter at the start?' : 'Hour meter now?' })])]),
            el('div', { class: `wk-big${val === '' ? ' is-empty' : ''}`, 'aria-live': 'polite' }, [val === '' ? '0.0' : val]),
            startLine,
            target === 'start' && d.compEnd !== '' || (target === 'start' && !startLocked) ? el('button', { type: 'button', class: 'wk-link', text: 'Type the close reading ›', onclick: () => { target = 'close'; render(); } }) : null,
            res,
            bad ? null : dieselLine(sp, { compStart: d.compStart, compEnd: d.compEnd }),
            ...alerts.map((a) => warn(a.state === 'over' ? 'bad' : 'warn', 'compressor', a.text, c?.hrs ? `Hour meter ${n1(c.hrs.now)} hrs` : '', { text: 'Details ›', go: () => openCompressor(app, { rigId: compressorRigOf(bill0) }) })),
            meterKeys,
            foot([btn(d.compEnd === '' ? 'Next · no reading' : 'Next', { kind: 'pri', cls: 'tt-wide wk-next', disabled: bad, onclick: () => next() })])
        ];
    }

    // ---- step 2: who worked
    function stepTeam() {
        const people = staff();
        // Someone saved before who has left / is on another rig still shows, ticked.
        for (const id of team) if (!people.some((w) => w.id === id)) { const w = readWorkers().find((x) => x.id === id); if (w) people.push(w); }
        if (d.operatorId && !team.has(d.operatorId)) d.operatorId = '';
        const ops = people.filter((w) => team.has(w.id) && isOp(w));
        if (!d.operatorId && ops.length) d.operatorId = ops[0].id;
        const tile = (w) => {
            const on = team.has(w.id);
            return el('button', { type: 'button', class: `wk-p${on ? ' is-on' : ''}`, 'aria-pressed': String(on), onclick: () => {
                if (on) team.delete(w.id); else team.add(w.id);
                if (!on && isOp(w) && !d.operatorId) d.operatorId = w.id;
                render();
            } }, [
                workerAvatar(w, 'wk-av'),
                el('strong', { text: w.name }),
                workerPill(w.type)
            ]);
        };
        const add = el('button', { type: 'button', class: 'wk-p is-add', onclick: () => openAddStaff(app, {
            type: people.some(isOp) ? 'helper' : 'operator', rigId: billRigId(bill0) || null,
            onDone: (w) => { team.add(w.id); if (isOp(w) && !d.operatorId) d.operatorId = w.id; render(); }
        }) }, [el('span', { class: 'wk-av', 'aria-hidden': 'true' }, [icon('plus')]), el('strong', { text: 'Add' }), el('small', { text: 'staff' })]);
        const n = people.filter((w) => team.has(w.id)).length;
        return [
            top(2),
            el('h3', { class: 'wk-title', text: 'Who worked today?' }),
            el('p', { class: 'wk-sub', text: people.length ? `Tap to change. Ticked people get Present on ${day.split('-').reverse().slice(0, 2).join('/')}.` : 'No staff on this rig yet.' }),
            el('div', { class: 'wk-people' }, [...people.map(tile), add]),
            ops.length > 1 ? el('div', { class: 'wk-oprow' }, [el('span', { class: 'wk-sub', text: 'Operator:' }), ...ops.map((w) => el('button', { type: 'button', class: `wk-chip${w.id === d.operatorId ? ' is-on' : ''}`, text: w.name, onclick: () => { d.operatorId = w.id; render(); } }))]) : null,
            !ops.length && people.length ? el('p', { class: 'wk-sub', text: 'No operator ticked. Staff added as Operator show as operator.' }) : null,
            foot([btn(n ? `Next · ${n} ${n === 1 ? 'person' : 'people'}` : 'Next', { kind: 'pri', cls: 'tt-wide wk-next', onclick: () => next() })])
        ];
    }

    // ---- step 3: bit and hammer
    const canBuy = !ro && can('stock');
    function buyChip(kind, pick) {
        if (!canBuy) return {};
        return {
            addLabel: kind === 'bit' ? 'New bit' : 'New hammer',
            onAdd: () => openBuyBill(app, {
                rigId: billRigId(bill0) || null, start: kind,
                onSaved: (res) => {
                    const t = (res?.tools || []).find((x) => x.tool === kind);
                    if (t) pick(t.id);
                    render();
                }
            })
        };
    }
    let uid = 0;
    /** One radio chip group. options: [{ value, label, sub }] */
    function chips(options, value, onPick, { addLabel, onAdd } = {}) {
        const name = `wkp${Date.now().toString(36)}${uid++}`;
        const wrap = el('div', { class: 'wkp-chips', role: 'radiogroup' }, options.map((o) => {
            const r = el('input', { type: 'radio', name, value: o.value, checked: o.value === value });
            r.addEventListener('change', () => onPick(o.value));
            return el('label', { class: 'wkp-chip' }, [r, el('span', { class: 'wkp-chip-in' }, [el('strong', { text: o.label }), o.sub ? el('small', { text: o.sub }) : null])]);
        }));
        if (onAdd) wrap.appendChild(el('button', { type: 'button', class: 'wkp-chip is-add', onclick: onAdd }, [icon('plus'), el('span', { text: addLabel || 'Add' })]));
        return wrap;
    }
    const numIn = (value, attrs) => el('input', { type: 'number', inputmode: 'decimal', class: 'tt-input wkp-num', value: value ?? '', ...attrs });

    /** Bit size at this point: − / + 0.5 mm. The app shows the change from the point before (no questions). */
    function mmStepper(b) {
        const val = numIn(b.mm, { step: '0.5', 'aria-label': 'Bit size in mm' });
        val.classList.add('wkp-mm');
        const warnEl = el('p', { class: 'wkp-mmwarn', hidden: true });
        const prevP = prevPoint(b.toolId);
        const change = el('p', { class: 'wkp-mmchg' });
        const paint = () => {
            const m = halfMm(b.mm);
            // Owner 19 Dec 2026: warn AT the owner's size too (160 is not the end; a light warning only).
            const low = m !== null && m <= limits.bitWarnMm;
            warnEl.hidden = !low;
            warnEl.textContent = low ? `Bit is ${m} mm: at your warning size (${limits.bitWarnMm} mm). You can keep using it.` : '';
            val.classList.toggle('is-low', low);
            const c = m !== null && prevP ? Math.round((m - prevP.mm) * 2) / 2 : null;
            change.hidden = !prevP;
            change.textContent = prevP ? `${prevP.billNo ? `Last point (#${prevP.billNo})` : 'New'}: ${prevP.mm} mm${c === null ? '' : c === 0 ? ' · same size' : ` · change ${c > 0 ? '+' : '−'}${Math.abs(c)} mm`}` : '';
        };
        const stepMm = (dx) => {
            const base = halfMm(b.mm) ?? limits.newBitMm ?? NEW_BIT_MM['6.5'];
            b.mm = halfMm(base + dx);
            val.value = String(b.mm);
            paint();
        };
        val.addEventListener('input', () => { b.mm = val.value; paint(); });
        val.addEventListener('blur', () => { if (val.value !== '') { b.mm = halfMm(val.value); val.value = String(b.mm); paint(); } });
        const minus = el('button', { type: 'button', class: 'wkp-step', 'aria-label': 'Minus 0.5 mm', onclick: () => stepMm(-0.5) }, [icon('minus')]);
        const plus = el('button', { type: 'button', class: 'wkp-step', 'aria-label': 'Plus 0.5 mm', onclick: () => stepMm(0.5) }, [icon('plus')]);
        paint();
        return el('div', {}, [
            el('div', { class: 'wkp-mmrow' }, [el('span', { class: 'wkp-mmlbl', text: 'Size now' }), el('div', { class: 'wkp-mmbox' }, [minus, val, el('span', { text: 'mm' }), plus])]),
            change,
            warnEl
        ]);
    }

    function stepTools() {
        const feet = toolFeet(readTools(), app.history, { sameRig: billOfTool });
        const ran = (id) => feet[id]?.feet || 0;
        const list = tools();
        const kids = [top(3), el('h3', { class: 'wk-title', text: showTools ? 'Bit and hammer' : 'Same bit and hammer?' }),
            el('p', { class: 'wk-sub', text: showTools ? 'Pick what was used in this bore.' : `From the last bore on ${rigName()}` })];
        if (!showTools) {
            const bit = toolById(d.bits[0]?.toolId);
            const ham = toolById(d.hammerId);
            if (bit) {
                kids.push(el('div', { class: 'wk-tool' }, [
                    el('div', { class: 'wk-tool-h' }, [art('drill', 46), el('span', {}, [el('strong', { text: `Bit ${chipName(bit)}` }), el('small', { text: `${ran(bit.id).toLocaleString('en-IN')} ft run` })])]),
                    mmStepper(d.bits[0])
                ]));
            }
            if (ham) {
                const max = limits.hammerWarnFt[ham.size || '6.5'] || limits.hammerWarnFt['6.5'];
                const r = ran(ham.id);
                kids.push(el('div', { class: 'wk-tool' }, [
                    el('div', { class: 'wk-tool-h' }, [art('hammer', 46), el('span', {}, [el('strong', { text: `Hammer ${chipName(ham)}` }), el('small', { text: `${r.toLocaleString('en-IN')} ft run` })])]),
                    r >= max ? warn('warn', 'hammer', `Past ${max.toLocaleString('en-IN')} ft`, 'You can keep using it.') : warn('ok', 'hammer', 'Good', `${(max - r).toLocaleString('en-IN')} ft left of ${max.toLocaleString('en-IN')}`)
                ]));
            }
            if (!bit && !ham) kids.push(el('p', { class: 'wk-sub', text: d.bits[0]?.toolId || d.hammerId ? 'Its bit and hammer are not on this rig any more. They stay as saved.' : list.length ? 'No bit or hammer picked yet.' : 'No bits or hammers in Stock for this rig yet.' }));
        } else {
            // The lists: bits (+ changed at a depth), hammer (+ changed at a depth).
            const bitOpts = list.filter((t) => t.tool === 'bit').map((t) => ({ value: t.id, label: chipName(t), sub: `${lastMm(t, usage) ?? NEW_BIT_MM['6.5']} mm · ${ran(t.id).toLocaleString('en-IN')} ft` }));
            const hammerOpts = list.filter((t) => t.tool === 'hammer').sort((a, b) => ((a.size || '6.5') === '6.5' ? 0 : 1) - ((b.size || '6.5') === '6.5' ? 0 : 1))
                .map((t) => ({ value: t.id, label: chipName(t), sub: `${ran(t.id).toLocaleString('en-IN')} ft used` }));
            const keepPicked = (opts, id) => {
                if (!id || opts.some((o) => o.value === id)) return opts;
                const t = toolById(id);
                return [...opts, { value: id, label: chipName(t || { tool: 'bit', code: 'Old' }), sub: !t || !(onRig(t) || then(t)) ? 'not on this rig now' : 'finished' }];
            };
            const bitBlocks = d.bits.map((b, i) => {
                const at = i ? numIn(b.atFt, { step: '1', placeholder: 'ft', 'aria-label': 'Bit changed at feet' }) : null;
                at?.addEventListener('input', () => { b.atFt = at.value; });
                const mmBox = el('div', {});
                const drawMm = () => mmBox.replaceChildren(...(b.toolId ? [mmStepper(b)] : []));
                drawMm();
                return el('div', { class: `wkp-sub${i ? ' is-change' : ''}` }, [
                    i ? el('div', { class: 'wkp-at' }, [el('span', { text: 'Changed at' }), at, el('span', { text: 'ft' }),
                        el('button', { type: 'button', class: 'wkp-link is-danger', text: 'Remove', onclick: () => { d.bits.splice(i, 1); render(); } })]) : null,
                    bitOpts.length || b.toolId || canBuy ? chips(keepPicked(bitOpts, b.toolId), b.toolId, (v) => { b.toolId = v; b.mm = startMm(v); drawMm(); paintIcons(); },
                        buyChip('bit', (id) => { b.toolId = id; b.mm = startMm(id); })) : el('p', { class: 'wkp-empty', text: 'No bits in Stock for this rig yet.' }),
                    mmBox
                ]);
            });
            let hm2 = null;
            if (showHm2) {
                const at = numIn(d.hammerChangeFt, { step: '1', placeholder: 'ft', 'aria-label': 'Hammer changed at feet' });
                at.addEventListener('input', () => { d.hammerChangeFt = at.value; });
                hm2 = el('div', { class: 'wkp-sub is-change' }, [
                    el('div', { class: 'wkp-at' }, [el('span', { text: 'Changed at' }), at, el('span', { text: 'ft' }),
                        el('button', { type: 'button', class: 'wkp-link is-danger', text: 'Remove', onclick: () => { d.hammer2Id = ''; d.hammerChangeFt = ''; showHm2 = false; render(); } })]),
                    chips(keepPicked(hammerOpts, d.hammer2Id), d.hammer2Id, (v) => { d.hammer2Id = v; }, buyChip('hammer', (id) => { d.hammer2Id = id; }))
                ]);
            }
            kids.push(
                el('section', { class: 'wk-tool' }, [el('div', { class: 'wk-tool-h' }, [art('drill', 36), el('strong', { text: 'Bit' })]), ...bitBlocks,
                    el('button', { type: 'button', class: 'wkp-link', text: '+ Bit changed in this bore', onclick: () => { d.bits.push({ toolId: '' }); render(); } })]),
                el('section', { class: 'wk-tool' }, [el('div', { class: 'wk-tool-h' }, [art('hammer', 36), el('strong', { text: 'Hammer' })]),
                    hammerOpts.length || d.hammerId || canBuy ? chips(keepPicked(hammerOpts, d.hammerId), d.hammerId, (v) => { d.hammerId = v; }, buyChip('hammer', (id) => { d.hammerId = id; })) : el('p', { class: 'wkp-empty', text: 'No hammers in Stock for this rig yet.' }),
                    hm2 || el('button', { type: 'button', class: 'wkp-link', text: '+ Hammer changed in this bore', onclick: () => { showHm2 = true; render(); } })]),
                !list.length && !canBuy ? el('button', { type: 'button', class: 'wkp-link', text: 'Add bits & hammers in Stock ›', onclick: () => app.openStock?.() }) : null
            );
        }
        const note = noteOpen ? el('input', { type: 'text', class: 'tt-input wk-note', id: 'wkNote', maxlength: '200', value: d.note, placeholder: 'Note: hard rock at 300 ft, water at 380 ft …', 'aria-label': 'Note' }) : null;
        note?.addEventListener('input', () => { d.note = note.value; });
        kids.push(note || el('button', { type: 'button', class: 'wk-link', text: '+ Note (water, rock …)', onclick: () => { noteOpen = true; render(); setTimeout(() => document.getElementById('wkNote')?.focus(), 30); } }));
        kids.push(el('p', { class: 'wkp-lock' }, [icon('lock'), el('span', { text: 'Not on the customer’s bill.' })]));
        kids.push(foot([
            btn(showTools ? 'Save work details' : 'Yes, save', { kind: 'pri', ic: 'check', cls: 'tt-wide wk-save', onclick: () => save() }),
            showTools ? null : btn('Changed bit or hammer', { cls: 'tt-wide wk-changed', onclick: () => { showTools = true; render(); } })
        ]));
        return kids;
    }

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

    function doneView() {
        const { rec, comp, created } = saved;
        const sp = boreSpeed(rec.work || {}, rec.snapshot || {});
        const avg = avgSpeed(app.history, { rig, rigOf, exceptId: rec.id });
        const vs = sp.perHr > 0 && avg ? (sp.perHr > avg ? ` · faster than usual (${avg})` : sp.perHr < avg ? ` · slower than usual (${avg})` : ' · same as usual') : '';
        const items = rec.work ? attention(rec.work, comp) : [];
        // A rig without a compressor got one from this reading: say so, and where its services go.
        if (created && comp) items.unshift({ art: 'compressor', color: compColor(comp), state: 'new', t: `Compressor added · ${n1(comp.hrs?.now ?? 0)} hrs`, s: 'Add its last service', go: () => openCompressor(app, { rigId: compressorRigOf(bill0) }) });
        return [
            el('div', { class: 'wk-hero' }, [el('span', { class: 'wk-ring', 'aria-hidden': 'true' }, [icon('check')]), el('strong', { text: rec.work ? 'Work details saved' : 'Work details cleared' }),
                el('small', { text: `#${rec.billNo || ''}${sp.perHr !== null ? ` · ${sp.perHr} ft/hr${vs}` : ''}` })]),
            rec.work ? dieselLine(sp, rec.work) : null,
            items.length ? el('div', { class: 'wk-lbl', text: `Needs attention · ${items.length}` }) : null,
            ...items.map(attRow),
            foot([
                btn('New Bill', { kind: 'pri', ic: 'plus', cls: 'tt-wide wk-newbill', onclick: () => { sheet.close(); if (onNewBill) onNewBill(); else app.startNewBill?.({ fresh: true }); } }),
                // Owner only (owner pick 20 Dec 2026): the bore's work report, like a bill.
                canSeeWorkReport() && rec.work ? btn('Work report', { ic: 'file-text', cls: 'tt-wide wk-report', onclick: () => openBoreReport(app, rec.id) }) : null,
                !isOwnerOrLocal() && rec.work ? el('a', { class: 'tt-btn tt-wide wk-wa', href: `https://wa.me/?text=${encodeURIComponent(shareText(rec))}`, target: '_blank', rel: 'noopener' }, [icon('message-circle'), el('span', { text: 'Send to owner on WhatsApp' })]) : null,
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

    function next() {
        if (step === 1) { if (closeBad()) { sheet.say('Compressor hour meter close is less than the start.'); return; } step = 2; target = 'close'; }
        else if (step === 2) step = 3;
        render();
        sheet.scroller?.scrollTo?.({ top: 0 });
    }

    function render() {
        clearTimeout(meterLater);
        const kids = (step === 'view' ? viewOnly() : step === 'done' ? doneView() : step === 1 ? stepMeter() : step === 2 ? stepTeam() : stepTools()).filter(Boolean);
        const at = step === 1 && meterKeys.parentElement === sheet.body ? kids.indexOf(meterKeys) : -1;
        if (at < 0) sheet.body.replaceChildren(...kids);
        else {
            for (const c of [...sheet.body.children]) if (c !== meterKeys) c.remove();
            meterKeys.before(...kids.slice(0, at));
            meterKeys.after(...kids.slice(at + 1));
        }
        sheet.body.dataset.step = String(step);
        paintIcons();
    }

    function save() {
        const idx = (app.history || []).findIndex((b) => b.id === billId);
        if (idx < 0) { sheet.close(); return; }
        const bill = app.history[idx];
        const s = bill.snapshot || {};
        if (startLocked) d.compStart = old ? String(old.compStart ?? '') : String(autoStart ?? ''); // never changed by a manager
        if (closeBad()) { sheet.say('Compressor hour meter close is less than the start.'); step = 1; render(); return; }
        const repair = s.drillingType === 'repair';
        const helpers = [...team].filter((id) => id !== d.operatorId);
        const work = cleanWork({
            ...(old || {}),
            operatorId: d.operatorId,
            helperIds: helpers,
            compStart: d.compStart, compEnd: d.compEnd,
            hammerId: d.hammerId,
            hammer2Id: d.hammer2Id,
            hammerChangeFt: d.hammer2Id ? d.hammerChangeFt : '',
            bits: d.bits.filter((x, i) => i === 0 || x.toolId),
            obFeet: repair ? null : (old?.obFeet ?? null),
            note: d.note
        });
        if (d.bits.some((x) => x.toolId && (x.mm === '' || x.mm === null || x.mm === undefined))) { sheet.say('Enter the bit size (mm).'); return; }
        const problem = checkWork(work, { totalDepth: Number(s.totalDepth) || 0 });
        if (problem) { sheet.say(problem); return; }
        const rec = { ...bill };
        if (work) rec.work = work; else delete rec.work;
        rec.updatedAt = new Date().toISOString();
        app.history[idx] = rec;
        app.saveToStorage(STORAGE_KEYS.history, app.history, []);
        // The team gets Present on the bill's day (owner pick 5); a mark already there is kept.
        if (work && can('workers') && day <= todayYmd()) {
            const att = storage.getList(STORAGE_KEYS.attendance) || [];
            // A day before they came to this rig is marked by the rig they were on (a manager cannot see it).
            const recs = teamPresent(readWorkers(), att, [work.operatorId, ...(work.helperIds || [])], day).filter((w) => seesRig(rigOnDay(w, day)))
                .map((w) => markDay(w, day, 'present', { by: currentUser() || null }).record).filter(Boolean);
            if (recs.length) {
                const ok = app.saveToStorage ? app.saveToStorage(STORAGE_KEYS.attendance, upsertAll(att, recs)) : (storage.setList(STORAGE_KEYS.attendance, upsertAll(att, recs)), true);
                if (ok) window.dispatchEvent(new CustomEvent('drillrig:attendance-changed'));
            }
        }
        const cm = compressorMeter(app, rec, work);
        const comp = cm?.vehicle || compressor();
        onSaved?.(rec);
        app.onWorkSaved?.(rec);
        saved = { rec, comp, created: !!cm?.created };
        step = 'done';
        render();
        sheet.scroller?.scrollTo?.({ top: 0 });
    }

    render();
    return sheet;
}
