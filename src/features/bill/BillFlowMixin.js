// Auto-split from the original single-file app.js. Methods are mixed into BoreBillSaaSApp (see app/App.js).
import { typedBores, boreHasWork, cleanBore } from '../../core/bores.js';
import { PVC5_RATE, SMALL_DIA } from '../../core/boreSize.js';
import { pageScrollTo } from '../../ui/pageScroll.js';
import { STORAGE_KEYS } from '../../data/storage.js';
import { getCurrentRig, rigPrefix, billOnCurrentRig, formatDocNo, docNoRegex } from '../../cloud/access.js';

export class BillFlowMixin {
    ensureCustomerSelectedForBill() {
        const cName = (document.getElementById('custName')?.value || this.state.custName || '').trim();
        if (cName) return true;

        // Stay right where the user is ("entha place la vittamo angaye iruka num") while highlighting Customer step!
        const step1Btn = document.getElementById('wizStepBtn1');
        if (step1Btn) {
            step1Btn.classList.remove('cust-required-shake');
            void step1Btn.offsetWidth;
            step1Btn.classList.add('cust-required-shake');
            setTimeout(() => step1Btn.classList.remove('cust-required-shake'), 1200);
        }
        const custCard = document.getElementById('customerCard');
        if (custCard && this.currentWizardStep === 1) {
            const pickerPanel = document.getElementById('quickCustPickerPanel');
            if (pickerPanel) pickerPanel.style.display = 'block';
            custCard.classList.remove('cust-required-shake');
            void custCard.offsetWidth;
            custCard.classList.add('cust-required-shake');
            setTimeout(() => custCard.classList.remove('cust-required-shake'), 1200);
            document.getElementById('quickCustSearchInput')?.focus();
        }
        this.showToast('⚠️ Please select or enter Customer details before saving the bill.');
        return false;
    }

