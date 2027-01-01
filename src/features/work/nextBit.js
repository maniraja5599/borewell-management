// "Which bit?" for the next bore (owner's pick A, 1 Jan 2027). Said after Save in one line; a tap shows every bit of the rig
// with about how many feet are left, and why. The maths: bitPick.js.
import { el } from '../../ui/sheet.js';
import { lineRow } from '../../ui/lineRow.js';
import { slot3d } from '../../ui/icons3d.js';
import { newFeet } from '../../core/bores.js';
import { isHired } from '../../core/hired.js';
import { isKind, chipName, toolLimits } from '../tools/toolsMath.js';
import { readTools } from '../tools/toolsUI.js';
import { openList, seesBookings } from '../bookings/bookingStore.js';
import { nameOf } from '../bookings/bookingMath.js';
import { bitAround, nextMm, toolPoints } from './workMath.js';
import { feetLeft, feetPerMm, suggestBit, usualFeet } from './bitPick.js';
import { LOCAL_RIG, nextBitOf, rigOf } from './workStart.js';

const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const ft = (n) => `${Math.round(n).toLocaleString('en-IN')} ft`;
const round50 = (n) => Math.round(n / 50) * 50;

/** The rig's next bore with a day: from Bookings, today or later. */
function nextBooking(app, rig) {
    if (!seesBookings()) return null;
    const day = today();
    return openList(app).filter((b) => b.date && b.date >= day && !b.startedAt && (!rig || b.rigId === rig)).sort((a, b) => a.date.localeCompare(b.date) || String(a.createdAt || '').localeCompare(String(b.createdAt || '')))[0] || null;
}

/** The sums over all bills, once for all the lines drawn together (Home asks for each rig, late and today). */
let shared = null;
function sums(app) {
    const h = app.history || [];
    if (!shared || shared.h !== h || shared.n !== h.length) { shared = { h, n: h.length, points: toolPoints(h), mm: new Map(), usual: new Map() }; setTimeout(() => { shared = null; }, 0); }
    return shared;
}
const kept = (map, key, make) => { if (!map.has(key)) map.set(key, make()); return map.get(key); };

/** { need, booking, rebore, rows: [{ tool, id, mm, left, best, enough, why }] }, the best bit first; null when there is nothing to say. */
export function nextBit(app, rig, only = null) {
    const booking = only || nextBooking(app, rig); // only = this booking (Start on Home)
    if (booking?.dia && booking.dia !== '6.5"') return null; // the bits kept in Stock are for 6.5" bores
    const all = sums(app);
    const usual = kept(all.usual, rig || '', () => {
        const bills = all.h.filter((b) => b && !b.deleted && !isHired(b) && b.snapshot?.docType === 'INVOICE' && (!rig || rigOf(b) === rig));
        return usualFeet([...bills].sort((a, b) => String(b.billDate || b.createdAt || '').localeCompare(String(a.billDate || a.createdAt || ''))).slice(0, 20).map((b) => newFeet(b.snapshot)));
    });
    const need = round50(Number(booking?.feet) || usual) || 50;
    const limits = toolLimits(app.brand);
    const next = { id: 'next', billDate: today(), createdAt: new Date().toISOString() };
    const bits = readTools().filter((t) => isKind(t, 'bit') && !t.deleted && (t.status || 'active') === 'active' && (!rig || !t.rigId || t.rigId === LOCAL_RIG || t.rigId === rig)).map((tool) => {
        const mm = kept(all.mm, tool.id, () => nextMm(bitAround(all.h, tool, next)) ?? limits.newBitMm);
        return { id: tool.id, tool, mm, left: feetLeft(mm, { warnMm: limits.bitWarnMm, perMm: feetPerMm(all.points[tool.id], { newMm: tool.newMm, usual }) }) };
    });
    const rows = suggestBit(bits, need);
    return rows.length ? { need, booking, rebore: booking?.job === 'rebore', rows } : null;
}

/** One line after Save: "Next bore: take bit KB-1023". lastId = the bit of this bore. */
export function nextBitRow(info, rig, lastId, onclick) {
    if (!info) return null;
    const { rows, need } = info;
    const mine = rows.find((r) => r.id === nextBitOf(rig));
    const best = mine || rows[0];
    const last = rows.find((r) => r.id === lastId);
    const name = chipName(best.tool);
    const left = `About ${ft(best.left)} left`;
    const few = !rows.some((r) => r.enough);
    const low = (r) => (r.left > 0 ? `has only about ${ft(r.left)} left` : 'is at your warning size');
    const text = few ? [`Bit ${name} ${low(best)}`, `Next bore about ${ft(need)}. Keep one more bit ready`]
        : mine ? [`Next bore: bit ${name}`, `Chosen by you. ${left}`]
            : best.id === lastId ? [`Next bore: same bit, ${name}`, left]
                : [`Next bore: take bit ${name}`, last && !last.enough ? `${chipName(last.tool)} ${low(last)}` : `${left}, enough for ${ft(need)}`];
    return lineRow({ art: 'drill', title: text[0], sub: text[1], onclick: rows.length > 1 ? onclick : null, cls: 'wk-nextbit' });
}

/** "Next bore: Gopal, Tiruppur, about 450 ft" */
export const nextBitFor = ({ booking, need }) => (booking ? `Next bore: ${[nameOf(booking), booking.village].filter(Boolean).join(', ')}, about ${ft(need)}` : `For a usual bore, about ${ft(need)}`);

/** The page: every bit, the best one on top and chosen. onUse(id). */
export function nextBitPage(info, rig, onUse, chosen = '') {
    const { rows, rebore } = info;
    let on = rows.find((r) => r.id === (chosen || nextBitOf(rig)))?.id || rows[0].id;
    const box = el('div', { class: 'nb-list', role: 'radiogroup', 'aria-label': 'Which bit?' });
    const use = el('button', { type: 'button', class: 'tt-btn is-pri tt-wide nb-use', onclick: () => onUse(on) });
    const paint = () => {
        box.replaceChildren(...rows.map((r) => el('button', { type: 'button', class: `nb-bit${r.id === on ? ' is-on' : ''}`, role: 'radio', 'aria-checked': String(r.id === on), onclick: () => { on = r.id; paint(); } }, [
            slot3d('nb-pic', 'drill', 38),
            el('span', { class: 'nb-t' }, [el('strong', { text: `${chipName(r.tool)}, ${r.mm} mm` }), el('b', { text: r.left > 0 ? `About ${ft(r.left)} left` : 'Nearly finished' }), el('small', { text: r.why })]),
            r.best ? el('span', { class: 'nb-best', text: 'Best' }) : null
        ])));
        use.textContent = `Use ${chipName(rows.find((r) => r.id === on).tool)}`;
    };
    paint();
    return [
        box, use,
        rebore ? el('p', { class: 'nb-note', text: 'A re-bore: take a bit smaller than the old bore.' }) : null
    ].filter(Boolean);
}
