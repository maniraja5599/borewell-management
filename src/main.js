// App entry point (bundled by Vite).
import './platform/oldPhones.js'; // first: commands an old Chrome does not know
import { initIosApp, inIosApp } from './platform/iosApp.js';
import './styles/app.css';
import './styles/ui-v3.css';
import './styles/popups-v2.css'; // bill + customer popups (after ui-v3 so its rules win)
import './styles/team-v2.css'; // Team, invitation cards, Your businesses
import './styles/team-rigs.css'; // worker colours, Team tiles
import './styles/expenses.css'; // Expenses page, Add expense
import './styles/refer-plan.css'; // Refer and earn, My plan, Home charts
import './styles/plan-bill.css'; // My plan as a bill, Add rig, Hide rig, My payments (28 Dec 2026)
import './styles/find-mail.css'; // Which mail did I use?
import './styles/install-popup.css'; // Put DrillRig on your phone
import './styles/ios-app.css'; // only the iPhone app from the App Store
import './styles/front-page.css'; // drillrig.in for a first-time visitor (25 Dec 2026)
import './styles/rates-v2.css'; // Rates page, rate popup, rate editor // new look; only applies with FEATURES.uiV3 (html.ui-v3)
import './styles/newbill-v4.css'; // New bill tab, approved 24 Nov 2026 (on top of ui-v3)
import './styles/bill-paper-v4.css'; // top total strip + the bill paper (also its image / PDF export)
import './styles/bill-paper-c.css'; // bill paper "C · bill-book" + preview popup (1 Dec 2026)
import './styles/bill-looks.css'; // the four designs of the bill (25 Dec 2026)
import './styles/newbill-fold.css'; // New bill: one section open at a time (25 Nov 2026)
import './styles/toast-v2.css'; // messages: dark pill + 3D icons (picked 1 Dec 2026)
import './styles/logo-cropper.css'; // logo crop sheet + same logo fit everywhere (2 Dec 2026)
import './styles/header-notice.css'; // top-bar notice: light pill drops in + shine (2 Dec 2026)
import './styles/bills-filter.css'; // Bills filter B: payment switch, date chips, sort (2 Dec 2026)
import './styles/bill-view.css'; // preview 1-B, saved bill 2-A, work details 3-A (2 Dec 2026)
import './styles/agents.css'; // agents / brokers: booking card on New Bill, agents list & account (4 Dec 2026)
import './styles/help-guide.css'; // Help guide + What's new (4 Dec 2026)
import './styles/onboarding-demo.css'; // first-time sample bill + welcome screens (4 Dec 2026)
import './styles/pnl.css'; // Profit & Loss (31 Dec 2026)
import './styles/sheets-phone.css'; // every popup = bottom sheet on phones, max 88% tall (5 Dec 2026)
import './styles/small-screens.css'; // narrow phones + large font/zoom (loaded last)
import './styles/newbill-customer.css'; // New Bill step 1: booking first, compact customers, search mode, Add Customer suggestions (7 Dec 2026)
import './styles/ui-dec7.css'; // messages at the bottom, 🗑 icons, Make Final Bill, form head actions (7 Dec 2026)
import './styles/buy.css';
import './styles/pay-entry.css'; // Record Payment + agent money: quick amounts, payment modes, remark (8 Dec 2026)
import './styles/units.css'; // rig units: vehicles & machines, set-up questions, Bills card (11 Dec 2026)
import './styles/work-steps.css';
import './styles/work-easy.css'; // Work log and the easier Work details (1 Jan 2027)
import './styles/work-report.css';
import './styles/gst-bills.css'; // Bills › GST tab + GST filing download (21 Dec 2026) // Work details page, Compressor page, the question before a new bill
import './styles/newbill-customer-v2.css'; // New Bill customer: list, search, picked card A, Save at the bottom (20 Dec 2026)
import './styles/newbill-drill-v2.css'; // New Bill Drilling & Casing: Depth / Rate, slab line, pipes, Re-Bore, keypad box (21 Dec 2026)
import './styles/play-invite.css'; // Play Store launch invite (22 Dec 2026)
import './styles/hire.css'; // rigs I hire, rig cost, what do you do (23 Dec 2026)
import './styles/ledger.css'; // staff account, dealers, who gave, purchase payment (22 Dec 2026)
import './styles/notif.css'; // Notifications page, Today's reminders (24 Dec 2026)
import './styles/support.css'; // Support, Write to us, My tickets (24 Dec 2026)
import './styles/home.css'; // Home page, Money first (28 Dec 2026)
import './styles/staff-app.css'; // staff: Give the app, Aadhaar, My work (25 Dec 2026)
import './styles/find.css'; // Find: one search for everything (25 Dec 2026)
import './styles/ask.css'; // Ask DrillRig with Chittu the bird (29 Dec 2026)
import './styles/ask-acts.css'; // the things beside Chittu while it looks (30 Dec 2026)
import './styles/bookings.css'; // Bookings, calendar, Price (25 Dec 2026)
import './styles/wish.css'; // the messages on top, one after the other (29 Dec 2026)
import './styles/bottom-bar.css'; // phone: white bar with a curve around New Bill, look E (29 Dec 2026)
import './styles/adjust.css'; // Adjust: the one popup to put a number right (29 Dec 2026)
import './styles/quick.css'; // quick menu bar and the wish line (23 Dec 2026)
import './styles/desktop.css'; // tablet: full bottom bar, desktop: left side menu (9 Dec 2026)
import './styles/notch.css'; // camera notch, home line, phone on its side (23 Dec 2026, loaded last)
import './styles/look.css'; // Look of the app: the page, Sunlight, less movement (1 Jan 2027)
import { initLook } from './ui/look.js';
initLook();
import { catchAnswer } from './cloud/googleBack.js';
catchAnswer(); // back from Google's page: the answer leaves the address before anything else looks at it
import { initPhoneScale } from './ui/phoneScale.js';
initPhoneScale();
import { initFitText } from './ui/fitText.js';
import { initDesktopKeys } from './ui/desktopKeys.js';
import { versionLabel, APP_BUILD_DATE } from './config/version.js';
import { BoreBillSaaSApp } from './app/App.js';
import { step } from './app/safeStep.js';
import { iconsWhenReady } from './ui/icon.js';
import { endSplash } from './ui/splash.js';
import { initPWAAndZoomLock } from './pwa/initPwa.js';
import { initUpdateNotice } from './pwa/updateNotice.js';
import { initAccountUI } from './features/account/accountUI.js';
import { initFirstBillGuide } from './features/onboarding/firstBillGuide.js';
import { initMenuTiles } from './features/settings/menuTiles.js';
import { initExpenses } from './features/cash/expensesPage.js';
import { initMessageTap } from './pwa/messageTap.js';
import { initIosPush } from './platform/iosPush.js';
import { initSupport } from './features/support/support.js';
import { initMyNumber } from './features/account/myNumber.js';
import { initProfileHero } from './features/account/profileHero.js';
import { initWhatsNew } from './features/help/helpGuide.js';
import { initWorkEntry } from './features/work/workEntry.js';
import { initWorkGate } from './features/work/workGate.js';
import { initBillPreviewPopup } from './features/bill/billPreviewPopup.js';
import { applyRoleClass, hasPaidPlan, onAccessChange } from './cloud/access.js';
import { initRigBar } from './features/team/rigBar.js';
import { watchRigs } from './features/team/rigFilter.js';
import { initTeamUI } from './features/team/teamUI.js';
import { captureJoinCode } from './features/team/joinLink.js';
import { captureRefCode, initReferralAutoApply } from './features/team/rewards.js';
import { initAnalytics, trackScreen } from './analytics.js';
import { initComingSoon } from './features/settings/comingSoon.js';
import { applyNavIcons3d, initNavDot } from './ui/navIcons3d.js';
import { svg3d, fill3dIcons } from './ui/icons3d.js';
import { initSuperAdmin } from './features/account/superAdmin.js';
import { initStockUI } from './features/stock/stockUI.js';
import { initAgents } from './features/agents/agentBill.js';
import { initBookings } from './features/bookings/initBookings.js';
import { initCustSuggest } from './features/customers/custSuggest.js';
import { initPlaceForm } from './features/customers/placeForm.js';
import { initAppFeel } from './platform/appFeel.js';
import { initCustSearchFocus } from './features/bill/custSearchFocus.js';
import { initUnsavedGuards } from './ui/unsavedGuard.js';
import { initScrollLock } from './ui/scrollLock.js';
import { placeToasts } from './ui/toastPlace.js';
import { initLiveBill } from './features/bill/liveBill.js';
import { initDeskBill } from './features/bill/deskBill.js';
import { initPreviewTag } from './features/bill/previewTag.js';
import { initTopBar } from './features/bill/topBar.js';
import { initReboreBox } from './features/bill/reboreBox.js';
import { initDrillPad } from './features/bill/drillPad.js';
import { initBoreSize } from './features/rates/boreSizeCard.js';
import { initRigCard } from './features/rates/rigCard.js';
import { initManyBores } from './features/bill/manyBores.js';
import { initRateSheet } from './features/bill/rateSheet.js';
import { initHammerLine } from './features/bill/hammerLine.js';
import { initRodStep } from './features/bill/rodStep.js';
import { initBrandLogo } from './ui/brandLogo.js';
import { initHireBill, openBillHire } from './features/hire/hireBill.js';
import { openHires } from './features/hire/hireUI.js';
import { initUnits, readVehicles } from './features/units/unitsUI.js';
import { initMoneyLine } from './features/money/moneyUI.js';
import { initPayReminder } from './features/pay/payUI.js';
import { initStockCard } from './features/stock/stockHub.js';
import { initRemindersBox } from './features/reminders/remindersBox.js';
import { initHeaderAlerts } from './features/reminders/headerAlerts.js';
import { initNotifPage } from './features/reminders/notifPage.js';
import { initApprovals } from './features/approvals/approvals.js';
import { initOpenReminders } from './features/reminders/openReminders.js';
import { initPlayInvite } from './features/onboarding/playInvite.js';
import { initRefer } from './features/team/referPage.js';
import { initAppLock } from './features/settings/appLock.js';
import { openPlan } from './features/team/planPage.js';
import { openAddRig } from './features/team/addRig.js';
import { initFinishBill } from './features/onboarding/finishBill.js';
import { initHome } from './features/home/homePage.js';
import { initQuickMenu } from './features/quick/quickMenu.js';
import { initFind } from './features/find/findPage.js';
import { initAsk } from './features/ask/askStart.js';
import { initToolLifeCard } from './features/tools/toolLifeCard.js';
import { initDieselCard } from './features/stock/dieselUI.js';
import { initMoved } from './features/units/movedSync.js';
import { initStorageCard } from './features/reminders/storageCard.js';
import { initUpiFixCard } from './features/settings/upiFixCard.js';
import { initPhoneReminders } from './features/reminders/phoneReminders.js';
import { initFirstBillCard } from './features/onboarding/firstBill.js';
import { initBeforeSave } from './features/bill/beforeSave.js';
import { initGstGate } from './features/bill/gstGate.js';
import { noteError, watchErrors } from './cloud/errorLog.js';
import { initAppHealth, openedIn } from './cloud/appHealth.js';
import { loadPaperTools } from './ui/paperTools.js';
import { initGstBills } from './features/gst/gstBillsUI.js';
import { initReports } from './features/reports/reportsUI.js';
import { initBackGuard } from './ui/backGuard.js';
import { initLegalLinks } from './ui/legalPage.js';
import { initStorage, setStorageErrorHandler, storage, storageMode } from './data/storage.js';
import { FEATURES } from './config/features.js';
import { initKbFit } from './ui/kbFit.js';
import { initNumPad } from './ui/numPad.js';
import { initMoneyBoxes } from './ui/moneyBox.js';
import { initTypeLimit } from './ui/typeLimit.js';
import { initPhonePaste } from './ui/phonePaste.js';
import { initDateGuard } from './ui/dateGuard.js';
import { initSignInGate, hasStoredSession, signInSkipped } from './features/account/signInGate.js';
import { sampleOn } from './features/account/sampleShop.js';
import { captureStaffCode, initMyWork, onlyMyWork, startMyWork } from './features/mywork/myWork.js';
import { initAttendRemind } from './features/workers/attendRemindUI.js';
import { initStaffAppStore } from './features/workers/staffAppStore.js';
import { initTestLogin } from './features/account/testLogin.js';
import { billFooterEnquiryLink, supportWhatsAppDisplay } from './config/plans.js';

