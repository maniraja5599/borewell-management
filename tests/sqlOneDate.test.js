// One last date for all rigs (owner, 28 Dec 2026): supabase/drillrig/0078_one_date.sql on real Postgres (PGlite), and payMath.js gives the same sums.
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { oneDate, payQuote } from '../src/features/pay/payMath.js';

const dir = new URL('../supabase/drillrig/', import.meta.url);
const [OWN, ADM, OTHER, MGR] = ['c1', 'c2', 'c3', 'c4'].map((n) => `00000000-0000-4000-8000-0000000000${n}`);
const FREE = '2027-03-31T18:29:59Z';
const PRICES = { month: [359, 179, 119, 99], year: [2999, 1499, 999, 799] };
let db; let co; let nUtr = 0; let nRig = 0;
const as = (u) => db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [u]);
const rows = async (s, p) => (await db.query(s, p)).rows;
const rpc = async (n, a, p) => Object.values((await rows(`select public.${n}(${a}) r`, p))[0])[0];
/** Move the clock of the server: every now() of our functions is this moment. */
const at = async (t) => { await db.query(`select set_config('test.now', $1, false)`, [t ? new Date(t).toISOString() : '']); };
const now = async () => Date.parse((await rows('select test_now.now() n'))[0].n);
const rigs = async () => (await rows('select id, name, trial_ends_at, paid_until, archived_at is not null as archived from drillrig.rig where company_id=$1 order by created_at, id', [co])).map((r) => ({ ...r, trial_ends_at: r.trial_ends_at.toISOString(), paid_until: r.paid_until?.toISOString() || null }));
const ends = async () => (await rigs()).filter((r) => !r.archived).map((r) => new Date(Math.max(Date.parse(r.trial_ends_at), Date.parse(r.paid_until || 0))).toISOString().slice(0, 10));
const add = async (name = `Lorry ${++nRig}`) => (await rpc('drillrig_save_rig', '$1,null,$2,$3', [co, name, `N${++nRig}`])).id;
const quote = (ids, months) => rpc('drillrig_pay_quote', '$1,$2::uuid[],$3', [co, ids, months]);
async function pay(ids, months, ok = true) {
    const q = await quote(ids, months);
    const r = await rpc('drillrig_submit_payment', '$1,$2::uuid[],$3,$4,$5', [co, ids, months, q.total, String(200000000000 + ++nUtr)]);
    expect(r.ok, JSON.stringify(r)).toBe(true);
    if (ok !== null) await settle(r.id, ok);
    return { ...q, pid: r.id };
}
async function settle(id, ok = true) { await as(ADM); await rpc('drillrig_admin_confirm_payment', '$1,$2', [id, ok]); await as(OWN); }
const mirror = async (ids, months, more = {}) => {
    const list = await rigs(); const plan = (await rpc('drillrig_my_rewards', '$1', [co])).plan;
    return payQuote({ rigs: list.filter((r) => !r.archived).map((r) => ({ ...r, picked: ids.includes(r.id) })), hidden: list.filter((r) => r.archived), months, prices: PRICES, plan, now: await now(), ...more });
};

