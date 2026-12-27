// The full day of the Tamil calendar: star and tithi from the maths, the weekday tables, festivals of past years.
import { describe, it, expect } from 'vitest';
import { STARS, dayFacts, dayTimes, festivalOf, keelOf, melOf, moonSign, sunTimes, tamilYear } from '../src/features/bookings/panchang.js';

const all = (from, to, f) => { const out = []; for (let t = Date.parse(from); t < Date.parse(to); t += 864e5) { const d = new Date(t).toISOString().slice(0, 10); const x = f(d); if (x) out.push([d, x]); } return out; };

describe('the times of each weekday', () => {
    it('Monday 18 January 2027', () => {
        const f = dayFacts('2027-01-18');
        expect(f).toMatchObject({ nalla: ['6:15 to 7:15 AM', '4:45 to 5:45 PM'], gowri: ['6:00 to 7:30 AM', '12:00 to 3:00 PM', '4:30 to 6:00 PM'], rahu: '7:30 to 9:00 AM', yama: '10:30 AM to 12:00 PM', kuli: '1:30 to 3:00 PM', soolam: ['East', 'curd'], chandra: 'Chithirai', year: 'Parabhava' });
        expect(f.tithi).toEqual({ name: 'Dasami', more: expect.stringMatching(/^till 10:2\d AM, then Ekadasi$/) });
        expect(f.star).toEqual({ name: 'Karthigai', more: expect.stringMatching(/^till 9:0\d PM, then Rohini$/) });
        expect(f.keel.text).toMatch(/^Good for a new bore, till 9:0\d PM$/);
    });
    it('no good Gowri time lies in Rahu Kalam or Yamagandam, and there is always one', () => {
        const h = (x, half) => { const [a, b] = x.split(':').map(Number); return (a % 12) + b / 60 + (half === 'PM' ? 12 : 0); };
        const range = (s) => { const m = /^([\d:]+)(?: (AM|PM))? to ([\d:]+) (AM|PM)$/.exec(s); return [h(m[1], m[2] || m[4]), h(m[3], m[4])]; };
        for (let d = 3; d < 10; d++) {
            const t = dayTimes(`2027-01-0${d}`); expect(t.gowri.length).toBeGreaterThan(0); expect(t.nalla).toHaveLength(2);
            for (const g of t.gowri) for (const b of [t.rahu, t.yama]) { const [a1, a2] = range(g); const [b1, b2] = range(b); expect(a2 <= b1 || a1 >= b2).toBe(true); }
        }
    });
    it('Yamagandam and Kuligai of a week, from Sunday', () => {
        const w = [3, 4, 5, 6, 7, 8, 9].map((d) => dayTimes(`2027-01-0${d}`));
        expect(w.map((x) => x.yama)).toEqual(['12:00 to 1:30 PM', '10:30 AM to 12:00 PM', '9:00 to 10:30 AM', '7:30 to 9:00 AM', '6:00 to 7:30 AM', '3:00 to 4:30 PM', '1:30 to 3:00 PM']);
        expect(w.map((x) => x.kuli)).toEqual(['3:00 to 4:30 PM', '1:30 to 3:00 PM', '12:00 to 1:30 PM', '10:30 AM to 12:00 PM', '9:00 to 10:30 AM', '7:30 to 9:00 AM', '6:00 to 7:30 AM']);
    });
});

describe('moon, year and festivals', () => {
    it('one new and one full moon in each moon month, for 10 years', () => {
        for (const sign of ['new', 'full']) {
            const d = all('2026-01-01', '2036-01-01', (x) => moonSign(x) === sign).map(([x]) => Date.parse(x) / 864e5);
            for (let i = 1; i < d.length; i++) { expect(d[i] - d[i - 1]).toBeGreaterThanOrEqual(28); expect(d[i] - d[i - 1]).toBeLessThanOrEqual(31); }
        }
        expect(moonSign('2027-01-07')).toBe('new'); expect(moonSign('2027-01-22')).toBe('full');
    });
    it('Deepavali and Vinayagar Chaturthi of past years; one of each in every year', () => {
        const f = all('2020-01-01', '2036-01-01', (x) => festivalOf(x)?.[1]); const of = (n) => f.filter(([, x]) => x === n).map(([d]) => d);
        expect(of('Deepavali').slice(0, 7)).toEqual(['2020-11-14', '2021-11-04', '2022-10-24', '2023-11-12', '2024-10-31', '2025-10-20', '2026-11-08']);
        expect(of('Vinayagar Chaturthi').slice(0, 7)).toEqual(['2020-08-22', '2021-09-10', '2022-08-31', '2023-09-18', '2024-09-07', '2025-08-27', '2026-09-14']);
        for (const n of ['Deepavali', 'Vinayagar Chaturthi', 'Pongal', 'Tamil New Year', 'New Year', 'Christmas']) expect([n, new Set(of(n).map((d) => d.slice(0, 4))).size, of(n).length]).toEqual([n, 16, 16]);
    });
    it('the year changes on Chithirai 1', () => {
        expect([tamilYear('2025-04-13'), tamilYear('2025-04-14'), tamilYear('2027-04-13'), tamilYear('2027-04-14')]).toEqual(['Krodhi', 'Visvavasu', 'Parabhava', 'Plavanga']);
    });
    it('Mel Nokku: the star that looks up, never at the same time as Keel Nokku', () => {
        expect(melOf('2027-01-18')).toBeNull(); // Karthigai till the night
        expect(melOf('2027-01-19').text).toMatch(/^Good for building work/); // Rohini
        expect(keelOf('2027-01-19')).toBeNull();
        const mel = all('2026-01-01', '2029-01-01', melOf).length; expect(mel / 1096).toBeGreaterThan(0.25); expect(mel / 1096).toBeLessThan(0.55);
    });
    it('every day of 3 years: a tithi, a star, a sensible sunrise; Keel Nokku on about a third of the days', () => {
        const keel = all('2026-01-01', '2029-01-01', keelOf).length; expect(keel / 1096).toBeGreaterThan(0.25); expect(keel / 1096).toBeLessThan(0.55);
        for (const [d] of all('2026-01-01', '2029-01-01', () => true)) {
            const f = dayFacts(d); expect(STARS).toContain(f.star.name); expect(f.tithi.name).toBeTruthy(); expect(f.rise).toMatch(/^(5:[45]\d|6:[0-4]\d) AM$/); expect(f.set).toMatch(/^(5:[45]\d|6:[0-4]\d) PM$/);
            const s = sunTimes(d); expect(s.set - s.rise).toBeGreaterThan(11.2 * 36e5); expect(s.set - s.rise).toBeLessThan(12.9 * 36e5);
        }
    }, 30000);
});
