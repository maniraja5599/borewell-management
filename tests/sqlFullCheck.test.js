// The holes closed by supabase/drillrig/0080_full_check.sql, tried on real Postgres (PGlite) as a manager, office staff and the owner.
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';

const dir = new URL('../supabase/drillrig/', import.meta.url);
const [OWN, MGR, OFF, STR] = ['a1', 'a2', 'a3', 'a5'].map((n) => `00000000-0000-4000-8000-0000000000${n}`);
let db; let co; let rig; let rig2;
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
    db = new PGlite({ extensions: { pgcrypto } });
    await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; create schema extensions; create schema vault;
      create extension pgcrypto with schema extensions; create table vault.secrets (name text unique, secret text);
      create view vault.decrypted_secrets as select name, secret as decrypted_secret from vault.secrets;
      create function vault.create_secret(new_secret text, new_name text, new_description text) returns uuid language sql as $$ insert into vault.secrets values (new_name, new_secret); select gen_random_uuid() $$;
      create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz default now(), raw_user_meta_data jsonb default '{}', created_at timestamptz default now(), last_sign_in_at timestamptz default now());
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;`);
    for (const u of [OWN, MGR, OFF, STR]) await db.query('insert into auth.users(id,email,raw_user_meta_data) values($1,$2,$3)', [u, `${u.slice(-2)}@x.com`, { full_name: `Name ${u.slice(-2)}` }]);
    for (const f of readdirSync(dir).filter((x) => /^00\d\d_.*\.sql$/.test(x) && !/^(0002|0036)/.test(x)).sort()) await db.exec(readFileSync(new URL(f, dir), 'utf8'));
    for (const f of ['0080_full_check.sql']) await db.exec(readFileSync(new URL(f, dir), 'utf8')); // safe to run again
    await as(OWN);
    const c = (await rows(`select * from public.drillrig_my_company('Co A','A')`))[0]; co = c.company_id; rig = c.rigs[0].id;
    for (const [u, role, perms, ph] of [[MGR, 'manager', {}, '9840011111'], [OFF, 'office', { team: true, bills: true }, '9840022222']]) {
        await as(OWN);
        const inv = await rpc('drillrig_invite_link', '$1,$2,$3,$4,$5::uuid[],$6::jsonb', [co, ph, 'x', role, [rig], JSON.stringify(perms)]);
        await as(u); await rpc('drillrig_join_with_code', '$1', [inv.code]);
    }
}, 120000);

const paid = async (id) => Number((await rows('select drillrig.bill_paid(data) v from drillrig.record where company_id=$1 and id=$2', [co, id]))[0].v);
const worker = (id, rigId, more = {}) => ({ kind: 'worker', id, data: { id, name: id, rigId, ...more } });
const mark = (who, day, rigId = rig) => ({ kind: 'attendance', id: `att_${who}_${day}`, data: { id: `att_${who}_${day}`, workerId: who, date: day, status: 'present', rigId } });
const phones = async (u) => (await rows('select count(*)::int n from drillrig.push_sub where user_id=$1', [u]))[0].n;

describe('0080', () => {
    it('staff cannot make a paid bill unpaid with a minus payment, in a new bill neither', async () => {
        await push(OWN, bill('n1', [pay('p1', 50000)]));
        for (const amount of [-50000, '-50000', ' -50000 ']) expect(await push(MGR, bill('n1', [pay('p1', 50000), pay('x', amount)]))).toEqual(['role']);
        expect(await push(MGR, bill('n1', [pay('p1', 50000), pay('x', -50000, { refund: true })]))).toEqual(['role']);
        expect(await push(MGR, bill('n2', [pay('x', -10)]))).toEqual(['role']);
        expect(await push(MGR, bill('n1', [pay('p1', 50000), pay('p2', 700)]))).toEqual([]);
        expect(await paid('n1')).toBe(50700);
    });
    it('a booking’s advance given back is right, also when it goes into the bill; more than was taken is not', async () => {
        const bk = (payments) => ({ kind: 'booking', id: 'k1', data: { id: 'k1', name: 'Kumar', rigId: rig, payments } });
        expect(await push(MGR, bk([pay('a1', 5000)]))).toEqual([]);
        expect(await push(MGR, bk([pay('a1', 5000), pay('r1', -9000, { refund: true })]))).toEqual(['role']);
        expect(await push(MGR, bk([pay('a1', 5000), pay('r1', -5000)]))).toEqual(['role']);
        expect(await push(MGR, bk([pay('a1', 5000), pay('r1', -5000, { refund: true })]))).toEqual([]);
        expect(await push(MGR, bill('k-bill', [pay('a1', 5000), pay('r1', -5000, { refund: true })], { bookingId: 'k1' }))).toEqual([]);
    });
    it('what the owner put in the bill stays: staff can still save it', async () => {
        await push(OWN, bill('n3', [pay('p1', 900), pay('back', -100)]));
        expect(await push(MGR, bill('n3', [pay('p1', 900), pay('back', -100), pay('p2', 50)]))).toEqual([]);
        expect(await push(MGR, bill('n3', [pay('p1', 900), pay('back', -800), pay('p2', 50)]))).toEqual(['role']);
    });
    it('only the owner brings back what the owner deleted', async () => {
        await push(OWN, worker('w1', rig)); await push(OWN, { kind: 'worker', id: 'w1', deleted: true });
        expect(await push(MGR, worker('w1', rig))).toEqual(['role']);
        await push(OWN, { kind: 'stock', id: 's1', data: { id: 's1', rigId: rig } }); await push(OWN, { kind: 'stock', id: 's1', deleted: true });
        expect(await push(MGR, { kind: 'stock', id: 's1', data: { id: 's1', rigId: rig } })).toEqual(['role']);
        expect(await push(OWN, worker('w1', rig))).toEqual([]);
        expect(await push(MGR, worker('w1', rig, { phone: '9' }))).toEqual([]);
    });
    it('attendance: people of the manager’s rigs only; someone who moved, up to their last day here', async () => {
        await as(OWN); rig2 = (await rpc('drillrig_save_rig', "$1,null,'Rig 2','R2'", [co])).id;
        await push(OWN, worker('w2', rig2), worker('off', null), worker('gone', rig2, { rigLog: [{ rigId: rig, until: '2026-12-20' }] }));
        expect(await push(MGR, mark('w1', '2026-12-28'))).toEqual([]);
        expect(await push(MGR, mark('w2', '2026-12-28'), mark('off', '2026-12-28'))).toEqual(['rig', 'rig']);
        expect(await push(MGR, mark('gone', '2026-12-20'), mark('gone', '2026-12-21'))).toEqual(['rig']);
        expect(await push(MGR, worker('new', rig), mark('new', '2026-12-28'))).toEqual([]);
        expect(await push(MGR, { ...mark('w1', '2026-12-27'), id: 'att_w2_2026-12-27' })).toEqual(['rig']); // another person's id
        expect(await push(OWN, mark('w2', '2026-12-28', rig2))).toEqual([]);
    });
    it('office staff without "bills": no numbers, no customers', async () => {
        const c = { kind: 'customer', id: 'c1', data: { id: 'c1', name: 'Raja' } };
        await as(OFF); expect(await rpc('drillrig_claim_number', "$1,'INVOICE',200,$2", [co, rig])).toBe(200);
        expect(await push(OFF, c)).toEqual([]);
        await as(OWN); await rpc('drillrig_set_member', "$1,$2,'office','{}'::uuid[],true,$3::jsonb", [co, OFF, '{"stock":true}']);
        await as(OFF); await expect(rpc('drillrig_claim_number', "$1,'INVOICE',300,$2", [co, rig])).rejects.toThrow('not allowed');
        expect(await push(OFF, { ...c, data: { id: 'c1', name: 'Other' } })).toEqual(['role']);
        await as(MGR); expect(await rpc('drillrig_claim_number', "$1,'INVOICE',201,$2", [co, rig])).toBe(201);
    });
    it('Aadhaar: the chosen manager opens only people they can see', async () => {
        await as(OWN);
        for (const w of ['w1', 'w2']) await rpc('drillrig_id_save', '$1,$2,$3', [co, w, w === 'w1' ? '234123412346' : '345234523456']);
        await rpc('drillrig_id_allow', '$1,$2', [co, MGR]);
        await as(MGR);
        expect((await rpc('drillrig_id_open', '$1,$2', [co, 'w1'])).ok).toBe(true);
        expect((await rpc('drillrig_id_info', '$1,$2', [co, 'w1'])).can).toBe(true);
        await expect(rpc('drillrig_id_open', '$1,$2', [co, 'w2'])).rejects.toThrow('not allowed');
        expect(await rpc('drillrig_id_info', '$1,$2', [co, 'w2'])).toEqual({ ok: true, can: false });
        await as(OWN); expect((await rpc('drillrig_id_open', '$1,$2', [co, 'w2'])).ok).toBe(true);
    });
    it('one record with broken values stops nobody’s report or evening message', async () => {
        expect(await push(OWN, bill('bad', [pay('p', 10, { date: '2026-02-30' })], { billDate: '2026-02-30' }), { kind: 'vehicle', id: 'v1', data: { id: 'v1', rigId: rig, unit: 'bad' } })).toEqual([]);
        await rows('select drillrig.company_today($1)', [co]);
        await rows('insert into drillrig.admin (user_id) values ($1) on conflict do nothing', [OWN]);
        await as(OWN);
        await rpc('drillrig_admin_fleet', ''); await rpc('drillrig_admin_report', '$1', [co]);
        expect((await rows("select drillrig.as_day('2026-12-28T10') a, drillrig.as_day('2026-02-30') b, drillrig.as_day(null) c, drillrig.as_day('x') d"))[0]).toMatchObject({ b: null, c: null, d: null });
        await push(OWN, { kind: 'setting', id: 'rateProfiles', data: [{ id: 'x', name: 'X', isDefault: 'maybe', rates: { slabRates: [{ end: 'far' }, { end: 300 }] } }] });
        await rpc('drillrig_admin_profile', '$1', [co]);
        await rows('select drillrig.today_message_tick()');
    });
    it('the evening message leaves out the commission an agent kept, as Home does', async () => {
        const got = async () => Number((await rows(`select drillrig.company_today($1, '2026-12-05') r`, [co]))[0].r.got);
        const was = await got();
        expect(await push(OWN, bill('ag1', [pay('p1', 46600, { date: '2026-12-05' }), pay('agc_ag1', 3400, { date: '2026-12-05', mode: 'Via agent', agentCommission: true })], { billDate: '2026-12-05' }))).toEqual([]);
        expect(await got()).toBe(was + 46600);
        expect(await paid('ag1')).toBe(50000);
    });
    it('taken out of the team, or made view only: no reminders on that phone any more', async () => {
        await as(MGR); await savePush('https://fcm.googleapis.com/fcm/send/m1');
        await as(OWN); await savePush('https://fcm.googleapis.com/fcm/send/o1');
        await rpc('drillrig_set_member', "$1,$2,'manager',$3::uuid[],true", [co, MGR, [rig, rig2]]);
        expect(await phones(MGR)).toBe(1);
        await rpc('drillrig_set_member', "$1,$2,'manager','{}'::uuid[],false", [co, MGR]);
        expect([await phones(MGR), await phones(OWN)]).toEqual([0, 1]);
    });
});
