// "App errors" works things out by itself (owner, 31 Dec 2026): src/admin/errorLearn.js, and the steps the phone sends.
import { describe, it, expect } from 'vitest';
import { doingWords, momentsOf, openTimes, behind, buttonWords, byImportance, causesOf, healthOf, kindOf, partsOf, repeatWords, stepWords, trendOf, whyWords } from '../src/admin/errorLearn.js';
import { errorText, phoneRows } from '../src/admin/errorsPage.js';
import { lastTap, addStep, nameOf, stepsAt, threeTaps } from '../src/cloud/steps.js';
import { addError, badServer, envOf } from '../src/cloud/errorLog.js';
import { roomIsLow, slowOpenText } from '../src/cloud/appHealth.js';
import { differs, waitsLong } from '../src/cloud/syncHealth.js';
import { svg3d } from '../src/ui/icons3d.js';

const NOW = Date.parse('2026-12-31T08:00:00Z');
const at = (d) => new Date(NOW - d * 864e5).toISOString();
const D = (...tail) => [...Array(14 - tail.length).fill(0), ...tail];
const err = (x = {}) => ({ message: 'boom', times: 5, people: 2, last_at: at(0), first_at: at(3), days: D(1, 2, 2), before: 0, closed: null, os: ['android'], who: [], ...x });
const H = { phones: 100, os: { android: 60, ios: 40 }, as: { play: 30, installed: 50, browser: 20 }, versions: { '2.157.0': 90, '2.150.0': 10 }, now: { '2.157.0': 30, '2.140.0': 4, '2.150.0': 3 }, server: {} };

describe('what kind of error', () => {
    it('all that the phone can note has plain words, a picture, a part and how bad it is', () => {
        const all = ['save QuotaExceededError', 'save boom', 'sync marks x', 'Not in the cloud for more than a day', 'Phone and cloud have different bills', 'App closed by itself', 'Screen was stuck for 8 seconds or more', 'Screen was stuck for 3 to 8 seconds', 'Page is empty',
            'Button did nothing: saveBillBtn', 'Server said no: drillrig_push', 'Sign-in button did not come', 'Sign-in did not work: x', 'WhatsApp did not open', 'Print did not open', 'bill PDF broken', 'Voice did not start', 'ask x', 'Popup is not at the bottom of the screen',
            'Popup: the page shows bright beside it', 'Page is wider than the screen', 'File is missing: a.png', 'Opening took 5 to 10 seconds', 'Opening took 10 seconds or more', 'Phone space is nearly full', 'boot x', 'start: Money x'];
        for (const m of all) { const k = kindOf(m); expect(k.words, m).not.toBe('Something in the app broke'); expect(svg3d(k.pic, 20), m).toMatch(/<svg/); }
        expect(all.slice(0, 5).map((m) => kindOf(m).level)).toEqual(Array(5).fill('lost'));
        expect(kindOf('Button did nothing: saveBillBtn').words).toBe('"Save bill" was tapped 3 times and nothing moved');
        expect(kindOf('x is not a function')).toMatchObject({ words: 'Something in the app broke', level: 'stopped' });
    });
    it('buttons and steps in words', () => {
        expect(['pdfBtn', 'tab-history', 'wa_send2', '', 'btn'].map(buttonWords)).toEqual(['PDF', 'Bills', 'WhatsApp send', 'A button', 'A button']);
        expect(stepWords({ p: 'bill', b: 'saveBtn', n: 3 })).toBe('New Bill: Save, 3 taps');
        expect(stepWords({ p: 'home' })).toBe('Home open');
    });
});

