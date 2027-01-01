// Menu → profile on top, option P1 (owner's pick, 14 Dec 2026): a green banner with the company
// logo (or its initials) and name, then the Google photo, name, email and Sign out (the existing
// account row), then small chips: sync · free days left · "Plan: N rigs".
// 15 Dec 2026 (S1): shorter chips on one line — ☁ 6:42 pm · 🎁 106 days free · 🚜 2 rigs.
// The big "Your plan" card left the Menu (owner: confusing); the Plan chip opens My plan (planPage.js),
// and the Menu shows the card again only when a rig needs renewal (menuTiles.js).
import { getAccess, joinedDay, onAccessChange, hasRigs, isOwnerOrLocal } from '../../cloud/access.js';
import { inIosApp } from '../../platform/iosApp.js';
import { isEarlyAccess, earlyAccessDaysLeft } from '../../config/plans.js';
import { planSummary } from '../team/rigPlan.js';
import { shortDate } from '../tools/toolsMath.js';
import { readVehicles } from '../units/unitsUI.js';
import { invitePartner } from '../onboarding/playInvite.js';
import { svg3d, slot3d } from '../../ui/icons3d.js';
import { el } from '../../ui/sheet.js';
import { icon, paintIcons } from '../../ui/icon.js';

const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const ROLE = { owner: 'Owner', manager: 'Manager', office: 'Office staff', viewer: 'View only', driver: 'Manager' };

/** Initials for a business with no logo: "Arun Borewells" → "AB". */
export function initials(name) {
    const words = String(name || '').trim().split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w));
    if (!words.length) return '?';
    return (words.length === 1 ? words[0].slice(0, 2) : words[0][0] + words[1][0]).toUpperCase();
}

/** The chip text for the plan, or null (not the owner / no rigs yet). */
export function planChip(plan) {
    if (!plan || !plan.count) return null;
    if (plan.ended.length) {
        const first = plan.ended[0]?.rig?.name || 'Rig';
        return { text: plan.ended.length === 1 ? `${first} — renew` : `${plan.ended.length} rigs — renew`, bad: true };
    }
    return { text: plural(plan.count, 'rig'), bad: false };
}

/** Town for the banner: the last part of the address ("12, Main Rd, Rasipuram" → "Rasipuram"). */
export function townOf(address) {
    const parts = String(address || '').split(/[,\n]/).map((x) => x.trim()).filter(Boolean);
    const last = parts[parts.length - 1] || '';
    return last.replace(/[-\s]*\d{6}$/, '').trim().slice(0, 24);
}

export function initProfileHero(app) {
    const card = document.getElementById('accountCard');
    const signedIn = document.getElementById('accSignedIn');
    if (!card || !signedIn || !app) return;
    const hero = el('div', { class: 'acc-hero', id: 'accHero', hidden: true });
    card.prepend(hero);
    const chips = el('div', { class: 'acc-chips', id: 'accChips', hidden: true });
    signedIn.insertAdjacentElement('afterend', chips);
    const syncBtn = document.getElementById('accSyncBtn');

    const render = () => {
        const on = !signedIn.hidden;
        card.classList.toggle('has-hero', on);
        hero.hidden = !on;
        chips.hidden = !on;
        if (!on) { hero.replaceChildren(); return; }
        const a = getAccess();
        const b = app.brand || {};
        const ownName = String(b.companyName || '').trim();
        const name = (ownName && ownName !== app.defaultBrand?.companyName ? ownName : a?.companyName) || ownName || 'Your business';
        const logo = b.logoDataUrl && (!a || a.role === 'owner')
            ? el('span', { class: 'acc-hero-logo' }, [el('img', { src: b.logoDataUrl, alt: '' })])
            : el('span', { class: 'acc-hero-logo is-text', text: initials(name) });
        const town = townOf(b.address);
        const sub = [a ? ROLE[a.role] || a.role : null, town].filter(Boolean).join(' · ');
        const joined = joinedDay(); // the day they joined, small (owner, 29 Dec 2026)
        const edit = isOwnerOrLocal() && app.switchSettingsView
            ? el('button', { type: 'button', class: 'acc-hero-edit', 'aria-label': 'Edit company profile', title: 'Company profile', onclick: () => app.switchSettingsView('set-view-company') }, [icon('pencil')])
            : null;
        hero.replaceChildren(logo, el('span', { class: 'acc-hero-tx' }, [el('strong', { text: name }), sub ? el('small', { text: sub }) : null, joined ? el('small', { class: 'acc-hero-on', text: `Joined ${shortDate(joined)}` }) : null]), ...(edit ? [edit] : [])); // staff have no edit button: no "null" text

        const kids = [];
        if (isEarlyAccess() && !inIosApp()) {
            const d = earlyAccessDaysLeft();
            const words = { class: 'acc-chip is-free', id: 'accFreeChip', text: `🎁 ${plural(d, 'day')} free`, title: 'Free until the end of Early Access' };
            // The owner's days are in My plan; a manager has no plan page, so the plan part of Terms opens (inside the app).
            kids.push(a && a.role === 'owner' && hasRigs() && app.openPlan
                ? el('button', { type: 'button', ...words, onclick: () => app.openPlan() })
                : el('a', { ...words, href: './terms.html#pricing' }));
        }
        const pc = !inIosApp() && a && a.role === 'owner' && hasRigs() ? planChip(planSummary(a.rigs, readVehicles())) : null;
        if (pc) kids.push(el('button', { type: 'button', class: `acc-chip is-plan${pc.bad ? ' is-bad' : ''}`, id: 'accPlanChip', onclick: () => app.openPlan?.(), 'aria-label': pc.bad ? pc.text : `Plan: ${pc.text}`, title: 'Your plan' }, [slot3d('acc-chip-ic', 'rig', 16), el('span', { text: pc.text })]));
        if (invitePartner()) {
            const b = el('button', { type: 'button', class: 'acc-chip is-partner', id: 'accPartnerChip', onclick: () => app.openPlayInvite?.(), title: 'You help us launch on Play Store' });
            b.innerHTML = svg3d('medal', 18);
            b.append('Launch partner');
            kids.push(b);
        }
        if (syncBtn) kids.push(syncBtn); // last and always one width: "Syncing" must not push the others (owner, 23 Dec 2026)
        chips.replaceChildren(...kids);
        paintIcons();
    };
    onAccessChange(render);
    window.addEventListener('drillrig:vehicles-changed', render);
    new MutationObserver(render).observe(signedIn, { attributes: true, attributeFilter: ['hidden'] });
    app.renderProfileHero = render;
    render();
}
