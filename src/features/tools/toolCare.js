// Bits & hammers upkeep (owner pick 5-B, 16 Dec 2026):
//   hammer "Serviced": date, parts done (chips), note, cost → tool.services[]
//   bit "Sharpened":   date, size after (mm), cost             → tool.sharpens[]
//   hammer service reminder: every N ft (Bits & Hammers › Life, service & warning; empty = no reminder).
// Feet since the last service come from the rig's bills (toolLife.toolFeet), nothing extra to type.
// Pure functions; the screens are in toolsUI.js, the Bills card in toolLifeCard.js.
import { toolFeet } from './toolLife.js';
import { todayYmd } from '../workers/workersMath.js';
import { seesRig } from '../../cloud/access.js';
import { unseen, leftOn } from '../../cloud/moved.js';

export const HAMMER_PARTS = ['Piston', 'Chuck', 'O-rings', 'Foot valve'];

const ymdOk = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
const money = (v) => {
    const s = String(v ?? '').replace(/[,₹\s]/g, '');
    if (!s) return { value: 0 };
    const n = Number(s);
    return Number.isFinite(n) && n >= 0 ? { value: Math.round(n) } : { error: 'Enter the cost in rupees, or leave it empty.' };
};
const newId = (p, now) => `${p}${now.getTime().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const byDate = (a, b) => String(a.date).localeCompare(String(b.date)) || String(a.at || '').localeCompare(String(b.at || ''));

/** A hammer serviced: returns { tool } with the record added, or { error }. */
export function addService(tool, { date, parts = [], note = '', cost = '' } = {}, now = new Date()) {
    if (!tool || tool.tool !== 'hammer') return { error: 'Only a hammer is serviced.' };
    const day = date || todayYmd(now);
    if (!ymdOk(day)) return { error: 'Pick the date.' };
    if (day > todayYmd(now)) return { error: 'The date cannot be after today.' };
    const c = money(cost);
    if (c.error) return c;
    const list = [...new Set((parts || []).map((x) => String(x || '').trim()).filter(Boolean))].slice(0, 10);
    const text = String(note || '').trim().slice(0, 120);
    if (!list.length && !text && !c.value) return { error: 'Tick what was done, or type a note.' };
    const rec = { id: newId('sv', now), date: day, parts: list, note: text, cost: c.value, at: now.toISOString() };
    return { tool: { ...tool, services: [...(tool.services || []), rec].sort(byDate), updatedAt: now.toISOString() }, record: rec };
}

/** A bit sharpened: returns { tool } with the record added, or { error }. */
export function addSharpen(tool, { date, mmAfter, cost = '' } = {}, now = new Date()) {
    if (!tool || tool.tool !== 'bit') return { error: 'Only a bit is sharpened.' };
    const day = date || todayYmd(now);
    if (!ymdOk(day)) return { error: 'Pick the date.' };
    if (day > todayYmd(now)) return { error: 'The date cannot be after today.' };
    const mm = Math.round(Number(mmAfter) * 2) / 2;
    if (!(mm >= 100 && mm <= 300)) return { error: 'Enter the size after sharpening (mm).' };
    const c = money(cost);
    if (c.error) return c;
    const rec = { id: newId('sh', now), date: day, mmAfter: mm, cost: c.value, at: now.toISOString() };
    return { tool: { ...tool, sharpens: [...(tool.sharpens || []), rec].sort(byDate), updatedAt: now.toISOString() }, record: rec };
}

/** Remove one service / sharpening record (owner's mistake). */
export function removeCare(tool, id, now = new Date()) {
    return { ...tool, services: (tool.services || []).filter((x) => x.id !== id), sharpens: (tool.sharpens || []).filter((x) => x.id !== id), updatedAt: now.toISOString() };
}

export const lastService = (tool) => (tool?.services || []).slice().sort(byDate).pop() || null;

const nextDay = (ymd) => { const d = new Date(`${ymd}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10); };

/** Feet a hammer drilled after its last service (bills of later days); no service = all its feet. */
export function feetSinceService(tool, bills, { sameRig = () => true, sees = seesRig } = {}) {
    const last = lastService(tool);
    if (!last) return toolFeet([tool], bills, { sameRig, sees })[tool.id]?.feet || 0;
    const from = nextDay(last.date);
    // Feet put right by hand count when they ran after the service, not the ones from before the app.
    const feetFix = (Array.isArray(tool.feetFix) ? tool.feetFix : []).filter((x) => x && String(x.day) > last.date && x.why !== 'Used before the app');
    const t = { ...tool, away: null, firstUsedOn: from, purchasedOn: undefined, feetFix };
    // On a rig before that this phone cannot see: its feet after the service, unless it was serviced after it left there.
    const before = unseen(tool, sees).filter((a) => last.date < leftOn(tool, a.rig)).reduce((s, a) => s + (Number(a.since) || 0), 0);
    return (toolFeet([t], bills, { sameRig, sees, from })[tool.id]?.feet || 0) + before;
}

/** In-use hammers due for service: [{ tool, since, last }], most overdue first. everyFt empty = none. */
export function hammersDue(tools, bills, everyFt, { sameRig = () => true } = {}) {
    const every = Number(everyFt);
    if (!(every > 0)) return [];
    return (tools || []).filter((t) => t && t.tool === 'hammer' && (t.status || 'active') === 'active')
        .map((t) => ({ tool: t, since: feetSinceService(t, bills, { sameRig }), last: lastService(t) }))
        .filter((x) => x.since >= every)
        .sort((a, b) => b.since - a.since);
}
