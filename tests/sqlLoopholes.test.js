// The loopholes closed by supabase/drillrig/0037_close_loopholes.sql, tried on real Postgres (PGlite).
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const dir = new URL('../supabase/drillrig/', import.meta.url);
const [OWN, MGR, OFF, STR] = ['a1', 'a2', 'a3', 'a5'].map((n) => `00000000-0000-4000-8000-0000000000${n}`);
let db; let co; let rig;
const as = (u) => db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [u]);
const rows = async (s, p) => (await db.query(s, p)).rows;
const rpc = async (n, a, p) => Object.values((await rows(`select public.${n}(${a}) r`, p))[0])[0];
const push = async (uid, ...list) => { await as(uid); return (await rpc('drillrig_push', '$1,$2::jsonb', [co, JSON.stringify(list)])).rejected.map((x) => x.reason); };
const OLD = '2026-01-01T10:00:00Z';
const pay = (id, amount, more = {}) => ({ id, amount, createdAt: OLD, ...more });
const bill = (id, payments, more = {}) => ({ kind: 'bill', id, data: { id, rigId: rig, billNo: `A-${id}`, snapshot: { docType: 'INVOICE', grandTotal: 90000 }, payments, ...more } });
const KEY = { k: 'B'.repeat(80), a: 'C'.repeat(22) };
const savePush = (url) => rpc('drillrig_push_save', '$1,$2,$3,$4,8,$5::text[]', [co, url, KEY.k, KEY.a, ['stock']]);

