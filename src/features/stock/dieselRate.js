// The one "diesel per hour" of a rig (owner, 22 Dec 2026: litres per hour and about how many rupees).
// Compressor page, Work details, Work report and the tanks in Stock all read it from here.
//   the owner's number on the Compressor page → else what the fills show → else 62 L/hr to start.
import { STORAGE_KEYS, storage } from '../../data/storage.js';
import { readVehicles } from '../units/unitsUI.js';
import { rigCompressor, vehiclesOf } from '../units/unitMath.js';
import { wasOnRig } from '../../cloud/moved.js';
import { billDay } from './stockMath.js';
import { vehicleBores } from './dieselForm.js';
import { tankOf, tankLevel, fillsOf, typedReads, useRate, lastDieselRate } from './dieselMath.js';
import { todayYmd } from '../workers/workersMath.js';

/** Diesel per hour until the owner changes it or the fills show it (owner 20 Dec 2026). */
export const DIESEL_PER_HR = 62;
const readCash = () => storage.getList(STORAGE_KEYS.cash) || [];
const ownNumber = (list, rigId) => { const n = Number(rigCompressor(list, rigId)?.dieselPerHr); return n > 0 ? n : null; };
/** For tankLevel(): the owner's number and the start number of this rig. */
export const tankRates = (rigId) => ({ setPerHr: ownNumber(readVehicles(), rigId), startPerHr: DIESEL_PER_HR });

const compressorTanks = (list, rigId) => vehiclesOf(list, rigId).filter((v) => tankOf(v)?.feeds === 'compressor');

/** { perHr, from: 'you' | 'fills' | 'start', rupees: ₹ per litre paid last or null } */
export function rigDiesel(app, rigId) {
    const list = readVehicles();
    const cash = readCash();
    const rupees = lastDieselRate(cash);
    const own = ownNumber(list, rigId);
    if (own) return { perHr: own, from: 'you', rupees };
    for (const v of compressorTanks(list, rigId)) {
        const fills = fillsOf(cash, v.id);
        const reads = typedReads(v);
        if (fills.length < 2 && reads.length < 2) continue;
        const { perHr } = useRate(fills, vehicleBores(app, v), { feeds: 'compressor', today: todayYmd(), reads });
        if (perHr) return { perHr, from: 'fills', rupees };
    }
    return { perHr: DIESEL_PER_HR, from: 'start', rupees };
}

/** Diesel of these hours: { litres, amount (₹ or null) }. */
export function dieselFor(hours, d) {
    const litres = Math.round(Number(hours) * d.perHr);
    return { litres, amount: d.rupees ? Math.round(litres * d.rupees) : null };
}

/** The compressor's tank with this bill's hours counted: { vehicle, level } or null when not known (or another one was here that day). */
export function tankAfter(app, rigId, bill, work) {
    const v = compressorTanks(readVehicles(), rigId).find((x) => wasOnRig(x, rigId, billDay(bill)));
    if (!v) return null;
    const history = (app.history || []).map((b) => (b.id === bill.id ? { ...b, work: { ...(b.work || {}), ...work } } : b));
    const lv = tankLevel(v, { cash: readCash(), bores: vehicleBores({ history }, v), today: todayYmd(), ...tankRates(rigId) });
    return lv.level === null ? null : { vehicle: v, level: lv.level };
}
