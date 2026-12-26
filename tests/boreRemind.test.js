// The day's bores as a phone message (25 Dec 2026, canvas boards 21 to 21D). Who gets it: tests/pushFunction.test.js.
import { describe, it, expect } from 'vitest';
import { boreItems, readBoreRemind } from '../src/features/bookings/boreRemind.js';
import { boresMessage, dailyMessage } from '../supabase/functions/drillrig-push/messages.js';

describe('the setting', () => {
    it('nothing saved: morning at 6, no evening; odd values are put right', () => {
        expect(readBoreRemind({})).toEqual({ morning: true, hour: 6, evening: false });
        expect(readBoreRemind({ morning: false, hour: 25, evening: 'yes' })).toEqual({ morning: false, hour: 6, evening: false });
        expect(readBoreRemind({ hour: 0, evening: true })).toEqual({ morning: true, hour: 0, evening: true });
    });
    it('what the server gets; the old daily message never takes it', () => {
        expect(boreItems({ morning: true, hour: 5, evening: true })).toEqual([{ kind: 'bores', at: 5, day: 0, title: 'Today\'s bores' }, { kind: 'bores', at: 19, day: 1, title: 'Tomorrow\'s bores' }]);
        expect(boreItems({ morning: false, hour: 5, evening: false })).toEqual([]);
        expect(dailyMessage(boreItems({ morning: true, hour: 5, evening: true }), ['papers', 'stock'], '2026-12-25')).toBe(null);
    });
});

describe('the words', () => {
    const ravi = { name: 'Ravi', village: 'Paramathi', place: 'near the temple', job: 'new', feet: 500, rig: 'Rig 1' };
    const kumar = { name: 'Kumar', village: 'Mohanur', job: 'rebore', feet: 300, rig: 'Rig 2' };
    it('no bore = no message', () => { expect(boresMessage([])).toBe(null); expect(boresMessage(null)).toBe(null); });
    it('one bore, one rig', () => expect(boresMessage([ravi])).toMatchObject({ title: 'Today: Ravi, Paramathi', body: 'New bore, 500 ft\nnear the temple' }));
    it('one bore, many rigs', () => expect(boresMessage([kumar], { many: true })).toMatchObject({ title: 'Today: Kumar, Mohanur', body: 'Rig 2, re-bore, 300 ft' }));
    it('two bores, one rig: the order they were booked', () => expect(boresMessage([ravi, kumar])).toMatchObject({ title: '2 bores today', body: 'Ravi, Paramathi: new bore, 500 ft\nKumar, Mohanur: re-bore, 300 ft' }));
    it('many rigs: 10 after 9, four lines, the rest counted, no rig at the end', () => {
        const list = ['Rig 10', 'Rig 2', 'Rig 1', 'Rig 9', 'Rig 1', 'Rig 3'].map((rig, i) => ({ name: `N${i}`, rig }));
        const m = boresMessage([{ name: 'Gopal', village: 'Tiruppur' }, ...list], { many: true });
        expect(m.title).toBe('7 bores today, 5 rigs');
        expect(m.body.split('\n')).toEqual(['Rig 1: N2', 'Rig 1: N4', 'Rig 2: N1', 'Rig 3: N5', 'and 2 more', '1 has no rig yet: Gopal, Tiruppur']);
    });
    it('a day with 60 bores and very long names stays short', () => {
        const m = boresMessage(Array.from({ length: 60 }, () => ({ name: 'x'.repeat(500), village: 'y'.repeat(500), rig: 'z'.repeat(60) })), { many: true, tomorrow: true, pipe: 'p'.repeat(500) });
        expect(m.title).toBe('Tomorrow: 60 bores');
        expect(m.body.length).toBeLessThan(600);
    });
    it('the evening before, with the pipe that is low', () => expect(boresMessage([ravi], { tomorrow: true, pipe: '7" pipes low: 40 ft left' }).body).toBe('New bore, 500 ft\nnear the temple\n7" pipes low: 40 ft left'));
});
