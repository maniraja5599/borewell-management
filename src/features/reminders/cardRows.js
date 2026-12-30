// What a reminder card says as one row (owner, 24 Dec 2026, canvas "Notifications, one page"):
// { title, sub, art, chip, tone, days, list, what, who, till }. Each card keeps its row in card.ntRow;
// the Notifications page, "Today's reminders" and the phone message read it from there. Pure, tested.
//   chip + tone   red (late) · amber (soon, low) · '' (plain)
//   list          with two or more things: every one of them, as rows for the small popup
//   what/who/till one thing with a date: the server counts the days on the day it sends (messages.js dailyMessage)
import { shortYmd } from '../units/unitMath.js';

const num = (n) => Math.round(Number(n) || 0).toLocaleString('en-IN');
const cap = (s) => String(s || '').replace(/^./, (c) => c.toUpperCase());
const join = (...a) => a.filter(Boolean).join(', ');
/** "Rig vehicle · Rig lorry" (vehicleTitle) in a sentence; a name that only repeats the type is said once. */
const plain = (s) => [...new Set(String(s || '').split(/\s*·\s*/))].join(' ');

/** Days left → the chip at the end of the row. */
export function dayChip(days) {
    if (!Number.isFinite(days)) return {};
    if (days < 0) return { chip: `${-days} day${days === -1 ? '' : 's'} late`, tone: 'red', days };
    if (days === 0) return { chip: 'Today', tone: 'amber', days };
    return { chip: `${days} day${days === 1 ? '' : 's'}`, tone: days <= 7 ? 'amber' : '', days };
}
/** Two or more things → one row: the first two by name, the rest as a number, the most urgent one's chip. */
function many(rows, word) {
    const names = rows.slice(0, 2).map((r) => r.title.replace(', ', ' ')).join(', ');
    return { title: `${rows.length} ${word} due`, sub: rows.length > 2 ? `${names}, +${rows.length - 2} more` : names, art: rows[0].art, chip: rows[0].chip, tone: rows[0].tone, list: rows };
}

/** items: [{ label, days, till, vehicle, number, rig }], nearest first. rig = '' with one rig. */
export function paperRow(items) {
    const rows = items.map((x) => {
        const what = x.label.replace(' (fitness)', '');
        const v = plain(x.vehicle);
        return {
            title: join(what, x.rig || v), sub: join(`${x.days < 0 ? 'Ended' : 'Ends'} ${shortYmd(x.till)}`, x.rig ? v : x.number), art: 'file-text', ...dayChip(x.days),
            what, who: join(x.rig || v, x.number), till: x.till
        };
    });
    return rows.length > 1 ? many(rows, 'papers') : rows[0];
}

/** items: [{ label, left, meter, vehicle, rig, compressor }], most urgent first. */
export function serviceRow(items) {
    const rows = items.map((x) => {
        const over = x.left < 0;
        return {
            title: join(x.label, x.rig), sub: join(over ? `${num(-x.left)} ${x.meter} over` : `${num(x.left)} ${x.meter} left`, plain(x.vehicle)),
            art: x.compressor ? 'compressor' : 'wrench', chip: over ? 'Late' : 'Soon', tone: over ? 'red' : 'amber'
        };
    });
    return rows.length > 1 ? many(rows, 'services') : rows[0];
}

export function emiRow({ amount, date, bank, days, rig = '', more = 0 }) {
    const money = `₹${num(amount)} on ${shortYmd(date)}`;
    return { title: join('Loan EMI', rig), sub: join(money, bank, more ? `+${more} more` : ''), art: 'landmark', ...dayChip(days), what: 'Loan EMI', who: join(rig, bank), till: date };
}

export function payRow({ rig, days, free, more = 0 }) {
    return { title: join('DrillRig plan', rig), sub: join(`${free ? 'Free time' : 'Paid time'} ${days < 0 ? 'ended' : 'ends'}`, more ? `+${more} more rig${more === 1 ? '' : 's'}` : ''), art: 'indian-rupee', ...dayChip(days) };
}

/** low = the lowest one { name: '7"', balance, negative, rig }; rigs = on how many rigs; also = another size that is low. */
export function pipeRow({ name, balance, negative, rig = '', rigs = 1, also = '' }) {
    const ft = negative ? `short by ${num(-balance)} ft` : `${num(balance)} ft left`;
    const base = { art: 'cylinder', chip: negative ? 'Short' : 'Low', tone: 'amber' };
    if (rigs > 1) return { ...base, title: `Pipes low on ${rigs} rigs`, sub: `${rig ? `${rig}: ` : ''}${name} ${ft}` };
    return { ...base, title: `${name} pipes low`, sub: join(`${cap(ft)}${rig ? ` on ${rig}` : ''}`, also ? `${also} also low` : '') };
}

const more = (n) => (n > 0 ? `+${n} more` : '');
export const bitRow = ({ name, mm, rig = '', others = 0 }) => ({ title: 'Bit at your warning size', sub: join(plain(name), rig, more(others)), art: 'drill', chip: `${mm} mm`, tone: 'amber' });
// what / art: 'Hammer' or 'OB hammer' with its own picture (30 Dec 2026)
export const hammerRow = ({ name, used, life, rig = '', others = 0, what = 'Hammer', art = 'hammer' }) => ({ title: `${what} past its feet`, sub: join(plain(name), `${num(used)} of ${num(life)} ft`, rig, more(others)), art, chip: 'Over', tone: 'amber' });
export const hammerServiceRow = ({ name, since, rig = '', others = 0, what = 'Hammer', art = 'hammer' }) => ({ title: join(`${what} service`, rig), sub: join(plain(name), `${num(since)} ft since the last one`, more(others)), art, chip: 'Due', tone: 'amber' });
export const dieselRow = ({ vehicle, litres, fillNow, rig = '', others = 0 }) => ({ title: join('Diesel low', rig), sub: join(`About ${num(litres)} L in ${plain(vehicle)}`, more(others)), art: 'fuel', chip: fillNow ? 'Fill now' : 'Low', tone: 'amber' });
export const workRow = (n) => ({ title: `${n} bill${n === 1 ? ' needs' : 's need'} work details`, sub: 'Compressor hours, operator, bit, hammer', art: 'clipboard-list' });
export const readingsRow = ({ rigs, how, last }) => ({ title: `Update readings, ${rigs.length > 1 ? `${rigs.length} rigs` : rigs[0]}`, sub: join(rigs.length > 1 ? 'Km and hours are due' : `${how} km and hours`, last ? `last ${shortYmd(last)}` : ''), art: 'gauge' });
export const storageRow = ({ level, title, text }) => ({ title: title.replace(/^⚠\s*/, ''), sub: text, art: 'database-backup', chip: level === 'full' ? 'Full' : 'Soon', tone: level === 'full' ? 'red' : 'amber' });
