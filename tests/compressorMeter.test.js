// Compressor hour meter from work details (owner, 18 Dec 2026: 1-A auto, 2-B make it, 3-A status, 4-A no readings).
import { describe, it, expect } from 'vitest';
import {
    makeVehicle, makeUnit, setService, servicesOf, compressorFromWork, compressorStatus, rigCompressor, isWorkMeter,
    readingRows, readingsDue, lastReadOn, serviceState
} from '../src/features/units/unitMath.js';

const R = 'rig-1';
const NOW = new Date('2026-12-18T10:00:00+05:30');
const veh = (input, opts = {}) => makeVehicle({ rigId: R, ...input }, { now: NOW, ...opts }).vehicle;
const tracked = (v, last) => setService(v, { on: true, items: servicesOf(v).map((x) => ({ ...x, lastAt: last[x.key] ?? null })) }, { now: NOW }).vehicle;

describe('compressorFromWork', () => {
    it('empty reading or no rig: nothing', () => {
        expect(compressorFromWork([], R, '', { now: NOW })).toEqual({ vehicle: null, changed: false, created: false });
        expect(compressorFromWork([], null, 100, { now: NOW }).vehicle).toBe(null);
    });

    it('rig without a compressor: makes one with air filter 250 / oil 500 / separator 1000 hrs service on, meter from work details', () => {
        const rig = veh({ type: 'rig', hrs: 900 });
        const r = compressorFromWork([rig], R, 1460, { now: NOW, id: 'veh_c1' });
        expect(r.created).toBe(true);
        expect(r.changed).toBe(true);
        expect(r.vehicle).toMatchObject({ id: 'veh_c1', rigId: R, type: 'compressor', hrs: { now: 1460, on: '2026-12-18', src: 'work' } });
        expect(r.vehicle.service.on).toBe(true);
        expect(r.vehicle.service.items.map((x) => [x.key, x.every])).toEqual([['air', 250], ['oil', 500], ['separator', 1000]]);
        expect(isWorkMeter(r.vehicle, 'hrs')).toBe(true);
        expect(rig.hrs.now).toBe(900); // the rig vehicle's own hour meter is not touched
    });

    it('moves the compressor meter up, never down; same reading saves nothing', () => {
        const c = tracked(veh({ type: 'compressor', hrs: 1400 }), { oil: 1000, air: 1250 });
        const up = compressorFromWork([c], R, 1460.5, { now: NOW });
        expect(up.changed).toBe(true);
        expect(up.created).toBe(false);
        expect(up.vehicle.hrs).toEqual({ now: 1460.5, on: '2026-12-18', src: 'work' });
        expect(up.vehicle.service).toEqual(c.service);
        const again = compressorFromWork([up.vehicle], R, 1460.5, { now: NOW });
        expect(again.changed).toBe(false);
        const old = compressorFromWork([up.vehicle], R, 1300, { now: NOW }); // an older bore edited later
        expect(old.changed).toBe(false);
        expect(old.vehicle.hrs.now).toBe(1460.5);
    });

    it('two compressors: the oldest one; another rig is not touched', () => {
        const a = veh({ type: 'compressor' }, { id: 'a', now: new Date('2026-12-01') });
        const b = veh({ type: 'compressor' }, { id: 'b', now: new Date('2026-12-10') });
        const other = makeVehicle({ rigId: 'rig-2', type: 'compressor' }, { id: 'o', now: new Date('2026-11-01') }).vehicle;
        expect(rigCompressor([b, other, a], R).id).toBe('a');
        expect(compressorFromWork([b, other, a], R, 50, { now: NOW }).vehicle.id).toBe('a');
    });
});

describe('compressorStatus', () => {
    it('most urgent service with its words; warn when soon or over', () => {
        const c = tracked(veh({ type: 'compressor' }), { oil: 1000, air: 1300, separator: 1000 });
        const at = (n) => compressorStatus(compressorFromWork([c], R, n, { now: NOW }).vehicle);
        expect(at(1300)).toEqual({ text: 'Compressor 1,300 hrs · Oil + oil filter in 200 hrs', warn: false });
        expect(at(1460)).toEqual({ text: 'Compressor 1,460 hrs · Oil + oil filter in 40 hrs', warn: true });
        expect(at(1512)).toEqual({ text: 'Compressor 1,512 hrs · Oil + oil filter 12 hrs over', warn: true });
        const e = tracked(veh({ type: 'compressor' }), { oil: 1300, air: 1250, separator: 1000 });
        expect(compressorStatus(compressorFromWork([e], R, 1480, { now: NOW }).vehicle)).toEqual({ text: 'Compressor 1,480 hrs · Air filter in 20 hrs', warn: true });
    });

    it('a new compressor asks for its last service; service off shows hours only', () => {
        const made = compressorFromWork([], R, 1460, { now: NOW }).vehicle;
        expect(compressorStatus(made)).toEqual({ text: 'Compressor 1,460 hrs · Add its last service in Vehicles', warn: false });
        const off = setService(veh({ type: 'compressor', hrs: 20 }), { on: false }, { now: NOW }).vehicle;
        expect(compressorStatus(off)).toEqual({ text: 'Compressor 20 hrs', warn: false });
        expect(compressorStatus(veh({ type: 'compressor' }))).toBe(null);
        expect(serviceState(made, made.service.items[0]).state).toBe('none');
    });
});

describe('Update readings skips work-details hours', () => {
    it('compressor hours from work details are not asked; typed ones still are', () => {
        const rig = veh({ type: 'rig', km: 50000, hrs: 900 });
        const typed = veh({ type: 'compressor', hrs: 1400 });
        expect(readingRows([rig, typed], R).map((x) => `${x.v.type}:${x.m}`)).toEqual(['rig:km', 'rig:hrs', 'compressor:hrs']);
        const auto = compressorFromWork([typed], R, 1460, { now: NOW }).vehicle;
        expect(readingRows([rig, auto], R).map((x) => `${x.v.type}:${x.m}`)).toEqual(['rig:km', 'rig:hrs']);
    });

    it('only an auto compressor: no readings card; its date does not count as a reading', () => {
        const unit = makeUnit(R, { answers: { readings: 'month' } }, null, NOW);
        const auto = compressorFromWork([], R, 1460, { now: NOW }).vehicle;
        expect(readingsDue([unit, auto], R, '2027-03-01')).toBe(false);
        const rig = veh({ type: 'rig', km: 50000 }, { now: new Date('2026-11-01T10:00:00+05:30') });
        expect(lastReadOn([unit, rig, auto], R)).toBe('2026-11-01');
        expect(readingsDue([unit, rig, auto], R, '2026-12-18')).toBe(true);
    });
});

describe('meterStartFrom: first Work details Start from Vehicles (owner, 18 Dec 2026)', () => {
    it('uses the compressor hours when the reading is not after the bore day', async () => {
        const { meterStartFrom } = await import('../src/features/units/unitMath.js');
        expect(meterStartFrom({ hrs: { now: 1254.5, on: '2026-12-10' } }, '2026-12-18')).toBe(1254.5);
        expect(meterStartFrom({ hrs: { now: 1254.5, on: '2026-12-18' } }, '2026-12-18')).toBe(1254.5);
        expect(meterStartFrom({ hrs: { now: 1300, on: '2026-12-20' } }, '2026-12-18')).toBe(null);
        expect(meterStartFrom({ hrs: { now: 900 } }, '2026-12-18')).toBe(900);
        expect(meterStartFrom({ hrs: {} }, '2026-12-18')).toBe(null);
        expect(meterStartFrom(null, '2026-12-18')).toBe(null);
    });
});
