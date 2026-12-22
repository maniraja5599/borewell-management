// Migration 0045 on real Postgres (PGlite), on top of every migration before it: dealers.
// Owners and managers read and write, office staff only with "stock", only an owner deletes.
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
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
const pull = async () => (await db.query(`select * from public.drillrig_pull($1, 0, 1000)`, [company])).rows.filter((r) => r.kind === 'dealer');
const ids = async () => (await pull()).filter((r) => !r.deleted).map((r) => r.id).sort();
const reasons = (r) => r.rejected.map((x) => `${x.id}:${x.reason}`);
const dealer = (id, extra = {}) => ({ kind: 'dealer', id, data: { id, name: 'Balaji Traders', phone: '9876543210', place: 'Salem', ...extra } });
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
    const files = readdirSync(new URL('../supabase/drillrig/', import.meta.url)).filter((f) => /^00\d\d_.*\.sql$/.test(f) && f !== '0002_soft_delete_and_size_limit.sql').sort();
    for (const f of files) await db.exec(sql(f));
    await db.exec(sql('0045_dealers.sql')); // safe to run again
    await as(OWNER);
    const me = await one(`select * from public.drillrig_my_company(p_name => 'Co', p_prefix => 'AS', p_company => null)`);
    company = me.company_id;
    rig1 = me.rigs[0].id;
    rig2 = (await one(`select public.drillrig_save_rig($1, null, 'Rig 2', 'R2') as r`, [company])).r.id;
    await join(MANAGER, `select public.drillrig_invite($1, 'm@x.com', 'manager', array[$2::uuid])`, [company, rig1]);
    await join(OFFICE, `select public.drillrig_invite($1, 'f@x.com', 'office', null, '{"workers":true}'::jsonb)`, [company]);
    await join(OFFICE2, `select public.drillrig_invite($1, 'g@x.com', 'office', null, '{"stock":true}'::jsonb)`, [company]);
}, 90000);

describe('0045 dealers', () => {
    it('capabilities: dealers is new, nothing older is lost', async () => {
        await as(OWNER);
        expect((await one(`select public.drillrig_capabilities() as c`)).c).toEqual(expect.arrayContaining(['rigs', 'roles', 'activity', 'stock', 'office', 'workers', 'tools', 'cash', 'attendance', 'agents', 'vehicles', 'assets', 'approvals', 'dealers']));
    });
    it('owner and manager add; both see every dealer (no rig)', async () => {
        await as(OWNER);
        expect(reasons(await push([dealer('dlr_a')]))).toEqual([]);
        await as(MANAGER);
        expect(reasons(await push([dealer('dlr_b'), dealer('dlr_a', { place: 'Erode' })]))).toEqual([]);
        expect(await ids()).toEqual(['dlr_a', 'dlr_b']);
        await as(OWNER);
        expect(await ids()).toEqual(['dlr_a', 'dlr_b']);
        expect((await pull()).find((r) => r.id === 'dlr_a').data.place).toBe('Erode');
    });
    it('office staff: only with the stock tick', async () => {
        await as(OFFICE);
        expect(await ids()).toEqual([]);
        expect(reasons(await push([dealer('dlr_c')]))).toEqual(['dlr_c:role']);
        await as(OFFICE2);
        expect(await ids()).toEqual(['dlr_a', 'dlr_b']);
        expect(reasons(await push([dealer('dlr_c')]))).toEqual([]);
    });
    it('only the owner deletes', async () => {
        for (const u of [MANAGER, OFFICE2]) { await as(u); expect(reasons(await push([{ kind: 'dealer', id: 'dlr_b', deleted: true }]))).toEqual(['dlr_b:role']); }
        await as(OWNER);
        expect(reasons(await push([{ kind: 'dealer', id: 'dlr_b', deleted: true }]))).toEqual([]);
        expect(await ids()).toEqual(['dlr_a', 'dlr_c']);
    });
    it('the activity log names the dealer, never the old balance', async () => {
        await as(OWNER);
        await push([dealer('dlr_d', { opening: { amount: 55000 } })]);
        const act = (await db.query(`select * from public.drillrig_activity(p_company => $1, p_limit => 100)`, [company])).rows.filter((a) => a.kind === 'dealer');
        expect(act.length).toBeGreaterThan(0);
        expect(JSON.stringify(act)).toContain('Balaji Traders');
        expect(JSON.stringify(act)).not.toContain('55000');
    });
    it('the older kinds keep their rules: a manager saves cash only as themselves; an unknown kind is refused', async () => {
        await as(MANAGER);
        const cash = (id, holderId) => ({ kind: 'cash', id, data: { id, type: 'expense', amount: 10, date: '2026-12-22', rigId: rig1, holderId } });
        expect(reasons(await push([cash('c1', MANAGER), cash('c2', OWNER), { kind: 'nope', id: 'x', data: {} }]))).toEqual(['c2:not_yours', 'x:invalid']);
        expect(reasons(await push([{ kind: 'tool', id: 't1', data: { id: 't1', rigId: rig2 } }]))).toEqual(['t1:rig']);
    });
});
