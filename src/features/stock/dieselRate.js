// The one "diesel per hour" of a rig (owner, 22 Dec 2026: litres per hour and about how many rupees).
// Compressor page, Work details, Work report and the tanks in Stock all read it from here.
//   the owner's number on the Compressor page → else what the fills show → else 62 L/hr to start.
import { STORAGE_KEYS, storage } from '../../data/storage.js';
import { readVehicles } from '../units/unitsUI.js';
import { rigCompressor, vehiclesOf } from '../units/unitMath.js';
import { rigBores } from './dieselForm.js';
import { tankOf, tankLevel, fillsOf, readsOf, useRate, lastDieselRate } from './dieselMath.js';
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
    const tanks = compressorTanks(list, rigId).filter((v) => fillsOf(cash, v.id).length > 1 || readsOf(v).length > 1);
    if (tanks.length) {
        const bores = rigBores(app, rigId);
        for (const v of tanks) {
            const { perHr } = useRate(fillsOf(cash, v.id), bores, { feeds: 'compressor', today: todayYmd(), reads: readsOf(v) });
            if (perHr) return { perHr, from: 'fills', rupees };
        }
    }
    return { perHr: DIESEL_PER_HR, from: 'start', rupees };
}

/** Diesel of these hours: { litres, amount (₹ or null) }. */
export function dieselFor(hours, d) {
    const litres = Math.round(Number(hours) * d.perHr);
    return { litres, amount: d.rupees ? Math.round(litres * d.rupees) : null };
}

/** The compressor's tank with this bill's hours counted: { vehicle, level } or null when not known. */
export function tankAfter(app, rigId, bill, work) {
    const v = compressorTanks(readVehicles(), rigId)[0];
    if (!v) return null;
    const history = (app.history || []).map((b) => (b.id === bill.id ? { ...b, work: { ...(b.work || {}), ...work } } : b));
    const lv = tankLevel(v, { cash: readCash(), bores: rigBores({ history }, rigId), today: todayYmd(), ...tankRates(rigId) });
    return lv.level === null ? null : { vehicle: v, level: lv.level };
}
