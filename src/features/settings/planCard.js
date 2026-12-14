// Plan card (Menu while a rig needs renewal; profile chip "Plan: N rigs" opens it) (owner only, 12 Dec 2026): how many rigs the business pays for (one charge
// per rig = one unit with all its vehicles), each rig with its vehicles and Free / Paid / Ended.
// Archived rigs are not counted. Numbers come from rigPlan.js, the same as Team & Rigs.
import { getAccess, hasRigs } from '../../cloud/access.js';
import { isEarlyAccess, earlyAccessEndLabel, earlyAccessDaysLeft, renewLink } from '../../config/plans.js';
import { planSummary } from '../team/rigPlan.js';
import { el } from '../../ui/sheet.js';
import { icon } from '../../ui/icon.js';
import { slot3d } from '../../ui/icons3d.js';

const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

/** The card, or null when it does not apply (not the owner, no rigs from the server yet). */
export function buildPlanCard(app, vehicles = []) {
    const a = getAccess();
    if (!a || a.role !== 'owner' || !hasRigs()) return null;
    const plan = planSummary(a.rigs, vehicles);
    if (!plan.count) return null;
    const allFree = plan.rows.every((x) => x.status.key === 'free');
    const headPill = plan.ended.length
        ? el('span', { class: 'tt-pill is-bad', text: plan.ended.length === 1 ? '1 needs renewal' : `${plan.ended.length} need renewal` })
        : allFree ? el('span', { class: 'tt-pill is-ok', text: 'Free' }) : null;
    const days = earlyAccessDaysLeft();
    const sub = isEarlyAccess() ? `Free until ${earlyAccessEndLabel()} · ${plural(days, 'day')} left` : 'One charge per rig';

    const rows = plan.rows.map((x) => {
        const name = x.rig.name || 'Rig';
        const bits = [x.number && x.number.replace(/\s/g, '').toUpperCase() !== name.replace(/\s/g, '').toUpperCase() ? x.number : null, x.vehicles ? plural(x.vehicles, 'vehicle') : 'No vehicles yet'].filter(Boolean);
        return el('div', { class: 'plan-row' }, [
            el('span', { class: 'plan-row-tx' }, [el('strong', { text: name }), el('small', { text: bits.join(' · ') })]),
            el('span', { class: `tt-pill is-${x.status.cls}`, text: x.status.pill })
        ]);
    });
    const first = plan.ended[0]?.rig;
    const team = document.getElementById('teamCard');
    return el('div', { class: `plan-card${plan.ended.length ? ' is-bad' : ''}`, id: 'planCard' }, [
        el('div', { class: 'plan-head' }, [
            slot3d('plan-ic', 'star', 32),
            el('span', { class: 'plan-head-tx' }, [el('strong', { text: `Plan: ${plural(plan.count, 'rig')}` }), el('small', { text: sub })]),
            headPill
        ]),
        el('div', { class: 'plan-rows' }, rows),
        el('p', { class: 'plan-note', text: 'One charge per rig. Vehicles, papers, service and staff cost nothing extra.' }),
        plan.archived.length ? el('p', { class: 'plan-note is-muted', text: `Archived rigs are not counted: ${plan.archived.map((r) => r.name).join(', ')}` }) : null,
        el('div', { class: 'plan-acts' }, [
            app?.openPay ? el('button', { type: 'button', class: 'tt-btn is-pri plan-pay', onclick: () => app.openPay({ rigId: first?.id || null }) }, [icon('wallet'), el('span', { text: first ? `Pay for ${first.name}` : 'Pay for rigs' })]) : null,
            first ? el('a', { class: 'tt-btn plan-renew', href: renewLink({ companyName: a.companyName, rigName: first.name, rigId: first.id }), target: '_blank', rel: 'noopener' }, [icon('message-circle'), el('span', { text: `Renew ${first.name} on WhatsApp` })]) : null,
            team && !team.hidden ? el('button', { type: 'button', class: 'tt-btn is-soft plan-add', onclick: () => team.click() }, [icon('plus'), el('span', { text: 'Add rig' })]) : null,
            el('a', { class: 'tt-btn plan-details', href: './terms.html#pricing', target: '_blank', rel: 'noopener', text: 'Details' })
        ])
    ]);
}
