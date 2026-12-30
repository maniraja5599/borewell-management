// "Services we use" in the super admin: supabase/drillrig/0093 on real Postgres (PGlite), and the pure parts of the page.
import { beforeAll, describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { copyText, daysTo, dueSoon, groupsOf, inDays, mailsOf, nextOf, pickServices } from '../src/admin/servicesPage.js';

const [ADM, OUT] = ['00000000-0000-4000-8000-0000000000d0', '00000000-0000-4000-8000-0000000000d1'];
const SQL = readFileSync(new URL('../supabase/drillrig/0093_services.sql', import.meta.url), 'utf8');
let db;
const as = (u) => db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [u || '']);
const list = async () => (await db.query('select public.drillrig_admin_services() r')).rows[0].r;
const save = async (p) => (await db.query('select public.drillrig_admin_service_save($1) r', [p])).rows[0].r;
const one = async (id) => (await list()).find((s) => s.id === id);
beforeAll(async () => {
    db = new PGlite();
    await db.exec(`create role anon; create role authenticated; create schema auth; create schema drillrig;
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
      create table drillrig.admin_log (action text, target text, details jsonb);
      create function drillrig.require_admin() returns void language plpgsql as $$ begin if auth.uid() is distinct from '${ADM}'::uuid then raise exception 'Admins only'; end if; end $$;
      create function drillrig.admin_note(p_action text, p_company uuid, p_target text, p_details jsonb) returns void language sql as $$ insert into drillrig.admin_log values (p_action, p_target, p_details) $$;`);
    await db.exec(SQL); await as(ADM);
}, 60000);

