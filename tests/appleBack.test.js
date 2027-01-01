// "Delete my account" of a person who came with Apple: the permission is given back (functions/drillrig-apple).
import { describe, it, expect, vi } from 'vitest';
import { generateKeyPairSync, createVerify } from 'node:crypto';
import { clientSecret, giveBack } from '../supabase/functions/drillrig-apple/apple.js';

const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const cfg = { key: privateKey.export({ type: 'pkcs8', format: 'pem' }), keyId: 'KEY1234567', teamId: 'TEAM123456' };

describe('drillrig-apple', () => {
    it('the proof Apple asks for', async () => {
        const [h, b, s] = (await clientSecret(cfg, 1000000)).split('.');
        expect(JSON.parse(Buffer.from(h, 'base64url'))).toEqual({ alg: 'ES256', kid: 'KEY1234567' });
        expect(JSON.parse(Buffer.from(b, 'base64url'))).toEqual({ iss: 'TEAM123456', iat: 1000, exp: 1300, aud: 'https://appleid.apple.com', sub: 'in.drillrig.app' });
        const v = createVerify('SHA256'); v.update(`${h}.${b}`);
        expect(v.verify({ key: publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(s, 'base64url'))).toBe(true);
    });
    it('the code becomes a token, and the token is taken back', async () => {
        const seen = [];
        const apple = async (url, o) => { seen.push([url, Object.fromEntries(o.body)]); return url.endsWith('token') ? Response.json({ refresh_token: 'r1' }) : new Response(null, { status: 200 }); };
        expect(await giveBack('c1', cfg, apple)).toBe(true);
        expect(seen.map((x) => x[0])).toEqual(['https://appleid.apple.com/auth/token', 'https://appleid.apple.com/auth/revoke']);
        expect(seen[0][1]).toMatchObject({ code: 'c1', grant_type: 'authorization_code', client_id: 'in.drillrig.app' });
        expect(seen[1][1]).toMatchObject({ token: 'r1', token_type_hint: 'refresh_token' });
    });
    it('a wrong code, no code or no key: no, and no second call', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        let n = 0; const apple = async () => { n += 1; return Response.json({ error: 'invalid_grant' }, { status: 400 }); };
        expect(await giveBack('bad', cfg, apple)).toBe(false); expect(n).toBe(1);
        expect(await giveBack('', cfg, apple)).toBe(false); expect(await giveBack('c', {}, apple)).toBe(false); expect(n).toBe(1);
    });
});
