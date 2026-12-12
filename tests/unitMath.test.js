// Rig units phase 1a: vehicles, own types, set-up questions, what was skipped, the Bills card.
import { describe, it, expect } from 'vitest';
import {
    allTypes, typeOf, makeType, makeVehicle, makeUnit, missingItems, setupSteps, remindDate, cardFor, cleanNumber, vehiclesOf, unitOf
} from '../src/features/units/unitMath.js';

const NOW = new Date('2026-12-11T10:00:00Z');
const R = 'rig-1';
const v = (input, opts = {}) => makeVehicle({ rigId: R, ...input }, { now: NOW, ...opts }).vehicle;

describe('vehicles', () => {
    it('rig vehicle keeps both meters; support only km; compressor only hours', () => {
        const rig = v({ type: 'rig', number: 'tn45ab 1234', km: '62,300', hrs: '7140' });
        expect(rig).toMatchObject({ type: 'rig', number: 'TN45AB 1234', km: { now: 62300, on: '2026-12-11' }, hrs: { now: 7140 } });
        expect(v({ type: 'support', km: 100, hrs: 5 }).hrs).toBeUndefined();
        expect(v({ type: 'compressor', km: 100, hrs: 5 })).toMatchObject({ hrs: { now: 5 } });
        expect(v({ type: 'compressor', km: 100 }).km).toBeUndefined();
    });

    it('everything but the type is optional; bad readings are dropped', () => {
        const b = v({ type: 'bike', km: 'abc' });
        expect(b).toMatchObject({ type: 'bike', number: '', name: '' });
        expect(b.km).toBeUndefined();
        expect(makeVehicle({ rigId: R }).error).toBeTruthy();
        expect(makeVehicle({ type: 'bike' }).error).toBeTruthy();
    });

    it('an unchanged reading keeps the day it was read', () => {
        const old = v({ type: 'bike', km: 18450 });
        const later = makeVehicle({ number: 'TN 45 EF 9012', km: '18450' }, { existing: { ...old, km: { now: 18450, on: '2026-11-01' } }, now: NOW }).vehicle;
        expect(later.km).toEqual({ now: 18450, on: '2026-11-01' });
        expect(later.id).toBe(old.id);
    });

    it('own types: made once, then offered again from the vehicles that use them', () => {
        expect(makeType('').error).toBeTruthy();
        expect(makeType('bike').error).toMatch(/already/);
        const { type } = makeType('Water tanker', 'km');
        expect(type).toMatchObject({ key: 'c_water_tanker', label: 'Water tanker', meters: ['km'], custom: true });
        const tanker = v({ type: type.key, typeName: type.label, meters: type.meters, km: 5000 });
        expect(tanker).toMatchObject({ typeName: 'Water tanker', meters: ['km'], km: { now: 5000 } });
        expect(allTypes([tanker]).map((t) => t.key)).toContain('c_water_tanker');
        expect(typeOf(tanker, [tanker]).label).toBe('Water tanker');
    });

    it('a reading is dated with the phone\'s own day (00:30 is already the new day)', () => {
        const r = makeVehicle({ rigId: R, type: 'bike', km: 10 }, { now: new Date(2026, 11, 12, 0, 30) }).vehicle;
        expect(r.km.on).toBe('2026-12-12');
    });

    it('number cleaning', () => {
        expect(cleanNumber('  tn 45   ab 1234 ')).toBe('TN 45 AB 1234');
    });
});

