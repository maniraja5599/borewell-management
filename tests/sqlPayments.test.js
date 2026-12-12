// Migration 0033 on real Postgres (PGlite): owner sends a UPI payment (UTR); admin confirms -> rigs paid.
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const sql = (f) => readFileSync(new URL(`../supabase/drillrig/${f}`, import.meta.url), 'utf8');
const OWNER = '00000000-0000-4000-8000-0000000000e1';
const MANAGER = '00000000-0000-4000-8000-0000000000e2';
const OFFICE = '00000000-0000-4000-8000-0000000000e3';
const OFFICE2 = '00000000-0000-4000-8000-0000000000e4';

let db;
let company;
let rig1;
let rig2;
const as = (uid) => db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [uid]);
const one = async (q, p) => (await db.query(q, p)).rows[0];
const push = (rows) => one(`select public.drillrig_push($1, $2::jsonb) as r`, [company, JSON.stringify(rows)]).then((x) => x.r);
const pull = async () => (await db.query(`select * from public.drillrig_pull($1, 0, 1000)`, [company])).rows.filter((r) => r.kind === 'asset');
const ids = async () => (await pull()).filter((r) => !r.deleted).map((r) => r.id).sort();
const reasons = (r) => r.rejected.map((x) => `${x.id}:${x.reason}`);
const asset = (rigId, extra = {}) => ({ kind: 'asset', id: `asset_${rigId}`, data: { id: `asset_${rigId}`, rigId, values: { veh_a: { price: 4200000 } }, loan: { on: true, amount: 85000, day: 5, bank: 'SBI' }, ...extra } });
const join = async (uid, inviteSql, params) => {
    await as(OWNER);
    await db.query(inviteSql, params);
    await as(uid);
    const iv = (await one(`select public.drillrig_my_invites() as r`)).r.find((x) => x.company_id === company);
    await db.query(`select public.drillrig_accept_invite($1)`, [iv.id]);
};

beforeAll(async () => {
    db = new PGlite();
    await db.exec(`
        create role anon; create role authenticated; create role service_role;
        create schema auth;
        create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz default now(), raw_user_meta_data jsonb default '{}',
                                 created_at timestamptz default now(), last_sign_in_at timestamptz);
        create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
        insert into auth.users (id, email) values ('${OWNER}', 'o@x.com'), ('${MANAGER}', 'm@x.com'), ('${OFFICE}', 'f@x.com'), ('${OFFICE2}', 'g@x.com');
    `);
    const files = ['0001_drillrig_sync.sql', '0002_soft_delete_and_size_limit.sql', '0003_rigs_roles_subscription.sql', '0004_activity_log.sql',
        '0005_pipe_stock.sql', '0006_pull_with_server_time.sql', '0007_admin_console.sql', '0008_admin_business_data.sql',
        '0009_admin_business_profile.sql', '0010_phone_and_invite_links.sql', '0011_invite_accept_reject.sql', '0012_phone_lookup.sql',
        '0013_has_company.sql', '0014_office_workers_tools.sql', '0015_storage_limits.sql', '0016_expenses_cash.sql', '0017_attendance.sql',
        '0021_validity_coupons_referrals.sql', '0022_agents.sql', '0023_subscription_lock.sql', '0030_vehicles.sql', '0031_assets.sql', '0032_admin_fleet.sql', '0033_payments.sql'];
    for (const f of files) await db.exec(sql(f));
    await db.exec(sql('0033_payments.sql')); // safe to run again
    await db.exec(`insert into drillrig.admin (user_id) values ('${OFFICE2}')`);
    await as(OWNER);
    const me = await one(`select * from public.drillrig_my_company(p_name => 'Co', p_prefix => 'AS', p_company => null)`);
    company = me.company_id;
    rig1 = me.rigs[0].id;
    rig2 = (await one(`select public.drillrig_save_rig($1, null, 'Rig 2', 'R2') as r`, [company])).r.id;
    await join(MANAGER, `select public.drillrig_invite($1, 'm@x.com', 'manager', array[$2::uuid])`, [company, rig1]);
    await join(OFFICE, `select public.drillrig_invite($1, 'f@x.com', 'office', null, '{"workers":true}'::jsonb)`, [company]);
    await join(OFFICE2, `select public.drillrig_invite($1, 'g@x.com', 'office', null, '{"stock":true}'::jsonb)`, [company]);
}, 90000);

