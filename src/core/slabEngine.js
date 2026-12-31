// Borewell depth-slab pricing engine. Pure functions: same input -> same output, no DOM, no storage.
// Covered by tests/slabEngine.test.js (golden results recorded from the original app).
import { DEPTH_SLABS_DEFINITION } from '../config/constants.js';
import { gstSplit, SAC_BOREWELL } from './gstTax.js';
import { typedBores, boreHasWork } from './bores.js';
import { PVC5_NAME, PVC5_RATE } from './boreSize.js';

// Grace feet: a few extra feet billed at the slab's rate instead of the next one. Kept to 0–50 ft:
// a bigger number (e.g. 2000 typed into this box by mistake) would bill the whole bore at the
// first slab's rate and the step rates would never show (Maruthi Tube Well, 7 Dec 2026).
export const MAX_GRACE_FT = 50;
export function clampGraceFt(v, fallback = 5) {
    const n = parseInt(v, 10);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(MAX_GRACE_FT, Math.max(0, n));
}

export function normalizeSlabArray(rawSlabs, fallbackBaseRate = 90) {
    const source = (Array.isArray(rawSlabs) && rawSlabs.length > 0)
        ? rawSlabs
        : DEPTH_SLABS_DEFINITION.map(s => ({ ...s, rate: s.defaultRate }));

    let currentStart = 1;
    return source.map((s, idx) => {
        const defaultSpan = idx === 0 ? 300 : 100;
        let span = parseInt(s.span, 10);
        if (!span || span < 10) {
            const parsedEnd = parseInt(s.end, 10);
            span = (parsedEnd && parsedEnd >= currentStart) ? (parsedEnd - currentStart + 1) : defaultSpan;
        }
        const start = currentStart;
        const end = start + span - 1;
        currentStart = end + 1;
        const rate = Math.max(1, parseFloat(s.rate ?? s.defaultRate ?? fallbackBaseRate) || fallbackBaseRate);
        const rangeStr = `${String(start).padStart(3, '0')}-${end} ft`;
        return {
            start,
            end,
            span,
            rangeStr,
            rate
        };
    });
}

// Deepest foot the rate card has a slab for (end of its last slab). New bills may not go past it.
export function slabLadderEnd(rates) {
    const slabs = normalizeSlabArray(rates?.slabRates, rates?.baseDrillingRate || 90);
    return slabs.length ? slabs[slabs.length - 1].end : 0;
}

export function getEffectiveSlabs(rates, overrideBaseRate, targetDepth = 0) {
    const activeBase = overrideBaseRate > 0 ? overrideBaseRate : (rates.baseDrillingRate || 90);
    const storedSlabs = normalizeSlabArray(rates.slabRates, rates.baseDrillingRate || 90);

    const firstSlabRate = storedSlabs[0]?.rate || 90;
    const delta = activeBase - firstSlabRate;

    const result = storedSlabs.map((s) => ({
        start: s.start,
        end: s.end,
        span: s.span,
        rangeStr: s.rangeStr,
        rate: Math.max(1, s.rate + delta)
    }));

    // If a borewell depth exceeds the last explicitly defined slab row, auto-extend in 100 ft steps using the last step
    const maxNeeded = Math.min(3500, Math.max(0, parseInt(targetDepth, 10) || 0));
    if (result.length > 0 && maxNeeded > result[result.length - 1].end) {
        const lastStep = result.length >= 2
            ? Math.max(0, result[result.length - 1].rate - result[result.length - 2].rate)
            : 10;
        while (result[result.length - 1].end < maxNeeded) {
            const prev = result[result.length - 1];
            const start = prev.end + 1;
            const span = 100;
            const end = start + span - 1;
            const rate = Math.max(1, prev.rate + lastStep);
            result.push({
                start,
                end,
                span,
                rangeStr: `${String(start).padStart(3, '0')}-${end} ft`,
                rate
            });
        }
    }

    return result;
}

