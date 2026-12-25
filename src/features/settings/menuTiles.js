// Menu (was Settings): four big tiles at the top for what people open most —
// Rates & slabs (out of the bottom bar, 24 Dec 2026: Expenses took its place), Team, Rigs & vehicles, Company profile, Backup — each with a live line.
// The full list of settings stays below them.
import { isOwnerOrLocal, getAccess, getRole, can, canSeeBills, isViewer, onAccessChange, hasRigs } from '../../cloud/access.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { el } from '../../ui/sheet.js';
import { has3d, svg3d } from '../../ui/icons3d.js';
import { slabLadderEnd } from '../../core/slabEngine.js';
import { agentsAllowed, getAgents } from '../agents/agentStore.js';
import { agentsTotals } from '../agents/agentMath.js';
import { isAgent, showsHire } from '../hire/hireStore.js';
import { hireSub, openHires } from '../hire/hireUI.js';
import { readWorkers } from '../workers/workersUI.js';
import { canDealers } from '../dealers/dealerStore.js';
import { dealersNow, dealersSub, openDealers } from '../dealers/dealersUI.js';
import { canSeeVehicles, readVehicles, unitRigs } from '../units/unitsUI.js';
import { supported as prSupported, allowed as prAllowed, KEY as PR_KEY, hourText as prHour } from '../reminders/phoneReminders.js';
import { buildPlanCard } from './planCard.js';
import { planTileSub } from '../team/planPage.js';
import { canRefer } from '../team/referPage.js';
import { cachedRewards, inr, loadRewards } from '../team/rewardsStore.js';
import { moneyTileSub } from '../money/moneyUI.js';
import { stockTileSub, canSeeStock } from '../stock/stockHub.js';
import { inviteTile } from '../onboarding/playInvite.js';
import { FEATURES } from '../../config/features.js';
import { openStaff, staffTileSub, STAFF_KEYS } from '../workers/staffPage.js';
import { openCash, myCashLine } from '../cash/cashUI.js';
import { openWorkLog, workLogPending } from '../rigwork/workLog.js';
import { noteOpen } from '../quick/quickMenu.js';
import { canWork } from '../work/workPage.js';
import { canReports } from '../reports/reportsUI.js';
import { lookText } from '../bill/billLook.js';
import { openBillLook } from '../bill/billLookPage.js';
import { STORAGE_KEYS } from '../../data/storage.js';
import { hasMyWorkHere } from '../mywork/myWork.js';
import { bookingsSub, seesBookings } from '../bookings/bookingStore.js';
import { openBookings } from '../bookings/bookingUI.js';
import { canPrice, openPrice } from '../bookings/pricePage.js';

