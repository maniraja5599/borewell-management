// The super admin's Today page and phone messages (supabase/drillrig/0062) on real Postgres (PGlite).
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { alertMessage, joinAlerts, shortRupee } from '../supabase/functions/drillrig-push/messages.js';

const dir = new URL('../supabase/drillrig/', import.meta.url);
const id = (i) => `00000000-0000-4000-8000-0000000e${String(i).padStart(4, '0')}`;
const [ADM, OLD, A, B, STAFF, NOBODY] = [0, 1, 2, 3, 4, 5].map(id);
let db; const co = {};
const rows = async (s, p) => (await db.query(s, p)).rows;
const as = (u) => db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [u || '']);
const rpc = async (u, n, a = '', p = []) => { await as(u); return Object.values((await rows(`select public.${n}(${a}) r`, p))[0])[0]; };
const today = (span = 'today') => rpc(ADM, 'drillrig_admin_today', '$1', [span]);
const alerts = (p = null) => rpc(ADM, 'drillrig_admin_alerts', '$1::jsonb', [p && JSON.stringify(p)]);
const queue = (k) => rows(`select kind, only_to, data, not_before from drillrig.alert_queue where kind like $1 order by id`, [k]);
const user = (u, more = {}) => db.query(`insert into auth.users (id, email, created_at) values ($1, $2, $3)`, [u, `${u.slice(-4)}@gmail.com`, more.at || new Date().toISOString()]);
const business = async (u, name) => { await as(u); co[u] = (await rows(`select * from public.drillrig_my_company($1, 'RB')`, [name]))[0].company_id; };
const ago = (days) => new Date(Date.now() - days * 864e5).toISOString();
const bill = (n, o = {}) => ({ kind: 'bill', id: n, data: { id: n, billNo: n, createdAt: o.at || new Date().toISOString(), snapshot: { docType: o.type || 'INVOICE', grandTotal: o.total ?? 100000, totalDepth: o.feet ?? 500 } } });
const push = (u, list) => rpc(u, 'drillrig_push', '$1,$2::jsonb', [co[u], JSON.stringify(list)]);
const phone = (u, n) => db.query(`insert into drillrig.push_sub (company_id, user_id, endpoint, p256dh, auth) values ($1, $2, $3, 'pppppppppppppppppppppppp', 'aaaaaaaaaaaa')`, [co[u], u, `https://push.example.com/adm-${n}`]);
const error = (u, message = 'pdf broke') => rpc(u, 'drillrig_app_error', '$1::jsonb', [JSON.stringify([{ message, place: 'a.js:1', page: 'history', version: '2.128.0', times: 1 }])]);

beforeAll(async () => {
    db = new PGlite();
    await db.exec(`
        create role anon; create role authenticated; create role service_role; create schema auth;
        create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz default now(), raw_user_meta_data jsonb default '{}', created_at timestamptz default now(), last_sign_in_at timestamptz default now());
        create table auth.sessions (id uuid primary key default gen_random_uuid(), user_id uuid, created_at timestamptz default now(), updated_at timestamptz default now(), refreshed_at timestamp, user_agent text);
        create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
        create schema net; create table net.calls (id serial, body jsonb);
        create function net.http_post(url text, headers jsonb, body jsonb, timeout_milliseconds int) returns bigint language sql as $$ insert into net.calls (body) values (body) returning id $$;`);
    const files = readdirSync(dir).filter((x) => /^00\d\d_.*\.sql$/.test(x) && !/^(0002|0036)/.test(x)).sort();
    const run = async (f) => db.exec(readFileSync(new URL(f, dir), 'utf8'));
    for (const f of files.filter((x) => x < '0062')) await run(f);
    // Before 0062: an old business with bills, and the super admin's own test business.
    await user(ADM, { at: ago(90) }); await user(OLD, { at: ago(60) });
    await db.query(`insert into drillrig.admin (user_id) values ($1)`, [ADM]);
    await business(ADM, 'My test'); await business(OLD, 'Old Borewells');
    await push(OLD, [bill('O1', { at: ago(10) }), bill('O2', { at: ago(12) })]);
    await push(ADM, [bill('T1')]);
    await db.query(`update drillrig.company set created_at = $2 where id = $1`, [co[OLD], ago(60)]);
    for (const f of files.filter((x) => x >= '0062')) { await run(f); await run(f); } // safe to run again
    await phone(ADM, 1); await phone(ADM, 2); await phone(OLD, 3);
    await db.exec(`update drillrig.admin_alert set quiet = false where id = 1`); // the tests also run at night
}, 120000);

