import { describe, it, expect } from 'vitest';
import { isInstalledApp } from '../src/platform/appFeel.js';

const win = ({ standalone = false, referrer = '', mode = '' } = {}) => ({
    navigator: { standalone },
    document: { referrer },
    matchMedia: (q) => ({ matches: q === `(display-mode: ${mode})` })
});
describe('installed app detection', () => {
    it('browser tab is not the app', () => expect(isInstalledApp(win({ mode: 'browser' }))).toBe(false));
    it('home-screen app (Android / desktop)', () => expect(isInstalledApp(win({ mode: 'standalone' }))).toBe(true));
    it('Play Store app', () => expect(isInstalledApp(win({ referrer: 'android-app://in.drillrig.app/' }))).toBe(true));
    it('iPhone home screen', () => expect(isInstalledApp(win({ standalone: true }))).toBe(true));
});
