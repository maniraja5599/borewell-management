// Refer and earn, My plan and the 8 PM message (supabase/drillrig/0044_refer_and_plan.sql) on real Postgres (PGlite).
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const dir = new URL('../supabase/drillrig/', import.meta.url);
const id = (n) => `00000000-0000-4000-8000-0000000001${String(n).padStart(2, '0')}`;
const BIG = id(1); // the owner with rigs
const DAY = 864e5;
let db; let big;
const as = (uid) => db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [uid]);
const one = async (q, p) => (await db.query(q, p)).rows[0];
const rpc = async (name, args = '', params = []) => Object.values(await one(`select public.${name}(${args}) as r`, params))[0];
const rigs = async (c) => (await db.query(`select id, name, greatest(trial_ends_at, coalesce(paid_until, trial_ends_at)) as till from drillrig.rig where company_id = $1 and archived_at is null order by created_at, id`, [c])).rows;
const added = async (c, before) => { const now = await rigs(c); return now.map((r) => Math.round((Date.parse(r.till) - Date.parse(before.find((x) => x.id === r.id).till)) / DAY)); };
const today = new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
const bill = (n, extra = {}) => ({ kind: 'bill', id: n, data: { id: n, billNo: n, billDate: today, createdAt: new Date().toISOString(), snapshot: { docType: 'INVOICE', grandTotal: 1000, totalDepth: 540 }, ...extra } });
const push = (c, rows) => db.query(`select public.drillrig_push($1, $2::jsonb)`, [c, JSON.stringify(rows)]);
const older = (c, n) => db.query(`update drillrig.activity set at = at - interval '1 day' where company_id = $1 and record_id = $2`, [c, n]);
let nUser = 10;
/** A new owner with a new business who used the code. */
async function friend(name, code) {
    const uid = id(nUser++);
    await db.query(`insert into auth.users (id, email) values ($1, $2)`, [uid, `${uid.slice(-3)}@x.com`]);
    await as(uid);
    const c = (await one(`select * from public.drillrig_my_company($1, 'FR')`, [name])).company_id;
    const r = code ? await rpc('drillrig_use_referral', '$1, $2', [c, code]) : null;
    return { uid, c, r, code: async () => (await as(uid), (await rpc('drillrig_my_rewards', '$1', [c])).code) };
}
async function finish(f) { await as(f.uid); await push(f.c, [bill(`${f.uid.slice(-3)}a`), bill(`${f.uid.slice(-3)}b`)]); await older(f.c, `${f.uid.slice(-3)}a`); await push(f.c, [bill(`${f.uid.slice(-3)}c`)]); }

beforeAll(async () => {
    db = new PGlite();
    await db.exec(`
        create role anon; create role authenticated; create role service_role;
        create schema auth;
        create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz default now(),
            raw_user_meta_data jsonb default '{}', created_at timestamptz default now(), last_sign_in_at timestamptz default now());
        create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
        insert into auth.users (id, email) values ('${BIG}', 'big@x.com');
    `);
    const files = readdirSync(dir).filter((f) => /^00\d\d_.*\.sql$/.test(f) && f !== '0002_soft_delete_and_size_limit.sql').sort();
    for (const f of files) await db.exec(readFileSync(new URL(f, dir), 'utf8'));
    await as(BIG);
    big = (await one(`select * from public.drillrig_my_company('Sri Murugan Borewells', 'SM')`)).company_id;
}, 120000);

