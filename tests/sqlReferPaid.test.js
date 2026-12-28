// The friend pays first, no limit of friends, the same phone on both sides, and the news on the open admin page
// (supabase/drillrig/0065_refer_paid_admin_news.sql) on real Postgres (PGlite).
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { alertMessage } from '../supabase/functions/drillrig-push/messages.js';

const dir = new URL('../supabase/drillrig/', import.meta.url);
const read = (f) => readFileSync(new URL(f, dir), 'utf8');
const id = (n) => `00000000-0000-4000-8000-0000000065${String(n).padStart(2, '0')}`;
const BIG = id(1); const ADMIN = id(2);
let db; let big; let code; let old; let utr = 500000000000;
const as = (uid) => db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [uid]);
const one = async (q, p) => (await db.query(q, p)).rows[0];
const rpc = async (name, args = '', params = []) => Object.values(await one(`select public.${name}(${args}) as r`, params))[0];
const rewards = async (uid, c) => { await as(uid); return rpc('drillrig_my_rewards', '$1', [c]); };
const mine = async (name) => (await rewards(BIG, big)).referrals.find((x) => x.name === name);
const balance = async () => (await rewards(BIG, big)).balance.now;
const today = new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
const bill = (n) => ({ kind: 'bill', id: n, data: { id: n, billNo: n, billDate: today, createdAt: new Date().toISOString(), snapshot: { docType: 'INVOICE', grandTotal: 1000, totalDepth: 540 } } });
const push = (c, rows) => db.query(`select public.drillrig_push($1, $2::jsonb)`, [c, JSON.stringify(rows)]);
let nUser = 10;
async function friend(name) {
    const uid = id(nUser++);
    await db.query(`insert into auth.users (id, email) values ($1, $2)`, [uid, `${uid.slice(-3)}@p.com`]);
    await as(uid);
    const c = (await one(`select * from public.drillrig_my_company($1, 'FR')`, [name])).company_id;
    const r = await rpc('drillrig_use_referral', '$1, $2', [c, code]);
    return { uid, c, r, name };
}
/** 6 bills on 2 days, joined 11 days ago. */
async function finish(f) {
    await as(f.uid); const k = f.uid.slice(-3);
    await db.query(`update drillrig.company set created_at = now() - interval '11 days' where id = $1`, [f.c]);
    await push(f.c, [bill(`${k}1`)]);
    await db.query(`update drillrig.activity set at = at - interval '1 day' where company_id = $1`, [f.c]);
    await push(f.c, [2, 3, 4, 5, 6].map((n) => bill(`${k}${n}`)));
    await db.query('select drillrig.refer_tick()');
}
async function pay(f, amount, ok = true) {
    await as(f.uid);
    const rig = (await one('select id from drillrig.rig where company_id = $1', [f.c])).id;
    const p = await rpc('drillrig_submit_payment', '$1, $2::uuid[], $3, $4, $5', [f.c, [rig], 1, amount, String(++utr)]);
    if (ok !== null) { await as(ADMIN); await rpc('drillrig_admin_confirm_payment', '$1, $2', [p.id, ok]); }
    return p;
}
const seen = async (uid, dev) => { await as(uid); await rpc('drillrig_seen', `$1, 'browser', 'android', '2.129.0'`, [dev]); };
const phoneOn = (c, uid) => db.query(`insert into drillrig.push_sub (company_id, user_id, endpoint, p256dh, auth, send_hour, kinds) values ($1, $2, $3, $4, $5, 8, '{papers}')`, [c, uid, `https://push.example.com/${uid}`, 'k'.repeat(87), 'a'.repeat(22)]);
const told = async () => { const r = (await db.query(`select company_id, kind, data from drillrig.alert_queue where kind = 'refer' order by id`)).rows; await db.exec(`delete from drillrig.alert_queue`); return r; };

