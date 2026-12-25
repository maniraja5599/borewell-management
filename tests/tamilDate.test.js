// The Tamil date: month starts as in the printed daily calendars (sheets looked at on 25 Dec 2026), never a guess.
import { describe, it, expect } from 'vitest';
import { tamilDate, tamilText, tamilMonthLine, monthStarts, moonOf, rahuKalam } from '../src/features/bookings/tamilDate.js';

describe('Tamil date', () => {
    it('is the date on the printed sheet', () => {
        const sheets = {
            // 2027 and 2026
            '2027-01-18': 'Thai 4', '2027-01-15': 'Thai 1', '2027-08-17': 'Aadi 32', '2027-09-17': 'Aavani 31', '2027-12-16': 'Karthigai 30',
            '2026-12-16': 'Margazhi 1', '2026-12-25': 'Margazhi 10', '2026-06-15': 'Aani 1', '2026-01-14': 'Margazhi 30',
            // older years: the evening limit of each month
            '2025-03-14': 'Maasi 30', '2024-02-13': 'Maasi 1', '2024-05-14': 'Vaikasi 1', '2024-07-16': 'Aani 32', '2024-10-17': 'Purattasi 31', '2024-11-16': 'Karthigai 1',
            '2022-08-17': 'Aavani 1', '2022-09-17': 'Aavani 32', '2021-03-14': 'Panguni 1', '2020-05-14': 'Vaikasi 1', '2020-07-16': 'Aadi 1', '2020-10-17': 'Aippasi 1',
            '2018-08-17': 'Aavani 1', '2018-09-17': 'Purattasi 1', '2016-07-16': 'Aadi 1', '2016-11-16': 'Karthigai 1', '2014-08-17': 'Aavani 1', '2014-09-17': 'Purattasi 1',
            '2012-07-16': 'Aadi 1', '2011-06-15': 'Vaikasi 32', '2011-12-16': 'Karthigai 30', '2010-09-17': 'Purattasi 1', '2009-02-12': 'Thai 30', '2009-11-16': 'Aippasi 30'
        };
        for (const [day, text] of Object.entries(sheets)) expect([day, tamilText(day)]).toEqual([day, text]);
    });
    it('Pongal and the Tamil new year', () => {
        for (const d of ['2018-01-14', '2022-01-14', '2025-01-14', '2024-01-15', '2026-01-15', '2027-01-15']) expect([d, tamilText(d)]).toEqual([d, 'Thai 1']);
        for (const d of ['2012-04-13', '2016-04-14', '2024-04-14', '2025-04-14', '2026-04-14', '2027-04-14']) expect([d, tamilText(d)]).toEqual([d, 'Chithirai 1']);
    });
    it('every day of 20 years has a date, one after the other, and a month has 29 to 32 days', () => {
        let was = tamilDate('2025-12-31');
        for (let t = Date.UTC(2026, 0, 1); t < Date.UTC(2046, 0, 1); t += 864e5) {
            const now = tamilDate(new Date(t).toISOString().slice(0, 10));
            if (now.day === 1) expect(was.day).toBeGreaterThanOrEqual(29);
            else expect([now.month, now.day]).toEqual([was.month, was.day + 1]);
            expect(now.day).toBeLessThanOrEqual(32);
            was = now;
        }
        expect(monthStarts(2027).map((x) => x.month)).toEqual([9, 10, 11, 0, 1, 2, 3, 4, 5, 6, 7, 8]);
    });
    it('the line under the month, and nothing for a word that is not a day', () => {
        expect(tamilMonthLine('2027-01')).toBe('Margazhi, Thai from 15 Jan');
        expect(tamilDate('soon')).toBe(null);
        expect(tamilText('')).toBe('');
    });
});

describe('Ashtami, Navami and Rahu Kalam', () => {
    it('January 2027: the day at sunrise in the cell, the time in the box', () => {
        const named = [];
        for (let d = 1; d <= 31; d++) { const day = `2027-01-${String(d).padStart(2, '0')}`; if (moonOf(day).name) named.push([d, moonOf(day).name]); }
        expect(named).toEqual([[1, 'Navami'], [16, 'Ashtami'], [17, 'Navami'], [29, 'Ashtami'], [30, 'Navami'], [31, 'Navami']]);
        expect(moonOf('2027-01-15')).toEqual({ name: '', text: expect.stringMatching(/^Ashtami from 2:1\d PM$/) });
        expect(moonOf('2027-01-16').text).toMatch(/^Ashtami till 1:4\d PM, then Navami$/);
        expect(moonOf('2027-01-20')).toEqual({ name: '', text: '' });
    });
    it('Rahu Kalam by weekday', () => {
        expect(rahuKalam('2027-01-18')).toBe('7:30 to 9:00 AM'); // Monday
        expect(rahuKalam('2026-12-25')).toBe('10:30 AM to 12:00 PM'); // Friday
        expect(rahuKalam('2027-08-17')).toBe('3:00 to 4:30 PM'); // Tuesday
        expect(rahuKalam('2027-12-16')).toBe('1:30 to 3:00 PM'); // Thursday
    });
});
