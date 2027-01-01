// Auto-split from the original single-file app.js. Methods are mixed into BoreBillSaaSApp (see app/App.js).
import { RIG_MODE } from '../hire/hireMath.js';
import { STORAGE_KEYS } from '../../data/storage.js';
import { can, currentUser, isOwnerOrLocal } from '../../cloud/access.js';
import { paymentEditCheck, paymentEditSettings } from './paymentEditRules.js';
import { modeIsCash } from './paymentModes.js';
import { paidLabel } from './paidLabel.js';
import { askOwner, canAsk } from '../approvals/approvals.js';
import { waitingAsk } from '../approvals/approvalStore.js';

export class PaymentsMixin {
    /** May the person on this phone change this saved payment now? (paymentEditRules.js) */
    paymentEditCheckFor(p) {
        // The agent's commission on "agent pays bill − commission" bills follows the bill's agent
        // settings (Agent row on the saved bill), never edited as a payment.
        if (p?.agentCommission) return { ok: false, reason: 'agent' };
        return paymentEditCheck(p, { owner: isOwnerOrLocal(), bills: can('bills') }, this.brand);
    }

    /** Staff who may not change this payment themselves, but may ask the owner (Team › Rules). */
    mayAskPayment(p) {
        return !p?.agentCommission && can('bills') && canAsk(this, 'pay_change');
    }

    /** The owner said yes: do exactly that change on this phone (also when the answer came later). */
    applyAllowedPayment(row) {
        const item = (this.history || []).find(h => String(h.id) === row.bill);
        const p = item && this.getBillPaymentEntries(item).find(x => String(x.id) === row.ref);
        const i = row.info || {};
        if (!p || Math.round(Number(p.amount) || 0) !== Math.round(Number(i.was) || 0)) {
            this.showToast(`ℹ️ That payment on #${i.billNo || ''} was changed meanwhile. Check it.`);
            return;
        }
        if (row.kind === 'pay_remove') { this.deleteBillPaymentEntry(item.id, p.id, { allowed: true }); return; }
        const amount = Math.max(0, Math.round(Number(i.to) || 0));
        const discount = Math.max(0, Math.round(Number(i.toDiscount) || 0));
        // Never more than the bill's balance, whatever happened to the bill since the question.
        if (amount + discount <= 0 || amount + discount > this.getRecordPaymentRoom(item, p.id)) {
            this.showToast(`⚠️ ${this.formatINR(amount)} is more than the balance of #${i.billNo || ''} now. Nothing was changed.`);
            return;
        }
        this.applyPaymentEdit(item, p, { date: /^\d{4}-\d{2}-\d{2}$/.test(i.toDate || '') ? i.toDate : p.date, amount, mode: i.toMode || p.mode, note: i.toNote || '', discount });
    }

    ensureBillPaymentsArray(item) {
        if (!item || !item.snapshot) return [];
        const snap = item.snapshot;
        if (!Array.isArray(item.payments)) {
            item.payments = [];
            const initAdv = Math.round(snap.initialAdvanceAmount ?? snap.advancePaidAmount ?? 0);
            if (snap.initialAdvanceAmount === undefined) {
                snap.initialAdvanceAmount = initAdv;
            }
            if (initAdv > 0) {
                item.payments.push({
                    id: 'adv_' + (item.id || Date.now()),
                    date: item.billDate || this.toLocalYMD(new Date()),
                    amount: initAdv,
                    mode: 'Advance',
                    note: 'Initial Advance on Bill',
                    isAdvance: true
                });
            }
        }
        return item.payments;
    }

    getBillPaymentEntries(item) {
        if (!item || !item.snapshot) return [];
        return this.ensureBillPaymentsArray(item);
    }

    getBillPaidAmount(item) {
        if (!item || !item.snapshot) return 0;
        const snap = item.snapshot;
        if ((snap.docType || 'QUOTATION') !== 'INVOICE') {
            return Math.round(snap.advancePaidAmount || 0);
        }
        const entries = this.getBillPaymentEntries(item);
        const totalPaid = entries.reduce((sum, p) => sum + (Math.round(Number(p.amount) || 0)), 0);
        return Math.max(0, totalPaid);
    }

    getBillPendingAmount(item) {
        if (!item || !item.snapshot) return 0;
        const snap = item.snapshot;
        if ((snap.docType || 'QUOTATION') !== 'INVOICE') return 0;
        const grand = Math.round(snap.grandTotal || 0);
        const paid = this.getBillPaidAmount(item);
        return Math.max(0, grand - paid);
    }

    isBillItemUnpaid(item) {
        return this.getBillPendingAmount(item) > 0;
    }

    /** Money received above the bill total (the bill was made smaller after it was paid). */
    getBillOverpaidAmount(item) {
        if (!item || !item.snapshot || (item.snapshot.docType || 'QUOTATION') !== 'INVOICE') return 0;
        return Math.max(0, this.getBillPaidAmount(item) - Math.round(item.snapshot.grandTotal || 0));
    }

    /**
     * How much payment + discount can still go on the bill. While a payment is being edited
     * (exceptPayId), that payment's own amount and discount are free again.
     */
    getRecordPaymentRoom(item, exceptPayId = null) {
        if (!item || !item.snapshot) return 0;
        if (!exceptPayId) return Math.round(this.getBillPendingAmount(item));
        const snap = item.snapshot;
        const hasBase = snap.totalBeforePaymentDiscount !== undefined && snap.totalBeforePaymentDiscount !== null
            && Number.isFinite(Number(snap.totalBeforePaymentDiscount));
        const base = hasBase
            ? Math.round(Number(snap.totalBeforePaymentDiscount))
            : Math.round(Number(snap.grandTotal) || 0) + Math.max(0, Math.round(Number(snap.paymentDiscount) || 0));
        const others = this.getBillPaymentEntries(item).filter((p) => p.id !== exceptPayId);
        const used = others.reduce((sum, p) => sum + Math.round(Number(p.amount) || 0) + Math.max(0, Math.round(Number(p.discount) || 0)), 0);
        return Math.max(0, base - used);
    }