beforeAll(async () => {
    db = new PGlite();
    await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth;
      create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz default now(), raw_user_meta_data jsonb default '{}', created_at timestamptz default now(), last_sign_in_at timestamptz default now());
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;`);
    for (const u of [OWN, MGR, OFF, STR]) await db.query('insert into auth.users(id,email,raw_user_meta_data) values($1,$2,$3)', [u, `${u.slice(-2)}@x.com`, { full_name: `Name ${u.slice(-2)}` }]);
    for (const f of readdirSync(dir).filter((x) => /^00\d\d_.*\.sql$/.test(x) && !/^(0002|0036)/.test(x)).sort()) await db.exec(readFileSync(new URL(f, dir), 'utf8'));
    for (const f of ['0037_close_loopholes.sql', '0074_spend_alert.sql']) await db.exec(readFileSync(new URL(f, dir), 'utf8')); // safe to run again; 0074 takes the place of the old drillrig_push_save
    await as(OWN);
    const c = (await rows(`select * from public.drillrig_my_company('Co A','A')`))[0]; co = c.company_id; rig = c.rigs[0].id;
    for (const [u, role, perms, ph] of [[MGR, 'manager', {}, '9840011111'], [OFF, 'office', { team: true, bills: true }, '9840022222']]) {
        await as(OWN);
        const inv = await rpc('drillrig_invite_link', '$1,$2,$3,$4,$5::uuid[],$6::jsonb', [co, ph, 'x', role, [rig], JSON.stringify(perms)]);
        await as(u); await rpc('drillrig_join_with_code', '$1', [inv.code]);
    }
}, 120000);

describe('0037 closes the loopholes', () => {
    it('office staff do not see the code of an owner invitation; the owner and manager codes still show', async () => {
        await as(OWN);
        await rpc('drillrig_invite_link', '$1,$2,$3,$4,$5::uuid[],null', [co, '9840099999', 'Partner', 'owner', []]);
        await rpc('drillrig_invite_link', '$1,$2,$3,$4,$5::uuid[],null', [co, '9840088888', 'Mgr', 'manager', [rig]]);
        const codes = async () => Object.fromEntries((await rpc('drillrig_team', '$1', [co])).invites.map((i) => [i.role, !!i.code]));
        expect(await codes()).toEqual({ owner: true, manager: true });
        await as(OFF); expect(await codes()).toEqual({ owner: false, manager: true });
    });

    it('a manager still takes payments and edits a bill, but cannot change or remove a saved payment', async () => {
        await push(OWN, bill('b1', [pay('pay_1', 50000), pay('pay_2', 1000)]));
        expect(await push(MGR, bill('b1', [pay('pay_1', 50000), pay('pay_2', 1000), pay('pay_3', 500)], { custName: 'Raja' }))).toEqual([]);
        expect(await push(MGR, bill('b1', [pay('pay_1', 1), pay('pay_2', 1000), pay('pay_3', 500)]))).toEqual(['role']);
        expect(await push(MGR, bill('b1', [pay('pay_1', 50000), pay('pay_3', 500)]))).toEqual(['role']);
        expect(await push(OWN, bill('b1', [pay('pay_1', 40000), pay('pay_3', 500)]))).toEqual([]);
    });

    it('with "Staff can change payments" on: only inside the hours', async () => {
        await push(OWN, { kind: 'setting', id: 'brand', data: { staffPaymentEdit: { on: true, hours: 24 } } });
        const now = new Date().toISOString();
        await push(OWN, bill('b2', [pay('pay_1', 700, { createdAt: now }), pay('pay_2', 900)]));
        expect(await push(MGR, bill('b2', [pay('pay_1', 800, { createdAt: now }), pay('pay_2', 900)]))).toEqual([]);
        expect(await push(MGR, bill('b2', [pay('pay_1', 800, { createdAt: now }), pay('pay_2', 100, { createdAt: now })]))).toEqual(['role']);
        await push(OWN, { kind: 'setting', id: 'brand', data: { staffPaymentEdit: { on: false, hours: 24 } } });
    });

    it('as in the app: the only advance and the agent commission follow the bill', async () => {
        await push(OWN, bill('b3', [pay('adv_b3', 5000, { isAdvance: true })]), bill('b4', [pay('pay_9', 100), pay('ac', 300, { agentCommission: true })]));
        expect(await push(MGR, bill('b3', [pay('adv_b3', 6000, { isAdvance: true })]), bill('b4', [pay('pay_9', 100), pay('ac', 400, { agentCommission: true })]))).toEqual([]);
    });

    it('staff cannot empty a bill or customer, or bring back a deleted bill', async () => {
        await push(OWN, { kind: 'customer', id: 'c1', data: { id: 'c1', name: 'Raja' } });
        expect(await push(MGR, { kind: 'bill', id: 'b1', data: { id: 'b1' } }, { kind: 'customer', id: 'c1', data: { id: 'c1' } })).toEqual(['role', 'role']);
        expect(await push(MGR, { kind: 'customer', id: 'c1', data: { id: 'c1', name: 'Raja K' } })).toEqual([]);
        await push(OWN, bill('b5', [])); await push(OWN, { kind: 'bill', id: 'b5', deleted: true, data: {} });
        expect(await push(MGR, bill('b5', []))).toEqual(['role']);
        expect(await push(OWN, bill('b5', []))).toEqual([]);
    });

    it('a stranger gets no name for a phone number; your own people still show', async () => {
        await as(OWN); await rpc('drillrig_set_my_phone', '$1', ['9876543210']);
        await as(STR); const c = (await rows(`select * from public.drillrig_my_company('S','S')`))[0].company_id;
        expect(await rpc('drillrig_phone_lookup', '$1,$2', [c, '9876543210'])).toMatchObject({ found: true, name: null });
        await as(OWN); expect(await rpc('drillrig_phone_lookup', '$1,$2', [co, '9840011111'])).toMatchObject({ name: 'Name a2', member_role: 'manager' });
    });

    it('a huge bill number is refused, the next bill still works', async () => {
        const claim = (n) => rpc('drillrig_claim_number', '$1,$2,$3,$4', [co, 'INVOICE', n, rig]);
        await as(MGR); expect(await claim(101)).toBe(101);
        await expect(claim(2147483647)).rejects.toThrow(/too big/);
        await expect(claim(50000)).rejects.toThrow(/too big/);
        expect(await claim(101)).toBe(102);
        await as(OWN); expect(await claim(50000)).toBe(50000);
    });

    it('reminders go only to real phone services, 10 phones per person', async () => {
        await as(OWN);
        for (const bad of ['https://evil.example/aaaaaaaaaaaa', 'https://fcm.googleapis.com.evil.example/x', 'https://evil.example/fcm.googleapis.com/x']) expect((await savePush(bad)).ok).toBe(false);
        for (const good of ['https://web.push.apple.com/QAbcdefgh', 'https://updates.push.services.mozilla.com/wpush/v2/x', 'https://wns2-pn1p.notify.windows.com/w/?token=x']) expect((await savePush(good)).ok).toBe(true);
        for (let i = 0; i < 12; i++) expect((await savePush(`https://fcm.googleapis.com/fcm/send/x${i}`)).ok).toBe(true);
        expect(Number((await rows('select count(*) n from drillrig.push_sub'))[0].n)).toBe(10);
        expect((await rows(`select 1 from drillrig.push_sub where endpoint like '%/x11'`)).length).toBe(1);
    });

    it('an ended rig cannot turn an old bill into a new one, payments still go in; archive + add gives no new free days', async () => {
        await as(OWN);
        await db.query(`update drillrig.rig set trial_ends_at = now() - interval '1 day' where id = $1`, [rig]);
        expect(await push(OWN, bill('b2', [], { billNo: 'A-999', custName: 'New man' }))).toEqual(['subscription']);
        expect(await push(OWN, bill('b2', [pay('pay_7', 10)]))).toEqual([]);
        const r2 = await rpc('drillrig_save_rig', '$1,null,$2,$3', [co, 'Rig 2', 'Z']);
        await rpc('drillrig_archive_rig', '$1,$2,true', [co, rig]);
        const r3 = await rpc('drillrig_save_rig', '$1,null,$2,$3', [co, 'Rig 3', 'Y']);
        expect(r2.active).toBe(true);
        const early = Date.parse('2027-03-31T18:29:59Z');
        expect(Date.parse(r3.trial_ends_at)).toBeLessThanOrEqual(Math.max(early, Date.now() + 60000));
    });
});
