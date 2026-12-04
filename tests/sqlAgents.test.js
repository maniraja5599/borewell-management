// Migration 0022 on real Postgres (PGlite): agents / brokers (company-wide records) — owners and
// managers, office staff only with the "agents" tick; only the owner deletes; payments merge on sync.
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { indexLocal, planPush, planPull, applyToLocal, LIST_KINDS } from '../src/cloud/syncPlan.js';
import { cleanPulledRows, filterPushable } from '../src/cloud/sync.js';
import { mergeBillPayments } from '../src/cloud/syncPlan.js';

const sql = (f) => readFileSync(new URL(`../supabase/drillrig/${f}`, import.meta.url), 'utf8');
const OWNER = '00000000-0000-4000-8000-0000000000d1';
const MANAGER = '00000000-0000-4000-8000-0000000000d2';
const MANAGER2 = '00000000-0000-4000-8000-0000000000d3';
const OFFICE = '00000000-0000-4000-8000-0000000000d4';
const OFFICE2 = '00000000-0000-4000-8000-0000000000d5';

let db;
let company;
let rig1;
let rig2;
const as = (uid) => db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [uid]);
const one = async (q, p) => (await db.query(q, p)).rows[0];
const push = (rows) => one(`select public.drillrig_push($1, $2::jsonb) as r`, [company, JSON.stringify(rows)]).then((x) => x.r);
const pull = async (kind = 'agent') => (await db.query(`select * from public.drillrig_pull($1, 0, 1000)`, [company])).rows.filter((r) => r.kind === kind);
const ids = async () => (await pull()).map((r) => r.id).sort();
const reasons = (r) => r.rejected.map((x) => `${x.id}:${x.reason}`);
const agent = (id, name = 'Selvaraj', payments = []) => ({ kind: 'agent', id, data: { id, name, place: 'Dharapuram', rule: { type: 'perft', drill: 5, casing7: 20, casing10: 50, fixed: 0 }, payments } });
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
        insert into auth.users (id, email) values ('${OWNER}', 'o@x.com'), ('${MANAGER}', 'm@x.com'), ('${MANAGER2}', 'm2@x.com'),
            ('${OFFICE}', 'f@x.com'), ('${OFFICE2}', 'g@x.com');
    `);
    const files = ['0001_drillrig_sync.sql', '0002_soft_delete_and_size_limit.sql', '0003_rigs_roles_subscription.sql', '0004_activity_log.sql',
        '0005_pipe_stock.sql', '0006_pull_with_server_time.sql', '0007_admin_console.sql', '0008_admin_business_data.sql',
        '0009_admin_business_profile.sql', '0010_phone_and_invite_links.sql', '0011_invite_accept_reject.sql', '0012_phone_lookup.sql',
        '0013_has_company.sql', '0014_office_workers_tools.sql', '0015_storage_limits.sql', '0016_expenses_cash.sql', '0017_attendance.sql', '0022_agents.sql'];
    for (const f of files) await db.exec(sql(f));
    await db.exec(sql('0022_agents.sql')); // safe to run again
    await as(OWNER);
    const me = await one(`select * from public.drillrig_my_company(p_name => 'Co', p_prefix => 'SM', p_company => null)`);
    company = me.company_id;
    rig1 = me.rigs[0].id;
    rig2 = (await one(`select public.drillrig_save_rig($1, null, 'Rig 2', 'R2') as r`, [company])).r.id;
    await join(MANAGER, `select public.drillrig_invite($1, 'm@x.com', 'manager', array[$2::uuid])`, [company, rig1]);
    await join(MANAGER2, `select public.drillrig_invite($1, 'm2@x.com', 'manager', array[$2::uuid])`, [company, rig2]);
    await join(OFFICE, `select public.drillrig_invite($1, 'f@x.com', 'office', null, '{"workers":true}'::jsonb)`, [company]);
    await join(OFFICE2, `select public.drillrig_invite($1, 'g@x.com', 'office', null, '{"reports":true,"agents":true}'::jsonb)`, [company]);
}, 90000);

describe('0022 agents', () => {
    it('capabilities list agents; the "agents" tick is kept for office staff', async () => {
        await as(OWNER);
        expect((await one(`select public.drillrig_capabilities() as c`)).c).toEqual(expect.arrayContaining(['attendance', 'agents']));
        expect((await one(`select drillrig.clean_perms('{"agents":true,"x":true}'::jsonb) as p`)).p).toEqual({ agents: true });
    });

    it('owner and managers add agents (no rig needed); everyone allowed sees them', async () => {
        await as(OWNER);
        expect(reasons(await push([agent('agt_a', 'Selvaraj')]))).toEqual([]);
        await as(MANAGER2);
        expect(reasons(await push([agent('agt_b', 'Kumar Pumps')]))).toEqual([]);
        await as(MANAGER);
        expect(await ids()).toEqual(['agt_a', 'agt_b']);
    });

    it('office staff need the "agents" tick to see or change agents', async () => {
        await as(OFFICE); // workers only
        expect(await ids()).toEqual([]);
        expect(reasons(await push([agent('agt_c')]))).toEqual(['agt_c:role']);
        await as(OFFICE2); // reports + agents
        expect(await ids()).toEqual(['agt_a', 'agt_b']);
        expect(reasons(await push([agent('agt_c', 'Ramesh')]))).toEqual([]);
    });

    it('only the owner deletes an agent', async () => {
        await as(MANAGER);
        expect(reasons(await push([{ kind: 'agent', id: 'agt_c', deleted: true }]))).toEqual(['agt_c:role']);
        await as(OWNER);
        expect(reasons(await push([{ kind: 'agent', id: 'agt_c', deleted: true }]))).toEqual([]);
        expect((await pull()).find((r) => r.id === 'agt_c').deleted).toBe(true);
    });

    it('money given on two phones at once is kept from both (payments merge)', async () => {
        const p1 = { id: 'ap1', kind: 'advance', amount: 5000, date: '2026-12-01' };
        const p2 = { id: 'ap2', kind: 'paid', amount: 3000, date: '2026-12-02' };
        const mine = agent('agt_a', 'Selvaraj', [p1]).data;
        const theirs = agent('agt_a', 'Selvaraj', [p2]).data;
        expect(mergeBillPayments(mine, theirs).payments.map((p) => p.id)).toEqual(['ap1', 'ap2']);
    });

    it('bills keep working: a bill with an agent block is stored as before', async () => {
        await as(MANAGER);
        const bill = { kind: 'bill', id: 'b1', data: { id: 'b1', billNo: 'SM-101', custName: 'Murugesan', rigId: rig1, snapshot: { docType: 'INVOICE', grandTotal: 71400 },
            agent: { id: 'agt_a', name: 'Selvaraj', mode: 'agentNet', commission: 3400 },
            payments: [{ id: 'agc_b1', amount: 3400, mode: 'Via agent', agentCommission: true }] } };
        expect(reasons(await push([bill]))).toEqual([]);
        const row = (await pull('bill')).find((r) => r.id === 'b1');
        expect(row.data.agent).toMatchObject({ id: 'agt_a', commission: 3400 });
    });
});
