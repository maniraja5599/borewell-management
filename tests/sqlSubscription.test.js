// Subscription lock and admin validity controls (supabase/drillrig/0023_subscription_lock.sql) on real Postgres (PGlite).
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const dir = new URL('../supabase/drillrig/', import.meta.url);
const sql = (f) => readFileSync(new URL(f, dir), 'utf8');
const ADMIN = '00000000-0000-4000-8000-0000000000d1';
const OWNER = '00000000-0000-4000-8000-0000000000d2';

let db;
let company;
let rig1;
let rig2;
const as = (uid) => db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [uid]);
const one = async (q, p) => (await db.query(q, p)).rows[0];
const rpc = async (name, args = '', params = []) => Object.values(await one(`select public.${name}(${args}) as r`, params))[0];
const push = (rows) => rpc('drillrig_push', '$1, $2::jsonb', [company, JSON.stringify(rows)]);
const reasons = (r) => Object.fromEntries((r.rejected || []).map((x) => [`${x.kind}:${x.id}`, x.reason]));
const bill = (id, rigId, extra = {}) => ({ kind: 'bill', id, data: { id, billNo: id, rigId, snapshot: { docType: 'INVOICE', grandTotal: 1000 }, ...extra } });
const validTill = async (rig) => Date.parse((await one(
    `select greatest(trial_ends_at, coalesce(paid_until, trial_ends_at)) as v from drillrig.rig where id = $1`, [rig])).v);

beforeAll(async () => {
    db = new PGlite();
    await db.exec(`
        create role anon; create role authenticated; create role service_role;
        create schema auth;
        create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz default now(),
            raw_user_meta_data jsonb default '{}', created_at timestamptz default now(), last_sign_in_at timestamptz default now());
        create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
        insert into auth.users (id, email) values ('${ADMIN}', 'dev@x.com'), ('${OWNER}', 'owner@x.com');
    `);
    const files = readdirSync(dir).filter((f) => /^00\d\d_.*\.sql$/.test(f) && f !== '0002_soft_delete_and_size_limit.sql').sort();
    for (const f of files) await db.exec(sql(f));
    await db.exec(`insert into drillrig.admin (user_id) values ('${ADMIN}')`);
    await as(OWNER);
    company = (await one(`select * from public.drillrig_my_company('Sakthi Borewells', 'SB')`)).company_id;
    rig1 = (await one(`select id from drillrig.rig where company_id = $1`, [company])).id;
    rig2 = (await one(`insert into drillrig.rig (company_id, name, bill_prefix, trial_ends_at) values ($1, 'Rig 2', 'R2', now() + interval '90 days') returning id`, [company])).id;
    // Saved before the end: a bill on each rig, a customer, an agent.
    const r = await push([bill('B1', rig1), bill('B2', rig2), { kind: 'customer', id: 'C1', data: { id: 'C1', name: 'Ravi' } },
        { kind: 'agent', id: 'A1', data: { id: 'A1', name: 'Selvam' } }]);
    expect(r.rejected).toEqual([]);
}, 120000);

describe('0023 admin validity controls', () => {
    it('only admins can end or set validity', async () => {
        await as(OWNER);
        await expect(rpc('drillrig_admin_end_now', '$1, $2, null', [company, rig1])).rejects.toThrow(/not an admin/);
        await expect(rpc('drillrig_admin_set_valid', '$1, null, $2, null', [company, new Date().toISOString()])).rejects.toThrow(/not an admin/);
    });

    it('end now ends one rig; set valid gives an exact date; both are logged', async () => {
        await as(ADMIN);
        const r = await rpc('drillrig_admin_end_now', '$1, $2, $3', [company, rig1, 'unpaid']);
        expect(r.rigs).toBe(1);
        expect(await validTill(rig1)).toBeLessThanOrEqual(Date.now());
        expect(await validTill(rig2)).toBeGreaterThan(Date.now() + 80 * 864e5);
        const until = new Date(Date.now() + 10 * 864e5).toISOString();
        await rpc('drillrig_admin_set_valid', '$1, $2, $3::timestamptz, null', [company, rig2, until]);
        expect(Math.abs(await validTill(rig2) - Date.parse(until))).toBeLessThan(1000);
        const log = (await db.query(`select action from drillrig.admin_log where company_id = $1 order by id`, [company])).rows.map((x) => x.action);
        expect(log).toEqual(expect.arrayContaining(['end_now', 'set_valid']));
    });
});