try { initIosApp(); } catch { /* a browser */ } // the iPhone app from the App Store: before anything asks what this phone can do

if (FEATURES.uiV3) document.documentElement.classList.add('ui-v3');

// Test copy at drillrig.in/beta/ (built with VITE_CHANNEL=beta, see .github/workflows/deploy.yml):
// same bills and cloud as the live app, so it always shows an orange BETA tag.
if (import.meta.env.VITE_CHANNEL === 'beta') {
    document.documentElement.classList.add('is-beta');
    document.title = `BETA · ${document.title}`;
    const tag = document.createElement('div');
    tag.className = 'beta-tag';
    tag.textContent = 'BETA · test copy';
    tag.setAttribute('role', 'note');
    document.body.appendChild(tag);
}

watchErrors(); initAppHealth(); // before anything else starts: errors go to the super admin's "App errors" (23 Dec 2026)

// A slow phone needs seconds for everything below. In one go that is a frozen screen ("Screen was stuck for 8 seconds", 30 Dec
// 2026: opening the app did it). After 300 ms of work it takes a breath: the phone draws and answers, then it goes on.
// The splash screen stays on top until the end, so nothing can be tapped half ready. Fast phones never stop. (60 ms until
// 1 Jan 2027: a slow phone then drew twelve half-made pages nobody could see, a second in all.)
let breath = performance.now();
async function breathe() {
    if (performance.now() - breath > 300) await new Promise((go) => { setTimeout(go, 0); });
    breath = performance.now();
}

