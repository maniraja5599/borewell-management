// What a bore's work details start with, before anything is typed: the reading before it, whose turn it is, the bit and the
// hammer used last on this rig. The page (workPage.js) shows it; "Save all 3 bores" writes it for each bore (shareSave.js).
import { getRole, isOwnerOrLocal } from '../../cloud/access.js';
import { billRigId, multiRig } from '../team/rigFilter.js';
import { wasOnRig } from '../../cloud/moved.js';
import { readWorkers } from '../workers/workersUI.js';
import { rigOnDay } from '../workers/attendanceMath.js';
import { readTools } from '../tools/toolsUI.js';
import { shortDay } from '../bookings/bookingMath.js';
import { findBooking } from '../bookings/bookingStore.js';
import { isKind, shortDate, toolLimits, NEW_BIT_MM } from '../tools/toolsMath.js';
import { readVehicles, unitRigs, canSeeVehicles } from '../units/unitsUI.js';
import { compressorOn, meterStartFrom, startReading, unitOf } from '../units/unitMath.js';
import { compressorRigOf } from '../units/compressorPage.js';
import { bitAround, closeBefore, lastWorkBefore, nextMm, nextOperator, workRuns } from './workMath.js';

export const LOCAL_RIG = 'local';
const todayYmd = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const dayOfBill = (b) => String(b.billDate || b.createdAt || '').slice(0, 10) || todayYmd();
/** "30 Dec", with the year only when it is not this one. */
export const dayWords = (day) => (day === todayYmd() ? 'today' : day.slice(0, 4) === todayYmd().slice(0, 4) ? shortDay(day) : shortDate(day));
export const canWork = () => isOwnerOrLocal() || ['manager', 'driver'].includes(getRole());
export const rigOf = (b) => (multiRig() ? billRigId(b) : null);
export const isOperator = (w) => (w?.type || 'operator') === 'operator';

// "Use KB-1023" on the page Which bit?: the next bore of this rig starts with it. Kept on this phone.
const NEXT_BIT = 'drillrig_next_bit';
const rigKey = (rig) => rig || LOCAL_RIG;
const nextBits = () => { try { return JSON.parse(localStorage.getItem(NEXT_BIT) || '{}') || {}; } catch { return {}; } };
export const nextBitOf = (rig) => nextBits()[rigKey(rig)]?.id || '';
export const nextBitDay = (rig) => nextBits()[rigKey(rig)]?.day || '';
export function setNextBit(rig, id, day = todayYmd()) {
    const all = nextBits();
    if (id) all[rigKey(rig)] = { id, day }; else delete all[rigKey(rig)];
    try { localStorage.setItem(NEXT_BIT, JSON.stringify(all)); } catch { /* ignore */ }
}

/** workStart(app, bill, { history }) — history: the bills with the bores before it already filled in (several at once). */
export function workStart(app, bill, { history = app.history || [] } = {}) {
    const rig = rigOf(bill);
    const day = dayOfBill(bill);
    const onRig = (x) => !multiRig() || !x.rigId || x.rigId === LOCAL_RIG || x.rigId === rig;
    const prev = lastWorkBefore(history, bill, { rigOf });
    // Typed in later: what was on this rig on the day of the bore comes first, then what is on it now.
    // (A manager with one rig: only something that moved can have been on another rig that day.)
    const then = (t) => (t.rigLog?.length ? wasOnRig(t, billRigId(bill), day) : onRig(t));
    const tools = () => readTools().filter((t) => t && (t.status || 'active') === 'active' && (onRig(t) || then(t))).sort((a, b) => then(b) - then(a));
    const keepActive = (id, kind) => (id && tools().some((t) => t.id === id && isKind(t, kind)) ? id : '');
    const firstOf = (kind, ok = () => true) => (tools().filter((t) => isKind(t, kind) && ok(t))[0]?.id || '');
    const lastBit = prev ? [...(prev.bits || [])].reverse().find((b) => b?.toolId)?.toolId : '';
    const lastHammer = prev ? (prev.hammer2Id || prev.hammerId) : '';
    // The OB hammer comes by itself: the one of the bore before, else the rig's own if it was there on the day of this bore.
    const obNow = () => keepActive(prev?.obHammerId, 'ob') || firstOf('ob', (t) => String(t.firstUsedOn || t.purchasedOn || '') <= day);
    const chosen = nextBits()[rigKey(rig)];
    const booked = bill.bookingId ? findBooking(bill.bookingId) : null; // "Start" was tapped on Home: the bit that went in then
    /** The bit that went in at Start is the bit of this bore, also when it was worn out by it and is "not in use" now. */
    const startBit = () => { const t = booked?.startBit && readTools().find((x) => x.id === booked.startBit); return t && !t.deleted && isKind(t, 'bit') && (onRig(t) || then(t)) ? t.id : ''; };
    const bitNow = () => startBit() || (chosen && chosen.day <= day ? keepActive(chosen.id, 'bit') : '') || keepActive(lastBit, 'bit') || firstOf('bit');
    const limits = toolLimits(app.brand);
    /** The size a bit goes in with on this bore: 0.5 mm less than at its bore before. */
    const mmOf = (id) => { const t = readTools().find((x) => x.id === id); return t ? nextMm(bitAround(history, t, bill)) ?? limits.newBitMm ?? NEW_BIT_MM['6.5'] : ''; };

    // First bore with work details on this rig: Start comes from the compressor in Vehicles.
    const fromVehicles = () => {
        if (!canSeeVehicles()) return null;
        if (history.some((b) => b && !b.deleted && b.work && b.work.compEnd !== null && b.work.compEnd !== undefined && b.work.compEnd !== '' && rigOf(b) === rig)) return null;
        if (!unitRigs().length) return null;
        return meterStartFrom(compressorOn(readVehicles(), compressorRigOf(bill), day), day);
    };
    // Start = the close of the rig's bore before; another compressor since then = that one's own meter.
    const seeComp = canSeeVehicles() && unitRigs().length > 0;
    const compressor = () => (seeComp ? compressorOn(readVehicles(), compressorRigOf(bill), day) : null);
    const before = closeBefore(history, bill, { rigOf });
    const autoStart = () => startReading(compressor(), before, day, seeComp ? unitOf(readVehicles(), compressorRigOf(bill))?.compLeft : '') ?? fromVehicles();

    // Operators of this rig, now or on the day of the bore.
    const wasHere = (w) => (w.rigLog?.length ? rigOnDay(w, day) === billRigId(bill) : onRig(w));
    const staff = () => readWorkers().filter((w) => w && isOperator(w) && w.status !== 'left' && (onRig(w) || wasHere(w)))
        .sort((a, b) => String(a.name).localeCompare(String(b.name)));
    const turn = () => nextOperator(history, bill, staff().filter(wasHere).map((w) => w.id), { rigOf }) || '';
    const cased = () => workRuns(bill).some((r) => r.casing > 0);

    return { rig, day, onRig, prev, booked, then, tools, keepActive, firstOf, lastBit, lastHammer, obNow, bitNow, limits, mmOf, compressor, before, autoStart, staff, wasHere, turn, cased };
}
