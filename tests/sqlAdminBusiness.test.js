// Admin: one business in full (supabase/drillrig/0043) on real Postgres (PGlite). The server's hours, new feet
// and speed must match the app's own maths (workMath.js).
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { boreSpeed, avgSpeed } from '../src/features/work/workMath.js';

const dir = new URL('../supabase/drillrig/', import.meta.url);
const id = (n) => `00000000-0000-4000-8000-0000000000c${n}`;
const [ADM, OWN, OTHER] = [1, 2, 3].map(id);
let db; let co; let r1; let r2; let otherCo;
const rows = async (s, p) => (await db.query(s, p)).rows;
const as = (u) => db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [u]);
const rpc = async (n, a = '', p = []) => Object.values((await rows(`select public.${n}(${a}) r`, p))[0])[0];
const today = new Date(Date.now() + 5.5 * 36e5).toISOString().slice(0, 10);
const month = today.slice(0, 7);
const snap = (depth, total, x = {}) => ({ docType: 'INVOICE', totalDepth: depth, grandTotal: total, drillingType: 'new', ...x });
const BILLS = [
    { id: 'b1', rig: 1, billNo: 'A-1', custName: 'Ravi', custPhone: '9000000001', snapshot: snap(600, 60000), payments: [{ amount: 20000 }],
        work: { v: 1, operatorId: 'w1', helperIds: ['w2'], compStart: 100, compEnd: 106.5, hammerId: 't1', bits: [{ toolId: 't2', mm: 164.5, atFt: null }] } },
    { id: 'b2', rig: 1, billNo: 'A-2', custName: 'Kumar', custPhone: '9000000002', snapshot: snap(700, 30000, { drillingType: 'repair', oldBoreDepth: 500 }), payments: [],
        work: { v: 1, operatorId: 'w1', compStart: 106.5, compEnd: 110.5, bits: [] } },
    { id: 'b3', rig: 2, billNo: 'B-1', custName: 'Mani 50%', custPhone: '9000000003', snapshot: snap(300, 25000), payments: [{ amount: 25000 }] },
    { id: 'b4', rig: 2, billNo: 'B-2', billDate: '2026-01-15', custName: 'Old', snapshot: snap(200, 15000), work: { v: 1, operatorId: 'gone', compStart: null, compEnd: 20, bits: [] } },
    { id: 'q1', rig: 1, billNo: 'Q-1', custName: 'Quote', snapshot: snap(900, 99999, { docType: 'QUOTATION' }) }
];

beforeAll(async () => {
    db = new PGlite();
    await db.exec(`
        create role anon; create role authenticated; create role service_role; create schema auth;
        create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz default now(), raw_user_meta_data jsonb default '{}', created_at timestamptz default now(), last_sign_in_at timestamptz);
        create table auth.sessions (id uuid primary key default gen_random_uuid(), user_id uuid, created_at timestamptz default now(), updated_at timestamptz default now(), refreshed_at timestamp, user_agent text);
        create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
        create schema net; create function net.http_post(url text, headers jsonb, body jsonb, timeout_milliseconds int) returns bigint language sql as $$ select 1::bigint $$;`);
    for (const [i, u] of [ADM, OWN, OTHER].entries()) await db.query(`insert into auth.users (id, email) values ($1, $2)`, [u, `u${i}@x.com`]);
    for (const f of readdirSync(dir).filter((x) => /^00\d\d_.*\.sql$/.test(x) && !/^(0002|0036)/.test(x)).sort()) await db.exec(readFileSync(new URL(f, dir), 'utf8'));
    for (const f of ['0043_admin_business_details.sql', '0060_admin_bill_look.sql', '0091_admin_work_two_operators.sql']) await db.exec(readFileSync(new URL(f, dir), 'utf8')); // safe to run again
    await db.query(`insert into drillrig.admin (user_id) values ($1)`, [ADM]);
    await as(OTHER);
    otherCo = (await rows(`select * from public.drillrig_my_company('Other', 'OT')`))[0].company_id;
    await rpc('drillrig_push', '$1,$2::jsonb', [otherCo, JSON.stringify([{ kind: 'bill', id: 'x1', data: { id: 'x1', billNo: 'X', snapshot: snap(999, 99) } }, { kind: 'worker', id: 'gone', data: { id: 'gone', name: 'Not yours' } }])]);
    await as(OWN);
    const me = (await rows(`select * from public.drillrig_my_company('Sri', 'AA')`))[0];
    co = me.company_id; r1 = me.rigs[0].id;
    r2 = (await rpc('drillrig_save_rig', `$1, null, 'Rig 2', 'BB'`, [co])).id;
    const rig = { 1: r1, 2: r2 };
    const res = await rpc('drillrig_push', '$1,$2::jsonb', [co, JSON.stringify([
        { kind: 'setting', id: 'brand', data: { companyName: 'Sri Borewells', phones: '9000000000', logoDataUrl: 'data:x' + 'y'.repeat(400000), upiId: 'secret@upi', billLook: 'book', billColor: 'red' } },
        { kind: 'worker', id: 'w1', rig_id: r1, data: { id: 'w1', name: 'Murugan', type: 'operator', salary: 30000, rigId: r1 } },
        { kind: 'worker', id: 'w2', rig_id: r1, data: { id: 'w2', name: 'Selvam', type: 'helper', status: 'left', rigId: r1 } },
        { kind: 'tool', id: 't1', rig_id: r1, data: { id: 't1', tool: 'hammer', size: '6.5', brand: 'Mission', price: 90000 } },
        { kind: 'tool', id: 't2', rig_id: r1, data: { id: 't2', tool: 'bit', code: 'KB-7' } },
        ...BILLS.map(({ rig: r, ...b }) => ({ kind: 'bill', id: b.id, rig_id: rig[r], data: { billDate: today, createdAt: `${b.billDate || today}T06:00:00Z`, rigId: rig[r], ...b } }))])]);
    expect(res.rejected || []).toEqual([]);
    await db.query(`update auth.users set raw_user_meta_data = '{"full_name":"Anand"}' where id = $1`, [OWN]);
}, 120000);