async function boot() {
    try {
        captureStaffCode(); // ?staff=CODE: a link to one staff person's own days and salary (25 Dec 2026)
        if (onlyMyWork(hasStoredSession() || signInSkipped() || sampleOn())) {
            initPWAAndZoomLock();
            step('initScrollLock', () => { initScrollLock(placeToasts); });
            step('initAppFeel', () => { initAppFeel(); });
            step('initBackGuard', () => { initBackGuard(); });
            step('initKbFit', () => { initKbFit(); });
            step('initDateGuard', () => { initDateGuard(); });
            step('initTypeLimit', () => { initTypeLimit(); });
            step('initMoneyBoxes', () => { initMoneyBoxes(); });
            step('initNumPad', () => { initNumPad(); });
            startMyWork();
            return;
        }
        // Bills, customers and stock come from IndexedDB; load them before the app draws anything.
        performance.mark?.('dr-boot'); await initStorage(); performance.mark?.('dr-data');
        // Read-only status for support and tests: where data lives and how many changes are not on disk yet.
        window.drillrigStorageStatus = () => ({ mode: storageMode(), pending: storage.pending() });
        initPWAAndZoomLock();
        applyRoleClass(); // staff role from the last sync, so the app looks right offline too
        window.boreBillApp = new BoreBillSaaSApp();
        iconsWhenReady(); performance.mark?.('dr-app');
        let toldAt = 0;
        setStorageErrorHandler((e, what) => {
            console.error('Save failed:', e);
            noteError(e, what === 'sync marks' ? 'sync marks' : 'save'); // "save": the super admin hears it at once (SQL 0069)
            const full = e?.name === 'QuotaExceededError';
            if (!full && what === 'sync marks') return; // no bill is lost: the next sync writes them again
            // One message a minute, not one for every save; "full" only when the phone says so.
            if (full || Date.now() - toldAt > 60000) {
                toldAt = Date.now();
                window.boreBillApp?.showToast(full ? '⚠️ Could not save to this phone — storage may be full. Download a backup now.'
                    : '⚠️ Not saved on this phone yet. Trying again. If this message comes back, close DrillRig and open it again.');
            }
            try { window.dispatchEvent(new CustomEvent('drillrig:storage-failed', { detail: { full } })); } catch { /* ignore */ } // Bills card (storageCard.js)
        });
        // "Made with DrillRig" line on the bill: opens WhatsApp to the DrillRig team. The plan is paid: no number, it opens our page (29 Dec 2026).
        const footerLink = document.getElementById('rcptDrillrigLink');
        const footerTo = () => {
            if (!footerLink) return;
            const paid = hasPaidPlan();
            footerLink.href = paid ? 'https://drillrig.in/' : billFooterEnquiryLink();
            footerLink.setAttribute('aria-label', paid ? 'Made with DrillRig.' : `Made with DrillRig. Want this billing app for your rig? Message DrillRig on WhatsApp, ${supportWhatsAppDisplay()}`);
        };
        footerTo(); onAccessChange(footerTo);
        const footerNum = document.getElementById('rcptDrillrigWaNum');
        if (footerNum) footerNum.textContent = supportWhatsAppDisplay();
        step('initMessageTap', () => { initMessageTap(window.boreBillApp); }); // first: it clears the way before the pages open (29 Dec 2026)
        await breathe();
        step('initRigBar', () => { initRigBar(window.boreBillApp); watchRigs(window.boreBillApp); });
        step('initStockUI', () => { if (FEATURES.pipeStock) initStockUI(window.boreBillApp); });
        step('initAgents', () => { if (FEATURES.agents) initAgents(window.boreBillApp); }); // agents / brokers: New Bill booking, Customers → Agents
        step('initBookings', () => { initBookings(window.boreBillApp); }); // bookings: the bill takes the customer, rig and advances from one
        step('initHireBill', () => { const a = window.boreBillApp; initHireBill(a); a.openHires = () => openHires(a); a.openBillHire = (id) => openBillHire(a, id); }); // agents who hire a rig: rig cost on a bill, their account (23 Dec 2026)
        step('initScrollLock', () => { initScrollLock(placeToasts); }); // popup open = the page behind it does not scroll (16 Dec 2026), a message goes into it (24 Dec 2026)
        step('initAppFeel', () => { initAppFeel(); }); // installed app: long press = no browser link menu / word selection
        step('initCustSuggest', () => { initCustSuggest(window.boreBillApp); }); // Add Customer: name / mobile / place suggestions
        step('initPlaceForm', () => { initPlaceForm(window.boreBillApp); }); // customer State + District, full address, GST number check (21 Dec 2026)
        step('initCustSearchFocus', () => { initCustSearchFocus(); }); // phones: customer search moves to the top while typing
        step('initUnsavedGuards', () => { initUnsavedGuards(window.boreBillApp); }); // customer / payment popups: "Save your changes?"
        step('initLiveBill', () => { initLiveBill(window.boreBillApp); }); // New Bill: bigger top bar + "Bill so far" bar (A + B)
        step('initDeskBill', () => { initDeskBill(window.boreBillApp); }); // computer: live bill on the right of New Bill (pick A, 9 Dec 2026)
        step('initPreviewTag', () => { initPreviewTag(window.boreBillApp); }); // tap the top bar = bill preview
        step('initLegalLinks', () => { initLegalLinks(); }); // Terms / Privacy open inside the app
        step('initBackGuard', () => { initBackGuard(); }); // phone back button closes the open sheet / pop-up, not the app (12 Dec 2026)
        await breathe();
        step('initUnits', () => { initUnits(window.boreBillApp); }); // rig units: Bills card "Add your rig's vehicles", Menu → Vehicles (11 Dec 2026)
        step('initReboreBox', () => { initReboreBox(window.boreBillApp); }); // Re-Bore section: ① old bore, ② go down to, how it is billed (11 Dec 2026, new look 21 Dec)
        step('initBrandLogo', () => { initBrandLogo(); }); // "DrillRig" shows as the logo everywhere (21 Dec 2026)
        step('initDrillPad', () => { initDrillPad(window.boreBillApp); }); // New Bill: tap a number = keypad box with − / +, Bill total now (21 Dec 2026)
        step('initRigCard', () => { initRigCard(window.boreBillApp); }); // each rig its own rate card (23 Dec 2026)
        step('initBoreSize', () => { initBoreSize(window.boreBillApp); }); // 4.75" bores: own rate card, 5" and 7" casing (23 Dec 2026)
        await breathe();
        step('initManyBores', () => { initManyBores(window.boreBillApp); }); // several bores on one bill
        step('initHammerLine', () => { initHammerLine(window.boreBillApp); }); // hammer feet on the bill: the line under Depth, and the switch in the card editor
        step('initRodStep', () => { initRodStep(window.boreBillApp); }); // "+1 rod" beside Depth: this company's rod length
        step('initRateSheet', () => { initRateSheet(window.boreBillApp); }); // small icon beside Rate: the rate card, with an example
        step('initTopBar', () => { initTopBar(window.boreBillApp); }); // top bar option B: total, advance / balance, steps (11 Dec 2026)
        step('captureJoinCode', () => { captureJoinCode(); }); // ?join=CODE from a WhatsApp invite link: used right after sign-in
        step('captureRefCode', () => { captureRefCode(); }); // ?ref=CODE from a referral link: saved for the new business after sign-in
        step('initAnalytics', () => { initAnalytics(); }); // live site only; no personal data (see src/analytics.js)
        {
            const app = window.boreBillApp;
            const orig = app.switchTab.bind(app);
            app.switchTab = (tabId, ...rest) => { const r = orig(tabId, ...rest); try { trackScreen(tabId); } catch { /* never break the app */ } return r; };
        }
        // App shortcuts (long-press the app icon): ?tab=bill | history | customers | rates | brand
        try {
            const url = new URL(window.location.href);
            const t = url.searchParams.get('tab');
            if (t && ['home', 'bill', 'history', 'customers', 'rates', 'brand'].includes(t)) {
                window.boreBillApp.switchTab(`tab-${t}`);
                url.searchParams.delete('tab');
                window.history.replaceState(null, '', url.pathname + url.search + url.hash);
            }
        } catch { /* ignore */ }
        await breathe();
        step('initAccountUI', () => { initAccountUI(window.boreBillApp); });
        step('initSignInGate', () => { initSignInGate(window.boreBillApp); }); // sign-in is required before using the app
        step('initTestLogin', () => { initTestLogin(window.boreBillApp); }); // local testing only (?test=1 on localhost / Wi-Fi address)
        step('initTeamUI', () => { initTeamUI(window.boreBillApp); });
        step('initRefer', () => { initRefer(window.boreBillApp); });
        step('initAppLock', () => { initAppLock(window.boreBillApp); });
        if (!inIosApp()) window.boreBillApp.openPlan = () => openPlan(window.boreBillApp, readVehicles);
        window.boreBillApp.openAddRig = (opts) => openAddRig(window.boreBillApp, opts);
        step('initReferralAutoApply', () => { initReferralAutoApply(window.boreBillApp); }); // owner of a new business that came through ?ref=: save the code once
        step('initMoneyLine', () => { initMoneyLine(window.boreBillApp); }); // Profit & Loss: Menu tile, Bills line, after a bill (sets app.openMoney)
        await breathe();
        step('initStockCard', () => { if (FEATURES.pipeStock) initStockCard(window.boreBillApp); }); // 3 Stock: Menu → Stock + Bills card when pipe is low (sets app.openStock)
        step('initPayReminder', () => { initPayReminder(window.boreBillApp); }); // 2 Charging: owner pays rigs by UPI (sets app.openPay); Bills card 15 days before the end
        step('initFirstBillCard', () => { initFirstBillCard(window.boreBillApp); }); // new users: "Your first bill · 1 minute" card + 4-box quick form (sets app.openQuickBill)
        step('initGstGate', () => { initGstGate(window.boreBillApp); }); // GST needs the business GSTIN first (21 Dec 2026)
        step('initGstBills', () => { initGstBills(window.boreBillApp); }); // Bills › GST tab + Download for GST filing
        step('initReports', () => { initReports(window.boreBillApp); }); // Menu › Reports: every list as Excel or PDF (sets app.openReports, app.openReport)
        await breathe();
        step('initBeforeSave', () => { initBeforeSave(window.boreBillApp); }); // New Bill: "Before you save" rows - Discount, Advance, GST, Note (21 Dec 2026)
        await breathe();
        step('initToolLifeCard', () => { initToolLifeCard(window.boreBillApp); }); // bit / hammer near the end of its life (feet from bills) — in the Reminders box
        step('initStorageCard', () => { initStorageCard(window.boreBillApp); }); // phone storage full / nearly full: in the Reminders box (→ 🔔, phone), says if the data is safe in the cloud
        step('initDieselCard', () => { initDieselCard(window.boreBillApp); }); // diesel per vehicle: a tank below its warn level — in the Reminders box (→ 🔔, phone)
        step('initMoved', () => { initMoved(window.boreBillApp); }); // staff, bits and vehicles that went to another rig: their totals go along
        step('initKbFit', () => { initKbFit(); }); // phone keyboard: keep open sheets on screen
        step('initDateGuard', () => { initDateGuard((t) => window.boreBillApp?.showToast?.(`⚠️ ${t}`)); }); // no day after today where it cannot be (24 Dec 2026)
        step('initTypeLimit', () => { initTypeLimit((t) => window.boreBillApp?.showToast(t)); }); // how much a box takes (29 Dec 2026)
        step('initMoneyBoxes', () => { initMoneyBoxes(); }); // commas while typing and the amount in words (30 Dec 2026)
        step('initNumPad', () => { initNumPad(); }); // our own number pad for every number box (23 Dec 2026)
        step('initPhonePaste', () => { initPhonePaste(window.boreBillApp); }); // a copied number: only the part after the country code (24 Dec 2026)
        await breathe();
        step('initWorkEntry', () => { if (FEATURES.workDetails) initWorkEntry(window.boreBillApp); }); // work details after a bill (owner): saved screen + Reminders card
        step('initWorkGate', () => { if (FEATURES.workDetails) initWorkGate(window.boreBillApp); }); // work details before the next bill (owner pick 3, 20 Dec 2026; Team on/off)
        step('initStaffAppStore', () => { initStaffAppStore(); }); // staff who see their own days and salary; "I came today" waiting for a yes (SQL 0061)
        step('initMyWork', () => { initMyWork(window.boreBillApp); }); // Menu > My work, or a staff link opened on a phone that is signed in
        step('initApprovals', () => { initApprovals(window.boreBillApp); }); // "Ask the owner": staff ask, the owner taps Allow (SQL 0038, 22 Dec 2026)
        step('initUpiFixCard', () => { initUpiFixCard(window.boreBillApp); }); // UPI ID is only a mobile number: "The UPI QR on your bill is missing" under To do (25 Dec 2026)
        step('initAttendRemind', () => { initAttendRemind(window.boreBillApp); }); // "Mark today's attendance" at the hour chosen in Staff (25 Dec 2026)
        await breathe();
        step('initRemindersBox', () => { initRemindersBox(); }); // the reminder cards in one list, most urgent first (shown on the Notifications page)
        step('initNotifPage', () => { initNotifPage(window.boreBillApp); }); // 🔔 Notifications page: Phone alerts row + the reminder cards (16 Dec 2026)
        step('initHeaderAlerts', () => { initHeaderAlerts(window.boreBillApp); }); // 🔔 button in the top bar + "🔔 N reminders" line on Bills + 📄 papers slide
        step('initFinishBill', () => { initFinishBill(window.boreBillApp); }); // customer added, no bill yet: "Finish Kumar's bill" once a day on open, before every other popup (23 Dec 2026)
        step('initOpenReminders', () => { initOpenReminders(window.boreBillApp); }); // "Today's reminders" popup once a day on open, after other popups, before What's new
        step('initPhoneReminders', () => { initPhoneReminders(window.boreBillApp); }); // 1d-2: one phone message a day from the server (SQL 0034, edge fn drillrig-push)
        step('initIosPush', () => { initIosPush(); }); // the iPhone app: Apple's own messages and a tap on them (1 Jan 2027)
        step('initPlayInvite', () => { initPlayInvite(window.boreBillApp); }); // "Help us launch on Play Store": asked once, only Android users with bills (SQL 0039, 22 Dec 2026)
        await breathe();
        step('initProfileHero', () => { initProfileHero(window.boreBillApp); }); // Menu: profile banner (logo + name) + chips: sync · free days · Plan: N rigs
        step('initSupport', () => { initSupport(window.boreBillApp); }); // Menu > Support: write to us, my tickets, WhatsApp, call (24 Dec 2026)
        step('initMyNumber', () => { initMyNumber(window.boreBillApp); }); // Menu card: my mobile number, right under the Gmail (so after the chips are placed)
        step('initExpenses', () => { initExpenses(window.boreBillApp); }); // Expenses in the bottom bar (sets app.openExpenses; 24 Dec 2026)
        step('initMenuTiles', () => { initMenuTiles(window.boreBillApp); }); // Menu: Rates, Team & rigs, Company profile, Backup tiles
        await breathe();
        step('initHome', () => { initHome(window.boreBillApp); }); // Home = Dashboard tab; the app opens here after the first bill (owner 19 Dec 2026)
        step('initQuickMenu', () => { initQuickMenu(window.boreBillApp); }); // bar of the pages used most, on Home; wishes from DrillRig above it (23 Dec 2026)
        step('initFind', () => { initFind(window.boreBillApp); }); // find any bill, person or thing: opens from Ask DrillRig, F and / (25 Dec 2026)
        step('initAsk', () => { initAsk(window.boreBillApp); }); // top right on every page: Chittu, ask in your own words (29 Dec 2026)
        step('initBillPreviewPopup', () => { initBillPreviewPopup(window.boreBillApp); }); // bill preview opens as a popup sheet
        // Simple 2x2 New Bill layout: no step-by-step folding wizard
        await breathe();
        step('initFirstBillGuide', () => { initFirstBillGuide(window.boreBillApp); }); // New Bill: "Make your first bill" checklist until the first bill
        step('initComingSoon', () => { initComingSoon(); }); // Settings: "Coming soon" tiles (Staff, Profit & Loss)
        step('applyNavIcons3d', () => { applyNavIcons3d(); initNavDot(); }); // bottom bar: 3D icons, the green dot
        { const m = document.querySelector('.bottom-nav .b-nav-item[data-tab="tab-brand"] .b-nav-icon'); if (m) { m.classList.add('is-3d'); m.innerHTML = svg3d('menu', 26); } }
        step('fill3dIcons', () => { fill3dIcons(); }); // Menu list + Rates list rows
        { const v = document.getElementById('appVersionChip'); if (v) { v.textContent = versionLabel(); if (APP_BUILD_DATE) v.title = `DrillRig ${versionLabel()} · built ${APP_BUILD_DATE}`; } }
        step('initFitText', () => { initFitText(); }); // shrink money amounts that would not fit (narrow / zoomed phones)
        step('initDesktopKeys', () => { initDesktopKeys(); }); // computer keyboard: N B C R M to switch, F to find, / to search
        await breathe();
        step('initSuperAdmin', () => { initSuperAdmin(); }); // admins only (checked on the server): Super admin card in Settings
        step('initUpdateNotice', () => { initUpdateNotice(window.boreBillApp); }); // a newer build is live: "Update ready" pill
        step('initWhatsNew', () => { initWhatsNew(window.boreBillApp); }); // after an update: "What's new" once; app.openHelp() = Help guide
        // Note: First-run profile onboarding is now handled seamlessly after Google Sign-in by maybeAskProfile (no duplicate banners)
    } catch (err) {
        console.error('DrillRig App Boot Error:', err);
        noteError(err, 'boot');
    } finally {
        loadPaperTools(); // picture and PDF maker: after the app, not before it
        openedIn(); // slower than 5 seconds: a line in "App errors"
        performance.mark?.('dr-ready'); endSplash();
    }
}

// Module scripts run after the HTML is parsed, so DOMContentLoaded may already have fired.
if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', boot);
} else {
    boot();
}

// Search boxes look 44 px tall but the input inside is a thin strip: a tap anywhere in the box
// focuses the search (audit 2026-11-22).
document.addEventListener('click', (e) => {
    const box = e.target?.closest?.('.search-input-box, .wiz-search-input-wrap');
    if (!box || e.target.closest('button, a, input, select')) return;
    box.querySelector('input')?.focus();
});
