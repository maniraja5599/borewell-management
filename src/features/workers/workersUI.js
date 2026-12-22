// Workers sheet: the payroll list (operators, drivers, helpers, labour, office). Nobody here signs in.
// Owner: everything. Office staff: with the "workers" tick. Manager: workers of their rigs.
// Only the owner deletes (others make a worker inactive). Logic: workersMath.js.
import { STORAGE_KEYS, storage } from '../../data/storage.js';
import { can, isOwnerOrLocal, getRole, visibleRigs, rigById, lockedText } from '../../cloud/access.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { el, btn, field, input, seg, openSheet, item, label, pill } from '../../ui/sheet.js';
import { rigPick } from '../../ui/rigPick.js';
import { workerAvatar, workerPill } from './workerLook.js';
import { WORKER_TYPES, typeOf, setLeft, duplicateCodeFixes, workerLabel, wageText } from './workersMath.js';
import { staffForm, readWorkers, saveWorkers } from './staffForm.js';

export { readWorkers };

/** "+ Add staff" (Staff page): the staff form in its own popup. onDone(worker) after saving. */
export function openAddStaff(app, { rigId = null, type = 'operator', onDone } = {}) {
    if (!can('workers')) { app?.showToast?.(lockedText('Workers')); return null; }
    const sheet = openSheet({ title: 'Add staff', sub: 'Only name and mobile are a must', ic: 'hard-hat' });
    sheet.body.replaceChildren(staffForm(app, { rigId, type, onSaved: (w) => { sheet.close(); app?.showToast?.(`${workerLabel(w)} added`); onDone?.(w); } }));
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

const rigName = (id) => (id ? rigById(id)?.name || 'Old rig' : 'Office / no rig');
const showPhone = (p) => (p && p.length === 10 ? `${p.slice(0, 5)} ${p.slice(5)}` : p || '');

/** Workers this phone may see (the server already sends only those; local single-user = all). */
export function activeWorkers(rigId = null) {
    return readWorkers().filter((w) => w && w.status !== 'left' && (!rigId || w.rigId === rigId));
}

export function openWorkers(app) {
    if (!can('workers')) { app?.showToast?.(lockedText('Workers')); return; }
    const rigs = visibleRigs();
    const manager = getRole() === 'manager';
    const canNoRig = !manager; // managers keep workers on their own rigs
    let filter = 'all';
    let query = '';
    let adding = false;

    const sheet = openSheet({ title: 'Workers', sub: 'Operators, drivers, helpers — for attendance and wages', ic: 'hard-hat', onClose: () => window.removeEventListener('drillrig:workers-changed', render) });

    // Same ID made on two phones while offline: renumber the later one (same result on every phone).
    const fixes = duplicateCodeFixes(readWorkers());
    if (fixes.length) {
        const by = new Map(fixes.map((f) => [f.id, f.code]));
        saveWorkers(app, readWorkers().map((w) => (by.has(w.id) ? { ...w, code: by.get(w.id), updatedAt: new Date().toISOString() } : w)));
    }

    function form(existing, onDone) {
        const firstRig = filter !== 'all' && filter !== 'none' ? filter : null;
        return staffForm(app, {
            existing, rigId: firstRig,
            onCancel: existing ? null : () => { adding = false; render(); },
            onSaved: (w) => { onDone?.(); sheet.say(`${workerLabel(w)} ${existing ? 'saved' : 'added'}.`, true); render(); }
        });
    }

    function row(w) {
        const sub = [rigs.length || w.rigId ? rigName(w.rigId) : '', w.phone ? showPhone(w.phone) : '', wageText(w)]
            .filter(Boolean).join(' · ');
        const left = w.status === 'left';
        return item({
            avatar: workerAvatar(w, `tt-avatar${left ? ' is-muted' : ''}`, 30),
            title: workerLabel(w),
            subText: sub,
            pill: left ? pill('Inactive', 'is-muted') : workerPill(w.type),
            icons: { what: 'worker', edit: true, del: isOwnerOrLocal() },
            bodyKids: () => [
                form(w),
                el('div', { class: 'tt-acts' }, [
                    w.phone ? el('a', { class: 'tt-btn', href: `tel:+91${w.phone}` }, [icon('phone'), el('span', { text: 'Call' })]) : null,
                    btn(left ? 'Make active' : 'Make inactive', {
                        ic: left ? 'user-check' : 'user-x',
                        onclick: () => {
                            setWorkerActive(app, w, left);
                            sheet.say(left ? `${w.name} is active again.` : `${w.name} is inactive: not on the attendance list. Their record and wages stay.`, true);
                            render();
                        }
                    }),
                    isOwnerOrLocal() ? btn('Delete', {
                        kind: 'danger', ic: 'trash-2',
                        onclick: () => deleteWorker(app, w, { onDone: render })
                    }) : null
                ])
            ]
        });
    }

    function render() {
        const all = readWorkers();
        const q = query.trim().toLowerCase();
        const match = (w) => (filter === 'all' || (filter === 'none' ? !w.rigId : w.rigId === filter))
            && (!q || `${w.name} ${w.code} ${w.phone}`.toLowerCase().includes(q));
        const shown = all.filter(match);
        const active = shown.filter((w) => w.status !== 'left');
        const left = shown.filter((w) => w.status === 'left');
        sheet.setSub(`${all.filter((w) => w.status !== 'left').length} active · operators, drivers, helpers`);

        const search = input('wkSearch', { type: 'search', placeholder: 'Search name, ID or mobile', value: query });
        search.addEventListener('input', () => { query = search.value; const pos = search.selectionStart; render(); const s = document.getElementById('wkSearch'); s?.focus(); s?.setSelectionRange(pos, pos); });
        const filters = [{ key: 'all', label: 'All' }, ...rigs.map((r) => ({ key: r.id, label: r.name })), ...(canNoRig && all.some((w) => !w.rigId) ? [{ key: 'none', label: 'Office' }] : [])];

        const groups = WORKER_TYPES.map((t) => [t, active.filter((w) => (typeOf(w.type).key === t.key))]).filter(([, list]) => list.length);
        sheet.body.replaceChildren(...[
            el('p', { class: 'tt-note is-tip' }, [icon('info'), el('span', { text: 'Workers do not use the app. Each gets an ID (like OP-003) so two people with the same name are not mixed up.' })]),
            adding ? el('div', { class: 'tt-card' }, [el('div', { class: 'tt-form-head' }, [el('strong', { text: 'New worker' })]), form(null, () => { adding = false; })])
                : btn('Add worker', { kind: 'soft', ic: 'user-plus', cls: 'tt-wide', onclick: () => { adding = true; render(); document.getElementById('sfNamenew')?.focus(); } }),
            all.length > 6 ? field('wkSearch', 'Search', search) : null,
            filters.length > 2 ? rigPick('wkFilter', filters, filter, (v) => { filter = v; render(); }) : null,
            ...groups.flatMap(([t, list]) => [label(`${t.label}s`, list.length), el('div', { class: 'tt-card' }, [el('div', { class: 'tt-list' }, list.map(row))])]),
            !active.length ? el('p', { class: 'tt-empty', text: all.length ? 'Nobody matches.' : 'No workers yet. Add your operators, drivers and helpers.' }) : null,
            left.length ? el('details', { class: 'tt-fold tt-card' }, [
                el('summary', {}, [el('span', { class: 'tt-tile is-grey' }, [icon('user-x')]), el('span', { class: 'tt-fold-title', text: `Inactive (${left.length})` }), el('span', { class: 'tt-chev', 'aria-hidden': 'true' }, [icon('chevron-right')])]),
                el('div', { class: 'tt-fold-body' }, [el('div', { class: 'tt-list' }, left.map(row))])
            ]) : null
        ].filter(Boolean));
        paintIcons();
    }

    window.addEventListener('drillrig:workers-changed', render);
    render();
}
