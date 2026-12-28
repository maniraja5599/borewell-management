// Refer and earn in rupees, My balance, and coupon + balance on a payment (supabase/drillrig/0058_refer_rupees_and_pay.sql)
// on real Postgres (PGlite), and the app's own sum (payMath.js) next to the server's.
// Here friends need no payment (min_paid 0, as before 0065) and the yearly limit is 12; the friend who pays first is in sqlReferPaid.test.js.
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { payQuote } from '../src/features/pay/payMath.js';
import { alertMessage } from '../supabase/functions/drillrig-push/messages.js';

const dir = new URL('../supabase/drillrig/', import.meta.url);
const read = (f) => readFileSync(new URL(f, dir), 'utf8');
const id = (n) => `00000000-0000-4000-8000-0000000002${String(n).padStart(2, '0')}`;
const BIG = id(1); const ADMIN = id(2);
let db; let big; let code; let R;
const as = (uid) => db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [uid]);
const one = async (q, p) => (await db.query(q, p)).rows[0];
const rpc = async (name, args = '', params = []) => Object.values(await one(`select public.${name}(${args}) as r`, params))[0];
const rewards = (c) => rpc('drillrig_my_rewards', '$1', [c]);
const today = new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
const bill = (n) => ({ kind: 'bill', id: n, data: { id: n, billNo: n, billDate: today, createdAt: new Date().toISOString(), snapshot: { docType: 'INVOICE', grandTotal: 1000, totalDepth: 540 } } });
const push = (c, rows) => db.query(`select public.drillrig_push($1, $2::jsonb)`, [c, JSON.stringify(rows)]);
let nUser = 10;
async function friend(name, withCode = code) {
    const uid = id(nUser++);
    await db.query(`insert into auth.users (id, email) values ($1, $2)`, [uid, `${uid.slice(-3)}@y.com`]);
    await as(uid);
    const c = (await one(`select * from public.drillrig_my_company($1, 'FR')`, [name])).company_id;
    return { uid, c, r: withCode ? await rpc('drillrig_use_referral', '$1, $2', [c, withCode]) : null };
}
/** 6 bills on 2 days, joined 10 days ago. */
async function finish(f) {
    await as(f.uid); const k = f.uid.slice(-3);
    await db.query(`update drillrig.company set created_at = now() - interval '11 days' where id = $1`, [f.c]);
    await push(f.c, [bill(`${k}1`)]);
    await db.query(`update drillrig.activity set at = at - interval '1 day' where company_id = $1`, [f.c]);
    await push(f.c, [2, 3, 4, 5, 6].map((n) => bill(`${k}${n}`)));
}
const till = async (rig) => Date.parse((await one(`select greatest(trial_ends_at, coalesce(paid_until, trial_ends_at)) as t from drillrig.rig where id = $1`, [rig])).t);
const setBalance = async (n) => { const now = (await one('select drillrig.balance_of($1) as b', [big])).b; if (n !== now) await db.query(`insert into drillrig.balance_entry (company_id, amount, kind) values ($1, $2, $3)`, [big, n - now, n > now ? 'back' : 'pay']); };
const coupon = async (c, kind, value) => {
    await as(ADMIN); await rpc('drillrig_admin_save_coupon', '$1::jsonb', [JSON.stringify({ code: c, kind, value, ends_at: '2027-12-31T23:59:59+05:30' })]);
    await as(BIG); return rpc('drillrig_redeem_coupon', '$1, $2', [big, c]);
};
const submit = (rigs, months, amount, utr = null) => rpc('drillrig_submit_payment', '$1, $2::uuid[], $3, $4, $5', [big, rigs, months, amount, utr]);
const quote = (rigs, months) => rpc('drillrig_pay_quote', '$1, $2::uuid[], $3', [big, rigs, months]);