    /** Remember a removed payment, so another phone's copy never brings it back on sync. */
    markBillPaymentRemoved(item, payId) {
        if (!item || payId === undefined || payId === null) return;
        const list = Array.isArray(item.removedPaymentIds) ? item.removedPaymentIds : [];
        if (!list.includes(payId)) list.push(payId);
        item.removedPaymentIds = list;
    }

    unmarkBillPaymentRemoved(item, payId) {
        if (!item || !Array.isArray(item.removedPaymentIds)) return;
        item.removedPaymentIds = item.removedPaymentIds.filter((id) => id !== payId);
        if (!item.removedPaymentIds.length) delete item.removedPaymentIds;
    }

    /** Discount given while recording payments on this bill (not money received). */
    getBillPaymentDiscount(item) {
        if (!item || !item.snapshot || (item.snapshot.docType || 'QUOTATION') !== 'INVOICE') return 0;
        return this.getBillPaymentEntries(item).reduce((sum, p) => sum + Math.max(0, Math.round(Number(p.discount) || 0)), 0);
    }

    /** "₹30,000 + ₹5,000 discount" style text for one payment entry. */
    describePaymentEntry(p) {
        const amt = Math.round(Number(p?.amount) || 0);
        const disc = Math.max(0, Math.round(Number(p?.discount) || 0));
        if (amt <= 0 && disc > 0) return `Discount ${this.formatINR(disc)}`;
        return disc > 0 ? `${this.formatINR(amt)} + ${this.formatINR(disc)} discount` : this.formatINR(amt);
    }

    /** "Advance Paid" or "Paid" for the bill on screen (paidLabel.js). A new bill only has its advance. */
    /** Same rule for one saved bill, from its own payments (WhatsApp from the Bills list / "Payment saved"). */
    paidLabelForItem(item) {
        const entries = this.getBillPaymentEntries(item);
        const adv = entries.filter((p) => p.isAdvance).reduce((s, p) => s + Math.round(Number(p.amount) || 0), 0);
        return adv > 0 && this.getBillPaidAmount(item) === adv ? 'Advance Paid' : 'Paid';
    }

    paidLabelFor() {
        const item = this.loadedHistoryBillId ? (this.history || []).find((h) => h.id === this.loadedHistoryBillId) : null;
        return item?.snapshot ? paidLabel(item.snapshot) : 'Advance Paid';
    }

    syncBillPaymentSnapshot(item) {
        if (!item || !item.snapshot) return;
        const snap = item.snapshot;
        if ((snap.docType || 'QUOTATION') !== 'INVOICE') return;
        // Payment discounts lower the bill's final total (grandTotal). The total before them is
        // kept, so adding or removing a discounted payment always lands on the right figure.
        const prevDisc = Math.max(0, Math.round(Number(snap.paymentDiscount) || 0));
        const hasBase = snap.totalBeforePaymentDiscount !== undefined && snap.totalBeforePaymentDiscount !== null
            && Number.isFinite(Number(snap.totalBeforePaymentDiscount));
        const base = hasBase
            ? Math.round(Number(snap.totalBeforePaymentDiscount))
            : Math.round(Number(snap.grandTotal) || 0) + prevDisc;
        const disc = Math.min(this.getBillPaymentDiscount(item), Math.max(0, base));
        snap.totalBeforePaymentDiscount = base;
        snap.paymentDiscount = disc;
        snap.grandTotal = base - disc;
        const paid = this.getBillPaidAmount(item);
        const pending = this.getBillPendingAmount(item);
        snap.advancePaidAmount = paid;
        snap.balancePayable = pending;
        // Same rule as the Bills list (isBillItemUnpaid): nothing due = paid, also for a ₹0 bill.
        item.paymentStatus = pending <= 0 ? 'paid' : 'unpaid';
    }

    formatPaymentDateDisplay(ymdStr) {
        if (!ymdStr) return 'Date N/A';
        try {
            const parts = String(ymdStr).split('-');
            if (parts.length === 3) {
                const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
                if (!isNaN(d.getTime())) {
                    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
                }
            }
            return ymdStr;
        } catch (e) {
            return ymdStr;
        }
    }

    openRecordPaymentModal(billId) {
        // Office staff without "bills" only look at bills (the server would refuse the payment).
        if (!can('bills')) { this.showToast?.('🔒 Ask the owner for "Make bills & take payments" to record payments.'); return; }
        const item = (this.history || []).find(h => h.id === billId);
        if (!item || !item.snapshot) return;
        const overlay = document.getElementById('recordPaymentModalOverlay');
        if (!overlay) return;

        this.activeRecordPayBillId = item.id;
        this.ensureBillPaymentsArray(item);
        this.syncBillPaymentSnapshot(item);

        const idInp = document.getElementById('rpmBillIdInput');
        if (idInp) idInp.value = item.id;

        this.setPaymentDay();

        const amtInp = document.getElementById('rpmAmountInput');
        if (amtInp) amtInp.value = '';
        const discInp = document.getElementById('rpmDiscountInput');
        if (discInp) discInp.value = '';
        const discWrap = document.getElementById('rpmDiscountWrap');
        if (discWrap) discWrap.hidden = true;
        const discToggle = document.getElementById('rpmDiscountToggleBtn');
        if (discToggle) discToggle.hidden = false;
        this.rpmHistOpen = false;
        this.rpmAutoFull = false;
        this.rpmEditingPayId = null;
        this.resetRecordPaymentModePills();
        this.setRecordPaymentFormMode(null);

        this.hideRecordPaymentSaved();
        this.renderRecordPaymentModalContent(item);
        this.updateRecordPaymentDiscountHint();
        overlay.style.display = 'flex';
        this.refreshIcons();
        setTimeout(() => amtInp?.focus(), 80);
    }

