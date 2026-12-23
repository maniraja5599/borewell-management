// Bill book with several rigs: a rig badge on each bill and a "which rig" filter.
// Nothing shows unless the company has more than one rig.
import { getAccess, currentUser, onAccessChange } from '../../cloud/access.js';
import { rigSvg } from '../../ui/rigArt.js';
import { rigPick } from '../../ui/rigPick.js';
import { paintIcons } from '../../ui/icon.js';

function rigs() {
    return getAccess()?.rigs || [];
}

/** True when the company has more than one rig (archived ones included: their bills still exist). */
export function multiRig() {
    return rigs().length > 1;
}

/** The rig a bill belongs to. Old bills without rigId belong to the company's first rig. */
export function billRigId(bill) {
    if (bill?.rigId) return bill.rigId;
    return (rigs().find((r) => r.is_default) || rigs()[0])?.id || null;
}

export function matchesRigFilter(bill, filter) {
    if (!filter || filter === 'all' || !multiRig()) return true;
    return billRigId(bill) === filter;
}

/** Small "rig picture + name" badge for a bill card (escaped), or '' for single-rig companies. */
export function rigBadgeHtml(bill, escapeHtml) {
    if (!multiRig()) return '';
    const rig = rigs().find((r) => r.id === billRigId(bill));
    return rig ? `<span class="party-rig-badge">${rigSvg(rig, 16)}${escapeHtml(rig.name)}</span>` : '';
}

/** "👤 by Murugan" on bills someone else made (owner / partner / staff); '' for your own bills. */
export function makerBadgeHtml(bill, escapeHtml) {
    const by = bill?.createdBy;
    const me = currentUser();
    if (!by?.id || !me || by.id === me.id) return '';
    const name = String(by.name || '').trim() || 'team member';
    return `<span class="party-rig-badge is-maker" title="Made by ${escapeHtml(name)}">👤 by ${escapeHtml(name)}</span>`;
}

/** "All rigs" and then every rig, hidden ones too: their bills still exist. */
export const rigFilterOptions = () => [{ key: 'all', label: 'All rigs' }, ...rigs().map((r) => ({ key: r.id, label: r.archived ? `${r.name} (hidden)` : r.name }))];

/** A rig got another name or colour, was hidden or shown again: the bill list says so at once. */
export function watchRigs(app) {
    const sig = () => JSON.stringify(rigs().map((r) => [r.id, r.name, r.color, Boolean(r.archived)]));
    let was = sig();
    onAccessChange(() => {
        const now = sig();
        if (now === was) return;
        was = now;
        try { app.renderHistoryList?.(document.getElementById('historySearchInput')?.value || ''); } catch (e) { console.warn('[rigs]', e); }
    });
}

/**
 * "Which rig?" just above `listEl` (ui/rigPick.js). Created on demand, removed for single-rig companies.
 * Returns the filter value to use (falls back to 'all' when the chosen rig no longer exists).
 */
export function ensureRigFilterUI(listEl, current, onChange, id = 'historyRigFilter') {
    let row = document.getElementById(id);
    if (!multiRig()) {
        row?.remove();
        return 'all';
    }
    const options = rigFilterOptions();
    const value = options.some((o) => o.key === current) ? current : 'all';
    if (!row) {
        row = document.createElement('div');
        row.id = id;
        row.className = 'rig-filter-row';
        listEl.parentNode.insertBefore(row, listEl);
    }
    // The list is drawn again on every letter typed in the search box: the picker only when something changed.
    const sig = JSON.stringify([value, options]);
    if (row.dataset.sig !== sig) {
        row.dataset.sig = sig;
        row.replaceChildren(rigPick('hsRig', options, value, onChange, { title: 'Bills of which rig?' }));
        paintIcons();
    }
    return value;
}
