// The list of questions ("Ask the owner", SQL 0038) on this phone: loads it, keeps it, tells the screens.
// Owners get everybody's, staff their own. Kept small on purpose: the 🔔 button reads it too.
import { getAccess, getRole, isOwnerOrLocal, isViewer } from '../../cloud/access.js';
import { getSupabase } from '../../cloud/auth.js';

const DONE_KEY = 'drillrig_asks_done';     // answers this phone already dealt with
const GRANT_KEY = 'drillrig_ask_grants';   // discount / new total the owner allowed, used when the bill is saved
let rows = [];
let at = 0;
let missing = false; // server without 0038
let running = null;

const read = (k) => { try { const v = JSON.parse(localStorage.getItem(k) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v.slice(0, 80))); } catch { /* ignore */ } };
export const isDone = (id) => read(DONE_KEY).includes(id);
export const markDone = (id) => write(DONE_KEY, [id, ...read(DONE_KEY).filter((x) => x !== id)]);
export const grants = () => read(GRANT_KEY);
export const addGrant = (g) => write(GRANT_KEY, [g, ...grants().filter((x) => x.id !== g.id)]);
export const dropGrant = (id) => write(GRANT_KEY, grants().filter((x) => x.id !== id));

/** A signed-in person who works here but is not the owner (view only has nothing to ask). */
export const isStaff = () => Boolean(getAccess()) && !isOwnerOrLocal() && !isViewer();
export const askRows = () => rows;
/** Owner: questions waiting for an answer. */
export const needsMyOk = () => (getRole() === 'owner' ? rows.filter((r) => r.status === 'waiting' && !r.mine) : []);
export const myAsks = () => rows.filter((r) => r.mine);
export const waitingAsk = (kinds, bill, ref = '') => rows.find((r) => r.mine && r.status === 'waiting' && kinds.includes(r.kind) && r.bill === String(bill) && r.ref === String(ref));

const tell = () => { try { window.dispatchEvent(new CustomEvent('drillrig:asks-changed')); } catch { /* ignore */ } };
export function putRow(row) {
    if (!row?.id) return;
    rows = [row, ...rows.filter((r) => r.id !== row.id)].filter((r) => r.status !== 'gone');
    tell();
}

/** Ask the server something in plain words: throws an Error the person can read. */
export async function askRpc(name, args) {
    let res;
    try { res = await (await getSupabase()).rpc(name, args); } catch { throw new Error('No internet. Try again, or call the owner.'); }
    const { data, error } = res;
    if (error) {
        const t = `${error.message || ''} ${error.code || ''}`;
        console.warn('[asks]', t);
        if (/PGRST202|could not find the function/i.test(t)) { missing = true; throw new Error('Not ready yet. Close DrillRig, open it again and try.'); }
        if (/fetch|network|timeout|load failed|in time/i.test(t)) throw new Error('No internet. Try again, or call the owner.');
        if (/42501|jwt|permission|not allowed/i.test(t)) throw new Error('You cannot do this with this sign-in.');
        throw new Error('Something went wrong. Try again.');
    }
    if (data && data.ok === false) throw new Error(data.error || 'Something went wrong. Try again.');
    return data;
}

/** Load the list when it is older than `maxAge` ms. Quiet: offline keeps the last list. */
export async function refreshAsks(maxAge = 0) {
    const a = getAccess();
    if (!a?.companyId || !a.userId || missing || (typeof navigator !== 'undefined' && navigator.onLine === false)) return rows;
    if (running) return running;
    if (maxAge && Date.now() - at < maxAge) return rows;
    at = Date.now();
    running = (async () => {
        try {
            const list = await askRpc('drillrig_approvals', { p_company: a.companyId });
            if (getAccess()?.companyId === a.companyId && Array.isArray(list)) { rows = list; tell(); }
        } catch { /* next time */ } finally { running = null; }
        return rows;
    })();
    return running;
}
export function forgetAsks() { rows = []; at = 0; tell(); }
