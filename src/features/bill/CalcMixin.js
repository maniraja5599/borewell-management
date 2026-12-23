// Auto-split from the original single-file app.js. Methods are mixed into BoreBillSaaSApp (see app/App.js).
import { normalizeSlabArray, getEffectiveSlabs, calculateNewBoreSlabs, calculateRepairBoreSlabs, computeBillTotals, slabLadderEnd } from '../../core/slabEngine.js';
import { boreDepths, typedBores } from '../../core/bores.js';
import { checkGstin, gstCodeOf, stateOfGstCode } from '../customers/place.js';

// Old sanity limit; still used for saved bills (some were billed past their slabs before the limit existed).
const SAVED_BILL_MAX_DEPTH = 2500;

export class CalcMixin {
    // New bills: only as deep as the rate card's slabs go. Saved bills keep the old limit.
    // A bill can never be deeper than the rate card's last slab (the owner's rule): no price exists
    // past it. A saved bill being edited keeps its own depth even if the slabs were shortened later.
    getBillDepthLimit() {
        const ladder = slabLadderEnd(this.rates) || 0;
        if (this.loadedHistoryBillId) {
            const saved = (this.history || []).find((h) => h.id === this.loadedHistoryBillId);
            return Math.max(ladder, ...boreDepths(saved?.snapshot)) || SAVED_BILL_MAX_DEPTH;
        }
        return ladder || SAVED_BILL_MAX_DEPTH;
    }

    // Keeps the depth field's max / hint in step with the rate card, and pulls a depth that is
    // already past the last slab (restored draft, switched to a shorter rate card) back to it.
    syncDepthLimit() {
        const el = document.getElementById('totalDepth');
        if (!el) return;
        const limit = this.getBillDepthLimit();
        if (el.max !== String(limit)) el.max = String(limit);
        // Empty box shows 0 like the casing boxes: "up to 2200" pushed the + button off the card on a
        // phone (owner, 21 Dec 2026). The limit stays in the title, the screen-reader label and the
        // message under the box when a deeper depth is typed.
        if (el.placeholder !== '0') el.placeholder = '0';
        const full = `Drilling depth in feet (up to ${limit} ft)`;
        if (el.title !== full) { el.title = full; el.setAttribute('aria-label', full); }
        const v = parseInt(el.value, 10) || 0;
        if (v > limit && document.activeElement !== el) {
            el.value = String(limit);
            this.showDepthLimitMsg?.(v, limit);
        }
        if (v < limit) this.hideDepthLimitMsg?.();
    }

    normalizeSlabArray(rawSlabs, fallbackBaseRate = 90) {
        return normalizeSlabArray(rawSlabs, fallbackBaseRate);
    }

    getEffectiveSlabs(overrideBaseRate, targetDepth = 0) {
        return getEffectiveSlabs(this.rates, overrideBaseRate, targetDepth);
    }

    calculateNewBoreSlabs(totalDepth, baseRate) {
        return calculateNewBoreSlabs(this.rates, totalDepth, baseRate);
    }

    calculateRepairBoreSlabs(oldBoreDepth, totalDepth, baseRate) {
        return calculateRepairBoreSlabs(this.rates, oldBoreDepth, totalDepth, baseRate);
    }

    /**
     * For GST bills: the business GSTIN and the place of supply (picked by hand, else the bore site
     * customer's state, else the business's own state). null without a right GSTIN: one GST line as before.
     */
    gstContext() {
        const g = checkGstin(this.brand?.gstNumber || '');
        if (!g.ok) return null;
        let posCode = /^\d{2}$/.test(this.state?.posCode || '') ? this.state.posCode : '';
        if (!posCode) posCode = gstCodeOf(this.findActiveBillCustomer?.()?.state) || g.stateCode;
        return { supplierGstin: g.value, supplierCode: g.stateCode, posCode, posName: stateOfGstCode(posCode) };
    }

    calculateAndRender(options = {}) {
        this.syncDepthLimit();
        if (!this.loadedHistoryBillId) this.state.paymentDiscount = 0;
        this.persistCurrentSession();

        this.lastResult = computeBillTotals(this.rates, this.state, this.gstContext());

        // Several bores: the boxes, slab line and Re-Bore lines speak about the open bore only.
        this.boreResult = typedBores(this.state).length
            ? computeBillTotals(this.rates, { ...this.state, bores: null })
            : this.lastResult;

        this.renderReceiptUI(this.lastResult, options);
    }

    /** Put one bore's figures in the boxes (several bores on one bill). */
    fillBoreBoxes(b) {
        const set = (id, v) => { const e = document.getElementById(id); if (e) e.value = v; };
        for (const k of ['totalDepth', 'oldBoreDepth', 'pvc5Length', 'pvc7Length', 'pvc10Length']) set(k, b[k] > 0 ? b[k] : '');
        set('baseDrillingRate', b.baseDrillingRate || this.rates.baseDrillingRate || 90);
        set('billBoreBataInput', b.bata);
    }

    /** Back to a bill with one bore. */
    clearBores() {
        if (!this.state) return;
        delete this.state.bores;
        delete this.state.openBore;
    }
}
