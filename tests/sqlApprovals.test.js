// Instant alerts + "Ask the owner" (supabase/drillrig/0038), tried on real Postgres (PGlite) with a stand-in for pg_net.
import { describe, it, expect, beforeAll } from 'vitest';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const dir = new URL('../supabase/drillrig/', import.meta.url);
const [OWN, MGR, OFF, PAR, STR] = ['a1', 'a2', 'a3', 'a4', 'a5'].map((n) => `00000000-0000-4000-8000-0000000000${n}`);
let db; let co; let rig;
const as = (u) => db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [u]);
const rows = async (s, p) => (await db.query(s, p)).rows;
const rpc = async (n, a, p) => Object.values((await rows(`select public.${n}(${a}) r`, p))[0])[0];
const push = async (uid, ...list) => { await as(uid); return (await rpc('drillrig_push', '$1,$2::jsonb', [co, JSON.stringify(list)])).rejected.map((x) => x.reason); };
const now = () => new Date().toISOString();
const OLD = '2026-01-01T10:00:00Z';
const pay = (id, amount, more = {}) => ({ id, amount, mode: 'Cash', createdAt: OLD, ...more });
const bill = (id, payments = [], more = {}) => ({ kind: 'bill', id, data: { id, rigId: rig, billNo: `A-${id}`, custName: 'Ravi', createdAt: now(), snapshot: { docType: 'INVOICE', grandTotal: 90000, totalDepth: 600, balancePayable: 40000 }, payments, ...more } });
const phone = async (uid, n, kinds) => { await as(uid); return rpc('drillrig_push_save', '$1,$2,$3,$4,8,$5::text[]', [co, `https://fcm.googleapis.com/fcm/send/${n}`, 'B'.repeat(80), `${n}${'C'.repeat(20)}`, kinds]); };
const ask = async (uid, kind, b, ref = '', info = {}) => { await as(uid); return rpc('drillrig_ask', '$1,$2,$3,$4,$5::jsonb', [co, kind, b, ref, JSON.stringify(info)]); };
const decide = async (uid, id, yes) => { await as(uid); return rpc('drillrig_decide', '$1,$2,$3', [co, id, yes]); };
const queue = async (kind) => rows('select * from drillrig.alert_queue where kind = $1 order by id', [kind]);
const pings = async () => Number((await rows('select count(*) n from net.calls'))[0].n);
const setBrand = (data) => push(OWN, { kind: 'setting', id: 'brand', data });

