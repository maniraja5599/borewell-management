// The second way to sign in with Google (src/cloud/googleBack.js): only an answer this phone asked for is taken.
import { describe, it, expect } from 'vitest';
import { googleUrl, readAnswer } from '../src/cloud/googleBack.js';
const now = 1_800_000_000_000;
const kept = JSON.stringify({ nonce: 'plain', state: 'st1', at: now - 60_000 });

describe('sign in on the same page', () => {
    it('asks Google for an ID token only, back to our own first page', () => {
        const u = new URL(googleUrl({ state: 'st1', mark: 'ab12', origin: 'https://drillrig.in' }));
        expect(u.origin + u.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth');
        expect(Object.fromEntries(u.searchParams)).toMatchObject({ response_type: 'id_token', redirect_uri: 'https://drillrig.in/', nonce: 'ab12', state: 'st1', scope: 'openid email profile' });
        expect(u.searchParams.has('login_hint')).toBe(false);
    });
    it('takes the answer that belongs to the request', () => expect(readAnswer('#state=st1&id_token=tok', kept, now)).toEqual({ token: 'tok', nonce: 'plain' }));
    it('a normal address is left alone', () => { for (const h of ['', '#', '#price', '#noapp=gpay', '#to=stopped', '#state=st1']) expect(readAnswer(h, kept, now)).toBe(null); });
    it('a strange, old or unasked answer is refused', () => {
        for (const [h, k, t] of [['#state=other&id_token=tok', kept, now], ['#state=st1&id_token=tok', kept, now + 3600e3], ['#state=st1&id_token=tok', null, now], ['#state=st1&id_token=tok', '{bad', now]]) expect(readAnswer(h, k, t)).toEqual({ error: expect.stringContaining('too old') });
    });
    it('says it in plain words when the person went back', () => expect(readAnswer('#state=st1&error=access_denied', kept, now).error).toBe('You closed the Google page.'));
});
