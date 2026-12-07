import { describe, it, expect } from 'vitest';
import { billLines, billChips } from '../src/features/bill/liveBill.js';

const res = {
    totalDepth: 450, drillingCost: 43000, pvc7Length: 60, pvc7Rate: 400, pvc7Cost: 24000, slabDetails: [{ range: '1-300', depth: 300, rate: 90 }, { range: '301-400', depth: 100, rate: 100 }, { range: '401-450', depth: 50, rate: 120 }], pvc10Length: 0, pvc10Cost: 0,
    extraItems: [{ name: 'MS pipe', qty: 2, unit: 'pcs', amount: 3000 }], boreBataCost: 2000, collarCapCost: 1500,
    transportSurveyCost: 0, customExtraAmount: 0, discountAmount: 1000, gstEnabled: false, gstAmount: 0,
    paymentDiscount: 0, grossSubtotal: 73500, grandTotal: 72500, advancePaidAmount: 20000, balancePayable: 52500
};

describe('Bill so far lines', () => {
    it('lists every charge in bill order, skips zero lines, marks the discount', () => {
        expect(billLines(res)).toEqual([
            { label: 'Drilling 450 ft', amount: 43000, kind: '', sub: '300×₹90 + 100×₹100 + 50×₹120', slabs: [{ range: '1-300', feet: 300, rate: 90, cost: 27000 }, { range: '301-400', feet: 100, rate: 100, cost: 10000 }, { range: '401-450', feet: 50, rate: 120, cost: 6000 }] },
            { label: '7" casing 60 ft', amount: 24000, kind: '', sub: '60×₹400' },
            { label: 'MS pipe 2 pcs', amount: 3000, kind: '' },
            { label: 'Bore bata', amount: 2000, kind: '' },
            { label: 'Collar cap', amount: 1500, kind: '' },
            { label: 'Discount', amount: 1000, kind: 'minus' }
        ]);
    });
    it('top bar chips are feet, not money', () => {
        expect(billChips({ ...res, pvc10Length: 20 })).toEqual(['Drill 450 ft', '7" 60 ft', '10" 20 ft']);
        expect(billChips({ ...res, pvc7Mode: 'drill' })).toEqual(['Drill 450 ft', '7" drill 60 ft']);
        expect(billChips(null)).toEqual([]);
    });
    it('drilling-only 7" and GST', () => {
        const l = billLines({ ...res, pvc7Mode: 'drill', gstEnabled: true, gstPercentage: 18, gstAmount: 500 });
        expect(l.find((x) => x.label.startsWith('7"')).label).toBe('7" drilling 60 ft');
        expect(l.find((x) => x.kind === 'plus')).toEqual({ label: 'GST 18%', amount: 500, kind: 'plus' });
    });
});
