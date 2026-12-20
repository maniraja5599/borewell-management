import { describe, it, expect } from 'vitest';
import { markMatch, lastBoreDay, dayShort, listSubLine, pickedSubLine, noMatchText } from '../src/features/customers/custLook.js';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const bill = (day, docType = 'INVOICE') => ({ billDate: day, snapshot: { docType } });

describe('New Bill customer words', () => {
    it('marks the typed letters, any case, and escapes the rest', () => {
        expect(markMatch('Murugan', 'mur', esc)).toBe('<mark class="nbc-hit">Mur</mark>ugan');
        expect(markMatch('Kannan', 'ann', esc)).toBe('K<mark class="nbc-hit">ann</mark>an');
        expect(markMatch('A<b>', '', esc)).toBe('A&lt;b>');
        expect(markMatch('Selvi', 'xyz', esc)).toBe('Selvi');
    });

    it('last bore = newest final bill; quotations do not count', () => {
        expect(lastBoreDay([bill('2026-11-05'), bill('2026-12-02'), bill('2026-12-10', 'QUOTATION')])).toBe('2026-12-02');
        expect(lastBoreDay([bill('2026-12-10', 'QUOTATION')])).toBe('');
        expect(lastBoreDay([])).toBe('');
    });

    it('short day: year only when it is not this year', () => {
        expect(dayShort('2026-12-02', 2026)).toBe('2 Dec');
        expect(dayShort('2025-01-15', 2026)).toBe('15 Jan 2025');
        expect(dayShort('bad', 2026)).toBe('');
    });

    it('list line and picked line', () => {
        expect(listSubLine({ billsCount: 1, lastDay: '2026-12-02' }, 2026)).toBe('Last bore 2 Dec · 1 bill');
        expect(listSubLine({ billsCount: 2, lastDay: '' }, 2026)).toBe('2 bills');
        expect(listSubLine({ billsCount: 0 }, 2026)).toBe('No bills yet');
        expect(pickedSubLine({ billsCount: 3, lastDay: '2026-12-02' }, 2026)).toBe('3 bills · last bore 2 Dec');
        expect(pickedSubLine({ billsCount: 0 }, 2026)).toBe('');
    });

    it('not found: name or mobile, in English', () => {
        expect(noMatchText('Senthil')).toEqual({ isDigits: false, title: 'No saved customer named', value: 'Senthil' });
        expect(noMatchText(' 98421 ').isDigits).toBe(true);
        expect(noMatchText('98421').title).toBe('No saved customer with mobile');
    });
});