    syncProgressiveBillSections(res = this.lastResult) {
        // Old extra-charge boxes (custom / collar / transport) only show when this bill uses them.
        const legacyAmt = (id) => parseFloat(document.getElementById(id)?.value) || 0;
        document.getElementById('extraChargesDrawer')?.classList.toggle('has-legacy-extras',
            legacyAmt('customExtraAmount') > 0 || legacyAmt('collarCapCost') > 0 || legacyAmt('transportSurveyCost') > 0);
        const cName = (document.getElementById('custName')?.value || this.state.custName || '').trim();
        const cLoc = (document.getElementById('custLocation')?.value || this.state.custLocation || '').trim();
        const hasCustomer = Boolean(cName);
        // A bill in the agent's name ("X's customer") may have no site yet: it must still reach
        // Preview & Save (8 Dec 2026: the steps after Drilling did not show for it).
        const siteOptional = Boolean(this.state?.agentBooking?.noName);
        const hasServiceSite = hasCustomer && (Boolean(cLoc) || siteOptional);
        const rawDepth = res ? res.totalDepth : (parseInt(document.getElementById('totalDepth')?.value, 10) || this.state.totalDepth || 0);
        const hasDrillingDepth = hasServiceSite && (Number(rawDepth) > 0);
        const isReadOnlySaved = Boolean(this.loadedHistoryBillId && this.isSavedBillReadOnly);
        const isEditingSaved = Boolean(this.loadedHistoryBillId && !this.isSavedBillReadOnly);

        const drillSection = document.getElementById('progDrillingSection');
        const rateBataWrap = document.getElementById('drillingRateBataWrap');
        const casingSection = document.getElementById('progCasingSection');
        const proceedPreviewBar = document.getElementById('proceedToPreviewBar');
        const previewBtnTxt = document.getElementById('openBillPreviewBtnText');
        const previewBtnTotal = document.getElementById('previewBtnLiveTotal');
        const receiptWrap = document.getElementById('billReceiptPreviewWrapper');
        const previewTopBar = document.getElementById('previewStageTopBar');
        const previewStatusBadge = document.getElementById('previewStageStatusBadge');
        const previewStatusSub = document.getElementById('previewStageStatusSub');
        const actionStage = document.getElementById('billPreviewActionStage');
        const preSaveBox = document.getElementById('preSavePreviewActions');
        const postSaveBox = document.getElementById('postSaveShareContainer');
        const exportGrid = document.getElementById('billExportActionsGrid');

        // 1. Show Drilling & Casing sections only after Customer is picked
        const showDrillAndCasing = hasCustomer || hasServiceSite || isEditingSaved;
        if (drillSection) {
            drillSection.style.display = showDrillAndCasing ? 'block' : 'none';
        }
        if (rateBataWrap) {
            rateBataWrap.style.display = showDrillAndCasing ? 'flex' : 'none';
        }

        // 2. PVC Casing Pipes & extras open alongside Drilling once Customer is picked
        if (casingSection) {
            casingSection.style.display = showDrillAndCasing ? 'block' : 'none';
        }
        if (previewBtnTxt) {
            if (this.loadedHistoryBillId && !this.isBillSavedAndReadyToShare) {
                previewBtnTxt.textContent = 'Preview & Update Bill';
            } else if (this.isBillSavedAndReadyToShare) {
                previewBtnTxt.textContent = 'View Saved Bill & Share';
            } else {
                previewBtnTxt.textContent = 'Preview & Save Bill';
            }
        }
        // One amount on the button (owner, 21 Dec 2026): the net amount - after discount and advance -
        // no separate "Balance" tag. Without discount / advance it is the bill total.
        if (previewBtnTotal && res) {
            previewBtnTotal.textContent = this.formatINR(Math.max(0, Number(res.balancePayable) || 0));
        }
        const previewBtnBal = document.getElementById('previewBtnBalanceDue');
        if (previewBtnBal) previewBtnBal.style.display = 'none';

        // 3. Official Bill Receipt Preview & Save/Share Stage:
        // Shown ONLY when user taps "Preview & Save Bill" (or when viewing a Saved Bill from History)
        if (!hasDrillingDepth && !isEditingSaved && !isReadOnlySaved) {
            this.isBillPreviewOpen = false;
            this.isBillSavedAndReadyToShare = false;
        }

        const showPreview = isReadOnlySaved || ((hasDrillingDepth || isEditingSaved) && this.isBillPreviewOpen);
        if (proceedPreviewBar) {
            proceedPreviewBar.style.display = ((hasDrillingDepth || isEditingSaved) && !showPreview) ? 'block' : 'none';
        }
        if (receiptWrap) {
            receiptWrap.style.display = showPreview ? 'block' : 'none';
        }
        if (actionStage) {
            actionStage.style.display = showPreview ? 'block' : 'none';
        }

        const isSavedReady = isReadOnlySaved || this.isBillSavedAndReadyToShare;
        if (previewTopBar) {
            previewTopBar.style.display = isReadOnlySaved ? 'none' : 'flex';
        }
        if (previewStatusBadge && previewStatusSub) {
            if (isSavedReady) {
                previewStatusBadge.textContent = 'Saved · ready to share';
                previewStatusSub.textContent = 'Use WhatsApp, Image or PDF buttons below to share';
            } else {
                previewStatusBadge.textContent = 'Bill preview';
                previewStatusSub.textContent = 'Check all bill details below, then tap Save Bill';
            }
        }
        if (preSaveBox) {
            preSaveBox.style.display = isSavedReady ? 'none' : 'grid';
        }
        if (postSaveBox) {
            postSaveBox.style.display = isSavedReady ? 'flex' : 'none';
            const savedBanner = postSaveBox.querySelector('.pss-saved-banner');
            if (savedBanner) {
                savedBanner.style.display = isReadOnlySaved ? 'none' : 'flex';
            }
        }
        if (exportGrid) {
            exportGrid.style.display = isSavedReady ? 'grid' : 'none';
        }
    }