describe('0093 on the server', () => {
    it('the first list has 15, each with its real logo, and no mail (the repo is public)', async () => {
        const l = await list();
        expect(l).toHaveLength(15);
        for (const s of l) { expect(existsSync(new URL(`../src/admin/pics/svc/${s.id}.webp`, import.meta.url)), s.id).toBe(true); expect(s.mail).toBe(''); expect(s.url).toMatch(/^https:\/\//); }
        expect(SQL).not.toMatch(/[\w.]+@[\w-]+\.[a-z]{2,}/i);
    });
    it('a change keeps what was not sent; run again: what was typed stays, what was deleted stays away', async () => {
        await save({ id: 'dynadot', name: 'Dynadot', mail: ' Name@Example.com ', next_on: '2027-11-02', next_what: 'Renew' });
        expect(await one('dynadot')).toMatchObject({ mail: 'name@example.com', next_on: '2027-11-02', next_what: 'Renew', what: 'The name drillrig.in', grp: 'App and data' });
        await save({ id: 'dynadot', name: 'Dynadot', next_on: '' }); expect(await one('dynadot')).toMatchObject({ mail: 'name@example.com', next_on: null });
        await db.query(`select public.drillrig_admin_service_delete('antigravity')`);
        await db.exec(SQL);
        expect(await list()).toHaveLength(14); expect((await one('dynadot')).mail).toBe('name@example.com');
    });
    it('a new one gets its own id and goes to Other; two with one name are two', async () => {
        const a = await save({ name: 'Two Factor!', url: 'https://example.com/a' }); const b = await save({ name: 'Two Factor!' }); const c = await save({ name: 'தமிழ்' });
        expect(a).toMatch(/^two-factor-[0-9a-f]{6}$/); expect(b).not.toBe(a); expect(c).toMatch(/^[0-9a-f]{6}$/);
        expect(await one(a)).toMatchObject({ grp: 'Other', url: 'https://example.com/a' });
    });
    it('refuses a key, a wrong mail, date or address, an empty name, a text too long', async () => {
        const no = (p) => expect(save({ id: 'github', name: 'GitHub', ...p })).rejects;
        for (const k of [`AIza${'a1'.repeat(15)}`, `ghp_${'a1'.repeat(15)}`, `sb_secret_${'a1'.repeat(12)}`, `sk-ant-${'a1'.repeat(15)}`, `GOCSPX-${'a1'.repeat(9)}`]) await no({ note: `the key is ${k}` }).toThrow('looks like a key');
        await no({ mail: 'name' }).toThrow('mail'); await no({ next_on: '2027-02-31' }).toThrow('date'); await no({ url: 'javascript:alert(1)' }).toThrow('https'); await no({ name: ' ' }).toThrow('name'); await no({ plan: 'x'.repeat(61) }).toThrow('too long');
        await expect(save({ id: 'gone', name: 'Gone' })).rejects.toThrow('not in the list');
        await save({ id: 'github', name: 'GitHub', key_place: 'Supabase secrets: GEMINI_API_KEY and GOOGLE_TTS_KEY' }); // a place is fine
        expect((await one('github')).key_place).toContain('GOOGLE_TTS_KEY');
    });
    it('the admin log says which service, never the mail; nobody else reads or changes anything', async () => {
        const log = JSON.stringify((await db.query('select * from drillrig.admin_log')).rows);
        expect(log).toContain('service_change'); expect(log).toContain('Dynadot'); expect(log).not.toContain('@');
        await as(OUT); await expect(list()).rejects.toThrow('Admins only'); await expect(save({ name: 'x' })).rejects.toThrow('Admins only'); await expect(db.query(`select public.drillrig_admin_service_delete('github')`)).rejects.toThrow('Admins only'); await as(ADM);
        const r = (await db.query(`select has_table_privilege('authenticated','drillrig.service','select') a, has_function_privilege('anon','public.drillrig_admin_services()','execute') b, has_function_privilege('anon','public.drillrig_admin_service_save(jsonb)','execute') c, has_function_privilege('anon','public.drillrig_admin_service_delete(text)','execute') d`)).rows[0];
        expect(Object.values(r)).toEqual([false, false, false, false]);
    });
});

describe('the page', () => {
    const T = '2026-12-30'; const L = [{ id: 'a', grp: 'App', name: 'Dynadot', what: 'The name', mail: 'one@x.in', next_on: '2027-11-02' }, { id: 'b', grp: 'Chittu', name: 'Google Cloud', what: 'Voice', mail: 'two@x.in', next_on: '2027-01-10', next_what: 'Press Upgrade', key_place: 'Supabase secrets' }, { id: 'c', grp: 'App', name: 'GitHub', what: 'Code', mail: 'one@x.in', next_on: null }, { id: 'd', grp: 'App', name: 'Claude', what: '', mail: '' }];
    it('dates', () => {
        expect(daysTo('2027-03-30', T)).toBe(90); expect(['2026-12-30', '2026-12-31', '2026-12-29', '2026-12-20', '2027-03-30'].map((d) => inDays(daysTo(d, T)))).toEqual(['today', 'tomorrow', 'yesterday', '10 days ago', 'in 90 days']);
        expect(nextOf(L).id).toBe('b'); expect(nextOf([])).toBe(null);
        expect(dueSoon(L, T)).toBe(1); expect(dueSoon(null, T)).toBe(0); expect(dueSoon([{ next_on: '2026-12-01' }, { next_on: '2027-01-29' }, { next_on: '2027-01-30' }], T)).toBe(2);
    });
    it('by mail, by word, in groups', () => {
        expect(mailsOf(L)).toEqual([{ mail: 'one@x.in', n: 2 }, { mail: 'two@x.in', n: 1 }]);
        expect(pickServices(L, { mail: 'one@x.in' }).map((s) => s.id)).toEqual(['a', 'c']); expect(pickServices(L, { mail: '-' }).map((s) => s.id)).toEqual(['d']);
        expect(pickServices(L, { q: ' GOOGLE upgrade ' }).map((s) => s.id)).toEqual(['b']); expect(pickServices(L)).toHaveLength(4);
        expect(groupsOf(L).map(([g, l]) => [g, l.length])).toEqual([['App', 3], ['Chittu', 1]]);
    });
    it('the copy has everything that was typed and no empty lines of facts', () => {
        const t = copyText(L, { day: (d) => d, today: T });
        expect(t).toContain('Google Cloud: Voice\n  Mail: two@x.in\n  Next date: 2027-01-10, Press Upgrade\n  Key is in: Supabase secrets'); expect(t).toContain('== App =='); expect(t).not.toMatch(/: *$/m);
    });
});
