// Chittu's human voice (owner, 30 Dec 2026): src/features/ask/askHuman.js. The server and the player are stand-ins.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let reply; let asked; let session; let players;
vi.mock('../src/cloud/auth.js', () => ({ getSupabase: async () => ({ auth: { getSession: async () => ({ data: { session } }) }, functions: { invoke: async (name, o) => { asked.push([name, o.body]); return typeof reply === 'function' ? reply() : reply; } } }) }));
const mp3 = () => ({ data: new Blob([new Uint8Array(900)]) });
const soon = () => new Promise((r) => setTimeout(r, 15));
const hear = () => { const l = []; return { l, on: { onStart: () => l.push('start'), onEnd: () => l.push('end'), onFail: () => l.push('fail') } }; };
let m;
beforeEach(async () => {
    vi.resetModules(); reply = mp3(); asked = []; session = { access_token: 'x' }; players = [];
    vi.stubGlobal('navigator', { onLine: true });
    vi.stubGlobal('window', { Audio: class { constructor() { players.push(this); this.plays = []; } play() { this.plays.push(this.src); return window.blocked ? Promise.reject(new Error('NotAllowedError')) : Promise.resolve(); } pause() { this.paused = true; } } });
    m = await import('../src/features/ask/askHuman.js');
});
afterEach(() => vi.unstubAllGlobals());

describe('the human voice', () => {
    it('sends the words and the language, plays the sound, tells the start and the end once', async () => {
        const h = hear(); m.sayHuman('Ravi owes 500 rupees', 'en', h.on); await soon();
        expect(asked).toEqual([['drillrig-say', { text: 'Ravi owes 500 rupees', lang: 'en' }]]); expect(h.l).toEqual(['start']);
        const end = players[0].onended; end(); end(); expect(h.l).toEqual(['start', 'end']);
    });
    it('the same sentence is asked only once', async () => {
        for (let i = 0; i < 3; i++) { m.sayHuman('சரி', 'ta', hear().on); await soon(); }
        expect(asked).toHaveLength(1); expect(players[0].plays).toHaveLength(3); expect(players).toHaveLength(1);
    });
    it('used up for today: the phone voice, and it does not ask again and again; a sentence it has is still said', async () => {
        m.sayHuman('one', 'en', hear().on); await soon();
        reply = { data: { why: 'full' } }; const h = hear(); m.sayHuman('two', 'en', h.on); await soon();
        expect(h.l).toEqual(['fail']); expect(m.canHuman('three')).toBe(false); expect(m.canHuman('one', 'en')).toBe(true);
    });
    it('no signal is not a rest: the next answer tries again', async () => {
        reply = { error: new Error('Failed to fetch') }; const h = hear(); m.sayHuman('two', 'en', h.on); await soon(); expect(h.l).toEqual(['fail']); expect(m.canHuman('three')).toBe(true);
        navigator.onLine = false; expect(m.canHuman('three')).toBe(false);
    });
    it('not signed in: nothing is sent', async () => { session = null; const h = hear(); m.sayHuman('two', 'en', h.on); await soon(); expect(asked).toHaveLength(0); expect(h.l).toEqual(['fail']); });
    it('the phone does not let it play: the phone voice', async () => { window.blocked = true; const h = hear(); m.sayHuman('two', 'en', h.on); await soon(); expect(h.l).toEqual(['fail']); });
    it('stopped while the sound is on its way: it never starts', async () => { const h = hear(); const stop = m.sayHuman('two', 'en', h.on); stop(); await soon(); expect(h.l).toEqual([]); expect(players).toHaveLength(0); });
    it('a phone number never goes to Google; amounts and feet do', () => {
        for (const t of ['Ravi 9876543210', 'call +91 98765 43210', '98765-43210', '09876543210']) expect(m.canHuman(t)).toBe(false);
        for (const t of ['Ravi owes 603600 rupees', '1240 feet', '12345678901234 rupees', 'bill 2026-27/104']) expect(m.canHuman(t)).toBe(true);
        expect(m.canHuman('')).toBe(false);
    });
});
