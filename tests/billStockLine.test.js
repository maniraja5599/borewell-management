import { describe, it, expect } from 'vitest';
import { stockLineFor } from '../src/features/stock/billStockLine.js';

describe('stockLineFor — pipe stock under a casing card', () => {
    it('new bill: stock before → after', () => {
        expect(stockLineFor({ balance: 340, nowUse: 60 })).toEqual({ text: 'Stock 340 → 280 ft', tone: 'ok' });
    });
    it('nothing typed yet: just the stock', () => {
        expect(stockLineFor({ balance: 340, nowUse: 0 })).toEqual({ text: 'Stock 340 ft', tone: 'muted' });
    });
    it('not enough pipe: red with how much is short', () => {
        expect(stockLineFor({ balance: 40, nowUse: 60 })).toEqual({ text: 'Stock 40 ft · 20 ft short', tone: 'bad' });
    });
    it('editing a saved bill counts only the change', () => {
        // stock 280 already has this bill's 60 ft taken out; 70 now → 10 more
        expect(stockLineFor({ balance: 280, savedUse: 60, nowUse: 70 }).text).toBe('Stock 340 → 270 ft');
    });
    it('quotation and drilling only take no pipe', () => {
        expect(stockLineFor({ balance: 340, nowUse: 60, quotation: true }).text).toBe('Quotation · stock not used');
        expect(stockLineFor({ balance: 340, nowUse: 60, drillOnly: true }).text).toBe('No pipe from stock');
    });
    it('big numbers in Indian style', () => {
        expect(stockLineFor({ balance: 12000, nowUse: 100 }).text).toBe('Stock 12,000 → 11,900 ft');
    });
    it('New Bill counts in pipes (20 ft a pipe)', () => {
        expect(stockLineFor({ balance: 2400, nowUse: 40, pipeFt: 20 })).toEqual({ text: 'Stock 120 → 118 pipes', tone: 'ok' });
        expect(stockLineFor({ balance: 600, nowUse: 0, pipeFt: 20 }).text).toBe('Stock 30 pipes');
        expect(stockLineFor({ balance: 20, nowUse: 60, pipeFt: 20 })).toEqual({ text: 'Stock 1 pipe · 2 pipes short', tone: 'bad' });
        expect(stockLineFor({ balance: 160, nowUse: 50, pipeFt: 20 }).text).toBe('Stock 8 → 5.5 pipes');
    });
});
