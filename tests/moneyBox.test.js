// Money boxes: commas while typing, the amount in words, plain digits for the app (owner, 30 Dec 2026).
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { caretAfter, commaMoney, moneyWords, plainMoney } from '../src/ui/moneyBox.js';
import { digitLimit } from '../src/ui/typeLimit.js';

describe('money boxes', () => {
    it('commas the Indian way, for every length', () => {
        const typed = '123456789'; const seen = [];
        for (let i = 0; i <= typed.length; i += 1) seen.push(commaMoney(typed.slice(0, i)));
        expect(seen).toEqual(['', '1', '12', '123', '1,234', '12,345', '1,23,456', '12,34,567', '1,23,45,678', '12,34,56,789']);
        for (const n of [5, 85000, 3000000, 4500000, 5000000, 99999999]) expect(commaMoney(String(n))).toBe(n.toLocaleString('en-IN'));
        expect([commaMoney('1250.5'), commaMoney('94.'), commaMoney('0.75')]).toEqual(['1,250.5', '94.', '0.75']);
    });
    it('the app gets plain digits, whatever was typed or pasted', () => {
        expect(['₹ 50,00,000', '50 00 000', 'Rs.', '', null, undefined, 'abc', '12-3'].map((x) => plainMoney(x))).toEqual(['5000000', '5000000', '', '', '', '', '', '123']);
        expect([plainMoney('1,250.50', true), plainMoney('.5', true), plainMoney('1.2.3', true), plainMoney('1250.50')]).toEqual(['1250.50', '0.5', '1.23', '1250']);
    });
    it('in words from one thousand', () => {
        expect([5000000, 3000000, 4500000, 85000].map(moneyWords)).toEqual(['Fifty lakh rupees', 'Thirty lakh rupees', 'Forty-five lakh rupees', 'Eighty-five thousand rupees']);
        expect(['', '0', '999', null, 'x'].map(moneyWords)).toEqual(['', '', '', '', '']);
        expect([moneyWords('1000'), moneyWords('10000000'), moneyWords('12345678')]).toEqual(['One thousand rupees', 'One crore rupees', 'One crore twenty-three lakh forty-five thousand six hundred seventy-eight rupees']);
    });
    it('the cursor stays after the same digit', () => {
        expect([0, 1, 2, 3, 7].map((n) => caretAfter('50,00,000', n))).toEqual([0, 1, 2, 4, 9]);
        expect(caretAfter('', 0)).toBe(0);
    });
    it('the commas do not use up the length of the box', () => {
        expect(digitLimit({ dataset: { digits: '8' }, maxLength: -1 })).toBe(8);
        expect(digitLimit({ dataset: {}, maxLength: 7 })).toBe(7);
    });
    it('every rupee box of index.html that can hold thousands is one', () => {
        const html = readFileSync('index.html', 'utf8');
        for (const id of ['rpmAmountInput', 'rpmDiscountInput', 'advancePaidAmount', 'discountAmount', 'customExtraAmount', 'billBoreBataInput', 'masterBoreBata']) expect(html, id).toMatch(new RegExp(`id="${id}" data-money="1"`));
    });
});
