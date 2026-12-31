// Core of the app, auto-split from the original single-file app.js. Methods are mixed into BoreBillSaaSApp (see app/App.js).
import { onPageScroll, pageScrollTo, pageTop } from '../ui/pageScroll.js';
import { DEPTH_SLABS_DEFINITION } from '../config/constants.js';
import { STORAGE_KEYS, storage } from '../data/storage.js';
import { usableCards } from '../data/sanitize.js';
import { applyMixins } from './applyMixins.js';
import { step } from './safeStep.js';
import { StorageMixin } from './StorageMixin.js';
import { IosViewportMixin } from '../platform/IosViewportMixin.js';
import { BillFlowMixin } from '../features/bill/BillFlowMixin.js';
import { CalcMixin } from '../features/bill/CalcMixin.js';
import { FormatMixin } from '../ui/FormatMixin.js';
import { ReceiptMixin } from '../features/bill/ReceiptMixin.js';
import { NotesExtrasMixin } from '../features/bill/NotesExtrasMixin.js';
import { ExtraItemsMixin } from '../features/bill/ExtraItemsMixin.js';
import { PhoneMixin } from '../features/customers/PhoneMixin.js';
import { SitesMixin } from '../features/customers/SitesMixin.js';
import { CustomerRecordMixin } from '../features/customers/CustomerRecordMixin.js';
import { PaymentsMixin } from '../features/payments/PaymentsMixin.js';
import { BillDetailMixin } from '../features/history/BillDetailMixin.js';
import { BillSheetMixin } from '../features/history/BillSheetMixin.js';
import { RateWizardMixin } from '../features/rates/RateWizardMixin.js';
import { RatesHubMixin } from '../features/rates/RatesHubMixin.js';
import { CustomerLedgerMixin } from '../features/customers/CustomerLedgerMixin.js';
import { HeaderMixin } from '../ui/HeaderMixin.js';
import { BrandMixin } from '../features/settings/BrandMixin.js';
import { RatesMixin } from '../features/rates/RatesMixin.js';
import { ShareExportMixin } from '../features/share/ShareExportMixin.js';
import { HistoryMixin } from '../features/history/HistoryMixin.js';
import { ShellMixin } from '../ui/ShellMixin.js';
import { BackupMixin } from '../features/settings/BackupMixin.js';
import { ShellListeners } from '../ui/ShellListeners.js';
import { BillInputListeners } from '../features/bill/BillInputListeners.js';
import { CustomerListeners } from '../features/customers/CustomerListeners.js';
import { HistoryFilterListeners } from '../features/history/HistoryFilterListeners.js';
import { BillFieldBehaviorListeners } from '../features/bill/BillFieldBehaviorListeners.js';
import { CustomerFilterListeners } from '../features/customers/CustomerFilterListeners.js';
import { RateListeners } from '../features/rates/RateListeners.js';
import { SettingsListeners } from '../features/settings/SettingsListeners.js';
import { ShareListeners } from '../features/share/ShareListeners.js';
import { HistoryBackupListeners } from '../features/history/HistoryBackupListeners.js';
import { drawIcons } from '../ui/icon.js';