export function calculateNewBoreSlabs(rates, totalDepth, baseRate) {
    const slabs = getEffectiveSlabs(rates, baseRate, totalDepth);
    const bufferFt = clampGraceFt(rates.slabBufferFt);
    const slabDetails = [];
    let totalCost = 0;
    let remaining = totalDepth;
    let currentDepth = 1;

    for (let i = 0; i < slabs.length; i++) {
        if (remaining <= 0) break;
        const slab = slabs[i];
        const isLastSlab = (i === slabs.length - 1);

        let applicable;
        if (!isLastSlab && remaining > slab.span && (remaining - slab.span) <= bufferFt) {
            applicable = remaining;
        } else if (isLastSlab) {
            applicable = remaining;
        } else {
            applicable = Math.min(slab.span, remaining);
        }

        if (applicable > 0) {
            const cost = applicable * slab.rate;
            totalCost += cost;
            const endDepth = currentDepth + applicable - 1;
            slabDetails.push({
                slabIndex: i,
                range: `${String(currentDepth).padStart(3, '0')}–${endDepth} ft`,
                depth: applicable,
                rate: slab.rate,
                cost
            });
            currentDepth += applicable;
            remaining -= applicable;
        }
    }

    return { totalCost, slabDetails };
}

export function calculateRepairBoreSlabs(rates, oldBoreDepth, totalDepth, baseRate) {
    const slabs = getEffectiveSlabs(rates, baseRate, totalDepth);
    const bufferFt = clampGraceFt(rates.slabBufferFt);
    const slabDetails = [];
    let totalCost = 0;

    // Only the old bore cleaned, nothing drilled deeper: the whole old depth is charged (as computeBillTotals says it).
    const validOldDepth = totalDepth > 0 ? Math.min(oldBoreDepth, totalDepth) : oldBoreDepth;
    if (validOldDepth > 0) {
        const flushRate = rates.oldBoreRate || 40;
        const flushCost = validOldDepth * flushRate;
        totalCost += flushCost;
        slabDetails.push({
            slabIndex: -1,
            range: `001–${validOldDepth} ft (Flush)`,
            depth: validOldDepth,
            rate: flushRate,
            cost: flushCost
        });
    }

    let remaining = Math.max(0, totalDepth - validOldDepth);
    let currentDepth = validOldDepth + 1;

    for (let i = 0; i < slabs.length; i++) {
        if (remaining <= 0) break;
        const slab = slabs[i];
        const adjStart = Math.max(slab.start, currentDepth);

        if (adjStart <= slab.end || i === slabs.length - 1) {
            const standardSpan = (i === slabs.length - 1) ? remaining : (slab.end - adjStart + 1);
            const isLastSlab = (i === slabs.length - 1);

            let applicable;
            if (!isLastSlab && remaining > standardSpan && (remaining - standardSpan) <= bufferFt) {
                applicable = remaining;
            } else {
                applicable = Math.min(standardSpan, remaining);
            }

            if (applicable > 0) {
                const adjEnd = adjStart + applicable - 1;
                const cost = applicable * slab.rate;
                totalCost += cost;
                slabDetails.push({
                    slabIndex: i,
                    range: `${String(adjStart).padStart(3, '0')}–${adjEnd} ft`,
                    depth: applicable,
                    rate: slab.rate,
                    cost
                });
                remaining -= applicable;
                currentDepth = adjEnd + 1;
            }
        }
    }

    return { totalCost, slabDetails };
}

/** Units for "other item" rows next to the casing pipes. */
export const EXTRA_ITEM_UNITS = ['ft', 'nos', 'set'];

/**
 * "Other items" the user adds next to the casing pipes (sites that use something other than
 * pipes: MS pipe, motor fitting, cap …). Each row: name, qty + unit, rate. Amount = qty × rate;
 * with no qty the rate is the amount. Rows without an amount are dropped from the bill.
 */
export function normalizeExtraItems(list) {
    if (!Array.isArray(list)) return [];
    const out = [];
    for (const it of list) {
        if (!it || typeof it !== 'object') continue;
        const qty = Math.max(0, Number(it.qty) || 0);
        const rate = Math.max(0, Number(it.rate) || 0);
        const amount = Math.round(qty > 0 ? qty * rate : rate);
        if (amount <= 0) continue;
        out.push({
            id: String(it.id || ''),
            name: String(it.name || '').trim().slice(0, 60) || 'Other item',
            qty,
            unit: EXTRA_ITEM_UNITS.includes(it.unit) ? it.unit : 'ft',
            rate,
            amount
        });
    }
    return out;
}

