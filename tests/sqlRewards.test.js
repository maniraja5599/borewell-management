// Validity, analytics, coupons and referrals (supabase/drillrig/0021_validity_coupons_referrals.sql) on real Postgres (PGlite).
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const dir = new URL('../supabase/drillrig/', import.meta.url);
const sql = (f) => readFileSync(new URL(f, dir), 'utf8');
const ADMIN = '00000000-0000-4000-8000-0000000000c1';
const OWNER = '00000000-0000-4000-8000-0000000000c2';
const OWNER2 = '00000000-0000-4000-8000-0000000000c3';
const OWNER3 = '00000000-0000-4000-8000-0000000000c4';

let db;
let murugan;
let ganesh;
let kaveri;
const as = (uid) => db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [uid]);
const one = async (q, p) => (await db.query(q, p)).rows[0];
const rpc = async (name, args = '', params = []) => Object.values(await one(`select public.${name}(${args}) as r`, params))[0];
const validUntil = async (company) => Date.parse((await one(
    `select max(greatest(trial_ends_at, coalesce(paid_until, trial_ends_at))) as v from drillrig.rig where company_id = $1 and archived_at is null`, [company])).v);
const DAY = 864e5;
const END = new Date(Date.now() + 60 * 864e5).toISOString(); // 0023: coupons need an end date

beforeAll(async () => {
    db = new PGlite();
    await db.exec(`
        create role anon; create role authenticated; create role service_role;
        create schema auth;
        create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz default now(),
            raw_user_meta_data jsonb default '{}', created_at timestamptz default now(), last_sign_in_at timestamptz default now());
        create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
        insert into auth.users (id, email) values ('${ADMIN}', 'dev@x.com'), ('${OWNER}', 'murugan@x.com'), ('${OWNER2}', 'ganesh@x.com'), ('${OWNER3}', 'kaveri@x.com');
    `);
    const files = readdirSync(dir).filter((f) => /^00\d\d_.*\.sql$/.test(f) && f !== '0002_soft_delete_and_size_limit.sql').sort();
    for (const f of files) await db.exec(sql(f));
    await db.exec(`insert into drillrig.admin (user_id) values ('${ADMIN}')`);
    await as(OWNER); murugan = (await one(`select * from public.drillrig_my_company('Sri Murugan Borewells', 'SM')`)).company_id;
    await as(OWNER2); ganesh = (await one(`select * from public.drillrig_my_company('Ganesh Drilling', 'GD')`)).company_id;
    await as(OWNER3); kaveri = (await one(`select * from public.drillrig_my_company('Kaveri Rigs', 'KR')`)).company_id;
}, 120000);