beforeAll(async () => {
    db = new PGlite();
    await db.exec(`
        create role anon; create role authenticated; create role service_role;
        create schema auth;
        create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz default now(),
            raw_user_meta_data jsonb default '{}', created_at timestamptz default now(), last_sign_in_at timestamptz default now());
        create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
        insert into auth.users (id, email) values ('${BIG}', 'big@y.com'), ('${ADMIN}', 'adm@y.com');
    `);
    const files = readdirSync(dir).filter((f) => /^00\d\d_.*\.sql$/.test(f) && f !== '0002_soft_delete_and_size_limit.sql').sort();
    for (const f of files) { await db.exec(read(f)); if (/^0058/.test(f)) await db.exec(read(f)); } // safe to run again
    await db.exec(`insert into drillrig.admin (user_id) values ('${ADMIN}'); update drillrig.reward_settings set min_paid = 0, max_rewards = 12`);
    await as(BIG);
    big = (await one(`select * from public.drillrig_my_company('Sri Murugan Borewells', 'SM')`)).company_id;
    for (const n of [2, 3]) await rpc('drillrig_save_rig', 'p_company => $1, p_rig => null, p_name => $2, p_prefix => $3', [big, `Rig ${n}`, `R${n}`]);
    R = (await db.query(`select id from drillrig.rig where company_id = $1 order by created_at, id`, [big])).rows.map((x) => x.id);
    code = (await rewards(big)).code;
}, 120000);

describe('0058 a friend gives rupees', () => {
    it('₹300 and ₹150 after 6 bills and 10 days, once, and no days on any rig', async () => {
        const before = await till(R[0]);
        const f = await friend('Ravi Borewells');
        expect(f.r).toMatchObject({ ok: true, rupees: 150, message: 'Saved. Make 6 bills, use DrillRig for 10 days and you get ₹150 off your DrillRig plan.' });
        let r = await rewards(f.c);
        expect(r.referred_by).toMatchObject({ name: 'Sri Murugan Borewells', status: 'pending', rupees: 150, bills: 0, need: 6 });
        expect(r.balance).toEqual({ now: 0, list: [] });
        await finish(f);
        r = await rewards(f.c);
        expect(r.balance.now).toBe(150);
        expect(r.balance.list[0]).toMatchObject({ kind: 'gift', name: 'Sri Murugan Borewells', amount: 150 });
        await db.query('select drillrig.refer_tick()');
        await as(BIG);
        r = await rewards(big);
        expect(r.balance.now).toBe(300);
        expect(r.referrals[0]).toMatchObject({ name: 'Ravi Borewells', status: 'rewarded', rupees: 300, bills: 6 });
        expect(r.me).toEqual({ done: 1, left: 11, each: 300, next_double: false }); // the same with 3 rigs
        expect(await till(R[0])).toBe(before);
        expect(r.events.filter((e) => e.kind === 'friend')).toEqual([]);
    });
    it('an older app reads that the page is off, never a promise of days', async () => {
        await as(BIG);
        const r = await rewards(big);
        expect(r.settings).toMatchObject({ on: false, referrer_days: 0, referee_days: 0 });
        expect(r.rules).toMatchObject({ on: true, you: 300, friend: 150, min_bills: 6, min_days: 10, max: 12 });
        expect(r.plan).toEqual({ month: null, year: null, order: R, founding: true, half: Object.fromEntries(R.map((x) => [x, 12])) });
    });
    it('friend 3 gives the same ₹300 (no double since 0065); the yearly limit stops the referrer only; 0 = no limit', async () => {
        for (const n of ['Second', 'Third']) await finish(await friend(n));
        await as(BIG);
        expect((await rewards(big)).balance.now).toBe(300 + 300 + 300);
        await db.exec('update drillrig.reward_settings set max_rewards = 3');
        const f = await friend('Fourth'); await finish(f);
        expect((await rewards(f.c)).balance.now).toBe(150);
        await as(BIG);
        expect((await rewards(big)).balance.now).toBe(900);
        await db.exec('update drillrig.reward_settings set max_rewards = 0');
        await finish(await friend('Fifth'));
        await as(BIG);
        expect((await rewards(big)).balance.now).toBe(1200);
        expect((await rewards(big)).me).toMatchObject({ left: 1000, next_double: false, each: 300 });
        await db.exec('update drillrig.reward_settings set max_rewards = 12');
    });
    it('somebody who joined while days were promised still gets those days; a removed business leaves the money', async () => {
        const f = await friend('Old promise');
        await db.query('update drillrig.referral set referee_rupees = 0, referee_days = 15 where referred_company = $1', [f.c]);
        const rig = (await one('select id from drillrig.rig where company_id = $1', [f.c])).id; const t = await till(rig);
        await finish(f);
        expect(Math.round((await till(rig) - t) / 864e5)).toBe(15);
        await db.query('delete from drillrig.company where id = $1', [f.c]);
        await as(BIG);
        const r = await rewards(big);
        expect(r.balance.list[0]).toMatchObject({ kind: 'friend', name: 'Old promise', amount: 300 });
    });
    it('phone messages in rupees, and still right for a message from before', () => {
        const text = (d) => { const m = alertMessage('refer', d); return `${m.title} | ${m.body}`; };
        expect(text({ step: 'joined', name: 'Ravi', need: 6, use_days: 10, rupees: 300 })).toBe('Ravi joined with your code | When they make 6 bills and use DrillRig for 10 days, you get ₹300 off your plan.');
        expect(text({ step: 'done', name: 'Ravi', rupees: 300 })).toBe('You got ₹300 | Ravi made their first bills. It is in My balance: use it to buy your DrillRig plan. It cannot be withdrawn.');
        expect(text({ step: 'done', name: 'Ravi', rupees: 0 })).toMatch(/^Ravi finished \| You reached this year/);
        expect(text({ step: 'gift', name: 'Mani', rupees: 150, days: 0 })).toBe('You got ₹150 | You joined through Mani and made your first bills. It is in My balance.');
        expect(text({ step: 'gift', name: 'Mani', rupees: 0, days: 15 })).toMatch(/^You got 15 free days/);
        expect(text({ step: 'done', name: 'Ravi', days: 20, rigs: 2 })).toMatch(/^You got 20 free days on each rig/);
    });
});

