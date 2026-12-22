// What the owner does with a rig (owner, 22 Dec 2026; one place: Menu → Rigs & vehicles):
//   openEditRig   name, bill prefix, its plan, Hide
//   hideRig       a rig not wanted now: no new bills on it, not counted in the plan; bills stay
//   openHiddenRigs  the hidden ones, "Show again"
// "Hide" = drillrig_archive_rig on the server (archived_at); nothing is ever deleted.
import { getSupabase } from '../../cloud/auth.js';
import { applyRig, getAccess, visibleRigs, rigById } from '../../cloud/access.js';
import { syncNow } from '../../cloud/sync.js';
import { el, btn, field, input, openSheet } from '../../ui/sheet.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { slot3d } from '../../ui/icons3d.js';
import { dayLabel, rigPlanStatus, rigTill } from './rigPlan.js';
import { canAddRig } from './addRig.js';

/** Call the server, put the rig on screen, tell the open pages. */
async function rigRpc(name, args) {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new Error('No internet. Try again when the phone has signal.');
    const sb = await getSupabase();
    const { data, error } = await sb.rpc(name, { p_company: getAccess()?.companyId, ...args });
    if (error) throw new Error(error.message || 'Could not save');
    applyRig(data);
    window.dispatchEvent(new CustomEvent('drillrig:vehicles-changed'));
    syncNow();
    return data;
}

/** "Both free till 31 Mar 2027" (the rig that ends first): the plan of all rigs in one line (empty when not signed in). */
export function plansLine(rigs = visibleRigs(), now = Date.now()) {
    const n = rigs.length;
    if (!n) return '';
    const states = rigs.map((r) => rigPlanStatus(r, now));
    const ended = states.filter((s) => s.key === 'ended').length;
    const free = states.every((s) => s.key === 'free');
    const what = ended ? `${ended} ended, renew to keep billing`
        : free ? `${n === 1 ? 'Free' : n === 2 ? 'Both free' : 'All free'} till ${dayLabel(Math.min(...rigs.map((r) => rigTill(r, now))))}` : states.length === 1 ? states[0].line : '';
    return `${n} rig${n === 1 ? '' : 's'} = ${n} plan${n === 1 ? '' : 's'}${what ? ` · ${what}` : ''}.`;
}

/** Hide a rig: asks first, in plain words. */
export function hideRig(app, rig, { onDone = null } = {}) {
    if (!canAddRig()) return;
    if (visibleRigs().length < 2) { app?.showToast?.('This is your only rig. Add another rig before hiding it.'); return; }
    app.confirmDeleteModal({
        title: 'Hide this rig?',
        subtitle: 'You can show it again any time',
        itemLabel: rig.name,
        message: 'Its bills stay in the bill book. No new bills on it, and it is not counted in your plan. Managers who are only on this rig cannot make bills until you give them another rig.',
        confirmBtnLabel: 'Hide', confirmIcon: 'eye-off', art: 'truck',
        onConfirm: async () => {
            try {
                await rigRpc('drillrig_archive_rig', { p_rig: rig.id, p_archived: true });
                app?.showToast?.(`${rig.name} is hidden. Its bills stay in the bill book.`);
                onDone?.();
            } catch (err) { app?.showToast?.(`⚠️ ${err.message}`); }
        }
    });
}

export function openEditRig(app, rigId) {
    const rig = rigById(rigId);
    if (!rig || !canAddRig()) { app?.showToast?.('Only the owner can change a rig.'); return null; }
    const name = input('erName', { type: 'text', value: rig.name, maxlength: '60', autocomplete: 'off' });
    const prefix = input('erPrefix', { type: 'text', value: rig.bill_prefix || '', maxlength: '6', autocomplete: 'off', disabled: rig.is_default });
    prefix.classList.add('tt-prefix');
    const st = rigPlanStatus(rig);
    let busy = false;
    const sheet = openSheet({
        title: 'Edit rig', sub: rig.name, ic: 'truck',
        save: {
            text: 'Save',
            onSave: async () => {
                if (busy) return;
                if (!name.value.trim()) { sheet.say('Type the rig name or lorry number.'); name.focus(); return; }
                busy = true;
                try {
                    await rigRpc('drillrig_save_rig', { p_rig: rig.id, p_name: name.value.trim(), p_prefix: rig.is_default ? rig.bill_prefix : prefix.value.trim() });
                    sheet.close();
                    app?.showToast?.('Rig saved');
                } catch (err) { sheet.say(err.message); } finally { busy = false; }
            }
        }
    });
    sheet.body.replaceChildren(...[
        el('div', { class: 'tt-card tt-form' }, [
            field('erName', 'Rig name / lorry number', name),
            field('erPrefix', 'Bill prefix', prefix, rig.is_default ? 'This rig uses the prefix from Menu → Company profile.' : 'New bills on this rig start with it. Old bills do not change.')
        ]),
        el('div', { class: 'tt-card er-plan' }, [
            slot3d('tr-ic', 'indian-rupee', 36),
            el('span', { class: 'tr-t' }, [el('strong', { text: 'Plan of this rig' }), el('small', { class: st.cls === 'ok' ? '' : 'is-warn', text: st.key === 'free' ? `Free till ${dayLabel(rigTill(rig))}` : st.line })]),
            st.cls === 'ok' || !app.openPay ? null : btn('Renew', { kind: 'soft', onclick: () => { sheet.close(); app.openPay({ rigId: rig.id }); } })
        ]),
        visibleRigs().length > 1 ? el('div', { class: 'tt-card er-hide' }, [
            el('p', { class: 'tt-hint', text: 'Do not use this rig now? Hide it. Its bills stay in the bill book.' }),
            btn('Hide this rig', { kind: 'danger', ic: 'eye-off', cls: 'tt-wide', onclick: () => hideRig(app, rig, { onDone: () => sheet.close() }) })
        ]) : null
    ].filter(Boolean));
    paintIcons();
    return sheet;
}

export const hiddenRigs = () => (getAccess()?.rigs || []).filter((r) => r.archived);

export function openHiddenRigs(app) {
    const sheet = openSheet({ title: 'Hidden rigs', sub: 'Their bills stay in the bill book', ic: 'truck' });
    const render = () => {
        const list = hiddenRigs();
        if (!list.length) { sheet.close(); return; }
        sheet.body.replaceChildren(el('div', { class: 'tt-card' }, list.map((r) => el('div', { class: 'tt-arch' }, [
            el('div', { class: 'tt-rig-txt' }, [el('strong', { text: r.name }), el('small', { text: `Bills ${r.bill_prefix}-1, ${r.bill_prefix}-2 …` })]),
            btn('Show again', {
                ic: 'eye',
                onclick: async (e) => {
                    const b = e.currentTarget;
                    b.disabled = true;
                    try {
                        await rigRpc('drillrig_archive_rig', { p_rig: r.id, p_archived: false });
                        app?.showToast?.(`${r.name} is back. It has its own plan again.`);
                        render();
                    } catch (err) { b.disabled = false; sheet.say(err.message); }
                }
            })
        ]))));
        paintIcons();
    };
    render();
}
