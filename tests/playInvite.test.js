import { describe, it, expect } from 'vitest';
import { shouldCheck, popupFor, askReason, tileFor, isPartner, okMail } from '../src/features/onboarding/playInvite.js';
import { alertMessage, joinAlerts } from '../supabase/functions/drillrig-push/messages.js';
import { has3d, svg3d } from '../src/ui/icons3d.js';

describe('Play Store launch invite', () => {
    it('the question and the "ready" page open by themselves once each', () => {
        expect(['ask', 'later', 'yes', 'no', 'added', 'installed', 'none', undefined].map((state) => popupFor({ state }))).toEqual(['ask', null, null, null, 'ready', null, null, null]);
        expect(popupFor({ state: 'added', ready: true })).toBe(null);
        expect([popupFor({ state: 'store' }), popupFor({ state: 'store', stored: true }), tileFor({ state: 'store' })[1]]).toEqual(['store', null, 'Install it now']);
    });
    it('Menu keeps the way back, not for people who said no', () => {
        expect(tileFor({ state: 'later' })[1]).toBe('Help us launch it');
        expect(tileFor({ state: 'added' })[1]).toMatch(/^Ready/);
        for (const state of ['no', 'none', 'installed', undefined]) expect(tileFor({ state })).toBe(null);
        expect(['yes', 'added', 'installed', 'later', 'no'].map((state) => isPartner({ state }))).toEqual([true, true, true, false, false]);
        expect([isPartner({ state: 'store', partner: true }), isPartner({ state: 'store' })]).toEqual([true, false]);
    });
    it('asks the server on every open only for someone waiting to be added', () => {
        const now = 1e12;
        expect(shouldCheck({}, now)).toBe(true);
        expect(shouldCheck({ state: 'yes', at: now - 1000 }, now)).toBe(true);
        expect(shouldCheck({ state: 'none', at: now - 1000 }, now)).toBe(false);
        expect(shouldCheck({ state: 'none', at: now - 7 * 3600e3 }, now)).toBe(true);
        expect(shouldCheck({ state: 'no', at: now - 864e5 }, now)).toBe(false);
    });
    it('only someone with a bill reads that they make bills here', () => {
        expect(askReason({ bills: true })).toMatch(/make your bills here/);
        expect(askReason({ bills: false })).toMatch(/already use DrillRig\.$/);
    });
    it('mail check', () => {
        for (const m of ['a@gmail.com', ' Raju.Bore+1@Gmail.com ', 'x@sub.my-shop.in']) expect(okMail(m), m).toBe(true);
        for (const m of ['', 'raju', 'raju@gmail', 'a b@gmail.com', 'a@b.com,c@d.com']) expect(okMail(m), m).toBe(false);
    });
    it('phone message opens the install page', () => {
        expect(alertMessage('tester')).toMatchObject({ title: 'Your Play Store app is ready', url: './?playapp=1' });
        expect(joinAlerts([{ kind: 'tester', data: {} }])).toHaveLength(1);
        expect(alertMessage('store')).toMatchObject({ title: 'DrillRig is on Play Store', url: './?playapp=1' });
        expect(joinAlerts([{ kind: 'store', data: {} }])).toHaveLength(1);
    });
    it('3D pictures exist and share no ids when drawn twice', () => {
        for (const n of ['play-store', 'mail', 'medal']) {
            expect(has3d(n), n).toBe(true);
            const ids = [...(svg3d(n) + svg3d(n)).matchAll(/id="([^"]+)"/g)].map((m) => m[1]);
            expect(new Set(ids).size, n).toBe(ids.length);
            for (const m of svg3d(n).matchAll(/url\(#([^)]+)\)/g)) expect(m[1], n).toMatch(/^i3d\d+[a-k]$/);
        }
    });
});
