// Auto-split from the original single-file app.js. Methods are mixed into BoreBillSaaSApp (see app/App.js).
import { STORAGE_KEYS } from '../../data/storage.js';
import { subscriptionEnded, canCreateBill, lockedText } from '../../cloud/access.js';
import { mountQuickAmounts, mountModeChips } from '../payments/payEntry.js';

export class CustomerListeners {
    setupCustomerListeners() {
        document.getElementById('toggleAddCustomerDrawerBtn')?.addEventListener('click', () => {
            this.openCustomerPopupModal({ fromBill: false });
        });

        document.getElementById('closeCrmFormDrawerBtn')?.addEventListener('click', () => {
            this.closeCustomerPopupModal();
        });

        document.getElementById('cancelCrmPopupBtn')?.addEventListener('click', () => {
            this.closeCustomerPopupModal();
        });

        document.getElementById('crmCustomerFormDrawer')?.addEventListener('click', (e) => {
            if (e.target.id === 'crmCustomerFormDrawer') {
                this.closeCustomerPopupModal();
            }
        });

        // Customer Full Borewell & Payment Detail Modal Listeners
        document.getElementById('closeCustDetailModalBtn')?.addEventListener('click', () => {
            this.closeCustomerDetailModal();
        });
        document.getElementById('custDetailModalOverlay')?.addEventListener('click', (e) => {
            if (e.target.id === 'custDetailModalOverlay') {
                this.closeCustomerDetailModal();
            }
        });
        document.getElementById('cdmNewBillBtn')?.addEventListener('click', () => {
            const cust = this.customers.find(x => x.id === this.activeDetailCustomerId);
            this.closeCustomerDetailModal();
            if (cust) this.startNewBill({ customer: cust });
        });
        document.getElementById('cdmWhatsAppRemindBtn')?.addEventListener('click', () => {
            const cust = this.customers.find(x => x.id === this.activeDetailCustomerId);
            if (cust) {
                this.shareCustomerSummaryOnWhatsApp(cust);
            }
        });
        document.getElementById('cdmEditCustomerBtn')?.addEventListener('click', () => {
            const cust = this.customers.find(x => x.id === this.activeDetailCustomerId);
            if (cust) {
                this.closeCustomerDetailModal();
                this.openCustomerPopupModal({ editCust: cust, fromBill: false });
            }
        });
        document.getElementById('cdmDeleteCustomerBtn')?.addEventListener('click', () => {
            if (this.activeDetailCustomerId) {
                this.deleteCustomerWithUndo(this.activeDetailCustomerId);
            }
        });
        document.querySelectorAll('#cdmViewTabs .cdm-vtab, #cdmViewTabs .cdm-view-tab').forEach(tab => {
            tab.addEventListener('click', () => {
                this.switchCustomerDetailView(tab.dataset.cdmview || 'overview');
            });
        });
        document.getElementById('cdmGotoBoresViewBtn')?.addEventListener('click', () => {
            this.switchCustomerDetailView('bores');
        });
        document.getElementById('cdmOverallReceiptBtn')?.addEventListener('click', () => {
            const cust = this.customers.find(x => x.id === this.activeDetailCustomerId);
            if (!cust) return;
            const agg = this.getCustomerAggregates(cust);
            if (agg.matchingBills && agg.matchingBills.length > 0) {
                // Load latest bill from this customer into receipt view
                const latestBill = agg.matchingBills[0];
                this.closeCustomerDetailModal();
                this.loadBillFromHistory(latestBill.id, true, true);
                this.showToast(`🧾 Displaying Statement / Receipt for ${cust.name}`);
            } else {
                this.showToast(`ℹ️ No bills recorded yet for ${cust.name}`);
            }
        });
        document.querySelectorAll('#cdmBoreFilterPills .cdm-bf-pill').forEach(pill => {
            pill.addEventListener('click', () => {
                if (this.activeDetailCustomerId) {
                    this.openCustomerDetailModal(this.activeDetailCustomerId, pill.dataset.cdmfilter || 'all', 'bores');
                }
            });
        });

        // Single Bill Detail Modal Listeners
        document.getElementById('closeBillDetailModalBtn')?.addEventListener('click', () => {
            this.closeBillDetailModal();
        });
        document.getElementById('billDetailModalOverlay')?.addEventListener('click', (e) => {
            if (e.target.id === 'billDetailModalOverlay') {
                this.closeBillDetailModal();
            }
        });

        // Record Payment Modal (Date-wise & Multiple Installments) Listeners
        document.getElementById('closeRecordPaymentModalBtn')?.addEventListener('click', () => {
            this.closeRecordPaymentModal();
        });
        document.getElementById('recordPaymentModalOverlay')?.addEventListener('click', (e) => {
            if (e.target.id === 'recordPaymentModalOverlay') {
                this.closeRecordPaymentModal();
            }
        });
        const fillFullDue = () => {
            const billId = document.getElementById('rpmBillIdInput')?.value || this.activeRecordPayBillId;
            const item = (this.history || []).find(h => h.id === billId);
            if (!item) return;
            const pending = this.getRecordPaymentRoom(item, this.rpmEditingPayId);
            const amtInp = document.getElementById('rpmAmountInput');
            const disc = Math.max(0, Math.round(parseFloat(document.getElementById('rpmDiscountInput')?.value) || 0));
            if (amtInp && pending > 0) {
                amtInp.value = Math.max(0, pending - disc);
                amtInp.focus();
                this.rpmAutoFull = true; // a discount typed next lowers this amount to match
            }
            this.updateRecordPaymentDiscountHint();
        };
        // The quick amounts and the payment modes: the same pieces as every place money is taken.
        const quickBox = document.getElementById('rpmQuickAmounts');
        const roomNow = () => {
            const billId = document.getElementById('rpmBillIdInput')?.value || this.activeRecordPayBillId;
            const item = (this.history || []).find(h => h.id === billId);
            return item ? this.getRecordPaymentRoom(item, this.rpmEditingPayId) : 0;
        };
        if (quickBox) this.rpmQuick = mountQuickAmounts(quickBox, {
            getRoom: roomNow,
            onPick: (amount, key) => {
                if (key === 'full') { fillFullDue(); return; }
                const amtInp = document.getElementById('rpmAmountInput');
                if (amtInp) amtInp.value = String(amount);
                this.rpmAutoFull = false;
                this.updateRecordPaymentDiscountHint();
            }
        });
        const modeRow = document.getElementById('rpmModePills');
        if (modeRow) this.rpmModes = mountModeChips(modeRow, this, { onPick: () => this.paintPaymentSave() });
        document.getElementById('rpmHistoryToggle')?.addEventListener('click', () => {
            this.rpmHistOpen = document.getElementById('rpmHistoryList')?.hidden !== false;
            this.showPaymentHistory(this.rpmHistOpen);
            if (this.rpmHistOpen) document.getElementById('rpmHistorySection')?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
        });
        document.getElementById('rpmNoteToggleBtn')?.addEventListener('click', () => {
            this.showPaymentRemark(true);
            document.getElementById('rpmNoteInput')?.focus();
        });
        document.getElementById('rpmDateInput')?.addEventListener('click', (e) => { try { e.currentTarget.showPicker(); } catch { /* the phone opens it by itself */ } });
        // Discount while recording a payment
        document.getElementById('rpmDiscountToggleBtn')?.addEventListener('click', (e) => {
            e.currentTarget.hidden = true;
            const wrap = document.getElementById('rpmDiscountWrap');
            if (wrap) wrap.hidden = false;
            // Opens filled with what is left after the amount typed (owner, 8 Dec 2026): change it if less.
            const discInp = document.getElementById('rpmDiscountInput');
            const amt = Math.max(0, Math.round(parseFloat(document.getElementById('rpmAmountInput')?.value) || 0));
            const left = Math.max(0, roomNow() - amt);
            if (discInp && !discInp.value && left > 0) {
                discInp.value = String(left);
                this.rpmAutoFull = false;
            }
            this.updateRecordPaymentDiscountHint();
            discInp?.focus();
            discInp?.select?.();
        });
        document.getElementById('rpmAmountInput')?.addEventListener('input', () => {
            this.rpmAutoFull = false; // typed by hand: leave it as typed
            this.rpmQuick?.clear();
            this.updateRecordPaymentDiscountHint();
        });
        // Another day chosen: "is there already for this day" is looked at again.
        document.getElementById('rpmDateInput')?.addEventListener('change', () => { this.paintPaymentDay(); this.updateRecordPaymentDiscountHint(); });
        document.getElementById('rpmDiscountInput')?.addEventListener('input', () => {
            // After "Full due", amount + discount keep matching the balance.
            if (this.rpmAutoFull) {
                const billId = document.getElementById('rpmBillIdInput')?.value || this.activeRecordPayBillId;
                const item = (this.history || []).find(h => h.id === billId);
                const pending = item ? this.getRecordPaymentRoom(item, this.rpmEditingPayId) : 0;
                const disc = Math.max(0, Math.round(parseFloat(document.getElementById('rpmDiscountInput')?.value) || 0));
                const amtInp = document.getElementById('rpmAmountInput');
                if (amtInp) amtInp.value = String(Math.max(0, pending - disc));
            }
            this.updateRecordPaymentDiscountHint();
        });
        document.getElementById('rpmSettleBtn')?.addEventListener('click', (e) => {
            const left = Math.max(0, parseInt(e.currentTarget.dataset.left, 10) || 0);
            if (left <= 0) return;
            const discInp = document.getElementById('rpmDiscountInput');
            const cur = Math.max(0, Math.round(parseFloat(discInp?.value) || 0));
            if (discInp) discInp.value = String(cur + left);
            this.rpmAutoFull = false;
            const wrap = document.getElementById('rpmDiscountWrap');
            if (wrap) wrap.hidden = false;
            const toggle = document.getElementById('rpmDiscountToggleBtn');
            if (toggle) toggle.hidden = true;
            this.updateRecordPaymentDiscountHint();
        });
        document.getElementById('rpmDiscountInput')?.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                this.saveNewBillPaymentRecord();
            }
        });
        document.getElementById('rpmSavePaymentBtn')?.addEventListener('click', () => {
            this.saveNewBillPaymentRecord();
        });
        // "Payment saved" screen (owner's pick A, 9 Dec 2026)
        document.getElementById('rpmSavedDoneBtn')?.addEventListener('click', () => this.closeRecordPaymentModal());
        document.getElementById('rpmSavedAgainBtn')?.addEventListener('click', () => {
            this.hideRecordPaymentSaved();
            this.setPaymentDay(); // the next one is for today again
            setTimeout(() => document.getElementById('rpmAmountInput')?.focus(), 60);
        });
        document.getElementById('rpmSavedShareBtn')?.addEventListener('click', () => {
            const id = this.activeRecordPayBillId;
            this.closeRecordPaymentModal();
            if (id) this.shareSavedHistoryBillOnWhatsApp(id);
        });
        document.getElementById('rpmCancelEditBtn')?.addEventListener('click', () => {
            this.cancelEditBillPaymentEntry();
        });
        // Bill editor: "Advance Paid" is locked once a bill has other payments; this opens them.
        document.getElementById('advanceLockedHint')?.addEventListener('click', (e) => {
            const id = e.currentTarget.dataset.billid || this.loadedHistoryBillId;
            if (id) this.openRecordPaymentModal(id);
        });
        document.getElementById('rpmAmountInput')?.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                this.saveNewBillPaymentRecord();
            }
        });
        document.getElementById('rpmNoteInput')?.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                this.saveNewBillPaymentRecord();
            }
        });

        // Rate Card Full Detail Modal Listeners
        document.getElementById('closeRateDetailModalBtn')?.addEventListener('click', () => {
            this.closeRateDetailModal();
        });
        document.getElementById('rateDetailModalOverlay')?.addEventListener('click', (e) => {
            if (e.target.id === 'rateDetailModalOverlay') {
                this.closeRateDetailModal();
            }
        });

        document.querySelectorAll('#crmFilterPills .f-chip').forEach(chip => {
            chip.addEventListener('click', () => {
                document.querySelectorAll('#crmFilterPills .f-chip').forEach(c => c.classList.remove('active'));
                chip.classList.add('active');
                this.crmFilter = chip.dataset.filter || 'all';
                this.renderCustomerDirectory(document.getElementById('crmSearchInput')?.value || '');
            });
        });

        document.getElementById('crmCustCountryCode')?.addEventListener('change', (e) => {
            const selectedCode = e.target.value || '+91';
            this.syncPhoneInputMetaForCountry('crmCustPhone', selectedCode);
            const phoneEl = document.getElementById('crmCustPhone');
            if (phoneEl) {
                const cleaned = this.normalizeMobileNumber(phoneEl.value, selectedCode);
                if (phoneEl.value !== cleaned) phoneEl.value = cleaned;
            }
            this.updateCrmPhoneValidationUI(false);
        });

        document.getElementById('crmCustPhone')?.addEventListener('input', (e) => {
            const rawVal = e.target.value || '';
            const codeSelect = document.getElementById('crmCustCountryCode');
            let activeCode = codeSelect?.value || this.defaultCountryCode || '+91';

            if (rawVal.trim().startsWith('+') || rawVal.trim().startsWith('00') || rawVal.replace(/\D/g, '').length > 10) {
                const parsed = this.parsePhoneWithCountryCode(rawVal, activeCode);
                if (parsed.countryCode !== activeCode && codeSelect) {
                    codeSelect.value = parsed.countryCode;
                    activeCode = parsed.countryCode;
                    this.syncPhoneInputMetaForCountry('crmCustPhone', activeCode);
                }
                e.target.value = parsed.localDigits;
            } else {
                const cleaned = this.normalizeMobileNumber(rawVal, activeCode);
                if (e.target.value !== cleaned) e.target.value = cleaned;
            }
            const meta = this.getCountryCodeMeta(activeCode);
            this.updateCrmPhoneValidationUI((e.target.value || '').length >= meta.minLen);
        });

        document.getElementById('crmCustName')?.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.keyCode === 13) {
                e.preventDefault();
                document.getElementById('crmCustPhone')?.focus();
            }
        });
        document.getElementById('crmCustPhone')?.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.keyCode === 13) {
                e.preventDefault();
                document.getElementById('crmCustVillage')?.focus();
            }
        });
        document.getElementById('crmCustVillage')?.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.keyCode === 13) {
                e.preventDefault();
                document.getElementById('saveCrmCustomerBtn')?.click();
            }
        });

        // "No number": the customer has none or does not want to give it. Clears the box, goes to Place.
        document.getElementById('crmNoNumberBtn')?.addEventListener('click', () => {
            const ph = document.getElementById('crmCustPhone');
            if (ph) ph.value = '';
            this.updateCrmPhoneValidationUI(false);
            this.showToast('No mobile number: fine. You can add it later (Edit).');
            document.getElementById('crmCustVillage')?.focus();
        });

        document.getElementById('saveCrmCustomerBtn')?.addEventListener('click', () => {
            const editId = document.getElementById('crmEditCustomerId').value;
            const fromBill = document.getElementById('crmPopupFromBill')?.value === 'true';
            // Subscription ended on every rig: no NEW customers (the server refuses them too, 0023). Editing still works.
            if (!editId && subscriptionEnded() && !canCreateBill()) { this.showToast(lockedText('Adding new customers')); return; }
            const name = (document.getElementById('crmCustName').value || '').trim();
            const selectedCode = document.getElementById('crmCustCountryCode')?.value || this.defaultCountryCode || '+91';
            const rawPhone = (document.getElementById('crmCustPhone').value || '').trim();
            const village = (document.getElementById('crmCustVillage').value || '').trim();

            if (!name) {
                document.getElementById('crmCustName')?.focus();
                this.showToast('⚠️ Please enter Customer Name');
                return;
            }

            // A customer may have no number, or not want to give it (owner, 8 Dec 2026): empty = no number.
            const phoneVal = this.validateMobileNumber(rawPhone, selectedCode);
            const noNumber = phoneVal.isEmpty === true;
            if (noNumber) { phoneVal.fullPhone = ''; phoneVal.digits = ''; }
            if (!phoneVal.valid && !noNumber) {
                this.updateCrmPhoneValidationUI(false);
                document.getElementById('crmCustPhone')?.focus();
                this.showToast(`⚠️ Invalid Mobile Number: ${phoneVal.message}`);
                return;
            }

            const dupCust = noNumber ? null : (this.customers || []).find(c =>
                c.id !== editId && this.normalizeMobileNumber(c.phone) === phoneVal.digits
            );
            if (dupCust && fromBill && !editId) {
                // Adding from the bill a mobile that is already saved: use that customer, no copy.
                this.closeCustomerPopupModal();
                this.selectCustomerIntoBill(dupCust, '');
                this.showToast(`Already saved as "${dupCust.name}" — picked for this bill`);
                ['crmCustName', 'crmCustPhone', 'crmCustVillage'].forEach((id) => { const el = document.getElementById(id); if (el) el.value = ''; });
                this.updateCrmPhoneValidationUI(false);
                return;
            }
            if (dupCust) {
                this.updateCrmPhoneValidationUI(false);
                document.getElementById('crmCustPhone')?.focus();
                this.showToast(`⚠️ Mobile ${phoneVal.fullPhone} already registered for "${dupCust.name}"!`);
                return;
            }

            if (!village) {
                document.getElementById('crmCustVillage')?.focus();
                this.showToast('⚠️ Please enter Customer Place');
                return;
            }

            let savedRecord = null;
            if (editId) {
                const existing = this.customers.find(c => c.id === editId);
                if (existing) {
                    // Pin their bills to the customer id first, so a new phone/name keeps them.
                    this.linkCustomerBills(existing);
                    existing.name = name;
                    existing.phone = phoneVal.fullPhone;
                    existing.countryCode = phoneVal.countryCode;
                    existing.village = village;
                    if (!Array.isArray(existing.sites)) existing.sites = [];
                    delete existing.rig;
                    existing.updatedAt = new Date().toISOString();
                    savedRecord = existing;
                }
                this.saveToStorage(STORAGE_KEYS.customers, this.customers, savedRecord ? [savedRecord.id] : undefined);
                this.renderCustomerDirectory();
                this.showToast('✅ Customer updated!');
            } else {
                // No number: a customer with the same name AND place is the same person; else a new one.
                const sameNoNum = noNumber ? (this.customers || []).find((c) => !this.normalizeMobileNumber(c.phone)
                    && (c.name || '').trim().toLowerCase() === name.toLowerCase()
                    && (c.village || '').trim().toLowerCase() === village.toLowerCase()) : null;
                savedRecord = sameNoNum || this.upsertCustomerRecord({
                    name,
                    phone: phoneVal.fullPhone,
                    countryCode: phoneVal.countryCode,
                    village,
                    matchByName: !noNumber
                });
                // Name the real next box: the village fills the site, so that is usually the depth
                // ("now choose Service Site" sent new users to the wrong button, Dec 2026).
                if (!fromBill) this.showToast('✅ Customer added to Ledger!'); // from New Bill: no message, the card shows him (owner, 11 Dec 2026)
            }

            // State, district, full address, GST number (placeForm.js): all optional.
            if (savedRecord && this.applyCustomerPlaceForm?.(savedRecord)) {
                this.saveToStorage(STORAGE_KEYS.customers, this.customers, [savedRecord.id]);
                this.renderCustomerDirectory();
            }

            this.closeCustomerPopupModal();

            if (fromBill && savedRecord) {
                const curSite = editId ? (document.getElementById('custLocation')?.value || '') : '';
                this.selectCustomerIntoBill(savedRecord, curSite);
            } else {
                this.renderCustomerSiteSuggestions();
                this.calculateAndRender();
            }

            document.getElementById('crmEditCustomerId').value = '';
            document.getElementById('crmCustName').value = '';
            document.getElementById('crmCustPhone').value = '';
            document.getElementById('crmCustVillage').value = '';
            this.updateCrmPhoneValidationUI(false);
            this.updateBillPhoneValidationUI(false);
        });

        document.getElementById('resetCrmFormBtn')?.addEventListener('click', () => {
            document.getElementById('crmEditCustomerId').value = '';
            document.getElementById('crmCustName').value = '';
            document.getElementById('crmCustPhone').value = '';
            document.getElementById('crmCustVillage').value = '';
            const codeSelect = document.getElementById('crmCustCountryCode');
            if (codeSelect) codeSelect.value = this.defaultCountryCode || '+91';
            this.syncPhoneInputMetaForCountry('crmCustPhone', this.defaultCountryCode || '+91');
            this.updateCrmPhoneValidationUI(false);
        });

        let crmSearchDebounceTimer;
        document.getElementById('crmSearchInput')?.addEventListener('input', (e) => {
            clearTimeout(crmSearchDebounceTimer);
            crmSearchDebounceTimer = setTimeout(() => {
                this.crmPage = 1;
                this.renderCustomerDirectory(e.target.value);
            }, 75);
        });

        // Bills vs Quotations Separate Sub-Tabs (Always defaults to 'INVOICE' / Bills)
    }
}