beforeAll(async () => {
    db = new PGlite();
    await db.exec(`
        create role anon; create role authenticated; create role service_role;
        create schema auth;
        create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz default now(),
            raw_user_meta_data jsonb default '{}', created_at timestamptz default now(), last_sign_in_at timestamptz default now());
        create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
        insert into auth.users (id, email) values ('${BIG}', 'big@p.com'), ('${ADMIN}', 'adm@p.com');
    `);
    const files = readdirSync(dir).filter((f) => /^00\d\d_.*\.sql$/.test(f) && f !== '0002_soft_delete_and_size_limit.sql').sort();
    for (const f of files) {
        if (/^0065/.test(f)) { // somebody who joined before the new rule
            await db.exec(`insert into drillrig.admin (user_id) values ('${ADMIN}'); update drillrig.reward_settings set max_rewards = 12`);
            await as(BIG);
            big = (await one(`select * from public.drillrig_my_company('Sri Murugan Borewells', 'SM')`)).company_id;
            code = (await rpc('drillrig_my_rewards', '$1', [big])).code;
            old = await friend('Before the rule');
            await db.exec(read(f));
        }
        await db.exec(read(f)); // 0065 twice: safe to run again
    }
}, 120000);

describe('0065 the friend pays first', () => {
    it('no limit in a year, ₹300 must be paid; the app gets both, and no double', async () => {
        const r = await rewards(BIG, big);
        expect(r.rules).toMatchObject({ you: 300, friend: 150, min_bills: 6, min_days: 10, min_paid: 300, max: 0 });
        expect(r.me).toEqual({ done: 0, left: 1000, each: 300, next_double: false });
        await db.exec('update drillrig.reward_settings set max_rewards = 5'); await db.exec(read('0065_refer_paid_admin_news.sql')); for (const f of ['0070_pay_by_paise.sql', '0071_pay_by_time.sql', '0078_one_date.sql']) await db.exec(read(f)); // 0078 has the newer drillrig_my_rewards
        expect((await one('select max_rewards as m from drillrig.reward_settings')).m).toBe(5); // running it again keeps what the admin chose
        await db.exec('update drillrig.reward_settings set max_rewards = 0');
    });
    it('somebody who joined before keeps the promise: no payment asked', async () => {
        expect(await mine('Before the rule')).toMatchObject({ need_paid: 0, paid: true });
        await finish(old);
        expect(await balance()).toBe(300);
        expect(await mine('Before the rule')).toMatchObject({ status: 'rewarded', rupees: 300 });
    });
    it('bills and days done: the friend gets ₹150 at once, the referrer sees that only the payment is left', async () => {
        await phoneOn(big, BIG);
        const f = await friend('Ravi Borewells');
        expect((await told())[0].data).toMatchObject({ step: 'joined', pay: true, need: 6, use_days: 10, rupees: 300 });
        expect(await mine(f.name)).toMatchObject({ status: 'pending', bills: 0, need_paid: 300, paid: false, check: false });
        await finish(f); await db.query('select drillrig.refer_tick()'); // the clock again: nothing twice
        expect((await told()).map((x) => x.data)).toEqual([{ step: 'pay', name: 'Ravi Borewells', rupees: 300 }]);
        expect(await mine(f.name)).toMatchObject({ status: 'pending', bills: 6, paid: false, rupees: 0 });
        expect(await balance()).toBe(300);
        const his = await rewards(f.uid, f.c);
        expect(his.balance.now).toBe(150);
        expect(his.referred_by).toMatchObject({ status: 'rewarded', rupees: 150 });
        // ₹150 paid, then a payment that was not found, then the rest: only money that came counts
        await pay(f, 150); expect(await mine(f.name)).toMatchObject({ status: 'pending', paid: false });
        await pay(f, 500, false); expect((await mine(f.name)).paid).toBe(false);
        const p = await pay(f, 150, null); expect((await mine(f.name)).paid).toBe(false); // sent, not checked yet
        await told();
        await as(ADMIN); await rpc('drillrig_admin_confirm_payment', '$1, true', [p.id]);
        expect((await told()).map((x) => x.data)).toEqual([{ step: 'done', name: 'Ravi Borewells', rupees: 300, pay: true }]); // at once, nobody had to open the page
        expect(await balance()).toBe(600);
        expect((await rewards(f.uid, f.c)).balance.list.filter((e) => e.kind === 'gift')).toHaveLength(1);
        await pay(f, 900); expect(await balance()).toBe(600); // once
    });
    it('a coupon or My balance is not a payment', async () => {
        const f = await friend('Free months'); await finish(f);
        await db.query(`insert into drillrig.payment (company_id, rig_ids, months, amount, balance_used, status, created_by) select $1, array_agg(g.id), 1, 0, 5000, 'confirmed', $2 from drillrig.rig g where g.company_id = $1`, [f.c, f.uid]);
        expect((await mine(f.name)).paid).toBe(false);
    });
    it('paid before the bills are done: waits for the bills, then both at once', async () => {
        const f = await friend('Paid early'); const b = await balance();
        await pay(f, 300);
        expect(await mine(f.name)).toMatchObject({ status: 'pending', paid: true, bills: 0 }); expect(await balance()).toBe(b);
        await finish(f);
        expect(await mine(f.name)).toMatchObject({ status: 'rewarded', rupees: 300 }); expect(await balance()).toBe(b + 300);
        expect((await rewards(f.uid, f.c)).balance.now).toBe(150);
    });
    it('13 friends in one year: every one gives ₹300', async () => {
        const b = await balance();
        for (let i = 1; i <= 13; i++) { const f = await friend(`Many ${i}`); await finish(f); await pay(f, 300); }
        expect(await balance()).toBe(b + 13 * 300);
        expect((await rewards(BIG, big)).me).toMatchObject({ left: 1000, each: 300 });
    }, 60000);
    it('phone messages', () => {
        const text = (d) => { const m = alertMessage('refer', d); return `${m.title} | ${m.body}`; };
        expect(text({ step: 'joined', name: 'Ravi', need: 6, use_days: 10, pay: true, rupees: 300 })).toBe('Ravi joined with your code | When they make 6 bills, use DrillRig for 10 days and pay for their plan, you get ₹300 off your plan.');
        expect(text({ step: 'pay', name: 'Ravi', rupees: 300 })).toBe('Ravi: payment pending | Their first bills are done. Your ₹300 comes after they pay for their plan.');
        expect(text({ step: 'done', name: 'Ravi', rupees: 300, pay: true })).toBe('You got ₹300 | Ravi paid for their plan. It is in My balance: use it to buy your DrillRig plan. It cannot be withdrawn.');
    });
});