describe('0062 what comes to the super admin at once', () => {
    beforeEach(() => db.exec('delete from drillrig.alert_queue'));
    it('a business that had bills before is in first_bill already', async () => {
        expect((await rows('select company_id from drillrig.first_bill order by company_id')).map((r) => r.company_id).sort()).toEqual([co[ADM], co[OLD]].sort());
    });
    it('a new business: one message for both phones, only to the super admin; staff and the admin are no news', async () => {
        await user(A); await business(A, 'Sample Rigs');
        await db.query(`insert into drillrig.profile (user_id, phone) values ($1, '+919800000001')`, [A]);
        await user(STAFF); await db.query(`insert into drillrig.member (company_id, user_id, role) values ($1, $2, 'manager')`, [co[A], STAFF]);
        const q = await queue('adm_%');
        expect(q).toMatchObject([{ kind: 'adm_user', only_to: ADM, data: { business: 'Sample Rigs', n: 1 }, not_before: null }]);
        expect(alertMessage('adm_user', q[0].data)).toMatchObject({ title: 'New: Sample Rigs', body: '1st new user today.', url: './admin.html#tab=overview', pic: 'users' });
        await business(ADM, 'My test'); expect(await queue('adm_%')).toHaveLength(1);
    });
    it('the name is typed after the sign-in: one message, with the name (0086)', async () => {
        await user(id(50)); await business(id(50), 'Your Borewell Company');
        let q = await queue('adm_user');
        expect(q).toMatchObject([{ only_to: ADM, data: { business: 'name not typed yet', noname: true } }]);
        expect(q[0].not_before.getTime()).toBeGreaterThan(Date.now() + 14 * 60e3);
        expect(alertMessage('adm_user', q[0].data)).toMatchObject({ title: 'New: name not typed yet' });
        expect(await rows(`select 1 from drillrig.admin_news where data->>'id' = $1`, [co[id(50)]])).toHaveLength(0);
        await business(id(50), 'Your Borewell Company'); expect(await queue('adm_user')).toHaveLength(1); // asked again, still no name
        await business(id(50), 'Sri Typed Rigs');
        q = await queue('adm_user');
        expect(q).toHaveLength(1);
        expect(q[0]).toMatchObject({ only_to: ADM, data: { business: 'Sri Typed Rigs', id: co[id(50)] }, not_before: null });
        expect(q[0].data.noname).toBeUndefined();
        expect(await rows(`select data->>'business' b from drillrig.admin_news where data->>'id' = $1`, [co[id(50)]])).toEqual([{ b: 'Sri Typed Rigs' }]);
        await business(id(50), 'Sri Other Rigs'); expect(await queue('adm_user')).toHaveLength(1); // a new name later is no news
    });
    it('no name typed: two of them come as one with the hour; switch off = nothing; an old one that gets its name is no news (0086)', async () => {
        await user(id(51)); await business(id(51), ''); await user(id(52)); await business(id(52), 'Your Borewell Company');
        const m = joinAlerts(await queue('adm_user'));
        expect(m).toHaveLength(1); expect(m[0].many).toMatchObject({ title: '2 new users', body: 'name not typed yet' });
        await db.query(`update drillrig.company set created_at = $2 where id = $1`, [co[id(51)], ago(3)]);
        await business(id(51), 'Late Rigs'); expect((await queue('adm_user')).filter((r) => r.data.business === 'Late Rigs')).toHaveLength(0);
        await alerts({ person: false }); await db.exec('delete from drillrig.alert_queue');
        await user(id(53)); await business(id(53), 'Your Borewell Company'); await business(id(53), 'Quiet Rigs');
        expect(await queue('adm_user')).toHaveLength(0);
        await alerts({ person: true });
        await db.exec(`alter table drillrig.admin_alert rename to away`); // a broken message never stops the name
        await user(id(54)); await business(id(54), 'Your Borewell Company'); await business(id(54), 'Named Rigs');
        await db.exec(`alter table drillrig.away rename to admin_alert`);
        expect((await rows('select name from drillrig.company where id = $1', [co[id(54)]]))[0].name).toBe('Named Rigs');
        for (const f of ['no_name_yet(text)', 'admin_tell_person(uuid)']) expect((await rows(`select has_function_privilege('authenticated', 'drillrig.${f}', 'execute') c`))[0].c).toBe(false);
        for (const k of [50, 51, 52, 53, 54]) await db.query('delete from drillrig.company where id = $1', [co[id(k)]]);
        await db.exec(`delete from auth.users where id in (${[50, 51, 52, 53, 54].map((k) => `'${id(k)}'`)})`);
    });
    it('the first bill once; more bills only when that switch is on; old bills sent up are not news', async () => {
        await push(A, [bill('B1'), bill('B2')]);
        let q = await queue('adm_%');
        expect(q.map((r) => r.kind)).toEqual(['adm_first']);
        expect(alertMessage('adm_first', { ...q[0].data, minutes: 125 })).toMatchObject({ title: 'First bill: Sample Rigs', body: 'They joined 2 hours ago.', pic: 'sparkles' });
        await alerts({ bill: true });
        await push(A, [bill('B3', { total: 250000, feet: 640 }), bill('B4', { at: ago(30) })]);
        await push(ADM, [bill('T2')]);
        q = await queue('adm_bill');
        expect(q).toHaveLength(1);
        expect(alertMessage('adm_bill', q[0].data)).toMatchObject({ title: 'Bill ₹2,50,000', body: 'Sample Rigs, 640 ft' });
        await push(A, [{ ...bill('B3', { total: 1 }) }]); // a change is not a new bill
        expect(await queue('adm_bill')).toHaveLength(1);
        await alerts({ bill: false });
    });
    it('a payment to check, a ticket, a tester: each at once; switched off = nothing', async () => {
        const rig = (await rows('select id from drillrig.rig where company_id = $1', [co[A]]))[0].id;
        const pay = (utr) => rpc(A, 'drillrig_submit_payment', '$1,$2::uuid[],1,598,$3', [co[A], [rig], utr]);
        expect((await pay('111122223333')).ok).toBe(true);
        await rpc(A, 'drillrig_ticket_send', '$1::jsonb', [JSON.stringify({ kind: 'question', text: 'How do I add a rig?', company: co[A] })]);
        await db.query(`insert into drillrig.tester (user_id) values ($1)`, [A]); // only asked
        await db.query(`update drillrig.tester set answer = 'yes', mail = 'a@gmail.com' where user_id = $1`, [A]);
        await db.query(`update drillrig.tester set mail = 'b@gmail.com' where user_id = $1`, [A]);
        const q = await rows(`select kind, data from drillrig.alert_queue order by id`);
        expect(q.map((r) => r.kind)).toEqual(['adm_pay', 'ticket', 'adm_tester']);
        expect(alertMessage('adm_pay', q[0].data)).toMatchObject({ title: '₹598 payment to check', body: 'Sample Rigs sent the UPI number.', url: './admin.html#tab=payments' });
        expect(alertMessage('adm_tester', q[2].data)).toMatchObject({ title: 'Wants to test: Sample Rigs', url: './admin.html#tab=testers' });
        await db.exec('delete from drillrig.alert_queue');
        await alerts({ payment: false, ticket: false });
        await pay('111122224444'); await rpc(A, 'drillrig_ticket_send', '$1::jsonb', [JSON.stringify({ kind: 'idea', text: 'One more', company: co[A] })]);
        expect(await rows('select 1 from drillrig.alert_queue')).toHaveLength(0);
        await alerts({ payment: true, ticket: true });
    });
    it('an app error: on the second phone, then when twice as many have it; Fixed starts again', async () => {
        for (const i of [20, 21, 22, 23]) await user(id(i), { at: ago(40) });
        const n = async () => (await queue('adm_error')).map((r) => r.data.people);
        await error(id(20)); await error(id(20)); expect(await n()).toEqual([]);
        await error(id(21)); expect(await n()).toEqual([2]);
        await error(id(22)); expect(await n()).toEqual([2]);
        await error(id(23)); expect(await n()).toEqual([2, 4]);
        expect(alertMessage('adm_error', (await queue('adm_error'))[1].data)).toMatchObject({ title: 'App error on 4 phones', body: 'Bills page, version 2.128.0', url: './admin.html#tab=errors' });
        await rpc(ADM, 'drillrig_admin_error_fixed', '$1', ['']);
        await error(id(20)); await error(id(21)); expect(await n()).toEqual([2, 4, 2]);
    });
    it('more than three new users in an hour: the others wait for the hour and come as one', async () => {
        for (let i = 30; i < 36; i++) { await user(id(i)); await business(id(i), `New ${i}`); }
        const q = await queue('adm_user');
        expect(q.map((r) => Boolean(r.data.held))).toEqual([false, false, false, true, true, true]);
        expect(q[3].not_before.getTime()).toBeGreaterThan(Date.now());
        const m = joinAlerts(q);
        expect(m).toHaveLength(4);
        expect(m[3].many).toMatchObject({ title: '3 new users', body: 'New 33, New 34, New 35', pic: 'users' });
    });
    it('the night: from 10 PM to 7 AM only payments and tickets', async () => {
        const at = async (t, hold = false, quiet = true) => (await rows(`select drillrig.admin_when($1::timestamptz, $2, $3) t`, [t, hold, quiet]))[0].t.toISOString();
        const ist = (s) => new Date(`${s}+05:30`).toISOString();
        expect(await at(ist('2026-12-25T21:59:00'))).toBe(ist('2026-12-25T21:59:00'));
        expect(await at(ist('2026-12-25T22:00:00'))).toBe(ist('2026-12-26T07:00:00'));
        expect(await at(ist('2026-12-26T02:10:00'))).toBe(ist('2026-12-26T07:00:00'));
        expect(await at(ist('2026-12-26T07:00:00'))).toBe(ist('2026-12-26T07:00:00'));
        expect(await at(ist('2026-12-25T10:20:00'), true)).toBe(ist('2026-12-25T11:00:00')); // the clock job runs on the full hour in India
        expect(await at(ist('2026-12-25T21:40:00'), true)).toBe(ist('2026-12-26T07:00:00'));
        expect(await at(ist('2026-12-26T02:10:00'), false, false)).toBe(ist('2026-12-26T02:10:00'));
    });
    it('a message that cannot be made never stops a bill or a new business', async () => {
        await db.exec(`alter table drillrig.admin_alert rename to away`);
        await user(id(40)); await business(id(40), 'Still works');
        await push(id(40), [bill('S1')]);
        expect(await rows(`select 1 from drillrig.record where company_id = $1 and kind = 'bill'`, [co[id(40)]])).toHaveLength(1);
        await db.exec(`alter table drillrig.away rename to admin_alert`);
        await db.exec(`delete from auth.users where id = '${id(40)}'`).catch(() => {});
    });
    it('My messages: only on / off of the known ones, only the super admin, in the log', async () => {
        expect(await alerts()).toEqual({ payment: true, ticket: true, person: true, first: true, error: true, tester: true, bill: false, quiet: false, day: true, phones: 2 });
        expect(await alerts({ day: false, tester: false })).toMatchObject({ day: false, tester: false, person: true });
        await alerts({ day: true, tester: true });
        await expect(alerts({ id: true })).rejects.toThrow(/Not a message/);
        await expect(alerts({ person: 'yes' })).rejects.toThrow(/On or off/);
        await expect(rpc(A, 'drillrig_admin_alerts')).rejects.toThrow(/not an admin/);
        await expect(rpc(A, 'drillrig_admin_today', '$1', ['today'])).rejects.toThrow(/not an admin/);
        expect((await rows(`select count(*)::int n from drillrig.admin_log where action = 'alerts_set'`))[0].n).toBeGreaterThan(2);
        const can = await rows(`select p.proname, has_function_privilege('anon', p.oid, 'execute') a, has_function_privilege('authenticated', p.oid, 'execute') b from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where (n.nspname = 'drillrig' and p.proname in ('admin_tell', 'admin_when', 'is_admin_company', 'new_people', 'made_bills', 'span_numbers', 'stopped_businesses', 'bill_made_day', 'day_numbers', 'send_day_message', 'ticket_tell_admin')) or p.proname in ('drillrig_admin_alerts', 'drillrig_admin_today')`);
        expect(can).toHaveLength(13);
        for (const c of can) expect([c.proname, c.a, c.b]).toEqual([c.proname, false, c.proname.startsWith('drillrig_')]);
        for (const t of ['admin_alert', 'first_bill', 'app_error_told']) expect((await rows(`select has_table_privilege('authenticated', 'drillrig.${t}', 'select') c`))[0].c).toBe(false);
    });
});

