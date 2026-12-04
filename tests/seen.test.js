import { describe, it, expect } from 'vitest';
import { openedAs, osOf } from '../src/cloud/seen.js';

describe('how the app is opened', () => {
    it('Play app wins, by referrer or by the flag kept for the launch', () => {
        expect(openedAs({ referrer: 'android-app://in.drillrig.app/', standalone: true })).toBe('play');
        expect(openedAs({ fromPlay: true })).toBe('play');
    });
    it('installed when standalone, else browser', () => {
        expect(openedAs({ standalone: true })).toBe('installed');
        expect(openedAs({ referrer: 'https://www.google.com/' })).toBe('browser');
        expect(openedAs()).toBe('browser');
    });
});

describe('device from the browser line', () => {
    it('reads the common phones and computers', () => {
        expect(osOf('Mozilla/5.0 (Linux; Android 14; 2201122G) AppleWebKit/537.36 Chrome/131 Mobile Safari/537.36')).toBe('android');
        expect(osOf('Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X)')).toBe('ios');
        expect(osOf('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toBe('windows');
        expect(osOf('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)')).toBe('mac');
        expect(osOf('Mozilla/5.0 (X11; Linux x86_64)')).toBe('linux');
        expect(osOf('')).toBe('other');
        expect(osOf('Dart/3.4 (dart:io)')).toBe('other');
    });
});
