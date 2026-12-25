// The rig set-up in words (owner, 25 Dec 2026): what is still to add, vehicle by vehicle, and after the set-up
// "What happens now": every reminder that will come, with its day and how far before. Pure, no DOM. unitsUI.js draws it.
import { PAPER_DAYS, METER_TEXT, missingItems, papersDue, serviceVehicles, servicesDue, serviceWhen, shortYmd, typeOf, unitOf, vehicleTitle, vehiclesOf } from './unitMath.js';
import { emiDate, nextEmiMonth } from './assetMath.js';

const num = (n) => Math.round(Number(n) || 0).toLocaleString('en-IN');
const plain = (s) => String(s || '').replace(/\s*·\s*/g, ' ');
const OTHER = {
    support: { art: 'support', title: 'Support vehicle', what: 'yes or no' },
    extras: { art: 'bike', title: 'Other vehicles', what: 'bike, compressor' },
    readings: { art: 'gauge', title: 'Meter readings', what: 'how often to ask' }
};

/** What is left, one row for each vehicle: [{ key, v, art, title, what: ['number', 'paper dates'], steps, n }]. */
export function leftGroups(list, rigId) {
    const mine = vehiclesOf(list, rigId);
    const by = new Map();
    for (const m of missingItems(list, rigId)) {
        const v = mine.find((x) => x.id === m.vid) || null;
        const o = v ? null : OTHER[m.step] || { art: 'rig', title: 'Rig vehicle', what: 'number and meters' };
        const key = v?.id || m.step;
        const g = by.get(key) || { key, v, art: v ? typeOf(v, list).ic : o.art, title: v ? plain(vehicleTitle(v, list)) : o.title, what: [], steps: [], n: 0 };
        g.what.push(v ? m.text.split(' · ').pop() : o.what);
        if (!g.steps.includes(m.step)) g.steps.push(m.step);
        g.n += 1;
        by.set(key, g);
    }
    return [...by.values()];
}
/** "Rig vehicle: hour meter. Bike: number, km." in one short line. */
export function leftLine(groups, max = 2) {
    const more = groups.length - max;
    return groups.slice(0, max).map((g) => `${g.title}: ${g.what.join(', ')}`).join('. ') + (more > 0 ? `. +${more} more` : '');
}

const addDays = (ymd, n) => { const d = new Date(`${ymd}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

/** What the app does from now on for this rig: [{ kind, art, v, title, sub, chip, tone }], the nearest first in each kind. */
export function whatNext(list, asset, rigId, today, { papers = 4, services = 4 } = {}) {
    const out = [];
    const name = (v) => plain(vehicleTitle(v, list));
    const due = papersDue(list, [rigId], today);
    for (const x of due.slice(0, papers)) {
        const what = x.paper.label.replace(' (fitness)', '');
        const from = addDays(x.paper.till, -PAPER_DAYS);
        out.push({ kind: 'paper', art: 'file-text', title: `${what}, ${name(x.v)}`, sub: `${x.days < 0 ? 'Ended' : 'Ends'} ${shortYmd(x.paper.till, true)}`,
            chip: x.days < 0 ? 'Late' : from <= today ? 'From today' : `From ${shortYmd(from)}`, tone: x.days < 0 ? 'red' : from <= today ? 'amber' : '' });
    }
    if (due.length > papers) out.push({ kind: 'paper', art: 'file-text', title: `${due.length - papers} more paper${due.length - papers === 1 ? '' : 's'}`, sub: `${PAPER_DAYS} days before it ends`, chip: '', tone: '' });
    const svc = servicesDue(list, [rigId]);
    for (const x of svc.slice(0, services)) {
        const none = x.state === 'none';
        out.push({ kind: 'service', art: x.v.type === 'compressor' ? 'compressor' : 'wrench', v: x.v, title: `${x.item.label}, ${name(x.v)}`,
            sub: none ? 'Add its last service, then we can remind you' : `Every ${num(x.item.every)} ${METER_TEXT[x.item.meter]}. We tell you ${num(x.item.every / 10)} ${METER_TEXT[x.item.meter]} before`,
            chip: none ? 'Not yet' : x.left === null ? '' : x.state === 'over' ? 'Late' : serviceWhen(x.v, x.item).replace(/^in /, 'In '), tone: x.state === 'over' ? 'red' : x.state === 'soon' ? 'amber' : '' });
    }
    if (svc.length > services) out.push({ kind: 'service', art: 'wrench', title: `${svc.length - services} more service${svc.length - services === 1 ? '' : 's'}`, sub: 'Before it is due', chip: '', tone: '' });
    const loan = asset?.loan;
    if (loan?.on && !loan.closedOn) {
        const day = emiDate(loan, nextEmiMonth(loan)); const before = loan.before || 3;
        out.push({ kind: 'emi', art: 'landmark', title: `Loan EMI ₹${num(loan.amount)}`, sub: `Next on ${shortYmd(day)}. Every month ${before} day${before === 1 ? '' : 's'} before`, chip: day < today ? 'Late' : `From ${shortYmd(addDays(day, -before))}`, tone: day < today ? 'red' : '' });
    }
    const how = unitOf(list, rigId)?.answers?.readings;
    if ((how === 'week' || how === 'month') && serviceVehicles(list, rigId).length) {
        out.push({ kind: 'readings', art: 'gauge', title: 'Km and hours', sub: 'One small screen for all vehicles', chip: how === 'week' ? 'Every week' : 'Every month', tone: '' });
    }
    return out;
}
