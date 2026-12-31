// Auto-split from the original single-file app.js. Methods are mixed into BoreBillSaaSApp (see app/App.js).
import { cleanBore, depthText, savedBores } from '../../core/bores.js';
import { PVC5_RATE } from '../../core/boreSize.js';
import { pageScrollTo } from '../../ui/pageScroll.js';
import { billPlaceFields } from '../customers/place.js';
import { STORAGE_KEYS } from '../../data/storage.js';
import { binAdd, binRemove } from '../bin/recycleBin.js';
import { hammerOffOf, ratesForSnapshot } from '../../core/billRates.js';
import { getCurrentRig, currentUser, can, isOwnerOrLocal } from '../../cloud/access.js';
import { ensureRigFilterUI, matchesRigFilter, rigBadgeHtml, makerBadgeHtml } from '../team/rigFilter.js';
import { findLikelyDuplicateBill, showDuplicateBillSheet, showFutureDateSheet } from '../bill/duplicateBill.js';
import { applyAgentBooking } from '../agents/agentBill.js';
import { applyHire } from '../hire/hireBill.js';
import { TRASH_SVG } from '../../ui/icons.js';
import { askOwner, canAsk } from '../approvals/approvals.js';
import { advanceModeFields, advancePaidByOf } from '../bill/advanceMode.js';
import { linkBooking } from '../bookings/bookingBill.js';