    jumpToNextBillField() {
        const hasCust = Boolean(
            (document.getElementById('custName')?.value || '').trim() ||
            (document.getElementById('custPhone')?.value || '').trim()
        );
        if (!hasCust) {
            const panel = document.getElementById('quickCustPickerPanel');
            if (panel) panel.style.display = 'block';
            document.getElementById('quickCustSearchInput')?.focus();
            return;
        }

        const activeEl = document.activeElement;
        const depthEl = document.getElementById('totalDepth');
        const baseRateEl = document.getElementById('baseDrillingRate');
        const pvc7El = document.getElementById('pvc7Length');
        const pvc10El = document.getElementById('pvc10Length');
        const previewBtn = document.getElementById('openBillPreviewBtn');

        let nextEl = null;

        // Sequence requested by user:
        // Customer selected -> Drilling Feet (#totalDepth) -> Drilling Rate (#baseDrillingRate) -> 7" PVC (#pvc7Length) -> 10" PVC (#pvc10Length) -> Preview
        if (activeEl === depthEl || activeEl?.id === 'oldBoreDepth') {
            nextEl = baseRateEl;
        } else if (activeEl === baseRateEl || activeEl?.id === 'oldBoreRateInput' || activeEl?.id === 'billBoreBataInput') {
            nextEl = pvc7El;
        } else if (activeEl === pvc7El || activeEl?.id === 'pvc7RateInput') {
            nextEl = pvc10El;
        } else if (activeEl === pvc10El || activeEl?.id === 'pvc10RateInput') {
            nextEl = previewBtn;
        } else if (activeEl === previewBtn) {
            previewBtn?.click();
            return;
        } else {
            // Focus is outside (e.g. site, or button tapped directly)
            const depthVal = (depthEl?.value || '').trim();
            const pvc7Val = (pvc7El?.value || '').trim();
            const pvc10Val = (pvc10El?.value || '').trim();
            if (!depthVal) {
                nextEl = depthEl;
            } else if (!baseRateEl?.value) {
                nextEl = baseRateEl;
            } else if (!pvc7Val) {
                nextEl = pvc7El;
            } else if (!pvc10Val) {
                nextEl = pvc10El;
            } else {
                nextEl = previewBtn;
            }
        }

        if (nextEl) {
            if (nextEl === previewBtn) {
                nextEl.click();
            } else {
                const drillSec = document.getElementById('progDrillingSection');
                const rateWrap = document.getElementById('drillingRateBataWrap');
                if (nextEl === depthEl || nextEl === baseRateEl) {
                    if (drillSec) drillSec.style.display = 'block';
                    if (rateWrap) rateWrap.style.display = 'flex';
                }
                const casingSec = document.getElementById('progCasingSection');
                if (nextEl === pvc7El || nextEl === pvc10El) {
                    if (casingSec) casingSec.style.display = 'block';
                }
                nextEl.focus();
                if (typeof nextEl.select === 'function' && nextEl.tagName === 'INPUT' && nextEl.type !== 'date') {
                    setTimeout(() => {
                        try { nextEl.select(); } catch (_) {}
                    }, 25);
                }
                const r = nextEl.getBoundingClientRect();
                const vHeight = window.visualViewport ? window.visualViewport.height : window.innerHeight;
                if (r.top < 120 || r.bottom > vHeight - 20) {
                    nextEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                }
                const wrap = nextEl.closest('.simple-big-input-wrap') || nextEl.closest('.srbb-input-box') || nextEl.closest('.casing-box') || nextEl;
                this.triggerOneShotPulse(wrap, 'sticky-val-pop');
            }
        }
    }

    updateQuickTabJumpLabel(activeEl = document.activeElement) {
        // Quick Next button removed per user request
    }

    updateQuickTabJumpPosition() {
        // Quick Next button removed per user request
    }

    goToWizardStep(step = 1, scroll = false) {
        this.currentWizardStep = 1;
        this.state.currentWizardStep = 1;

        const panel1 = document.getElementById('wizStepPanel1');
        if (panel1) {
            panel1.style.display = 'block';
        }

        this.renderQuickCustomerPicker(document.getElementById('quickCustSearchInput')?.value || '');
        this.syncProgressiveBillSections();
        this.persistCurrentSession();

        if (scroll) {
            pageScrollTo({ top: 0, behavior: 'smooth' });
        }
    }

    /** Has the user started filling the current bill (customer, depth, pipes or extras)? */
    isBillFormInProgress() {
        const s = this.state || {};
        const n = (v) => Number(v) > 0;
        return Boolean(String(s.custName || '').trim())
            || n(s.totalDepth) || n(s.oldBoreDepth) || n(s.pvc5Length) || n(s.pvc7Length) || n(s.pvc10Length) || typedBores(s).some(boreHasWork)
            || n(s.collarCapCost) || n(s.transportSurveyCost) || n(s.customExtraAmount)
            || (Array.isArray(s.extraItems) && s.extraItems.some((it) => String(it?.name || '').trim() || n(it?.rate)))
            || n(s.discountAmount) || n(s.advancePaidAmount);
    }

    /** Bill figures typed on the form (depth, pipes, items, money), not counting the customer. */
    hasBillFiguresTyped() {
        const s = this.state || {};
        const n = (v) => Number(v) > 0;
        return n(s.totalDepth) || n(s.oldBoreDepth) || n(s.pvc5Length) || n(s.pvc7Length) || n(s.pvc10Length) || typedBores(s).some(boreHasWork)
            || n(s.collarCapCost) || n(s.transportSurveyCost) || n(s.customExtraAmount)
            || (Array.isArray(s.extraItems) && s.extraItems.some((it) => String(it?.name || '').trim() || n(it?.rate)))
            || n(s.discountAmount) || n(s.advancePaidAmount);
    }