describe('0021 coupons', () => {
    it('only admins make coupons', async () => {
        await as(OWNER);
        await expect(rpc('drillrig_admin_save_coupon', '$1::jsonb', [JSON.stringify({ code: 'X1X', kind: 'days', value: 5, ends_at: END })])).rejects.toThrow(/not an admin/);
        await expect(rpc('drillrig_admin_coupons')).rejects.toThrow(/not an admin/);
    });

    it('a days coupon adds days to every rig, once per business, up to its total uses', async () => {
        await as(ADMIN);
        const c = await rpc('drillrig_admin_save_coupon', '$1::jsonb', [JSON.stringify({ code: 'free-30', kind: 'days', value: 30, max_uses: 2, ends_at: END })]);
        expect(c.code).toBe('FREE30');
        await as(OWNER);
        const before = await validUntil(murugan);
        const r = await rpc('drillrig_redeem_coupon', '$1, $2', [murugan, ' free30 ']);
        expect(r.ok).toBe(true);
        expect(r.message).toMatch(/30 free days added to 1 rig/);
        expect(Math.round((await validUntil(murugan) - before) / DAY)).toBe(30);
        expect((await rpc('drillrig_redeem_coupon', '$1, $2', [murugan, 'FREE30'])).error).toMatch(/already used/);
        await as(OWNER2); expect((await rpc('drillrig_redeem_coupon', '$1, $2', [ganesh, 'FREE30'])).ok).toBe(true);
        await as(OWNER3); expect((await rpc('drillrig_redeem_coupon', '$1, $2', [kaveri, 'FREE30'])).error).toMatch(/fully used/);
        await as(ADMIN);
        const list = await rpc('drillrig_admin_coupons');
        expect(list.find((x) => x.code === 'FREE30')).toMatchObject({ uses: 2, days_given: 60 });
    });

    it('wrong, expired, not started, new-only and min-rig rules', async () => {
        await as(ADMIN);
        const past = new Date(Date.now() - DAY).toISOString();
        const future = new Date(Date.now() + DAY).toISOString();
        await rpc('drillrig_admin_save_coupon', '$1::jsonb', [JSON.stringify({ code: 'OLD10', kind: 'days', value: 10, ends_at: past })]);
        await rpc('drillrig_admin_save_coupon', '$1::jsonb', [JSON.stringify({ code: 'SOON10', kind: 'days', value: 10, starts_at: future, ends_at: END })]);
        await rpc('drillrig_admin_save_coupon', '$1::jsonb', [JSON.stringify({ code: 'TWORIGS', kind: 'days', value: 10, min_rigs: 2, ends_at: END })]);
        await rpc('drillrig_admin_save_coupon', '$1::jsonb', [JSON.stringify({ code: 'NEWBIE', kind: 'days', value: 10, new_only_days: 7, ends_at: END })]);
        await db.query(`update drillrig.company set created_at = now() - interval '60 days' where id = $1`, [kaveri]);
        await as(OWNER3);
        expect((await rpc('drillrig_redeem_coupon', '$1, $2', [kaveri, 'NOPE'])).error).toMatch(/not valid/);
        expect((await rpc('drillrig_redeem_coupon', '$1, $2', [kaveri, 'OLD10'])).error).toMatch(/expired/);
        expect((await rpc('drillrig_redeem_coupon', '$1, $2', [kaveri, 'SOON10'])).error).toMatch(/not started/);
        expect((await rpc('drillrig_redeem_coupon', '$1, $2', [kaveri, 'TWORIGS'])).error).toMatch(/at least 2 rigs/);
        expect((await rpc('drillrig_redeem_coupon', '$1, $2', [kaveri, 'NEWBIE'])).error).toMatch(/only for new/);
        await db.query(`update drillrig.company set created_at = now() where id = $1`, [kaveri]);
    });

    it('a percent coupon is saved as an offer the admin marks as given', async () => {
        await as(ADMIN);
        const c = await rpc('drillrig_admin_save_coupon', '$1::jsonb', [JSON.stringify({ code: 'FOUNDER50', kind: 'percent', value: 50, ends_at: END })]);
        await as(OWNER2);
        const before = await validUntil(ganesh);
        const r = await rpc('drillrig_redeem_coupon', '$1, $2', [ganesh, 'FOUNDER50']);
        expect(r.message).toMatch(/50% off/);
        expect(await validUntil(ganesh)).toBe(before);
        await as(ADMIN);
        const uses = await rpc('drillrig_admin_coupon_uses', '$1', [c.id]);
        expect(uses[0]).toMatchObject({ company: 'Ganesh Drilling', discount_kind: 'percent', settled_at: null });
        const s = await rpc('drillrig_admin_settle_offer', '$1, $2', [uses[0].id, true]);
        expect(s.settled_at).toBeTruthy();
        // a used coupon is switched off, not deleted
        expect(await rpc('drillrig_admin_delete_coupon', '$1', [c.id])).toMatchObject({ deleted: false, disabled: true });
        await as(OWNER3);
        expect((await rpc('drillrig_redeem_coupon', '$1, $2', [kaveri, 'FOUNDER50'])).error).toMatch(/not valid/);
    });

    it('only the owner can redeem', async () => {
        await as(OWNER2);
        await expect(rpc('drillrig_redeem_coupon', '$1, $2', [murugan, 'FREE30'])).rejects.toThrow(/Only the owner/);
    });
});

