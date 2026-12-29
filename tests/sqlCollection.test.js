// The money of each day and "Checked" (supabase/drillrig/0072) on real Postgres (PGlite).
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { dayState, dayName, monthName, monthStep, takenOff } from '../src/admin/collectionPage.js';

const dir = new URL('../supabase/drillrig/', import.meta.url);
const id = (n) => `00000000-0000-4000-8000-0000000e${String(n).padStart(4, '0')}`;
const [ADM, A, B] = [1, 2, 3].map(id);
let db; const co = {}; const rig = {}; let n = 0;
const rows = async (s, p) => (await db.query(s, p)).rows;
const as = (u) => db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [u || '']);
const rpc = async (u, f, a = '', p = []) => { await as(u); return Object.values((await rows(`select public.${f}(${a}) r`, p))[0])[0]; };
const month = (m = null, u = ADM) => rpc(u, 'drillrig_admin_collection', '$1::date', [m]);
const tick = (day, paise, ok = true, u = ADM) => rpc(u, 'drillrig_admin_collection_check', '$1::date,$2::bigint,$3', [day, paise, ok]);
/** A payment: at = when it was sent; mail = when the bank says it came. */
async function pay(u, amount, at, { paise = null, auto = false, mail = null, status = 'confirmed' } = {}) {
    const utr = amount ? String(700000000000 + (n += 1)) : null;
    const [{ id: p }] = await rows(`insert into drillrig.payment (company_id, rig_ids, months, amount, paise, auto, utr, status, created_by, created_at, decided_at) values ($1, array[$2::uuid], 12, $3, $4, $5, $6, $7, $8, $9, now()) returning id`,
        [co[u], rig[u], amount, paise, auto, utr, status, u, at]);
    if (mail) await db.query(`insert into drillrig.bank_mail (utr, paise, payer, at, sure, status, payment_id) values ($1, $2, 'SELVAM K', $3, true, 'done', $4)`, [utr, paise ?? amount * 100, mail, p]);
    return p;
}
const ist = (day, time) => `${day}T${time}+05:30`;
let D; let M; // a day in the month before this one, and its month

beforeAll(async () => {
    db = new PGlite();
    await db.exec(`
        create role anon; create role authenticated; create role service_role; create schema auth;
        create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz default now(), raw_user_meta_data jsonb default '{}', created_at timestamptz default now(), last_sign_in_at timestamptz default now());
        create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;`);
    for (const f of readdirSync(dir).filter((x) => /^00\d\d_.*\.sql$/.test(x) && !/^(0002|0036)/.test(x)).sort()) await db.exec(readFileSync(new URL(f, dir), 'utf8'));
    for (const f of ['0072_collection.sql', '0084_coupon_names.sql']) await db.exec(readFileSync(new URL(f, dir), 'utf8')); // safe to run again
    for (const u of [ADM, A, B]) await db.query(`insert into auth.users (id, email) values ($1, $2)`, [u, `${u.slice(-3)}@z.com`]);
    await db.query(`insert into drillrig.admin (user_id) values ($1)`, [ADM]);
    for (const [u, name] of [[A, 'Murugan Borewells'], [B, 'Sri Borewells']]) {
        await as(u); co[u] = (await rows(`select * from public.drillrig_my_company($1, 'RB')`, [name]))[0].company_id;
        rig[u] = (await rows(`select id from drillrig.rig where company_id = $1`, [co[u]]))[0].id;
    }
    const today = (await month()).today; M = monthStep(`${today.slice(0, 7)}-01`, -1); D = `${M.slice(0, 7)}-15`;
}, 120000);
beforeEach(async () => { await db.exec('delete from drillrig.bank_mail; delete from drillrig.payment; delete from drillrig.collection_check'); });

