// "Delete my account" (supabase/drillrig/0097) on real Postgres (PGlite): 30 days, taken back, and what is really gone.
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const dir = new URL('../supabase/drillrig/', import.meta.url);
const [ADM, OWN, STAFF, OTHER, FLUT, TWO] = ['a1', 'a2', 'a3', 'a4', 'a5', 'a6'].map((n) => `00000000-0000-4000-8000-0000000000${n}`);
let db; const co = {};
const rows = async (s, p) => (await db.query(s, p)).rows;
const one = async (s, p) => Object.values((await rows(s, p))[0])[0];
const as = (u) => db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [u]);
const rpc = async (n, a = '', p = []) => one(`select public.${n}(${a}) r`, p);
const due = (u) => db.query(`update drillrig.account_close set due_at = now() - interval '1 minute' where user_id = $1`, [u]);
const tick = () => one('select drillrig.account_delete_tick()');
const bill = (id) => JSON.stringify([{ kind: 'bill', id, data: { id, billNo: `RB-${id}`, snapshot: { grandTotal: 100 } } }]);

beforeAll(async () => {
    db = new PGlite();
    await db.exec(`
        create role anon; create role authenticated; create role service_role;
        create schema auth;
        create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz default now(),
            raw_user_meta_data jsonb default '{}', created_at timestamptz default now(), last_sign_in_at timestamptz default now());
        create table auth.sessions (id uuid primary key default gen_random_uuid(), user_id uuid, created_at timestamptz default now(),
            updated_at timestamptz default now(), refreshed_at timestamp, user_agent text);
        create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
        create schema net; create table net.calls (id serial, body jsonb);
        create function net.http_post(url text, headers jsonb, body jsonb, timeout_milliseconds int) returns bigint language sql as $$ insert into net.calls (body) values (body) returning id $$;
        create table public.user_account (owner_id uuid, auth_user_id uuid);
        insert into public.user_account values (gen_random_uuid(), '${FLUT}');
    `);
    for (const [i, u] of [ADM, OWN, STAFF, OTHER, FLUT, TWO].entries()) await db.query('insert into auth.users (id, email) values ($1, $2)', [u, `u${i}@gmail.com`]);
    for (const f of readdirSync(dir).filter((x) => /^00\d\d_.*\.sql$/.test(x) && !/^(0002|0036)/.test(x)).sort()) await db.exec(readFileSync(new URL(f, dir), 'utf8'));
    for (const f of ['0097_delete_my_account.sql', '0098_account_gone.sql']) await db.exec(readFileSync(new URL(f, dir), 'utf8')); // safe to run again
    await db.exec(`insert into drillrig.admin (user_id) values ('${ADM}')`);
    for (const u of [OWN, STAFF, OTHER, FLUT, TWO]) {
        await as(u);
        co[u] = (await rows(`select * from public.drillrig_my_company('Raju Borewells', 'RB')`))[0].company_id;
        await rpc('drillrig_push', '$1,$2::jsonb', [co[u], bill(`B${u.slice(-1)}`)]);
        await rpc('drillrig_seen', '$1,$2,$3,$4', [`dev-${u.slice(-4)}`, 'browser', 'android', '2.161.0']);
    }
    // STAFF also works for OTHER and made a bill there; TWO is a second owner of OTHER's business
    await db.query(`insert into drillrig.member (company_id, user_id, role, status, email) values ($1, $2, 'office', 'active', 'u2@gmail.com')`, [co[OTHER], STAFF]);
    await db.query(`insert into drillrig.record (company_id, kind, id, data, created_by, updated_by) values ($1, 'bill', 'S1', '{"id":"S1"}', $2, $2)`, [co[OTHER], STAFF]);
}, 120000);

