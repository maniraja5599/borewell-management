// Migration 0030 on real Postgres (PGlite): vehicles & machines of a rig unit — same rules as bits
// & hammers: owner everything, managers their rigs, office staff with the "stock" tick, only the
// owner deletes; one charge per rig (nothing about vehicles touches the price).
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
const pull = async () => (await db.query(`select * from public.drillrig_pull($1, 0, 1000)`, [company])).rows.filter((r) => r.kind === 'vehicle');
const ids = async () => (await pull()).filter((r) => !r.deleted).map((r) => r.id).sort();
const reasons = (r) => r.rejected.map((x) => `${x.id}:${x.reason}`);
const veh = (id, rigId, extra = {}) => ({ kind: 'vehicle', id, data: { id, rigId, type: 'support', name: 'Support lorry', number: 'TN 45 CD 5678', km: { now: 114800, on: '2026-12-11' }, ...extra } });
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
        '0021_validity_coupons_referrals.sql', '0022_agents.sql', '0023_subscription_lock.sql', '0030_vehicles.sql'];
    for (const f of files) await db.exec(sql(f));
    await db.exec(sql('0030_vehicles.sql')); // safe to run again
    await as(OWNER);
    const me = await one(`select * from public.drillrig_my_company(p_name => 'Co', p_prefix => 'VH', p_company => null)`);
    company = me.company_id;
    rig1 = me.rigs[0].id;
    rig2 = (await one(`select public.drillrig_save_rig($1, null, 'Rig 2', 'R2') as r`, [company])).r.id;
    await join(MANAGER, `select public.drillrig_invite($1, 'm@x.com', 'manager', array[$2::uuid])`, [company, rig1]);
    await join(OFFICE, `select public.drillrig_invite($1, 'f@x.com', 'office', null, '{"workers":true}'::jsonb)`, [company]);
    await join(OFFICE2, `select public.drillrig_invite($1, 'g@x.com', 'office', null, '{"stock":true}'::jsonb)`, [company]);
}, 90000);

describe('0030 vehicles', () => {
    it('capabilities list vehicles (agents and the rest stay)', async () => {
        await as(OWNER);
        expect((await one(`select public.drillrig_capabilities() as c`)).c).toEqual(expect.arrayContaining(['tools', 'agents', 'vehicles']));
    });

    it('owner adds vehicles on any rig, with the set-up record', async () => {
        await as(OWNER);
        expect(reasons(await push([veh('veh_a', rig1), veh('veh_b', rig2, { type: 'bike', number: '' }),
            { kind: 'vehicle', id: `unit_${rig1}`, data: { id: `unit_${rig1}`, rigId: rig1, unit: true, answers: { support: 'yes' } } }]))).toEqual([]);
        expect(await ids()).toEqual(['unit_' + rig1, 'veh_a', 'veh_b'].sort());
    });

    it('a manager sees and changes only his rig', async () => {
        await as(MANAGER);
        expect(await ids()).toEqual(['unit_' + rig1, 'veh_a'].sort());
        expect(reasons(await push([veh('veh_c', rig1, { type: 'compressor', hrs: { now: 4820 } })]))).toEqual([]);
        expect(reasons(await push([veh('veh_d', rig2)]))).toEqual(['veh_d:rig']);
    });

    it('office staff need the "stock" tick', async () => {
        await as(OFFICE);
        expect(await ids()).toEqual([]);
        expect(reasons(await push([veh('veh_e', rig1)]))).toEqual(['veh_e:role']);
        await as(OFFICE2);
        expect((await ids()).length).toBe(4);
    });

    it('only the owner deletes', async () => {
        await as(MANAGER);
        expect(reasons(await push([{ kind: 'vehicle', id: 'veh_c', deleted: true }]))).toEqual(['veh_c:role']);
        await as(OWNER);
        expect(reasons(await push([{ kind: 'vehicle', id: 'veh_c', deleted: true }]))).toEqual([]);
        expect(await ids()).not.toContain('veh_c');
    });

    it('old kinds still upload after 0030 (bill, tool, agent)', async () => {
        await as(OWNER);
        expect(reasons(await push([
            { kind: 'bill', id: 'b1', data: { id: 'b1', billNo: 'VH-1', rigId: rig1, snapshot: { grandTotal: 1000 } } },
            { kind: 'tool', id: 't1', data: { id: 't1', tool: 'bit', rigId: rig1 } },
            { kind: 'agent', id: 'a1', data: { id: 'a1', name: 'Selvaraj' } }
        ]))).toEqual([]);
    });
});
