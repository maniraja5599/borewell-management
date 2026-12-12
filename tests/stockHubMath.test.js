import { describe, it, expect } from 'vitest';
import { feetDrilled, dieselMonth, shopNames, lastPipeCost } from '../src/features/stock/stockHubMath.js';

const bill = (rigId, day, depth, docType = 'INVOICE') => ({ rigId, billDate: `2026-12-${day}`, snapshot: { docType, totalDepth: depth } });

describe('stock hub maths', () => {
    it('feet drilled counts only final bills of the month and rig', () => {
        const bills = [bill('a', '02', 400), bill('a', '03', 300, 'QUOTATION'), bill('b', '04', 500), { rigId: 'a', billDate: '2026-11-30', snapshot: { docType: 'INVOICE', totalDepth: 900 } }];
        expect(feetDrilled(bills, { month: '2026-12', rigId: 'a' })).toBe(400);
        expect(feetDrilled(bills, { month: '2026-12' })).toBe(900);
    });
    it('diesel of a month: litres, amount, rate and litres per ft', () => {
        const cash = [
            { type: 'diesel', litres: 200, amount: 19000, date: '2026-12-01', rigId: 'a' },
            { type: 'diesel', litres: 50, amount: 0, date: '2026-12-05', rigId: 'a' },
            { type: 'diesel', litres: 99, amount: 9000, date: '2026-11-05', rigId: 'a' },
            { type: 'expense', amount: 500, date: '2026-12-01', rigId: 'a' },
            { type: 'diesel', litres: 10, amount: 950, date: '2026-12-01', rigId: 'b', deleted: true }
        ];
        const d = dieselMonth(cash, [bill('a', '02', 500)], { month: '2026-12', rigId: 'a' });
        expect(d).toEqual({ litres: 250, amount: 19000, rate: 95, feet: 500, perFt: 0.5 });
        expect(dieselMonth(cash, [], { month: '2026-12', rigId: 'a' }).perFt).toBeNull();
    });
    it('shops most used first, last cost per size', () => {
        const e = [
            { type: 'purchase', note: 'KPN', date: '2026-12-01', cost1: 1800 },
            { type: 'purchase', note: 'Sri Murugan', date: '2026-12-05', cost1: 1850, cost2: 0 },
            { type: 'purchase', note: 'KPN', date: '2026-11-01', cost2: 6400 },
            { type: 'opening', note: 'old', date: '2026-10-01' }
        ];
        expect(shopNames(e)).toEqual(['KPN', 'Sri Murugan']);
        expect(lastPipeCost(e, 'casing1')).toBe(1850);
        expect(lastPipeCost(e, 'casing2')).toBe(6400);
        expect(lastPipeCost([], 'casing1')).toBe(0);
    });
});