const submit = (rigs, months, amount, utr) => one('select public.drillrig_submit_payment($1, $2::uuid[], $3, $4, $5) as r', [company, rigs, months, amount, utr]).then((x) => x.r);

describe('0033 payments', () => {
    it('only the owner sends; bad input comes back as a message', async () => {
        await as(MANAGER);
        await expect(submit([rig1], 6, 2694, '434512345678')).rejects.toThrow(/owner/i);
        await as(OWNER);
        expect((await submit([rig1], 6, 2694, '12345')).error).toMatch(/12-digit/);
        expect((await submit([], 6, 2694, '434512345678')).error).toMatch(/rigs/);
        expect((await submit(['00000000-0000-4000-8000-00000000ffff'], 6, 2694, '434512345678')).error).toMatch(/not in your business/);
    });
    it('owner sends once per UTR; sees it pending', async () => {
        await as(OWNER);
        const r = await submit([rig1, rig2], 6, 2694, '4345 1234 5678');
        expect(r.ok).toBe(true);
        expect((await submit([rig1], 1, 499, '434512345678')).error).toMatch(/already sent/);
        const mine = (await one('select public.drillrig_my_payments($1) as r', [company])).r;
        expect(mine[0]).toMatchObject({ status: 'pending', months: 6, amount: 2694, utr: '434512345678' });
    });
    it('non-admins cannot list or confirm', async () => {
        await as(OWNER);
        await expect(db.query("select public.drillrig_admin_payments('pending')")).rejects.toThrow(/admin/);
        await expect(db.query('select public.drillrig_admin_confirm_payment(1, true)')).rejects.toThrow(/admin/);
    });
    it('admin confirms: both rigs paid 6 months after the later of trial end / paid till; decided once', async () => {
        await as(OFFICE2);
        const list = (await one("select public.drillrig_admin_payments('pending') as r")).r;
        expect(list).toHaveLength(1);
        expect(list[0].company_name).toBe('Co');
        expect(list[0].rigs.map((g) => g.name).sort()).toEqual(['Rig 1', 'Rig 2']);
        const before = (await db.query('select id, greatest(now(), trial_ends_at, coalesce(paid_until, trial_ends_at)) as base from drillrig.rig where company_id = $1', [company])).rows;
        const r = (await one('select public.drillrig_admin_confirm_payment($1, true, $2) as r', [list[0].id, 'UTR seen in GPay'])).r;
        expect(r).toEqual({ ok: true, rigs: 2 });
        for (const b of before) {
            const g = await one("select paid_until, ($2::timestamptz + interval '6 months') as want from drillrig.rig where id = $1", [b.id, b.base]);
            expect(Math.abs(new Date(g.paid_until) - new Date(g.want))).toBeLessThan(60000);
        }
        await expect(db.query('select public.drillrig_admin_confirm_payment($1, false)', [list[0].id])).rejects.toThrow(/already confirmed/);
        const log = await one("select count(*)::int as n from drillrig.admin_log where action = 'payment_ok'");
        expect(log.n).toBe(1);
    });
    it('rejected UTR can be sent again', async () => {
        await as(OWNER);
        const r = await submit([rig1], 1, 499, '999988887777');
        await as(OFFICE2);
        await db.query('select public.drillrig_admin_confirm_payment($1, false, $2)', [r.id, 'not found']);
        await as(OWNER);
        expect((await submit([rig1], 1, 499, '999988887777')).ok).toBe(true);
        const mine = (await one('select public.drillrig_my_payments($1) as r', [company])).r;
        expect(mine.map((x) => x.status)).toContain('rejected');
    });
});
