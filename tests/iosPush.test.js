// Messages in the iPhone app (1 Jan 2027): Apple's form, and the same pages on a tap as in a browser.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { generateKeyPairSync, createVerify } from 'node:crypto';
import { apnsBody, apnsToken, isApns, sendApns } from '../supabase/functions/drillrig-push/apns.js';
import { tapFor, canIosPush, iosAddress, initIosPush, iosPermission } from '../src/platform/iosPush.js';
import { onSwMessage } from '../src/pwa/swMessages.js';

const AT = `https://api.push.apple.com/3/device/${'ab'.repeat(32)}`;
const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const cfg = { key: privateKey.export({ type: 'pkcs8', format: 'pem' }), keyId: 'KEY1234567', teamId: 'TEAM123456' };
const part = (jwt, i) => JSON.parse(Buffer.from(jwt.split('.')[i], 'base64url'));
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('to Apple', () => {
    it('only the app\'s own addresses, never the browser\'s', () => {
        expect(isApns(AT)).toBe(true);
        expect(isApns(AT.replace('api.', 'api.sandbox.'))).toBe(true);
        for (const x of ['https://web.push.apple.com/QGuQ', 'https://fcm.googleapis.com/fcm/send/x', `https://api.push.apple.com.evil.in/3/device/${'ab'.repeat(32)}`, `${AT}/../x`, null]) expect(isApns(x)).toBe(false);
    });
    it('the key signs as Apple wants it, and the same token is used again', async () => {
        const jwt = await apnsToken(cfg, 1000000);
        expect(part(jwt, 0)).toEqual({ alg: 'ES256', kid: 'KEY1234567' });
        expect(part(jwt, 1)).toEqual({ iss: 'TEAM123456', iat: 1000 });
        const v = createVerify('SHA256'); v.update(jwt.split('.').slice(0, 2).join('.'));
        expect(v.verify({ key: publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(jwt.split('.')[2], 'base64url'))).toBe(true);
        expect(await apnsToken(cfg, 1000000 + 30 * 60000)).toBe(jwt);
        expect(await apnsToken(cfg, 1000000 + 41 * 60000)).not.toBe(jwt);
    });
    it('the message: title, text, page, and Allow / Don\'t allow only on a question', () => {
        expect(apnsBody({ title: 'T', body: 'B', url: './?openbill=b1', tag: 'bill-1' })).toEqual({ aps: { alert: { title: 'T', body: 'B' }, sound: 'default', 'thread-id': 'bill-1' }, url: './?openbill=b1', tag: 'bill-1' });
        expect(apnsBody({ title: 'T', body: 'B', ask: 'k' })).toMatchObject({ aps: { category: 'ask' }, ask: 'k', url: './?reminders=1' });
    });
    it('sent, dead address, Apple busy, no key yet', async () => {
        const seen = [];
        const say = (status, reason) => async (url, o) => { seen.push({ url, ...o }); return new Response(reason ? JSON.stringify({ reason }) : null, { status }); };
        const m = { title: 'T', body: 'B' };
        expect(await sendApns(AT, m, { instant: true, hours: 24 }, cfg, say(200))).toBe('ok');
        expect(seen[0].url).toBe(AT);
        expect(seen[0].headers).toMatchObject({ 'apns-topic': 'in.drillrig.app', 'apns-push-type': 'alert', 'apns-priority': '10' });
        expect(await sendApns(AT, m, {}, cfg, say(410, 'Unregistered'))).toBe('gone');
        expect(await sendApns(AT, m, {}, cfg, say(400, 'BadDeviceToken'))).toBe('gone');
        vi.spyOn(console, 'error').mockImplementation(() => {});
        expect(await sendApns(AT, m, {}, cfg, say(503, 'ServiceUnavailable'))).toBe('fail');
        expect(await sendApns(AT, m, {}, { key: undefined }, say(200))).toBe('fail');
        expect(seen).toHaveLength(4);
    });
});

describe('a tap', () => {
    it('opens the same page as in a browser, for every message', () => {
        const sw = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');
        const inBrowser = new Function('target', 'n', `${sw.match(/function tapMessage\(target, n\) \{[\s\S]*?\n\}/)[0]} return tapMessage(target, n);`);
        const text = readFileSync(new URL('../supabase/functions/drillrig-push/messages.js', import.meta.url), 'utf8');
        const urls = [...text.matchAll(/url: ['`](\.\/[^'`$]*)/g)].map((x) => x[1]);
        expect(urls.length).toBeGreaterThan(12);
        for (const url of [...urls, './?openbill=b1', './?ticket=7', './?reminders=1&card=expenses-2027-01-01']) for (const tag of ['x', 'notice-1']) {
            const n = { url, tag, title: 'T', body: 'B' };
            expect(tapFor(n), url).toEqual(inBrowser(new URL(url, 'https://drillrig.in/').href, n));
        }
    });
    it('reaches the pages; the address comes in the web\'s form; a browser is left alone', async () => {
        expect(canIosPush()).toBe(false);
        const on = {};
        vi.stubGlobal('window', { Capacitor: { Plugins: { DrillRig: { pushOn: async ({ quiet }) => (quiet ? { permission: 'denied' } : { permission: 'granted', endpoint: AT, auth: 'w' }), pushState: async () => ({ permission: 'default' }), addListener: (k, f) => { on[k] = f; } } } } });
        vi.stubGlobal('Capacitor', { getPlatform: () => 'ios' });
        expect(canIosPush()).toBe(true);
        initIosPush();
        const a = await iosAddress();
        expect(a).toEqual({ endpoint: AT, keys: { p256dh: expect.any(String), auth: 'w' } });
        expect(a.keys.p256dh.length).toBeGreaterThanOrEqual(20); // the table's own rule
        expect(iosPermission()).toBe('granted');
        expect(await iosAddress({ quiet: true })).toBe(null);
        vi.useFakeTimers();
        const heard = []; onSwMessage((e) => heard.push(e.data));
        on.pushShown(); on.pushTap({ url: './?openbill=b9' });
        vi.advanceTimersByTime(2000);
        expect(heard).toEqual([{ type: 'drillrig-alert' }, { type: 'drillrig-open-bill', id: 'b9' }]);
    });
});