describe('0021 referrals', () => {
    it('a new business uses a code; the referrer gets money once the referee has made enough bills', async () => {
        await as(ADMIN);
        await rpc('drillrig_admin_reward_settings', '$1::jsonb', [JSON.stringify({ referrer_rupees: 300, referee_rupees: 150, min_bills: 1, min_days: 0, min_paid: 0 })]);
        await as(OWNER);
        const mine = await rpc('drillrig_my_rewards', '$1', [murugan]);
        expect(mine.code).toMatch(/^SRIM[A-Z0-9]{4}$/);
        await as(OWNER3);
        const refereeBefore = await validUntil(kaveri);
        const r = await rpc('drillrig_use_referral', '$1, $2', [kaveri, mine.code.toLowerCase()]);
        expect(r).toMatchObject({ ok: true, referrer: 'Sri Murugan Borewells', rupees: 150 });
        expect(Math.round((await validUntil(kaveri) - refereeBefore) / DAY)).toBe(0); // 0044: both get it after the friend's bills
        expect((await rpc('drillrig_use_referral', '$1, $2', [kaveri, mine.code])).error).toMatch(/already saved/);

        await as(OWNER);
        const referrerBefore = await validUntil(murugan);
        let again = await rpc('drillrig_my_rewards', '$1', [murugan]);
        expect(again.referrals[0]).toMatchObject({ name: 'Kaveri Rigs', status: 'pending', bills: 0 });
        await as(OWNER3);
        await db.query(`select public.drillrig_push($1, $2::jsonb)`, [kaveri, JSON.stringify([{ kind: 'bill', id: 'k1', data: { id: 'k1', billNo: 'KR-1', snapshot: { docType: 'INVOICE', grandTotal: 1000 } } }])]);
        await as(OWNER);
        again = await rpc('drillrig_my_rewards', '$1', [murugan]);
        expect(again.referrals[0]).toMatchObject({ status: 'rewarded', rupees: 300 });
        expect(again.balance.now).toBe(300);
        expect(await validUntil(murugan)).toBe(referrerBefore); // 0058: rupees, no days
        expect(await validUntil(kaveri)).toBe(refereeBefore);
    });

    it('own code, old businesses and wrong codes are refused', async () => {
        await as(OWNER2);
        const g = await rpc('drillrig_my_rewards', '$1', [ganesh]);
        expect((await rpc('drillrig_use_referral', '$1, $2', [ganesh, g.code])).error).toMatch(/own referral code/);
        expect((await rpc('drillrig_use_referral', '$1, $2', [ganesh, 'ZZZZ9999'])).error).toMatch(/not valid/);
        await db.query(`update drillrig.company set created_at = now() - interval '90 days' where id = $1`, [ganesh]);
        const murugan_code = (await one(`select ref_code from drillrig.company where id = $1`, [murugan])).ref_code;
        expect((await rpc('drillrig_use_referral', '$1, $2', [ganesh, murugan_code])).error).toMatch(/first 30 days/);
        expect((await rpc('drillrig_my_rewards', '$1', [ganesh])).can_enter_referral).toBe(false);
    });

    it('admin lists referrals and settings', async () => {
        await as(ADMIN);
        const r = await rpc('drillrig_admin_referrals');
        expect(r.settings).toMatchObject({ referrer_rupees: 300, referee_rupees: 150, min_bills: 1 });
        expect(r.rows[0]).toMatchObject({ referrer: 'Sri Murugan Borewells', referred: 'Kaveri Rigs', status: 'rewarded', referred_bills: 1 });
        expect(r.top[0]).toMatchObject({ name: 'Sri Murugan Borewells', count: 1, rewarded: 1, rupees: 300 });
    });
});

describe('0021 validity and analytics', () => {
    it('admin sees every rig with its validity and can add or take off days', async () => {
        await as(OWNER);
        await expect(rpc('drillrig_admin_rigs')).rejects.toThrow(/not an admin/);
        await as(ADMIN);
        const rigs = await rpc('drillrig_admin_rigs');
        expect(rigs).toHaveLength(3);
        expect(rigs.find((g) => g.company === 'Ganesh Drilling')).toMatchObject({ owner_email: 'ganesh@x.com', offers: 0 });
        const before = await validUntil(kaveri);
        expect(await rpc('drillrig_admin_extend', '$1, null, $2', [kaveri, 90])).toMatchObject({ rigs: 1, days: 90 });
        expect(Math.round((await validUntil(kaveri) - before) / DAY)).toBe(90);
        await rpc('drillrig_admin_extend', '$1, null, $2', [kaveri, -10]);
        expect(Math.round((await validUntil(kaveri) - before) / DAY)).toBe(80);
        await expect(rpc('drillrig_admin_extend', '$1, null, $2', [kaveri, 0])).rejects.toThrow(/days must be/);
        const log = await rpc('drillrig_admin_log');
        expect(log.some((l) => l.action === 'extend')).toBe(true);
    });

    it('analytics counts users, businesses and bills', async () => {
        await as(OWNER);
        await expect(rpc('drillrig_admin_analytics')).rejects.toThrow(/not an admin/);
        await as(ADMIN);
        const a = await rpc('drillrig_admin_analytics', '$1', [14]);
        expect(a.daily).toHaveLength(14);
        expect(a.months).toHaveLength(12);
        expect(a.totals).toMatchObject({ users: 3, businesses: 3, with_bills: 1, rigs_active: 3, referrals_rewarded: 1 });
        expect(a.daily.at(-1).users).toBe(3);
        expect(a.recent_signins.length).toBe(3);
        expect(a.top_30d.length).toBeLessThanOrEqual(5);
    });
});
