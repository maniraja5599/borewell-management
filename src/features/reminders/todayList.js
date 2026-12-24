// "Today" on the Notifications page (owner, 24 Dec 2026): new bills, payments and bill changes of the
// day, from the activity log the server already keeps (cloud/activity.js). Owner only; needs a signal.
// Nothing today = yesterday's. A tap opens the bill.
import { fetchActivity } from '../../cloud/activity.js';
import { getAccess, getRole } from '../../cloud/access.js';
import { newFeet } from '../../core/bores.js';

const rupee = (n) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;
const dayOf = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
const timeOf = (d) => d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

/** One log entry → a row, or null when there is nothing to tell (a note changed). feetOf(id): feet of that bill. (pure) */
export function activityRow(e, feetOf = () => 0) {
    const s = e?.summary || {};
    const quote = s.docType === 'QUOTATION';
    const no = s.billNo || '';
    const who = e.actor_is_me ? 'You' : e.actor_name || 'Staff';
    const bill = `${quote ? 'Quotation' : 'Bill'} ${no}`.trim();
    const line = (...a) => a.filter(Boolean).join(', ');
    const row = (art, title, sub, gone = false) => ({ art, title, sub, id: gone ? null : e.record_id });
    if (e.action === 'create') {
        const ft = Number(feetOf(e.record_id)) || 0;
        return row('receipt', line(`New ${quote ? 'quotation' : 'bill'}${no ? ` ${no}` : ''}`, rupee(s.total)), line(who, s.custName, ft > 0 ? `${ft.toLocaleString('en-IN')} ft` : ''));
    }
    if (e.action === 'delete') return row('trash-2', `${bill} deleted`, line(who, s.custName, rupee(s.total)), true);
    if (e.action === 'restore') return row('receipt', `${bill} came back`, line(who, s.custName, rupee(s.total)));
    if (e.action !== 'update') return null;
    const paid = s.prevPaid === undefined ? 0 : (Number(s.paid) || 0) - (Number(s.prevPaid) || 0);
    const left = Math.max(0, (Number(s.total) || 0) - (Number(s.paid) || 0));
    if (paid > 0) return row('coins', `Payment ${rupee(paid)}`, line(bill, left ? `${rupee(left)} left` : 'fully paid', who));
    if (paid < 0) return row('wallet', `Payment ${rupee(-paid)} taken off`, line(bill, s.custName, who));
    if (s.prevTotal !== undefined) return row('file-text', `${bill} changed`, line(`${rupee(s.prevTotal)} → ${rupee(s.total)}`, who));
    return null;
}

/** { label: 'Today' | 'Yesterday', rows } — newest first, or null when both days are empty. (pure) */
export function dayList(entries, now = new Date(), feetOf) {
    const y = new Date(now); y.setDate(y.getDate() - 1);
    for (const [label, day] of [['Today', dayOf(now)], ['Yesterday', dayOf(y)]]) {
        const rows = (entries || []).map((e) => {
            const at = new Date(e.at);
            const r = dayOf(at) === day ? activityRow(e, feetOf) : null;
            return r && { ...r, time: timeOf(at) };
        }).filter(Boolean);
        if (rows.length) return { label, rows };
    }
    return null;
}

let last = null; // { company, entries }: shown at once, then asked again
export const canSeeToday = () => getRole() === 'owner' && Boolean(getAccess()?.companyId);
export function todayNow(app) {
    if (!canSeeToday() || last?.company !== getAccess().companyId) return null;
    const bills = new Map((app.history || []).map((b) => [String(b.id), b]));
    return dayList(last.entries, new Date(), (id) => newFeet(bills.get(String(id))?.snapshot));
}
export async function loadToday() {
    if (!canSeeToday()) return;
    const company = getAccess().companyId;
    const entries = await fetchActivity({ kind: 'bill', limit: 60 });
    if (entries && getAccess()?.companyId === company) last = { company, entries };
}
