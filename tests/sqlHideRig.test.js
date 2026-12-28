// Hide a rig, its paid days go to another rig: supabase/drillrig/0064_hide_rig_days.sql and 0067_price_steps.sql on real Postgres (PGlite).
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const dir = new URL('../supabase/drillrig/', import.meta.url);
const [OWN, MGR, ADM, OTHER] = ['b1', 'b2', 'b3', 'b4'].map((n) => `00000000-0000-4000-8000-0000000000${n}`);
const DAY = 864e5;
let db; let co; let R; let nUtr = 0;
const as = (u) => db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [u]);
const rows = async (s, p) => (await db.query(s, p)).rows;
const rpc = async (n, a, p) => Object.values((await rows(`select public.${n}(${a}) r`, p))[0])[0];
const end = async (id) => Date.parse((await rows('select drillrig.rig_end(g) e from drillrig.rig g where id=$1', [id]))[0].e);
const paid = async (id) => (await rows('select drillrig.days_of(drillrig.paid_left(g)) d from drillrig.rig g where id=$1', [id]))[0].d;
const hide = (id, to = null) => rpc('drillrig_archive_rig', '$1,$2,true,$3', [co, id, to]);
const show = (id) => rpc('drillrig_archive_rig', '$1,$2,false', [co, id]);
const check = (id) => rpc('drillrig_hide_check', '$1,$2', [co, id]);
/** A UPI payment for these rigs; ok = checked by the admin at once. */
async function pay(rigs, months, ok = true) {
    await as(OWN);
    const r = await rpc('drillrig_submit_payment', '$1,$2::uuid[],$3,299,$4', [co, rigs, months, String(100000000000 + ++nUtr)]);
    expect(r.ok).toBe(true);
    if (ok) await confirm(r.id);
    return r.id;
}
async function confirm(id) { await as(ADM); const r = await rpc('drillrig_admin_confirm_payment', '$1,true', [id]); await as(OWN); return r; }
/** Everything that is paid on all rigs: hiding and showing never makes one day more. */
const allPaid = async () => Number((await rows('select sum(drillrig.paid_left(g)) s from drillrig.rig g where company_id=$1', [co]))[0].s);

