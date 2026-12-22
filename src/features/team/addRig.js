// "Add rig" (owner): one form, used from Team & Rigs and from Vehicles (owner, 13 Dec 2026).
// Each rig has its own bill numbers and its own subscription; a new rig starts on a free trial.
import { getSupabase } from '../../cloud/auth.js';
import { getAccess, getRole, hasRigs, visibleRigs } from '../../cloud/access.js';
import { syncNow } from '../../cloud/sync.js';
import { PLANS, isEarlyAccess, earlyAccessEndLabel } from '../../config/plans.js';
import { el, btn, openSheet } from '../../ui/sheet.js';

export const canAddRig = () => hasRigs() && (getRole() || 'owner') === 'owner';

/** Next free prefix: R2, R3 … */
export function nextRigPrefix(rigs = visibleRigs()) {
    const used = new Set(rigs.map((r) => String(r.bill_prefix || '').toUpperCase()));
    let n = Math.max(2, rigs.length + 1);
    while (used.has(`R${n}`)) n++;
    return `R${n}`;
}

/** What a new rig costs, in the same words on every screen that can add one. */
export function newRigPlanLine(now = Date.now()) {
    const price = PLANS.pricePerRigMonthlyInr ? ` Then ₹${PLANS.pricePerRigMonthlyInr}/month per rig.` : '';
    // Free days are for a real new rig, not for one added after archiving another (server: 0037).
    if (!isEarlyAccess(now) && getAccess()?.rigs?.some((r) => r.archived)) return `It gets its own bill numbers and its own plan, which starts today.${price}`;
    return `It gets its own bill numbers and its own plan. Free ${isEarlyAccess(now) ? `till ${earlyAccessEndLabel()}` : `for ${PLANS.trialDays} days`}.${price}`;
}

export function openAddRig(app, { onDone = null } = {}) {
    const company = getAccess()?.companyId;
    if (!company || !canAddRig()) { app?.showToast?.('Only the owner can add a rig.'); return null; }
    const name = el('input', { type: 'text', id: 'arName', placeholder: 'e.g. TN 28 AB 1234', maxlength: '60', class: 'tt-input', autocomplete: 'off' });
    const prefix = el('input', { type: 'text', id: 'arPrefix', value: nextRigPrefix(), maxlength: '6', class: 'tt-input tt-prefix', autocomplete: 'off' });
    let busy = false;
    const sheet = openSheet({
        title: 'Add rig', sub: `Rig ${visibleRigs().length + 1}`, ic: 'plus',
        save: {
            text: 'Add rig',
            onSave: async () => {
                if (busy) return;
                if (!name.value.trim()) { sheet.say('Type the rig name or lorry number.'); name.focus(); return; }
                busy = true;
                try {
                    const sb = await getSupabase();
                    const { error } = await sb.rpc('drillrig_save_rig', { p_company: company, p_rig: null, p_name: name.value.trim(), p_prefix: prefix.value.trim() });
                    if (error) throw new Error(error.message || 'Could not add the rig');
                    await syncNow();
                    sheet.close();
                    app?.showToast?.('Rig added');
                    window.dispatchEvent(new CustomEvent('drillrig:vehicles-changed'));
                    onDone?.();
                } catch (err) {
                    sheet.say(err.message);
                } finally { busy = false; }
            }
        }
    });
    sheet.body.replaceChildren(
        el('div', { class: 'tt-card tt-form' }, [
            el('div', { class: 'tt-fields' }, [
                el('div', { class: 'tt-field' }, [el('label', { for: 'arName', text: 'Rig name / lorry number' }), name]),
                el('div', { class: 'tt-field is-short' }, [el('label', { for: 'arPrefix', text: 'Bill prefix' }), prefix])
            ]),
            el('p', { class: 'tt-hint', text: `This is a new rig. ${newRigPlanLine()}` }),
            btn('Add rig', { kind: 'pri', ic: 'plus', onclick: () => sheet.body.closest('.tt-sheet')?.querySelector('.tt-head-save')?.click() })
        ])
    );
    setTimeout(() => name.focus(), 60);
    return sheet;
}