    renderRecordPaymentModalContent(item) {
        if (!item || !item.snapshot) return;
        const snap = item.snapshot;
        const displayCust = (item.custName && item.custName !== 'Walk-in Customer') ? item.custName : 'Direct Bill';
        const siteStr = item.custLocation || '';

        const subEl = document.getElementById('rpmSub');
        if (subEl) subEl.textContent = [`Bill ${item.billNo}`, displayCust, siteStr].filter(Boolean).join(', ');

        const grand = Math.round(snap.grandTotal || 0);
        const paid = this.getBillPaidAmount(item);
        const pending = this.getBillPendingAmount(item);
        const hasDue = pending > 0;

        const totEl = document.getElementById('rpmTotalBillVal');
        const paidEl = document.getElementById('rpmTotalPaidVal');
        const dueEl = document.getElementById('rpmBalanceDueVal');
        const dueBox = document.getElementById('rpmDueBox');
        if (totEl) totEl.textContent = this.formatINR(grand);
        const discNote = document.getElementById('rpmDiscountGivenNote');
        if (discNote) {
            const d = Math.round(Number(snap.paymentDiscount) || 0);
            discNote.hidden = d <= 0;
            discNote.textContent = d > 0 ? `Bill ${this.formatINR(snap.totalBeforePaymentDiscount || grand + d)} − ${this.formatINR(d)} discount = ${this.formatINR(grand)}` : '';
        }
        const over = this.getBillOverpaidAmount(item);
        if (paidEl) paidEl.textContent = this.formatINR(paid);
        if (dueEl) {
            dueEl.textContent = hasDue ? this.formatINR(pending) : (over > 0 ? `${this.formatINR(over)} extra` : 'Fully paid');
            const lbl = document.getElementById('rpmBalanceLbl');
            if (lbl) lbl.textContent = hasDue ? 'Balance to collect' : over > 0 ? 'Received' : 'Balance';
            const bar = document.getElementById('rpmBalBar');
            if (bar) bar.style.width = `${grand > 0 ? Math.min(100, Math.floor((paid / grand) * 100)) : 100}%`;
        }
        if (dueBox) dueBox.classList.toggle('is-over', over > 0);
        const overNote = document.getElementById('rpmOverpaidNote');
        if (overNote) {
            overNote.hidden = over <= 0;
            overNote.textContent = over > 0
                ? `⚠️ Received ${this.formatINR(over)} more than the bill total. Edit a payment below, or give ${this.formatINR(over)} back to the customer.`
                : '';
        }
        // Fully paid: no new payment can be typed, but any payment below can still be edited (✏️).
        const editing = Boolean(this.rpmEditingPayId);
        const formCard = document.getElementById('rpmAddPaymentFormCard');
        if (formCard) formCard.hidden = !hasDue && !editing;
        const paidNote = document.getElementById('rpmPaidNote');
        if (paidNote) {
            paidNote.hidden = hasDue || editing || over > 0;
            const help = paidNote.querySelector('span');
            if (help) {
                const anyEditable = this.getBillPaymentEntries(item).some((p) => this.paymentEditCheckFor(p).ok);
                help.textContent = anyEditable
                    ? 'Nothing more to collect on this bill. To change a payment, tap ✏️ next to it below.'
                    : this.getBillPaymentEntries(item).some((p) => this.mayAskPayment(p))
                        ? 'Nothing more to collect on this bill. To ask the owner to change a payment, tap ✏️ next to it below.'
                        : 'Nothing more to collect on this bill. Only the owner can change these payments now.';
            }
        }

        this.rpmQuick?.refresh(); // Full ₹48,500 and two round amounts below it

        const entries = this.getBillPaymentEntries(item);
        const countBadge = document.getElementById('rpmHistoryCountBadge');
        if (countBadge) {
            countBadge.textContent = `${entries.length} payment${entries.length === 1 ? '' : 's'} received`;
        }
        const sumEl = document.getElementById('rpmHistorySum');
        if (sumEl) sumEl.textContent = this.formatINR(paid);
        const section = document.getElementById('rpmHistorySection');
        if (section) section.hidden = entries.length === 0;

        const listEl = document.getElementById('rpmHistoryList');
        if (!listEl) return;
        // Folded while money is taken; open when nothing is left to collect, too much came, or one is being changed.
        this.showPaymentHistory(this.rpmHistOpen || !hasDue || over > 0 || editing);
        if (entries.length === 0) { listEl.replaceChildren(); return; }

        const staffHours = isOwnerOrLocal() ? null : paymentEditSettings(this.brand).hours;
        listEl.innerHTML = entries.map((p, idx) => {
            const ed = this.paymentEditCheckFor(p);
            const ask = this.mayAskPayment(p);
            const asked = ask && waitingAsk(['pay_edit', 'pay_remove'], item.id, p.id);
            // Staff see until when they can still change it ("✏️ till 5:30 PM").
            const till = ed.ok && ed.until && staffHours
                ? new Date(ed.until).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: 'numeric', minute: '2-digit' })
                : '';
            return `
            <div class="rpm-hist-item${p.id === this.rpmEditingPayId ? ' is-editing' : ''}">
                <div class="rpm-hi-date">
                    <span class="rpm-hi-idx">${idx + 1}.</span>
                    <span>📅 ${this.escapeHtml(this.formatPaymentDateDisplay(p.date))}</span>
                    ${p.mode ? `<span class="rpm-hi-mode">${this.escapeHtml(p.mode)}</span>` : ''}
                    ${asked ? '<small class="rpm-hi-till">⏳ Asked the owner</small>' : till ? `<small class="rpm-hi-till">✏️ till ${this.escapeHtml(till)}</small>` : ''}
                    ${p.note && !p.isAdvance ? `<small class="rpm-hi-note">${this.escapeHtml(p.note)}</small>` : ''}
                </div>
                <div class="rpm-hi-right">
                    <span class="rpm-hi-amt">${Math.round(Number(p.amount) || 0) > 0 ? this.formatINR(p.amount) : 'Discount'}${Number(p.discount) > 0 ? `<small class="rpm-hi-disc">${Math.round(Number(p.amount) || 0) > 0 ? '+ ' : ''}${this.formatINR(p.discount)}${Math.round(Number(p.amount) || 0) > 0 ? ' discount' : ''}</small>` : ''}</span>
                    <span class="rpm-hi-acts">${ed.ok || ask ? `<button type="button" class="rpm-hi-edit-btn" data-payid="${this.escapeHtml(String(p.id))}" title="${till ? `Edit (till ${this.escapeHtml(till)})` : 'Edit'}" aria-label="Edit payment ${idx + 1}">✏️</button>` : ''}
                    ${p.agentCommission ? '<small class="rpm-hi-till">set by agent</small>' : `<button type="button" class="rpm-hi-del-btn${ask ? ' is-ask' : ''}" data-payid="${this.escapeHtml(String(p.id))}" title="Remove" aria-label="Remove payment ${idx + 1}">✕</button>`}</span>
                </div>
            </div>
        `;
        }).join('');

        listEl.querySelectorAll('.rpm-hi-del-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                this.deleteBillPaymentEntry(item.id, btn.dataset.payid);
            });
        });
        listEl.querySelectorAll('.rpm-hi-edit-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                this.startEditBillPaymentEntry(item.id, btn.dataset.payid);
            });
        });
    }

    /** The payments so far: folded to one line, or open. */
    showPaymentHistory(open) {
        const list = document.getElementById('rpmHistoryList');
        if (list) list.hidden = !open;
        document.getElementById('rpmHistoryToggle')?.setAttribute('aria-expanded', String(open));
    }

    /** Form title / button text for adding (entry = null) or editing one payment. */
    setRecordPaymentFormMode(entry, idx = 0) {
        const title = document.getElementById('rpmFormTitle');
        if (title) title.textContent = entry ? `Change payment ${idx + 1}` : '';
        const head = document.getElementById('rpmFormHead');
        if (head) head.hidden = !entry;
        this.paintPaymentSave();
        const cancel = document.getElementById('rpmCancelEditBtn');
        if (cancel) cancel.hidden = !entry;
    }

    resetRecordPaymentModePills() {
        this.rpmModes?.set('Cash');
        this.rpmQuick?.clear();
        const note = document.getElementById('rpmNoteInput');
        if (note) note.value = '';
        this.showPaymentRemark(false);
    }

    /** The remark box comes when it is asked for, or when the payment has one. */
    showPaymentRemark(open) {
        const box = document.getElementById('rpmNoteInput');
        const btn = document.getElementById('rpmNoteToggleBtn');
        if (box) box.hidden = !open;
        if (btn) btn.hidden = open;
    }

    /** "Today", or the day chosen, on the day's button. */
    paintPaymentDay() {
        const box = document.getElementById('rpmDateInput');
        const text = document.getElementById('rpmDateText');
        if (!box || !text) return;
        const today = this.toLocalYMD(new Date());
        if (!box.value) box.value = today;
        text.textContent = box.value === today ? 'Today' : new Date(`${box.value}T00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', ...((new Date(`${today}T00:00`) - new Date(`${box.value}T00:00`)) / 864e5 < 300 ? {} : { year: '2-digit' }) });
        document.getElementById('rpmDateChip')?.classList.toggle('is-on', box.value !== today);
    }

    /** What the button will do, said on the button: "Save ₹25,000, Cash". */
    paintPaymentSave() {
        const t = document.querySelector('#rpmSavePaymentBtn span');
        if (!t) return;
        const n = (id) => Math.max(0, Math.round(parseFloat(document.getElementById(id)?.value) || 0));
        const amt = n('rpmAmountInput'); const disc = n('rpmDiscountInput');
        const how = this.rpmToRig?.() ? 'to the rig' : this.rpmModes?.get() || 'Cash';
        t.textContent = this.rpmEditingPayId ? 'Save change' : amt > 0 ? `Save ${this.formatINR(amt)}, ${how}` : disc > 0 ? `Save ${this.formatINR(disc)} discount` : 'Save payment';
    }

    /** Empty form for a new payment (after a save, or when editing is cancelled). */
    clearRecordPaymentForm() {
        this.rpmEditingPayId = null;
        this.rpmAutoFull = false;
        const amtInp = document.getElementById('rpmAmountInput');
        if (amtInp) amtInp.value = '';
        const discInp = document.getElementById('rpmDiscountInput');
        if (discInp) discInp.value = '';
        const discWrap = document.getElementById('rpmDiscountWrap');
        if (discWrap) discWrap.hidden = true;
        const discToggle = document.getElementById('rpmDiscountToggleBtn');
        if (discToggle) discToggle.hidden = false;
        this.setPaymentDay();
        this.resetRecordPaymentModePills();
        this.setRecordPaymentFormMode(null);
    }

    /** The payment's date box: today is the last day (owner, 24 Dec 2026). A later day saved before that rule stays until it is changed. */
    setPaymentDay(day = '') {
        const box = document.getElementById('rpmDateInput');
        if (!box) return;
        const today = this.toLocalYMD(new Date());
        box.max = day > today ? day : today;
        box.value = day || today;
        this.paintPaymentDay();
    }

    /** Put one saved payment in the form so its amount, date, mode or discount can be fixed. */
    startEditBillPaymentEntry(billId, payId) {
        const item = (this.history || []).find(h => h.id === billId);
        if (!item) return;
        const entries = this.getBillPaymentEntries(item);
        const idx = entries.findIndex(p => String(p.id) === String(payId));
        if (idx === -1) return;
        const p = entries[idx];
        const check = this.paymentEditCheckFor(p);
        if (!check.ok && !this.mayAskPayment(p)) { this.showToast?.(`🔒 ${check.reason}`); return; }
        this.rpmEditingPayId = p.id;
        this.rpmAutoFull = false;

        this.setPaymentDay(p.date || item.billDate);
        const amtInp = document.getElementById('rpmAmountInput');
        const amt = Math.round(Number(p.amount) || 0);
        if (amtInp) amtInp.value = amt > 0 ? String(amt) : '';
        const disc = Math.max(0, Math.round(Number(p.discount) || 0));
        const discInp = document.getElementById('rpmDiscountInput');
        if (discInp) discInp.value = disc > 0 ? String(disc) : '';
        const discWrap = document.getElementById('rpmDiscountWrap');
        if (discWrap) discWrap.hidden = disc <= 0;
        const discToggle = document.getElementById('rpmDiscountToggleBtn');
        if (discToggle) discToggle.hidden = disc > 0;
        // Pill of this payment; an Advance or Discount entry shows no pill and keeps its mode
        // unless one is tapped.
        this.rpmModes?.set(p.mode);
        const noteInp = document.getElementById('rpmNoteInput');
        if (noteInp) noteInp.value = p.isAdvance ? '' : (p.note || '');
        this.showPaymentRemark(Boolean(noteInp?.value));

        this.setRecordPaymentFormMode(p, idx);
        this.renderRecordPaymentModalContent(item);
        this.updateRecordPaymentDiscountHint();
        document.getElementById('rpmAddPaymentFormCard')?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
        setTimeout(() => amtInp?.focus(), 60);
    }

    cancelEditBillPaymentEntry() {
        this.clearRecordPaymentForm();
        const billId = document.getElementById('rpmBillIdInput')?.value || this.activeRecordPayBillId;
        const item = (this.history || []).find(h => h.id === billId);
        if (item) this.renderRecordPaymentModalContent(item);
        this.updateRecordPaymentDiscountHint();
    }

    /** Everything that shows this bill's payments follows a change. */
    refreshAfterBillPaymentChange(item) {
        this.renderRecordPaymentModalContent(item);
        this.renderHistoryList(document.getElementById('historySearchInput')?.value || '');
        this.renderCustomerDirectory(document.getElementById('crmSearchInput')?.value || '');
        if (this.activeDetailBillId === item.id && document.getElementById('billDetailModalOverlay')?.style.display !== 'none') {
            this.openBillDetailModal(item.id);
        }
        if (this.activeDetailCustomerId && document.getElementById('custDetailModalOverlay')?.style.display !== 'none') {
            this.openCustomerDetailModal(this.activeDetailCustomerId, null, this.cdmActiveView || 'overview');
        }
        this.refreshLoadedBillAfterPaymentChange(item);
    }

    saveNewBillPaymentRecord() {
        const billId = document.getElementById('rpmBillIdInput')?.value || this.activeRecordPayBillId;
        const item = (this.history || []).find(h => h.id === billId);
        if (!item) return;

        const dateVal = (document.getElementById('rpmDateInput')?.value || '').trim() || this.toLocalYMD(new Date());
        const amtInput = document.getElementById('rpmAmountInput');
        const discInput = document.getElementById('rpmDiscountInput');
        const rawAmt = Math.max(0, Math.round(parseFloat(amtInput?.value) || 0));
        const rawDisc = Math.max(0, Math.round(parseFloat(discInput?.value) || 0));
        if (rawAmt <= 0 && rawDisc <= 0) {
            this.showToast('⚠️ Enter payment amount (₹)');
            amtInput?.focus();
            return;
        }

        // Never record more than the bill's balance: a typo (an extra 0) used to be saved
        // as is, e.g. ₹9,99,999 on a ₹1,25,080 bill. Payment + discount count together.
        // While editing, the payment's own old amount is free again.
        const editing = this.rpmEditingPayId
            ? this.getBillPaymentEntries(item).find(p => p.id === this.rpmEditingPayId) || null
            : null;
        if (this.rpmEditingPayId && !editing) {
            this.showToast('⚠️ That payment was removed. Add it again.');
            this.cancelEditBillPaymentEntry();
            return;
        }
        if (editing) {
            const check = this.paymentEditCheckFor(editing);
            if (!check.ok && !this.mayAskPayment(editing)) {
                this.showToast(`🔒 ${check.reason}`);
                this.cancelEditBillPaymentEntry();
                return;
            }
        }
        const pending = this.getRecordPaymentRoom(item, editing ? editing.id : null);
        if (pending <= 0) {
            this.showToast('✅ This bill is already fully paid');
            return;
        }
        if (rawAmt + rawDisc > pending) {
            this.showToast(rawDisc > 0
                ? `⚠️ ${this.formatINR(rawAmt)} + ${this.formatINR(rawDisc)} discount is more than the balance ${this.formatINR(pending)}`
                : `⚠️ ${this.formatINR(rawAmt)} is more than the balance ${this.formatINR(pending)}`);
            if (amtInput) {
                amtInput.value = String(Math.max(0, pending - rawDisc));
                amtInput.focus();
            }
            return;
        }

        // The party gave it straight to the hired rig (features/hire): not cash or bank of ours.
        const toRig = rawAmt > 0 ? this.rpmToRig?.() || null : null;
        const chip = this.rpmModes?.get() || 'Cash';
        const picked = toRig ? RIG_MODE : chip === RIG_MODE ? 'Cash' : chip;
        const remark = String(document.getElementById('rpmNoteInput')?.value || '').trim().slice(0, 120);
        // A mode the owner added as "cash in hand" counts in Expenses & cash like Cash does.
        const inHand = (m) => m !== 'Cash' && modeIsCash(this.brand, m);
        if (editing) {
            const change = { date: dateVal, amount: rawAmt, mode: rawAmt > 0 ? picked : 'Discount', note: remark, discount: rawDisc };
            if (this.paymentEditCheckFor(editing).ok) { this.applyPaymentEdit(item, editing, change); return; }
            const info = {
                billNo: item.billNo, cust: item.custName, was: Math.round(Number(editing.amount) || 0), wasMode: editing.mode, wasDate: editing.date,
                to: rawAmt, toMode: change.mode, toDate: dateVal, toDiscount: rawDisc || undefined, toNote: remark
            };
            const done = () => { this.clearRecordPaymentForm(); this.refreshAfterBillPaymentChange(item); this.updateRecordPaymentDiscountHint(); };
            askOwner(this, { kind: 'pay_edit', bill: item.id, ref: editing.id, info });
            done();
            return;
        }
        if (this.askBeforePaymentDiscount?.(item, rawDisc, () => { if (this.activeRecordPayBillId === item.id) this.saveNewBillPaymentRecord(); })) return;

        const mode = rawAmt > 0 ? (picked || 'Cash') : 'Discount';
        const entries = this.ensureBillPaymentsArray(item);
        const entry = {
            id: 'pay_' + Date.now() + '_' + Math.floor(Math.random() * 100),
            createdAt: new Date().toISOString(),
            date: dateVal,
            amount: rawAmt,
            mode
        };
        if (rawDisc > 0) entry.discount = rawDisc;
        if (remark) entry.note = remark;
        if (inHand(mode)) entry.inHand = true;
        if (toRig) entry.toRig = toRig;
        // Who took it: cash a manager collects counts in their cash in hand (Expenses & cash).
        const me = currentUser();
        if (me) entry.by = { id: me.id, name: me.name || '' };
        entries.push(entry);

        this.syncBillPaymentSnapshot(item);
        this.saveToStorage(STORAGE_KEYS.history, this.history, [item.id]);

        if (amtInput) amtInput.value = '';
        if (discInput) discInput.value = '';
        this.rpmAutoFull = false;
        const noteBox = document.getElementById('rpmNoteInput');
        if (noteBox) noteBox.value = ''; // the remark was for that payment only
        this.showPaymentRemark(false);
        this.rpmQuick?.clear();
        this.updateRecordPaymentDiscountHint();

        this.refreshAfterBillPaymentChange(item);
        this.showRecordPaymentSaved(item, entry);
    }

    /**
     * "Payment saved" screen in place of the form (owner's pick A, 9 Dec 2026): the amount,
     * every payment so far, how much of the bill is paid, and the balance still to collect.
     * The last payment turns it green ("Bill fully paid").
     */
    showRecordPaymentSaved(item, entry) {
        const panel = document.getElementById('rpmSavedPanel');
        const body = panel?.closest('.rpm-body');
        if (!panel || !body) return;
        const $ = (id) => document.getElementById(id);
        const set = (id, text) => { const n = $(id); if (n) n.textContent = text; };
        const grand = Math.round(Number(item.snapshot?.grandTotal) || 0);
        const paid = this.getBillPaidAmount(item);
        const pending = this.getBillPendingAmount(item);
        const full = pending <= 0;
        const amt = Math.round(Number(entry.amount) || 0);
        const disc = Math.max(0, Math.round(Number(entry.discount) || 0));
        const cust = (item.custName && item.custName !== 'Walk-in Customer') ? item.custName : 'Direct Bill';

        panel.classList.toggle('is-full', full);
        set('rpmSavedTitle', full ? 'Bill fully paid' : (amt > 0 ? 'Payment saved' : 'Discount saved'));
        set('rpmSavedAmt', this.formatINR(amt > 0 ? amt : disc));
        set('rpmSavedMeta', [amt > 0 ? entry.mode : 'Discount', this.formatPaymentDateDisplay(entry.date), `#${item.billNo || ''}`, cust].filter(Boolean).join(' · ')
            + (amt > 0 && disc > 0 ? ` · + ${this.formatINR(disc)} discount` : ''));

        const list = $('rpmSavedList');
        if (list) {
            list.replaceChildren(...this.getBillPaymentEntries(item).map((p) => {
                const row = document.createElement('div');
                const now = p.id === entry.id;
                row.className = `rpm-saved-row${now ? ' is-now' : ''}`;
                const a = Math.round(Number(p.amount) || 0);
                const left = document.createElement('span');
                left.textContent = `${this.formatPaymentDateDisplay(p.date)} · ${a > 0 ? (p.mode || 'Cash') : 'Discount'}${now ? ' (now)' : ''}`;
                const right = document.createElement('strong');
                right.textContent = this.formatINR(a > 0 ? a : Math.round(Number(p.discount) || 0));
                row.append(left, right);
                return row;
            }));
        }
        const pct = grand > 0 ? Math.min(100, Math.floor((paid / grand) * 100)) : 100;
        const fill = $('rpmSavedBarFill');
        if (fill) fill.style.width = `${full ? 100 : pct}%`;
        set('rpmSavedProgText', `Paid ${this.formatINR(paid)} of ${this.formatINR(grand)}`);
        set('rpmSavedPct', `${full ? 100 : pct}%`);
        set('rpmSavedBalLbl', full ? 'Balance' : 'Balance still to collect');
        set('rpmSavedBalVal', full ? '₹0 · Nothing due' : this.formatINR(pending));

        const again = $('rpmSavedAgainBtn');
        if (again) again.hidden = full;
        const share = $('rpmSavedShareBtn');
        if (share) share.textContent = full ? 'Send Paid receipt on WhatsApp' : 'Send receipt on WhatsApp';

        document.activeElement?.blur?.(); // keyboard down, so the whole screen shows
        body.classList.add('is-saved');
        panel.hidden = false;
        body.scrollTop = 0;
        try { navigator.vibrate?.(full ? [60, 60, 120] : 60); } catch { /* ignore */ }
        $('rpmSavedDoneBtn')?.focus({ preventScroll: true });
    }

    /** Back to the form (Add another payment), or reset when the screen opens again. */
    hideRecordPaymentSaved() {
        const panel = document.getElementById('rpmSavedPanel');
        if (!panel) return;
        panel.hidden = true;
        panel.closest('.rpm-body')?.classList.remove('is-saved');
    }

    /**
     * Add a payment to a saved bill from another screen (Agents → "You got ₹", 4 Dec 2026).
     * Same rules as Record Payment: never more than the balance. Returns the entry, or null.
     */
    addPaymentToBill(billId, { amount, date, mode = 'Cash', note = '' } = {}) {
        const item = (this.history || []).find(h => h.id === billId);
        const amt = Math.max(0, Math.round(Number(amount) || 0));
        if (!item || !amt) return null;
        if (amt > this.getRecordPaymentRoom(item)) return null;
        const entry = {
            id: 'pay_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
            createdAt: new Date().toISOString(),
            date: date || this.toLocalYMD(new Date()),
            amount: amt,
            mode: mode || 'Cash'
        };
        if (note) entry.note = String(note).slice(0, 200);
        if (entry.mode !== 'Cash' && modeIsCash(this.brand, entry.mode)) entry.inHand = true;
        const me = currentUser();
        if (me) entry.by = { id: me.id, name: me.name || '' };
        this.ensureBillPaymentsArray(item).push(entry);
        this.syncBillPaymentSnapshot(item);
        this.saveToStorage(STORAGE_KEYS.history, this.history, [item.id]);
        try {
            this.renderHistoryList(document.getElementById('historySearchInput')?.value || '');
            this.renderCustomerDirectory(document.getElementById('crmSearchInput')?.value || '');
            this.refreshLoadedBillAfterPaymentChange(item);
        } catch { /* lists refresh on next open */ }
        return entry;
    }

    /** The bill open in the editor follows its payments (paid amount and payment discount). */
    refreshLoadedBillAfterPaymentChange(item) {
        if (!item || this.loadedHistoryBillId !== item.id) return;
        const advEl = document.getElementById('advancePaidAmount');
        if (advEl) advEl.value = item.snapshot.advancePaidAmount > 0 ? item.snapshot.advancePaidAmount : '';
        this.state.paymentDiscount = Math.round(Number(item.snapshot.paymentDiscount) || 0);
        this.updateAdvanceFieldLock(item);
        this.calculateAndRender();
    }

    /**
     * The bill editor's "Advance Paid" box only sets a bill's single advance. Once the bill has
     * other payments it shows what was received and is locked: payments change in Payments.
     */
    billAdvanceFieldIsLocked(item) {
        const pays = Array.isArray(item?.payments) ? item.payments : [];
        return pays.length > 1 || (pays.length === 1 && !pays[0].isAdvance);
    }

    updateAdvanceFieldLock(item = null) {
        const inp = document.getElementById('advancePaidAmount');
        if (!inp) return;
        const locked = Boolean(item && this.billAdvanceFieldIsLocked(item));
        inp.readOnly = locked;
        inp.classList.toggle('is-locked', locked);
        const hint = document.getElementById('advanceLockedHint');
        if (hint) {
            hint.hidden = !locked;
            const n = locked ? item.payments.length : 0;
            const txt = hint.querySelector('span');
            if (txt) txt.textContent = locked ? `Received in ${n} payment${n === 1 ? '' : 's'}. Change them in Payments.` : '';
            hint.dataset.billid = locked ? item.id : '';
        }
    }

    /** Under the amount: "₹5,000 still left — give it as discount" when a part payment is typed. */
    updateRecordPaymentDiscountHint() {
        const hint = document.getElementById('rpmSettleBtn');
        if (!hint) return;
        const billId = document.getElementById('rpmBillIdInput')?.value || this.activeRecordPayBillId;
        const item = (this.history || []).find(h => h.id === billId);
        const pending = item ? this.getRecordPaymentRoom(item, this.rpmEditingPayId) : 0;
        const amt = Math.max(0, Math.round(parseFloat(document.getElementById('rpmAmountInput')?.value) || 0));
        const disc = Math.max(0, Math.round(parseFloat(document.getElementById('rpmDiscountInput')?.value) || 0));
        const left = pending - amt - disc;
        if (amt > 0 && left > 0) {
            hint.hidden = false;
            hint.dataset.left = String(left);
            hint.textContent = 'Give it as discount';
        } else {
            hint.hidden = true;
        }
        this.rpmQuick?.mark(amt);
        // Live check of what will be saved; the Add button only works when it adds up.
        const line = document.getElementById('rpmCheckLine');
        const saveBtn = document.getElementById('rpmSavePaymentBtn');
        const over = amt + disc > pending;
        const empty = amt + disc <= 0;
        if (line) {
            line.hidden = empty;
            line.classList.toggle('is-bad', over);
            line.classList.toggle('is-close', !over && left === 0);
            if (over) {
                line.textContent = `✕ ${this.formatINR(amt)}${disc ? ` + ${this.formatINR(disc)} discount` : ''} is more than the balance ${this.formatINR(pending)}`;
            } else if (!empty) {
                const parts = `${this.formatINR(amt)}${disc ? ` + ${this.formatINR(disc)} discount` : ''}`;
                const say = document.createElement('span'); say.textContent = left === 0 ? `${parts} closes the bill` : disc ? `Still to collect after ${parts}` : 'Still to collect after this';
                const sum = document.createElement('strong'); sum.textContent = left === 0 ? '✓' : this.formatINR(left);
                line.replaceChildren(say, sum);
            }
            // Owner and manager both typed the same money (29 Dec 2026): said here, never stopped.
            const day = document.getElementById('rpmDateInput')?.value || '';
            const same = !over && amt > 0 ? this.getBillPaymentEntries(item).find((p) => p.id !== this.rpmEditingPayId && p.date === day && Math.round(Number(p.amount) || 0) === amt) : null;
            line.classList.toggle('is-twice', Boolean(same));
            if (same) line.textContent = `${this.formatINR(amt)} is there already for this day (${same.mode || 'Cash'}${same.by?.name ? `, ${same.by.name}` : ''}). Save only if they paid again.`;
        }
        const after = document.getElementById('rpmAfter');
        if (after) after.hidden = (line?.hidden ?? true) && hint.hidden;
        if (saveBtn) saveBtn.disabled = over || empty;
        this.paintPaymentSave();
    }

    /** Write a changed payment into the bill (form Save, or the owner's yes to a question). */
    applyPaymentEdit(item, entry, { date, amount, mode, note = '', discount = 0 }) {
        const before = this.describePaymentEntry(entry);
        const oldMode = entry.mode && entry.mode !== 'Discount' ? entry.mode : 'Cash';
        entry.date = date;
        entry.amount = amount;
        entry.mode = amount > 0 ? (mode || oldMode) : 'Discount';
        if (entry.mode !== 'Cash' && modeIsCash(this.brand, entry.mode)) entry.inHand = true; else delete entry.inHand;
        if (entry.mode === RIG_MODE && item.hire?.id) entry.toRig = item.hire.id; else delete entry.toRig;
        if (!entry.isAdvance && !entry.agentCommission) { if (note) entry.note = note; else delete entry.note; }
        if (discount > 0) entry.discount = discount; else delete entry.discount;
        if (entry.isAdvance && item.snapshot) item.snapshot.initialAdvanceAmount = amount;
        // Who took it stays the same; the newest edit wins when two phones merge (syncPlan).
        entry.editedAt = new Date().toISOString();
        const me = currentUser();
        if (me) entry.editedBy = { id: me.id, name: me.name || '' };

        this.syncBillPaymentSnapshot(item);
        this.saveToStorage(STORAGE_KEYS.history, this.history, [item.id]);
        this.clearRecordPaymentForm();
        this.refreshAfterBillPaymentChange(item);
        this.updateRecordPaymentDiscountHint();
        this.showToast(`✏️ Changed ${before} → ${this.describePaymentEntry(entry)} (${this.formatPaymentDateDisplay(date)})`);
    }

    deleteBillPaymentEntry(billId, payId, { allowed = false } = {}) {
        const item = (this.history || []).find(h => h.id === billId);
        if (!item) return;
        const entries = this.ensureBillPaymentsArray(item);
        const idx = entries.findIndex(p => String(p.id) === String(payId)); // very old payments have a number
        if (idx === -1) return;
        if (entries[idx].agentCommission) { this.showToast("This is the agent's commission. Change it from the bill's Agent row."); return; }
        // Staff never remove a saved payment by themselves: they ask, and it goes when the owner says yes.
        if (!isOwnerOrLocal() && !allowed) {
            const p = entries[idx];
            if (this.mayAskPayment(p)) askOwner(this, { kind: 'pay_remove', bill: item.id, ref: p.id, info: { billNo: item.billNo, cust: item.custName, was: Math.round(Number(p.amount) || 0), wasMode: p.mode } });
            else this.showToast('🔒 Only the owner can remove a payment.');
            return;
        }

        const removed = entries[idx];
        entries.splice(idx, 1);
        if (removed.isAdvance && item.snapshot) {
            item.snapshot.initialAdvanceAmount = 0;
        }
        this.markBillPaymentRemoved(item, removed.id);
        if (this.rpmEditingPayId === removed.id) this.clearRecordPaymentForm();
        this.syncBillPaymentSnapshot(item);
        this.saveToStorage(STORAGE_KEYS.history, this.history, [item.id]);
        this.refreshAfterBillPaymentChange(item);
        this.updateRecordPaymentDiscountHint();

        this.showDoneToast(`🗑️ Removed ${this.describePaymentEntry(removed)}`, () => {
            // The bill may have been saved again (a new object) since: put it back on the current one.
            const cur = (this.history || []).find(h => h.id === billId);
            if (!cur) return;
            const list = this.ensureBillPaymentsArray(cur);
            if (list.some(p => p.id === removed.id)) return;
            list.splice(Math.min(idx, list.length), 0, removed);
            if (removed.isAdvance && cur.snapshot) cur.snapshot.initialAdvanceAmount = Math.round(Number(removed.amount) || 0);
            this.unmarkBillPaymentRemoved(cur, removed.id);
            this.syncBillPaymentSnapshot(cur);
            this.saveToStorage(STORAGE_KEYS.history, this.history, [cur.id]);
            this.refreshAfterBillPaymentChange(cur);
            this.updateRecordPaymentDiscountHint();
        });
    }

    closeRecordPaymentModal() {
        const overlay = document.getElementById('recordPaymentModalOverlay');
        if (overlay?.contains(document.activeElement)) document.activeElement.blur(); // iPhone keeps focus on the hidden amount box
        if (overlay) overlay.style.display = 'none';
        this.releaseHiddenFocus?.();
        this.activeRecordPayBillId = null;
        if (this.rpmEditingPayId) this.clearRecordPaymentForm();
    }
}
