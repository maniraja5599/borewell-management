// The owner hears when staff spend money (supabase/drillrig/0074) on real Postgres (PGlite).
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const dir = new URL('../supabase/drillrig/', import.meta.url);
const [OWN, MGR, PAR] = [1, 2, 3].map((n) => `00000000-0000-4000-8000-0000000d000${n}`);
let db; let co; let rig;
const rows = async (s, p) => (await db.query(s, p)).rows;
const as = (u) => db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [u || '']);
const save = async (u, kinds, from) => { await as(u); return (await rows(`select public.drillrig_push_save($1,$2,$3,$4,8,$5::text[]${from === undefined ? '' : ',$6'}) r`, [co, `https://fcm.googleapis.com/fcm/send/${u.slice(-4)}`, 'B'.repeat(80), 'C'.repeat(20), kinds, ...(from === undefined ? [] : [from])]))[0].r; };
const put = async (u, id, data, more = {}) => { await as(u); return (await rows('select public.drillrig_push($1,$2::jsonb) r', [co, JSON.stringify([{ kind: 'cash', id, data: { id, rigId: rig, type: 'expense', category: 'spares', categoryLabel: 'Spares', paidBy: 'cash', holderId: u, date: '2026-12-26', createdAt: new Date().toISOString(), ...data }, ...more }])]))[0].r.rejected; };
const queue = () => rows(`select data, not_to from drillrig.alert_queue where kind = 'spent' order by id`);
const from = async () => (await rows('select kinds, spent_from from drillrig.push_sub where user_id = $1', [OWN]))[0];

beforeAll(async () => {
    db = new PGlite();
    await db.exec(`
        create role anon; create role authenticated; create role service_role; create schema auth;
        create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz default now(), raw_user_meta_data jsonb default '{}', created_at timestamptz default now(), last_sign_in_at timestamptz default now());
        create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;`);
    const files = readdirSync(dir).filter((x) => /^00\d\d_.*\.sql$/.test(x) && !/^(0002|0036)/.test(x)).sort();
    const sql = (f) => readFileSync(new URL(f, dir), 'utf8');
    for (const f of files.filter((x) => x < '0074')) await db.exec(sql(f));
    for (const u of [OWN, MGR, PAR]) await db.query('insert into auth.users (id, email) values ($1, $2)', [u, `${u.slice(-3)}@z.com`]);
    await as(OWN);
    const c = (await rows(`select * from public.drillrig_my_company('Co A', 'A')`))[0]; co = c.company_id; rig = c.rigs[0].id;
    await db.query(`insert into drillrig.member (company_id, user_id, role, perms, display_name) values ($1, $2, 'manager', '{"expenses":true}', 'Kumar'), ($1, $3, 'owner', '{}', 'Ravi')`, [co, MGR, PAR]);
    await db.query(`insert into drillrig.member_rig (company_id, user_id, rig_id) values ($1, $2, $3)`, [co, MGR, rig]);
    await save(OWN, ['bill', 'paid']); await save(PAR, ['papers']);
    await db.exec(sql('0074_spend_alert.sql')); await db.exec(sql('0074_spend_alert.sql')); // safe to run again
}, 120000);
beforeEach(async () => { await db.exec('delete from drillrig.alert_queue'); await save(OWN, ['bill', 'spent'], 5000); });

