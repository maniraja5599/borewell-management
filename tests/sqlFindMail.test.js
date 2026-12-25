// "Which mail did I use?" (supabase/drillrig/0066_find_mail.sql) on real Postgres (PGlite).
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const dir = new URL('../supabase/drillrig/', import.meta.url);
const id = (n) => `00000000-0000-4000-8000-0000000066${String(n).padStart(2, '0')}`;
const [OLD, NEW, OTHER, STAFF] = [1, 2, 3, 4].map(id);
let db; let oldCo;
const as = (uid) => db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [uid || '']);
const from = (ip) => db.query(`select set_config('request.headers', $1, false)`, [ip ? JSON.stringify({ 'cf-connecting-ip': ip }) : '']);
const one = async (q, p) => (await db.query(q, p)).rows[0];
const find = async (phone, dev = 'device-1') => (await one('select public.drillrig_find_mail($1, $2) as r', [phone, dev])).r;
const mails = async (...a) => (await find(...a)).mails.map((x) => x.mail);
const push = (c, rows) => db.query('select public.drillrig_push($1, $2::jsonb)', [c, JSON.stringify(rows)]);
const bill = (n) => ({ kind: 'bill', id: n, data: { id: n, billNo: n, createdAt: new Date().toISOString(), snapshot: { grandTotal: 1000 } } });

beforeAll(async () => {
    db = new PGlite();
    await db.exec(`
        create role anon; create role authenticated; create role service_role;
        create schema auth;
        create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz default now(),
            raw_user_meta_data jsonb default '{}', created_at timestamptz default now(), last_sign_in_at timestamptz default now());
        create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
        insert into auth.users (id, email) values ('${OLD}', 'selvakumaran@gmail.com'), ('${NEW}', 'newphone22@gmail.com'), ('${OTHER}', 'raj@gmail.com'), ('${STAFF}', 'kumar7@gmail.com');`);
    for (const f of readdirSync(dir).filter((x) => /^00\d\d_.*\.sql$/.test(x) && x !== '0002_soft_delete_and_size_limit.sql').sort()) {
        const sql = readFileSync(new URL(f, dir), 'utf8'); await db.exec(sql);
        if (/^0066/.test(f)) await db.exec(sql); // safe to run again
    }
    await as(OLD);
    oldCo = (await one(`select * from public.drillrig_my_company('Sri Selva Rigs', 'SS')`)).company_id;
    await db.query(`select public.drillrig_set_my_phone('98427 12345')`);
    await push(oldCo, [bill('b1'), { kind: 'setting', id: 'brand', data: { companyName: 'Sri Selva Rigs', phones: '9842712345, 90000 11111' } }]);
    await as(OTHER); await db.query(`select public.drillrig_my_company('Empty Rigs', 'ER')`); await db.query(`select public.drillrig_set_my_phone('9000022222')`);
}, 120000);
beforeEach(async () => { await db.exec('delete from drillrig.mail_try'); await from(''); await as(''); });

describe('0066 which mail did I use', () => {
    it('shows only the first and the last letters, never how long the mail is', async () => {
        const m = async (x) => (await one('select drillrig.mask_mail($1) as r', [x])).r;
        expect(await m('selvakumaran@gmail.com')).toBe('sel••••••an@gmail.com');
        expect(await m('a.very.long.mail.address@gmail.com')).toBe('a.v••••••ss@gmail.com');
        expect(await m('kumar7@gmail.com')).toBe('k••••••7@gmail.com');
        expect(await m('raj@gmail.com')).toBe('r••••••@gmail.com');
        expect(await m('nothing')).toBe(null);
        expect(await m(null)).toBe(null);
    });
    it('finds it by my number and by the number on the bills, written any way', async () => {
        for (const p of ['9842712345', '+91 98427 12345', '919842712345', '9000011111']) expect(await mails(p), p).toEqual(['sel••••••an@gmail.com']);
        expect((await one('select count(*)::int as n from drillrig.mail_try where who like $1', ['%98427%'])).n).toBe(0); // no number is kept
    });
    it('says nothing more for a number it does not know, and asks for a real number', async () => {
        expect(await find('9999999999')).toEqual({ ok: true, mails: [] });
        expect(await find('12345')).toMatchObject({ ok: false, error: 'Enter a valid mobile number.' });
        expect(await find(null)).toMatchObject({ ok: false });
    });
    it('an account with no bills is shown only when there is no other', async () => {
        expect(await find('9000022222')).toEqual({ ok: true, mails: [{ mail: 'r••••••@gmail.com', bills: false }] });
        await as(NEW); await db.query(`select public.drillrig_my_company('Second by mistake', 'SM')`); await db.query(`select public.drillrig_set_my_phone('9842712345')`); await as('');
        expect(await mails('9842712345')).toEqual(['sel••••••an@gmail.com']);
    });
    it('signed in: the other account with bills, never my own', async () => {
        await as(NEW); expect(await mails('9842712345')).toEqual(['sel••••••an@gmail.com']);
        await as(OLD); expect(await mails('9842712345')).toEqual([]);
        await as(NEW); expect(await mails('9000022222')).toEqual([]); // that one has no bills
    });
    it('five tries an hour on one phone, ten for one number, and an address gets more', async () => {
        await from('10.0.0.1');
        for (let i = 0; i < 5; i++) expect((await find(`90000333${10 + i}`)).ok).toBe(true);
        expect(await find('9842712345')).toMatchObject({ ok: false, many: true, error: expect.stringMatching(/one hour/) });
        expect((await find('9842712345', 'device-2')).ok).toBe(true); // another phone on the same mobile network
        for (let i = 0; i < 9; i++) await find('9842712345', `other-${i}`);
        expect((await find('9842712345', 'other-99')).many).toBe(true);
        for (let i = 0; i < 40; i++) await find(`90000444${10 + i}`, `many-${i}`);
        expect((await find('9000055555', 'fresh-device')).many).toBe(true);
        await from('10.0.0.2'); expect((await find('9000055555', 'fresh-device')).ok).toBe(true);
        await db.exec(`update drillrig.mail_try set at = now() - interval '2 hours'`);
        await from('10.0.0.1'); expect((await find('9000055555')).ok).toBe(true);
    });
    it('nobody can read the tries or call the helpers', async () => {
        const g = async (role, what, right) => (await one(`select ${what.includes('(') ? 'has_function_privilege' : 'has_table_privilege'}($1, $2, $3) as r`, [role, what, right])).r;
        for (const role of ['anon', 'authenticated']) {
            expect(await g(role, 'drillrig.mail_try', 'select')).toBe(false);
            expect(await g(role, 'drillrig.mask_mail(text)', 'execute')).toBe(false);
            expect(await g(role, 'public.drillrig_find_mail(text, text)', 'execute')).toBe(true);
        }
    });
});
