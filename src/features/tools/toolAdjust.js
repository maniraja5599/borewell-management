// Feet of a bit or hammer put right by hand (owner, 29 Dec 2026): it ran before the app, or on another rig.
// Kept on the tool: tool.feetFix = [{ id, day, at, ft (+ or −), was, now, below, why, note, by }]. toolLife.js adds them.
// below: typed when the casing pipe feet were already taken off (30 Dec 2026).
import { adjustedBy, openAdjust } from '../../ui/adjust.js';
import { WHY } from '../../ui/adjustMath.js';
import { todayYmd } from '../workers/workersMath.js';

const change = (tool, feetFix, now) => ({ ...tool, feetFix, updatedAt: now.toISOString() });
const list = (tool) => (Array.isArray(tool?.feetFix) ? tool.feetFix : []);

export function addFeetFix(tool, { was, real, why, note = '', by = null, day }, now = new Date()) {
    const fix = { id: `ff${now.getTime().toString(36)}${Math.random().toString(36).slice(2, 6)}`, day: day || todayYmd(now), at: now.toISOString(), ft: Math.round(real - was), was: Math.round(was), now: Math.round(real), below: true, why, ...(note ? { note } : {}), ...(by ? { by } : {}) };
    return { tool: change(tool, [...list(tool), fix].slice(-20), now), id: fix.id };
}
export const dropFeetFix = (tool, id, now = new Date()) => change(tool, list(tool).filter((x) => x.id !== id), now);

/** find() → the tool as it is now; used(tool) → feet the app counts; save(tool) → true when kept. */
export function adjustToolFeet(app, { find, used, save, name, rigName = '' }) {
    const t = find();
    return openAdjust({
        id: 'adjFeet', title: `Adjust feet`, sub: [name, rigName].filter(Boolean).join(' · '), ic: t.tool === 'hammer' ? 'hammer' : 'drill',
        read: () => { const x = find(); return x ? used(x) : null; },
        text: (n) => `${Math.round(n).toLocaleString('en-IN')} ft`, unit: 'ft', max: 200000, step: 100,
        ask: 'How many feet has it run till now?', look: 'Bought or used before DrillRig? Type all its feet, old and new.',
        note: t.tool === 'hammer' ? 'The life left follows the new feet. Bills add to it as before.' : 'Bills add to it as before. The size in mm does not change.', why: WHY.feet,
        save: (real, s) => {
            const r = addFeetFix(find(), { was: s.was, real, why: s.why, note: s.note, ...adjustedBy() });
            if (!save(r.tool)) return { error: 'Could not save. Try again.' };
            return { undo: () => save(dropFeetFix(find(), r.id)) };
        }
    });
}
