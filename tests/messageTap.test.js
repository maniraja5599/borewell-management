// A tap on a phone message opens the right page (29 Dec 2026): public/sw.js is run here with a made-up browser.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { alertMessage, joinAlerts } from '../supabase/functions/drillrig-push/messages.js';

const SCOPE = 'https://drillrig.in/';
/** pages: [{ url, focused, deaf }] : deaf = the app does not answer. */
function phone(pages) {
    const done = []; const on = {}; const kept = {};
    const clients = pages.map((p) => ({ url: SCOPE + p.url, focused: Boolean(p.focused), visibilityState: 'hidden',
        postMessage: (m, ports) => { done.push(['tell', p.url, m]); if (!p.deaf) ports?.[0]?.postMessage('ok'); },
        focus: async () => { done.push(['focus', p.url]); }, navigate: async (u) => { done.push(['load', p.url, u.replace(SCOPE, '')]); return null; } }));
    class Channel { constructor() { this.port1 = {}; this.port2 = { postMessage: (d) => queueMicrotask(() => this.port1.onmessage?.({ data: d })) }; } }
    const self = { registration: { scope: SCOPE, showNotification: async () => {} }, location: { href: `${SCOPE}sw.js`, origin: 'https://drillrig.in' }, addEventListener: (k, f) => { (on[k] ||= []).push(f); }, skipWaiting() {},
        clients: { matchAll: async () => clients, openWindow: async (u) => { done.push(['open', u.replace(SCOPE, '')]); }, claim() {} } };
    const caches = { open: async (n) => ({ put: async (k, r) => { kept[`${n}/${k}`] = await r.text(); }, addAll: async () => {} }), keys: async () => [] };
    vm.runInNewContext(readFileSync('public/sw.js', 'utf8'), { self, caches, URL, Response, MessageChannel: Channel, setTimeout: (f) => setTimeout(f, 5), clearTimeout, fetch: async () => ({}), console, Promise, JSON, RegExp, Request: class {} });
    const tap = async (n, action = '') => { let p; on.notificationclick[0]({ action, notification: { close() {}, tag: n.tag, title: n.title, body: n.body, data: { url: n.url } }, waitUntil: (x) => { p = x; } }); await p; return done; };
    return { tap, kept };
}
const bill = alertMessage('bill', { billNo: 'A1', total: 5, by: 'K', billId: '17' });

describe('a tap on a phone message', () => {
    it('the app is open: it is told what to open, comes to the front, nothing is loaded again', async () => {
        const d = await phone([{ url: '' }]).tap(bill);
        expect(d.map((x) => x[0])).toEqual(['tell', 'focus']); expect(d[0][2]).toMatchObject({ type: 'drillrig-open-bill', id: '17' });
    });
    it('closed: the address is opened', async () => { expect(await phone([]).tap(bill)).toEqual([['open', '?openbill=17']]); });
    it('Full report or the guide in front: that page goes to the message', async () => {
        for (const url of ['dashboard.html', 'guide.html']) expect(await phone([{ url }]).tap(bill)).toEqual([['load', url, '?openbill=17'], ['focus', url]]);
    });
    it('the app and Full report both open: the app gets it', async () => {
        const d = await phone([{ url: 'dashboard.html', focused: true }, { url: 'index.html' }]).tap(bill); expect(d[0][1]).toBe('index.html');
    });
    it('the super admin page is never used for a message of the app', async () => { expect(await phone([{ url: 'admin.html' }]).tap(bill)).toEqual([['open', '?openbill=17']]); });
    it('the app does not answer (asleep, an older version): it loads the address', async () => {
        const d = await phone([{ url: '', deaf: true }]).tap(bill); expect(d.at(-2)).toEqual(['load', '', '?openbill=17']);
    });
    it('"Later" does nothing', async () => { const p = phone([{ url: '' }]); let d = null; try { d = await p.tap(bill, 'later'); } catch { d = []; } expect(d).toEqual([]); });
    it('every message goes to its own page', async () => {
        const to = async (m) => { const x = (await phone([{ url: '' }]).tap(m))[0][2]; return [x.type.replace('drillrig-open-', ''), x.card || x.id || ''].join(' ').trim(); };
        const many = (kind, data) => joinAlerts(Array.from({ length: 5 }, (_, i) => ({ kind, data: { by: 'K', name: `n${i}`, ...data } })))[0].many;
        expect(await to(alertMessage('paid', { billId: '9', amount: 5, by: 'P', due: 0 }))).toBe('bill 9');
        expect(await to(many('bill', { total: 5 }))).toBe('reminders bills');
        expect(await to(many('paid', { amount: 5 }))).toBe('reminders bills');
        expect(await to(many('spent', { amount: 5 }))).toBe('reminders expenses');
        expect(await to(many('joined', {}))).toBe('reminders team');
        expect(await to(alertMessage('joined', { by: 'Kumar', role: 'manager' }))).toBe('reminders team');
        expect(await to(alertMessage('spent', { amount: 5, by: 'K', date: '2026-12-26' }))).toBe('reminders expenses-2026-12-26');
        expect(await to(alertMessage('request', { name: 'R' }))).toBe('reminders bookings');
        expect(await to(alertMessage('ticket_answer', { id: 14, text: 'x' }))).toBe('ticket 14');
        expect(await to(alertMessage('refer', { step: 'joined', name: 'R', need: 3 }))).toBe('refer');
        expect(await to(alertMessage('today', { bores: 1, feet: 5, got: 1, spent: 1 }))).toBe('home');
        expect(await to(alertMessage('tester', {}))).toBe('playapp');
    });
    it('our own message: its words are shown in the app, open or closed', async () => {
        const n = { ...alertMessage('notice', { id: 5, title: 'New prices', body: 'Read this' }) };
        expect((await phone([{ url: '' }]).tap(n))[0][2]).toEqual({ type: 'drillrig-open-msg', title: 'New prices', body: 'Read this' });
        const p = phone([]); expect(await p.tap(n)).toEqual([['open', '?msg=1']]); expect(JSON.parse(p.kept['msg-tap/./last-message'])).toEqual({ title: 'New prices', body: 'Read this' });
    });
});