/**
 * "Add hammer feet to every bill" (owner, 31 Dec 2026): the rate card's grace feet are the hammer's length
 * and go on the bill as feet: 500 ft drilled = 505 ft billed. 0 = off, or "Not this bill".
 * s.hammerEach = other hammer feet for this bill only (the pencil on the line).
 */
export const hammerFeetFor = (rates, s) => (rates?.hammerOnBill === true && !s?.hammerOff ? clampGraceFt(s?.hammerEach > 0 ? s.hammerEach : rates.slabBufferFt) : 0);

/**
 * With the hammer feet on the bill the typed feet are the feet drilled, so grace feet are not used: they stand for the
 * same hammer length and it would count twice (owner, 31 Dec 2026: 303 ft put 308 ft into the first slab).
 */
export const slabRatesFor = (rates, s) => (hammerFeetFor(rates, s) > 0 ? { ...rates, slabBufferFt: 0 } : rates);

/** The hammer feet at the rate of the last slab drilled, inside that slab's line. Nothing drilled (only flushing) = none. */
function withHammer(calc, ft) {
    const at = calc.slabDetails.reduce((last, d, i) => (d.slabIndex >= 0 ? i : last), -1);
    if (!(ft > 0) || at < 0) return calc;
    const more = ft * calc.slabDetails[at].rate;
    return {
        totalCost: calc.totalCost + more,
        slabDetails: calc.slabDetails.map((d, i) => (i === at ? { ...d, range: d.range.replace(/(\d+) ft/, (_, end) => `${Number(end) + ft} ft`), depth: d.depth + ft, cost: d.cost + more } : d)),
        hammerFt: ft
    };
}

/** One bore's drilling: re-bore (flushing + new feet) or new bore, with the hammer feet when they go on the bill. */
function boreSlabs(rates, s, b) {
    const r = slabRatesFor(rates, s);
    return withHammer(s.drillingType === 'repair'
        ? calculateRepairBoreSlabs(r, b.oldBoreDepth, b.totalDepth, b.baseDrillingRate)
        : calculateNewBoreSlabs(r, b.totalDepth, b.baseDrillingRate), hammerFeetFor(rates, s));
}

/** 7″ rate of this bill: the pipe's, or "drilling only" (casing hole drilled, no pipe from stock). */
const rate7Of = (rates, s) => (s.pvc7Mode === 'drill' ? (Number(s.pvc7DrillRate) > 0 ? Number(s.pvc7DrillRate) : 200) : rates.pvc7Rate);
const rate5Of = (rates) => (Number(rates.pvc5Rate) > 0 ? Number(rates.pvc5Rate) : PVC5_RATE);

/** What one bore of a bill with several comes to: { drilling, casing, bata, total } (an empty bore = 0). */
export function boreAmounts(rates, s, b) {
    if (!boreHasWork(b)) return { drilling: 0, casing: 0, bata: 0, total: 0 };
    const drilling = boreSlabs(rates, s, b).totalCost;
    const casing = b.pvc5Length * rate5Of(rates) + b.pvc7Length * rate7Of(rates, s) + b.pvc10Length * rates.pvc10Rate;
    return { drilling, casing, bata: b.bata, total: Math.round(drilling + casing + b.bata) };
}

/**
 * A bill with several bores: the figures of all of them, added up, and the rows to keep.
 * null = one bore (then the bill is worked out exactly as before); { one } = only one row has work.
 */
function sumBores(rates, s) {
    const list = typedBores(s);
    if (!list.length) return null;
    const live = list.filter(boreHasWork);
    if (live.length < 2) return { one: live[0] || list[0] };
    const out = { totalDepth: 0, oldBoreDepth: 0, pvc5Length: 0, pvc7Length: 0, pvc10Length: 0, bata: 0, totalCost: 0, hammerFt: 0, slabDetails: [], rows: [] };
    live.forEach((b, i) => {
        const calc = boreSlabs(rates, s, b);
        for (const k of ['totalDepth', 'oldBoreDepth', 'pvc5Length', 'pvc7Length', 'pvc10Length', 'bata']) out[k] += b[k];
        out.totalCost += calc.totalCost;
        out.hammerFt += calc.hammerFt || 0;
        // The bore's name is inside the range too: every screen, and phones still on an older version,
        // then say which bore a line belongs to.
        for (const d of calc.slabDetails) out.slabDetails.push({ ...d, range: `Bore ${i + 1} · ${d.range.replace(/^0+(?=\d)/, '')}`, bore: i + 1 });
        out.rows.push({ ...b, drillingCost: calc.totalCost, ...(calc.hammerFt > 0 ? { hammerFt: calc.hammerFt } : {}) });
    });
    return out;
}

