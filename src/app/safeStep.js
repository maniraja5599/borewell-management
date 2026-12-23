// One part that cannot start (a damaged row in an old list, say) must not stop the parts after it
// (22 Dec 2026, main.js; also the app's own first drawing, 23 Dec 2026: one odd date kept the app shut).
import { noteError } from '../cloud/errorLog.js';

export function step(name, start) {
    try { return start(); } catch (err) { console.error(`DrillRig start step ${name}:`, err); noteError(err, `start ${name}`); return undefined; }
}