export class HistoryMixin {
    saveCurrentBillToHistory({ allowDuplicate = false, allowFuture = false } = {}) {
        if (!can('bills')) { this.showToast?.('🔒 Ask the owner for "Make bills & take payments" to make or edit bills.'); return; }
        // 1. If viewing a Saved Bill in Read-Only Final View mode, clicking Edit unlocks Edit Mode!
        if (this.loadedHistoryBillId && this.isSavedBillReadOnly) {
            this.isSavedBillReadOnly = false;
            this.isBillPreviewOpen = false;
            this.isBillSavedAndReadyToShare = false;
            this.updateSavedBillViewModeUI();
            pageScrollTo({ top: 0, behavior: 'smooth' });
            this.showToast('✏️ Edit Mode enabled! Modify inputs & tap Preview & Update Bill.');
            return;
        }

        const res = this.lastResult;
        if (!res) return;

        const cName = (document.getElementById('custName')?.value || this.state.custName || '').trim();
        const rawPhone = (document.getElementById('custPhone')?.value || this.state.custPhone || '').trim();
        const cLoc = (this.state.custLocation || '').trim();
        const cGst = (document.getElementById('custGstInput')?.value || this.state.custGst || '').trim().toUpperCase();

        // Mandatory Check: Do NOT allow saving a Bill without Customer Name! Stay at current place.
        if (!this.ensureCustomerSelectedForBill()) {
            return;
        }

        // Validate Customer Mobile Number if entered
        const phoneVal = this.validateMobileNumber(rawPhone);
        if (!phoneVal.isEmpty && !phoneVal.valid) {
            this.updateBillPhoneValidationUI(false);
            this.showToast(`⚠️ Invalid Mobile Number: ${phoneVal.message}`);
            return;
        }

        const cPhone = phoneVal.valid ? phoneVal.fullPhone : '';

        // Bill dated after today: ask once (owner, 11 Dec 2026).
        const billYmd = document.getElementById('billDateInput')?.value || '';
        if (!allowFuture && billYmd && billYmd > this.toLocalYMD(new Date())) {
            const [fy, fm, fd] = billYmd.split('-').map(Number);
            const label = new Date(fy, fm - 1, fd).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
            showFutureDateSheet(this, label, {
                onSave: () => this.saveCurrentBillToHistory({ allowDuplicate, allowFuture: true }),
                onChange: () => document.querySelector('.tb-date-mid')?.scrollIntoView({ block: 'nearest' })
            });
            return;
        }

        // A NEW bill that repeats one already saved (same customer, date, depth): ask first.
        if (!this.loadedHistoryBillId && !allowDuplicate) {
            const dup = findLikelyDuplicateBill(this, {
                name: cName,
                phone: cPhone,
                customerId: this.findCustomerIdForBill(cName, cPhone),
                date: document.getElementById('billDateInput')?.value || this.toLocalYMD(new Date()),
                res
            });
            if (dup) {
                showDuplicateBillSheet(this, dup, {
                    onOpen: () => this.loadBillFromHistory(dup.id, true, true),
                    onSaveNew: () => this.saveCurrentBillToHistory({ allowDuplicate: true, allowFuture: true })
                });
                return;
            }
        }

        // Staff: a discount or a changed total may need the owner's OK first (Team › Rules › Ask me first).
        if (this.askBeforeBillSave?.(res, cName)) return;

        // Only save Customer to Customer Book if the user explicitly checked "Save to Customer Book" (Never by default!)
        const shouldSaveToCustomerBook = Boolean(document.getElementById('autoSaveCustCheckbox')?.checked);
        if (shouldSaveToCustomerBook && (cName || cPhone)) {
            if (cPhone) {
                const dupCust = (this.customers || []).find(c => this.normalizeMobileNumber(c.phone) === phoneVal.digits);
                if (dupCust && cName && dupCust.name.toLowerCase() !== cName.toLowerCase()) {
                    this.showToast(`⚠️ Mobile ${cPhone} already exists for "${dupCust.name}" in Customer Book!`);
                } else {
                    const upserted = this.upsertCustomerRecord({
                        name: cName,
                        phone: cPhone,
                        countryCode: phoneVal.countryCode,
                        village: cLoc,
                        site: cLoc
                    });
                    if (upserted && cGst) {
                        upserted.gstNumber = cGst;
                        this.saveToStorage(STORAGE_KEYS.customers, this.customers, upserted.id ? [upserted.id] : undefined);
                    }
                }
            } else {
                const upserted = this.upsertCustomerRecord({
                    name: cName,
                    phone: cPhone,
                    countryCode: phoneVal.countryCode,
                    village: cLoc,
                    site: cLoc
                });
                if (upserted && cGst) {
                    upserted.gstNumber = cGst;
                    this.saveToStorage(STORAGE_KEYS.customers, this.customers, upserted.id ? [upserted.id] : undefined);
                }
            }
        } else if (cName || cPhone) {
            // Even if not creating a new customer, if this customer already exists in Customer Book, remember this Borewell Site & Client GSTIN for future bills!
            if (cLoc) {
                this.recordSiteForCustomer({ name: cName, phone: cPhone, site: cLoc });
            }
            if (cGst) {
                const activeCust = this.findActiveBillCustomer();
                if (activeCust) {
                    activeCust.gstNumber = cGst;
                    this.saveToStorage(STORAGE_KEYS.customers, this.customers, activeCust.id ? [activeCust.id] : undefined);
                }
            }
        }

        // Remember any extra charges & custom notes entered/used in this bill for 1-tap reuse next time
        this.recordCurrentBillExtrasForNextTime();
        this.recordCurrentBillNoteForNextTime();
        this.recordExtraItemsForNextTime(res.extraItems);

        let currentBillNo = (document.getElementById('billNoInput')?.value || '').trim() || this.getNextAutoDocNumber(res.docType);
        const setBillNo = (no) => {
            currentBillNo = no;
            const inp = document.getElementById('billNoInput');
            if (inp) inp.value = no;
            this.saveToStorage(STORAGE_KEYS.brand, this.brand);
        };
        let numberNote = '';
        const currentBillDate = document.getElementById('billDateInput')?.value || this.toLocalYMD(new Date());
        const postSaveBannerTitle = document.getElementById('postSaveBannerTitle');

        // 2. If editing an existing Saved Bill, update it in place & unlock Share Options!
        if (this.loadedHistoryBillId) {
            const idx = this.history.findIndex(h => h.id === this.loadedHistoryBillId);
            if (idx !== -1) {
                const existingItem = this.history[idx];
                // Quotation → Final Bill (or back): the bill takes the next number of its new type,
                // so Final Bills never carry a quotation number like AB-Q101.
                const oldDocType = existingItem.snapshot?.docType || 'QUOTATION';
                if (oldDocType !== res.docType) {
                    const fromNo = existingItem.billNo;
                    setBillNo(this.getNextAutoDocNumber(res.docType));
                    numberNote = ` (was #${fromNo})`;
                }
                const existingPayments = Array.isArray(existingItem.payments) ? existingItem.payments.map((p) => ({ ...p })) : [];
                const removedPaymentIds = Array.isArray(existingItem.removedPaymentIds) ? [...existingItem.removedPaymentIds] : [];
                const snapCopy = JSON.parse(JSON.stringify(res));
                snapCopy.rates = ratesForSnapshot(this.rates);

                // The "Advance Paid" box only sets the bill's single advance. With other payments it
                // is locked (updateAdvanceFieldLock) and the payments stay exactly as they are.
                const advTyped = Math.round(snapCopy.advancePaidAmount || 0);
                // The payments may have changed on another phone while the bill was open here: a box nobody touched
                // changes nothing, and an advance typed here stands beside the one that arrived (28 Dec 2026).
                const open = this.openPays?.id === existingItem.id ? this.openPays : null;
                const untouched = open && advTyped === open.adv && (snapCopy.advancePaidBy || 'cash') === open.by;
                const arrived = open && existingPayments.length === 1 && !open.ids.includes(existingPayments[0].id) && !untouched && advTyped > 0;
                if (untouched && (existingPayments.length || open.ids.length)) {
                    // nothing to do
                } else if ((existingPayments.length === 0 && advTyped > 0) || arrived) {
                    // A removed advance keeps its id on the "removed" list (sync): a new one needs a new id.
                    const advId = arrived || removedPaymentIds.includes('adv_' + existingItem.id)
                        ? `adv_${existingItem.id}_${Date.now()}` : 'adv_' + existingItem.id;
                    const me = currentUser();
                    existingPayments.push({
                        id: advId,
                        date: currentBillDate,
                        amount: advTyped,
                        ...advanceModeFields(snapCopy.advancePaidBy),
                        note: 'Initial Advance on Bill',
                        isAdvance: true,
                        createdAt: new Date().toISOString(),
                        ...(me ? { by: { id: me.id, name: me.name || '' } } : {})
                    });
                } else if (existingPayments.length === 1 && existingPayments[0].isAdvance) {
                    if (advTyped > 0) {
                        // Only the amount follows the box; the date it was received stays.
                        // Cash / UPI / Bank changes the mode only when it was changed in the box (a mode
                        // set in Payments, e.g. "GPay", stays as it is).
                        const pickedBy = snapCopy.advancePaidBy || 'cash';
                        const modeChanged = pickedBy !== advancePaidByOf(existingItem);
                        if (Math.round(Number(existingPayments[0].amount) || 0) !== advTyped || modeChanged) {
                            existingPayments[0].amount = advTyped;
                            if (modeChanged) Object.assign(existingPayments[0], advanceModeFields(pickedBy));
                            existingPayments[0].editedAt = new Date().toISOString();
                        }
                    } else {
                        removedPaymentIds.push(existingPayments[0].id);
                        existingPayments.length = 0;
                    }
                }

                const placeCust = this.findActiveBillCustomer?.() || null;
                this.history[idx] = {
                    ...existingItem,
                    custAddress: undefined, custDistrict: undefined, custState: undefined,
                    ...billPlaceFields(placeCust),
                    customerId: this.findCustomerIdForBill(cName, cPhone) || existingItem.customerId || null,
                    updatedAt: new Date().toISOString(),
                    billNo: currentBillNo,
                    billDate: currentBillDate,
                    custName: cName,
                    custPhone: cPhone,
                    custLocation: cLoc,
                    custGst: res.gstEnabled ? cGst : '',
                    payments: existingPayments,
                    snapshot: snapCopy
                };
                ['custAddress', 'custDistrict', 'custState'].forEach((k) => { if (this.history[idx][k] === undefined) delete this.history[idx][k]; });
                if (removedPaymentIds.length) this.history[idx].removedPaymentIds = [...new Set(removedPaymentIds)];
                else delete this.history[idx].removedPaymentIds;
                const billed = linkBooking(this, this.history[idx], false); // a quotation from a booking that is a Final Bill now takes its advances
                applyAgentBooking(this, this.history[idx]); // agent + his commission payment (features/agents)
                applyHire(this, this.history[idx]); // what the hired rig costs us (features/hire)
                this.syncBillPaymentSnapshot(this.history[idx]);
                const overpaid = this.getBillOverpaidAmount(this.history[idx]);
                this.saveToStorage(STORAGE_KEYS.history, this.history, []); // replaced, not edited in place
                billed();
                this.rememberOpenPays(this.history[idx]);
                this.isBillPreviewOpen = true;
                this.isBillSavedAndReadyToShare = true;
                if (postSaveBannerTitle) {
                    postSaveBannerTitle.textContent = `Bill #${currentBillNo} Updated & Saved!`;
                }
                this.updateSavedBillViewModeUI();
                this.renderHistoryList();
                this.renderCustomerDirectory();
                this.renderCustomerSiteSuggestions();
                this.renderSavedExtrasUI({ showDropdown: false });
                this.renderSavedNotesUI();
                this.calculateAndRender();
                this.applyBrandToUI();
                this.persistCurrentSession();
                this.updateAdvanceFieldLock(this.history[idx]);
                // The preview's title bar already says "Saved · #…" (1-B); a message only when it adds something.
                if (overpaid > 0) this.showToast(`⚠️ Updated #${currentBillNo}, but ${this.formatINR(overpaid)} more was received than the new total. Check Payments.`);
                else if (numberNote || !this.isBillPreviewPopupOpen()) this.showToast(`✅ Updated Bill #${currentBillNo}${numberNote} (${cName}) — Ready to Share!`);
                return;
            }
        }

        // 3. Normal New Bill / Quotation Save -> Save to Bill Book & unlock Share Options!
        // Never save two bills with the same number (e.g. after the counter was set back).
        if (this.history.some(h => h.billNo === currentBillNo)) {
            const takenNo = currentBillNo;
            setBillNo(this.getNextAutoDocNumber(res.docType));
            numberNote = ` (#${takenNo} was already used)`;
        }
        const newId = Date.now().toString();
        const initialPayments = [];
        if ((res.advancePaidAmount || 0) > 0) {
            // Who took the advance: it counts in their cash in hand (cashMath), like a Cash payment.
            const taker = currentUser();
            initialPayments.push({
                id: 'adv_' + newId,
                date: currentBillDate,
                amount: Math.round(res.advancePaidAmount),
                ...advanceModeFields(res.advancePaidBy),
                note: 'Initial Advance on Bill',
                isAdvance: true,
                createdAt: new Date().toISOString(),
                ...(taker ? { by: { id: taker.id, name: taker.name || '' } } : {})
            });
        }
        const record = {
            id: newId,
            createdAt: new Date().toISOString(),
            billNo: currentBillNo,
            billDate: currentBillDate,
            custName: cName,
            custPhone: cPhone,
            custLocation: cLoc,
            custGst: res.gstEnabled ? cGst : '',
            ...billPlaceFields(this.findActiveBillCustomer?.() || null), // address, district, state as they were on this day
            customerId: this.findCustomerIdForBill(cName, cPhone),
            payments: initialPayments,
            snapshot: { ...JSON.parse(JSON.stringify(res)), rates: ratesForSnapshot(this.rates) }
        };
        // With rigs (cloud), a new bill belongs to the rig selected on this phone.
        const rig = getCurrentRig();
        if (rig) record.rigId = rig.id;
        // ...and shows who made it (owner, partner, manager or driver).
        const me = currentUser();
        if (me) record.createdBy = { id: me.id, name: me.name, role: me.role };
        const billed = linkBooking(this, record, true); // from a booking: its advances, each with its own day (features/bookings)
        applyAgentBooking(this, record); // booked through an agent (features/agents)
        applyHire(this, record); // drilled by a hired rig (features/hire)
        this.syncBillPaymentSnapshot(record);

        this.history.unshift(record);
        this.saveToStorage(STORAGE_KEYS.history, this.history, []); // a new bill only
        billed();

        // Compute next auto sequence in brand storage while keeping current saved bill active on screen
        this.getNextAutoDocNumber(this.state.docType);
        this.saveToStorage(STORAGE_KEYS.brand, this.brand);

        this.loadedHistoryBillId = record.id;
        this.rememberOpenPays(record);
        this.isSavedBillReadOnly = false;
        this.isBillPreviewOpen = true;
        this.isBillSavedAndReadyToShare = true;
        if (postSaveBannerTitle) {
            postSaveBannerTitle.textContent = `Bill #${currentBillNo} Saved to Bill Book!`;
        }

        this.updateSavedBillViewModeUI();
        this.updateBillPhoneValidationUI(false);
        this.renderCustomerSiteSuggestions();
        this.renderSavedExtrasUI({ showDropdown: false });
        this.renderSavedNotesUI();
        this.calculateAndRender();
        this.renderHistoryList();
        this.renderCustomerDirectory();
        this.applyBrandToUI();
        this.persistCurrentSession();
        if (numberNote || !this.isBillPreviewPopupOpen()) this.showToast(`💾 Saved #${currentBillNo}${numberNote} (${cName})! Share options unlocked below.`);
    }

