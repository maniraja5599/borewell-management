// Menu: every page of the app as a small picture with its name, in six groups (owner pick A, 31 Dec 2026; menuGroups.js).
// A red number only where something waits. The live line of a page ("6 coming · 2 today") is read out by a screen reader.
// Computer: the work groups are rows in the side menu too.
import { sampleOn } from '../account/sampleShop.js';
import { isOwnerOrLocal, getAccess, getRole, can, canSeeBills, isViewer, onAccessChange, hasRigs } from '../../cloud/access.js';
import { paintIcons } from '../../ui/icon.js';
import { el } from '../../ui/sheet.js';
import { svg3d } from '../../ui/icons3d.js';
import { inGroups, SIDE_GROUPS } from './menuGroups.js';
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
import { lockLine } from './appLock.js';
import { openDeleteAccount } from '../account/deleteAccount.js';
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
import { bookingsSub, bookingsWaiting, seesBookings } from '../bookings/bookingStore.js';
import { openBookings } from '../bookings/bookingUI.js';
import { requests } from '../bookings/bookLink.js';
import { binSub, openRecycleBin } from '../bin/recycleBin.js';
import { ticketNews } from '../support/support.js';

export function initMenuTiles(app) {
    const box = document.getElementById('menuTiles');
    if (!box || !app) return;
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

    const pic = (ic, size) => { const n = el('span', { class: 'menu-tile-ic' }); n.innerHTML = svg3d(ic, size); return n; };
    const badge = (n) => (n > 0 ? [el('span', { class: 'menu-tile-n', 'aria-hidden': 'true', text: n > 99 ? '99+' : String(n) })] : []);
    /** One page. waits = how many things there need the person now; sub says it in words. */
    const page = (ic, title, sub, go, waits = 0) => ({ ic, title, sub, waits, onclick: () => { noteOpen(title); go(); } }); // counted for the quick menu
    const tile = (p) => el('button', { type: 'button', class: 'menu-tile', onclick: p.onclick }, [pic(p.ic, 38), el('strong', { text: p.title }), el('small', { text: p.sub }), ...badge(p.waits)]);
    // Computer (≥ 1100 px): the same tiles as rows in the left side menu, DrillRig logo on top (owner, 22 Dec 2026).
    // Made from the same pages, so both always show the same for the same person. Settings and help are behind Menu there.
    const bar = document.querySelector('.bottom-nav.nav-v2');
    const side = el('div', { class: 'side-more', id: 'sideMore' });
    if (bar) {
        bar.prepend(el('img', { class: 'side-logo', src: 'drillrig_logo.webp', alt: 'DrillRig', width: '863', height: '214' }));
        bar.append(side, el('span', { class: 'side-h is-menu', text: 'Settings and help' }));
    }
    const openTab = () => document.querySelector('.tab-panel.active')?.id;
    const IN_MENU = ['Company profile', 'Backup', 'WhatsApp bill', 'Colour theme']; // pages inside the Menu tab: open the tab first
    const SIDE = { 'tab-customers': 'Customers', 'tab-expenses': 'Expenses' };
    const markSide = (tabId, name = SIDE[tabId]) => side.querySelectorAll('.side-item').forEach((b) => { // Agents is a page inside the Customers tab
        const on = Boolean(name) && b.dataset.side === name;
        b.classList.toggle('active', on);
        if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    const openPage = (p) => { if (IN_MENU.includes(p.title)) app.switchTab('tab-brand'); p.onclick(); if (p.title === 'Agents') markSide(openTab(), 'Agents'); };
    // The same pages for the quick menu bar: what this person may open now.
    let pages = [];
    app.menuPages = () => pages;
    // Drawn only where somebody sees it: the tiles when the Menu opens, the side menu on a computer (1 Jan 2027: both were drawn
    // again and again while the app was opening, 0.3 seconds on a small phone).
    const wide = matchMedia('(min-width: 1100px)');
    wide.addEventListener?.('change', () => app.renderMenuTiles());
    const renderSide = (groups) => {
        const was = pages.map((p) => p.title).join('|');
        pages = groups.flatMap((g) => g.pages).map((p) => ({ title: p.title, ic: p.ic, open: () => openPage(p) }));
        if (pages.map((p) => p.title).join('|') !== was) window.dispatchEvent(new CustomEvent('drillrig:menu-pages'));
        if (wide.matches) side.replaceChildren(...groups.filter((g) => SIDE_GROUPS.includes(g.name)).flatMap((g) => [el('span', { class: 'side-h', text: g.name }),
            ...g.pages.map((p) => el('button', { type: 'button', class: 'side-item', 'data-side': p.title, onclick: () => openPage(p) }, [pic(p.ic, 26), el('span', { text: p.title }), ...badge(p.waits)]))]));
        markSide(openTab());
    };

    const render = () => {
        renderPlan();
        app.renderProfileHero?.(); // company name / logo may have changed
        const list = [];
        // An agent has no rig of its own: rig pages, work log and brokers stay out of the way (23 Dec 2026).
        const agent = isAgent(app);
        const money = app.openMoney && !agent ? moneyTileSub(app) : null; // the agent's profit is on Home
        if (money) list.push(page('trending-up', 'Profit & Loss', money, () => app.openMoney()));
        // Customers: out of the bottom bar into the Menu (owner pick A, 19 Dec 2026: Home took its place).
        if (!isViewer() || canSeeBills()) { const n = (app.customers || []).length; list.push(page('users', 'Customers', n ? `${n} customer${n === 1 ? '' : 's'} · dues, bores, call` : 'Your customers and their dues', () => app.switchTab('tab-customers'))); }
        // Bookings and Price on the phone (owner, 25 Dec 2026).
        if (seesBookings()) list.push(page('booking', 'Bookings', `${bookingsSub(app)}${requests().length ? ` · ${requests().length} new request${requests().length === 1 ? '' : 's'}` : ''}`, () => openBookings(app), bookingsWaiting(app) + requests().length));
        if (isOwnerOrLocal()) {
            const p = app.getActiveRateProfile?.();
            const end = slabLadderEnd(app.rates) || 0;
            list.push(page('calculator', 'Rates & slabs', `${p?.name || 'Standard'}${end ? ` · to ${end.toLocaleString('en-IN')} ft` : ''}`, () => app.switchTab('tab-rates')));
        }
        if (showsHire(app)) list.push(page('rig', 'Rigs I hire', hireSub(app), () => openHires(app)));
        if (agentsAllowed() && app.openAgentsList && (!agent || getAgents().length)) {
            const agents = getAgents();
            const t = agents.length ? agentsTotals(agents, app.history || []) : null;
            const sub = !agents.length ? 'Brokers who bring bores' : t.weOwe > 0 ? `${agents.length} · we owe ${app.formatINR(t.weOwe)}` : `${agents.length} agent${agents.length === 1 ? '' : 's'} · commission`;
            list.push(page('handshake', 'Agents', sub, () => app.openAgentsList()));
        }
        // Dealers (22 Dec 2026): only after the first one is there, so a new user's Menu stays short.
        const shops = canDealers() ? dealersNow(app) : null;
        if (shops?.count) list.push(page('store', 'Dealers', dealersSub(app, shops), () => openDealers(app)));
        const team = document.getElementById('teamCard');
        if (team && !team.hidden) {
            list.push(page('phone-user', 'Team', 'App users · rules', () => team.click()));
        }
        // The tile opens Team; the big card above it said the same thing twice (owner, 15 Dec 2026).
        if (team) team.classList.toggle('is-tiled', !team.hidden);
        // Staff and Expenses & cash (owner Q2-A, Q3-A, 16 Dec 2026).
        if (can('workers') && (!agent || readWorkers().length)) list.push(page('hard-hat', 'Staff', staffTileSub(), () => openStaff(app)));
        if (can('expenses')) list.push(page('wallet', 'Expenses', myCashLine(app), () => openCash(app)));
        // Their own days and salary: a manager the owner connected, or a link opened on this phone (25 Dec 2026).
        if (hasMyWorkHere() && app.openMyWork) list.push(page('calendar-check', 'My work', 'My days, salary and money', () => app.openMyWork()));
        // Work log (owner pick 4, 16 Dec 2026): every Final bill with its work details.
        if (FEATURES.workDetails && canWork() && !agent) {
            const n = workLogPending(app);
            list.push(page('clipboard-list', 'Work log', n ? `${n} bill${n === 1 ? ' needs' : 's need'} details` : 'Every bore · operator, hours, bit', () => openWorkLog(app), n));
        }
        if (FEATURES.pipeStock && canSeeStock() && app.openStock) list.push(page('stock', 'Stock', stockTileSub(app), () => app.openStock()));
        if (canSeeVehicles() && app.openVehicles && !agent) {
            const n = readVehicles().filter((v) => v && !v.unit && !v.deleted).length;
            const rigs = unitRigs().length;
            list.push(page('rig', 'Rigs & vehicles', `${rigs} rig${rigs === 1 ? '' : 's'} · ${n ? `${n} vehicle${n === 1 ? '' : 's'}` : 'add your vehicles'}`, () => app.openVehicles()));
        }
        // Reports (owner, 23 Dec 2026): every list as Excel or PDF. After the first bill, so a new user's Menu stays short.
        if (app.openReports && canReports() && (app.history || []).length) list.push(page('file-text', 'Reports', 'Bills, expenses, dealers · Excel, PDF', () => app.openReports()));
        // My plan, Refer and earn (owner, 22 Dec 2026): how long it is valid, and money off for friends (rupees since 24 Dec 2026).
        if (getRole() === 'owner' && hasRigs() && app.openPlan) list.push(page('plan', 'My plan', planTileSub(), () => app.openPlan()));
        if (canRefer() && app.openRefer) {
            loadRewards().catch(() => { /* no signal: the words without a number */ });
            const b = cachedRewards();
            list.push(page('gift', 'Refer and earn', b?.balance?.now ? `${inr(b.balance.now)} in My balance` : b?.rules ? `${inr(b.rules.you)} for each friend` : 'Money off for each friend', () => app.openRefer()));
        }
        if (prSupported() && prAllowed()) {
            const pr = (() => { try { return JSON.parse(localStorage.getItem(PR_KEY) || '{}'); } catch { return {}; } })();
            list.push(page('bell', 'Phone alerts', pr.on ? `On · daily at ${prHour(pr.hour ?? 8)}` : getRole() === 'owner' ? 'New bills, payments, reminders' : 'One message a day when due', () => app.openPhoneReminders?.()));
        }
        { const t = inviteTile(); if (t) list.push(page('play-store', t[0], t[1], () => app.openPlayInvite?.())); }
        if (isOwnerOrLocal()) list.push(page('building-2', 'Company profile', 'Name, logo, UPI QR, bill no.', () => app.switchSettingsView?.('set-view-company')), page('bill-look', 'Bill look', lookText(app.brand), () => openBillLook(app)));
        if (isOwnerOrLocal()) list.push(page('database-backup', 'Backup', getAccess() ? 'Cloud on · download a file' : 'Download a file', () => app.switchSettingsView?.('set-view-vault')));
        // They were four rows under the tiles until 31 Dec 2026.
        if (isOwnerOrLocal()) list.push(page('whatsapp', 'WhatsApp bill', 'What the WhatsApp message shows', () => app.switchSettingsView?.('set-view-whatsapp')),
            page('palette', 'Colour theme', (document.getElementById('activeThemeBadgeLabel')?.textContent || '').replace(/^Active:\s*/, '').trim() || 'Colours of the app', () => app.switchSettingsView?.('set-view-theme')));
        if (!isViewer()) {
            const news = ticketNews();
            list.push(page('trash-2', 'Recycle bin', binSub(), () => openRecycleBin(app)), page('headphones', 'Support', news ? 'We answered you. Tap to read.' : 'Write to us, WhatsApp or call', () => app.openSupport?.(), news));
        }
        list.push(page('book-open', 'Help guide', 'Simple steps · search', () => app.openHelp?.()));
        if (app.openAppLock) list.push(page('shield', 'App lock', lockLine(), () => app.openAppLock()));
        const groups = inGroups(list);
        const open = openTab() === 'tab-brand';
        if (open) box.replaceChildren(...groups.map((g) => el('section', { class: 'menu-group', 'aria-label': g.name }, [el('h2', { text: g.name }), el('div', { class: 'menu-grid' }, g.pages.map(tile))])));
        // last and quiet: the App Store and Play Store want it inside the app
        if (open && getAccess()?.userId && !sampleOn()) box.append(el('button', { type: 'button', class: 'menu-delete', id: 'menuDeleteAccount', text: 'Delete my account', onclick: () => openDeleteAccount(app) }));
        renderSide(groups);
        paintIcons();
    };
    app.renderMenuTiles = () => { try { render(); } catch { /* ignore */ } };
    // The Staff / Expenses lines change while their popups are open over the Menu.
    const onTab = () => { if (document.getElementById('tab-brand')?.classList.contains('active') && box.isConnected) { try { render(); } catch { /* ignore */ } } };
    // The side menu of a computer shows the red numbers on every page: once, a moment after the last change.
    let soon = 0;
    const numbers = () => { onTab(); if (wide.matches) { clearTimeout(soon); soon = setTimeout(() => app.renderMenuTiles(), 300); } };
    for (const ev of ['attendance', 'workers', 'cash', 'rewards']) window.addEventListener(`drillrig:${ev}-changed`, onTab);
    window.addEventListener('drillrig:ticket-news', () => app.renderMenuTiles()); // seldom
    window.addEventListener('drillrig:saved', (e) => { if (STAFF_KEYS.includes(e.detail?.key) || e.detail?.key === STORAGE_KEYS.history) numbers(); });
    window.addEventListener('drillrig:work-as', () => app.renderMenuTiles());
    { let mine = hasMyWorkHere(); window.addEventListener('drillrig:staff-app-changed', () => { if (mine !== hasMyWorkHere()) { mine = !mine; app.renderMenuTiles(); } }); }
    window.addEventListener('drillrig:dealers-changed', onTab);
    for (const ev of ['drillrig:pnl', 'drillrig:pnl-fixed']) window.addEventListener(ev, onTab); // the profit under Profit & Loss
    window.addEventListener('drillrig:bookings-changed', () => numbers());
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