export function initMenuTiles(app) {
    const nav = document.querySelector('#tab-brand .settings-menu');
    if (!nav || !app) return;
    const box = el('div', { class: 'menu-tiles', id: 'menuTiles' });
    nav.insertAdjacentElement('beforebegin', box);
    // Plan card (owner only) above the tiles — only while a rig needs renewal (owner, 14 Dec 2026:
    // the card was confusing; the "My plan" tile and the chip in the profile open the plan page).
    let plan = null;
    const renderPlan = () => {
        let next = null;
        try { next = buildPlanCard(app, readVehicles()); } catch { next = null; }
        if (next && !next.classList.contains('is-bad')) next = null;
        if (plan) plan.remove();
        plan = next;
        if (plan) { box.insertAdjacentElement('beforebegin', plan); paintIcons(); }
    };
    onAccessChange(renderPlan);
    window.addEventListener('drillrig:vehicles-changed', renderPlan);

    const icSlot = (ic, cls) => {
        if (!has3d(ic)) return el('span', { class: `menu-tile-ic ${cls}` }, [icon(ic)]);
        const s = el('span', { class: 'menu-tile-ic is-3d' });
        s.innerHTML = svg3d(ic, 34);
        return s;
    };
    const tile = (ic, cls, title, sub, go) => {
        const onclick = () => { noteOpen(title); go(); }; // counted for the quick menu
        const t = el('button', { type: 'button', class: 'menu-tile', onclick }, [
            icSlot(ic, cls),
            el('span', { class: 'menu-tile-tx' }, [el('strong', { text: title }), el('small', { text: sub })])
        ]);
        t.side = { ic, cls, title, onclick };
        return t;
    };
    // Computer (≥ 1100 px): the same tiles as rows in the left side menu, DrillRig logo on top (owner, 22 Dec 2026).
    // Made from the tiles themselves, so both always show the same pages for the same person.
    const bar = document.querySelector('.bottom-nav.nav-v2');
    const side = el('div', { class: 'side-more', id: 'sideMore' });
    if (bar) {
        bar.prepend(el('img', { class: 'side-logo', src: 'drillrig_logo.webp', alt: 'DrillRig', width: '863', height: '214' }));
        bar.append(side);
    }
    const openTab = () => document.querySelector('.tab-panel.active')?.id;
    const IN_MENU = ['Company profile', 'Backup']; // pages inside the Menu tab: open the tab first
    const SIDE = { 'tab-customers': 'Customers', 'tab-rates': 'Rates & slabs' };
    const markSide = (tabId, name = SIDE[tabId]) => side.querySelectorAll('.side-item').forEach((b) => { // Agents is a page inside the Customers tab
        const on = Boolean(name) && b.dataset.side === name;
        b.classList.toggle('active', on);
        if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    const openPage = (s) => { if (IN_MENU.includes(s.title)) app.switchTab('tab-brand'); s.onclick(); if (s.title === 'Agents') markSide(openTab(), 'Agents'); };
    // The same pages for the quick menu bar: what this person may open now.
    let pages = [];
    app.menuPages = () => pages;
    const renderSide = (tiles) => {
        const was = pages.map((p) => p.title).join('|');
        pages = tiles.map(({ side: s }) => ({ title: s.title, ic: s.ic, open: () => openPage(s) }));
        if (pages.map((p) => p.title).join('|') !== was) window.dispatchEvent(new CustomEvent('drillrig:menu-pages'));
        side.replaceChildren(...tiles.filter((t) => t.side.title !== 'Expenses').map(({ side: s }) => el('button', { type: 'button', class: 'side-item', 'data-side': s.title,
            onclick: () => openPage(s) }, [icSlot(s.ic, s.cls), el('span', { text: s.title })])));
        markSide(openTab());
    };

    const render = () => {
        renderPlan();
        app.renderProfileHero?.(); // company name / logo may have changed
        const tiles = [];
        // An agent has no rig of its own: rig pages, work log and brokers stay out of the way (23 Dec 2026).
        const agent = isAgent(app);
        const money = app.openMoney && !agent ? moneyTileSub(app) : null; // the agent's profit is on Home
        if (money) tiles.push(tile('trending-up', 'is-green', 'Money', money, () => app.openMoney()));
        // Customers: out of the bottom bar into the Menu (owner pick A, 19 Dec 2026: Home took its place).
        if (!isViewer() || canSeeBills()) { const n = (app.customers || []).length; tiles.push(tile('users', 'is-blue', 'Customers', n ? `${n} customer${n === 1 ? '' : 's'} · dues, bores, call` : 'Your customers and their dues', () => app.switchTab('tab-customers'))); }
        // Bookings and Price on the phone (owner, 25 Dec 2026).
        if (seesBookings()) tiles.push(tile('booking', 'is-orange', 'Bookings', bookingsSub(app), () => openBookings(app)));
        if (canPrice()) tiles.push(tile('price', 'is-amber', 'Price', 'Tell the price on the phone', () => openPrice(app)));
        if (isOwnerOrLocal()) {
            const p = app.getActiveRateProfile?.();
            const end = slabLadderEnd(app.rates) || 0;
            tiles.push(tile('calculator', 'is-green', 'Rates & slabs', `${p?.name || 'Standard'}${end ? ` · to ${end.toLocaleString('en-IN')} ft` : ''}`, () => app.switchTab('tab-rates')));
        }
        if (showsHire(app)) tiles.push(tile('rig', 'is-orange', 'Rigs I hire', hireSub(app), () => openHires(app)));
        if (agentsAllowed() && app.openAgentsList && (!agent || getAgents().length)) {
            const agents = getAgents();
            const t = agents.length ? agentsTotals(agents, app.history || []) : null;
            const sub = !agents.length ? 'Brokers who bring bores' : t.weOwe > 0 ? `${agents.length} · we owe ${app.formatINR(t.weOwe)}` : `${agents.length} agent${agents.length === 1 ? '' : 's'} · commission`;
            tiles.push(tile('handshake', 'is-teal', 'Agents', sub, () => app.openAgentsList()));
        }
        // Dealers (22 Dec 2026): only after the first one is there, so a new user's Menu stays short.
        const shops = canDealers() ? dealersNow(app) : null;
        if (shops?.count) tiles.push(tile('store', 'is-orange', 'Dealers', dealersSub(app, shops), () => openDealers(app)));
        const team = document.getElementById('teamCard');
        if (team && !team.hidden) {
            tiles.push(tile('users', 'is-blue', 'Team', 'App users · rules', () => team.click()));
        }
        // The tile opens Team; the big card above it said the same thing twice (owner, 15 Dec 2026).
        if (team) team.classList.toggle('is-tiled', !team.hidden);
        // Staff and Expenses & cash (owner Q2-A, Q3-A, 16 Dec 2026).
        if (can('workers') && (!agent || readWorkers().length)) tiles.push(tile('hard-hat', 'is-blue', 'Staff', staffTileSub(), () => openStaff(app)));
        if (can('expenses')) tiles.push(tile('wallet', 'is-green', 'Expenses', myCashLine(app), () => openCash(app)));
        // Their own days and salary: a manager the owner connected, or a link opened on this phone (25 Dec 2026).
        if (hasMyWorkHere() && app.openMyWork) tiles.push(tile('calendar-check', 'is-green', 'My work', 'My days, salary and money', () => app.openMyWork()));
        // Work log (owner pick 4, 16 Dec 2026): every Final bill with its work details.
        if (FEATURES.workDetails && canWork() && !agent) {
            const n = workLogPending(app);
            tiles.push(tile('clipboard-list', 'is-amber', 'Work log', n ? `${n} bill${n === 1 ? ' needs' : 's need'} details` : 'Every bore · operator, hours, bit', () => openWorkLog(app)));
        }
        if (FEATURES.pipeStock && canSeeStock() && app.openStock) tiles.push(tile('stock', 'is-orange', 'Stock', stockTileSub(app), () => app.openStock()));
        if (canSeeVehicles() && app.openVehicles && !agent) {
            const n = readVehicles().filter((v) => v && !v.unit && !v.deleted).length;
            const rigs = unitRigs().length;
            tiles.push(tile('rig', 'is-orange', 'Rigs & vehicles', `${rigs} rig${rigs === 1 ? '' : 's'} · ${n ? `${n} vehicle${n === 1 ? '' : 's'}` : 'add your vehicles'}`, () => app.openVehicles()));
        }
        // Reports (owner, 23 Dec 2026): every list as Excel or PDF. After the first bill, so a new user's Menu stays short.
        if (app.openReports && canReports() && (app.history || []).length) tiles.push(tile('file-text', 'is-blue', 'Reports', 'Bills, expenses, dealers · Excel, PDF', () => app.openReports()));
        // My plan, Refer and earn (owner, 22 Dec 2026): how long it is valid, and money off for friends (rupees since 24 Dec 2026).
        if (getRole() === 'owner' && hasRigs() && app.openPlan) tiles.push(tile('star', 'is-amber', 'My plan', planTileSub(), () => app.openPlan()));
        if (canRefer() && app.openRefer) {
            loadRewards().catch(() => { /* no signal: the words without a number */ });
            const b = cachedRewards();
            tiles.push(tile('gift', 'is-purple', 'Refer and earn', b?.balance?.now ? `${inr(b.balance.now)} in My balance` : b?.rules ? `${inr(b.rules.you)} for each friend` : 'Money off for each friend', () => app.openRefer()));
        }
        if (prSupported() && prAllowed()) {
            const pr = (() => { try { return JSON.parse(localStorage.getItem(PR_KEY) || '{}'); } catch { return {}; } })();
            tiles.push(tile('bell', 'is-amber', 'Phone alerts', pr.on ? `On · daily at ${prHour(pr.hour ?? 8)}` : getRole() === 'owner' ? 'New bills, payments, reminders' : 'One message a day when due', () => app.openPhoneReminders?.()));
        }
        { const t = inviteTile(); if (t) tiles.push(tile('play-store', 'is-green', t[0], t[1], () => app.openPlayInvite?.())); }
        if (isOwnerOrLocal()) tiles.push(tile('building-2', 'is-purple', 'Company profile', 'Name, logo, UPI QR, bill no.', () => app.switchSettingsView?.('set-view-company')), tile('palette', 'is-purple', 'Bill look', lookText(app.brand), () => openBillLook(app)));
        if (can('bills') || isOwnerOrLocal()) tiles.push(tile('database-backup', 'is-amber', 'Backup', getAccess() ? 'Cloud on · download a file' : 'Download a file', () => app.switchSettingsView?.('set-view-vault')));
        tiles.push(tile('book-open', 'is-green', 'Help guide', 'Simple steps · search', () => app.openHelp?.()));
        box.hidden = !tiles.length;
        box.replaceChildren(...tiles);
        renderSide(tiles);
        // The tiles cover these two rows of the list below.
        const covered = { 'set-view-company': isOwnerOrLocal(), 'set-view-vault': can('bills') || isOwnerOrLocal() };
        for (const [view, hide] of Object.entries(covered)) {
            const row = nav.querySelector(`[data-view="${view}"]`);
            if (row) { if (hide) row.style.setProperty('display', 'none', 'important'); else row.style.removeProperty('display'); }
        }
        paintIcons();
    };
    app.renderMenuTiles = () => { try { render(); } catch { /* ignore */ } };
    // The Staff / Expenses lines change while their popups are open over the Menu.
    const onTab = () => { if (document.getElementById('tab-brand')?.classList.contains('active') && box.isConnected) { try { render(); } catch { /* ignore */ } } };
    for (const ev of ['attendance', 'workers', 'cash', 'rewards']) window.addEventListener(`drillrig:${ev}-changed`, onTab);
    window.addEventListener('drillrig:saved', (e) => { if (STAFF_KEYS.includes(e.detail?.key) || e.detail?.key === STORAGE_KEYS.history) onTab(); });
    window.addEventListener('drillrig:work-as', () => app.renderMenuTiles());
    { let mine = hasMyWorkHere(); window.addEventListener('drillrig:staff-app-changed', () => { if (mine !== hasMyWorkHere()) { mine = !mine; app.renderMenuTiles(); } }); }
    window.addEventListener('drillrig:dealers-changed', onTab);
    window.addEventListener('drillrig:bookings-changed', onTab);
    const orig = app.switchTab.bind(app);
    app.switchTab = (tabId, ...rest) => { const r = orig(tabId, ...rest); if (tabId === 'tab-brand') { try { render(); } catch { /* ignore */ } } markSide(tabId); return r; };
    render();
    onAccessChange(() => app.renderMenuTiles()); // the side menu is always on screen: another role or person, other pages
    // Office staff without "bills" never stay on New Bill.
    onAccessChange(() => {
        if (!can('bills') && document.getElementById('tab-bill')?.classList.contains('active')) {
            try { app.switchTab(canSeeBills() ? 'tab-history' : 'tab-brand', false, false); } catch { /* ignore */ }
        }
    });
    // Team card shows / hides with sign-in and access: redraw so the tile (not the card) is the one shown.
    const teamCard = document.getElementById('teamCard');
    if (teamCard) new MutationObserver(() => { try { render(); } catch { /* ignore */ } }).observe(teamCard, { attributes: true, attributeFilter: ['hidden'] });
}
