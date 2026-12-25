// The Aadhaar number of a staff person (owner, 25 Dec 2026, canvas boards 25 and 26; server: SQL 0061).
// The full number is kept locked in the cloud only. A phone has just the last 4 digits (worker.aadhaarLast4), so it is
// in no backup file, report, picture or search. The owner, or one person they allow, opens it for 30 seconds; the
// server writes down who opened it and when.
import { getAccess, getRole } from '../../cloud/access.js';
import { plainRpc } from '../../cloud/plainRpc.js';
import { digits } from './aadhaar.js';

export const SHOW_SECONDS = 30;
const NEED_NET = 'No internet. The Aadhaar number is kept in the cloud, so it needs signal.';

const company = () => {
    const id = getAccess()?.companyId;
    if (!id) throw new Error('Sign in first. The Aadhaar number is kept in the cloud, not on this phone.');
    return id;
};
const ask = async (name, args) => plainRpc(name, { p_company: company(), ...args }, { offline: NEED_NET });

/** Keep a number ('' = take it away). Returns the last 4 digits (null = none). */
export const saveId = async (workerId, number) => (await ask('drillrig_id_save', { p_worker: workerId, p_number: digits(number) })).last4 || null;
/** The full number; the server notes that this person opened it. */
export const openId = async (workerId) => (await ask('drillrig_id_open', { p_worker: workerId })).number;
export const idInfo = async (workerId) => ask('drillrig_id_info', { p_worker: workerId });
export const allowId = async (userId) => { can.of = ''; return ask('drillrig_id_allow', { p_user: userId || null }); };

// May this person open numbers? The owner always; a manager / office person only when the owner allowed them.
const can = { of: '', yes: false };
export async function mayOpenIds(workerId) {
    if (getRole() === 'owner') return true;
    const a = getAccess();
    if (!a?.companyId || !['manager', 'office'].includes(a.role)) return false;
    const key = `${a.companyId}|${a.userId}`;
    if (can.of !== key) { try { can.yes = (await idInfo(workerId)).can === true; can.of = key; } catch { return false; } }
    return can.yes;
}