describe('0065 the same phone on both sides', () => {
    let f;
    it('nothing is given and the admin sees it; it is not rejected by itself', async () => {
        f = await friend('Two mails'); await seen(BIG, 'phone-big-1'); await seen(f.uid, 'phone-big-1');
        const b = await balance();
        await finish(f); await pay(f, 300);
        expect(await mine(f.name)).toMatchObject({ status: 'pending', check: true, paid: true }); expect(await balance()).toBe(b);
        const his = await rewards(f.uid, f.c); expect(his.balance.now).toBe(0); expect(his.referred_by).toMatchObject({ status: 'pending', check: true });
        await as(ADMIN);
        const rows = (await rpc('drillrig_admin_referrals')).rows;
        expect(rows.find((x) => x.referred === 'Two mails')).toMatchObject({ check: true, same_ok: false, bills: 6, paid: 300, need_paid: 300 });
        expect(rows.filter((x) => x.check)).toHaveLength(1);
    });
    it('"It is OK": both get their money; only the admin can say it, and only once', async () => {
        const b = await balance();
        await as(f.uid); await expect(rpc('drillrig_admin_referral_same_ok', '$1', [1])).rejects.toThrow();
        await as(ADMIN);
        const ref = (await rpc('drillrig_admin_referrals')).rows.find((x) => x.referred === 'Two mails').id;
        expect(await rpc('drillrig_admin_referral_same_ok', '$1', [ref])).toMatchObject({ status: 'rewarded', referrer_rupees: 300 });
        await expect(rpc('drillrig_admin_referral_same_ok', '$1', [ref])).rejects.toThrow(/decided already/);
        expect(await balance()).toBe(b + 300); expect((await rewards(f.uid, f.c)).balance.now).toBe(150);
    });
    it('"It is OK" early: no money before the steps are done. "Do not count": never', async () => {
        const g = await friend('Helped by a friend'); await seen(g.uid, 'phone-big-1'); const h = await friend('Same person'); await seen(h.uid, 'phone-big-1');
        await as(ADMIN); const rows = (await rpc('drillrig_admin_referrals')).rows; const at = (n) => rows.find((x) => x.referred === n).id;
        expect(await rpc('drillrig_admin_referral_same_ok', '$1', [at(g.name)])).toMatchObject({ status: 'pending', same_ok: true });
        await rpc('drillrig_admin_referral_decide', '$1, false', [at(h.name)]);
        const b = await balance();
        for (const x of [g, h]) { await finish(x); await pay(x, 300); }
        expect(await balance()).toBe(b + 300); expect((await mine(h.name)).status).toBe('rejected');
    });
    it('"Approve now" gives both at once', async () => {
        const g = await friend('Approved'); const b = await balance(); await as(ADMIN);
        const ref = (await rpc('drillrig_admin_referrals')).rows.find((x) => x.referred === 'Approved').id;
        await rpc('drillrig_admin_referral_decide', '$1, true', [ref]);
        expect(await balance()).toBe(b + 300); expect((await rewards(g.uid, g.c)).balance.now).toBe(150);
    });
    it('the admin changes how much must be paid; friends who joined keep theirs', async () => {
        const g = await friend('Kept'); await as(ADMIN);
        expect(await rpc('drillrig_admin_reward_settings', '$1::jsonb', [JSON.stringify({ min_paid: 1000 })])).toMatchObject({ min_paid: 1000, max_rewards: 0 });
        expect((await mine(g.name)).need_paid).toBe(300); await friend('After'); expect((await mine('After')).need_paid).toBe(1000);
        await db.exec('update drillrig.reward_settings set min_paid = 300');
    });
});