    /**
     * The one way into a new bill, from anywhere (owner, 2 Dec 2026: "enga poitu new bill create
     * pannalum, ipo use pantra new bill page than varanum, duplicate aguthu").
     * - A saved bill is open on the form: it is closed and a clean bill starts (its figures never
     *   carry into the new one, which is how copies of old bills were being saved).
     * - A new bill is being typed: it stays. With a customer: the customer is set when the form has no
     *   figures yet, or it is the same customer; a bill already typed for someone else is never
     *   switched to another customer, the owner is told instead.
     * - fresh: true (the "New bill" buttons): always a clean bill.
     */
    startNewBill({ customer = null, fresh = false, quiet = false } = {}) {
        const billNo = () => document.getElementById('billNoInput')?.value || '';
        const savedOpen = Boolean(this.loadedHistoryBillId);
        if (fresh || savedOpen) {
            this.exitSavedBillMode(true);
        } else if (customer && this.hasBillFiguresTyped()) {
            const cur = String(this.state?.custName || '').trim().toLowerCase();
            const same = (customer.id && customer.id === this.state?.customerId)
                || (cur && cur === String(customer.name || '').trim().toLowerCase());
            if (!same) {
                this.switchTab('tab-bill');
                this.showToast(`⚠️ Bill #${billNo()} for ${this.state.custName || 'another customer'} is still open. Save it, or tap New bill to start fresh.`);
                return false;
            }
        }
        if (customer) this.selectCustomerIntoBill(customer);
        this.switchTab('tab-bill');
        this.calculateAndRender();
        if (!quiet) this.showToast(customer ? `New bill #${billNo()} for ${customer.name}` : `New bill ready (#${billNo()})`);
        return true;
    }

    getNextAutoDocNumber(docType = this.state.docType) {
        // With several rigs (cloud), each rig has its own prefix and counter. The company's
        // first rig keeps the Settings prefix and counters, so old numbering carries on.
        const rig = getCurrentRig();
        const prefix = rigPrefix(this.brand.billPrefix);
        const useCompanyCounter = !rig || rig.is_default;
        const isInvoice = docType === 'INVOICE';

        // The Settings "next number" is where counting starts (any number, 1 too). Saved bills
        // in the SAME format (same prefix) push it up so a number is never used twice; bills
        // made under an old prefix do not count.
        const re = docNoRegex(prefix, isInvoice);
        const stored = parseInt(isInvoice ? this.brand.nextBillSeq : this.brand.nextQuoteSeq, 10) || 101;
        let max = useCompanyCounter ? Math.max(0, stored - 1) : 100;
        this.history.forEach(h => {
            const type = h.snapshot?.docType || 'QUOTATION';
            if ((type === 'INVOICE') !== isInvoice || !billOnCurrentRig(h)) return;
            const m = String(h.billNo || '').trim().match(re);
            if (m) max = Math.max(max, parseInt(m[1], 10));
        });
        const nextSeq = max + 1;
        if (useCompanyCounter) {
            if (isInvoice) this.brand.nextBillSeq = nextSeq;
            else this.brand.nextQuoteSeq = nextSeq;
        }
        return formatDocNo(prefix, nextSeq, isInvoice);
    }

    syncAutoBillNumber(forceUpdate = false) {
        if (this.loadedHistoryBillId) return;
        const nextNo = this.getNextAutoDocNumber(this.state.docType);
        const billNoInput = document.getElementById('billNoInput');
        if (billNoInput && (forceUpdate || !billNoInput.value)) {
            billNoInput.value = nextNo;
        }
        const badge = document.getElementById('autoSeqHintBadge');
        if (badge) {
            badge.textContent = `Auto #${billNoInput?.value || nextNo}`;
        }
    }