beforeAll(async () => {
    db = new PGlite();
    await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; create schema net;
      create table net.calls (url text, headers jsonb);
      create function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds integer default 5000) returns bigint language sql as $$ insert into net.calls values (url, headers); select 1::bigint $$;
      create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz default now(), raw_user_meta_data jsonb default '{}', created_at timestamptz default now(), last_sign_in_at timestamptz default now());
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;`);
    for (const u of [OWN, MGR, OFF, PAR, STR]) await db.query('insert into auth.users(id,email,raw_user_meta_data) values($1,$2,$3)', [u, `${u.slice(-2)}@x.com`, { full_name: `Name ${u.slice(-2)}` }]);
    for (const f of readdirSync(dir).filter((x) => /^00\d\d_.*\.sql$/.test(x) && !/^(0002|0036)/.test(x)).sort()) await db.exec(readFileSync(new URL(f, dir), 'utf8'));
    for (const f of ['0038_alerts_approvals.sql', '0074_spend_alert.sql']) await db.exec(readFileSync(new URL(f, dir), 'utf8')); // safe to run again; 0074 takes the place of the old drillrig_push_save
    await db.exec(`insert into drillrig.push_config (vapid_public, vapid_private, cron_key) values ('p','s','ck')`);
    await as(OWN);
    const c = (await rows(`select * from public.drillrig_my_company('Co A','A')`))[0]; co = c.company_id; rig = c.rigs[0].id;
    await phone(OWN, 'own', ['bill', 'paid', 'ask', 'joined', 'nonsense']);
    for (const [u, role, perms, ph] of [[MGR, 'manager', {}, '9840011111'], [OFF, 'office', { workers: true }, '9840022222'], [PAR, 'owner', {}, '9840033333']]) {
        await as(OWN);
        const inv = await rpc('drillrig_invite_link', '$1,$2,$3,$4,$5::uuid[],$6::jsonb', [co, ph, 'x', role, [rig], JSON.stringify(perms)]);
        await as(u); await rpc('drillrig_join_with_code', '$1', [inv.code]);
    }
}, 120000);

describe('0038 alerts', () => {
    it('three people joined: three alerts; unknown kinds are not kept', async () => {
        expect((await queue('joined')).map((r) => r.data.role)).toEqual(['manager', 'office', 'owner']);
        expect((await rows('select kinds from drillrig.push_sub'))[0].kinds).toEqual(['bill', 'paid', 'ask', 'joined']);
    });
    it('a manager\'s new bill and payment are queued with their facts; one call per batch', async () => {
        const n = await pings();
        expect(await push(MGR, bill('b1', [pay('adv_1', 50000)], { custLocation: 'Tiruppur' }), bill('b2'))).toEqual([]);
        const q = await queue('bill');
        expect(q).toHaveLength(2);
        expect(q[0].data).toMatchObject({ billNo: 'A-b1', total: 90000, custName: 'Ravi', place: 'Tiruppur', feet: 600, by: 'Name a2', billId: 'b1' });
        expect(await queue('paid')).toHaveLength(0); // the advance is part of the new bill
        expect(await pings()).toBe(n + 1);
        await push(MGR, bill('b1', [pay('adv_1', 50000), pay('pay_2', 7000, { mode: 'UPI' })]));
        expect((await queue('paid')).map((r) => [r.data.amount, r.data.mode, r.data.due])).toEqual([[7000, 'UPI', 40000]]);
        await push(MGR, bill('b1', [pay('adv_1', 50000), pay('pay_2', 7000, { mode: 'UPI' })], { custPhone: '9' }));
        expect(await queue('paid')).toHaveLength(1); // nothing new was paid
    });
    it('the owner\'s own bill (no partner phone) and old bills sent up late are not news', async () => {
        await push(OWN, bill('own1'));
        await push(MGR, bill('old1', [], { createdAt: OLD }));
        expect((await queue('bill')).map((r) => r.data.billId)).toEqual(['b1', 'b2']);
        await phone(PAR, 'par', ['bill']);
        await push(OWN, bill('own2'));
        expect((await queue('bill')).at(-1).data.billId).toBe('own2');
    });
    it('a broken alert never stops a bill', async () => {
        await db.exec('alter table drillrig.alert_queue rename to alert_queue_x');
        expect(await push(MGR, bill('b9'))).toEqual([]);
        await db.exec('alter table drillrig.alert_queue_x rename to alert_queue');
        expect(await rows(`select 1 from drillrig.record where id = 'b9'`)).toHaveLength(1);
    });
});

describe('0038 approvals', () => {
    it('payment change: refused, asked, allowed for exactly that amount and that person', async () => {
        const after = (n) => bill('b1', [pay('adv_1', 50000), pay('pay_2', n, { mode: 'UPI' })]);
        expect(await push(MGR, after(70000))).toEqual(['role']);
        const r = await ask(MGR, 'pay_edit', 'b1', 'pay_2', { to: 70000, billNo: 'FAKE', total: 1, junk: 'x' });
        expect(r.row.info).toMatchObject({ billNo: 'A-b1', total: 90000, was: 7000, to: 70000, wasMode: 'UPI' });
        expect(r.row.info.junk).toBeUndefined();
        expect(r.phones).toBe(true);
        expect(await push(MGR, after(70000))).toEqual(['role']); // still waiting
        await expect(decide(MGR, r.row.id, true)).rejects.toThrow(/owner/);
        expect((await decide(OWN, r.row.id, true)).row).toMatchObject({ status: 'yes', answered_by: 'Name a1' });
        expect(await push(MGR, after(80000))).toEqual(['role']);
        expect(await push(MGR, after(70000))).toEqual([]);
        expect((await decide(PAR, r.row.id, false)).already).toBe(true);
    });
    it('payment remove: allowed once the owner said yes, not by a payment-change OK', async () => {
        const gone = bill('b1', [pay('adv_1', 50000)]);
        expect(await push(MGR, gone)).toEqual(['role']);
        const r = await ask(MGR, 'pay_remove', 'b1', 'pay_2');
        await decide(OWN, r.row.id, true);
        expect(await push(MGR, gone)).toEqual([]);
    });
    it('bill delete: staff cannot; the owner\'s yes deletes it on every phone and it is in Recent activity', async () => {
        expect(await push(MGR, { kind: 'bill', id: 'b2', deleted: true })).toEqual(['role']);
        const no = await ask(MGR, 'bill_delete', 'b2'); await decide(OWN, no.row.id, false);
        expect((await rows(`select deleted from drillrig.record where id='b2'`))[0].deleted).toBe(false);
        const r = await ask(MGR, 'bill_delete', 'b2'); await decide(OWN, r.row.id, true);
        const rec = (await rows(`select deleted, rev, data from drillrig.record where id='b2'`))[0];
        expect(rec.deleted).toBe(true); expect(rec.data.billNo).toBe('A-b2');
        expect((await rows(`select action, actor from drillrig.activity where record_id='b2' order by id desc limit 1`))[0]).toEqual({ action: 'delete', actor: OWN });
    });
    it('the button on the phone: right key works once, a wrong key never, a removed owner not', async () => {
        const r = await ask(MGR, 'skip_work', 'b1');
        const key = 'ab'.repeat(24);
        const put = (uid, k = key) => db.query('insert into drillrig.answer_key(hash,approval_id,user_id) values($1,$2,$3)', [createHash('sha256').update(k).digest(), r.row.id, uid]);
        const press = async (k, yes) => (await rows('select drillrig.decide_by_key($1,$2) j', [k, yes]))[0].j;
        await put(OWN); await put(MGR, 'mm');
        expect((await press('cd'.repeat(24), true)).ok).toBe(false);
        await expect(press('mm', true)).rejects.toThrow(/owner/); // a key can never make staff an owner
        expect((await press(key, true)).row.status).toBe('yes');
        expect((await press(key, false)).ok).toBe(false);
    });
    it('asking again with another amount kills the old buttons; the same question is not sent twice', async () => {
        const a = await ask(MGR, 'pay_edit', 'b1', 'adv_1', { to: 60000 });
        await db.query('insert into drillrig.answer_key(hash,approval_id,user_id) values($1,$2,$3)', [Buffer.from('zz'), a.row.id, OWN]);
        const n = (await queue('ask')).length;
        await ask(MGR, 'pay_edit', 'b1', 'adv_1', { to: 60000 });
        expect(await queue('ask')).toHaveLength(n);
        const b = await ask(MGR, 'pay_edit', 'b1', 'adv_1', { to: 61000 });
        expect(b.row.id).toBe(a.row.id);
        expect(await queue('ask')).toHaveLength(n + 1);
        expect(await rows('select 1 from drillrig.answer_key where approval_id=$1', [a.row.id])).toHaveLength(0);
        await as(MGR); expect((await rpc('drillrig_ask_cancel', '$1', [a.row.id])).ok).toBe(true);
        expect((await decide(OWN, a.row.id, true)).row.status).toBe('gone');
    });
    it('rules: discount and bill change are off until the owner turns them on; the owner can turn others off', async () => {
        expect((await ask(MGR, 'discount', 'new', 'd1', { discount: 2000, cust: 'Ravi' })).ok).toBe(false);
        await setBrand({ approvals: { discount: true, bill_delete: false } });
        expect((await ask(MGR, 'discount', 'new', 'd1', { discount: 2000, cust: 'Ravi' })).row.info).toEqual({ discount: 2000, cust: 'Ravi' });
        expect((await ask(MGR, 'bill_delete', 'b1')).ok).toBe(false);
        expect((await ask(MGR, 'skip_work', 'b1')).ok).toBe(true);
    });
    it('strangers, office staff without bills and owners cannot ask; staff see only their own; nobody can call the inside functions', async () => {
        await expect(ask(STR, 'skip_work', 'b1')).rejects.toThrow(/not allowed/);
        await expect(ask(OFF, 'skip_work', 'b1')).rejects.toThrow(/not allowed/);
        await as(OFF); expect(await rpc('drillrig_approvals', '$1', [co])).toEqual([]);
        await as(OWN); expect((await rpc('drillrig_approvals', '$1', [co])).length).toBeGreaterThan(3);
        await as(STR); await expect(rpc('drillrig_approvals', '$1', [co])).rejects.toThrow(/member/);
        for (const f of ['drillrig.decide(uuid,uuid,boolean)', 'drillrig.decide_by_key(text,boolean)', 'drillrig.alert_ping()', 'drillrig.payment_change_allowed(uuid,text,jsonb,jsonb)']) {
            expect((await rows(`select has_function_privilege('authenticated', $1, 'execute') a, has_function_privilege('anon', $1, 'execute') b`, [f]))[0]).toEqual({ a: false, b: false });
        }
        for (const t of ['approval', 'alert_queue', 'answer_key']) expect((await rows(`select has_table_privilege('authenticated', 'drillrig.${t}', 'select') a`))[0].a).toBe(false);
    });
});
