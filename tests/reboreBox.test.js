import { describe, it, expect } from 'vitest';
import { reboreSplit } from '../src/features/bill/reboreBox.js';

describe('reboreSplit', () => {
    it('splits flushing and new drilling', () => {
        const res = { drillingType: 'repair', totalDepth: 850, oldBoreDepth: 500, oldBoreRate: 40, slabDetails: [{ slabIndex: -1, cost: 20000 }, { slabIndex: 2, cost: 30000 }, { slabIndex: 3, cost: 44050 }] };
        expect(reboreSplit(res)).toMatchObject({ flushFt: 500, newFt: 350, flushCost: 20000, newCost: 74050, drillTotal: 94050, shallower: false });
    });
    it('flags go-down-to less than the old bore', () => {
        const res = { drillingType: 'repair', totalDepth: 400, oldBoreDepth: 500, oldBoreRate: 40, slabDetails: [{ slabIndex: -1, cost: 16000 }] };
        expect(reboreSplit(res)).toMatchObject({ flushFt: 400, newFt: 0, shallower: true });
    });
    it('is null for a new bore or nothing typed', () => {
        expect(reboreSplit({ drillingType: 'new', totalDepth: 500 })).toBeNull();
        expect(reboreSplit({ drillingType: 'repair' })).toBeNull();
    });
});