describe('where an error goes, against its own usual level', () => {
    const t = (x) => trendOf(err(x), NOW)[1];
    it('new, growing, getting less, gone, again', () => {
        expect(t({ times: 1, days: D(1) })).toBe('Once only');
        expect(t({ times: 2, days: D(2) })).toBe('New');
        expect(t({})).toBe('New and growing');
        expect(t({ days: [0, 1, 0, 0, 1, 0, 0, 0, 1, 0, 0, 2, 3, 4] })).toBe('Growing');
        expect(t({ days: [5, 4, 5, 6, 5, 4, 5, 5, 4, 5, 5, 5, 4, 6], times: 70 })).toBe('Keeps coming'); // 5 a day is its usual level
        expect(t({ days: [0, 0, 3, 2, 2, 1, 5, 4, 3, 0, 2, 0, 0, 1], times: 23 })).toBe('Getting less');
        expect(t({ days: [3, 2, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], times: 6 })).toBe('Not seen for 3 days');
        expect(t({ closed: { at: at(5), in: '2.150.0' } })).toBe('Came again after 2.150');
    });
    it('months before count for the usual level', () => {
        expect(t({ days: D(1, 1, 1), before: 60, times: 63 })).toBe('Keeps coming');
        expect(t({ days: D(2, 2, 2), before: 4, times: 10 })).toBe('Growing');
    });
    it('a server from before 0095 has no days: the old words', () => { expect(t({ days: undefined })).toBe('Still comes'); expect(t({ days: undefined, last_at: at(9) })).toBe('Not seen for 3 days'); });
    it('how it repeats, in one sentence', () => {
        expect(repeatWords(err({ days: D(1, 0, 1, 0, 2, 0, 1), people: 5 }))).toBe('5 times on 5 phones in 14 days, about every second day.');
        expect(repeatWords(err({ days: D(4), people: 1 }))).toBe('4 times on 1 phone in 14 days, all on one day.');
        expect([repeatWords(err({ days: D() })), repeatWords(err({ days: D(1) }))]).toEqual(['Not once in the last 14 days.', 'Once in 14 days.']);
    });
});

describe('what the phones share', () => {
    const w = (os, env = {}, steps = null, version = '2.157.0') => ({ os, env, steps, version, times: 1 });
    it('only iPhone is said when it is not chance; two Androids of 60% are chance', () => {
        expect(causesOf(err({ who: [w('ios'), w('ios'), w('ios')], people: 3 }), H)).toEqual(['Only on iPhone: 3 of 3, although 60% of all phones are others.']);
        expect(causesOf(err({ who: [w('android'), w('android')] }), H)).toEqual([]);
    });
    it('the same tap just before, small phones, little room, one phone alone', () => {
        const tap = [{ p: 'home', b: 'x', s: 9 }, { p: 'history', b: 'pdfBtn', s: 1, n: 2 }, { p: 'history', s: 0 }];
        expect(causesOf(err({ who: [w('android', {}, tap), w('ios', {}, tap), w('ios', {}, [{ p: 'bill', b: 'y', s: 1 }])], people: 3 }), H)).toEqual(['2 of 3 did the same just before (Bills: PDF).']);
        expect(whyWords(err({ who: [w('android', { free: 12, mem: 2 }), w('ios', { free: 3, mem: 2 })] }), H)).toBe('2 of 2 phones had almost no free space. 2 of 2 are small phones with 2 GB memory or less.');
        expect(causesOf(err({ who: [w('ios')], people: 1, times: 9 }), H)).toEqual(['Only one phone has it, again and again: it may be that phone.']);
    });
    it('only one version, when others are used a lot', () => expect(causesOf(err({ who: [1, 2, 3].map((i) => w(i > 1 ? 'ios' : 'android', {}, null, '2.150.0')), people: 3 }), H)).toEqual(['Only in version 2.150.0.']));
    it('nothing known: it says so; no health and no phones break nothing', () => {
        expect(whyWords(err({ times: 1 }), null)).toMatch(/came only once/); expect(whyWords(err(), null)).toMatch(/nothing special in common/);
        expect(phoneRows(err(), null)[0]).toEqual(['Phones', '2, all Android']);
        expect(errorText(err({ who: [w('ios', { mem: 2 }, [{ p: 'bill', b: 'saveBtn', s: 2 }])] }), H)).toMatch(/Last 14 days: [\d ]+\(New and growing\)[\s\S]*before: bill\/saveBtn 2s/);
    });
});

