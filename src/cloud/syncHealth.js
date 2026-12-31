// Bills and the cloud, looked at once a day after sign-in (owner, 31 Dec 2026: find problems before the person does):
// changes that have waited more than a day, and an owner's phone that holds another number of bills than our server.
// Only numbers are compared. Both go to the super admin's "App errors" (errorLog.js).
import { getSyncInfo, syncNow, unsyncedCount } from './sync.js';
import { getSupabase } from './auth.js';
import { noteError } from './errorLog.js';
import { storage } from '../data/storage.js';

const KEY = 'drillrig_same_day';
const DAY = 864e5;

/** Something typed here is not in the cloud although the internet is there (pure). */
export const waitsLong = ({ pending, lastSyncAt, now, online }) => online && pending > 0 && lastSyncAt > 0 && now - lastSyncAt > DAY;
/** Is the number of bills another one? Only an owner's phone has them all, and only when nothing waits (pure). */
export const differs = ({ phone, server, pending, role }) => role === 'owner' && pending === 0 && Number.isInteger(server) && phone !== server;

const billsHere = (app) => new Set((app.history || []).map((h) => String(h?.id ?? '')).filter(Boolean)).size;
async function counts(app) {
    await syncNow();
    const info = getSyncInfo();
    const { data, error } = await (await getSupabase()).rpc('drillrig_my_bill_count', { p_company: info?.companyId });
    return { phone: billsHere(app), server: error || data === null ? null : Number(data), pending: unsyncedCount(app), role: info?.role || 'owner' };
}

export function watchSync(app) {
    if (watchSync.done) return;
    watchSync.done = true;
    const look = async () => {
        try {
            const info = getSyncInfo();
            if (!info?.companyId || navigator.onLine === false || document.visibilityState !== 'visible') return;
            const pending = unsyncedCount(app);
            if (waitsLong({ pending, lastSyncAt: info.lastSyncAt, now: Date.now(), online: true })) noteError('Not in the cloud for more than a day', '', { place: `sync:${pending} waiting` });
            if (Date.now() - Number(storage.getRaw(KEY) || 0) < DAY) return;
            const a = await counts(app);
            if (a.server === null) return; // no signal, or the server is older than the app
            storage.setRaw(KEY, String(Date.now()));
            if (!differs(a)) return;
            await new Promise((r) => setTimeout(r, 20e3)); // another phone may be sending just now: look twice
            const b = await counts(app);
            if (differs(b)) noteError('Phone and cloud have different bills', '', { place: `sync:phone ${b.phone}, cloud ${b.server}` });
        } catch { /* next time */ }
    };
    setTimeout(look, 60e3);
    setInterval(look, 6 * 36e5);
}