describe('0097 delete my account', () => {
    it('shows what goes before anything happens', async () => {
        await as(OWN);
        expect(await rpc('drillrig_account_state')).toEqual({ due: null, businesses: [{ name: 'Raju Borewells', bills: 1, people: 0 }] });
    });
    it('asks for it: 30 days, and nothing is gone yet; asked again keeps the first day', async () => {
        await as(OWN);
        const a = await rpc('drillrig_account_delete');
        const days = (Date.parse(a.due) - Date.now()) / 864e5;
        expect(days).toBeGreaterThan(29.9); expect(days).toBeLessThan(30.1);
        expect((await rpc('drillrig_account_delete')).due).toBe(a.due);
        expect(await tick()).toBe(0);
        expect(await one('select count(*)::int from drillrig.record where company_id = $1 and kind = $2', [co[OWN], 'bill'])).toBe(1);
    });
    it('can be taken back', async () => {
        await as(OWN);
        expect((await rpc('drillrig_account_keep')).due).toBe(null);
        await expect(one('select drillrig.account_erase($1)', [OWN])).rejects.toThrow(/not due/);
    });
    it('after 30 days an owner is gone with the whole business, and nobody else loses anything', async () => {
        const before = await one('select count(*)::int from drillrig.record where company_id <> $1', [co[OWN]]);
        await as(OWN); await rpc('drillrig_account_delete'); await due(OWN);
        expect(await tick()).toBe(1);
        for (const t of ['company where id', 'record where company_id', 'member where company_id', 'rig where company_id', 'activity where company_id']) {
            expect(await one(`select count(*)::int from drillrig.${t} = $1`, [co[OWN]]), t).toBe(0);
        }
        expect(await one('select count(*)::int from auth.users where id = $1', [OWN])).toBe(0);
        expect(await one('select count(*)::int from drillrig.device where user_id = $1', [OWN])).toBe(0);
        expect(await one('select count(*)::int from drillrig.record where company_id <> $1', [co[OWN]])).toBe(before);
        expect(await one('select count(*)::int from auth.users')).toBe(5);
    });
    it('staff: their own business goes, the bills they made for another owner stay, without a new line in the log', async () => {
        const log = await one('select count(*)::int from drillrig.activity where company_id = $1', [co[OTHER]]);
        await as(STAFF); await rpc('drillrig_account_delete'); await due(STAFF);
        expect(await tick()).toBe(1);
        expect(await rows(`select created_by, updated_by, deleted from drillrig.record where company_id = $1 and id = 'S1'`, [co[OTHER]])).toEqual([{ created_by: null, updated_by: null, deleted: false }]);
        expect(await one('select count(*)::int from drillrig.activity where company_id = $1', [co[OTHER]])).toBe(log);
        expect(await one('select count(*)::int from drillrig.member where company_id = $1', [co[OTHER]])).toBe(1);
    });
    it('a business with a second owner stays and belongs to them', async () => {
        await db.query(`insert into drillrig.member (company_id, user_id, role, status, email) values ($1, $2, 'owner', 'active', 'u5@gmail.com')`, [co[OTHER], TWO]);
        await as(OTHER);
        expect((await rpc('drillrig_account_state')).businesses).toEqual([]);
        await rpc('drillrig_account_delete'); await due(OTHER);
        expect(await tick()).toBe(1);
        expect(await one('select created_by from drillrig.company where id = $1', [co[OTHER]])).toBe(TWO);
        expect(await one(`select count(*)::int from drillrig.record where company_id = $1 and kind = 'bill'`, [co[OTHER]])).toBe(2);
        expect(await one('select count(*)::int from auth.users where id = $1', [OTHER])).toBe(0);
    });
    it('someone of the older phone app keeps the sign-in record, and everything of DrillRig goes', async () => {
        await as(FLUT); await rpc('drillrig_account_delete'); await due(FLUT);
        expect(await tick()).toBe(1);
        expect(await one('select count(*)::int from auth.users where id = $1', [FLUT])).toBe(1);
        expect(await one('select count(*)::int from drillrig.member where user_id = $1', [FLUT])).toBe(0);
        expect(await one('select count(*)::int from drillrig.company where id = $1', [co[FLUT]])).toBe(0);
        expect(await one('select count(*)::int from drillrig.account_close')).toBe(0);
    });
    it('the DrillRig admin cannot be deleted; nobody signed in = refused; the night job is closed to people', async () => {
        await as(ADM); await expect(rpc('drillrig_account_delete')).rejects.toThrow(/cannot be deleted/);
        await as(''); await expect(rpc('drillrig_account_delete')).rejects.toThrow(/not signed in/);
        for (const f of ['drillrig.account_erase(uuid)', 'drillrig.account_delete_tick()', 'drillrig.only_owner_of(uuid)']) {
            expect(await one(`select has_function_privilege('authenticated', $1, 'execute')`, [f]), f).toBe(false);
        }
        expect(await one(`select has_function_privilege('anon', 'public.drillrig_account_delete()', 'execute')`)).toBe(false);
    });
    it('0098: the phone that asked hears when it is done; a taken-back account never counts; the receipt says nothing about anybody', async () => {
        const [NEW, BACK] = ['b1', 'b2'].map((n) => `00000000-0000-4000-8000-0000000000${n}`); const word = (c) => c.repeat(48);
        for (const u of [NEW, BACK]) { await db.query('insert into auth.users (id, email) values ($1, $2)', [u, 'n@gmail.com']); await as(u); await rpc('drillrig_account_delete'); }
        await as(NEW); expect(await rpc('drillrig_account_receipt', '$1', [word('a')])).toBe(true); expect(await rpc('drillrig_account_receipt', '$1', ['short'])).toBe(false);
        await as(BACK); expect(await rpc('drillrig_account_receipt', '$1', [word('b')])).toBe(true); await rpc('drillrig_account_keep');
        await as(''); await expect(rpc('drillrig_account_receipt', '$1', [word('c')])).rejects.toThrow(/not signed in/);
        expect(await rpc('drillrig_account_gone', '$1', [word('a')])).toBe(false);
        await due(NEW); expect(await tick()).toBe(1);
        for (const [w, r] of [[word('a'), true], [word('b'), false], [word('c'), false], ['', false], [null, false]]) expect(await rpc('drillrig_account_gone', '$1', [w]), w).toBe(r);
        expect(JSON.stringify(await rows('select * from drillrig.account_gone'))).not.toMatch(/gmail|aaaaaaaa|0000000000b/);
        expect(await one(`select has_function_privilege('anon', 'public.drillrig_account_gone(text)', 'execute')`)).toBe(true);
        expect(await one(`select has_function_privilege('anon', 'public.drillrig_account_receipt(text)', 'execute') or has_table_privilege('anon', 'drillrig.account_gone', 'select') or has_function_privilege('authenticated', 'drillrig.account_delete_tick()', 'execute')`)).toBe(false);
        await db.exec(readFileSync(new URL('0098_account_gone.sql', dir), 'utf8')); // safe to run again
        expect(await rpc('drillrig_account_gone', '$1', [word('a')])).toBe(true);
    });
    it('the log says how many, never who', async () => {
        const l = await rows(`select * from drillrig.admin_log where action like 'account%'`);
        expect(l.length).toBe(5);
        expect(JSON.stringify(l)).not.toMatch(/gmail|Raju|0000000000a/);
    });
});
