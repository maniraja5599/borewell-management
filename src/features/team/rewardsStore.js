// The server's numbers for "Refer and earn", "My balance", "My plan", the Pay page and the refer line on Home
// (drillrig_my_rewards, SQL 0058: rupees; before that it was days). Kept on the phone, so Menu and Home show the last known numbers at once
// and without internet. Owners only. Nothing here touches bills.
import { getSupabase } from '../../cloud/auth.js';
import { getAccess } from '../../cloud/access.js';
import { storage } from '../../data/storage.js';

const KEY = 'drillrig_rewards_v2'; // v1 held days
const FRESH_MS = 6 * 3600e3;
let running = null;
let failedAt = 0; // no signal or an older server: not asked again on every repaint

export async function rewardsRpc(name, args) {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new Error('No internet. Try again when the phone has signal.');
    const sb = await getSupabase();
    const { data, error } = await sb.rpc(name, args);
    if (error) {
        const e = new Error(/fetch|network/i.test(error.message || '') ? 'No internet. Try again when the phone has signal.' : error.message || 'Request failed');
        e.missing = /function .* does not exist|schema cache|Could not find/i.test(error.message || '');
        throw e;
    }
    return data;
}

const owner = () => { const a = getAccess(); return a?.companyId && a.role === 'owner' ? a : null; };
const read = () => { try { return JSON.parse(storage.getRaw(KEY) || 'null'); } catch { return null; } };

/** The last numbers of this business, or null (another business, not the owner, never loaded). */
export function cachedRewards() {
    const a = owner();
    const v = a && read();
    return v && v.c === a.companyId ? v.r : null;
}

/** Ask the server (at most every 6 hours unless forced). Tells the open pages when it has news. */
export async function loadRewards({ force = false } = {}) {
    const a = owner();
    if (!a) return null;
    const v = read();
    if (!force && v?.c === a.companyId && Date.now() - v.at < FRESH_MS) return v.r;
    if (!force && Date.now() - failedAt < 10 * 60e3) return v?.c === a.companyId ? v.r : null;
    if (running?.c === a.companyId) return running.p;
    const p = rewardsRpc('drillrig_my_rewards', { p_company: a.companyId }).then((r) => {
        try { storage.setRaw(KEY, JSON.stringify({ c: a.companyId, at: Date.now(), r })); } catch { /* storage full: still shown */ }
        window.dispatchEvent(new CustomEvent('drillrig:rewards-changed'));
        failedAt = 0;
        return r;
    }, (e) => { failedAt = Date.now(); throw e; }).finally(() => { running = null; });
    running = { c: a.companyId, p };
    return p;
}

/** Rupees a rig costs for a month, or null while it is not decided (the server is the only place that knows it). */
export const planPrice = () => cachedRewards()?.plan?.price || null;
/** The lower price of every further rig, or null when all cost the same (SQL 0064). */
export const planMore = () => { const p = cachedRewards()?.plan; return p?.more > 0 && p.more < p.price ? p.more : null; };
/** The rig that has the full price: the oldest one in use. */
export const firstRig = (rigs) => rigs.find((r) => r.id === cachedRewards()?.plan?.first) || rigs[0] || null;
export const inr = (n) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;

/** Whole days until the days since joining are enough (0 = over, or an older server). Owner, 23 Dec 2026: 10 days. */
export const waitDays = (x, now = Date.now()) => { const t = Date.parse(x?.from || ''); return Number.isFinite(t) ? Math.max(0, Math.ceil((t - now) / 864e5)) : 0; };
/** Bills this friend has to make: the promise they joined with. */
export const needOf = (x, r) => x?.need || r?.rules?.min_bills || 6;

/** Everything done but the payment (SQL 0065, owner 25 Dec 2026): the friend pays for their plan before the money comes. */
export const onlyPay = (x, r) => x?.status === 'pending' && x.paid === false && !x.other_day && (x.bills || 0) >= needOf(x, r) && !waitDays(x);

/** Friends who are not finished, closest first: [{ x, left (bills), money }]. Every friend gives the same; past a yearly limit (none now) nothing. */
export function onTheWay(r) {
    if (!r?.me || !r.rules) return [];
    return (r.referrals || []).filter((x) => x.status === 'pending').map((x) => ({ x, left: Math.max(0, needOf(x, r) - (x.bills || 0)) }))
        .sort((a, b) => a.left - b.left || waitDays(a.x) - waitDays(b.x))
        .map((f, i) => ({ ...f, money: i >= r.me.left ? 0 : r.rules.you }));
}
/** The friend closest to the money who still has something to do in the app (a payment is nothing to remind on Home). */
export const nextFriend = (r) => onTheWay(r).find((f) => !onlyPay(f.x, r)) || null;