describe('when, and what they were doing', () => {
    it('all phones together, the newest first', () => {
        const x = { who: [{ os: 'ios', name: 'A', seen: [{ at: at(2), p: 'bill' }] }, { os: 'android', name: 'B', seen: [{ at: at(1), p: 'home', b: 'saveBillBtn', s: 3 }, { at: 'x' }] }, { os: 'ios' }] };
        expect(momentsOf(x).map((q) => q.name)).toEqual(['B', 'A']); expect(momentsOf({})).toEqual([]);
        expect([doingWords(momentsOf(x)[0]), doingWords({ p: 'bill' }), doingWords({}), doingWords({ p: 'bill', b: 'pdfBtn', s: 0 })]).toEqual(['On Home, 3 seconds after a tap on Save bill', 'On New Bill', 'While opening the app', 'On New Bill, right after a tap on PDF']);
    });
    it('the last tap counts for a minute', () => {
        const l = [{ t: 1000, p: 'home', b: 'a' }, { t: 5000, p: 'bill', b: 'saveBtn' }, { t: 6000, p: 'bill', b: '' }];
        expect(lastTap(l, 9000)).toEqual({ p: 'bill', b: 'saveBtn', s: 4 }); expect([lastTap(l, 99000), lastTap([], 5), lastTap(null, 5)]).toEqual([null, null, null]);
    });
    it('a slow opening: the internet or the phone', () => {
        const x = err({ message: 'Opening took 5 to 10 seconds', times: 1, who: [{ os: 'android', place: 'open:internet 6.2 s, phone 1.3 s, first time' }] });
        expect(openTimes(x.who[0].place)).toEqual({ net: 6.2, phone: 1.3, first: true }); expect(openTimes('open:start')).toBe(null);
        expect(causesOf(x, H)[0]).toBe('Mostly the internet: 6.2 seconds for the internet, 1.3 for starting. It was the first opening.');
        expect(kindOf('Opening took 5 to 10 seconds, slow internet')).toMatchObject({ level: 'hint' }); expect(kindOf('Opening took 5 to 10 seconds').level).toBe('slow');
        expect(kindOf('caught pnl: TypeError: x')).toMatchObject({ words: 'A small part did not work (pnl). The app went on', level: 'small' });
        expect(kindOf('A tap was answered after 1 to 3 seconds: saveBillBtn').words).toBe('"Save bill" answered after 1 to 3 seconds');
    });
});

describe('order and parts', () => {
    it('lost work before a look; growing before gone; old news sinks', () => {
        const l = [err({ message: 'Page is wider than the screen', people: 9, times: 50, sig: 'look' }), err({ message: 'save x', people: 1, times: 1, days: D(1), sig: 'lost' }), err({ message: 'App closed by itself', sig: 'closed' }), err({ message: 'save y', last_at: at(40), days: D(), sig: 'old' }), err({ message: 'Phone space is nearly full', people: 20, times: 90, sig: 'hint' })];
        const o = byImportance(l, NOW).map((x) => x.sig);
        expect(o.indexOf('lost')).toBeLessThan(o.indexOf('look')); expect(o.indexOf('closed')).toBeLessThan(o.indexOf('look')); expect(o.indexOf('hint')).toBeGreaterThan(o.indexOf('look'));
    });
    it('every part has a picture and a state', () => {
        const p = partsOf([err({ message: 'save x' }), err({ message: 'Phone space is nearly full' }), err({ message: 'Opening took 5 to 10 seconds', people: 1 }), err({ message: 'bill PDF x', last_at: at(5) })], { ...H, server: { mails: 1, waiting: 1, push: 40, push_bad: 0, alerts: 3 } }, '2.157.0', NOW);
        const of = (n) => p.find((x) => x[1] === n).slice(2);
        expect([of('Saving'), of('Opening the app'), of('PDF, WhatsApp, print'), of('Payments'), of('Phone messages'), of('Old versions')]).toEqual([['2 phones, not saved', 2], ['1 phone, slow', 1], ['All good', 0], ['2 payments not matched', 2], ['3 messages did not go out', 2], ['4 phones behind', 3]]);
        for (const [pic, name] of p) expect(svg3d(pic, 20), name).toMatch(/<svg/);
        expect(partsOf([], null, '2.157.0', NOW).every((x) => x[3] === 0)).toBe(true);
    });
    it('phones without a problem', () => {
        const days = Array.from({ length: 14 }, () => ({ used: 63, bad: 9 })); days[13] = { used: 63, bad: 3 };
        expect(healthOf({ days })).toEqual({ good: 60, used: 63, before: 'A week ago it was 54 of 63.' });
        expect([healthOf(null), healthOf({ days: [{ used: 0, bad: 0 }] })]).toEqual([null, null]);
        expect(behind({ '2.146.9': 2, '2.147.0': 5, x: 9 }, '2.157.0')).toBe(2);
    });
});

