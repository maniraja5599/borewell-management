// Phase 1b papers (12 Dec 2026): which papers a type has, dates, states, renewing.
import { describe, it, expect } from 'vitest';
import {
    makeVehicle, papersOf, defaultPaperKeys, makePaper, setPapers, paperState, paperWhen, papersDue,
    nextTill, addMonths, renewPaper, missingItems, makeType, PAPER_DAYS
} from '../src/features/units/unitMath.js';

const R = 'rig-1';
const NOW = new Date('2026-12-12T10:00:00+05:30');
const v = (input, opts = {}) => makeVehicle({ rigId: R, ...input }, { now: NOW, ...opts }).vehicle;

describe('papers by type', () => {
    it('lorries all five, bike two, machines none, own km type like a lorry', () => {
        expect(defaultPaperKeys('rig')).toEqual(['insurance', 'road_tax', 'fc', 'puc', 'permit']);
        expect(defaultPaperKeys('support')).toHaveLength(5);
        expect(defaultPaperKeys('bike')).toEqual(['insurance', 'puc']);
        expect(defaultPaperKeys('compressor')).toEqual([]);
        expect(defaultPaperKeys(makeType('Water tanker', 'km').type)).toHaveLength(5);
        expect(defaultPaperKeys(makeType('Welding set', 'none').type)).toEqual([]);
    });
    it('own papers come after the defaults; a known name is not made twice', () => {
        const bike = v({ type: 'bike' });
        const r = setPapers(bike, [{ key: 'insurance', label: 'Insurance', till: '2027-01-20' }, { key: 'puc', label: 'PUC', till: '' }, { key: 'p_goods_permit', label: 'Goods permit', till: '2027-05-01' }], { now: NOW });
        const ps = papersOf(r.vehicle);
        expect(ps.map((p) => [p.key, p.till])).toEqual([['insurance', '2027-01-20'], ['puc', null], ['p_goods_permit', '2027-05-01']]);
        expect(r.vehicle.papersAsked).toBe(true);
        expect(r.vehicle.papers.find((p) => p.key === 'puc')).toBeUndefined(); // empty default: not stored
        expect(makePaper('insurance').paper.key).toBe('insurance');
        expect(makePaper('').error).toBeTruthy();
    });
    it('a bad date is refused', () => {
        expect(setPapers(v({ type: 'rig' }), [{ key: 'fc', label: 'FC', till: '12/03/2027' }]).error).toMatch(/FC/);
    });
});

describe('dates', () => {
    it(`states: expired / within ${PAPER_DAYS} days / later / none`, () => {
        expect(paperState('2026-12-11', '2026-12-12')).toEqual({ state: 'expired', days: -1 });
        expect(paperState('2026-12-12', '2026-12-12').state).toBe('soon');
        expect(paperState('2026-12-27', '2026-12-12').state).toBe('soon');
        expect(paperState('2026-12-28', '2026-12-12').state).toBe('ok');
        expect(paperState(null, '2026-12-12').state).toBe('none');
        expect(paperWhen('2026-12-14', '2026-12-12')).toBe('2 days left');
        expect(paperWhen('2026-12-07', '2026-12-12')).toBe('expired 5 days ago');
        expect(paperWhen('2026-12-12', '2026-12-12')).toBe('ends today');
        expect(paperWhen('2027-03-12', '2026-12-12')).toBe('12 Mar 2027');
    });
    it('months: end of month and leap year', () => {
        expect(addMonths('2027-01-31', 1)).toBe('2027-02-28');
        expect(addMonths('2028-02-29', 12)).toBe('2029-02-28');
        expect(nextTill('2027-03-12', '2026-12-12', 12)).toBe('2028-03-12'); // not run out: from the old date
        expect(nextTill('2026-12-05', '2026-12-12', 12)).toBe('2027-12-12'); // run out: from today
        expect(nextTill(null, '2026-12-12', 6)).toBe('2027-06-12');
    });
    it('due list: dated papers of the rigs asked, nearest first', () => {
        const rig = setPapers(v({ type: 'rig' }), [{ key: 'insurance', till: '2027-03-12' }, { key: 'fc', till: '2026-12-21' }]).vehicle;
        const bike = setPapers(v({ type: 'bike' }, { id: 'b' }), [{ key: 'puc', till: '2026-12-05' }]).vehicle;
        const other = { ...setPapers(v({ type: 'bike' }, { id: 'o' }), [{ key: 'puc', till: '2026-12-01' }]).vehicle, rigId: 'rig-2' };
        const due = papersDue([rig, bike, other], [R], '2026-12-12');
        expect(due.map((x) => [x.paper.key, x.state])).toEqual([['puc', 'expired'], ['fc', 'soon'], ['insurance', 'ok']]);
    });
});

describe('renewing', () => {
    it('new date, old one in history with the amount', () => {
        const rig = setPapers(v({ type: 'rig' }), [{ key: 'fc', till: '2026-12-21' }]).vehicle;
        const r = renewPaper(rig, 'fc', { till: '2027-12-21', amount: '4,500' }, { now: NOW });
        const fc = r.vehicle.papers.find((p) => p.key === 'fc');
        expect(fc.till).toBe('2027-12-21');
        expect(fc.history).toEqual([{ till: '2026-12-21', renewedOn: '2026-12-12', amount: 4500 }]);
        expect(renewPaper(r.vehicle, 'fc', { till: '2027-12-01' }).error).toMatch(/after/);
        expect(renewPaper(rig, 'fc', { till: '' }).error).toBeTruthy();
        // history is kept when the dates are typed again in the editor
        expect(setPapers(r.vehicle, [{ key: 'fc', till: '2027-12-21' }]).vehicle.papers[0].history).toHaveLength(1);
    });
    it('a paper with no date yet can be renewed (added)', () => {
        const r = renewPaper(v({ type: 'bike' }), 'insurance', { till: '2027-12-01' }, { now: NOW });
        expect(papersOf(r.vehicle)[0].till).toBe('2027-12-01');
    });
});

describe('keeping papers', () => {
    it('changing the number or meters of a vehicle keeps its papers', () => {
        const rig = setPapers(v({ type: 'rig', number: 'A' }), [{ key: 'fc', till: '2026-12-21' }]).vehicle;
        const changed = makeVehicle({ number: 'B', km: 5 }, { existing: rig, now: NOW }).vehicle;
        expect(changed.papers).toEqual(rig.papers);
        expect(changed.papersAsked).toBe(true);
        expect(changed.number).toBe('B');
    });
});

describe('set-up asks papers once', () => {
    it('papers step drops off after it was answered, even with blank dates', () => {
        const rig = v({ type: 'rig', number: 'X', km: 1, hrs: 1 });
        expect(missingItems([rig], R).some((m) => m.step === `papers:${rig.id}`)).toBe(true);
        const asked = setPapers(rig, [{ key: 'insurance', till: '' }]).vehicle;
        expect(missingItems([asked], R).some((m) => m.step === `papers:${rig.id}`)).toBe(false);
    });
});