describe('0044 days for one friend', () => {
    it('shared over the rigs, but more in all for more rigs', async () => {
        const v = (await db.query(`select n, drillrig.refer_days(30, n) as d from generate_series(1, 6) n`)).rows.map((x) => x.d);
        expect(v).toEqual([30, 20, 17, 15, 14, 14]);
        for (let i = 1; i < v.length; i++) expect(v[i] * (i + 1)).toBeGreaterThan(v[i - 1] * i);
    });

    it('nothing at 2 bills, nothing at 3 bills in one day, days to both on the next day, by themselves', async () => {
        await as(BIG);
        const code = (await rpc('drillrig_my_rewards', '$1', [big])).code;
        const f = await friend('Ravi Borewells', code);
        expect(f.r).toMatchObject({ ok: true, days: 15, message: 'Saved. Make 3 bills and you get 15 free days.' });
        const mine = await rigs(big); const his = await rigs(f.c);
        await push(f.c, [bill('r1'), bill('r2'), bill('q1', { snapshot: { docType: 'QUOTATION', grandTotal: 5 } }), bill('s1', { isSample: true })]);
        expect((await rpc('drillrig_my_rewards', '$1', [f.c])).referred_by).toMatchObject({ bills: 2, status: 'pending', days: 0, will_get: 15 });
        await push(f.c, [bill('r3')]);
        expect((await rpc('drillrig_my_rewards', '$1', [f.c])).referred_by).toMatchObject({ bills: 3, status: 'pending', other_day: true });
        for (const n of ['r1', 'r2', 'r3']) await older(f.c, n);
        await push(f.c, [bill('r4')]); // no page opened: the bill itself gives the days
        expect(await added(big, mine)).toEqual([30]);
        expect(await added(f.c, his)).toEqual([15]);
        await push(f.c, [bill('r5')]);
        expect(await added(big, mine)).toEqual([30]); // once only
        await as(BIG);
        const r = await rpc('drillrig_my_rewards', '$1', [big]);
        expect(r.referrals[0]).toMatchObject({ name: 'Ravi Borewells', status: 'rewarded', days: 30, bills: 3 }); // never the real count
        expect(r.events[0]).toMatchObject({ kind: 'friend', days: 30, name: 'Ravi Borewells' });
        await as(f.uid);
        expect((await rpc('drillrig_my_rewards', '$1', [f.c])).events[0]).toMatchObject({ kind: 'gift', days: 15, name: 'Sri Murugan Borewells' });
    });

    it('only rigs that made a bill count and get days; friend 3 gives double', async () => {
        await as(BIG);
        const code = (await rpc('drillrig_my_rewards', '$1', [big])).code;
        for (const n of ['Rig 2', 'Rig 3']) await rpc('drillrig_save_rig', 'p_company => $1, p_rig => null, p_name => $2, p_prefix => $3', [big, n, n === 'Rig 2' ? 'R2' : 'R3']);
        const list = await rigs(big);
        await push(big, [bill('b1', { rigId: list[0].id }), bill('b2', { rigId: list[1].id })]);
        expect((await rpc('drillrig_my_rewards', '$1', [big])).me).toMatchObject({ rigs: 2, days: 20, done: 1, next_double: false });
        let before = await rigs(big);
        await finish(await friend('Second', code));
        expect(await added(big, before)).toEqual([20, 20, 0]);
        await as(BIG);
        expect((await rpc('drillrig_my_rewards', '$1', [big])).me).toMatchObject({ done: 2, next_double: true });
        before = await rigs(big);
        await finish(await friend('Third', code));
        expect(await added(big, before)).toEqual([40, 40, 0]);
    });

    it('same mobile number, bringing each other, and the yearly limit', async () => {
        await as(BIG);
        const code = (await rpc('drillrig_my_rewards', '$1', [big])).code;
        const f = await friend('Own second', null);
        await db.query(`insert into drillrig.profile (user_id, phone) values ($1, '+919842712345'), ($2, '+919842712345') on conflict (user_id) do update set phone = excluded.phone`, [BIG, f.uid]);
        await as(f.uid);
        expect((await rpc('drillrig_use_referral', '$1, $2', [f.c, code])).error).toMatch(/own referral code/);
        const g = await friend('Fourth', code);
        const gCode = await g.code();
        await as(BIG);
        expect((await rpc('drillrig_use_referral', '$1, $2', [big, gCode])).error).toMatch(/You brought this business/);
        await db.exec(`update drillrig.reward_settings set max_rewards = 3`);
        const before = await rigs(big); const his = await rigs(g.c);
        await finish(g);
        expect(await added(big, before)).toEqual([0, 0, 0]);
        expect(await added(g.c, his)).toEqual([15]); // the friend is not punished
        await db.exec(`update drillrig.reward_settings set max_rewards = 12`);
    });

    it('a mistake in the reward never stops a bill', async () => {
        await as(BIG);
        const f = await friend('Fifth', (await rpc('drillrig_my_rewards', '$1', [big])).code);
        await db.exec(`alter function drillrig.working_rigs(uuid) rename to working_rigs_x`);
        await finish(f);
        await db.exec(`alter function drillrig.working_rigs_x(uuid) rename to working_rigs`);
        expect((await one(`select count(*)::int as n from drillrig.record where company_id = $1 and kind = 'bill'`, [f.c])).n).toBe(3);
    });

    it('others cannot look or call the inner functions', async () => {
        await as(id(10));
        await expect(rpc('drillrig_my_rewards', '$1', [big])).rejects.toThrow();
        for (const f of ['drillrig.settle_referral(bigint,boolean)', 'drillrig.today_message_tick()', 'drillrig.company_today(uuid,date)', 'drillrig.tell_owners(uuid,text,jsonb)']) {
            const r = await one(`select has_function_privilege('authenticated', '${f}', 'execute') as a, has_function_privilege('anon', '${f}', 'execute') as b`);
            expect(r).toEqual({ a: false, b: false });
        }
        expect((await one(`select has_function_privilege('anon', 'public.drillrig_my_rewards(uuid)', 'execute') as b`)).b).toBe(false);
    });
});