beforeAll(async () => {
    db = new PGlite();
    await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth;
      create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz default now(), raw_user_meta_data jsonb default '{}', created_at timestamptz default now(), last_sign_in_at timestamptz default now());
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;`);
    for (const u of [OWN, MGR, ADM, OTHER]) await db.query('insert into auth.users(id,email) values($1,$2)', [u, `${u.slice(-2)}@x.com`]);
    for (const f of readdirSync(dir).filter((x) => /^00\d\d_.*\.sql$/.test(x) && !/^(0002|0036)/.test(x)).sort()) await db.exec(readFileSync(new URL(f, dir), 'utf8'));
    for (const f of ['0067_price_steps.sql', '0070_pay_by_paise.sql', '0075_hide_never_adds_days.sql', '0075_hide_never_adds_days.sql', '0077_half_first_year.sql', '0077_half_first_year.sql']) await db.exec(readFileSync(new URL(f, dir), 'utf8')); // safe to run again
    await db.query('insert into drillrig.admin(user_id) values($1)', [ADM]);
    await as(OWN);
    co = (await rows(`select * from public.drillrig_my_company('Co A','SM')`))[0].company_id;
    for (const n of [2, 3]) await rpc('drillrig_save_rig', '$1,null,$2,$3', [co, `Rig ${n}`, `R${n}`]);
    R = (await rows('select id from drillrig.rig where company_id=$1 order by created_at, id', [co])).map((x) => x.id);
    await db.query(`insert into drillrig.member(company_id,user_id,email,display_name,role,status) values($1,$2,'m@x.com','Manager','manager','active')`, [co, MGR]);
}, 120000);

// Each test starts with three rigs in use whose free time ended yesterday, nothing paid.
beforeEach(async () => {
    await as(OWN);
    await db.exec(`delete from drillrig.rig_move; delete from drillrig.payment; update drillrig.plan_settings set fee_on = true, month_inr = '{299}', year_inr = '{2499}'; update drillrig.rig set archived_at = null, fee_secs = 0, fee_step = 1, paid_until = null, trial_ends_at = now() - interval '1 day'`);
});

describe('0064 hide a rig', () => {
    it('the paid days go after the days of the other rig, and come back with "Show again"', async () => {
        await pay([R[0]], 6); await pay([R[1]], 1);
        const [a, b, all] = [await end(R[0]), await paid(R[1]), await allPaid()];
        const c = await check(R[1]);
        expect(c).toMatchObject({ days: b, free: 0, from: null, pending: 0, to: R[2] }); // the rig that ends first
        expect(Date.parse(c.rigs.find((r) => r.id === R[0]).then) - a).toBeCloseTo(b * DAY, -5);
        const r = await hide(R[1], R[0]);
        expect(r).toMatchObject({ id: R[1], archived: true, active: false, days: b, got: b });
        expect(Math.abs(Date.parse(r.others.find((x) => x.id === R[0]).paid_until) - await end(R[0]))).toBeLessThan(1000);
        expect(((await end(R[0])) - a) / DAY).toBeCloseTo(b, 3);
        expect(await paid(R[1])).toBe(0);
        expect(Math.abs(await allPaid() - all)).toBeLessThan(5);
        const back = await show(R[1]);
        expect(back).toMatchObject({ archived: false, active: true, days: b, got: b });
        expect(Math.abs((await end(R[0])) - a)).toBeLessThan(5000);
        expect(await paid(R[1])).toBe(b);
        const m = (await rpc('drillrig_my_rewards', '$1', [co])).moves;
        expect(m.map((x) => [x.kind, x.days, x.from, x.to])).toEqual(expect.arrayContaining([['moved', b, 'Rig 2', 'Rig 1'], ['back', b, 'Rig 1', 'Rig 2']]));
    });
    it('in the free time: only the paid days after it move, the free time stays', async () => {
        await db.exec(`update drillrig.rig set trial_ends_at = now() + interval '90 days'`);
        await pay([R[1]], 1);
        const b = await paid(R[1]);
        expect(b).toBeGreaterThan(27); expect(b).toBeLessThan(32);
        await hide(R[1], R[0]);
        expect((await end(R[0]) - Date.now()) / DAY).toBeCloseTo(90 + b, 1);
        expect((await end(R[1]) - Date.now()) / DAY).toBeCloseTo(90, 1);
    });
    it('free days of a coupon or a friend never move: ten empty rigs do not give ten times the days', async () => {
        await db.query('select drillrig.extend_rigs($1, 30)', [co]);
        const a = await end(R[0]);
        expect(await check(R[1])).toMatchObject({ days: 0, free: 30 });
        await hide(R[1], R[0]); await hide(R[2], R[0]);
        expect(await end(R[0])).toBe(a);
        // paid and free on one rig: only the paid ones, and a payment from long ago does not make new free days "paid"
        await show(R[1]);
        await pay([R[1]], 1);
        expect((await check(R[1])).free).toBe(30);
        await db.query(`update drillrig.rig set paid_until = now() - interval '1 day' where id=$1`, [R[1]]);
        await db.query('select drillrig.extend_rigs($1, 30, $2)', [co, R[1]]);
        expect(await check(R[1])).toMatchObject({ days: 0, free: 30 });
    });
    it('the same month paid again after the plan ended is a paid month again', async () => {
        await pay([R[1]], 1);
        await db.query(`update drillrig.rig set paid_until = now() - interval '3 days' where id=$1`, [R[1]]);
        expect(await paid(R[1])).toBe(0);
        await pay([R[1]], 1);
        expect(await paid(R[1])).toBeGreaterThan(27);
    });
    it('only what is left comes back, never the days the other rig paid for itself', async () => {
        await pay([R[1]], 6);
        await hide(R[1], R[0]);
        await db.query(`update drillrig.rig set paid_until = paid_until - interval '100 days' where id=$1`, [R[0]]); // 100 days later
        const left = await paid(R[0]);
        expect(await show(R[1])).toMatchObject({ days: left });
        expect(await paid(R[0])).toBe(0);
        await hide(R[1], R[0]);
        await pay([R[0]], 1);
        expect(await show(R[1])).toMatchObject({ days: left });
        expect(await paid(R[0])).toBeGreaterThan(27);
    });
    it('hidden one after the other: the days go on to the last rig and find their way back', async () => {
        await pay([R[0]], 1); await pay([R[1]], 1); await pay([R[2]], 1);
        const all = await allPaid(); const one = await paid(R[0]);
        await hide(R[0], R[1]); await hide(R[1], R[2]);
        expect(Math.abs(await allPaid() - all)).toBeLessThan(5);
        expect(await show(R[0])).toMatchObject({ days: one });
        expect(await show(R[1])).toMatchObject({ days: one });
        for (const r of R) expect(await paid(r)).toBe(one);
        expect(Math.abs(await allPaid() - all)).toBeLessThan(5);
    });
    it('a payment confirmed after the rig was hidden is not lost, and comes back too', async () => {
        const id = await pay([R[0], R[1]], 1, false);
        expect(await check(R[1])).toMatchObject({ days: 0, pending: 1 });
        await hide(R[1], R[2]);
        expect(await confirm(id)).toMatchObject({ ok: true, rigs: 2 });
        expect(await paid(R[0])).toBeGreaterThan(27);
        const n = await paid(R[2]);
        expect(n).toBeGreaterThan(27);
        expect(await show(R[1])).toMatchObject({ days: n });
        expect(await paid(R[2])).toBe(0);
    });
    it('two rigs cannot take turns on one fee: 3 times in 30 days, then it is hidden and keeps its days', async () => {
        await pay([R[0]], 12);
        for (let i = 0; i < 3; i++) { expect((await check(R[0])).from).toBe(null); await hide(R[0], R[1]); await show(R[0]); }
        const c = await check(R[0]); const all = await paid(R[0]);
        expect(Date.parse(c.from)).toBeGreaterThan(Date.now() + 29 * DAY);
        expect(await hide(R[0], R[1])).toMatchObject({ archived: true, days: 0, got: 0 });
        expect(await paid(R[1])).toBe(0);
        expect(await show(R[0])).toMatchObject({ days: 0 });
        expect(await paid(R[0])).toBe(all);
        // other rigs of the same owner are not held up
        expect((await check(R[2])).from).toBe(null);
    });
    it('an app from before (no "to"): the days go to the rig that ends first; a second tap moves nothing more', async () => {
        await pay([R[0]], 1); await pay([R[1]], 1);
        const b = await paid(R[1]);
        await rpc('drillrig_archive_rig', '$1,$2,true', [co, R[1]]);
        expect(await paid(R[2])).toBe(b);
        expect(await rpc('drillrig_archive_rig', '$1,$2,true', [co, R[1]])).toMatchObject({ archived: true, days: 0 });
        expect(await paid(R[2])).toBe(b);
        await show(R[1]);
        expect(await show(R[1])).toMatchObject({ archived: false, days: 0 });
    });
    it('the last rig stays; a wrong rig is refused and nothing moves; only the owner', async () => {
        await pay([R[0]], 1);
        await expect(hide(R[0], R[0])).rejects.toThrow(/Choose a rig/);
        await hide(R[2]);
        await expect(hide(R[0], R[2])).rejects.toThrow(/Choose a rig/);
        await as(OTHER);
        const co2 = (await rows(`select * from public.drillrig_my_company('Co B','BB')`))[0].company_id;
        const theirs = (await rows('select id from drillrig.rig where company_id=$1', [co2]))[0].id;
        await expect(hide(R[0], R[1])).rejects.toThrow(/owner/i);
        await expect(check(R[0])).rejects.toThrow(/owner/i);
        await as(OWN);
        await expect(hide(R[0], theirs)).rejects.toThrow(/Choose a rig/);
        await expect(hide(theirs, R[1])).rejects.toThrow(/rig not found/);
        expect(await paid(R[0])).toBeGreaterThan(27);
        await as(MGR);
        await expect(hide(R[0], R[1])).rejects.toThrow(/owner/i);
        await as(OWN);
        await hide(R[1], R[0]);
        await expect(hide(R[0])).rejects.toThrow(/at least one rig/);
    });
    it('phones cannot read the table or call the inside functions', async () => {
        await db.exec('set role authenticated');
        await expect(db.query('select * from drillrig.rig_move')).rejects.toThrow(/permission denied/);
        await expect(db.query('select drillrig.add_paid($1, 999999)', [R[0]])).rejects.toThrow(/permission denied/);
        await db.exec('reset role');
    });
});

// Two prices (0064), 299 and 199 only as an example: the numbers of boards 11B and 11C.
describe('0064 a further rig costs less: the money moves, not the count of days', () => {
    /** Paid days by hand, at the price the rig has now. */
    const give = async (id, days) => { await db.query('select drillrig.reprice($1)', [co]); await db.query('select drillrig.add_paid($1, $2)', [id, days * 86400]); };
    /** What all paid days are worth, in seconds of a first rig. */
    const worth = async () => Number((await rows('select sum(drillrig.at_price(drillrig.paid_worth(g), g.fee_step, 1)) s from drillrig.rig g where company_id=$1', [co]))[0].s);
    const row = (c, id) => c.rigs.find((r) => r.id === id);
    const days = (t) => (Date.parse(t) - Date.now()) / DAY;
    beforeEach(async () => { await db.exec(`update drillrig.plan_settings set month_inr = '{299,199}', year_inr = '{2499,1499}'`); });

    it('board 11B: 96 days of the second rig are 64 on the first, and 96 again when it is shown', async () => {
        await give(R[0], 96); await give(R[1], 96);
        const all = await worth(); const c = await check(R[1]);
        expect(c).toMatchObject({ days: 96, step: 2, price: { steps: [299, 199], half: true } });
        expect(row(c, R[0])).toMatchObject({ own: 96, owns: 96, gets: 64, step: 1 });
        expect(days(row(c, R[0]).then)).toBeCloseTo(96 + 63.9, 1);
        expect(row(c, R[2])).toMatchObject({ gets: 96, was: 3, step: 2 }); // from one further rig to another: the same price
        expect(await hide(R[1], R[0])).toMatchObject({ days: 96, got: 64 });
        expect(days(row(c, R[0]).then)).toBeCloseTo((await end(R[0]) - Date.now()) / DAY, 3); // the popup said the truth
        expect(Math.abs(await worth() - all)).toBeLessThan(5);
        expect(await show(R[1])).toMatchObject({ days: 96, got: 96 });
        expect([await paid(R[0]), await paid(R[1])]).toEqual([96, 96]);
        const m = (await rpc('drillrig_my_rewards', '$1', [co])).moves;
        expect(m.map((x) => [x.kind, x.days, x.got])).toEqual(expect.arrayContaining([['moved', 96, 64], ['back', 64, 96]]));
    });
    it('board 11C: hide the first rig instead: the same last day, so nobody gains by choosing', async () => {
        await hide(R[2]); await db.exec('delete from drillrig.rig_move'); // two rigs
        await give(R[0], 96); await give(R[1], 96);
        const c = await check(R[0]);
        expect(c).toMatchObject({ days: 96, step: 1 });
        expect(row(c, R[1])).toMatchObject({ own: 96, owns: 64, gets: 96, step: 1 });
        await hide(R[0], R[1]);
        const a = await end(R[1]);
        expect((a - Date.now()) / DAY).toBeCloseTo(159.9, 1);
        expect(Math.abs(Date.parse(row(c, R[1]).then) - a)).toBeLessThan(5000);
        await show(R[0]); await hide(R[1], R[0]);
        expect(Math.abs(await end(R[0]) - a)).toBeLessThan(5000);
    });
    it('the days of the first rig go to a third one: the same days, never more (0075), and the second becomes the first', async () => {
        await give(R[0], 64); await give(R[1], 96); await give(R[2], 10);
        const all = await worth(); const c = await check(R[0]);
        expect(row(c, R[1])).toMatchObject({ own: 96, owns: 64, step: 1 });
        expect(row(c, R[2])).toMatchObject({ own: 10, owns: 10, gets: 64, step: 2 });
        const r = await hide(R[0], R[2]);
        expect(r).toMatchObject({ days: 64, got: 64 });
        expect(r.others.map((x) => x.id)).toEqual([R[1], R[2]]);
        expect(Math.abs(Date.parse(row(c, R[1]).after) - await end(R[1]))).toBeLessThan(5000);
        expect(Math.abs(await worth() - all)).toBeLessThan(5);
        await show(R[0]);
        expect([await paid(R[0]), await paid(R[1]), await paid(R[2])]).toEqual([64, 96, 10]);
    });
    it('no order of hiding and showing makes or loses a rupee', async () => {
        await give(R[0], 200); await give(R[1], 96); await give(R[2], 33);
        const all = await worth(); let seed = 7; const rnd = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; };
        for (let i = 0; i < 60; i++) {
            const g = await rows('select id, archived_at from drillrig.rig where company_id=$1 order by created_at, id', [co]);
            const x = g[rnd(3)]; const on = g.filter((y) => !y.archived_at && y.id !== x.id);
            if (x.archived_at) await show(x.id); else if (on.length) await hide(x.id, on[rnd(on.length)].id);
            await db.exec(`update drillrig.rig_move set at = at - interval '31 days'`); // not the 3-in-30-days rule here
            expect(Math.abs(await worth() - all), `step ${i}`).toBeLessThan(120);
        }
        for (const id of R) await show(id);
        expect([await paid(R[0]), await paid(R[1]), await paid(R[2])]).toEqual([200, 96, 33]);
    });
    it('no free days are ever counted again: only the paid ones change', async () => {
        await db.exec(`update drillrig.rig set trial_ends_at = now() + interval '90 days'`);
        await db.query('select drillrig.extend_rigs($1, 30)', [co]);
        await hide(R[0], R[1]);
        expect((await end(R[1]) - Date.now()) / DAY).toBeCloseTo(120, 2);
        await give(R[1], 64); await show(R[0]);
        expect((await end(R[1]) - Date.now()) / DAY).toBeCloseTo(120 + 64, 1);
    });
    it('a payment counts at the price it was paid at, also when the rigs changed before it was checked', async () => {
        const id = await pay([R[0], R[1]], 1, false);
        await hide(R[0], R[1]); // now R2 is the first rig
        await confirm(id);
        const month = 31; // 28 to 31 days, the paid month of each
        const d = (await end(R[1]) - Date.now()) / DAY;
        expect(d).toBeGreaterThan(27 * (1 + 199 / 299)); expect(d).toBeLessThan(month * (1 + 199 / 299) + 0.1);
        await show(R[0]);
        for (const r of [R[0], R[1]]) { expect(await paid(r)).toBeGreaterThan(27); expect(await paid(r)).toBeLessThan(33); }
    });
    it('no lower price without a first rig that runs: pay for it too, or hide it', async () => {
        const quote = (rigs) => rpc('drillrig_pay_quote', '$1,$2::uuid[],1', [co, rigs]);
        expect(await quote([R[1]])).toMatchObject({ ok: false, first: 'Rig 1', error: 'Rig 1 has ended. Pay for it too, or hide it if you do not use it.' });
        expect(await quote([R[0], R[1]])).toMatchObject({ ok: true, sum: 498 });
        await hide(R[0], R[1]);
        expect(await quote([R[1]])).toMatchObject({ ok: true, sum: 299 });
        await show(R[0]); await give(R[0], 5);
        expect(await quote([R[1]])).toMatchObject({ ok: true, sum: 199 });
    });
    it('one price for all: nothing to explain', async () => {
        for (const v of ["month_inr = '{299}', year_inr = '{2499}'", "month_inr = '{299,299}', year_inr = '{2499,2499}'", 'fee_on = false']) { await db.exec(`update drillrig.plan_settings set ${v}`); expect((await check(R[1])).price).toBe(null); }
    });
});

// Owner, 25 Dec 2026: "a little less for the next rig, and a little less again": 299, 179, 119, then 99 for every rig after it.
describe('0067 a price for each place', () => {
    const worth = async () => Number((await rows('select sum(drillrig.at_price(drillrig.paid_worth(g), g.fee_step, 1)) s from drillrig.rig g where company_id=$1', [co]))[0].s);
    const quote = (rigs, m = 12) => rpc('drillrig_pay_quote', '$1,$2::uuid[],$3', [co, rigs, m]);
    let S;
    beforeAll(async () => {
        await as(OWN);
        for (const n of [4, 5, 6]) await rpc('drillrig_save_rig', '$1,null,$2,$3', [co, `Rig ${n}`, `Q${n}`]);
        S = (await rows('select id from drillrig.rig where company_id=$1 order by created_at, id', [co])).map((x) => x.id);
    });
    beforeEach(async () => { await db.exec(`update drillrig.plan_settings set month_inr = '{299,179,119,99}', year_inr = '{2499,1499,999,799}'`); });

    it('boards 17 and 17A: 1 to 6 rigs for a year, and each rig its own price', async () => {
        const sums = [];
        for (let n = 1; n <= 6; n++) sums.push((await quote(S.slice(0, n))).sum);
        expect(sums).toEqual([2499, 3998, 4997, 5796, 6595, 7394]);
        expect((await quote(S)).rigs.map((r) => [r.step, r.amount])).toEqual([[1, 2499], [2, 1499], [3, 999], [4, 799], [5, 799], [6, 799]]);
        expect((await quote(S.slice(0, 3), 6)).rigs.map((r) => r.amount)).toEqual([1615, 967, 643]);
        expect((await rpc('drillrig_my_rewards', '$1', [co])).plan).toEqual({ founding: true, month: [299, 179, 119, 99], year: [2499, 1499, 999, 799], order: S, half: Object.fromEntries(S.map((x) => [x, 12])) });
    });
    it('one payment for six rigs gives each of them the whole time', async () => {
        await pay(S, 12);
        for (const id of S) { expect(await paid(id)).toBeGreaterThan(364); expect(await paid(id)).toBeLessThan(367); }
        await pay([S[4]], 12);
        expect(await paid(S[4])).toBeGreaterThan(728);
    });
    it('the first rig is hidden: the ones after it move up, the popup says the days that come, and all comes back', async () => {
        await pay(S, 12);
        const all = await worth(); const was = await Promise.all(S.map(paid)); const c = await check(S[0]);
        expect(c.price.steps).toEqual([299, 179, 119, 99]);
        expect(c.rigs.map((r) => [r.was, r.step])).toEqual([[2, 1], [3, 2], [4, 3], [5, 4], [6, 5]]);
        await hide(S[0], S[5]);
        for (const r of c.rigs) expect(Math.abs(Date.parse(r.id === S[5] ? r.then : r.after) - await end(r.id)), r.name).toBeLessThan(5000);
        expect(await paid(S[4])).toBe(was[4]); // fifth to fourth: the same price
        expect(Math.abs(await worth() - all)).toBeLessThan(20);
        await show(S[0]);
        for (const [i, id] of S.entries()) expect(Math.abs(await paid(id) - was[i])).toBeLessThanOrEqual(1);
    });
    it('no order of hiding and showing makes or loses a rupee', async () => {
        await pay(S, 12); await pay([S[1], S[3]], 6);
        const all = await worth(); let seed = 11; const rnd = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; };
        for (let i = 0; i < 60; i++) {
            const g = await rows('select id, archived_at from drillrig.rig where company_id=$1 order by created_at, id', [co]);
            const x = g[rnd(6)]; const on = g.filter((y) => !y.archived_at && y.id !== x.id);
            if (x.archived_at) await show(x.id); else if (on.length) await hide(x.id, on[rnd(on.length)].id);
            await db.exec(`update drillrig.rig_move set at = at - interval '31 days'`);
            expect(Math.abs(await worth() - all), `step ${i}`).toBeLessThan(200);
        }
    });
    it('paid for the third place, checked after the first rig was hidden: the money counts, not the place of today', async () => {
        const id = await pay([S[2]].concat(S[0], S[1]), 1, false);
        expect((await rows('select rig_ids, rig_steps from drillrig.payment where id=$1', [id]))[0].rig_steps.map((s, i) => [s, i])).toHaveLength(3);
        await hide(S[0], S[5]); await confirm(id);
        const d = await paid(S[2]); // a month at 119 is about 20 days at 179
        expect(d).toBeGreaterThan(17); expect(d).toBeLessThan(22);
        await show(S[0]);
        expect(await paid(S[2])).toBeGreaterThan(27); expect(await paid(S[2])).toBeLessThan(33);
    });
    it('an earlier rig that has ended is paid too, or hidden; where the price is the same it does not matter', async () => {
        await pay(S.slice(0, 2), 12);
        expect(await quote([S[3]])).toMatchObject({ ok: false, first: 'Rig 3' });
        expect((await quote([S[2], S[3]])).ok).toBe(true);
        await pay([S[2]], 12);
        expect((await quote([S[5]])).sum).toBe(799); // the fourth and the fifth have ended, the same 799
    });
    it('switched off: no price is told, nothing can be asked to pay', async () => {
        await db.exec('update drillrig.plan_settings set fee_on = false');
        expect(await quote(S)).toEqual({ ok: false, error: 'There is no fee yet. Everything is free now.' });
        expect((await rpc('drillrig_my_rewards', '$1', [co])).plan).toEqual({ founding: true, month: null, year: null, order: S, half: Object.fromEntries(S.map((x) => [x, 12])) });
    });
    it('prices that go up, are empty, or do not fit together are refused', async () => {
        for (const v of ["month_inr = '{299,300,119,99}'", "month_inr = '{}'", "month_inr = '{299,179}'", "year_inr = '{2499,null,999,799}'", "month_inr = '{299,179,119,0}'", 'year_inr = null']) await expect(db.exec(`update drillrig.plan_settings set ${v}`), v).rejects.toThrow(/plan_steps_ok|null value/);
    });
    it('phones cannot call the inside functions', async () => {
        await db.exec('set role authenticated');
        for (const f of ['drillrig.step_price(1, 1)', `drillrig.pay_extend('${co}', array['${S[0]}']::uuid[], 12, array[1])`, `(select count(*) from drillrig.rig_steps('${co}'))`]) await expect(db.query(`select ${f}`)).rejects.toThrow(/permission denied/);
        await db.exec('reset role');
    });
});

// Owner, 26 Dec 2026: "if somebody makes 2 rigs and hides one, the date must not increase; only paying may increase it".
describe('0075 hiding and showing never adds a day', () => {
    const DAYS = async () => { const m = {}; for (const r of await rows('select g.id, drillrig.days_of(drillrig.paid_left(g)) d, drillrig.paid_count(g) c from drillrig.rig g where company_id=$1', [co])) m[r.id] = r; return m; };
    const sum = (m, k) => Object.values(m).reduce((t, r) => t + Number(r[k]), 0);
    let S;
    beforeAll(async () => { await as(OWN); S = (await rows('select id from drillrig.rig where company_id=$1 order by created_at, id', [co])).map((x) => x.id); });
    beforeEach(async () => { await db.exec(`update drillrig.plan_settings set month_inr = '{359,179,119,99}', year_inr = '{2999,1499,999,799}'`); });

    it('hide two, pay a year for the third as the first, show the two: 365 days stay 365 (they became 1,101)', async () => {
        await db.query('update drillrig.rig set archived_at = now() where company_id = $1 and not (id = any($2::uuid[]))', [co, S.slice(0, 3)]);
        await hide(S[0], S[2]); await hide(S[1], S[2]);
        await pay([S[2]], 12);
        const d = await paid(S[2]); const e = await end(S[2]);
        await show(S[0]); expect(await paid(S[2])).toBe(d);
        await show(S[1]); expect(await paid(S[2])).toBe(d);
        expect(Math.abs(await end(S[2]) - e)).toBeLessThan(2000);
        expect([await paid(S[0]), await paid(S[1])]).toEqual([0, 0]);
    });
    it('hide a paid first rig, its days to the third: 365 there, not 732, and 365 again when it is shown', async () => {
        await pay(S.slice(0, 1), 12); const d = await paid(S[0]);
        expect(await hide(S[0], S[2])).toMatchObject({ days: d, got: d });
        expect(await show(S[0])).toMatchObject({ days: d, got: d });
        expect(await paid(S[2])).toBe(0);
    });
    it('any order of hiding, showing and paying: never more days than were paid, and all come back', async () => {
        await pay(S.slice(0, 4), 12);
        let bought = sum(await DAYS(), 'c'); let seed = 23; const rnd = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; };
        for (let i = 0; i < 80; i++) {
            const g = await rows('select id, archived_at from drillrig.rig where company_id=$1 order by created_at, id', [co]);
            const x = g[rnd(g.length)]; const on = g.filter((y) => !y.archived_at && y.id !== x.id);
            if (i % 20 === 10) { const p = await DAYS(); await db.query('select drillrig.pay_extend($1, $2::uuid[], 1, null)', [co, [x.id]]); const n = await DAYS(); bought = sum(n, 'c'); expect(bought - sum(p, 'c')).toBeLessThanOrEqual(31 * 86400); }
            else if (x.archived_at) await show(x.id); else if (on.length) await hide(x.id, on[rnd(on.length)].id);
            await db.exec(`update drillrig.rig_move set at = at - interval '31 days'`);
            const m = await DAYS();
            expect(sum(m, 'd') * 86400, `step ${i}`).toBeLessThanOrEqual(bought + 86400 * g.length);
            expect(Math.abs(sum(m, 'c') - bought), `days kept, step ${i}`).toBeLessThan(600);
        }
        for (const id of S) await show(id);
        expect(sum(await DAYS(), 'd')).toBeGreaterThan(bought / 86400 - 12);
    });
    it('the days a rig got from a coupon or the free time do not move and do not grow', async () => {
        await db.exec(`update drillrig.rig set trial_ends_at = now() + interval '90 days'`);
        await db.query('select drillrig.extend_rigs($1, 60)', [co]);
        const was = await Promise.all(S.map(end));
        await hide(S[1], S[0]); await show(S[1]); await hide(S[0], S[1]); await show(S[0]);
        expect((await Promise.all(S.map(end))).map((e, i) => Math.abs(e - was[i]) < 2000)).toEqual(S.map(() => true));
    });
    it('30 free days only for the first rig of a business: a further one is free till 31 March 2027, then it starts when it is paid', async () => {
        const r = await rpc('drillrig_save_rig', '$1,null,$2,$3', [co, 'Late rig', 'LATE']);
        const free = Date.parse('2027-03-31T18:29:59Z');
        expect(Math.abs(Date.parse(r.trial_ends_at) - Math.max(free, Date.now()))).toBeLessThan(120000);
        await db.query('delete from drillrig.rig where id = $1', [r.id]);
        const NEW = '00000000-0000-4000-8000-0000000000b9';
        await db.query('insert into auth.users(id,email) values($1,$2)', [NEW, 'b9@x.com']); await as(NEW);
        const c2 = (await rows(`select * from public.drillrig_my_company('Co B','ZZ')`))[0].company_id;
        const t = (await rows('select trial_ends_at t from drillrig.rig where company_id = $1', [c2]))[0].t;
        expect(Date.parse(t)).toBeGreaterThan(Date.now() + 29 * DAY);
        await as(OWN);
    });
    it('the phone hears when a rig was hidden, and cannot call the inside functions', async () => {
        expect((await hide(S[1])).archived_at).toBeTruthy(); expect((await show(S[1])).archived_at).toBe(null);
        await db.exec('set role authenticated');
        for (const f of [`drillrig.set_paid('${S[0]}', 1, 9, 9)`, `drillrig.add_paid('${S[0]}', 9)`, `drillrig.reprice('${co}')`]) await expect(db.query(`select ${f}`)).rejects.toThrow(/permission denied/);
        await db.exec('reset role');
    });
});