beforeAll(async () => {
    db = new PGlite();
    await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; set time zone 'UTC';
      create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz default now(), raw_user_meta_data jsonb default '{}', created_at timestamptz default now(), last_sign_in_at timestamptz default now());
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
      create schema test_now; create function test_now.now() returns timestamptz language sql stable as $$ select coalesce(nullif(current_setting('test.now', true), '')::timestamptz, pg_catalog.now()) $$;`);
    for (const u of [OWN, ADM, OTHER, MGR]) await db.query('insert into auth.users(id,email) values($1,$2)', [u, `${u.slice(-2)}@x.com`]);
    for (const f of readdirSync(dir).filter((x) => /^00\d\d_.*\.sql$/.test(x) && !/^(0002|0036)/.test(x)).sort()) await db.exec(readFileSync(new URL(f, dir), 'utf8'));
    for (const f of ['0078_one_date.sql', '0082_bill_number_off.sql']) await db.exec(readFileSync(new URL(f, dir), 'utf8')); // safe to run again
    // The functions of the plan on a clock that a test can move.
    const fns = await rows(`select pg_get_functiondef(p.oid) d from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('drillrig','public') and p.prokind='f' and p.prosrc ~ '\\mnow\\(\\)'`);
    for (const f of fns) await db.exec(f.d.replace(/(?<![\w.])now\(\)/g, 'test_now.now()'));
    await db.exec('alter table drillrig.pay_order alter created_at set default test_now.now(); alter table drillrig.payment alter created_at set default test_now.now(); alter table drillrig.rig_move alter at set default test_now.now()');
    await db.query('insert into drillrig.admin(user_id) values($1)', [ADM]);
    await db.exec(`update drillrig.plan_settings set fee_on=true, month_inr='{359,179,119,99}', year_inr='{2999,1499,999,799}' where id`);
    await as(OWN);
    co = (await rows(`select * from public.drillrig_my_company('Co A','SM')`))[0].company_id;
}, 120000);
beforeEach(async () => {
    await at('2027-06-05T04:00:00Z');
    await db.query('delete from drillrig.payment where company_id=$1', [co]);
    await db.query('delete from drillrig.pay_order where company_id=$1', [co]);
    await db.query('delete from drillrig.coupon_use where company_id=$1', [co]);
    await db.query('delete from drillrig.balance_entry where company_id=$1', [co]);
    await db.query('delete from drillrig.rig where company_id=$1 and id <> (select id from drillrig.rig where company_id=$1 order by created_at, id limit 1)', [co]);
    await db.query(`update drillrig.rig set trial_ends_at=$2, paid_until=null, archived_at=null, created_at='2026-12-01' where company_id=$1`, [co, FREE]);
    await db.query(`update drillrig.company set created_at='2026-12-01' where id=$1`, [co]);
});
/** Rig 1 paid for a year from 1 April 2027. */
async function paidRig() { await at('2027-03-20T04:00:00Z'); const [r] = await rigs(); const q = await pay([r.id], 12); await at('2027-06-05T19:00:00Z'); return { id: r.id, q }; }

describe('one last date', () => {
    it('the canvas: Rig 1 for a year is 1,499; Rig 2 on 5 June pays 616 for 300 days, Rig 3 410, and the date stays', async () => {
        const a = await paidRig();
        expect(a.q.total).toBe(1499);
        expect(await ends()).toEqual(['2028-03-31']);
        const b = await add();
        expect(await ends()).toEqual(['2028-03-31', '2027-03-31']); // not paid: it does not run
        const q = await pay([b], 0);
        expect([q.total, q.rigs[0].days, q.rigs[0].step]).toEqual([616, 300, 2]);
        const c = await add(); const q3 = await pay([c], 0);
        expect([q3.total, q3.rigs[0].step]).toEqual([410, 3]);
        expect(await ends()).toEqual(['2028-03-31', '2028-03-31', '2028-03-31']);
    });
    it('0082: our number leaves the bills only when a payment was checked and the plan runs', async () => {
        const bought = async () => (await rows('select * from public.drillrig_my_company(null,null,$1)', [co]))[0].rigs.map((r) => r.bought);
        await at('2027-06-05T04:00:00Z');
        expect(await bought()).toEqual([false]); // free time only
        await db.query(`update drillrig.rig set paid_until='2027-07-30' where company_id=$1`, [co]);
        expect(await bought()).toEqual([false]); // days of a friend or a coupon
        await db.query(`update drillrig.rig set paid_until=null where company_id=$1`, [co]);
        await paidRig(); await add();
        expect(await bought()).toEqual([true, true]); // the same for the whole business
        await db.query(`update drillrig.payment set status='pending' where company_id=$1`, [co]);
        expect(await bought()).toEqual([false, false]); // not checked yet
        await db.query(`update drillrig.payment set status='confirmed' where company_id=$1`, [co]);
        await at('2028-04-02T04:00:00Z');
        expect(await bought()).toEqual([false, false]); // the plan is over
    });
    it('renew: 2,999 + 1,499 = 4,498 after the first year, one rig alone costs 2,999 whichever it is', async () => {
        const a = await paidRig(); const b = await add(); await pay([b], 0);
        await at('2028-03-10T19:00:00Z');
        expect([(await quote([a.id, b], 12)).total, (await quote([b], 12)).total, (await quote([a.id], 12)).total]).toEqual([4498, 2999, 2999]);
        await pay([b], 12);
        expect(await ends()).toEqual(['2028-03-31', '2029-03-31']); // the one that was not ticked ends on its day
    });
    it('21 days left: not less than a month (89), or together with the next year 4,541', async () => {
        const a = await paidRig(); await at('2028-03-10T19:00:00Z'); const b = await add();
        expect((await quote([b], 0)).total).toBe(89);
        const q = await pay([a.id, b], 12);
        expect(q.total).toBe(4541);
        expect(await ends()).toEqual(['2029-03-31', '2029-03-31']);
    });
    it('hide: no other rig gets a day, its time waits; shown again it is there', async () => {
        const a = await paidRig(); const b = await add(); await pay([b], 0);
        const h = await rpc('drillrig_archive_rig', '$1,$2,true', [co, b]);
        expect([h.days, h.got]).toEqual([0, 0]);
        expect(await ends()).toEqual(['2028-03-31']);
        const s = await rpc('drillrig_archive_rig', '$1,$2,false,$3', [co, b, a.id]);
        expect(s.active).toBe(true);
        expect(await ends()).toEqual(['2028-03-31', '2028-03-31']);
    });
    it('a new lorry in the place of a hidden one pays nothing; the old one then has to pay', async () => {
        await paidRig(); const b = await add(); await pay([b], 0);
        await rpc('drillrig_archive_rig', '$1,$2,true', [co, b]);
        const c = await add();
        expect(await ends()).toEqual(['2028-03-31', '2028-03-31']);
        expect((await quote([c], 0)).ok).toBe(false);
        const s = await rpc('drillrig_archive_rig', '$1,$2,false', [co, b]);
        expect(s.active).toBe(false);
        expect((await quote([b], 0)).rigs[0].step).toBe(3);
    });
    it('a paid place moves to another lorry once in 30 days (owner, 28 Dec 2026)', async () => {
        await paidRig(); const b = await add(); await pay([b], 0);
        const hide = (id, on = true) => rpc('drillrig_archive_rig', '$1,$2,$3', [co, id, on]);
        await hide(b); const c = await add(); // c has the place now
        const h = await rpc('drillrig_hide_check', '$1,$2', [co, c]);
        expect(new Date(h.place_from).toISOString().slice(0, 10)).toBe('2027-07-05');
        const gone = await hide(c); expect(gone.place_from).toBe(h.place_from);
        const back = await hide(b, false); expect([back.active, back.took]).toEqual([false, false]);
        const d = await rpc('drillrig_save_rig', '$1,null,$2,$3', [co, 'Fourth', 'F4']); expect(d.active).toBe(false); // nor a new one
        expect(await hide(c, false).then((r) => r.active)).toBe(true); // the lorry that has it comes back at any time
        await hide(c); await hide(b); await at('2027-07-06T04:00:00Z');
        expect(await hide(b, false).then((r) => [r.active, r.took])).toEqual([true, true]);
    });
    it('free days are once for a person: a second business after March 2027 on the same phone or with the same mobile number', async () => {
        const mk = async (u, name) => { await as(u); return (await rows('select * from public.drillrig_my_company($1,$2)', [name, 'ZZ']))[0].company_id; };
        const seen = (dev) => rpc('drillrig_seen', '$1,$2,$3,$4', [dev, 'browser', 'android', '2.141.0']);
        const free = async (id) => (await rows(`select c.free_used, g.trial_ends_at from drillrig.company c join drillrig.rig g on g.company_id=c.id where c.id=$1`, [id]))[0];
        await as(OWN); await seen('phone-of-the-first');
        const N = '2027-06-05T04:00:00Z';
        const second = await mk(OTHER, 'Second'); await db.query('update drillrig.company set created_at=$2 where id=$1', [second, N]);
        await db.query('update drillrig.rig set trial_ends_at=$2 where company_id=$1', [second, '2027-07-05T04:00:00Z']);
        await seen('another-phone'); expect((await free(second)).free_used).toBe(false); // looked at, nothing found
        expect((await free(second)).trial_ends_at.toISOString().slice(0, 10)).toBe('2027-07-05');
        await db.query('update drillrig.company set free_checked_at=null where id=$1', [second]);
        await seen('phone-of-the-first'); const f = await free(second);
        expect([f.free_used, f.trial_ends_at.toISOString().slice(0, 10)]).toEqual([true, '2027-03-31']);
        expect((await rpc('drillrig_my_rewards', '$1', [second])).plan.free_used).toBe(true);
        await db.query('update drillrig.rig set trial_ends_at=$2 where company_id=$1', [second, '2027-07-20T04:00:00Z']); // the super admin gives days
        await seen('phone-of-the-first'); expect((await free(second)).trial_ends_at.toISOString().slice(0, 10)).toBe('2027-07-20'); // and they stay
        // the first business, and one from before April 2027, are never touched
        await db.query('update drillrig.company set free_checked_at=null, created_at=$2 where id=$1', [second, '2027-02-01']);
        await seen('phone-of-the-first'); expect((await free(second)).trial_ends_at.toISOString().slice(0, 10)).toBe('2027-07-20');
        // another phone, the same mobile number
        const third = await mk(MGR, 'Third'); await db.query('update drillrig.company set created_at=$2 where id=$1', [third, N]);
        await db.query('update drillrig.rig set trial_ends_at=$2 where company_id=$1', [third, '2027-07-05T04:00:00Z']);
        for (const [u, ph] of [[OWN, '+919876543210'], [MGR, '+9876543210']]) await db.query('insert into drillrig.profile(user_id, phone) values($1,$2) on conflict (user_id) do update set phone=excluded.phone', [u, ph]);
        await as(MGR); await seen('a-third-phone'); expect((await free(third)).free_used).toBe(true);
        await db.query('delete from drillrig.company where id = any($1)', [[second, third]]); await db.query('delete from drillrig.profile where user_id = any($1)', [[OWN, MGR]]); await db.query('delete from drillrig.device');
        await as(OWN);
    });
    it('hide, show and new lorries in any order never make a day', async () => {
        const a = await paidRig(); const b = await add(); await pay([b], 0);
        const total = async () => (await rows(`select coalesce(sum(extract(epoch from paid_until - $2::timestamptz)),0)::bigint n from drillrig.rig where company_id=$1 and paid_until > $2`, [co, FREE]))[0].n;
        const was = await total(); const all = [a.id, b];
        let seed = 7; const rnd = (n) => { seed = (seed * 16807) % 2147483647; return seed % n; };
        for (let i = 0; i < 60; i++) {
            if (rnd(5) === 0 && all.length < 8) all.push(await add());
            else await rpc('drillrig_archive_rig', '$1,$2,$3', [co, all[rnd(all.length)], rnd(2) === 0]).catch((e) => expect(e.message).toMatch(/keep at least one/));
            expect(await total()).toBe(was);
        }
    });
    it('half price is one year for the business: hiding a rig and adding a new one does not start it again', async () => {
        await paidRig(); await at('2028-04-20T04:00:00Z');
        const [r] = await rigs(); const b = await add();
        await rpc('drillrig_archive_rig', '$1,$2,true', [co, r.id]);
        expect((await quote([b], 12)).founding).toBe(0);
    });
    it('a month at a time: twelve half months, the thirteenth is the full price; a started business after March 2027 has none', async () => {
        const [r] = await rigs(); const sums = [];
        for (let i = 0; i < 13; i++) { sums.push((await pay([r.id], 1)).total); const e = (await ends())[0]; await at(Date.parse(`${e}T04:00:00Z`) - 864e5); }
        expect(sums).toEqual([...Array(12).fill(179), 359]);
        await db.query(`update drillrig.company set created_at='2027-04-02' where id=$1`, [co]);
        await db.query('delete from drillrig.payment where company_id=$1', [co]);
        expect((await quote([r.id], 12)).founding).toBe(0);
    });
    it('two payments that wait at the same time: both rigs end on the day they were counted for', async () => {
        await at('2027-03-20T04:00:00Z'); const [a] = await rigs(); const b = await add();
        const p1 = await pay([a.id], 12, null); const p2 = await pay([b], 12, null);
        await settle(p1.pid); await settle(p2.pid);
        expect(await ends()).toEqual(['2028-03-31', '2028-03-31']);
    });
    it('missing days cost the same alone or with more months, and never more than a period that is as long', async () => {
        const a = await paidRig(); const b = await add();
        const alone = (await quote([b], 0)).rigs[0]; const q = await quote([b], 12); // only the short one is ticked
        expect([q.rigs[0].gap, q.rigs[0].step]).toEqual([alone.gap, 1]);
        expect((await quote([a.id, b], 12)).rigs.map((r) => r.gap)).toEqual([0, alone.gap]);
        await db.query('update drillrig.rig set paid_until=$2 where id=$1', [a.id, '2028-06-05T19:00:00Z']); // 366 days
        expect((await quote([b], 0)).rigs[0]).toMatchObject({ days: 366, gap: 1499 });
        await db.query('update drillrig.payment set months=1 where company_id=$1', [co]);
        expect((await quote([b], 0)).rigs[0]).toMatchObject({ days: 366, gap: 1499 }); // month by month it would be 2,184
        await db.query('update drillrig.rig set paid_until=$2 where id=$1', [a.id, '2027-07-05T19:00:00Z']);
        expect((await quote([b], 0)).rigs[0].gap).toBe(179);
        await db.query('update drillrig.rig set paid_until=$2 where id=$1', [a.id, '2027-08-05T19:00:00Z']);
        expect((await quote([b], 0)).rigs[0]).toMatchObject({ days: 61, gap: 364 });
    });
    it('missing days that are checked after the last date: as many days from now; the receipt has the real date', async () => {
        const a = await paidRig(); await at('2028-03-21T19:00:00Z'); const b = await add(); const p = await pay([b], 0, null);
        await at('2028-04-03T19:00:00Z'); await settle(p.pid);
        expect((await ends())[1]).toBe('2028-04-13'); expect(a.id).not.toBe(b);
        expect((await rpc('drillrig_my_payments', '$1', [co]))[0].till.slice(0, 10)).toBe('2028-04-13');
    });
    it('a yes that comes late: the half price year starts with it, not before', async () => {
        const [r] = await rigs(); await at('2027-04-10T04:00:00Z'); const p = await pay([r.id], 12, null);
        await at('2027-04-15T04:00:00Z'); await settle(p.pid);
        expect((await rows('select drillrig.half_until($1) h', [co]))[0].h.toISOString().slice(0, 10)).toBe('2028-04-15');
        const b = await add(); await pay([b], 0); // a later payment does not pull it back
        expect((await rows('select drillrig.half_until($1) h', [co]))[0].h.toISOString().slice(0, 10)).toBe('2028-04-15');
    });
    it('missing days cost less each day: money for the amount of yesterday still starts by itself', async () => {
        await paidRig(); const b = await add();
        const key = await (async () => { await as(ADM); const k = await rpc('drillrig_admin_bank_key', '', []); await as(OWN); return k; })();
        const o = await rpc('drillrig_pay_order', '$1,$2::uuid[],0', [co, [b]]); await at('2027-06-08T19:00:00Z');
        const now1 = (await quote([b], 0)).total; expect(now1).toBeLessThan(o.total);
        expect(await rpc('drillrig_bank_mail', '$1,$2::jsonb', [key, JSON.stringify([{ utr: '500000000001', paise: o.paise, payer: 'A', at: new Date(await now()).toISOString(), sure: true }])])).toMatchObject({ done: 1, ask: 0 });
        expect(await ends()).toEqual(['2028-03-31', '2028-03-31']);
    });
    it('a payment that was not found gives nothing, and the half price year waits for the first real one', async () => {
        const [r] = await rigs(); await pay([r.id], 12, false);
        expect(await ends()).toEqual(['2027-03-31']);
        expect((await rows('select drillrig.half_until($1) h', [co]))[0].h).toBe(null);
    });
    it('free time: a further rig has the free time of the business, also for a business that started later', async () => {
        await db.query(`update drillrig.rig set trial_ends_at='2027-06-25T04:00:00Z' where company_id=$1`, [co]);
        await add(); expect(await ends()).toEqual(['2027-06-25', '2027-06-25']);
    });
    it('a coupon of 30 free days: 30 for one rig, 20 for two', async () => {
        const days = async () => (await rows('select drillrig.gift_days($1, 30) d', [co]))[0].d;
        expect(await days()).toBe(30); await add(); expect(await days()).toBe(20);
    });
    it('nothing to pay, no last date, a wrong number of months: said in words', async () => {
        const a = await paidRig();
        expect((await quote([a.id], 0)).error).toMatch(/already run/);
        expect((await quote([a.id], 3)).error).toMatch(/how many months/);
        await db.query('update drillrig.rig set paid_until=null where company_id=$1', [co]);
        expect((await quote([a.id], 0)).error).toMatch(/how many months/);
    });
    it('a payment that is checked after its rig was hidden is on that rig, and a new lorry can have it', async () => {
        const a = await paidRig(); const b = await add(); const p = await pay([b], 0, null);
        await rpc('drillrig_archive_rig', '$1,$2,true', [co, b]); await settle(p.pid);
        expect(await ends()).toEqual(['2028-03-31']);
        const c = await add(); expect(await ends()).toEqual(['2028-03-31', '2028-03-31']);
        expect([a.id, b]).not.toContain(c);
    });
    it('what the hide popup reads: till when it waits, how many are paid; an app from before finds no days that move', async () => {
        await paidRig(); const b = await add(); await pay([b], 0);
        const c = await rpc('drillrig_hide_check', '$1,$2', [co, b]);
        expect(c).toMatchObject({ days: 0, to: null, rigs: [], pending: 0, paid: 2, waits: 0 });
        expect(c.till.slice(0, 10)).toBe('2028-03-31');
        expect((await rpc('drillrig_archive_rig', '$1,$2,true', [co, b])).archived_at).toBeTruthy();
    });
    it('the last rig stays; a wrong rig, a manager and a stranger are refused', async () => {
        const [a] = await rigs(); const b = await add(); const hide = (id) => rpc('drillrig_archive_rig', '$1,$2,true', [co, id]);
        await as(OTHER);
        const co2 = (await rows(`select * from public.drillrig_my_company('Co B','BB')`))[0].company_id;
        const theirs = (await rows('select id from drillrig.rig where company_id=$1', [co2]))[0].id;
        await expect(hide(b)).rejects.toThrow(/owner/i);
        await db.query(`insert into drillrig.member(company_id,user_id,email,display_name,role,status) values($1,$2,'m@x.com','Manager','manager','active') on conflict do nothing`, [co, MGR]);
        await as(MGR); await expect(hide(b)).rejects.toThrow(/owner/i);
        await expect(rpc('drillrig_hide_check', '$1,$2', [co, b])).rejects.toThrow(/owner/i);
        await as(OWN); await expect(hide(theirs)).rejects.toThrow(/rig not found/);
        await hide(b); await expect(hide(a.id)).rejects.toThrow(/at least one rig/);
    });
    it('an app from before reads the half price months: 12, then what is left, then 0; the fee off = no price', async () => {
        const [a] = await rigs(); const half = async () => (await rpc('drillrig_my_rewards', '$1', [co])).plan.half[a.id];
        expect(await half()).toBe(12); await pay([a.id], 6); expect(await half()).toBe(6); await pay([a.id], 12); expect(await half()).toBe(0);
        await db.exec('update drillrig.plan_settings set fee_on=false where id');
        expect(await quote([a.id], 12)).toEqual({ ok: false, error: 'There is no fee yet. Everything is free now.' });
        expect((await rpc('drillrig_my_rewards', '$1', [co])).plan).toMatchObject({ month: null, year: null });
        await db.exec('update drillrig.plan_settings set fee_on=true where id');
    });
    it('prices that go up, are empty, or do not fit together are refused', async () => {
        for (const v of ["month_inr = '{299,300,119,99}'", "month_inr = '{}'", "month_inr = '{299,179}'", "year_inr = '{2499,null,999,799}'", 'year_inr = null']) await expect(db.exec(`update drillrig.plan_settings set ${v}`), v).rejects.toThrow(/plan_steps_ok|null value/);
    });
    it('phones cannot read the tables or call the inside functions', async () => {
        const inner = (await rows(`select p.oid::regprocedure::text f from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='drillrig' and p.proname in ('days_between','has_plan','plan_end','plan_period','is_early','half_until','half_months','half_left','is_founding','pay_sum','pay_extend','pay_end','pay_waits','pay_fits','pay_by_time','pay_order_by_mail','pay_settle','pay_submit','take_place','gift_days','extend_rigs','step_price','rig_steps')`)).map((x) => x.f);
        expect(inner.length).toBe(23);
        for (const f of inner) for (const r of ['anon', 'authenticated']) expect((await rows('select has_function_privilege($1, $2, $3) y', [r, f, 'execute']))[0].y, `${r} ${f}`).toBe(false);
        for (const f of ['drillrig_archive_rig(uuid,uuid,boolean,uuid)', 'drillrig_hide_check(uuid,uuid)', 'drillrig_my_rewards(uuid)', 'drillrig_redeem_coupon(uuid,text)', 'drillrig_save_rig(uuid,uuid,text,text)']) expect((await rows(`select has_function_privilege('anon', $1, 'execute') a, has_function_privilege('authenticated', $1, 'execute') b`, [`public.${f}`]))[0], f).toEqual({ a: false, b: true });
        await db.exec('set role authenticated'); await expect(db.query('select * from drillrig.rig_move')).rejects.toThrow(/permission denied/); await db.exec('reset role');
    });
    it('the phone and the server give the same sum, 150 random plans', async () => {
        let seed = 11; const rnd = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; };
        while ((await rigs()).length < 5) await add();
        const all = (await rigs()).map((r) => r.id); let checked = 0;
        for (let i = 0; i < 150; i++) {
            const t = Date.parse('2027-02-01T03:00:00Z') + rnd(900) * 864e5 + rnd(86400) * 1000; await at(t);
            const C = t + rnd(500) * 864e5 - rnd(3) * 3600e3;
            for (const id of all) { const k = rnd(4); await db.query('update drillrig.rig set paid_until=$2, archived_at=$3 where id=$1', [id, k === 0 ? null : new Date(k === 1 ? t + rnd(400) * 864e5 : C), id !== all[0] && rnd(4) === 0 ? new Date(t) : null]); }
            await db.query('delete from drillrig.payment where company_id=$1', [co]);
            if (rnd(3)) await db.query(`insert into drillrig.payment (company_id, rig_ids, months, amount, utr, status, starts_at, created_by) values ($1,$2,$3,1,$4,'confirmed',$5,$6)`, [co, [all[0]], [1, 6, 12][rnd(3)], String(300000000000 + i), new Date(t - rnd(500) * 864e5), OWN]);
            const use = (await rigs()).filter((r) => !r.archived).map((r) => r.id);
            const ids = use.filter(() => rnd(3)); if (!ids.length) ids.push(use[0]);
            const months = [0, 0, 1, 6, 12][rnd(5)];
            const q = await quote(ids, months); const m = await mirror(ids, months);
            expect(m.ok, `${i} ${q.error}`).toBe(q.ok);
            if (!q.ok) continue;
            checked++;
            expect({ sum: m.sum, off: m.founding, total: m.total, full: m.full, part: m.part, till: m.till, rigs: m.rigs.map(({ whole, ...r }) => r) }, String(i)).toEqual({ sum: q.sum, off: q.founding, total: q.total, full: q.full, part: q.part, till: Date.parse(q.till), rigs: q.rigs }); // eslint-disable-line no-unused-vars
            expect(oneDate(await rigs(), await now()).till).toBe(Date.parse((await rows('select drillrig.plan_end($1) e', [co]))[0].e) || 0);
        }
        expect(checked).toBeGreaterThan(90);
    }, 60000);
});