describe('what the phone sends', () => {
    it('names of buttons without numbers of a record or words of a person', () => {
        expect([nameOf({ id: 'saveBtn' }), nameOf({ id: 'pay-9842700001' }), nameOf({ tab: 'tab-home' }), nameOf({ cls: 'btn is-pri hm-call' }), nameOf({}), nameOf({ id: 'முருகன்' }), nameOf({ id: 'bill-0b1c2d3e-aa11-4bbb' })]).toEqual(['saveBtn', 'pay-', 'tab-home', 'hm-call', '', '', 'bill-']);
    });
    it('the last five; the same button again is one step', () => {
        let l = []; for (const b of ['a', 'b', 'b', 'b', 'c', 'd', 'e', 'f']) l = addStep(l, { t: 1000 * l.length, p: 'home', b });
        expect(l.map((x) => x.b + (x.n || ''))).toEqual(['b3', 'c', 'd', 'e', 'f']);
        expect(stepsAt([{ t: 1000, p: 'bill', b: 'x', n: 2 }], 4400)).toEqual([{ p: 'bill', b: 'x', s: 3, n: 2 }]); expect(stepsAt(undefined, 1)).toEqual([]);
        expect([threeTaps([0, 900, 2000]), threeTaps([0, 900]), threeTaps([0, 900, 4000])]).toEqual([true, false, false]);
    });
    it('the newest steps and phone stay with an error that comes again', () => {
        const a = addError([], { message: 'x', place: '', steps: [1], env: { bills: 1 } });
        expect(addError(a, { message: 'x', place: '', steps: [2], env: { bills: 2 } })).toEqual([{ message: 'x', place: '', steps: [2], env: { bills: 2 }, times: 2 }]);
        expect(envOf({ memory: 4, room: 5 * 1048576, net: '4g', as: 'play', bills: 3 })).toEqual({ mem: 4, free: 5, net: '4g', as: 'play', bills: 3 });
        expect(envOf({ online: false })).toEqual({ net: 'off', as: '', bills: 0 });
    });
    it('our server: only what is a fault of ours', () => {
        const u = 'https://x.supabase.co/rest/v1/rpc/drillrig_pay';
        expect(badServer(u, 500)).toEqual({ message: 'Server said no: drillrig_pay', place: 'drillrig_pay:500' });
        expect(badServer(u, 404, 'PGRST202').place).toBe('drillrig_pay:PGRST202');
        expect(badServer('https://x.supabase.co/functions/v1/drillrig-say', 502).message).toBe('Server said no: drillrig-say');
        for (const [url, st, code] of [[u, 200], [u, 400, 'P0001'], [u, 403], [u, 401], [u, 400, '42501'], [u, 429], [u, 400], [u.replace('_pay', '_app_error'), 500], ['https://x.supabase.co/auth/v1/token', 500]]) expect(badServer(url, st, code)).toBe(null);
    });
    it('slow opening, little room, sync that waits, another number of bills', () => {
        expect([900, 5000, 12000].map(slowOpenText)).toEqual(['', 'Opening took 5 to 10 seconds', 'Opening took 10 seconds or more']);
        expect([10e6, 90e6, undefined].map(roomIsLow)).toEqual([true, false, false]);
        const w = { pending: 2, lastSyncAt: 1, now: 2 * 864e5, online: true };
        expect([waitsLong(w), waitsLong({ ...w, pending: 0 }), waitsLong({ ...w, online: false }), waitsLong({ ...w, lastSyncAt: 0 }), waitsLong({ ...w, now: 5000 })]).toEqual([true, false, false, false, false]);
        const d = { phone: 12, server: 15, pending: 0, role: 'owner' };
        expect([differs(d), differs({ ...d, role: 'manager' }), differs({ ...d, pending: 1 }), differs({ ...d, server: 12 }), differs({ ...d, server: null })]).toEqual([true, false, false, false, false]);
    });
});