describe('0044 the 8 PM message', () => {
    it('counts today like Home, goes only to owners who want it, once, and not on an empty day', async () => {
        await as(BIG);
        const c = big;
        await db.query(`update drillrig.record set deleted = true where company_id = $1`, [c]);
        await push(c, [bill('t1', { payments: [{ id: 'p', amount: 20000, date: today }, { id: 'o', amount: 9, date: '2026-01-01' }] }),
            { kind: 'cash', id: 'c1', data: { id: 'c1', type: 'diesel', amount: 6000, date: today } }, { kind: 'cash', id: 'c2', data: { id: 'c2', type: 'in', amount: 777, date: today } }]);
        expect(await one(`select drillrig.company_today($1) as r`, [c])).toEqual({ r: { bores: 1, feet: 540, got: 20000, spent: 6000 } });
        const save = (n, kinds) => rpc('drillrig_push_save', '$1, $2, $3, $4, 8, $5', [c, `https://fcm.googleapis.com/fcm/send/${n}-12345678901234567890`, 'k'.repeat(40), 'a'.repeat(12), kinds]);
        expect(await save('one', ['bill', 'today'])).toEqual({ ok: true });
        await db.exec(`delete from drillrig.alert_queue`);
        expect((await one(`select drillrig.today_message_tick() as n`)).n).toBe(1);
        expect((await db.query(`select kind, only_to, data from drillrig.alert_queue`)).rows).toEqual([{ kind: 'today', only_to: BIG, data: { bores: 1, feet: 540, got: 20000, spent: 6000 } }]);
        expect((await one(`select drillrig.today_message_tick() as n`)).n).toBe(0);
        await db.exec(`delete from drillrig.today_sent; delete from drillrig.alert_queue`);
        // 0052: one bill with three bores counts as three.
        await push(c, [{ ...bill('t3'), data: { ...bill('t3').data, snapshot: { ...bill('t3').data.snapshot, bores: [{}, {}, {}] } } }]);
        expect((await one(`select drillrig.company_today($1) as r`, [c])).r.bores).toBe(4);
        await db.query(`update drillrig.record set deleted = true where company_id = $1`, [c]);
        expect((await one(`select drillrig.today_message_tick() as n`)).n).toBe(0);
    });
});
