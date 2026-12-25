// Staff (operators, drivers, helpers, labour, office): add, edit, inactive, delete, and the small helpers
// the Staff, Attendance and Staff advance pages share. Nobody here signs in.
// Owner: everything. Office staff: with the "workers" tick. Manager: workers of their rigs.
// Only the owner deletes (others make a worker inactive). Logic: workersMath.js.
import { can, getRole, visibleRigs, rigById, lockedText } from '../../cloud/access.js';
import { paintIcons } from '../../ui/icon.js';
import { openSheet } from '../../ui/sheet.js';
import { setLeft, duplicateCodeFixes, workerLabel } from './workersMath.js';
import { staffForm, readWorkers, saveWorkers } from './staffForm.js';
import { canGive } from './staffAppStore.js';
import { openGiveApp } from './staffApp.js';

export { readWorkers };

/**
 * "+ Add staff": the staff form in its own popup. onDone(worker) after saving. give (Staff page): the owner is then
 * asked to send this person the link to their own days and salary (owner, 25 Dec 2026).
 */
export function openAddStaff(app, { rigId = null, type = 'operator', onDone, give = false } = {}) {
    if (!can('workers')) { app?.showToast?.(lockedText('Workers')); return null; }
    const sheet = openSheet({ title: 'Add staff', sub: 'Only the name is a must', ic: 'hard-hat' });
    sheet.body.replaceChildren(staffForm(app, { rigId, type, onSaved: (w) => { sheet.close(); onDone?.(w);
        if (give && canGive()) openGiveApp(app, w.id, { added: true, onMore: () => openAddStaff(app, { rigId, type: w.type, onDone, give }) }); else app?.showToast?.(`${workerLabel(w)} added`);
    } }));
    paintIcons();
    setTimeout(() => document.getElementById('sfNamenew')?.focus(), 80);
    return sheet;
}

/** Edit a person: the same staff form. */
export function openEditStaff(app, w, { onDone } = {}) {
    if (!can('workers') || !w) return null;
    const sheet = openSheet({ title: `Edit ${w.name}`, sub: w.code || '', ic: 'hard-hat' });
    sheet.body.replaceChildren(staffForm(app, { existing: w, onSaved: (x) => { sheet.close(); app?.showToast?.(`${workerLabel(x)} saved`); onDone?.(x); } }));
    paintIcons();
    return sheet;
}

/** Make a person inactive (not on the attendance list; record and money stay) or active again. */
export function setWorkerActive(app, w, active) {
    return saveWorkers(app, readWorkers().map((x) => (x.id === w.id ? setLeft(x, !active) : x)));
}

/** Owner only: delete a person after asking. */
export function deleteWorker(app, w, { onDone } = {}) {
    app.confirmDeleteModal({
        title: 'Delete this worker?',
        subtitle: 'Use "Make inactive" to keep their record',
        itemLabel: workerLabel(w),
        message: 'Their attendance and wage history will also be gone. This cannot be undone.',
        confirmBtnLabel: 'Delete',
        onConfirm: () => { saveWorkers(app, readWorkers().filter((x) => x.id !== w.id)); onDone?.(); }
    });
}

/**
 * People by rig: [[rig name, its people]], in the order of the rigs, office staff last. Used where many
 * rigs are listed together (Staff, Attendance "All rigs", Staff advance), so two people with one name are
 * never mixed up. rigOf: another rig than now (Attendance of a day before they moved).
 */
export function groupByRig(people, rigOf = (w) => w.rigId) {
    const groups = new Map([...visibleRigs().map((r) => r.id), ''].map((id) => [id, []]));
    for (const w of people || []) {
        const k = rigOf(w) || '';
        if (!groups.has(k)) groups.set(k, []);
        groups.get(k).push(w);
    }
    return [...groups.entries()].filter(([, list]) => list.length)
        .map(([k, list]) => [k ? rigById(k)?.name || 'Old rig' : 'Office', list]);
}

/**
 * Two managers add staff on their own phones: both get OP-001, because each phone knows only its own rig.
 * The phone that sees everyone (owner, office) gives the later one a new ID; the same result on every phone.
 */
export function fixSameCodes(app) {
    if (getRole() === 'manager' || !can('workers')) return 0;
    const fixes = duplicateCodeFixes(readWorkers());
    if (!fixes.length) return 0;
    const by = new Map(fixes.map((f) => [f.id, f.code]));
    const at = new Date().toISOString();
    saveWorkers(app, readWorkers().map((w) => (w && by.has(w.id) ? { ...w, code: by.get(w.id), updatedAt: at } : w)));
    return fixes.length;
}