describe('0058 what to pay', () => {
    it('no price: nothing to pay, no sum shown', async () => {
        await as(BIG);
        expect(await quote(R, 6)).toMatchObject({ ok: false, error: expect.stringMatching(/no fee yet/) });
        expect((await submit([R[0]], 1, 0)).error).toMatch(/no fee yet/); // free months are not given either
    });
    it('3 rigs, 6 months, one price of ₹299, early user, coupon 10%, balance ₹300 = ₹1,880', async () => {
        await db.exec(`update drillrig.plan_settings set fee_on = true, month_inr = '{299}', year_inr = '{2499}' where id`);
        await setBalance(300);
        expect((await coupon('RIG10', 'percent', 10)).message).toBe('10% off is saved for your next payment.');
        expect((await rewards(big)).offers).toEqual([{ code: 'RIG10', kind: 'percent', value: 10 }]);
        expect(await quote(R, 6)).toMatchObject({ full: 5382, ahead: 537, sum: 4845, founding: 2423, after: 2422, coupon: { code: 'RIG10', off: 242 }, balance: 300, left: 0, total: 1880 });
        expect((await quote(R, 3)).error).toMatch(/months/);
        expect((await quote([id(99)], 6)).error).toMatch(/not in your business/);
    });
    it('the app and the server give the same sum, for many cases', async () => {
        await coupon('FLAT75', 'flat', 75); await coupon('HALF', 'percent', 12.5);
        const all = (await rewards(big)).offers; expect(all).toHaveLength(3);
        let n = 0;
        for (const [month, year] of [[[1], [9]], [[299, 179, 119, 99], [2499, 1499, 999, 799]], [[333, 211], [2777, 1999]], [[299, 299, 1], [3000, 3000, 7]]]) for (const founding of [true, false]) {
            await db.query('update drillrig.plan_settings set month_inr = $1, year_inr = $2', [month, year]);
            await db.query(`update drillrig.company set created_at = $2 where id = $1`, [big, founding ? '2026-12-01' : '2027-04-02']);
            for (const bal of [0, 151, 100000]) {
                await setBalance(bal);
                for (const rigs of [[R[0]], [R[1]], [R[0], R[1]], [R[2], R[1]], R]) for (const months of [1, 6, 12]) {
                    const q = await quote(rigs, months);
                    const j = payQuote({ rigs: R.map((x) => ({ id: x, picked: rigs.includes(x), ended: false })), months, prices: { month, year }, founding, offers: all, balance: bal });
                    const pick = (x) => [x.rigs, x.count, x.full, x.ahead, x.sum, x.founding, x.after, x.coupon?.code, x.coupon?.off, x.balance, x.left, x.total];
                    expect(pick(j), JSON.stringify({ month, founding, bal, months })).toEqual(pick(q));
                    n++;
                }
            }
        }
        expect(n).toBe(360);
        // Months already paid: only what is left of the first year is half price (SQL 0077).
        await setBalance(0);
        await db.query('update drillrig.company set created_at = $2 where id = $1', [big, '2026-12-01']);
        await db.query(`update drillrig.plan_settings set month_inr = '{359,179,119,99}', year_inr = '{2999,1499,999,799}'`);
        const old = (await db.query('select coalesce(max(id), 0) as id from drillrig.payment')).rows[0].id;
        for (const [k, months, status] of [[0, 9, 'confirmed'], [1, 12, 'pending'], [2, 12, 'rejected']]) await db.query('insert into drillrig.payment (company_id, rig_ids, months, amount, utr, status, created_by) values ($1, $2, $3, 1, $4, $5, $6)', [big, [R[k]], months, `90000000000${k}`, status, BIG]);
        const half = (await rewards(big)).plan.half;
        expect(half).toEqual({ [R[0]]: 3, [R[1]]: 0, [R[2]]: 12 });
        for (const rigs of [[R[0]], [R[1]], [R[2]], [R[0], R[1]], R]) for (const months of [1, 6, 12]) {
            const q = await quote(rigs, months);
            const j = payQuote({ rigs: R.map((x) => ({ id: x, picked: rigs.includes(x), ended: false, half: half[x] })), months, prices: { month: [359, 179, 119, 99], year: [2999, 1499, 999, 799] }, founding: true, offers: all });
            expect([j.sum, j.founding, j.part, j.total], JSON.stringify({ rigs, months })).toEqual([q.sum, q.founding, q.part, q.total]);
        }
        await db.query('delete from drillrig.payment where id > $1', [old]);
        await db.query(`update drillrig.company set created_at = now() where id = $1`, [big]);
        await db.query(`update drillrig.plan_settings set month_inr = '{299}', year_inr = '{2499}'`);
        await db.query('update drillrig.coupon_use set settled_at = now() where company_id = $1', [big]);
        await setBalance(0);
    }, 60000);
});

