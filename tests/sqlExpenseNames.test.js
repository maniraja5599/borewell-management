// Expense names and their pictures (supabase/drillrig/0059) on real Postgres (PGlite).
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { typedNames } from '../src/admin/expenseNamesPage.js';

const dir = new URL('../supabase/drillrig/', import.meta.url);
const [ADM, OWN, OWN2, OUT] = Array.from({ length: 4 }, (_, i) => `00000000-0000-4000-8000-0000000000d${i}`);
let db; const co = {};
const rows = async (s, p) => (await db.query(s, p)).rows;
const as = (u) => db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [u || '']);
const rpc = async (n, a = '', p = []) => Object.values((await rows(`select public.${n}(${a}) r`, p))[0])[0];
let id = 0;
const put = (u, data, more = {}) => db.query('insert into drillrig.record (company_id, kind, id, data, deleted, created_by, updated_by) values ($1, $2, $3, $4, $5, $6, $6)', [co[u], more.kind || 'cash', `c${++id}`, data, more.deleted === true, u]);
const ex = (categoryLabel, more = {}) => ({ type: 'expense', category: 'x', categoryLabel, amount: 98765, date: '2026-12-24', note: 'secret note', holderName: 'Ravi', ...more });

beforeAll(async () => {
    db = new PGlite();
    await db.exec(`
        create role anon; create role authenticated; create role service_role; create schema auth;
        create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz default now(), raw_user_meta_data jsonb default '{}', created_at timestamptz default now(), last_sign_in_at timestamptz default now());
        create table auth.sessions (id uuid primary key default gen_random_uuid(), user_id uuid, created_at timestamptz default now(), updated_at timestamptz default now(), refreshed_at timestamp, user_agent text);
        create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
        create schema net; create table net.calls (id serial, body jsonb);
        create function net.http_post(url text, headers jsonb, body jsonb, timeout_milliseconds int) returns bigint language sql as $$ insert into net.calls (body) values (body) returning id $$;`);
    for (const [i, u] of [ADM, OWN, OWN2, OUT].entries()) await db.query('insert into auth.users (id, email) values ($1, $2)', [u, `n${i}@gmail.com`]);
    for (const f of readdirSync(dir).filter((x) => /^00\d\d_.*\.sql$/.test(x) && !/^(0002|0036)/.test(x)).sort()) await db.exec(readFileSync(new URL(f, dir), 'utf8'));
    await db.exec(readFileSync(new URL('0059_expense_names.sql', dir), 'utf8')); // safe to run again
    await db.query('insert into drillrig.admin (user_id) values ($1)', [ADM]);
    for (const u of [ADM, OWN, OWN2]) { await as(u); co[u] = (await rows(`select * from public.drillrig_my_company('Biz', 'RB')`))[0].company_id; }
    await put(OWN, ex('Sand bags')); await put(OWN, ex('sand  bags', { ic: 'x-cement' })); await put(OWN2, ex(' SAND BAGS ', { ic: 'x-cement', date: '2026-12-25' }));
    await put(OWN, ex('Zumba')); await put(OWN, ex('Food')); await put(OWN2, ex('Gone'), { deleted: true });
    await put(OWN, ex('')); await put(OWN, { type: 'diesel', amount: 5, categoryLabel: 'Not me' });
}, 120000);

describe('0059 expense names', () => {
    it('only the super admin sees the names; nobody else, not even the owner, and no one reads the table', async () => {
        for (const u of [OWN, null]) { await as(u); await expect(rpc('drillrig_admin_expense_names')).rejects.toThrow(/admin/); await expect(rpc('drillrig_admin_set_expense_pic', '$1, $2', ['a', 'x-tea'])).rejects.toThrow(/admin/); }
        await db.exec('set role authenticated'); await expect(rows('select * from drillrig.expense_pic')).rejects.toThrow(/permission/); await db.exec('reset role');
        await db.exec('set role anon'); await expect(rows('select public.drillrig_expense_pics()')).rejects.toThrow(/permission/); await db.exec('reset role');
    });
    it('a name once, with how many businesses; no amount, note or person in the answer', async () => {
        await as(ADM); const d = await rpc('drillrig_admin_expense_names');
        expect(d.names.map((x) => [x.name.toLowerCase(), Number(x.n), x.ic, x.last])).toEqual([['sand bags', 2, 'x-cement', '2026-12-25'], ['food', 1, null, '2026-12-24'], ['zumba', 1, null, '2026-12-24']]);
        expect(JSON.stringify(d)).not.toMatch(/98765|secret|Ravi/);
        const t = typedNames(d); expect(t.map((x) => [x.key, x.ic, x.n])).toEqual([['zumba', '', 1], ['sand bags', 'x-cement', 2]]); // Food is ours
    });
    it('the picture chosen goes to every signed-in person; again = another one; empty = taken away', async () => {
        await as(ADM); await rpc('drillrig_admin_set_expense_pic', '$1, $2', ['zumba', 'x-tea']); await rpc('drillrig_admin_set_expense_pic', '$1, $2', ['zumba', 'x-rope']);
        await as(OUT); expect(await rpc('drillrig_expense_pics')).toMatchObject({ pics: { zumba: 'x-rope' } });
        await as(ADM); const d = await rpc('drillrig_admin_expense_names'); expect(typedNames(d).find((x) => x.key === 'zumba')).toMatchObject({ ic: 'x-rope', set: 'x-rope' });
        await rpc('drillrig_admin_set_expense_pic', '$1, $2', ['zumba', '']); expect((await rpc('drillrig_expense_pics')).pics).toEqual({});
        expect((await rows(`select count(*)::int n from drillrig.admin_log where action = 'expense_pic'`))[0].n).toBe(3);
    });
    it('the names most businesses use: 3 or more of them, the last 60 days, counted once a day', async () => {
        const day = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
        const e = (category, date) => ({ type: 'expense', category, amount: 98765, date });
        for (const u of [ADM, OWN, OWN2]) { await put(u, e('food', day(3))); await put(u, e('toll', day(1))); await put(u, e('room', day(90))); await put(u, e('Bad <b>', day(1))); }
        await put(OWN, e('welding', day(1))); await put(OWN, e('welding', day(2))); await put(OWN2, e('welding', day(2)));
        await as(OUT); expect((await rpc('drillrig_expense_pics')).top).not.toContain('toll'); // counted today already
        await db.exec(`update drillrig.expense_top set made_at = now() - interval '25 hours'`);
        expect((await rpc('drillrig_expense_pics')).top).toEqual(['food', 'toll']);
        await db.exec('set role authenticated'); await expect(rows('select * from drillrig.expense_top')).rejects.toThrow(/permission/); await db.exec('reset role');
    });
    it('only a picture name is kept, never other text; signed out: refused', async () => {
        await as(ADM);
        for (const bad of ['<svg>', 'X TEA', 'a'.repeat(31)]) await expect(rpc('drillrig_admin_set_expense_pic', '$1, $2', ['zumba', bad])).rejects.toThrow(/picture/);
        await expect(rpc('drillrig_admin_set_expense_pic', '$1, $2', [' ', 'x-tea'])).rejects.toThrow(/name/);
        await as(null); await expect(rpc('drillrig_expense_pics')).rejects.toThrow(/Sign in/);
    });
});