describe('set-up: what is left', () => {
    it('a new rig: rig vehicle, support?, anything else?', () => {
        expect(missingItems([], R).map((m) => m.step)).toEqual(['rig', 'support', 'extras']);
        expect(setupSteps([], R)).toEqual(['rig', 'support', 'extras']);
    });

    it('answers and filled details drop off; skipped details stay', () => {
        const list = [
            v({ type: 'rig', number: 'TN 45 AB 1234', km: 62300 }), // no hour meter yet
            v({ type: 'bike', km: 18000 }, { id: 'veh_bike' }), // no number
            v({ type: 'compressor' }, { id: 'veh_comp' }), // no hours; no number needed
            makeUnit(R, { answers: { support: 'no', extras: 'done' } }, null, NOW)
        ];
        expect(missingItems(list, R).map((m) => m.text)).toEqual([
            'Rig vehicle · hour meter (hrs)', 'Bike · number', 'Compressor · hour meter',
            'Rig vehicle · paper dates', 'Bike · paper dates', // 1b: lorry + bike, not the compressor
            'Rig vehicle · service', 'Bike · service', 'Compressor · service', 'How often to ask meter readings' // 1c
        ]);
        const rigId = list[0].id;
        const tail = [`papers:${rigId}`, 'papers:veh_bike', `service:${rigId}`, 'service:veh_bike', 'service:veh_comp', 'readings'];
        expect(setupSteps(list, R, { onlyMissing: true })).toEqual(['rig', 'veh_bike', 'veh_comp', ...tail]);
        expect(setupSteps(list, R)).toEqual(['rig', 'support', 'extras', 'veh_bike', 'veh_comp', ...tail]);
    });

    it('support "yes" asks for that vehicle\'s number and km', () => {
        const list = [v({ type: 'support' }), makeUnit(R, { answers: { support: 'yes' } }, null, NOW)];
        expect(missingItems(list, R).filter((m) => m.step === 'support').map((m) => m.text)).toEqual(['Support vehicle · number', 'Support vehicle · km']);
    });

    it('other rigs and the set-up record are kept apart', () => {
        const list = [v({ type: 'bike' }), { ...v({ type: 'bike' }), rigId: 'rig-2' }, makeUnit(R, {}, null, NOW)];
        expect(vehiclesOf(list, R)).toHaveLength(1);
        expect(unitOf(list, R).id).toBe('unit_rig-1');
        expect(unitOf(list, 'rig-2')).toBeNull();
    });
});

describe('the Bills card', () => {
    it('not before the first bill; not while snoozed or off; gone when all done', () => {
        expect(cardFor([], R, { today: '2026-12-11', bills: 0 })).toBeNull();
        expect(cardFor([], R, { today: '2026-12-11', bills: 1 })).toMatchObject({ started: false });
        const snoozed = [makeUnit(R, { remindAt: remindDate('3days', '2026-12-11') }, null, NOW)];
        expect(snoozed[0].remindAt).toBe('2026-12-14');
        expect(cardFor(snoozed, R, { today: '2026-12-13', bills: 5 })).toBeNull();
        expect(cardFor(snoozed, R, { today: '2026-12-14', bills: 5 })).toMatchObject({ started: true });
        expect(cardFor([makeUnit(R, { remindOff: true }, null, NOW)], R, { today: '2027-01-01', bills: 5 })).toBeNull();
        const full = [{ ...v({ type: 'rig', number: 'X', km: 1, hrs: 1 }), papersAsked: true, serviceAsked: true }, makeUnit(R, { answers: { support: 'no', extras: 'done', readings: 'month' } }, null, NOW)];
        expect(cardFor(full, R, { today: '2026-12-11', bills: 5 })).toBeNull();
    });

    it('remind choices', () => {
        expect(remindDate('tomorrow', '2026-12-31')).toBe('2027-01-01');
        expect(remindDate('week', '2026-12-11')).toBe('2026-12-18');
        expect(remindDate('off', '2026-12-11')).toBeNull();
    });
});

describe('generator not offered (owner, 13 Dec 2026)', () => {
    it('hidden unless a generator was saved before; own type "Generator" allowed', async () => {
        const { allTypes, EXTRA_KEYS, makeType } = await import('../src/features/units/unitMath.js');
        expect(EXTRA_KEYS).not.toContain('generator');
        expect(allTypes([]).some((t) => t.key === 'generator')).toBe(false);
        expect(allTypes([{ id: 'g', rigId: 'r', type: 'generator' }]).some((t) => t.key === 'generator')).toBe(true);
        expect(makeType('Generator', 'hrs').error).toBeUndefined();
    });
});
