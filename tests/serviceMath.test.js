// Phase 1c service by km / hours (12 Dec 2026): defaults, due / soon / over, service done, readings.
import { describe, it, expect } from 'vitest';
import {
    makeVehicle, makeUnit, makeType, defaultServices, servicesOf, setService, serviceState, serviceWhen, servicesDue,
    serviceDone, setReading, readingsDue, lastReadOn, missingItems, setPapers
} from '../src/features/units/unitMath.js';

const R = 'rig-1';
const NOW = new Date('2026-12-12T10:00:00+05:30');
const v = (input, opts = {}) => makeVehicle({ rigId: R, ...input }, { now: NOW, ...opts }).vehicle;
const tracked = (veh, last) => setService(veh, { on: true, items: servicesOf(veh).map((x) => ({ ...x, lastAt: last[x.key] ?? null })) }, { now: NOW }).vehicle;

describe('defaults (owner, 12 Dec 2026)', () => {
    it('rig km + deck hrs; compressor 2 hrs services; bike 3,000 km; machine-less own type none', () => {
        expect(defaultServices('rig').map((x) => [x.key, x.meter, x.every])).toEqual([['lorry', 'km', 10000], ['deck', 'hrs', 250]]);
        expect(defaultServices('compressor').map((x) => [x.key, x.every])).toEqual([['air', 250], ['oil', 500], ['separator', 1000]]);
        expect(defaultServices('bike')[0].every).toBe(3000);
        expect(defaultServices('support')[0].every).toBe(10000);
        expect(defaultServices(makeType('Tractor', 'both').type).map((x) => x.meter)).toEqual(['km', 'hrs']);
        expect(defaultServices(makeType('Welding set', 'none').type)).toEqual([]);
    });
});

describe('due / soon / over', () => {
    it('soon in the last 10%, over once passed, none without a last service', () => {
        const comp = tracked(v({ type: 'compressor', hrs: 1478 }), { oil: 1000, air: 1216 });
        const [e, c] = comp.service.items; // air filter (250 hrs), oil (500 hrs)
        expect(serviceState(comp, c)).toMatchObject({ state: 'soon', next: 1500, left: 22 });
        expect(serviceState(comp, e)).toMatchObject({ state: 'over', next: 1466, left: -12 });
        expect(serviceWhen(comp, e)).toBe('12 hrs over');
        expect(serviceWhen(comp, c)).toBe('in 22 hrs');
        const fresh = tracked(v({ type: 'bike', km: 100 }), {});
        expect(serviceState(fresh, fresh.service.items[0]).state).toBe('none');
        const ok = tracked(v({ type: 'rig', km: 63900, hrs: 7100 }), { lorry: 60000, deck: 7000 });
        expect(serviceState(ok, ok.service.items[0])).toMatchObject({ state: 'ok', left: 6100 });
    });
    it('list: most urgent first; vehicles with service off are left out', () => {
        const comp = tracked(v({ type: 'compressor', hrs: 1478 }, { id: 'c' }), { oil: 1000, air: 1216 });
        const rig = tracked(v({ type: 'rig', km: 69800, hrs: 7100 }, { id: 'r' }), { lorry: 60000, deck: 7000 });
        const off = setService(v({ type: 'bike', km: 5000 }, { id: 'b' }), { on: false }).vehicle;
        const due = servicesDue([rig, comp, off], [R]);
        expect(due.map((x) => `${x.v.id}:${x.item.key}:${x.state}`)).toEqual(['c:air:over', 'r:lorry:soon', 'c:oil:soon', 'r:deck:ok', 'c:separator:none']);
    });
    it('a missing interval is refused', () => {
        expect(setService(v({ type: 'bike' }), { on: true, items: [{ key: 'service', label: 'Service', meter: 'km', every: '' }] }).error).toMatch(/How often/);
    });
});

describe('service done', () => {
    it('last moves up, history kept, meter follows, next worked out', () => {
        const comp = tracked(v({ type: 'compressor', hrs: 1470 }), { air: 1216 });
        const r = serviceDone(comp, 'air', { at: '1,478', on: '2026-12-12', amount: '3,800', done: ['Engine oil'] }, { now: NOW });
        const e = r.vehicle.service.items.find((x) => x.key === 'air');
        expect(r.next).toBe(1728);
        expect(e.last).toEqual({ at: 1478, on: '2026-12-12' });
        expect(e.history[0]).toEqual({ at: 1478, on: '2026-12-12', amount: 3800, done: ['Engine oil'] });
        expect(r.vehicle.hrs).toEqual({ now: 1478, on: '2026-12-12' });
        expect(serviceDone(comp, 'air', { at: '' }).error).toBeTruthy();
        expect(serviceDone(comp, 'air', { at: 1500, on: '2027-01-01' }, { now: NOW }).error).toMatch(/future/);
    });
    it('changing the vehicle keeps service (and papers)', () => {
        const rig = setPapers(tracked(v({ type: 'rig', km: 1 }), { lorry: 0 }), [{ key: 'fc', till: '2027-01-01' }]).vehicle;
        const changed = makeVehicle({ number: 'TN 1' }, { existing: rig, now: NOW }).vehicle;
        expect(changed.service).toEqual(rig.service);
        expect(changed.serviceAsked).toBe(true);
        expect(changed.papers).toEqual(rig.papers);
    });
});

describe('readings', () => {
    it('lower than last is asked again; same value keeps the old date', () => {
        const bike = v({ type: 'bike', km: 18450 });
        expect(setReading(bike, 'km', 18000)).toEqual({ error: 'lower', last: 18450 });
        expect(setReading(bike, 'km', 18000, { force: true }).vehicle.km.now).toBe(18000);
        expect(setReading(bike, 'km', 18450).vehicle).toBe(bike);
        expect(setReading(bike, 'km', '').vehicle).toBe(bike);
    });
    it('card: monthly after 30 days, weekly after 7, never when off; Later = tomorrow', () => {
        const bike = v({ type: 'bike', km: 100 }); // read on 2026-12-12
        const unit = (how, extra = {}) => makeUnit(R, { answers: { readings: how }, ...extra }, null, NOW);
        expect(lastReadOn([bike], R)).toBe('2026-12-12');
        expect(readingsDue([bike, unit('month')], R, '2027-01-10')).toBe(false);
        expect(readingsDue([bike, unit('month')], R, '2027-01-11')).toBe(true);
        expect(readingsDue([bike, unit('week')], R, '2026-12-19')).toBe(true);
        expect(readingsDue([bike, unit('off')], R, '2027-06-01')).toBe(false);
        expect(readingsDue([bike, unit('month', { readLater: '2027-01-12' })], R, '2027-01-11')).toBe(false);
    });
    it('set-up asks service once per vehicle with a meter, then how often (once)', () => {
        const comp = v({ type: 'compressor' });
        const steps = missingItems([comp], R).map((m) => m.step);
        expect(steps).toContain(`service:${comp.id}`);
        expect(steps).toContain('readings');
        const answered = setService(comp, { on: false }).vehicle;
        expect(missingItems([answered, makeUnit(R, { answers: { readings: 'month' } }, null, NOW)], R).some((m) => m.step.startsWith('service') || m.step === 'readings')).toBe(false);
    });
});
