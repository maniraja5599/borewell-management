// Auto-split from the original single-file app.js. Methods are mixed into BoreBillSaaSApp (see app/App.js).
import { isHired } from '../../core/hired.js';
import { getAccess } from '../../cloud/access.js';
import { fetchActivity, renderActivityList } from '../../cloud/activity.js';
import { buildSavedBillPaper } from './savedBillPaper.js';
import { workLine, openWorkPage, canWork, canEditWork } from '../work/workPage.js';
import { billProfitRow } from '../money/moneyUI.js';
import { savedHammerHtml } from '../bill/hammerLine.js';
import { FEATURES } from '../../config/features.js';
import { setButtonIcon3d } from '../../ui/shareIcons3d.js';
export class BillDetailMixin {
    openBillDetailModal(billId) {
        const item = (this.history || []).find(h => h.id === billId);
        if (!item || !item.snapshot) return;
        const overlay = document.getElementById('billDetailModalOverlay');
        const bodyEl = document.getElementById('bdmBodyContent');
        const footEl = document.getElementById('bdmFooterActions');
        if (!overlay || !bodyEl || !footEl) return;

        this.activeDetailBillId = item.id;
        const snap = item.snapshot;
        const isInvoice = (snap.docType || 'QUOTATION') === 'INVOICE';
        const displayCust = (item.custName && item.custName !== 'Walk-in Customer') ? item.custName : 'Direct Bill';
        const phoneStr = this.formatPhoneWithCountryCode(item.custPhone || '');
        const hasDue = isInvoice && this.getBillPendingAmount(item) > 0;

        const avatarEl = document.getElementById('bdmAvatar');
        const titleEl = document.getElementById('bdmTitle');
        const subEl = document.getElementById('bdmSub');
        if (avatarEl) {
            avatarEl.textContent = this.getInitials(displayCust);
            avatarEl.classList.toggle('has-due', hasDue);
        }
        if (titleEl) titleEl.textContent = displayCust;
        const ymd = this.getHistoryItemDateStr(item);
        const dateTxt = ymd ? new Date(ymd).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '';
        if (subEl) subEl.textContent = [`${isInvoice ? 'Bill' : 'Quotation'} #${item.billNo}`, dateTxt, item.custLocation || phoneStr].filter(Boolean).join(' · ');

        // Design A (owner, 1 Dec 2026): where the money stands today + 4 actions, then the real
        // bill paper (same as the customer's), then payments.
        const esc = (v) => this.escapeHtml(String(v ?? ''));
        const total = Math.round(Number(snap.grandTotal) || 0);
        // A quotation shows its advance in the same bar (owner, 7 Dec 2026: bill and quotation look alike).
        const paid = this.getBillPaidAmount(item);
        const billedAs = !isInvoice && item.billedAs?.billNo ? item.billedAs.billNo : '';
        const due = isInvoice ? this.getBillPendingAmount(item) : 0;
        const over = isInvoice ? (this.getBillOverpaidAmount?.(item) || 0) : 0;
        const pct = total > 0 ? Math.max(0, Math.min(100, Math.round((paid / total) * 100))) : 0;
        const kind = !isInvoice ? 'quote' : over > 0 ? 'over' : due <= 0 ? 'paid' : paid > 0 ? 'part' : 'due';
        const head = {
            quote: ['QUOTATION TOTAL', total, billedAs ? `Billed #${billedAs}` : 'Quotation'],
            over: ['EXTRA RECEIVED', over, 'Check payments'],
            paid: ['PAID IN FULL', total, 'Paid'],
            part: ['STILL DUE', due, 'Part paid'],
            due: ['STILL DUE', due, 'Not paid yet']
        }[kind];
        const icon = {
            wa: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.4 8.4 0 0 1-12.3 7.4L3 21l2.1-5.6A8.4 8.4 0 1 1 21 11.5z"/></svg>',
            pdf: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/><path d="M12 12v6M9 15l3 3 3-3"/></svg>',
            edit: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>'
        };
        // Work details row under the status card (operator · hours · ft/hr · bit) — owner and managers.
        const showWork = isInvoice && !isHired(item) && FEATURES.workDetails && canWork();
        let workText = 'Compressor hours, operator, bit, hammer';
        if (showWork && item.work) {
            try { workText = workLine(item.work, snap); } catch { workText = 'Filled'; }
        }
        bodyEl.innerHTML = `
            <div class="sbv-status is-${kind}">
                <div class="sbv-top">
                    <div><span class="sbv-lbl">${head[0]}</span><strong class="sbv-amt">${this.formatINR(head[1])}</strong></div>
                    <span class="sbv-chip">${esc(head[2])}</span>
                </div>
                <div class="sbv-bar" role="img" aria-label="${isInvoice ? 'Received' : 'Advance'} ${this.formatINR(paid)} of ${this.formatINR(total)}"><i style="width:${pct}%"></i></div>
                <div class="sbv-sub"><span>${isInvoice ? 'Received' : 'Advance'} <strong class="is-paid">${this.formatINR(paid)}</strong></span><span>${isInvoice ? 'Bill total' : 'Estimate'} <strong>${this.formatINR(total)}</strong></span></div>
                <div class="sbv-actions ${isInvoice ? 'has-four' : 'has-three'}">
                    ${isInvoice
                        ? `<button type="button" class="sbv-act ${due > 0 ? 'is-pri' : ''}" id="bdmFootRecordPayBtn"><span class="sbv-rupee" aria-hidden="true">₹</span>${due > 0 ? 'Payment' : 'Payments'}</button>`
                        : ''}
                    <button type="button" class="sbv-act is-wa" id="bdmFootWaBtn">${icon.wa}WhatsApp</button>
                    <button type="button" class="sbv-act" id="bdmFootPdfBtn">${icon.pdf}PDF</button>
                    <button type="button" class="sbv-act" id="bdmFootEditBtn">${icon.edit}Edit</button>
                </div>
            </div>
            ${showWork ? `
            <button type="button" class="sbv-work" id="bdmWorkRow">
                <span class="sbv-work-ico" aria-hidden="true"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 18h20M4 18v-3a8 8 0 0 1 16 0v3M10 7V5h4v2"/></svg></span>
                <span class="sbv-work-txt"><strong>Work details</strong><small>${esc(workText)}</small></span>
                <span class="sbv-work-go">${item.work ? (canEditWork(this, item) ? 'Edit' : 'View') : 'Add'}</span>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>
            </button>` : ''}
            ${savedHammerHtml(snap)}
            <div class="sbv-paper"></div>`;
        if (isInvoice) { const row = billProfitRow(this, item); if (row) bodyEl.querySelector('.sbv-paper').before(row); }
        // Same small 3D icons as the preview's share tiles
        [['bdmFootRecordPayBtn', 'payment'], ['bdmFootWaBtn', 'whatsapp'], ['bdmFootPdfBtn', 'pdf'], ['bdmFootEditBtn', 'edit']]
            .forEach(([id, ic]) => { try { setButtonIcon3d(bodyEl.querySelector(`#${id}`), ic); } catch { /* ignore */ } });
        bodyEl.querySelector('.sbv-paper').appendChild(buildSavedBillPaper(this, item));
        // Payments: the same list as before (BillSheetMixin), under the bill.
        if (isInvoice) {
            const tmp = document.createElement('div');
            tmp.innerHTML = this.billSheetHtml(item, { payButtonClass: 'bdm-sheet-pay-btn' });
            const paySec = [...tmp.querySelectorAll('.bs-section')].pop();
            if (paySec) {
                const wrap = document.createElement('div');
                wrap.className = 'bill-sheet sbv-pays';
                wrap.appendChild(paySec);
                bodyEl.appendChild(wrap);
            }
        }
        bodyEl.querySelector('.bdm-sheet-pay-btn')?.setAttribute('id', 'bdmInlineRecordPayBtn');
        bodyEl.scrollTop = 0;

        // The actions are in the status card now.
        footEl.innerHTML = '';
        footEl.style.display = 'none';

        document.getElementById('bdmInlineRecordPayBtn')?.addEventListener('click', () => {
            this.openRecordPaymentModal(item.id);
        });
        document.getElementById('bdmFootRecordPayBtn')?.addEventListener('click', () => {
            this.openRecordPaymentModal(item.id);
        });
        document.getElementById('bdmFootWaBtn')?.addEventListener('click', () => {
            this.shareSavedHistoryBillOnWhatsApp(item.id);
        });
        document.getElementById('bdmFootEditBtn')?.addEventListener('click', () => {
            this.closeBillDetailModal();
            this.loadBillFromHistory(item.id, false, true);
        });
        document.getElementById('bdmWorkRow')?.addEventListener('click', () => {
            openWorkPage(this, item.id, {
                onSaved: (rec) => {
                    const row = document.getElementById('bdmWorkRow');
                    if (!row) return;
                    row.querySelector('small').textContent = rec.work ? workLine(rec.work, rec.snapshot) : 'Compressor hours, operator, bit, hammer';
                    row.querySelector('.sbv-work-go').textContent = rec.work ? (canEditWork(this, rec) ? 'Edit' : 'View') : 'Add';
                }
            });
        });
        document.getElementById('bdmFootPdfBtn')?.addEventListener('click', () => {
            const paper = bodyEl.querySelector('.saved-bill-paper');
            if (paper) this.exportBillAsPDF({ card: paper, billNo: item.billNo, custName: item.custName || '', docType: snap.docType });
        });

        overlay.style.display = 'flex';
        this.refreshIcons();

        // Signed-in companies: "who changed this bill" from the cloud activity log.
        if (getAccess()) {
            const box = document.createElement('div');
            box.className = 'act-box';
            const head = document.createElement('div');
            head.className = 'act-head';
            head.textContent = '🕘 History';
            const list = document.createElement('div');
            list.className = 'act-list';
            list.textContent = 'Loading…';
            box.append(head, list);
            bodyEl.appendChild(box);
            fetchActivity({ kind: 'bill', record: String(item.id), limit: 20 }).then((entries) => {
                if (this.activeDetailBillId !== item.id) return; // another bill was opened meanwhile
                if (entries === null) { box.remove(); return; }  // offline / not available
                renderActivityList(list, entries, (n) => this.formatINR(n));
            });
        }
    }

    closeBillDetailModal() {
        const overlay = document.getElementById('billDetailModalOverlay');
        if (overlay) overlay.style.display = 'none';
        this.activeDetailBillId = null;
    }
}