export class BoreBillSaaSApp {
    constructor() {
        this.lang = 'en';
        storage.setRaw(STORAGE_KEYS.lang, 'en');
        this.defaultCountryCode = this.initDefaultCountryCode();
        this.crmFilter = 'all'; // 'all' | 'due' | 'settled'
        this.historyDocFilter = 'INVOICE'; // 'INVOICE' | 'QUOTATION' (Always default to Bills!)
        this.historyPayFilter = 'all'; // 'all' | 'unpaid' | 'paid'
        this.historySort = 'newest'; // 'newest' | 'due' | 'oldest'
        this.historyDatePreset = 'all'; // 'all' | 'today' | 'yesterday' | '7d' | 'month' | 'custom'
        this.historyDateFrom = '';
        this.historyDateTo = '';

        this.defaultBrand = {
            companyName: 'Your Borewell Company',
            tagline: 'Borewell Drilling Services',
            phones: '',
            phoneCountryCode: '+91',
            address: '',
            website: '',
            gstNumber: '',
            upiId: '',
            upiName: '',
            billPrefix: '',
            nextBillSeq: 101,
            nextQuoteSeq: 101,
            termsNote: 'The final price can change with the soil, rock, depth and diesel price.', // English for new users, all states (owner, 31 Dec 2026); saved companies keep their own note
            finalBillTermsNote: 'Thank you !',
            casing1Name: '7" Casing Pipe',
            casing2Name: '10" Casing Pipe',
            theme: 'emerald',
            logoDataUrl: ''
        };

        this.defaultWaFormat = {
            companyHeader: true,
            address: true,
            gst: true,
            slabBreakup: true,
            pipes: true,
            extras: true,
            paymentDue: true,
            note: true,
            footerTerms: true,
            contact: true
        };
        this.waFormat = this.loadFromStorage(STORAGE_KEYS.waFormat, this.defaultWaFormat);

        this.defaultRates = {
            baseDrillingRate: 90,
            oldBoreRate: 40,
            pvc7Rate: 400,
            pvc10Rate: 700,
            boreBataRate: 2000,
            slabBufferFt: 5,
            gstPercentage: 18,
            slabRates: DEPTH_SLABS_DEFINITION.map(s => ({
                start: s.start,
                end: s.end,
                span: s.span,
                rangeStr: s.rangeStr,
                rate: s.defaultRate
            }))
        };

        this.brand = this.loadFromStorage(STORAGE_KEYS.brand, this.defaultBrand);
        if (this.brand.finalBillTermsNote === undefined) {
            this.brand.finalBillTermsNote = this.defaultBrand.finalBillTermsNote;
        }
        if (this.brand.casing1Name === undefined) {
            this.brand.casing1Name = this.defaultBrand.casing1Name;
        }
        if (this.brand.casing2Name === undefined) {
            this.brand.casing2Name = this.defaultBrand.casing2Name;
        }
        if (this.brand.website === undefined) {
            this.brand.website = '';
        }
        // Migrate old default "Thank you ! Makers Of Green India !" or Tamil wording to clean "Thank you !"
        const v52FooterMigrated = storage.getRaw(STORAGE_KEYS.v52FooterMigrated) === '1';
        if (
            /பாறை கடினம்|rock strata|எங்கள் நிறுவனத்தைத்|நன்றி/i.test(this.brand.finalBillTermsNote || '') ||
            (!v52FooterMigrated && (this.brand.finalBillTermsNote || '').trim() === 'Thank you ! Makers Of Green India !')
        ) {
            this.brand.finalBillTermsNote = 'Thank you !';
            this.saveToStorage(STORAGE_KEYS.brand, this.brand);
        }
        if (!v52FooterMigrated) {
            storage.setRaw(STORAGE_KEYS.v52FooterMigrated, '1');
        }
        this.rates = this.loadFromStorage(STORAGE_KEYS.rates, this.defaultRates);
        this.history = this.loadFromStorage(STORAGE_KEYS.history, []);
        this.customers = this.loadFromStorage(STORAGE_KEYS.customers, []);
        this.savedExtras = this.loadFromStorage(STORAGE_KEYS.savedExtras, []).filter((x) => x && typeof x === 'object');
        this.savedNotes = this.loadFromStorage(STORAGE_KEYS.savedNotes, []).filter((x) => typeof x === 'string');
        this.showAllInlineSlabs = false;

        const initialProfiles = [
            {
                id: 'rp_standard',
                name: 'Standard 6.5" Rate',
                isDefault: true,
                rates: JSON.parse(JSON.stringify(this.rates))
            },
            {
                id: 'rp_hardrock',
                name: 'Hard Rock Rate (₹100)',
                isDefault: false,
                rates: {
                    baseDrillingRate: 100,
                    oldBoreRate: 50,
                    pvc7Rate: 420,
                    pvc10Rate: 750,
                    boreBataRate: 2000,
                    slabBufferFt: 5,
                    gstPercentage: 18,
                    slabRates: DEPTH_SLABS_DEFINITION.map(s => ({
                        start: s.start,
                        end: s.end,
                        span: s.span,
                        rangeStr: s.rangeStr,
                        rate: 100 + s.inc
                    }))
                }
            }
        ];

        this.rateProfiles = this.loadFromStorage(STORAGE_KEYS.rateProfiles, initialProfiles);
        this.rateProfiles = usableCards(this.rateProfiles);
        if (this.rateProfiles.length === 0) {
            this.rateProfiles = initialProfiles;
        }
        if (!this.rateProfiles.some(p => p.isDefault)) {
            this.rateProfiles[0].isDefault = true;
        }

        const defaultProfile = this.getDefaultRateProfile();

        this.defaultSession = {
            drillingType: 'new',
            docType: 'INVOICE',
            boreDia: '6.5"',
            oldBoreDepth: 0,
            totalDepth: 0,
            baseDrillingRate: defaultProfile.rates.baseDrillingRate || 90,
            pvc7Length: 0,
            pvc7Mode: 'pipe',        // 'drill' = 7″ casing drilled, no pipe from stock (Phase 7)
            pvc7DrillRate: 0,        // that bill's drilling-only rate (0 = the company's)
            pvc10Length: 0,
            gstEnabled: false,
            collarCapCost: 0,
            transportSurveyCost: 0,
            customExtraLabel: '',
            customExtraAmount: 0,
            extraItems: [],
            paymentDiscount: 0,
            customNote: '',
            discountAmount: 0,
            advancePaidAmount: 0,
            custName: '',
            custPhone: '',
            custLocation: '',
            custGst: '',
            posCode: '',             // GST place of supply picked by hand ('' = the bore site's state)
            activeRateProfileId: defaultProfile.id,
            activeTab: 'tab-bill',
            currentWizardStep: 1
        };

        this.state = this.loadFromStorage(STORAGE_KEYS.lastSession, this.defaultSession);
        step('phones', () => this.migrateStoredPhonesWithCountryCode());
        // Always default to Final Bill ('INVOICE') view and GST OFF unless viewing a specific saved bill
        if (!this.state.loadedHistoryBillId) {
            this.state.docType = 'INVOICE';
            this.state.gstEnabled = false;
        } else if (this.state.docType !== 'QUOTATION') {
            this.state.docType = 'INVOICE';
        }
        this.activeRateProfileId = this.state.activeRateProfileId || defaultProfile.id;
        const activeProf = this.rateProfiles.find(p => p.id === this.activeRateProfileId) || defaultProfile;
        this.activeRateProfileId = activeProf.id;
        this.rates = JSON.parse(JSON.stringify(activeProf.rates));
        // Live rates remember which card they came from. That travels with them through
        // cloud sync, so every phone shows the right "Applied" card, and the Standard card
        // is never mistaken for untouched default settings (which sync refuses to upload).
        this.rates.profileId = activeProf.id;
        if (this.rates.boreBataRate === undefined || this.rates.boreBataRate === null) {
            this.rates.boreBataRate = 2000;
        }

        this.loadedHistoryBillId = this.state.loadedHistoryBillId || null;
        this.isSavedBillReadOnly = Boolean(this.state.isSavedBillReadOnly);
        this.isBillPreviewOpen = Boolean(this.loadedHistoryBillId && this.isSavedBillReadOnly);
        this.isBillSavedAndReadyToShare = Boolean(this.loadedHistoryBillId && this.isSavedBillReadOnly);
        this.currentWizardStep = Math.max(1, Math.min(2, parseInt(this.state.currentWizardStep, 10) || 1));
        this.wizCustFilter = 'RECENT'; // New bill opens on Recent customers (owner, 2 Dec 2026)
        this.lastResult = null;
        this.lockedKeyboardDockBottom = null;
        this.init();
    }