describe('0043 admin: one business in full', () => {
    it('nobody but the admin; anon has no right at all', async () => {
        await as(OWN);
        for (const [n, a, p] of [['drillrig_admin_rig_stats', '$1', [co]], ['drillrig_admin_bill_full', `$1, 'b1'`, [co]], ['drillrig_admin_work', '$1', [co]], ['drillrig_admin_bills', '$1', [co]]]) await expect(rpc(n, a, p)).rejects.toThrow(/not an admin/);
        expect((await rows(`select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname in ('drillrig_admin_rig_stats','drillrig_admin_bill_full','drillrig_admin_work','drillrig_admin_bills') and has_function_privilege('anon', p.oid, 'execute')`))).toEqual([]);
        expect((await rows(`select count(*)::int n from pg_proc where proname = 'drillrig_admin_bills'`))[0].n).toBe(1); // no second copy
    });
    it('every rig: bills, feet, money, hours and speed as the app counts them; staff without wages', async () => {
        await as(ADM);
        const s = await rpc('drillrig_admin_rig_stats', '$1', [co]);
        expect(s.owner).toMatchObject({ name: 'Anand', email: 'u1@x.com' });
        expect(s.rigs.map((r) => r.name)).toEqual(['Rig 1', 'Rig 2']);
        const [a, b] = s.rigs;
        expect(a.stats).toMatchObject({ bills: 2, feet: 1300, billed: 90000, received: 20000, due: 70000, worked: 2, hours: 10.5, month_bills: 2 });
        expect(a.stats.hours).toBe(BILLS.slice(0, 2).reduce((n, x) => n + boreSpeed(x.work, x.snapshot).hours, 0));
        expect(a.stats.speed).toBe(avgSpeed(BILLS.slice(0, 2)));
        expect(a.staff).toEqual([{ name: 'Murugan', type: 'operator' }]);
        expect(b.stats).toMatchObject({ bills: 2, worked: 1, hours: 0, speed: null, month_bills: 1, month_feet: 300 });
        expect(a.months).toHaveLength(12);
        expect(a.months.at(-1)).toEqual({ month, bills: 2, feet: 1300, billed: 90000 });
        expect(s.no_rig).toBe(null);
        expect(JSON.stringify(s)).not.toMatch(/salary|30000|90000,"price/);
    });
    it('a business with no bills works too', async () => {
        const c = (await rows(`insert into drillrig.company (name, created_by) values ('Empty', $1) returning id`, [OTHER]))[0].id;
        const s = await rpc('drillrig_admin_rig_stats', '$1', [c]);
        expect([s.rigs, s.no_rig]).toEqual([[], null]);
        expect(await rpc('drillrig_admin_work', '$1', [c])).toMatchObject({ bills: 0, total: 0, rows: [], operators: [], speed: null });
        await expect(rpc('drillrig_admin_rig_stats', '$1', [id(9)])).rejects.toThrow(/not found/);
    });
    it('bills: the old five-value call still works; rig and month filters; % and _ are plain letters', async () => {
        const list = async (o) => (await rpc('drillrig_admin_bills', 'p_company => $1, p_search => $2, p_status => $3, p_rig => $4, p_month => $5', [co, o.q || null, o.st || 'all', o.rig || null, o.month || null]));
        expect((await rpc('drillrig_admin_bills', `p_company => $1, p_search => null, p_status => 'all', p_limit => 50, p_offset => 0`, [co])).total).toBe(4);
        expect((await list({ rig: r1 })).rows.map((x) => x.bill_no).sort()).toEqual(['A-1', 'A-2']);
        expect((await list({ rig: r2, month: '2026-01' })).rows.map((x) => [x.bill_no, x.work])).toEqual([['B-2', true]]);
        expect((await list({ rig: 'none' })).total).toBe(0);
        expect((await list({ q: '%' })).rows.map((x) => x.bill_no)).toEqual(['B-1']);
        expect((await list({ q: '_' })).total).toBe(0);
        expect((await list({ q: '90000 00002' })).rows.map((x) => x.bill_no)).toEqual(['A-2']);
        expect((await list({ st: 'quote', rig: r1 })).total).toBe(1);
    });
    it('one bill in full: rig, maker, names, company; no UPI, no wages, a too big logo left out', async () => {
        const f = await rpc('drillrig_admin_bill_full', `$1, 'b1'`, [co]);
        expect(f).toMatchObject({ rig: 'Rig 1', made_by: 'u1@x.com', total: 60000, paid: 20000, due: 40000, day: today, deleted: false, company: 'Sri' });
        expect(f.names).toEqual({ workers: { w1: 'Murugan', w2: 'Selvam' }, tools: { t1: { tool: 'hammer', size: '6.5', code: null, brand: 'Mission' }, t2: { tool: 'bit', size: null, code: 'KB-7', brand: null } } });
        expect(f.brand).toEqual({ companyName: 'Sri Borewells', phones: '9000000000', billLook: 'book', billColor: 'red' }); // the look since 0060
        expect((await rpc('drillrig_admin_bill_full', `$1, 'b3'`, [co])).names).toEqual({ workers: {}, tools: {} });
        await expect(rpc('drillrig_admin_bill_full', `$1, 'x1'`, [co])).rejects.toThrow(/bill not found/); // another business's bill
    });
    it('work log: only bores with work details, totals, operators; a removed person never borrows a name', async () => {
        const w = await rpc('drillrig_admin_work', '$1', [co]);
        expect(w).toMatchObject({ bills: 4, total: 3, feet: 1000, hours: 10.5, speed: 76 });
        expect(w.rows.map((x) => x.bill_no).sort()).toEqual(['A-1', 'A-2', 'B-2']);
        expect(w.operators).toEqual([{ name: 'Murugan', bores: 2, feet: 800, hours: 10.5 }, { name: 'Removed person', bores: 1, feet: 200, hours: 0 }]);
        expect(w.names.workers).toEqual({ w1: 'Murugan', w2: 'Selvam' });
        expect((await rpc('drillrig_admin_work', '$1, $2, null, 1, 1', [co, r1])).rows).toHaveLength(1);
        expect(await rpc('drillrig_admin_work', `$1, null, '2026-01'`, [co])).toMatchObject({ bills: 1, total: 1 });
    });
    it('0091: a bore of two operators is shared, half of its feet and hours each; the same person twice counts once', async () => {
        const two = async (id) => { await db.query(`update drillrig.record set data = jsonb_set(data, '{work,operator2Id}', to_jsonb($3::text)) where company_id = $1 and kind = 'bill' and id = $2`, [co, 'b1', id]); await as(ADM); return (await rpc('drillrig_admin_work', '$1', [co])).operators; };
        const one = await two(''); const all = one.reduce((s, o) => s + o.feet, 0);
        const l = await two('w2'); const b1 = l.find((o) => o.name === 'Selvam');
        expect(b1.bores).toBe(1); expect(l.reduce((s, o) => s + o.feet, 0)).toBe(all); expect(l.find((o) => o.name === 'Murugan')).toMatchObject({ bores: 2 });
        expect(one.find((o) => o.name === 'Murugan').feet - l.find((o) => o.name === 'Murugan').feet).toBe(b1.feet); expect(b1.feet).toBeGreaterThan(0);
        expect(await two('w1')).toEqual(one); await two('');
    });
    it('every opening is in the admin log', async () => {
        const a = (await rows(`select distinct action from drillrig.admin_log where company_id = $1 order by 1`, [co])).map((x) => x.action);
        expect(a).toEqual(['view_bill', 'view_bills', 'view_rigs', 'view_work']);
    });
});