describe('0058 paying', () => {
    const list = async (status = 'pending') => { await as(ADMIN); const r = await rpc('drillrig_admin_payments', '$1', [status]); await as(BIG); return r; };
    const decide = async (p, ok) => { await as(ADMIN); await rpc('drillrig_admin_confirm_payment', '$1, $2', [p, ok]); await as(BIG); };
    it('UPI for the rest: coupon and balance are used at once; not found gives both back; then it works again', async () => {
        await setBalance(300); await coupon('RIG20', 'percent', 20);
        const q = await quote([R[0]], 6); // 299x6=1794 -179 = 1615, half = 808 off -> 807, 20% = 161, 300
        expect(q).toMatchObject({ after: 807, coupon: { off: 161 }, balance: 300, total: 346 });
        const a = await submit([R[0]], 6, 346, '111111111111');
        expect(a).toMatchObject({ ok: true, paid: false, left: 0 });
        expect(await rewards(big)).toMatchObject({ offers: [], balance: { now: 0 } });
        expect((await list())[0]).toMatchObject({ amount: 346, due: 346, balance_used: 300, parts: { coupon: { code: 'RIG20', off: 161 }, balance: 300, total: 346 } });
        // one coupon for one payment: the next one has none
        expect(await quote([R[1]], 1)).toMatchObject({ coupon: null, balance: 0, total: 149 });
        await as(ADMIN);
        const use = (await one('select coupon_use_id as u from drillrig.payment where id = $1', [a.id])).u;
        await expect(rpc('drillrig_admin_settle_offer', '$1, false', [use])).rejects.toThrow(/used on a payment/);
        await decide(a.id, false);
        const r = await rewards(big);
        expect(r.offers).toHaveLength(1); expect(r.balance.now).toBe(300); expect(r.balance.list[0]).toMatchObject({ kind: 'back', amount: 300 });
        const b = await submit([R[0]], 6, 346, '111111111111'); // the same UTR, now right
        expect(b.ok).toBe(true);
        const t = await till(R[0]); await decide(b.id, true);
        expect((await till(R[0]) - t) / 864e5).toBeGreaterThan(180);
        expect((await rewards(big)).balance.now).toBe(0);
        expect((await rewards(big)).events[0]).toMatchObject({ kind: 'paid', amount: 346, balance: 300 });
    });
    it('the balance covers everything: no UPI, no UTR, paid at once; a second tap is not a second month', async () => {
        await setBalance(300);
        const t = await till(R[1]);
        const a = await submit([R[1]], 1, 0);
        expect(a).toMatchObject({ ok: true, paid: true, left: 151 });
        expect(await submit([R[1]], 1, 0)).toEqual(a);
        expect(Math.round((await till(R[1]) - t) / 864e5)).toBeGreaterThan(27); expect(Math.round((await till(R[1]) - t) / 864e5)).toBeLessThan(32);
        expect((await rewards(big)).balance.now).toBe(151);
        expect(await list()).toEqual([]);
        expect((await list('confirmed'))[0]).toMatchObject({ amount: 0, due: 0, balance_used: 149, utr: null });
    });
    it('not enough balance and no UTR: the new sum is said, nothing is used', async () => {
        await setBalance(100);
        expect(await submit([R[2]], 1, 0)).toMatchObject({ ok: false, changed: true, error: 'The amount changed: now ₹49 to pay. Check it again.' });
        expect((await submit([R[2]], 1, 49)).error).toMatch(/12-digit/);
        expect((await rewards(big)).balance.now).toBe(100);
    });
    it('money already sent is never refused: the full amount keeps coupon and balance, a short one shows what was due', async () => {
        await setBalance(100); await coupon('RIG30', 'percent', 30);
        await submit([R[2]], 1, 149, '222222222222'); // an older app, or an older sum
        expect(await rewards(big)).toMatchObject({ balance: { now: 100 }, offers: [{ code: 'RIG30' }] });
        expect((await list())[0]).toMatchObject({ amount: 149, due: 149, balance_used: 0 });
        await submit([R[2]], 1, 1, '333333333333'); // 149 - 45 - 100 = 4 due, 1 paid
        expect((await list())[0]).toMatchObject({ amount: 1, due: 4, balance_used: 100 });
        expect((await submit([R[2]], 1, 149, '333333333333')).error).toMatch(/already sent/);
    });
    it('two people paying at the same time cannot use one balance twice; it never goes below zero', async () => {
        await setBalance(149);
        await submit([R[0]], 1, 0); expect((await submit([R[2]], 1, 0)).changed).toBe(true);
        expect((await one('select drillrig.balance_of($1) as b', [big])).b).toBe(0);
    });
    it('only the owner; nobody reads or calls the inner parts', async () => {
        const f = await friend('Stranger', null);
        await as(f.uid);
        await expect(quote(R, 1)).rejects.toThrow(/owner/i);
        await expect(submit([R[0]], 1, 0)).rejects.toThrow(/owner/i);
        const inner = (await db.query(`select p.oid::regprocedure::text as f from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'drillrig'
            and p.proname in ('balance_of', 'is_founding', 'refer_done', 'pay_sum', 'pay_rigs_problem', 'pay_extend', 'settle_referral')`)).rows.map((x) => x.f);
        expect(inner).toHaveLength(7);
        for (const fn of inner) expect(await one(`select has_function_privilege('authenticated', '${fn}', 'execute') as a, has_function_privilege('anon', '${fn}', 'execute') as b`), fn).toEqual({ a: false, b: false });
        for (const fn of ['drillrig_pay_quote(uuid,uuid[],integer)', 'drillrig_submit_payment(uuid,uuid[],integer,integer,text)']) expect((await one(`select has_function_privilege('anon', 'public.${fn}', 'execute') as b`)).b).toBe(false);
        for (const t of ['balance_entry', 'plan_settings']) expect(await one(`select has_table_privilege('authenticated', 'drillrig.${t}', 'select') as a, c.relrowsecurity as r from pg_class c where c.oid = 'drillrig.${t}'::regclass`)).toEqual({ a: false, r: true });
    });
    it('the admin changes the rupees; both lists show them', async () => {
        await as(ADMIN);
        expect(await rpc('drillrig_admin_reward_settings', '$1::jsonb', [JSON.stringify({ referrer_rupees: 250, referee_rupees: 100 })])).toMatchObject({ referrer_rupees: 250, referee_rupees: 100, min_bills: 6 });
        const r = await rpc('drillrig_admin_referrals');
        expect(r.rows.at(-1)).toMatchObject({ referred: 'Ravi Borewells', referrer_rupees: 300, referee_rupees: 150 });
        expect(r.top[0]).toMatchObject({ name: 'Sri Murugan Borewells', rupees: 1200 });
        const f = await friend('New rule');
        expect(f.r.rupees).toBe(100);
    });
});
