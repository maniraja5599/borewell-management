// Rigs we hire on this phone: read, save, who may use them, and what this business does
// (brand.workAs: 'rig' = owns rigs, 'agent' = hires rigs, 'both'). Maths: hireMath.js.
import { STORAGE_KEYS, storage } from '../../data/storage.js';
import { can, isOwnerOrLocal } from '../../cloud/access.js';
import { canExpense } from '../cash/payPart.js';
import { putDealer, readRawDealers, removeDealer, seesAll } from '../dealers/dealerStore.js';
import { lastPipeCost } from '../stock/stockHubMath.js';
import { stockSettings } from '../stock/stockMath.js';
import { lastFiveCost } from '../stock/pipe5.js';
import { PIPES, hireBooks, makeHireRig } from './hireMath.js';

/** Hired rigs are kept in the dealers list (both are people we pay), so they sync and are backed up the same way. */
export const readHireRigs = () => readRawDealers().filter((d) => d?.hire === true && d.id && !d.deleted);
/** Rates, rig cost and what we owe: only for the people who see all the money of the company. */
export const canHire = () => can('stock') && canExpense() && seesAll();

export const workAs = (app) => (['agent', 'both'].includes(app?.brand?.workAs) ? app.brand.workAs : 'rig');
/** Has no rig of its own: rig pages, diesel, bits and work details are not shown. */
export const isAgent = (app) => workAs(app) === 'agent';
/** "Rigs I hire" is part of this person's app. */
export const showsHire = (app) => canHire() && (workAs(app) !== 'rig' || readHireRigs().length > 0);
export const seesProfit = () => isOwnerOrLocal();

export const hireNow = (app) => hireBooks({ rigs: readHireRigs(), bills: app?.history || [], cash: storage.getList(STORAGE_KEYS.cash) || [] });

export function saveHireRig(app, input, existing = null) {
    const r = makeHireRig(input, { existing, rigs: readHireRigs() });
    if (r.error) return r;
    return putDealer(app, r.rig) ? r : { error: 'Could not save. Try again.' };
}
export function hideHireRig(app, rec, hidden) {
    const rig = { ...rec, updatedAt: new Date().toISOString() };
    if (hidden) rig.hidden = true; else delete rig.hidden;
    return putDealer(app, rig);
}
export const removeHireRig = (app, id) => removeDealer(app, id);

/** ₹ of one pipe of each size now: the last purchase, else the price in the pipe settings (0 = not known). */
export function pipePrices(app) {
    const entries = storage.getList(STORAGE_KEYS.stock) || [];
    const st = stockSettings(app?.brand);
    return { pipeFt: st.pipeFt, pipeRate: Object.fromEntries(PIPES.map(([k]) => [k, k === 'pvc5' ? lastFiveCost(entries, st.pipeFt) : lastPipeCost(entries, k) || st.cost[k] || 0])) };
}
