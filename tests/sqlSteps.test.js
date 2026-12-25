// Where people stop + the 9 PM message (supabase/drillrig/0042) on real Postgres (PGlite).
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { funnel } from '../src/admin/stepsPage.js';
import { alertMessage, joinAlerts } from '../supabase/functions/drillrig-push/messages.js';

const dir = new URL('../supabase/drillrig/', import.meta.url);
const IDS = Array.from({ length: 9 }, (_, i) => `00000000-0000-4000-8000-0000000000b${i}`);
const [ADM, ONLY, BIZ, DET, CUST, ONE, THREE, STAFF, TESTER] = IDS;
let db; const co = {};
const rows = async (s, p) => (await db.query(s, p)).rows;
const as = (u) => db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [u]);
const rpc = async (n, a = '', p = []) => Object.values((await rows(`select public.${n}(${a}) r`, p))[0])[0];
const push = async (u, list) => { await as(u); await rpc('drillrig_push', '$1,$2::jsonb', [co[u], JSON.stringify(list)]); };
const bill = (id) => ({ kind: 'bill', id, data: { id, billNo: id, snapshot: { grandTotal: 100 } } });
const phone = (u, c, n) => db.query(`insert into drillrig.push_sub (company_id, user_id, endpoint, p256dh, auth) values ($1, $2, $3, 'pppppppppppppppppppppppp', 'aaaaaaaaaaaa')`, [c, u, `https://push.example.com/phone-${n}`]);

beforeAll(async () => {
    db = new PGlite();
    await db.exec(`
        create role anon; create role authenticated; create role service_role; create schema auth;
        create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz default now(), raw_user_meta_data jsonb default '{}', created_at timestamptz default now(), last_sign_in_at timestamptz default now());
        create table auth.sessions (id uuid primary key default gen_random_uuid(), user_id uuid, created_at timestamptz default now(), updated_at timestamptz default now(), refreshed_at timestamp, user_agent text);
        create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
        create schema net; create table net.calls (id serial, body jsonb);
        create function net.http_post(url text, headers jsonb, body jsonb, timeout_milliseconds int) returns bigint language sql as $$ insert into net.calls (body) values (body) returning id $$;`);
    for (const [i, u] of IDS.entries()) await db.query(`insert into auth.users (id, email) values ($1, $2)`, [u, `u${i}@gmail.com`]);
    for (const f of readdirSync(dir).filter((x) => /^00\d\d_.*\.sql$/.test(x) && !/^(0002|0036)/.test(x)).sort()) await db.exec(readFileSync(new URL(f, dir), 'utf8'));
    for (const f of ['0042_steps_and_day_message.sql', '0062_admin_alerts_today.sql']) await db.exec(readFileSync(new URL(f, dir), 'utf8')); // safe to run again (0062 has the newer numbers)
    await db.query(`insert into drillrig.admin (user_id) values ($1)`, [ADM]);
    for (const u of [ADM, BIZ, DET, CUST, ONE, THREE]) { await as(u); co[u] = (await rows(`select * from public.drillrig_my_company('Biz', 'RB')`))[0].company_id; }
    await db.query(`insert into drillrig.member (company_id, user_id, role) values ($1, $2, 'manager'), ($3, $4, 'owner')`, [co[ONE], STAFF, co[ADM], TESTER]);
    const brand = { kind: 'setting', id: 'brand', data: { companyName: 'X' } };
    await push(DET, [brand]);
    await push(CUST, [{ kind: 'customer', id: 'c1', data: { id: 'c1', name: 'A' } }]); // company details skipped: still step 4
    await push(ONE, [brand, bill('B1')]);
    await push(THREE, [bill('B1'), bill('B2'), bill('B3')]);
}, 120000);

describe('0042 where people stop', () => {
    it('the last step of every owner and of who only signed in; no staff, no admin business', async () => {
        await as(ADM);
        const by = Object.fromEntries((await rpc('drillrig_admin_steps')).map((p) => [p.user_id, p]));
        expect(Object.fromEntries(Object.entries(by).map(([k, p]) => [k, p.step]))).toEqual({ [ONLY]: 1, [BIZ]: 2, [DET]: 3, [CUST]: 4, [ONE]: 5, [THREE]: 6 });
        expect(by[THREE]).toMatchObject({ bills: 3, business: 'Biz', company_id: co[THREE] });
        expect(by[ONLY]).toMatchObject({ company_id: null, bills: 0 });
    });
    it('funnel: reached, stopped, the worst step', () => {
        const now = Date.parse('2026-12-22T00:00:00Z');
        const at = (step, ago) => ({ step, created_at: new Date(now - ago * 864e5).toISOString() });
        const f = funnel([at(1, 1), at(3, 2), at(3, 3), at(6, 4), at(2, 90)], 30, now);
        expect([f.total, f.steps.map((s) => s.reached), f.worst.n]).toEqual([4, [4, 3, 3, 1, 1, 1], 3]);
        expect(funnel([], 7, now).worst).toBe(null);
        expect(funnel([at(6, 1)], 0, now).worst).toBe(null);
    });
});

