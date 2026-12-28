// What the owner does with a rig (owner, 22 Dec 2026; one place: Menu → Rigs & vehicles):
//   openEditRig   name, bill prefix, its plan, Hide
//   hideRig       (hideRig.js) a rig not wanted now: no new bills on it, not counted in the plan; bills stay
//   openShowRig   "Show again" on a hidden one (they are on the same page, below)
// "Hide" = drillrig_archive_rig on the server (archived_at); nothing is ever deleted.
import { getAccess, prefixTaken, rigLetters, visibleRigs, rigById } from '../../cloud/access.js';
import { el, btn, field, input, openSheet } from '../../ui/sheet.js';
import { paintIcons } from '../../ui/icon.js';
import { slot3d } from '../../ui/icons3d.js';
import { dayLabel, rigPlanStatus, rigTill } from './rigPlan.js';
import { cachedRewards, inr, planPrices, rigsInOrder } from './rewardsStore.js';
import { addRigPlan, canAddRig, waitText } from './addRig.js';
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
 * What a hidden rig needs when it comes back: { days, line, pay (rupees, 0 = nothing) }. q = addRigPlan() for it, till = its own last day. Pure.
 */
export function showWords(rig, q, till, now = Date.now()) {
    const own = Math.max(0, Math.ceil((till - now) / 864e5));
    if (q.kind === 'place') return { days: Math.ceil((q.till - now) / 864e5), line: `Till ${dayLabel(q.till)}, the paid place that waits. Nothing to pay.`, pay: 0 };
    if (q.kind === 'free') return { days: own, line: `Free till ${dayLabel(q.till)}. Nothing to pay.`, pay: 0 };
    if (q.kind === 'gap' || q.kind === 'soon') return { days: own, line: `${inr(q.total)} for ${q.days} day${q.days === 1 ? '' : 's'}, till ${dayLabel(q.till)}, the date of your other rigs.`, pay: q.total };
    return own ? { days: own, line: `Till ${dayLabel(till)}.`, pay: 0 } : { days: 0, line: 'Its plan has ended. Pay for it to make bills on it.', pay: 0 };
}

/** "Show again" on a hidden rig (Rigs & vehicles, owner's pick A of 26 Dec 2026): first what it does, then it comes back. */
export function openShowRig(app, rig) {
    if (!canAddRig()) return null;
    let busy = false;
    const plan = cachedRewards()?.plan;
    const q = addRigPlan({ rigs: [...rigsInOrder(visibleRigs()), ...hiddenRigs()], prices: app?.openPay ? planPrices() : null, plan: { ...plan, early: plan?.early ?? plan?.founding }, own: rig });
    const w = showWords(rig, q, rigTill(rig));
    const sheet = openSheet({ title: `Show ${rig.name} again`, sub: 'Its bills and vehicles come back', ic: 'rig' });
    const go = btn(w.pay ? `Show again and pay ${inr(w.pay)}` : 'Show again', { kind: 'pri', cls: 'tt-wide', onclick: async () => {
        if (busy) return;
        busy = true; go.disabled = true;
        try {
            const done = await rigRpc('drillrig_archive_rig', { p_rig: rig.id, p_archived: false });
            sheet.close();
            app?.showToast?.(shownText(rig.name, done));
            if (w.pay && app?.openPay) app.openPay({ rigs: [rig.id], months: 0 });
        } catch (err) { busy = false; go.disabled = false; sheet.say(err.message); }
    } });
    sheet.body.replaceChildren(
        el('div', { class: 'tt-card hd-row' }, [rigSlot('hd-ic', rig, 48), el('span', { class: 'hd-t' }, [el('strong', { text: rig.name }), el('small', { text: w.line })]),
            el('span', { class: `un-badge ${w.days ? 'is-ok' : 'is-bad'}`, text: w.days ? `${w.days} day${w.days === 1 ? '' : 's'}` : 'Ended' })]),
        el('div', { class: 'tt-card un-showt' }, [el('strong', { text: 'Your other rigs stay the same' }), el('p', { text: 'Hiding or showing a rig never adds days. Only a payment, a coupon or a friend does.' }), q.wait && w.pay ? el('p', { text: waitText(q.wait) }) : null]),
        go);
    paintIcons();
    return sheet;
}