    refreshIcons() {
        if (!window.lucide || typeof window.lucide.createIcons !== 'function') return;
        if (this._iconRefreshScheduled) return;
        this._iconRefreshScheduled = true;
        requestAnimationFrame(() => {
            this._iconRefreshScheduled = false;
            drawIcons();
        });
    }

    init() {
        step('viewport', () => this.setupIosPwaViewportFix());
        step('session', () => this.restoreRememberedSessionUI());
        step('brand', () => this.applyBrandToUI());
        step('rate boxes', () => this.populateRateInputsUI(this.getActiveRateProfile()));
        step('slabs', () => this.renderMasterSlabsGrid());
        step('rate cards', () => this.renderRateProfilesUI());
        step('bills list', () => this.renderHistoryList());
        step('customer list', () => this.renderCustomerDirectory());
        this.setupEventListeners();
        step('language', () => this.applyLanguage(this.lang));

        // Restore exact Wizard Step or Saved Bill state where user left off
        // A saved bill that was only being looked at is not opened again on launch: the app starts clean.
        // (A saved bill being edited still comes back.)
        step('last bill', () => {
            const droppedSavedView = Boolean(this.loadedHistoryBillId && this.isSavedBillReadOnly);
            if (droppedSavedView) this.loadedHistoryBillId = null;
            if (this.loadedHistoryBillId && this.history.some(h => h.id === this.loadedHistoryBillId)) {
                this.loadBillFromHistory(this.loadedHistoryBillId, this.isSavedBillReadOnly, false);
            } else {
                this.loadedHistoryBillId = null;
                this.isSavedBillReadOnly = false;
                this.isBillPreviewOpen = false;
                this.isBillSavedAndReadyToShare = false;
                if (droppedSavedView) {
                    this.exitSavedBillMode(true); // its customer, depth and number must not stay in New Bill
                } else {
                    const restoredStep = Math.max(1, Math.min(2, parseInt(this.state.currentWizardStep, 10) || 1));
                    this.goToWizardStep(restoredStep, false);
                }
            }
        });

        // Always default to New Bill tab on app launch
        this.state.activeTab = 'tab-bill';
        step('first page', () => this.switchTab('tab-bill', false, false));
        step('top bar', () => { this.syncIosTopSafeBarColor(); this.syncTopHeaderWrapLock(); });
        step('new bill', () => this.calculateAndRender());
        step('sites', () => this.renderCustomerSiteSuggestions());
        step('saved extras', () => this.renderSavedExtrasUI());
        step('saved notes', () => this.renderSavedNotesUI());
        this.refreshIcons();

        // Launch splash: stays ~0.85s after the app is ready, then fades
        const splashEl = document.getElementById('appSplashScreen');
        if (splashEl) {
            setTimeout(() => {
                splashEl.classList.add('fade-out');
                setTimeout(() => {
                    try { splashEl.remove(); } catch (_) {}
                }, 400);
            }, 850);
        }

        // Restore exact scroll position where user left off
        const savedScrollY = parseInt(sessionStorage.getItem(STORAGE_KEYS.scrollY) || '0', 10);
        if (savedScrollY > 0) {
            setTimeout(() => {
                pageScrollTo({ top: savedScrollY, behavior: 'instant' });
                this.syncIosTopSafeBarColor();
                this.syncTopHeaderWrapLock();
            }, 40);
        }
        onPageScroll(() => {
            sessionStorage.setItem(STORAGE_KEYS.scrollY, String(pageTop()));
            this.syncIosTopSafeBarColor();
            this.syncTopHeaderWrapLock();
        });
        window.addEventListener('touchmove', () => {
            this.syncTopHeaderWrapLock();
        }, { passive: true });
        if (window.visualViewport) {
            window.visualViewport.addEventListener('scroll', () => {
                this.syncIosTopSafeBarColor();
                this.syncTopHeaderWrapLock();
            }, { passive: true });
            window.visualViewport.addEventListener('resize', () => {
                this.syncIosTopSafeBarColor();
                this.syncTopHeaderWrapLock();
            }, { passive: true });
        }
        document.addEventListener('focusin', () => {
            this.syncIosTopSafeBarColor();
            this.syncTopHeaderWrapLock();
            setTimeout(() => this.syncTopHeaderWrapLock(), 50);
            setTimeout(() => this.syncTopHeaderWrapLock(), 150);
            setTimeout(() => this.syncTopHeaderWrapLock(), 300);
        }, { passive: true });
        document.addEventListener('focusout', () => {
            setTimeout(() => {
                this.syncIosTopSafeBarColor();
                this.syncTopHeaderWrapLock();
            }, 60);
            setTimeout(() => {
                this.syncTopHeaderWrapLock();
            }, 200);
        }, { passive: true });
    }

