// How a worker looks everywhere (owner, 22 Dec 2026): one colour and one 3D person per kind of work.
// Operator blue helmet, Driver khaki cap, Helper orange helmet, Labour grey, Office purple, Other light grey.
// Every screen that shows a worker uses these two, so nobody looks different on another page.
import { svg3d } from '../../ui/icons3d.js';
import { typeOf } from './workersMath.js';

export const workerKey = (type) => typeOf(type || 'operator').key;

/** The round picture of a worker. cls = the round box of the screen it sits in (sf-av, wk-av, tt-avatar). */
export function workerAvatar(worker, cls = 'sf-av', size = 34) {
    const key = workerKey(worker?.type);
    const s = document.createElement('span');
    s.className = `${cls} wrk-av wrk-${key}`;
    s.setAttribute('aria-hidden', 'true');
    s.innerHTML = svg3d(`worker-${key}`, size);
    return s;
}

/** The small coloured word: Operator / Driver / Helper … */
export function workerPill(type) {
    const key = workerKey(type);
    const s = document.createElement('span');
    s.className = `wrk-pill wrk-${key}`;
    s.textContent = typeOf(key).label;
    return s;
}
