// Migration 0032 on real Postgres (PGlite): admin sees every rig and its vehicles, never value / loan.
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
        '0021_validity_coupons_referrals.sql', '0022_agents.sql', '0023_subscription_lock.sql', '0030_vehicles.sql', '0031_assets.sql', '0032_admin_fleet.sql'];
    for (const f of files) await db.exec(sql(f));
    await db.exec(sql('0032_admin_fleet.sql')); // safe to run again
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

const veh = (id, rigId, extra = {}) => ({ kind: 'vehicle', id, rig_id: rigId, data: { id, rigId, type: 'rig', number: 'TN45AB1234', km: { now: 62300 }, papers: [{ key: 'fc', till: '2027-01-10', history: [{ amount: 9000 }] }], ...extra } });

describe('0032 admin fleet', () => {
    it('refuses people who are not admins', async () => {
        await as(OWNER);
        await expect(db.query('select public.drillrig_admin_fleet()')).rejects.toThrow(/admin/);
    });
    it('lists every rig with its vehicles; unit markers and value / loan left out', async () => {
        await as(OWNER);
        const r = await push([veh('veh_a', rig1), veh('veh_b', rig1, { type: 'bike', number: 'TN45X1' }), { kind: 'vehicle', id: `unit_${rig1}`, rig_id: rig1, data: { id: `unit_${rig1}`, unit: true, rigId: rig1 } }, asset(rig1)]);
        expect(r.rejected).toEqual([]);
        await as(OFFICE2);
        const rows = (await one('select public.drillrig_admin_fleet() as r')).r;
        expect(rows.map((x) => x.rig_name).sort()).toEqual(['Rig 1', 'Rig 2']);
        const r1 = rows.find((x) => x.rig_id === rig1);
        expect(r1.vehicle_count).toBe(2);
        expect(r1.company_name).toBe('Co');
        expect(r1.vehicles.map((v) => v.number).sort()).toEqual(['TN45AB1234', 'TN45X1']);
        expect(r1.vehicles[0].papers[0]).toEqual({ key: 'fc', till: '2027-01-10' });
        const text = JSON.stringify(rows);
        expect(text).not.toMatch(/85000|4200000|loan|unit_|9000/);
        expect(rows.find((x) => x.rig_id === rig2).vehicle_count).toBe(0);
    });
});