describe('0065 news on the open admin page', () => {
    const news = async (after = null) => { await as(ADMIN); return rpc('drillrig_admin_news', '$1::bigint', [after]); };
    it('a new page starts empty; then what came, oldest first, also when no phone has alerts on', async () => {
        const a = await news(); expect(a.rows).toEqual([]); expect(a.last).toBeGreaterThan(0);
        const uid = id(90); await db.query(`insert into auth.users (id, email) values ($1, 'n@p.com')`, [uid]); await as(uid);
        const c = (await one(`select * from public.drillrig_my_company('Fresh Rigs', 'FR')`)).company_id;
        await push(c, [bill('n1')]); await pay({ uid, c }, 299, null);
        const b = await news(a.last);
        expect(b.rows.map((x) => [x.kind, x.data.business])).toEqual([['adm_user', 'Fresh Rigs'], ['adm_first', 'Fresh Rigs'], ['adm_pay', 'Fresh Rigs']]);
        expect(b.rows[0].data.id).toBe(c); expect(b.last).toBe(b.rows[2].id);
        expect((await news(b.last)).rows).toEqual([]);
        for (const x of b.rows) expect(alertMessage(x.kind, x.data).title).toBeTruthy();
    });
    it('what is off in My messages does not come; old news goes after 7 days', async () => {
        const a = await news(); await db.exec(`update drillrig.admin_alert set payment = false; update drillrig.admin_news set at = now() - interval '8 days'`);
        const g = await friend('Quiet one'); await pay(g, 299, null);
        expect((await news(a.last)).rows.map((x) => x.kind)).toEqual(['adm_user']);
        expect((await one('select count(*)::int as n from drillrig.admin_news')).n).toBe(1);
        await db.exec('update drillrig.admin_alert set payment = true');
    });
    it('only the super admin; the inner parts are closed', async () => {
        await as(BIG); await expect(rpc('drillrig_admin_news', 'null')).rejects.toThrow();
        const inner = (await db.query(`select p.oid::regprocedure::text as f from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'drillrig' and p.proname in ('paid_sum', 'same_phone', 'refer_held', 'settle_referral', 'admin_tell')`)).rows.map((x) => x.f);
        expect(inner).toHaveLength(5);
        for (const fn of [...inner]) expect(await one(`select has_function_privilege('authenticated', '${fn}', 'execute') as a, has_function_privilege('anon', '${fn}', 'execute') as b`), fn).toEqual({ a: false, b: false });
        for (const fn of ['drillrig_admin_news(bigint)', 'drillrig_admin_referral_same_ok(bigint)']) expect((await one(`select has_function_privilege('anon', 'public.${fn}', 'execute') as b`)).b).toBe(false);
        expect(await one(`select has_table_privilege('authenticated', 'drillrig.admin_news', 'select') as a, c.relrowsecurity as r from pg_class c where c.oid = 'drillrig.admin_news'::regclass`)).toEqual({ a: false, r: true });
    });
});
