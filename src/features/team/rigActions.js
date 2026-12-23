// What the owner does with a rig (owner, 22 Dec 2026; one place: Menu → Rigs & vehicles):
//   openEditRig   name, bill prefix, its plan, Hide
//   hideRig       a rig not wanted now: no new bills on it, not counted in the plan; bills stay
//   openHiddenRigs  the hidden ones, "Show again"
// "Hide" = drillrig_archive_rig on the server (archived_at); nothing is ever deleted.
import { getSupabase } from '../../cloud/auth.js';
import { applyRig, getAccess, prefixTaken, rigBillsText, rigLetters, visibleRigs, rigById } from '../../cloud/access.js';
import { syncNow } from '../../cloud/sync.js';
import { storage, STORAGE_KEYS } from '../../data/storage.js';
import { el, btn, field, input, openSheet } from '../../ui/sheet.js';
import { paintIcons } from '../../ui/icon.js';
import { slot3d } from '../../ui/icons3d.js';
import { dayLabel, rigPlanStatus, rigTill } from './rigPlan.js';
import { canAddRig } from './addRig.js';
import { COLOR_LIST, rigColor } from '../../ui/rigArt.js';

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

/** "2 bits, 1 hammer, 4 staff": what is still on a rig, so nothing in use is hidden with it by mistake. */
export function stillOnRig(rigId) {
    const of = (key) => (storage.getList(key) || []).filter((x) => x && !x.deleted && x.rigId === rigId);
    const tools = of(STORAGE_KEYS.tools).filter((t) => !['finished', 'sold'].includes(t.status || 'active'));
    const count = (n, one, many = `${one}s`) => (n ? `${n} ${n === 1 ? one : many}` : '');
    return [
        count(tools.filter((t) => t.tool === 'bit').length, 'bit'), count(tools.filter((t) => t.tool === 'hammer').length, 'hammer'),
        count(of(STORAGE_KEYS.workers).filter((w) => w.status !== 'left').length, 'staff', 'staff')
    ].filter(Boolean).join(', ');
}

/** Hide a rig: asks first, in plain words. */
export function hideRig(app, rig, { onDone = null } = {}) {
    if (!canAddRig()) return;
    if (visibleRigs().length < 2) { app?.showToast?.('This is your only rig. Add another rig before hiding it.'); return; }
    const on = stillOnRig(rig.id);
    app.confirmDeleteModal({
        title: 'Hide this rig?',
        subtitle: 'You can show it again any time',
        itemLabel: rig.name,
        message: 'Its bills stay in the bill book. No new bills on it, and it is not counted in your plan. Managers who are only on this rig cannot make bills until you give them another rig.' + (on ? ` Still on it: ${on}. Move them to another rig first if you use them.` : ''),
        confirmBtnLabel: 'Hide', confirmIcon: 'eye-off', art: 'rig',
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
    const prefix = input('erPrefix', { type: 'text', value: rigLetters(rig, app?.brand?.billPrefix), maxlength: '6', autocomplete: 'off', disabled: rig.is_default });
    prefix.classList.add('tt-prefix');
    const st = rigPlanStatus(rig);
    const canColor = 'color' in rig; // the server knows colours (SQL 0048)
    let color = rigColor(rig);
    let busy = false;
    const sheet = openSheet({
        title: 'Edit rig', sub: rig.name, ic: 'rig',
        save: {
            text: 'Save',
            onSave: async () => {
                if (busy) return;
                if (!name.value.trim()) { sheet.say('Type the rig name or lorry number.'); name.focus(); return; }
                const taken = rig.is_default ? '' : prefixTaken(prefix.value, { except: rig.id, brandPrefix: app?.brand?.billPrefix });
                if (taken) { sheet.say(taken); prefix.focus(); return; }
                busy = true;
                try {
                    if (canColor && color !== rigColor(rig)) await rigRpc('drillrig_rig_color', { p_rig: rig.id, p_color: color });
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
        canColor ? el('div', { class: 'tt-card tt-form' }, [
            el('span', { class: 'er-lb', id: 'erColorLb', text: 'Lorry colour' }),
            el('div', { class: 'er-colors', role: 'radiogroup', 'aria-labelledby': 'erColorLb' }, COLOR_LIST.map(([key, text]) => {
                const inp = el('input', { type: 'radio', name: 'erColor', value: key, checked: key === color });
                inp.addEventListener('change', () => { color = key; });
                return el('label', { class: 'er-color' }, [inp, slot3d('er-color-art', 'rig', 58, key), el('span', { text })]);
            })),
            el('small', { class: 'tt-hint', text: 'Its support lorry gets the same colour. Everyone in the business sees it. Not printed on bills.' })
        ]) : null,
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
    const sheet = openSheet({ title: 'Hidden rigs', sub: 'Their bills stay in the bill book', ic: 'rig' });
    const render = () => {
        const list = hiddenRigs();
        if (!list.length) { sheet.close(); return; }
        sheet.body.replaceChildren(el('div', { class: 'tt-card' }, list.map((r) => el('div', { class: 'tt-arch' }, [
            el('div', { class: 'tt-rig-txt' }, [el('strong', { text: r.name }), el('small', { text: rigBillsText(r, app?.brand?.billPrefix) })]),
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