    /* ==========================================================================
       AUTO-INCREMENT BILL / QUOTATION NUMBERING & SESSION STATE
       ========================================================================== */

    setupEventListeners() {
        for (const part of ['setupShellListeners', 'setupBillInputListeners', 'setupCustomerListeners', 'setupHistoryFilterListeners', 'setupBillFieldBehaviorListeners',
            'setupExtraItemsListeners', 'setupCustomerFilterListeners', 'setupBillDrawerAndRateListeners', 'setupRatesHub', 'setupSettingsListeners', 'setupShareListeners',
            'setupHistoryAndBackupListeners']) step(part, () => this[part]());
    }
}

applyMixins(BoreBillSaaSApp, [
    StorageMixin,
    IosViewportMixin,
    BillFlowMixin,
    CalcMixin,
    FormatMixin,
    ReceiptMixin,
    NotesExtrasMixin,
    ExtraItemsMixin,
    PhoneMixin,
    SitesMixin,
    CustomerRecordMixin,
    PaymentsMixin,
    BillDetailMixin,
    BillSheetMixin,
    RateWizardMixin,
    RatesHubMixin,
    CustomerLedgerMixin,
    HeaderMixin,
    BrandMixin,
    RatesMixin,
    ShareExportMixin,
    HistoryMixin,
    ShellMixin,
    BackupMixin,
    ShellListeners,
    BillInputListeners,
    CustomerListeners,
    HistoryFilterListeners,
    BillFieldBehaviorListeners,
    CustomerFilterListeners,
    RateListeners,
    SettingsListeners,
    ShareListeners,
    HistoryBackupListeners
]);
