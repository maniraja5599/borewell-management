// A compressor's own picture in the colour the owner chose (owner, 23 Dec 2026), like the lorry colour of a
// rig (rigArt.js). The colour is on the vehicle record (color); none chosen = yellow, as before.
import { COMP_COLORS, slot3d } from './icons3d.js';

export const COMP_COLOR_LIST = [['yellow', 'Yellow'], ['green', 'Green'], ['blue', 'Blue'], ['white', 'White & black'], ['red', 'Red'], ['orange', 'Orange']];

export const compColor = (v) => (COMP_COLORS[v?.color] ? v.color : 'yellow');
export function compSlot(cls, v, size = 30) {
    const s = slot3d(cls, 'compressor', size, compColor(v));
    s.dataset.color = compColor(v);
    return s;
}