describe('0042 the 9 PM message', () => {
    const queue = () => rows(`select company_id, only_to, data from drillrig.alert_queue where kind = 'day' order by id`);
    it('no phone: nothing is sent', async () => {
        await as(ADM);
        expect(await rpc('drillrig_admin_day_message')).toEqual({ on: true, phones: 0 });
        expect(await rpc('drillrig_admin_day_test')).toEqual({ phones: 0 });
        expect(await queue()).toEqual([]);
    });
    it('the clock sends once a day, only to the super admin, the same numbers as the Usage page', async () => {
        await db.exec(`update drillrig.day_message set sent_day = null`);
        await phone(ADM, co[ADM], 1); await phone(ADM, co[ADM], 2); await phone(ONE, co[ONE], 3);
        expect((await rows(`select drillrig.day_message_tick() n`))[0].n).toBe(2);
        expect((await rows(`select drillrig.day_message_tick() n`))[0].n).toBe(0);
        const q = await queue();
        expect(q).toHaveLength(1); // one line for the business: both phones get it
        expect(q[0].only_to).toBe(ADM);
        await as(ADM);
        const u = await rpc('drillrig_admin_usage');
        expect(q[0].data).toMatchObject({ came: u.people.filter((p) => p.today).length, bills: u.people.reduce((n, p) => n + p.bills1, 0), makers: 2, payments: 0, testers: 0 });
        expect(q[0].data.bills).toBe(4);
        expect(q[0].data.new).toBe(u.daily.at(-1).new + 1); // + who signed in and has no business yet (0062)
    });
    it('switched off: the clock sends nothing; Send now still does; both changes are in the log', async () => {
        await as(ADM);
        expect((await rpc('drillrig_admin_day_message', '$1', [false])).on).toBe(false);
        await db.exec(`update drillrig.day_message set sent_day = null`);
        expect((await rows(`select drillrig.day_message_tick() n`))[0].n).toBe(0);
        expect((await rpc('drillrig_admin_day_test')).phones).toBe(2);
        expect((await rpc('drillrig_admin_day_message', '$1', [true])).on).toBe(true);
        expect((await rows(`select action from drillrig.admin_log where action like 'day_message%' order by id`)).map((r) => r.action)).toEqual(['day_message_off', 'day_message_on']);
    });
    it('only the super admin', async () => {
        await as(ONE);
        for (const f of ['drillrig_admin_steps', 'drillrig_admin_day_message', 'drillrig_admin_day_test']) await expect(rpc(f)).rejects.toThrow(/not an admin/);
        const can = await rows(`select p.proname, has_function_privilege('anon', p.oid, 'execute') a, has_function_privilege('authenticated', p.oid, 'execute') b from pg_proc p
            where p.proname in ('drillrig_admin_steps', 'drillrig_admin_day_message', 'drillrig_admin_day_test', 'day_numbers', 'admin_phones', 'send_day_message', 'day_message_tick')`);
        expect(can).toHaveLength(7);
        for (const c of can) expect([c.proname, c.a, c.b]).toEqual([c.proname, false, c.proname.startsWith('drillrig_')]);
        expect((await rows(`select has_table_privilege('authenticated', 'drillrig.day_message', 'select') c`))[0].c).toBe(false);
    });
    it('the words: counts only', () => {
        expect(alertMessage('day', { came: 12, new: 2, bills: 8, makers: 4, amount: 1840000, feet: 14820, first: 2, payments: 1, testers: 0 })).toMatchObject({ title: 'Today: 2 new, 8 bills', body: '₹18.4 L billed by 4 businesses, 14,820 ft. 2 made their first bill. 1 payment to check.', url: './admin.html#tab=overview' });
        expect(alertMessage('day', { came: 1, new: 0, bills: 1, makers: 1 })).toMatchObject({ title: 'Today: 0 new, 1 bill', body: 'By 1 business.' });
        expect(alertMessage('day', {})).toMatchObject({ title: 'Today: 0 new, 0 bills', body: '0 people opened the app.' });
        expect(joinAlerts([{ kind: 'day', data: {} }])).toHaveLength(1);
    });
});
