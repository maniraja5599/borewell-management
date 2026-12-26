// What the owner does with a rig (owner, 22 Dec 2026; one place: Menu → Rigs & vehicles):
//   openEditRig   name, bill prefix, its plan, Hide
//   hideRig       (hideRig.js) a rig not wanted now: no new bills on it, not counted in the plan; bills stay
//   openShowRig   "Show again" on a hidden one (they are on the same page, below)
// "Hide" = drillrig_archive_rig on the server (archived_at); nothing is ever deleted.
import { getAccess, prefixTaken, rigLetters, visibleRigs, rigById } from '../../cloud/access.js';
import { el, btn, field, input, openSheet } from '../../ui/sheet.js';
import { paintIcons } from '../../ui/icon.js';
import { slot3d } from '../../ui/icons3d.js';
import { isEarlyAccess } from '../../config/plans.js';
import { EARLY_END, dayLabel, rigPlanStatus, rigTill } from './rigPlan.js';
import { cachedRewards } from './rewardsStore.js';
import { canAddRig } from './addRig.js';
import { hideRig, rigRpc, shownText } from './hideRig.js';
import { COLOR_LIST, rigColor, rigSlot } from '../../ui/rigArt.js';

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

/** The last one hidden first. */
export const hiddenRigs = () => (getAccess()?.rigs || []).filter((r) => r.archived).sort((a, b) => (Date.parse(b.archived_at || '') || 0) - (Date.parse(a.archived_at || '') || 0));

/**
 * What happens to the days when a rig comes back. r = cachedRewards() (null = not known): only without any paid day the dates of the others are sure to stay. Pure.
 */
export function showWords(rig, others, r) {
    const paid = (r?.events || []).some((e) => !['friend', 'gift', 'coupon', 'team'].includes(e.kind));
    const moved = (r?.moves || []).some((m) => m.kind === 'moved' && m.from === rig.name && m.days > 0);
    const stay = !r || paid || moved ? '' : others.length === 1 ? `${others[0].name} stays till ${dayLabel(rigTill(others[0]))}. ` : 'The dates of your other rigs do not change. ';
    return `${moved ? `Paid days of ${rig.name} that are not used yet come back to it. ` : stay}Hiding or showing a rig never adds days. Only a payment, a coupon or a friend does.`;
}

/** "Show again" on a hidden rig (Rigs & vehicles, owner's pick A of 26 Dec 2026): first what it does, then it comes back. */
export function openShowRig(app, rig) {
    if (!canAddRig()) return null;
    let busy = false;
    const till = rigTill(rig); const days = Math.max(0, Math.ceil((till - Date.now()) / 864e5));
    const sheet = openSheet({ title: `Show ${rig.name} again`, sub: 'Its bills and vehicles come back', ic: 'rig' });
    const go = btn('Show again', { kind: 'pri', cls: 'tt-wide', onclick: async () => {
        if (busy) return;
        busy = true; go.disabled = true;
        try {
            const done = await rigRpc('drillrig_archive_rig', { p_rig: rig.id, p_archived: false });
            sheet.close();
            app?.showToast?.(shownText(rig.name, done));
        } catch (err) { busy = false; go.disabled = false; sheet.say(err.message); }
    } });
    sheet.body.replaceChildren(
        el('div', { class: 'tt-card hd-row' }, [rigSlot('hd-ic', rig, 48),
            el('span', { class: 'hd-t' }, [el('strong', { text: rig.name }), el('small', { text: days ? `${isEarlyAccess() && till <= EARLY_END ? 'Free' : 'Plan'} till ${dayLabel(till)}` : 'Its plan has ended. Pay for it to make bills on it.' })]),
            el('span', { class: `un-badge ${days ? 'is-ok' : 'is-bad'}`, text: days ? `${days} day${days === 1 ? '' : 's'}` : 'Ended' })]),
        el('div', { class: 'tt-card un-showt' }, [el('strong', { text: 'Your days stay the same' }), el('p', { text: showWords(rig, visibleRigs(), cachedRewards()) })]),
        go);
    paintIcons();
    return sheet;
}
