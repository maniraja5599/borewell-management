import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';

const store = new Map();
vi.stubGlobal('localStorage', { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) });
const { PLAY_IS_OPEN, installAsleep, iosSteps, iosSymbol, phoneKind, safariWay } = await import('../src/pwa/installPopup.js');

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const kind = (ua, platform = '', touch = 5) => phoneKind({ ua, platform, touch });

describe('which phone and browser', () => {
    it.each([
        ['iPhone Safari', IPHONE, 'ios-safari'],
        ['iPhone Chrome', IPHONE.replace('Version/17.5', 'CriOS/131.0'), 'ios-chrome'],
        ['iPhone Firefox', IPHONE.replace('Version/17.5', 'FxiOS/130'), 'ios-other'],
        ['iPhone inside Instagram', `${IPHONE} Instagram 300.0`, 'ios-other'],
        ['iPhone inside Facebook', `${IPHONE} [FBAN/FBIOS;FBAV/400]`, 'ios-other'],
        ['Android Chrome', ANDROID, 'android'],
        ['Samsung browser', ANDROID.replace('Chrome/131.0.0.0', 'SamsungBrowser/26.0 Chrome/122.0'), 'android'],
        ['Android inside Facebook', `${ANDROID.replace('Pixel 8', 'Pixel 8; wv')} [FB_IAB/FB4A]`, 'android-inside'],
        ['Android inside another app', ANDROID.replace('Pixel 8', 'Pixel 8; wv'), 'android-inside'],
        ['a Windows computer', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36', 'computer']
    ])('%s', (_, ua, want) => expect(kind(ua)).toBe(want));
    it('an iPad says it is a Mac, a Mac has no touch', () => {
        const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/17.5 Safari/605.1.15';
        expect(kind(mac, 'MacIntel', 5)).toBe('ios-ipad'); expect(kind(mac, 'MacIntel', 0)).toBe('computer');
    });
    it('where Safari keeps Share: its own button, behind the dots (26), behind the lines (27)', () => { const v = (n) => safariWay(IPHONE.replace('Version/17.5', `Version/${n}`)); expect([v('17.5'), v('26.1'), v('27.3'), safariWay(ANDROID)]).toEqual(['share', 'dots', 'page', 'share']); });
});

describe('the three taps', () => {
    it.each(['ios-safari', 'ios-ipad', 'ios-chrome'])('%s: three steps, each with its picture and words', (k) => {
        const s = iosSteps(k); expect(s).toHaveLength(3);
        for (const [title, words, pic] of s) { expect(title).toMatch(/^Tap /); expect(words.length).toBeGreaterThan(8); expect(pic).toContain('ip-ring'); expect(pic).not.toMatch(/undefined|SIZE/); }
    });
    it('each Safari has Share at its own place', () => {
        const t = (way) => iosSteps('ios-safari', { way }).map((x) => x[0].replace(/<[^>]*>/g, ''));
        expect(t('page')).toEqual(['Tap  and then Share', 'Tap View More, then Add to Home Screen', 'Tap Add']);
        expect(t('dots')).toEqual(['Tap ••• and then Share', 'Tap View More, then Add to Home Screen', 'Tap Add']);
        expect(t('share')).toEqual(['Tap Share', 'Tap Add to Home Screen', 'Tap Add']);
    });
    it('signed in already: the same Google mail once more, the bills are there', () => { expect(iosSteps('ios-safari', { signedIn: true })[2][1]).toMatch(/same Google mail/); });
    it('every sign is a drawing', () => { for (const n of ['share', 'add', 'back', 'next', 'book', 'tabs', 'star', 'dots', 'more', 'page', 'down', 'again']) expect(iosSymbol(n, 24)).toMatch(/^<svg [^>]*width="24"[\s\S]*<\/svg>$/); });
});

describe('when it stays away', () => {
    beforeEach(() => store.clear());
    it('a week after Later, for ever after Done', () => {
        const now = Date.UTC(2027, 0, 20);
        expect(installAsleep(now)).toBe(false);
        store.set('drillrig_pwa_prompt_dismissed_at', String(now - 6 * 864e5)); expect(installAsleep(now)).toBe(true);
        store.set('drillrig_pwa_prompt_dismissed_at', String(now - 8 * 864e5)); expect(installAsleep(now)).toBe(false);
        store.set('drillrig_install_done', '1'); expect(installAsleep(now)).toBe(true);
    });
    it('Play Store is not open to everybody yet: Android is not sent there', () => { expect(PLAY_IS_OPEN).toBe(false); });
    it('the old popup is gone from the page', () => { expect(readFileSync(new URL('../index.html', import.meta.url), 'utf8')).not.toMatch(/pwaInstall|pwa-install/); });
});
