// Migration 0068 on real Postgres (PGlite), on top of every migration before it: bookings.
// Who may save and see a booking, the rules for its advances, the log without phone and money, and the day's "got".
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const sql = (f) => readFileSync(new URL(`../supabase/drillrig/${f}`, import.meta.url), 'utf8');
const [OWNER, MANAGER, OFFICE, OFFICE2, VIEWER] = [1, 2, 3, 4, 5].map((n) => `00000000-0000-4000-8000-0000000000f${n}`);

let db;
let company;
let rig1;
let rig2;
const as = (uid) => db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [uid]);
const one = async (q, p) => (await db.query(q, p)).rows[0];
const push = (rows) => one(`select public.drillrig_push($1, $2::jsonb) as r`, [company, JSON.stringify(rows)]).then((x) => x.r);
const pull = async () => (await db.query(`select * from public.drillrig_pull($1, 0, 1000)`, [company])).rows.filter((r) => r.kind === 'booking');
const ids = async () => (await pull()).filter((r) => !r.deleted).map((r) => r.id).sort();
const reasons = (r) => r.rejected.map((x) => `${x.id}:${x.reason}`);
const adv = (id, amount, date = '2026-12-25', by = OWNER) => ({ id, amount, date, mode: 'Cash', isAdvance: true, createdAt: `${date}T05:00:00.000Z`, by: { id: by, name: 'X' } });
const booking = (id, extra = {}) => ({ kind: 'booking', id, data: { id, name: 'Kumar', phone: '+919876543210', village: 'Attur', date: '2026-12-28', status: 'open', payments: [], ...extra } });
const got = async (day = '2026-12-25') => Number((await one(`select drillrig.company_today($1, $2::date) as r`, [company, day])).r.got);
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
        insert into auth.users (id, email) values ('${OWNER}', 'o@x.com'), ('${MANAGER}', 'm@x.com'), ('${OFFICE}', 'f@x.com'), ('${OFFICE2}', 'g@x.com'), ('${VIEWER}', 'v@x.com');
    `);
    const files = readdirSync(new URL('../supabase/drillrig/', import.meta.url)).filter((f) => /^00\d\d_.*\.sql$/.test(f) && f !== '0002_soft_delete_and_size_limit.sql').sort();
    for (const f of files) await db.exec(sql(f));
    await db.exec(sql('0068_bookings.sql')); // safe to run again
    await as(OWNER);
    const me = await one(`select * from public.drillrig_my_company(p_name => 'Co', p_prefix => 'AS', p_company => null)`);
    company = me.company_id;
    rig1 = me.rigs[0].id;
    rig2 = (await one(`select public.drillrig_save_rig($1, null, 'Rig 2', 'R2') as r`, [company])).r.id;
    await join(MANAGER, `select public.drillrig_invite($1, 'm@x.com', 'manager', array[$2::uuid])`, [company, rig1]);
    await join(OFFICE, `select public.drillrig_invite($1, 'f@x.com', 'office', null, '{"workers":true}'::jsonb)`, [company]);
    await join(OFFICE2, `select public.drillrig_invite($1, 'g@x.com', 'office', null, '{"bills":true}'::jsonb)`, [company]);
    await join(VIEWER, `select public.drillrig_invite($1, 'v@x.com', 'viewer', array[$2::uuid], '{"bills":true}'::jsonb)`, [company, rig1]);
}, 90000);

describe('0068 bookings', () => {
    it('capabilities: bookings is new, nothing older is lost', async () => {
        await as(OWNER);
        expect((await one(`select public.drillrig_capabilities() as c`)).c).toEqual(expect.arrayContaining(['rigs', 'stock', 'office', 'workers', 'tools', 'cash', 'attendance', 'agents', 'vehicles', 'assets', 'approvals', 'dealers', 'bookings']));
    });
    it('each person sees the bookings of their rigs; one without a rig is for the owner and the office', async () => {
        await as(OWNER);
        expect(reasons(await push([booking('b1', { rigId: rig1 }), booking('b2', { rigId: rig2 }), booking('b0')]))).toEqual([]);
        expect(await ids()).toEqual(['b0', 'b1', 'b2']);
        await as(MANAGER); expect(await ids()).toEqual(['b1']);
        await as(OFFICE); expect(await ids()).toEqual([]);
        await as(OFFICE2); expect(await ids()).toEqual(['b0', 'b1', 'b2']);
        await as(VIEWER); expect(await ids()).toEqual(['b1']);
    });
    it('a manager books without a rig, still sees it, and it gets a rig later', async () => {
        await as(MANAGER);
        expect(reasons(await push([booking('m1'), booking('m2', { rigId: rig2 }), booking('b2', { rigId: rig1 }), booking('b0', { rigId: rig1 })]))).toEqual(['m2:rig', 'b2:rig', 'b0:rig']);
        expect(await ids()).toEqual(['b1', 'm1']);
        await as(OWNER);
        expect(reasons(await push([booking('m1', { rigId: rig2 })]))).toEqual([]);
        await as(MANAGER);
        expect(await ids()).toEqual(['b1', 'm1']); // theirs, though it is on another rig now
        expect(reasons(await push([booking('m1', { rigId: rig2, village: 'Omalur' })]))).toEqual([]);
        await as(OWNER);
        expect(reasons(await push([booking('m1')]))).toEqual([]);
        expect((await pull()).find((r) => r.id === 'm1').rig_id).toBeNull();
    });
    it('office staff only with bills, a viewer never; only the owner deletes', async () => {
        await as(OFFICE); expect(reasons(await push([booking('o1')]))).toEqual(['o1:role']);
        await as(VIEWER); expect(reasons(await push([booking('v1', { rigId: rig1 })]))).toEqual(['v1:role']);
        await as(OFFICE2); expect(reasons(await push([booking('o2')]))).toEqual([]);
        for (const u of [MANAGER, OFFICE2]) { await as(u); expect(reasons(await push([{ kind: 'booking', id: 'b1', deleted: true }]))).toEqual(['b1:role']); }
        await as(OWNER); expect(reasons(await push([{ kind: 'booking', id: 'o2', deleted: true }]))).toEqual([]);
    });
    it('staff add an advance, but cannot lower or remove one the owner took, also when it is the only one', async () => {
        await as(OWNER);
        await push([booking('b1', { rigId: rig1, payments: [adv('p1', 10000, '2026-01-05')] })]);
        await as(MANAGER);
        expect(reasons(await push([booking('b1', { rigId: rig1, payments: [adv('p1', 10000, '2026-01-05'), adv('p2', 5000, '2026-12-25', MANAGER)] })]))).toEqual([]);
        expect(reasons(await push([booking('b1', { rigId: rig1, payments: [adv('p2', 5000, '2026-12-25', MANAGER)] })]))).toEqual(['b1:role']);
        await as(OWNER);
        await push([booking('b1', { rigId: rig1, payments: [adv('p1', 10000, '2026-01-05')] })]);
        await as(MANAGER);
        expect(reasons(await push([booking('b1', { rigId: rig1, payments: [adv('p1', 100, '2026-01-05')] })]))).toEqual(['b1:role']);
    });
    it('the log says who, where and which day; never the mobile number or the advance', async () => {
        await as(OWNER);
        await push([booking('lg', { payments: [adv('x1', 77777, '2026-01-01')] })]);
        const act = (await db.query(`select * from public.drillrig_activity(p_company => $1, p_limit => 100)`, [company])).rows.filter((a) => a.kind === 'booking');
        const s = JSON.stringify(act);
        expect(s).toContain('Attur');
        expect(s).not.toMatch(/9876543210|77777/);
    });
    it('the day message: an advance counts on its own day, and once only when the bill is made', async () => {
        await as(OWNER);
        const before = await got();
        await push([booking('g1', { rigId: rig1, payments: [adv('q1', 3000), adv('q2', 2000, '2026-12-24')] })]);
        expect(await got()).toBe(before + 3000);
        const bill = { kind: 'bill', id: 'h1', data: { id: 'h1', billNo: 'AS-1', rigId: rig1, billDate: '2026-12-25', custName: 'Kumar', snapshot: { docType: 'INVOICE', grandTotal: 50000, totalDepth: 500 }, payments: [adv('q1', 3000), adv('q2', 2000, '2026-12-24')] } };
        await push([bill, booking('g1', { rigId: rig1, billId: 'h1', payments: [adv('q1', 3000), adv('q2', 2000, '2026-12-24')] })]);
        expect(await got()).toBe(before + 3000);
        // given back on a cancelled booking: a minus on that day
        await push([booking('g2', { status: 'cancelled', payments: [adv('r1', 4000, '2026-12-20'), { ...adv('r2', -4000), refund: true }] })]);
        expect(await got()).toBe(before - 1000);
        // odd data never stops the message
        await push([booking('g3', { payments: 'x' }), booking('g4', { payments: [{ amount: 'abc', date: '2026-12-25' }] })]);
        expect(await got()).toBe(before - 1000);
    });
    it('older kinds keep their rules', async () => {
        await as(MANAGER);
        expect(reasons(await push([{ kind: 'nope', id: 'x', data: {} }, { kind: 'tool', id: 't1', data: { id: 't1', rigId: rig2 } }]))).toEqual(['x:invalid', 't1:rig']);
    });
});