    restoreRememberedSessionUI() {
        const s = this.state;

        const dateInput = document.getElementById('billDateInput');
        if (dateInput) {
            dateInput.value = this.toLocalYMD(new Date());
        }
        this.syncAutoBillNumber(true);

        document.querySelectorAll('#docTypePills .doc-pill').forEach(pill => {
            pill.classList.toggle('active', pill.dataset.doc === (s.docType || 'INVOICE'));
        });

        document.querySelectorAll('#drillingTypeToggle .mini-seg-btn').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.type === (s.drillingType || 'new'));
        });
        const oldBoreRow = document.getElementById('oldBoreRow');
        if (oldBoreRow) {
            oldBoreRow.style.display = s.drillingType === 'repair' ? 'block' : 'none';
        }

        document.querySelectorAll('#boreDiaPills .dia-pill').forEach(pill => {
            pill.classList.toggle('active', pill.dataset.dia === (s.boreDia || '6.5"'));
        });

        const setVal = (id, val) => {
            const el = document.getElementById(id);
            if (el && val !== undefined) el.value = val;
        };
        const setPosVal = (id, num) => {
            const n = Number(num) || 0;
            setVal(id, n > 0 ? n : '');
        };

        // Restore in-progress depths & pipes if > 0, otherwise keep completely empty "" (Never show 0!)
        setPosVal('oldBoreDepth', s.oldBoreDepth);
        setPosVal('totalDepth', s.totalDepth);
        setPosVal('pvc5Length', s.pvc5Length);
        setPosVal('pvc7Length', s.pvc7Length);
        setPosVal('pvc10Length', s.pvc10Length);

        // Instant Rate & Bore Bata fields in New Bill
        setVal('baseDrillingRate', s.baseDrillingRate || this.rates.baseDrillingRate || 90);
        setVal('oldBoreRateInput', s.oldBoreRate || this.rates.oldBoreRate || 40);
        const boreNow = typedBores(s)[s.openBore || 0]; // several bores: the open one's own bata
        setVal('billBoreBataInput', boreNow ? boreNow.bata : (this.rates.boreBataRate ?? 2000));
        setVal('pvc5RateInput', this.rates.pvc5Rate || PVC5_RATE);
        setVal('pvc7RateInput', s.pvc7Mode === 'drill' ? (s.pvc7DrillRate || this.casing7DrillRate?.() || 200) : (this.rates.pvc7Rate || 400));
        setVal('pvc10RateInput', this.rates.pvc10Rate || 700);

        setPosVal('collarCapCost', s.collarCapCost);
        setPosVal('transportSurveyCost', s.transportSurveyCost);
        setVal('customExtraLabel', s.customExtraLabel || '');
        setPosVal('customExtraAmount', s.customExtraAmount);
        setVal('billCustomNoteInput', s.customNote || '');
        if (!Array.isArray(s.extraItems)) s.extraItems = [];
        if (!this.loadedHistoryBillId) s.paymentDiscount = 0;
        this.renderExtraItemsUI();
        setPosVal('discountAmount', s.discountAmount);
        setPosVal('advancePaidAmount', s.advancePaidAmount);
        setVal('advancePaidBy', s.advancePaidBy || 'cash');

        // Restore in-progress Customer selection so refreshing stays right where the user left off
        setVal('custName', s.custName || '');
        setVal('custPhone', this.formatPhoneWithCountryCode(s.custPhone || ''));
        setVal('custLocation', s.custLocation || '');
        setVal('custGstInput', s.custGst || '');

        const hasCust = Boolean((s.custName || '').trim());
        const pickerPanel = document.getElementById('quickCustPickerPanel');
        if (pickerPanel) {
            pickerPanel.style.display = hasCust ? 'none' : 'block';
        }

        if (!this.loadedHistoryBillId) {
            s.gstEnabled = false;
        }
        const gstToggle = document.getElementById('gstEnabledToggle');
        if (gstToggle) gstToggle.checked = Boolean(s.gstEnabled);
        const gstRow = document.getElementById('custGstInlineRow');
        if (gstRow) gstRow.style.display = s.gstEnabled ? 'flex' : 'none';
    }

    persistCurrentSession() {
        const oldBoreRateInput = document.getElementById('oldBoreRateInput');
        const pvc7RateInput = document.getElementById('pvc7RateInput');
        const pvc10RateInput = document.getElementById('pvc10RateInput');
        const bataInput = document.getElementById('billBoreBataInput');

        if (oldBoreRateInput && oldBoreRateInput.value !== '') {
            this.rates.oldBoreRate = Math.max(1, parseFloat(oldBoreRateInput.value) || this.rates.oldBoreRate || 40);
        }
        if (pvc7RateInput && pvc7RateInput.value !== '') {
            // "Drilling only": the box holds this bill's drilling-only rate, never the pipe rate.
            if (this.state?.pvc7Mode === 'drill') this.state.pvc7DrillRate = Math.max(1, parseFloat(pvc7RateInput.value) || this.state.pvc7DrillRate || 200);
            else this.rates.pvc7Rate = Math.max(1, parseFloat(pvc7RateInput.value) || this.rates.pvc7Rate || 400);
        }
        // 5" casing: only 4.75" bores have it, so other bills and cards stay as they were.
        const pvc5RateInput = document.getElementById('pvc5RateInput');
        const pvc5Ft = Math.max(0, parseFloat(document.getElementById('pvc5Length')?.value) || 0);
        if ((pvc5Ft > 0 || this.state?.boreDia === SMALL_DIA) && pvc5RateInput && pvc5RateInput.value !== '') {
            this.rates.pvc5Rate = Math.max(1, parseFloat(pvc5RateInput.value) || this.rates.pvc5Rate || PVC5_RATE);
        }
        if (pvc10RateInput && pvc10RateInput.value !== '') {
            this.rates.pvc10Rate = Math.max(1, parseFloat(pvc10RateInput.value) || this.rates.pvc10Rate || 700);
        }
        if (bataInput) {
            this.rates.boreBataRate = bataInput.value !== ''
                ? Math.max(0, parseFloat(bataInput.value) || 0)
                : 0;
        }

        const rawCustGst = (document.getElementById('custGstInput')?.value || '').trim().toUpperCase();
        const rawCustPhone = (document.getElementById('custPhone')?.value || '').trim();

        this.state = {
            ...this.state,
            oldBoreDepth: Math.max(0, parseInt(document.getElementById('oldBoreDepth')?.value, 10) || 0),
            oldBoreRate: this.rates.oldBoreRate || 40,
            // Capped even while typing, so the price (and a save) never uses depth past the last slab.
            totalDepth: Math.min(this.getBillDepthLimit?.() || Infinity, Math.max(0, parseInt(document.getElementById('totalDepth')?.value, 10) || 0)),
            baseDrillingRate: Math.max(1, parseFloat(document.getElementById('baseDrillingRate')?.value) || this.rates.baseDrillingRate),
            pvc5Length: pvc5Ft,
            pvc7Length: Math.max(0, parseFloat(document.getElementById('pvc7Length')?.value) || 0),
            pvc10Length: Math.max(0, parseFloat(document.getElementById('pvc10Length')?.value) || 0),
            gstEnabled: Boolean(document.getElementById('gstEnabledToggle')?.checked),
            custGst: rawCustGst,
            collarCapCost: Math.max(0, parseFloat(document.getElementById('collarCapCost')?.value) || 0),
            transportSurveyCost: Math.max(0, parseFloat(document.getElementById('transportSurveyCost')?.value) || 0),
            customExtraLabel: (document.getElementById('customExtraLabel')?.value || '').trim(),
            customExtraAmount: Math.max(0, parseFloat(document.getElementById('customExtraAmount')?.value) || 0),
            customNote: (document.getElementById('billCustomNoteInput')?.value || '').trim(),
            discountAmount: Math.max(0, parseFloat(document.getElementById('discountAmount')?.value) || 0),
            advancePaidAmount: Math.max(0, parseFloat(document.getElementById('advancePaidAmount')?.value) || 0),
            advancePaidBy: ['upi', 'bank'].includes(document.getElementById('advancePaidBy')?.value) ? document.getElementById('advancePaidBy').value : 'cash',
            custName: (document.getElementById('custName')?.value || '').trim(),
            custPhone: rawCustPhone ? this.formatPhoneWithCountryCode(rawCustPhone) : '',
            custLocation: (document.getElementById('custLocation')?.value || '').trim(),
            currentWizardStep: this.currentWizardStep || 1,
            loadedHistoryBillId: this.loadedHistoryBillId || null,
            isSavedBillReadOnly: Boolean(this.isSavedBillReadOnly)
        };
        // Several bores: the boxes hold the open one; keep its row in step.
        if (Array.isArray(this.state.bores)) {
            const rows = typedBores(this.state);
            if (rows.length) {
                const i = Math.min(rows.length - 1, Math.max(0, Math.floor(Number(this.state.openBore) || 0)));
                rows[i] = cleanBore({ ...this.state, bata: this.rates.boreBataRate });
                this.state.bores = rows;
                this.state.openBore = i;
            } else this.clearBores();
        }
        this.saveToStorage(STORAGE_KEYS.lastSession, this.state);
    }

    /* ==========================================================================
       EXACT ANJANEYA BOREWELLS SLAB CALCULATION ENGINE
       ========================================================================== */
}