describe('0023 subscription lock', () => {
    it('an ended rig takes no new entries; old ones still change; company-wide entries go on while another rig is active', async () => {
        await as(OWNER);
        const r = await push([
            bill('B3', rig1), // new bill, ended rig
            bill('B1', rig1, { paid: 500 }), // payment on an old bill
            { kind: 'stock', id: 'S1', data: { id: 'S1', rigId: rig1, name: 'Casing' } },
            { kind: 'worker', id: 'W1', data: { id: 'W1', rigId: rig1, name: 'Kumar' } },
            bill('B4', rig2), // the other rig is still active
            { kind: 'customer', id: 'C2', data: { id: 'C2', name: 'Mani' } },
            { kind: 'setting', id: 'brand', data: { name: 'Sakthi' } }
        ]);
        expect(reasons(r)).toEqual({ 'bill:B3': 'subscription', 'stock:S1': 'subscription', 'worker:W1': 'subscription' });
    });

    it('when every rig has ended, no new entries of any kind; edits, deletes and settings still work', async () => {
        await as(ADMIN);
        await rpc('drillrig_admin_end_now', '$1, null, null', [company]);
        await as(OWNER);
        const r = await push([
            bill('B5', rig2),
            { kind: 'customer', id: 'C3', data: { id: 'C3', name: 'New' } },
            { kind: 'agent', id: 'A2', data: { id: 'A2', name: 'New agent' } },
            { kind: 'cash', id: 'X1', data: { id: 'X1', amount: 100 } },
            { kind: 'customer', id: 'C1', data: { id: 'C1', name: 'Ravi K' } },
            { kind: 'agent', id: 'A1', data: { id: 'A1', name: 'Selvam S' } },
            bill('B2', rig2, { paid: 1000 }),
            { kind: 'bill', id: 'B4', deleted: true, data: {} },
            { kind: 'setting', id: 'brand', data: { name: 'Sakthi B' } }
        ]);
        expect(reasons(r)).toEqual({ 'bill:B5': 'subscription', 'customer:C3': 'subscription', 'agent:A2': 'subscription', 'cash:X1': 'subscription' });
        expect((await one(`select data->>'name' as n from drillrig.record where company_id = $1 and kind = 'customer' and id = 'C1'`, [company])).n).toBe('Ravi K');
    });

    it('adding days opens it again', async () => {
        await as(ADMIN);
        await rpc('drillrig_admin_extend', '$1, null, 30, null', [company]);
        await as(OWNER);
        const r = await push([bill('B5', rig2), { kind: 'customer', id: 'C3', data: { id: 'C3', name: 'New' } }]);
        expect(r.rejected).toEqual([]);
    });
});

describe('0023 coupons need an end date', () => {
    it('a coupon without an end date is refused', async () => {
        await as(ADMIN);
        await expect(rpc('drillrig_admin_save_coupon', '$1::jsonb', [JSON.stringify({ code: 'NOEND', kind: 'days', value: 5 })])).rejects.toThrow(/coupon_ends_required/);
        const c = await rpc('drillrig_admin_save_coupon', '$1::jsonb', [JSON.stringify({ code: 'FREE30', kind: 'days', value: 30, ends_at: new Date(Date.now() + 864e5).toISOString() })]);
        expect(c.code).toBe('FREE30');
    });
});
