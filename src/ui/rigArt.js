// A rig's own picture: the rig (or its support lorry) in the lorry colour the owner chose (owner, 23 Dec 2026).
// The colour comes with the rig from the server (SQL 0048); no colour yet = green.
import { rigById } from '../cloud/access.js';
import { RIG_COLORS, slot3d, svg3d } from './icons3d.js';

export const COLOR_LIST = [['green', 'Green'], ['blue', 'Blue'], ['red', 'Red'], ['orange', 'Orange'], ['violet', 'Violet'], ['teal', 'Teal']];

/** Colour of a rig (the rig itself or its id). */
export function rigColor(rig) {
    const c = (typeof rig === 'string' ? rigById(rig) : rig)?.color;
    return RIG_COLORS[c] ? c : 'green';
}
export const rigSvg = (rig, size, art = 'rig') => svg3d(art, size, rigColor(rig));
export function rigSlot(cls, rig, size = 30, art = 'rig') {
    const s = slot3d(cls, art, size, rigColor(rig));
    s.dataset.color = rigColor(rig);
    return s;
}