/**
 * Full bill totals from the bill being edited (`s` = session state) and the active rate profile.
 * Returns the same object the app stores as `lastResult` and renders on the receipt.
 * `gst` (optional): { supplierGstin, supplierCode, posCode, posName } — with a business GSTIN a GST
 * bill gets CGST + SGST or IGST and its place of supply (tax invoice); without, one GST line as before.
 */
export function computeBillTotals(rates, s, gst = null) {
    let many = sumBores(rates, s);
    if (many?.one) {
        rates = { ...rates, boreBataRate: many.one.bata };
        s = { ...s, ...many.one };
        many = null;
    }
    const totalDepth = many ? many.totalDepth : s.totalDepth;
    const oldBoreDepth = many ? many.oldBoreDepth : s.oldBoreDepth;
    const baseDrillingRate = many ? many.rows[0].baseDrillingRate : s.baseDrillingRate;
    const pvc7Length = many ? many.pvc7Length : s.pvc7Length;
    const pvc10Length = many ? many.pvc10Length : s.pvc10Length;
    const pvc5Length = many ? many.pvc5Length : Math.max(0, Number(s.pvc5Length) || 0);
    const pvc5Rate = rate5Of(rates);
    const gstEnabled = s.gstEnabled;
    const custGst = (s.custGst || '').trim().toUpperCase();

    const collarCapCost = s.collarCapCost;
    const transportSurveyCost = s.transportSurveyCost;
    const customExtraLabel = s.customExtraLabel || 'Extra Charges';
    const customExtraAmount = s.customExtraAmount;
    const customNote = (s.customNote || '').trim();
    const discountAmount = s.discountAmount;
    const advancePaidAmount = s.advancePaidAmount;
    // 5" casing (4.75" bores) is billed as an item line, so every paper, message and report shows it
    // the same way (also phones still on an older version). Its feet and rate are kept beside it.
    const extraItems = normalizeExtraItems([
        ...(pvc5Length > 0 ? [{ id: 'pvc5', name: PVC5_NAME, qty: pvc5Length, unit: 'ft', rate: pvc5Rate }] : []),
        ...(Array.isArray(s.extraItems) ? s.extraItems.filter((it) => it?.id !== 'pvc5') : [])
    ]);
    const extraItemsCost = extraItems.reduce((sum, it) => sum + it.amount, 0);
    // Discount given while recording a payment (sum of the bill's payment discounts). It comes
    // off after GST; grandTotal is what the customer finally owes, so every screen that reads
    // grandTotal − payments (Bills, Customers, report, cloud) stays in step.
    const paymentDiscount = Math.max(0, Math.round(Number(s.paymentDiscount) || 0));

    const slabCalc = many || boreSlabs(rates, s, { oldBoreDepth, totalDepth, baseDrillingRate });

    const drillingCost = slabCalc.totalCost;
    // 7″ casing: with pipe (rates.pvc7Rate) or "drilling only" — casing hole drilled, no pipe from
    // stock (e.g. pulled out of a dry bore) — at the bill's own drilling-only rate.
    const pvc7Mode = s.pvc7Mode === 'drill' ? 'drill' : 'pipe';
    const pvc7Rate = rate7Of(rates, s);
    const pvc7Cost = pvc7Length * pvc7Rate;
    const pvc10Cost = pvc10Length * rates.pvc10Rate;
    // Show ₹0 initially before any depth, pipe, or extra charge is entered; auto-apply Bore Bata as soon as billing starts
    const hasAnyBillActivity = (
        totalDepth > 0 ||
        oldBoreDepth > 0 ||
        pvc7Length > 0 ||
        pvc10Length > 0 ||
        collarCapCost > 0 ||
        transportSurveyCost > 0 ||
        customExtraAmount > 0 ||
        extraItemsCost > 0
    );
    const boreBataCost = many ? many.bata : (hasAnyBillActivity ? (rates.boreBataRate ?? 2000) : 0);

    const grossSubtotal = drillingCost + pvc7Cost + pvc10Cost + extraItemsCost + boreBataCost + collarCapCost + transportSurveyCost + customExtraAmount;
    const taxableAmount = Math.max(0, grossSubtotal - discountAmount);
    const gstAmount = gstEnabled ? Math.round((taxableAmount * rates.gstPercentage) / 100) : 0;
    const totalBeforePaymentDiscount = taxableAmount + gstAmount;
    const appliedPaymentDiscount = Math.min(paymentDiscount, totalBeforePaymentDiscount);
    const grandTotal = totalBeforePaymentDiscount - appliedPaymentDiscount;
    const balancePayable = Math.max(0, grandTotal - advancePaidAmount);
    const avgPerFoot = totalDepth > 0 ? (drillingCost / totalDepth) : 0;

    const validOldBoreDepth = many
        ? (s.drillingType === 'repair' ? many.rows.reduce((t, b) => t + (b.totalDepth > 0 ? Math.min(b.oldBoreDepth, b.totalDepth) : b.oldBoreDepth), 0) : 0)
        : s.drillingType === 'repair'
        ? (totalDepth > 0 ? Math.min(oldBoreDepth, totalDepth) : oldBoreDepth)
        : 0;
    const oldBoreRate = rates.oldBoreRate || 40;
    const oldBoreCost = validOldBoreDepth * oldBoreRate;

    return {
        drillingType: s.drillingType,
        docType: s.docType || 'QUOTATION',
        boreDia: s.boreDia,
        totalDepth,
        oldBoreDepth,
        oldBoreRate,
        oldBoreCost,
        baseDrillingRate,
        pvc7Length,
        pvc7Rate,
        // Only on drilling-only bills: every other bill stays exactly as before.
        ...(pvc7Mode === 'drill' ? { pvc7Mode, pvc7DrillName: String(s.pvc7DrillName || '').slice(0, 40) } : {}),
        pvc7Cost,
        pvc10Length,
        pvc10Rate: rates.pvc10Rate,
        pvc10Cost,
        // Only on bills that have them: every other bill stays exactly as before.
        ...(pvc5Length > 0 ? { pvc5Length, pvc5Rate, pvc5Cost: Math.round(pvc5Length * pvc5Rate) } : {}),
        ...(many ? { bores: many.rows } : {}),
        // totalDepth stays the feet really drilled (diesel, bit life, profit); the bill shows totalDepth + hammerFt.
        ...(slabCalc.hammerFt > 0 ? { hammerFt: slabCalc.hammerFt } : {}),
        ...(slabCalc.hammerFt > 0 && s.hammerEach > 0 && hammerFeetFor(rates, s) !== hammerFeetFor(rates, {}) ? { hammerEach: hammerFeetFor(rates, s) } : {}),
        ...(rates.hammerOnBill === true && s.hammerOff ? { hammerOff: true } : {}),
        extraItems,
        extraItemsCost,
        boreBataCost,
        collarCapCost,
        transportSurveyCost,
        customExtraLabel,
        customExtraAmount,
        customNote,
        grossSubtotal,
        discountAmount,
        gstEnabled,
        custGst: gstEnabled ? custGst : '',
        gstPercentage: rates.gstPercentage,
        gstAmount,
        totalBeforePaymentDiscount,
        paymentDiscount: appliedPaymentDiscount,
        grandTotal,
        advancePaidAmount,
        // UPI / Bank only when an advance came that way (cash bills stay exactly as before).
        ...(advancePaidAmount > 0 && (s.advancePaidBy === 'upi' || s.advancePaidBy === 'bank') ? { advancePaidBy: s.advancePaidBy } : {}),
        balancePayable,
        avgPerFoot,
        slabDetails: slabCalc.slabDetails,
        slabBufferFt: clampGraceFt(rates.slabBufferFt),
        drillingCost,
        // Tax invoice (only GST bills of a business with a GSTIN): every other bill stays exactly as before.
        ...(gstEnabled && gst?.supplierGstin && gst?.supplierCode ? {
            taxableAmount,
            supplierGstin: gst.supplierGstin,
            supplierCode: gst.supplierCode,
            posCode: gst.posCode || gst.supplierCode,
            posName: gst.posName || '',
            sac: SAC_BOREWELL,
            ...gstSplit(gstAmount, gst.supplierCode, gst.posCode || gst.supplierCode)
        } : {})
    };
}