describe('0072 the money of each day', () => {
    it('only the super admin, and no table is open', async () => {
        await expect(month(null, A)).rejects.toThrow(); await expect(tick(D, 0, true, A)).rejects.toThrow();
        const open = await rows(`select r, p.proname from pg_proc p join pg_namespace s on s.oid = p.pronamespace, unnest(array['anon', 'authenticated']) r where p.proname in ('collection_of', 'drillrig_admin_collection', 'drillrig_admin_collection_check') and has_function_privilege(r, p.oid, 'execute')`);
        expect(open.map((x) => `${x.r} ${x.proname}`).sort()).toEqual(['authenticated drillrig_admin_collection', 'authenticated drillrig_admin_collection_check']);
        expect((await rows(`select has_table_privilege('authenticated', 'drillrig.collection_check', 'select') x`))[0].x).toBe(false);
    });
    it('nothing yet', async () => { expect(await month(M)).toMatchObject({ month: M, days: [], paise: 0, n: 0 }); });
    it('the day in India the bank says; the paise that came; what is not confirmed or no money stays out', async () => {
        const next = `${M.slice(0, 7)}-16`;
        await pay(A, 1249, ist(next, '09:00:00'), { paise: 124863, auto: true, mail: ist(D, '23:59:00') }); // the bank says the day before
        await pay(B, 1249, ist(D, '10:00:00'), { paise: 124900, mail: ist(D, '10:01:00') });
        await pay(B, 299, ist(next, '00:01:00')); // by hand: when the person sent it
        await pay(A, 500, ist(D, '11:00:00'), { status: 'pending' }); await pay(A, 600, ist(D, '11:00:00'), { status: 'rejected' }); await pay(A, 0, ist(D, '11:00:00'));
        const c = await month(M);
        expect(c.days.map((d) => [d.day, d.paise, d.n])).toEqual([[next, 29900, 1], [D, 249763, 2]]);
        expect(c).toMatchObject({ paise: 279663, n: 3 });
        expect(c.days[1].rows.map((r) => [r.business, r.paise, r.how, r.payer])).toEqual([['Murugan Borewells', 124863, 'auto', 'SELVAM K'], ['Sri Borewells', 124900, 'picked', 'SELVAM K']]);
        expect(c.days[0].rows[0].how).toBe('hand');
    });
    it('0084: a coupon and their balance are named: Collection, My payments, "Who used it"', async () => {
        const [{ id: c }] = await rows(`insert into drillrig.coupon (code, kind, value, ends_at) values ('RIG10', 'percent', 10, now() + interval '30 days') returning id`);
        const [{ id: u }] = await rows(`insert into drillrig.coupon_use (coupon_id, company_id, user_id, days_added, discount_kind, discount_value, settled_at) values ($1, $2, $3, 0, 'percent', 10, now()) returning id`, [c, co[A], A]);
        const uses = () => rpc(ADM, 'drillrig_admin_coupon_uses', '$1::uuid', [c]);
        expect((await uses())[0].payment).toBeNull();
        const p = await pay(A, 1498, ist(D, '09:00:00')); await pay(B, 299, ist(D, '08:00:00'));
        await db.query(`update drillrig.payment set coupon_use_id = $2, balance_used = 300, parts = '{"sum":3998,"coupon":{"code":"RIG10","kind":"percent","value":10,"off":200}}' where id = $1`, [p, u]);
        const list = (await month(M)).days[0].rows;
        expect(list.map(takenOff)).toEqual(['Coupon RIG10, 10% off: ₹200. Their balance: ₹300', '']);
        expect((await rpc(A, 'drillrig_my_payments', '$1::uuid', [co[A]]))[0]).toMatchObject({ coupon: 200, coupon_code: 'RIG10', coupon_kind: 'percent', coupon_value: 10, balance: 300 });
        expect((await uses())[0].payment).toMatchObject({ id: p, off: 200, status: 'confirmed' });
        await expect(rpc(A, 'drillrig_admin_coupon_uses', '$1::uuid', [c])).rejects.toThrow(); await expect(rpc(B, 'drillrig_my_payments', '$1::uuid', [co[A]])).rejects.toThrow();
        await db.query('delete from drillrig.payment'); await db.query('delete from drillrig.coupon_use'); await db.query('delete from drillrig.coupon');
    });
    it('the last minute of a month stays in its month', async () => {
        await pay(A, 100, ist(monthStep(M, 1), '00:00:00')); await pay(A, 200, new Date(Date.parse(ist(monthStep(M, 1), '00:00:00')) - 1000).toISOString());
        expect((await month(M)).paise).toBe(20000);
    });
    it('confirmed by hand, but the bank mail said the paise', async () => {
        await pay(A, 1249, ist(D, '09:00:00'), { mail: ist(D, '09:00:00') }); await db.exec('update drillrig.bank_mail set paise = 124855');
        expect((await month(M)).paise).toBe(124855);
    });
    it('checked, then more money comes into that day: it says so; the look is old: not saved', async () => {
        await pay(A, 100, ist(D, '09:00:00'));
        expect(await tick(D, 9999)).toMatchObject({ ok: false, changed: true }); expect(dayState((await month(M)).days[0])).toBe('open');
        expect(await tick(D, 10000)).toEqual({ ok: true }); expect(dayState((await month(M)).days[0])).toBe('ok');
        await pay(B, 50, ist(D, '12:00:00'));
        const d = (await month(M)).days[0]; expect(dayState(d)).toBe('changed'); expect(d.check).toMatchObject({ paise: 10000, n: 1 });
        await tick(D, 15000); expect(dayState((await month(M)).days[0])).toBe('ok');
        await tick(D, 15000, false); expect(dayState((await month(M)).days[0])).toBe('open');
        expect((await rows(`select count(*)::int c from drillrig.collection_check`))[0].c).toBe(0);
        expect((await month(M)).days).toHaveLength(1); // the money itself is untouched
    });
    it('a checked day that lost its money is still shown, as changed', async () => {
        const p = await pay(A, 100, ist(D, '09:00:00')); await tick(D, 10000); await db.query('delete from drillrig.payment where id = $1', [p]);
        const [d] = (await month(M)).days; expect(d).toMatchObject({ day: D, paise: 0, n: 0 }); expect(dayState(d)).toBe('changed');
    });
    it('money nobody was found for shows on its day, not in the sum', async () => {
        await db.query(`insert into drillrig.bank_mail (utr, paise, payer, at, sure) values ('799999999999', 124900, 'KUMAR', $1, true)`, [ist(D, '09:00:00')]);
        expect(await month(M)).toMatchObject({ paise: 0, days: [{ day: D, open: 124900, n: 0, rows: [] }] });
    });
    it('not a day to come, not a month to come, a year back at most', async () => {
        expect(await tick('2099-01-01', 0)).toMatchObject({ ok: false });
        const now = await month('2099-01-01'); expect(now.month).toBe(`${now.today.slice(0, 7)}-01`);
        const old = await month('2001-01-01'); expect(old.month).toBe(old.first);
    });
    it('names', () => {
        expect(dayName('2026-12-26')).toMatch(/^Sat,? 26 Dec$/); expect(monthName('2026-12-01')).toBe('December 2026');
        expect(monthStep('2026-12-01', 1)).toBe('2027-01-01'); expect(monthStep('2027-01-01', -1)).toBe('2026-12-01');
    });
});