describe('0074 the switch and its amount', () => {
    it('an owner who gets new bills got it by itself, from 5,000; a phone without new bills did not', async () => {
        await db.exec(`update drillrig.push_sub set kinds = array['bill'], spent_from = default`);
        await db.query(`update drillrig.push_sub set kinds = array['papers'] where user_id = $1`, [PAR]);
        await db.exec(readFileSync(new URL('0074_spend_alert.sql', dir), 'utf8'));
        expect(await from()).toEqual({ kinds: ['bill', 'spent'], spent_from: 5000 });
        expect((await rows('select kinds from drillrig.push_sub where user_id = $1', [PAR]))[0].kinds).toEqual(['papers']);
    });
    it('an old app without the amount keeps it; a wrong amount is brought in range; one function only', async () => {
        await save(OWN, ['bill', 'spent'], 3000); await save(OWN, ['bill', 'spent']);
        expect((await from()).spent_from).toBe(3000);
        await save(OWN, ['spent'], -5); expect((await from()).spent_from).toBe(0);
        await save(OWN, ['spent'], 2000000000); expect((await from()).spent_from).toBe(10000000);
        expect(await rows(`select has_function_privilege('anon', oid, 'execute') a, has_function_privilege('authenticated', oid, 'execute') b from pg_proc where proname = 'drillrig_push_save'`)).toEqual([{ a: false, b: true }]);
        expect(await rows(`select 1 from pg_proc where proname in ('spent_amount', 'alert_cash_change') and has_function_privilege('authenticated', oid, 'execute')`)).toEqual([]);
    });
});

describe('0074 what is told', () => {
    it('from the amount on, with who, rig, what; below it nothing', async () => {
        expect(await put(MGR, 'c1', { amount: 4999 })).toEqual([]);
        expect(await queue()).toEqual([]);
        expect(await put(MGR, 'c2', { amount: 5000, note: 'Hose pipe' })).toEqual([]);
        const q = await queue();
        expect(q).toHaveLength(1); expect(q[0].not_to).toBe(MGR);
        expect(q[0].data).toMatchObject({ id: 'c2', by: 'Kumar', amount: 5000, type: 'expense', label: 'Spares', how: 'cash', note: 'Hose pipe', date: '2026-12-26' });
        expect(q[0].data.rig).toBeTruthy(); expect(q[0].data.was).toBeUndefined();
    });
    it('diesel, also pay later; advance; not cash received or handed over', async () => {
        await put(MGR, 'd1', { type: 'diesel', amount: 18500, litres: 200 }); await put(MGR, 'd2', { type: 'diesel', amount: 0, payLater: true, dueAmount: 9000, litres: 100, paidBy: null });
        await put(MGR, 'd3', { type: 'advance', amount: 6000, workerId: 'w1', workerName: 'Mani' });
        for (const [id, type] of [['d4', 'in'], ['d5', 'handover'], ['d6', 'move']]) await put(MGR, id, { type, amount: 90000 });
        expect((await queue()).map((x) => [x.data.type, x.data.amount, x.data.how])).toEqual([['diesel', 18500, 'cash'], ['diesel', 9000, 'later'], ['advance', 6000, 'cash']]);
    });
    it('the owner is not told of the own entry, the other owner is', async () => {
        await put(OWN, 'o1', { amount: 9000 }); expect(await queue()).toEqual([]);
        await save(PAR, ['spent'], 0); await put(OWN, 'o2', { amount: 10 });
        expect((await queue()).map((x) => x.data.amount)).toEqual([10]);
        await save(PAR, []);
    });
    it('made bigger later: told with the old amount; smaller, same or another note: not', async () => {
        await put(MGR, 'e1', { amount: 100 });
        const at = async () => (await rows(`select updated_at from drillrig.record where id = 'e1'`))[0].updated_at;
        await put(MGR, 'e1', { amount: 50000 }, { base: await at() });
        await put(MGR, 'e1', { amount: 50000, note: 'x' }, { base: await at() });
        await put(MGR, 'e1', { amount: 7000 }, { base: await at() });
        expect((await queue()).map((x) => [x.data.was, x.data.amount])).toEqual([[100, 50000]]);
    });
    it('switched off, an old entry of a new phone, a bad number: nothing, and the entry is saved', async () => {
        await put(MGR, 'f1', { amount: 9000, createdAt: '2026-01-01T00:00:00Z' }); await put(MGR, 'f2', { amount: 'abc' }); await put(MGR, 'f3', { amount: 9000, createdAt: 'never' });
        await save(OWN, ['bill'], 0); await put(MGR, 'f4', { amount: 9000 });
        expect(await queue()).toEqual([]);
        expect((await rows(`select count(*)::int n from drillrig.record where id in ('f1','f2','f3','f4')`))[0].n).toBe(4);
    });
});