    /** The bill preview popup is on screen (its title bar shows the saved state). */
    isBillPreviewPopupOpen() {
        return typeof document !== 'undefined' && !!document.documentElement?.classList?.contains('bpp-open');
    }

    toLocalYMD(d) {
        const yr = d.getFullYear();
        const mo = String(d.getMonth() + 1).padStart(2, '0');
        const da = String(d.getDate()).padStart(2, '0');
        return `${yr}-${mo}-${da}`;
    }

    getHistoryItemDateStr(item) {
        if (!item) return '';
        if (item.billDate && /^\d{4}-\d{2}-\d{2}/.test(item.billDate)) {
            return item.billDate.slice(0, 10);
        }
        if (item.createdAt) {
            const dt = new Date(item.createdAt);
            if (!isNaN(dt.getTime())) {
                return this.toLocalYMD(dt);
            }
        }
        return '';
    }

    matchesHistoryDateFilter(item) {
        const preset = this.historyDatePreset || 'all';
        if (preset === 'all') return true;

        const itemDate = this.getHistoryItemDateStr(item);
        if (!itemDate) return false;

        const now = new Date();
        const todayStr = this.toLocalYMD(now);

        if (preset === 'today') {
            return itemDate === todayStr;
        }
        if (preset === 'yesterday') {
            const yest = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
            return itemDate === this.toLocalYMD(yest);
        }
        if (preset === '7d') {
            const sevenAgo = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);
            return itemDate >= this.toLocalYMD(sevenAgo) && itemDate <= todayStr;
        }
        if (preset === 'month') {
            return itemDate.startsWith(todayStr.slice(0, 7));
        }
        if (preset === 'custom') {
            const from = (this.historyDateFrom || '').trim();
            const to = (this.historyDateTo || '').trim();
            if (from && itemDate < from) return false;
            if (to && itemDate > to) return false;
            return true;
        }
        return true;
    }

    /** Short label of the active date filter for the result line ('' when all dates). */
    getActiveDateFilterLabel() {
        const preset = this.historyDatePreset || 'all';
        if (preset === 'today') return 'Today';
        if (preset === 'yesterday') return 'Yesterday';
        if (preset === '7d') return 'Last 7 days';
        if (preset === 'month') return 'This month';
        if (preset === 'custom') {
            const fmt = (d) => (d ? this.formatPaymentDateDisplay(d) : '');
            const from = fmt((this.historyDateFrom || '').trim());
            const to = fmt((this.historyDateTo || '').trim());
            if (from && to) return `${from} – ${to}`;
            if (from) return `From ${from}`;
            if (to) return `Until ${to}`;
            return 'Custom dates';
        }
        return '';
    }

    resetHistoryFilters(render = true) {
        this.historyPayFilter = 'all';
        this.historyDatePreset = 'all';
        this.historyPage = 1;
        this.historyDateFrom = '';
        this.historyDateTo = '';
        const fromEl = document.getElementById('historyDateFrom');
        const toEl = document.getElementById('historyDateTo');
        if (fromEl) fromEl.value = '';
        if (toEl) toEl.value = '';
        if (render) {
            this.renderHistoryList(document.getElementById('historySearchInput')?.value || '');
        }
    }

    syncHistoryFilterUI() {
        const docFilter = this.historyDocFilter === 'QUOTATION' ? 'QUOTATION' : 'INVOICE';
        this.historyDocFilter = docFilter;

        const allInvoices = (this.history || []).filter(h => (h.snapshot?.docType || 'QUOTATION') === 'INVOICE');
        const allQuotes = (this.history || []).filter(h => (h.snapshot?.docType || 'QUOTATION') === 'QUOTATION');
        const unpaidInvoices = allInvoices.filter(h => this.isBillItemUnpaid(h));

        // 1. Sub-tab counts
        const billsTabCountEl = document.getElementById('histBillsTabCount');
        if (billsTabCountEl) billsTabCountEl.textContent = allInvoices.length;
        const quotesTabCountEl = document.getElementById('histQuotesTabCount');
        if (quotesTabCountEl) quotesTabCountEl.textContent = allQuotes.length;
        const unpaidQuickCountEl = document.getElementById('histUnpaidQuickCount');
        if (unpaidQuickCountEl) unpaidQuickCountEl.textContent = unpaidInvoices.length;

        // 2. Sub-Tab Switcher (Bills · GST bills · Quotations). The GST tab shows once the business has a
        //    GSTIN or a GST bill; its own month bar, totals and Download replace the filters.
        const gstBills = allInvoices.filter((h) => h.snapshot?.gstEnabled);
        const gstTab = document.getElementById('histSubTabGstBtn');
        const gstTabOn = Boolean(gstTab) && (gstBills.length > 0 || this.hasBusinessGstin?.());
        if (gstTab) gstTab.hidden = !gstTabOn;
        if (!gstTabOn || docFilter !== 'INVOICE') this.historyGstView = false;
        const gstView = Boolean(this.historyGstView);
        const gstCountEl = document.getElementById('histGstTabCount');
        if (gstCountEl) gstCountEl.textContent = gstBills.length;
        document.querySelectorAll('#historyDocTabSwitcher .bq-tab-btn').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.doctab === (gstView ? 'GST' : docFilter));
        });
        document.getElementById('historyDocTabSwitcher')?.classList.toggle('has-three', gstTabOn);
        const filterBar = document.querySelector('#tab-history .hf-bar');
        if (filterBar) filterBar.style.display = gstView ? 'none' : '';
        const gstPanel = document.getElementById('gstBillsPanel');
        if (gstPanel) gstPanel.hidden = !gstView;

        const allQuickCountEl = document.getElementById('histAllQuickCount');
        if (allQuickCountEl) allQuickCountEl.textContent = allInvoices.length;
        const paidQuickCountEl = document.getElementById('histPaidQuickCount');
        if (paidQuickCountEl) paidQuickCountEl.textContent = allInvoices.length - unpaidInvoices.length;

        // 3. Search placeholder; the payment switch and "Highest due" sort are for Bills only
        const searchInputEl = document.getElementById('historySearchInput');
        if (searchInputEl) {
            searchInputEl.placeholder = docFilter === 'QUOTATION'
                ? 'Search name, phone, quote #'
                : 'Search name, phone, bill #';
        }
        const quickPayPills = document.getElementById('historyPaymentQuickPills');
        if (quickPayPills) quickPayPills.hidden = docFilter !== 'INVOICE';

        // 4. Payment switch
        const payFilter = this.historyPayFilter || 'all';
        document.querySelectorAll('#historyPaymentQuickPills [data-payfilter]').forEach(btn => {
            const on = btn.dataset.payfilter === payFilter;
            btn.classList.toggle('active', on);
            btn.setAttribute?.('aria-checked', on ? 'true' : 'false');
        });

        // 5. Date chips + custom range (shown only for Custom)
        const datePreset = this.historyDatePreset || 'all';
        document.querySelectorAll('#historyDatePresetPills [data-datepreset]').forEach(btn => {
            const on = btn.dataset.datepreset === datePreset;
            btn.classList.toggle('active', on);
            btn.setAttribute?.('aria-checked', on ? 'true' : 'false');
        });
        const customRow = document.getElementById('historyCustomDateRow');
        if (customRow) customRow.hidden = datePreset !== 'custom';

        // 6. Sort: "Highest due" only makes sense for bills
        const sortSel = document.getElementById('historySortSelect');
        if (docFilter !== 'INVOICE' && this.historySort === 'due') this.historySort = 'newest';
        if (sortSel) {
            sortSel.value = this.historySort || 'newest';
            const dueOpt = sortSel.querySelector?.('option[value="due"]');
            if (dueOpt) dueOpt.hidden = docFilter !== 'INVOICE';
        }

        // 7. Clear shows when a payment or date filter is on
        const clearBtn = document.getElementById('resetHistoryFiltersBtn');
        if (clearBtn) clearBtn.hidden = !((docFilter === 'INVOICE' && payFilter !== 'all') || datePreset !== 'all');
    }

    /** Result line above the list: "3 bills · Unpaid · Last 7 days" */
    renderHistoryFilterSummary(count, docFilter) {
        const el = document.getElementById('historyFilterSummary');
        if (!el) return;
        const isQuote = docFilter === 'QUOTATION';
        const noun = isQuote ? (count === 1 ? 'quotation' : 'quotations') : (count === 1 ? 'bill' : 'bills');
        const parts = [`${count} ${noun}`];
        const pay = this.historyPayFilter || 'all';
        if (!isQuote && pay !== 'all') parts.push(pay === 'paid' ? 'Paid' : 'Unpaid');
        const dateLbl = this.getActiveDateFilterLabel();
        if (dateLbl) parts.push(dateLbl);
        el.textContent = parts.join(' · ');
    }

    /** Billed / received / due over every final bill (not quotations), shown above the bill list. */
    renderHistoryTotals() {
        let billed = 0;
        let received = 0;
        let due = 0;
        for (const item of this.history || []) {
            if ((item.snapshot?.docType || 'QUOTATION') !== 'INVOICE') continue;
            billed += Math.round(item.snapshot.grandTotal || 0);
            received += this.getBillPaidAmount(item);
            due += this.getBillPendingAmount(item);
        }
        const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = this.formatINR(v); };
        set('histTotalBilled', billed);
        set('histTotalReceived', received);
        set('histTotalDue', due);
        const strip = document.getElementById('historyTotalsStrip');
        if (strip) strip.hidden = billed === 0;
    }

    renderHistoryList(query = '') {
        this.syncHistoryFilterUI();
        this.renderHistoryTotals();
        const listEl = document.getElementById('savedBillsList');
        if (!listEl) return;

        const docFilter = this.historyDocFilter === 'QUOTATION' ? 'QUOTATION' : 'INVOICE';
        const payFilter = this.historyPayFilter || 'all';
        const q = (query || '').toLowerCase().trim();
        // Several rigs: filter the bill book by rig (hidden for single-rig companies).
        this.historyRigFilter = ensureRigFilterUI(listEl, this.historyRigFilter, (v) => {
            this.historyRigFilter = v;
            this.historyPage = 1;
            this.renderHistoryList(document.getElementById('historySearchInput')?.value || '');
        });

        const gstView = Boolean(this.historyGstView);
        const gstMonth = gstView ? this.getGstMonth?.() : '';
        const filtered = (this.history || []).filter(item => {
            const docTag = item.snapshot?.docType || 'QUOTATION';
            if (docTag !== docFilter) return false;
            if (!matchesRigFilter(item, this.historyRigFilter)) return false;
            // GST bills tab: GST final bills of the month picked there; the other filters do not apply.
            if (gstView) return Boolean(item.snapshot?.gstEnabled) && this.getHistoryItemDateStr(item).slice(0, 7) === gstMonth;

            if (docFilter === 'INVOICE') {
                const isUnpaid = this.isBillItemUnpaid(item);
                if (payFilter === 'unpaid' && !isUnpaid) return false;
                if (payFilter === 'paid' && isUnpaid) return false;
            }

            if (!this.matchesHistoryDateFilter(item)) return false;

            if (!q) return true;
            return (
                (item.custName || '').toLowerCase().includes(q) ||
                (item.custPhone || '').toLowerCase().includes(q) ||
                (item.custLocation || '').toLowerCase().includes(q) ||
                (item.billNo || '').toLowerCase().includes(q) ||
                (item.billDate || '').toLowerCase().includes(q)
            );
        });

        // Sort (owner, 2 Dec 2026: "due wise sorting"). Stored order is newest first.
        const sortMode = gstView ? 'newest' : (this.historySort || 'newest');
        if (sortMode === 'oldest') {
            filtered.reverse();
        } else if (sortMode === 'due' && docFilter === 'INVOICE') {
            const dueOf = new Map(filtered.map(item => [item, this.getBillPendingAmount(item)]));
            filtered.sort((a, b) => dueOf.get(b) - dueOf.get(a)); // stable: same due keeps newest first
        }
        this.renderHistoryFilterSummary(filtered.length, docFilter);
        if (gstView) this.renderGstPanel?.(filtered);

        const clearAllBtn = document.getElementById('clearAllHistoryBtn');
        if (clearAllBtn) clearAllBtn.style.display = (this.history || []).length ? '' : 'none';

        if (filtered.length === 0 && gstView) {
            listEl.innerHTML = '<p class="gp-empty">No GST bills in this month. Use ‹ › to see another month.</p>';
            return;
        }
        if (filtered.length === 0) {
            const isQuoteTab = docFilter === 'QUOTATION';
            const hasActiveFilters = (docFilter === 'INVOICE' && payFilter !== 'all') || (this.historyDatePreset && this.historyDatePreset !== 'all') || Boolean(q);
            const hasAnyOfType = (this.history || []).some(item => (item.snapshot?.docType || 'QUOTATION') === docFilter);
            if (!hasAnyOfType && !q) {
                listEl.innerHTML = `
                    <div class="empty-state-card">
                        <div class="empty-state-icon">${isQuoteTab ? '📋' : '🧾'}</div>
                        <p class="empty-state-title">${isQuoteTab ? 'No quotations yet' : 'No bills yet'}</p>
                        <p class="empty-state-sub">${isQuoteTab ? 'Quotations you share with customers will appear here.' : 'Saved final bills, payments and pending dues will appear here.'}</p>
                        <button type="button" class="btn-chip-primary" id="emptyStateNewBillBtn">＋ Create ${isQuoteTab ? 'Quotation' : 'Bill'}</button>
                    </div>
                `;
                // "Create Quotation" opens New Bill already set to Quotation; the next "New Bill" is a Final Bill again.
                document.getElementById('emptyStateNewBillBtn')?.addEventListener('click', () => {
                    this.startNewBill({ fresh: true, quiet: true });
                    if (isQuoteTab) document.querySelector('#docTypePills .doc-pill[data-doc="QUOTATION"]')?.click();
                });
                return;
            }
            listEl.innerHTML = `
                <div style="text-align:center; padding: 28px 14px;">
                    <p class="page-sub" style="margin-bottom: 8px; font-weight: 700;">
                        ${isQuoteTab
                            ? 'No quotations found.'
                            : (payFilter === 'unpaid'
                                ? '🎉 No unpaid / pending bills found!'
                                : 'No bills found matching your filter.')}
                    </p>
                    ${hasActiveFilters
                        ? `<button type="button" class="btn-outline-sm" id="emptyStateClearHistFiltersBtn" style="margin: 0 auto;">↺ Show All ${isQuoteTab ? 'Quotations' : 'Bills'}</button>`
                        : ''}
                </div>
            `;
            document.getElementById('emptyStateClearHistFiltersBtn')?.addEventListener('click', () => {
                const sInp = document.getElementById('historySearchInput');
                if (sInp) sInp.value = '';
                this.resetHistoryFilters(true);
            });
            return;
        }

        const pageSize = 40;
        const pageCount = this.historyPage || 1;
        const sliced = filtered.slice(0, pageCount * pageSize);

        let html = sliced.map(item => {
            const snap = item.snapshot || {};
            const isInvoice = (snap.docType || 'QUOTATION') === 'INVOICE';
            const paidAmt = this.getBillPaidAmount(item);
            const pendingAmt = this.getBillPendingAmount(item);
            const hasDue = pendingAmt > 0;
            const displayCust = (item.custName && item.custName !== 'Walk-in Customer') ? item.custName : 'Direct Bill';
            const dateStr = this.getHistoryItemDateStr(item);
            const dateTxt = dateStr ? this.formatPaymentDateDisplay(dateStr) : '';
            const payEntries = this.getBillPaymentEntries(item);
            const depthTxt = snap.totalDepth ? `${depthText(snap)}${snap.boreDia ? ` · ${snap.boreDia}` : ''}` : '';
            const placeTxt = (item.custLocation || '').trim();
            const payCount = payEntries.length;

            return `
            <div class="khata-card clickable-bill-card bl-card" data-billid="${item.id}">
                <div class="bl-top">
                    <div class="bl-main">
                        <div class="party-name bl-name">${this.escapeHtml(displayCust)}</div>
                        <div class="party-meta bl-meta">
                            <span class="bl-no">#${this.escapeHtml(item.billNo)}</span>${dateTxt ? `<span class="bl-dot">·</span><span>${this.escapeHtml(dateTxt)}</span>` : ''}
                        </div>
                        ${placeTxt || depthTxt ? `<div class="bl-meta bl-site">${placeTxt ? `<span class="bl-place">${this.escapeHtml(placeTxt)}</span>` : ''}${placeTxt && depthTxt ? '<span class="bl-dot">·</span>' : ''}${depthTxt ? `<span>${this.escapeHtml(depthTxt)}</span>` : ''}</div>` : ''}
                        ${((b) => b ? `<div class="bl-badges">${b}</div>` : '')(rigBadgeHtml(item, (v) => this.escapeHtml(v)) + makerBadgeHtml(item, (v) => this.escapeHtml(v)))}
                    </div>
                    <div class="khata-amounts bl-amt">
                        <span class="khata-main-amt">${this.formatINR(snap.grandTotal)}</span>
                        ${isInvoice
                            ? (hasDue
                                ? `<span class="status-pill due static-badge">Due ${this.formatINR(pendingAmt)}</span>`
                                : `<span class="status-pill paid static-badge">Paid</span>`)
                            : (item.billedAs?.billNo
                                ? `<span class="status-pill paid static-badge">Billed #${this.escapeHtml(item.billedAs.billNo)}</span>`
                                : `<span class="status-pill quote static-badge">Quotation</span>`)
                        }
                    </div>
                </div>
                <div class="khata-actions bl-actions">
                    <span class="khata-Quick-stats">
                        ${isInvoice
                            ? (paidAmt > 0
                                ? `<span class="bl-rec-lbl">Received${payCount > 1 ? ` · ${payCount} payments` : ''}</span> <strong>${this.formatINR(paidAmt)}</strong>`
                                : '<span class="bl-rec-lbl">No payment yet</span>')
                            : (paidAmt > 0
                                ? `<span class="bl-rec-lbl">Advance</span> <strong>${this.formatINR(paidAmt)}</strong>`
                                : '<span class="bl-rec-lbl">No advance yet</span>')
                        }
                    </span>
                    <div class="khata-btn-group">
                        ${isInvoice
                            ? `<button type="button" class="btn-record-pay-xs ${hasDue ? 'has-due-btn' : ''} hist-record-pay-btn" data-id="${item.id}" title="Record Payment">${hasDue ? '＋ Payment' : 'Payments'}</button>`
                            : ''
                        }
                        <button type="button" class="btn-wa-xs hist-wa-btn" data-id="${item.id}" title="Preview & Send on WhatsApp" aria-label="Send on WhatsApp">
                            <svg class="wa-real-svg" viewBox="0 0 24 24" width="14" height="14" fill="currentColor">
                                <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.82 11.82 0 00-3.48-8.413z"/>
                            </svg>
                        </button>
                        <button type="button" class="btn-secondary-sm hist-detail-btn" data-id="${item.id}" aria-label="Details of #${this.escapeHtml(item.billNo)}" title="Details"><span class="hd-txt">Details</span><svg class="hd-chev" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg></button>
                        <button type="button" class="btn-danger-xs hist-del-btn${canAsk(this, 'bill_delete') && can('bills') ? ' is-ask' : ''}" data-id="${item.id}" title="Delete" aria-label="Delete ${isInvoice ? 'bill' : 'quotation'} #${this.escapeHtml(item.billNo)}">${TRASH_SVG}</button>
                    </div>
                </div>
            </div>
        `;
        }).join('');

        if (filtered.length > sliced.length) {
            const remaining = filtered.length - sliced.length;
            html += `
                <div class="pagination-load-more-wrap">
                    <button type="button" class="btn-pagination-load-more" id="historyLoadMoreBtn">
                        <span>Load More (${remaining} remaining)</span>
                        <span>↓</span>
                    </button>
                    <span class="pagination-count-sub">Showing ${sliced.length} of ${filtered.length} ${docFilter === 'QUOTATION' ? 'quotations' : 'bills'}</span>
                </div>
            `;
        }

        listEl.innerHTML = html;

        listEl.querySelectorAll('.clickable-bill-card').forEach(card => {
            card.addEventListener('click', () => {
                this.openBillDetailModal(card.dataset.billid);
            });
        });

        listEl.querySelectorAll('.hist-record-pay-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                this.openRecordPaymentModal(btn.dataset.id);
            });
        });

        listEl.querySelectorAll('.hist-wa-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                this.shareSavedHistoryBillOnWhatsApp(btn.dataset.id);
            });
        });

        listEl.querySelectorAll('.hist-detail-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                this.openBillDetailModal(btn.dataset.id);
            });
        });

        listEl.querySelectorAll('.hist-del-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const delId = btn.dataset.id;
                const origIdx = this.history.findIndex(h => h.id === delId);
                if (origIdx === -1) return;
                const deletedBill = JSON.parse(JSON.stringify(this.history[origIdx]));
                const custTitle = (deletedBill.custName && deletedBill.custName !== 'Walk-in Customer') ? deletedBill.custName : 'Direct Bill';
                const amtStr = this.formatINR(deletedBill.snapshot?.grandTotal || 0);
                const isQuote = (deletedBill.snapshot?.docType || 'QUOTATION') === 'QUOTATION';
                // Staff ask; the server deletes it when the owner says yes.
                if (!isOwnerOrLocal()) {
                    if (canAsk(this, 'bill_delete')) askOwner(this, { kind: 'bill_delete', bill: delId, info: { billNo: deletedBill.billNo, cust: custTitle, total: Math.round(Number(deletedBill.snapshot?.grandTotal) || 0) } });
                    return;
                }

                this.confirmDeleteModal({
                    title: isQuote ? 'Delete Quotation?' : 'Delete Bill?',
                    itemLabel: `${isQuote ? '📋' : '🧾'} #${deletedBill.billNo} — ${custTitle} (${amtStr})`,
                    message: `Are you sure you want to delete this ${isQuote ? 'quotation' : 'bill'}?`,
                    onConfirm: () => {
                        this.history = this.history.filter(h => h.id !== delId);
                        if (this.loadedHistoryBillId === delId) {
                            this.exitSavedBillMode(true);
                        }
                        this.saveToStorage(STORAGE_KEYS.history, this.history, []);
                        this.renderHistoryList(document.getElementById('historySearchInput')?.value || '');
                        this.renderCustomerDirectory();
                        this.applyBrandToUI();

                        binAdd('bill', [deletedBill]);
                        this.showUndoToast(`🗑️ Deleted #${deletedBill.billNo}`, () => {
                            binRemove('bill', [deletedBill.id]);
                            if (!this.history.some(h => h.id === deletedBill.id)) {
                                const insertAt = Math.min(origIdx, this.history.length);
                                this.history.splice(insertAt, 0, deletedBill);
                                this.saveToStorage(STORAGE_KEYS.history, this.history, []);
                                this.renderHistoryList(document.getElementById('historySearchInput')?.value || '');
                                this.renderCustomerDirectory();
                                this.applyBrandToUI();
                            }
                        });
                    }
                });
            });
        });

        document.getElementById('historyLoadMoreBtn')?.addEventListener('click', () => {
            this.historyPage = (this.historyPage || 1) + 1;
            this.renderHistoryList(query);
        });
    }

    /** What the Advance box of the bill on screen started with (saveCurrentBillToHistory). */
    rememberOpenPays(item) {
        this.openPays = {
            id: item.id, ids: (Array.isArray(item.payments) ? item.payments : []).map((p) => p?.id),
            adv: Math.round(item.snapshot?.advancePaidAmount || 0), by: advancePaidByOf(item) || 'cash'
        };
    }

    loadBillFromHistory(id, viewOnly = true, switchAndScroll = true) {
        const item = this.history.find(h => h.id === id);
        if (!item) return;
        const s = item.snapshot;

        // Show and edit the bill with the prices it was billed at, not today's rates.
        if (!this.loadedHistoryBillId) this.state.diaBeforeSaved = this.state.boreDia; // the next new bill keeps its own size
        this.useSavedBillRates(s);
        this.loadedHistoryBillId = item.id;
        this.rememberOpenPays(item);
        this.isSavedBillReadOnly = Boolean(viewOnly);
        this.state = {
            ...this.state,
            ...(s || {}),
            custName: item.custName || s?.custName || "",
            custPhone: item.custPhone || s?.custPhone || "",
            custLocation: item.custLocation || s?.custLocation || "",
            // Only drilling-only bills carry pvc7Mode; every other bill is "with pipe".
            pvc7Mode: s?.pvc7Mode === 'drill' ? 'drill' : 'pipe',
            pvc7DrillRate: s?.pvc7Mode === 'drill' ? (Number(s.pvc7Rate) || 0) : 0,
            hammerOff: hammerOffOf(s),
            hammerEach: Number(s?.hammerEach) || 0,
            loadedHistoryBillId: item.id,
            isSavedBillReadOnly: Boolean(viewOnly)
        };

        document.getElementById('billNoInput').value = item.billNo;
        document.getElementById('billDateInput').value = item.billDate;
        document.getElementById('custName').value = (!item.custName || item.custName === 'Walk-in Customer') ? '' : item.custName;
        document.getElementById('custPhone').value = this.formatPhoneWithCountryCode(item.custPhone || '');
        document.getElementById('custLocation').value = item.custLocation || '';
        const custGstEl = document.getElementById('custGstInput');
        if (custGstEl) {
            custGstEl.value = (item.custGst || s.custGst || '').trim().toUpperCase();
        }

        // Older bills have no items / payment discount: never keep the previous bill's.
        this.state.extraItems = Array.isArray(s.extraItems) ? s.extraItems.filter((it) => it?.id !== 'pvc5').map((it) => ({ ...it })) : []; // 5" casing has its own box
        this.state.paymentDiscount = Math.round(Number(s.paymentDiscount) || 0);
        this.renderExtraItemsUI();

        this.state.drillingType = s.drillingType || 'new';
        document.querySelectorAll('#drillingTypeToggle .mini-seg-btn').forEach(b => {
            b.classList.toggle('active', b.dataset.type === this.state.drillingType);
        });
        document.getElementById('oldBoreRow').style.display = this.state.drillingType === 'repair' ? 'block' : 'none';

        this.state.docType = s.docType === 'INVOICE' ? 'INVOICE' : 'QUOTATION';
        document.querySelectorAll('#docTypePills .doc-pill').forEach(pill => {
            pill.classList.toggle('active', pill.dataset.doc === this.state.docType);
        });

        this.state.boreDia = s.boreDia || '6.5"';
        document.querySelectorAll('#boreDiaPills .dia-pill').forEach(p => {
            p.classList.toggle('active', p.dataset.dia === this.state.boreDia);
        });

        document.getElementById('totalDepth').value = s.totalDepth > 0 ? s.totalDepth : '';
        document.getElementById('oldBoreDepth').value = s.oldBoreDepth > 0 ? s.oldBoreDepth : '';
        const savedFlushRate = s.oldBoreRate || (Array.isArray(s.slabDetails) && s.slabDetails[0]?.slabIndex === -1 ? s.slabDetails[0].rate : null) || this.rates.oldBoreRate || 40;
        this.rates.oldBoreRate = savedFlushRate;
        if (document.getElementById('oldBoreRateInput')) {
            document.getElementById('oldBoreRateInput').value = savedFlushRate;
        }
        document.getElementById('baseDrillingRate').value = s.baseDrillingRate || this.rates.baseDrillingRate || 90;
        document.getElementById('pvc7Length').value = s.pvc7Length > 0 ? s.pvc7Length : '';
        document.getElementById('pvc10Length').value = s.pvc10Length > 0 ? s.pvc10Length : '';
        if (document.getElementById('pvc7RateInput')) {
            document.getElementById('pvc7RateInput').value = s.pvc7Rate || this.rates.pvc7Rate || 400;
        }
        if (document.getElementById('pvc10RateInput')) {
            document.getElementById('pvc10RateInput').value = s.pvc10Rate || this.rates.pvc10Rate || 700;
        }
        if (document.getElementById('billBoreBataInput')) {
            document.getElementById('billBoreBataInput').value = s.boreBataCost !== undefined ? s.boreBataCost : (this.rates.boreBataRate ?? 2000);
        }
        if (s.slabBufferFt !== undefined) {
            this.rates.slabBufferFt = s.slabBufferFt;
        }
        if (document.getElementById('drillingSlabBufferInput')) {
            document.getElementById('drillingSlabBufferInput').value = this.rates.slabBufferFt ?? 5;
        }
        // 5" casing and several bores: only on the bills that have them, never left over from the last one.
        this.state.pvc5Length = Number(s.pvc5Length) || 0;
        document.getElementById('pvc5Length').value = s.pvc5Length > 0 ? s.pvc5Length : '';
        document.getElementById('pvc5RateInput').value = s.pvc5Rate || this.rates.pvc5Rate || PVC5_RATE;
        this.clearBores();
        if (savedBores(s).length) {
            this.state.bores = savedBores(s).map(cleanBore);
            this.state.openBore = 0;
            this.fillBoreBoxes(this.state.bores[0]);
        }
        document.getElementById('gstEnabledToggle').checked = Boolean(s.gstEnabled);
        const custGstRow = document.getElementById('custGstInlineRow');
        if (custGstRow) {
            custGstRow.style.display = s.gstEnabled ? 'flex' : 'none';
        }

        document.getElementById('collarCapCost').value = s.collarCapCost > 0 ? s.collarCapCost : '';
        document.getElementById('transportSurveyCost').value = s.transportSurveyCost > 0 ? s.transportSurveyCost : '';
        document.getElementById('customExtraLabel').value = s.customExtraLabel || '';
        document.getElementById('customExtraAmount').value = s.customExtraAmount > 0 ? s.customExtraAmount : '';
        document.getElementById('discountAmount').value = s.discountAmount > 0 ? s.discountAmount : '';
        document.getElementById('advancePaidAmount').value = s.advancePaidAmount > 0 ? s.advancePaidAmount : '';
        const paidByEl = document.getElementById('advancePaidBy');
        if (paidByEl) paidByEl.value = advancePaidByOf(item);
        this.updateAdvanceFieldLock(item);
        const noteEl = document.getElementById('billCustomNoteInput');
        if (noteEl) noteEl.value = s.customNote || '';
        const notesDrawer = document.getElementById('billNotesDrawer');
        if (notesDrawer) notesDrawer.style.display = s.customNote ? 'block' : 'none';

        this.isBillPreviewOpen = Boolean(viewOnly);
        this.isBillSavedAndReadyToShare = Boolean(viewOnly);

        if (switchAndScroll) {
            this.switchTab('tab-bill', true, true);
        }
        this.applyBrandToUI();
        this.updateSavedBillViewModeUI();
        this.updateBillPhoneValidationUI(false);
        this.renderCustomerSiteSuggestions();
        this.renderSavedExtrasUI({ showDropdown: false });
        this.renderSavedNotesUI();
        this.calculateAndRender();
        if (switchAndScroll) {
            this.showToast(viewOnly ? `👁️ Viewing #${item.billNo} (Tap "Edit Bill" to modify)` : `✏️ Editing #${item.billNo}`);
            if (viewOnly) {
                setTimeout(() => {
                    const rcptWrap = document.getElementById('billReceiptPreviewWrapper');
                    if (rcptWrap) {
                        rcptWrap.style.display = 'block';
                        rcptWrap.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }
                }, 100);
            }
        }
    }

    updateSavedBillViewModeUI() {
        const banner = document.getElementById('savedBillModeBanner');
        const formsBox = document.getElementById('billEditorFormsContainer');
        const liveBar = document.getElementById('stickyLiveBar');
        const badgeEl = document.getElementById('savedBillModeBadge');
        const titleEl = document.getElementById('savedBillModeTitle');
        const toggleTxt = document.getElementById('toggleSavedBillEditText');
        const saveTitle = document.getElementById('saveBillBtnTitle');
        const saveSub = document.getElementById('saveBillBtnSub');

        const isBillTab = document.getElementById('tab-bill')?.classList.contains('active');

        if (!this.loadedHistoryBillId) {
            if (banner) banner.style.display = 'none';
            if (formsBox) formsBox.style.display = 'block';
            if (liveBar) liveBar.style.display = isBillTab ? 'block' : 'none';
            if (saveTitle) saveTitle.textContent = 'Confirm & Save Bill';
            if (saveSub) saveSub.textContent = 'Save to Bills to unlock Share';
            this.syncIosTopSafeBarColor();
            this.goToWizardStep(this.currentWizardStep || 1, false);
            return;
        }

        const item = this.history.find(h => h.id === this.loadedHistoryBillId);
        const bNo = document.getElementById('billNoInput')?.value || item?.billNo || 'Bill';
        const rawCust = document.getElementById('custName')?.value || item?.custName || '';
        const cName = (rawCust && rawCust !== 'Walk-in Customer') ? rawCust : 'Direct Bill';

        if (banner) banner.style.display = 'block';

        if (this.isSavedBillReadOnly) {
            banner?.classList.remove('is-editing');
            if (formsBox) formsBox.style.display = 'none';
            if (liveBar) liveBar.style.display = 'none';
            if (badgeEl) badgeEl.textContent = '👁️ Final View Only';
            if (titleEl) titleEl.textContent = `#${bNo} • ${cName}`;
            if (toggleTxt) toggleTxt.textContent = 'Edit Bill';
            if (saveTitle) saveTitle.textContent = '✏️ Edit This Bill';
            if (saveSub) saveSub.textContent = 'Tap to unlock & modify';
            this.isBillPreviewOpen = true;
            this.isBillSavedAndReadyToShare = true;
            this.syncIosTopSafeBarColor();
            this.syncProgressiveBillSections();
            const receiptWrap = document.getElementById("billReceiptPreviewWrapper");
            if (receiptWrap) receiptWrap.style.display = "block";
            const actionStage = document.getElementById("billPreviewActionStage");
            if (actionStage) actionStage.style.display = "block";
        } else {
            banner?.classList.add('is-editing');
            if (formsBox) formsBox.style.display = 'block';
            if (liveBar) liveBar.style.display = isBillTab ? 'block' : 'none';
            if (badgeEl) badgeEl.textContent = this.isBillSavedAndReadyToShare ? '✅ Bill Saved' : '✏️ Editing Bill';
            if (titleEl) titleEl.textContent = `${this.isBillSavedAndReadyToShare ? 'Saved' : 'Editing'} #${bNo} • ${cName}`;
            if (toggleTxt) toggleTxt.textContent = 'Final View';
            if (saveTitle) saveTitle.textContent = `💾 Update #${bNo}`;
            if (saveSub) saveSub.textContent = 'Save changes to unlock Share';
            this.syncIosTopSafeBarColor();
            this.goToWizardStep(this.currentWizardStep || 1, false);
        }
    }

    exitSavedBillMode(resetInputs = true) {
        this.restoreLiveRates();
        if (resetInputs) {
            this.clearBores();
            if (this.state.diaBeforeSaved) this.state.boreDia = this.state.diaBeforeSaved;
            document.querySelectorAll('#boreDiaPills .dia-pill').forEach((p) => p.classList.toggle('active', p.dataset.dia === this.state.boreDia));
        }
        delete this.state.diaBeforeSaved;
        // A new bill starts on the applied rate card, the same as after reopening the app. A price
        // typed into one bill (pipe ₹/ft, bata, base rate) used to carry into the next bill until reload.
        if (resetInputs && !this.isRateStudioOpen()) {
            this.applyRateProfileToBill(this.newBillCardId?.() || this.activeRateProfileId, false);
        }
        this.loadedHistoryBillId = null;
        this.isSavedBillReadOnly = false;
        this.isBillPreviewOpen = false;
        this.isBillSavedAndReadyToShare = false;
        this.state.gstEnabled = false;
        this.state.posCode = ''; // place of supply: back to "bore site state" for the next bill
        this.state.paymentDiscount = 0;
        this.updateAdvanceFieldLock(null);
        const gstToggle = document.getElementById('gstEnabledToggle');
        if (gstToggle) gstToggle.checked = false;
        const custGstRow = document.getElementById('custGstInlineRow');
        if (custGstRow) custGstRow.style.display = 'none';
        const dateInput = document.getElementById('billDateInput');
        if (dateInput) dateInput.value = this.toLocalYMD(new Date());

        if (resetInputs) {
            // Always default to Final Bill ('INVOICE') when starting a fresh bill
            this.state.docType = 'INVOICE';
            this.state.pvc7Mode = 'pipe';
            this.state.pvc7DrillRate = 0;
            this.state.hammerOff = false;
            this.state.hammerEach = 0;
            const p7r = document.getElementById('pvc7RateInput');
            if (p7r) p7r.value = this.rates.pvc7Rate || 400;
            document.querySelectorAll('#docTypePills .doc-pill').forEach(pill => {
                pill.classList.toggle('active', pill.dataset.doc === 'INVOICE');
            });
            document.getElementById('custName').value = '';
            document.getElementById('custPhone').value = '';
            document.getElementById('custLocation').value = '';
            const custGstEl = document.getElementById('custGstInput');
            if (custGstEl) custGstEl.value = '';
            document.getElementById('totalDepth').value = '';
            document.getElementById('oldBoreDepth').value = '';
            if (document.getElementById('drillingSlabBufferInput')) {
                document.getElementById('drillingSlabBufferInput').value = this.rates.slabBufferFt ?? 5;
            }
            document.getElementById('pvc5Length').value = '';
            document.getElementById('pvc7Length').value = '';
            document.getElementById('pvc10Length').value = '';
            document.getElementById('collarCapCost').value = '';
            document.getElementById('transportSurveyCost').value = '';
            document.getElementById('customExtraLabel').value = '';
            document.getElementById('customExtraAmount').value = '';
            document.getElementById('discountAmount').value = '';
            document.getElementById('advancePaidAmount').value = '';
            const paidByEl = document.getElementById('advancePaidBy');
            if (paidByEl) paidByEl.value = 'cash';
            this.state.extraItems = [];
            this.renderExtraItemsUI();
            const noteEl = document.getElementById('billCustomNoteInput');
            if (noteEl) noteEl.value = '';
            const notesDrawer = document.getElementById('billNotesDrawer');
            if (notesDrawer) notesDrawer.style.display = 'none';
            const slabPanel = document.getElementById('smartSlabDropdownPanel');
            if (slabPanel) slabPanel.style.display = 'none';
            const siteSection = document.getElementById('serviceSiteSection');
            if (siteSection) siteSection.style.display = 'none';
            const pickerPanel = document.getElementById('quickCustPickerPanel');
            if (pickerPanel) pickerPanel.style.display = 'block';
            this.goToWizardStep(1, false);
        }
        if (resetInputs && !this.isRateStudioOpen()) this.syncCardToSize?.();
        this.syncAutoBillNumber(true);
        this.updateSavedBillViewModeUI();
        this.updateBillPhoneValidationUI(false);
        this.renderCustomerSiteSuggestions();
        this.renderSavedExtrasUI({ showDropdown: false });
        this.renderSavedNotesUI();
        this.calculateAndRender();
    }

    /* ==========================================================================
       LANGUAGE / I18N & EVENT LISTENERS
       ========================================================================== */
}
