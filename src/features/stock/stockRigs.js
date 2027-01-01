// The rigs and the pipe names used by Stock and Add purchase.
import { visibleRigs } from '../../cloud/access.js';
import { multiRig } from '../team/rigFilter.js';
import { NAME5 } from './pipe5.js';

export const names = (app) => ({ pvc5: NAME5, casing1: app.getCasing1ShortName?.() || '7"', casing2: app.getCasing2ShortName?.() || '10"' });
/** null = whole company (one rig / no cloud), else each visible rig. */
export function rigList() {
    if (!multiRig()) return [{ id: null, name: '' }];
    return visibleRigs().map((r) => ({ id: r.id, name: r.name }));
}
export const toolsRig = (rigId) => rigId || visibleRigs()[0]?.id || 'local';