describe('0062 the Today page', () => {
    it('numbers: without the admin\'s own business and without old bills sent up today', async () => {
        await user(B); await business(B, 'Bee Drilling');
        await push(B, [{ kind: 'setting', id: 'brand', data: { companyName: 'Bee', address: '2, Main Road, Salem 636001' } }, { kind: 'setting', id: 'rateProfiles', data: { list: [] } }]);
        await user(NOBODY);
        await push(OLD, [bill('Q1', { type: 'QUOTATION', total: 999, feet: 100 })]);
        const t = await today();
        // Sample Rigs made B1, B2, B3 (changed to ₹1) today, B4 is 30 days old; Still works one; Old Borewells one
        // quotation (its first bill reached the cloud today, but it is not a new business).
        expect(t.now).toMatchObject({ bills: 5, makers: 3, amount: 300001, feet: 2000, bores: 4, first: 3, first_new: 2 });
        expect(t.now.new).toBe(t.people.length);
        const by = Object.fromEntries(t.people.map((p) => [p.user_id, p]));
        expect(by[A]).toMatchObject({ business: 'Sample Rigs', bills: 4, phone: '+919800000001', role: 'owner' });
        expect(by[B]).toMatchObject({ rates: true, details: true, bills: 0, address: '2, Main Road, Salem 636001' });
        expect(by[STAFF]).toMatchObject({ role: 'manager', business: 'Sample Rigs' });
        expect(by[NOBODY]).toMatchObject({ company_id: null, business: null });
        expect(by[ADM]).toBeUndefined(); expect(by[OLD]).toBeUndefined();
        expect(JSON.stringify(t)).not.toMatch(/My test/);
    });
    it('yesterday, 7 days and month: each with the time before it', async () => {
        const y = await today('yesterday'); expect(y.now).toMatchObject({ bills: 0, amount: 0, new: 0 });
        const w = await today('week'); expect(w.now.bills).toBe(5); expect(w.before.bills).toBe(2); // O1 and O2, 10 and 12 days ago
        const m = await today('month'); expect(m.from.slice(8)).toBe('01'); expect(m.to).toBe((await today()).to);
        await expect(today('year')).rejects.toThrow(/Choose the days/);
    });
    it('no bill for 10 days: on the day it becomes 10 days, with the owner\'s number', async () => {
        await user(id(50), { at: ago(50) }); await business(id(50), 'Quiet Rigs'); await push(id(50), [bill('X1', { at: ago(10) }), bill('X2', { at: ago(25) })]);
        await db.query(`insert into drillrig.profile (user_id, phone) values ($1, '+919800000050')`, [id(50)]);
        const t = await today();
        expect(t.stopped).toEqual([{ company_id: co[id(50)], business: 'Quiet Rigs', last_day: expect.any(String), bills: 2, phone: '+919800000050' }]); // Old Borewells made one today
        expect((await today('yesterday')).stopped).toEqual([]);
    });
    it('9 PM: the same numbers in the message, and who stopped as the second one', async () => {
        await db.exec('delete from drillrig.alert_queue');
        expect((await rpc(ADM, 'drillrig_admin_day_test')).phones).toBe(2);
        const q = await queue('%');
        expect(q.map((r) => r.kind)).toEqual(expect.arrayContaining(['day', 'adm_stopped'])); expect(q).toHaveLength(2);
        const now = (await today()).now;
        expect(q[0].data).toMatchObject(now);
        const m = joinAlerts(q).map((r) => alertMessage(r.kind, r.data));
        expect(m[0]).toMatchObject({ title: `Today: ${now.new} new, 5 bills`, body: '₹3 L billed by 3 businesses, 2,000 ft. 4 made their first bill. 2 payments to check. 1 Play tester to add. 1 app error.', url: './admin.html#tab=overview' });
        expect(m[1]).toMatchObject({ title: '1 stopped using DrillRig', body: 'No bill for 10 days. Tap to call them.', url: './admin.html#tab=overview&to=stopped', pic: 'clock' });
        expect(JSON.stringify(q)).not.toMatch(/Quiet|Sample/);
    });
    it('the words: short rupees', () => {
        expect([0, 85400, 1840000, 13800000, 100000].map(shortRupee)).toEqual(['₹0', '₹85,400', '₹18.4 L', '₹1.4 Cr', '₹1 L']);
    });
});
