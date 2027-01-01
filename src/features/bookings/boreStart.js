// "Start" on Home (owner's pick A, 1 Jan 2027): the bit was named only after the work, when it is too late. Now the rig's next bore
// on the card "Next bores" says which bit to take, before the drilling, and one tap on Start keeps the time and that bit.
// Nobody has to tap it. Started = the same button says "Make the bill". Work details take the bit and the time by themselves.
//   booking.startedAt   when the drilling began     booking.startBit   the bit that went in (id of Stock)
//   booking.doneAt      finished, the bill is not made yet (said when another bore of the rig is started)
import { el, openSheet } from '../../ui/sheet.js';
import { paintIcons } from '../../ui/icon.js';
import { multiRig } from '../team/rigFilter.js';
import { chipName } from '../tools/toolsMath.js';
import { readTools } from '../tools/toolsUI.js';
import { nextBit, nextBitFor, nextBitPage } from '../work/nextBit.js';
import { LOCAL_RIG, nextBitOf, setNextBit } from '../work/workStart.js';
import { todayYmd } from '../workers/workersMath.js';
import { isRunning, nameOf, startWords, titleOf } from './bookingMath.js';
import { canBook, findBooking, openList, putBooking, shownRig } from './bookingStore.js';
import { art, rigName, wide } from './bookingKit.js';

const now = () => new Date().toISOString();
const change = (app, id, patch) => { const cur = findBooking(id); return Boolean(cur && putBooking(app, { ...cur, ...patch, updatedAt: now() })); };
const rigKeyOf = (b) => shownRig(b);
/** The rig as the bits know it: null while there is only one. */
const bitRig = (b) => (multiRig() ? shownRig(b) || null : null);
const bitName = (id) => { const t = readTools().find((x) => x.id === id); return t ? chipName(t) : ''; };
/** The bit this bore was started with; '' when the booking went to another rig after that. */
const startedWith = (b) => { const t = readTools().find((x) => x.id === b.startBit); const rig = bitRig(b); return t && (!rig || !t.rigId || t.rigId === LOCAL_RIG || t.rigId === rig) ? chipName(t) : ''; };

/** The bit for this booking: { info, row } or null when Stock has none, or the bore is not 6.5". */
function bitFor(app, b) {
    const info = nextBit(app, bitRig(b), b);
    return info ? { info, row: info.rows.find((r) => r.id === nextBitOf(bitRig(b))) || info.rows[0] } : null;
}

/** Another bore of this rig that was started and has no bill yet. */
const runningOn = (app, b) => (rigKeyOf(b) ? openList(app).find((x) => x.id !== b.id && isRunning(x) && rigKeyOf(x) === rigKeyOf(b)) || null : null);

export function startBore(app, id, { onBill = () => {} } = {}) {
    const b = findBooking(id);
    if (!b || !canBook() || b.startedAt) return;
    const go = () => {
        const bit = b.startBit || bitFor(app, b)?.row.id || '';
        if (!change(app, id, { startedAt: now(), ...(bit ? { startBit: bit } : {}) })) return;
        if (bit && bit === nextBitOf(bitRig(b))) setNextBit(bitRig(b), ''); // chosen for this bore, not for every one after it
        app.showToast?.([`${nameOf(b)}: started`, bit ? `bit ${bitName(bit)}` : ''].filter(Boolean).join(', '));
    };
    const other = runningOn(app, b);
    if (!other) { go(); return; }
    const sheet = openSheet({ title: `${rigName(b.rigId) || 'The rig'} is on another bore`, sub: `${titleOf(other)}. ${startWords(other, todayYmd())}`, ic: 'drill' });
    sheet.body.classList.add('bk');
    sheet.body.replaceChildren(
        el('p', { class: 'bk-say', text: 'It has no bill yet.' }),
        wide('It is finished, start this one', () => { sheet.close(); change(app, other.id, { doneAt: now() }); go(); }, { cls: 'is-pri', id: 'bkStartNext' }),
        wide('Make that bill first', () => { sheet.close(); onBill(other.id); }, { id: 'bkStartBill' })
    );
}
/** Tapped by mistake, or the bore did not begin. */
export function notStarted(app, id) {
    const cur = findBooking(id);
    if (!cur) return;
    const { startedAt, startBit, doneAt, ...rest } = cur;
    putBooking(app, { ...rest, updatedAt: now() });
}

/** Which bit?: every bit of the rig, the best one first. Before the start it is kept for the rig, after it for this bore. */
export function openWhichBit(app, id) {
    const b = findBooking(id);
    const x = b && bitFor(app, b);
    if (!x) return;
    const sheet = openSheet({ title: 'Which bit?', sub: nextBitFor(x.info), ic: 'drill' });
    sheet.body.replaceChildren(...nextBitPage(x.info, bitRig(b), (bit) => {
        sheet.close();
        if (findBooking(id)?.startedAt) change(app, id, { startBit: bit });
        else { setNextBit(bitRig(b), bit); window.dispatchEvent(new CustomEvent('drillrig:bookings-changed')); }
    }, b.startBit));
    paintIcons();
}

/** Which bores get the line: the started ones, and of each rig the first late one and the first of today
 *  (an old one nobody cleared away must not take the Start of today's bore). */
export function startsOf(groups, today) {
    const seen = new Set(); const out = new Set();
    for (const g of groups) for (const b of g.list) {
        const rig = rigKeyOf(b);
        if (b.startedAt) { out.add(b.id); continue; }
        const key = `${rig}|${g.day < today ? 'late' : 'today'}`;
        if (!g.day || g.day > today || !rig || seen.has(key)) continue;
        seen.add(key); out.add(b.id);
    }
    return out;
}

/** Below the bore on Home: the bit and Start, or since when it drills and "Make the bill". */
export function startLine(app, b, { onBill }) {
    const may = canBook();
    const line = (text, small, onclick, label, act, id) => el('div', { class: `bk-go${b.startedAt ? ' is-on' : ''}` }, [
        el(onclick ? 'button' : 'div', { class: 'bk-go-t', ...(onclick ? { type: 'button', onclick } : {}) }, [art('drill', 28), el('span', {}, [el('strong', { text }), small ? el('small', { text: small }) : null].filter(Boolean))]),
        may ? el('button', { type: 'button', class: 'bk-go-b', 'data-go': id, 'aria-label': `${label}: ${titleOf(b)}`, text: label, onclick: act }) : null
    ].filter(Boolean));
    if (b.startedAt) {
        const name = startedWith(b);
        return line(startWords(b, todayYmd()), name ? `Bit ${name}` : '', name && may && bitFor(app, b) ? () => openWhichBit(app, b.id) : null, 'Make the bill', () => onBill(b.id), 'bill');
    }
    const x = bitFor(app, b);
    if (!x && !may) return null;
    const left = x ? `About ${x.row.left.toLocaleString('en-IN')} ft left` : '';
    const few = x && !x.info.rows.some((r) => r.enough);
    return line(x ? `Take bit ${chipName(x.row.tool)}` : 'Drilling begins?', x ? (few ? `${x.row.left > 0 ? left : 'At your warning size'}. Keep one more ready` : left) : 'Start keeps the time',
        x && may ? () => openWhichBit(app, b.id) : null, 'Start', () => startBore(app, b.id, { onBill }), 'start');
}
