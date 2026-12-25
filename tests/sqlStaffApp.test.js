// "My work" for staff and the locked Aadhaar number (supabase/drillrig/0061), on real Postgres (PGlite) with real pgcrypto
// and stand-ins for Supabase Vault and pg_net.
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';

const dir = new URL('../supabase/drillrig/', import.meta.url);
const [OWN, MGR, OFF, STR, MGR2, VIEW] = ['b1', 'b2', 'b3', 'b4', 'b5', 'b6'].map((n) => `00000000-0000-4000-8000-0000000000${n}`);
const NO = '2345 6789 0124';
let db; let co; let rig; let rig2;
const as = async (u) => { await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [u || '']); };
const rows = async (s, p) => (await db.query(s, p)).rows;
const rpc = async (n, a, p) => Object.values((await rows(`select public.${n}(${a}) r`, p))[0])[0];
const fails = async (f) => { try { await f(); return false; } catch { return true; } };
const push = async (uid, ...list) => { await as(uid); return (await rpc('drillrig_push', '$1,$2::jsonb', [co, JSON.stringify(list)])).rejected.map((x) => x.reason); };
const worker = (id, more = {}) => ({ kind: 'worker', id, data: { id, name: 'Ramu', code: 'LB-001', type: 'labour', status: 'active', rigId: rig, wages: [{ from: '2026-12-01', perDay: 800 }], joinedOn: '2026-12-01', refName: 'Mestri', ...more } });
const mark = (w, date, status) => ({ kind: 'attendance', id: `att_${w}_${date}`, data: { id: `att_${w}_${date}`, workerId: w, date, status, rigId: rig } });
const cash = (id, w, type, amount, date) => ({ kind: 'cash', id, data: { id, type, workerId: w, amount, date, paidBy: 'cash', note: 'secret note', holderName: 'Boss', rigId: rig } });
const link = async (w, days = true, money = true) => { await as(OWN); return rpc('drillrig_staff_link', '$1,$2,$3,$4', [co, w, days, money]); };
const open = async (code) => { await as(null); return rpc('drillrig_staff_open', '$1', [code]); };
const peek = async (code) => { await as(null); return rpc('drillrig_staff_peek', '$1', [code]); };
const mine = async (key) => { await as(null); return rpc('drillrig_staff_mine', '$1', [key]); };
const send = async (key, kind, data, no = null, agree = false) => { await as(null); return rpc('drillrig_staff_send', '$1,$2,$3::jsonb,$4,$5', [key, kind, JSON.stringify(data), no, agree]); };
const apps = async () => { await as(OWN); return rpc('drillrig_staff_apps', '$1', [co]); };
const record = async (id) => (await rows(`select data from drillrig.record where kind = 'worker' and id = $1`, [id]))[0].data;

beforeAll(async () => {
    db = new PGlite({ extensions: { pgcrypto } });
    await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; create schema net; create schema extensions; create schema vault;
      create extension pgcrypto with schema extensions;
      create table vault.secrets (name text unique, secret text);
      create view vault.decrypted_secrets as select name, secret as decrypted_secret from vault.secrets;
      create function vault.create_secret(new_secret text, new_name text, new_description text) returns uuid language sql as $$ insert into vault.secrets values (new_name, new_secret); select gen_random_uuid() $$;
      create function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds integer default 5000) returns bigint language sql as $$ select 1::bigint $$;
      create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz default now(), raw_user_meta_data jsonb default '{}', created_at timestamptz default now(), last_sign_in_at timestamptz default now());
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;`);
    for (const u of [OWN, MGR, OFF, STR, MGR2, VIEW]) await db.query('insert into auth.users(id,email,raw_user_meta_data) values($1,$2,$3)', [u, `${u.slice(-2)}@x.com`, { full_name: `Name ${u.slice(-2)}` }]);
    const files = readdirSync(dir).filter((x) => /^00\d\d_.*\.sql$/.test(x) && !/^(0002|0036)/.test(x)).sort();
    for (const f of files.filter((x) => x < '0061')) await db.exec(readFileSync(new URL(f, dir), 'utf8'));
    await db.exec(`insert into drillrig.push_config (vapid_public, vapid_private, cron_key) values ('p','s','ck')`);
    await as(OWN);
    const c = (await rows(`select * from public.drillrig_my_company('Co A','A')`))[0]; co = c.company_id; rig = c.rigs[0].id;
    rig2 = (await rpc('drillrig_save_rig', `$1, null, 'Rig 2', 'R2'`, [co])).id;
    // Somebody saved with a full number by the app of today, before 0061.
    await push(OWN, worker('old1', { aadhaar: '1111 2222 3333' }), worker('w1'), worker('w2', { name: 'Kumar', rigId: rig2 }));
    for (let i = 0; i < 2; i++) await db.exec(readFileSync(new URL('0061_staff_app_and_id_lock.sql', dir), 'utf8')); // safe to run again
    for (const [u, role, perms, rigs, ph] of [[MGR, 'manager', {}, [rig], '9840011111'], [OFF, 'office', { workers: true }, [], '9840022222'], [MGR2, 'manager', {}, [rig2], '9840044444'], [VIEW, 'viewer', { workers: true, all_rigs: true }, [], '9840055555']]) {
        await as(OWN);
        const inv = await rpc('drillrig_invite_link', '$1,$2,$3,$4,$5::uuid[],$6::jsonb', [co, ph, 'x', role, rigs, JSON.stringify(perms)]);
        await as(u); await rpc('drillrig_join_with_code', '$1', [inv.code]);
    }
}, 120000);

describe('0061 the Aadhaar number is locked', () => {
    it('one key only, and a number saved before 0061 is locked, not lost', async () => {
        expect(await rows('select length(secret) n from vault.secrets')).toEqual([{ n: 64 }]);
        const d = await record('old1');
        expect(d.aadhaar).toBeUndefined();
        expect(d.aadhaarLast4).toBe('3333');
        await as(OWN);
        expect(await rpc('drillrig_id_open', '$1,$2', [co, 'old1'])).toEqual({ ok: true, number: '111122223333' });
    });
    it('an app of the old version still sends the full number: it is taken out before it is saved, and nobody downloads it', async () => {
        expect(await push(MGR, worker('w1', { aadhaar: NO }))).toEqual([]);
        for (const u of [OWN, MGR, OFF, VIEW]) { await as(u); expect(JSON.stringify(await rows('select * from public.drillrig_pull($1, 0, 500)', [co]))).not.toMatch(/2345 ?6789 ?0124/); }
        expect(JSON.stringify(await rows('select * from drillrig.record'))).not.toMatch(/2345 ?6789 ?0124/);
        expect(JSON.stringify(await rows('select * from drillrig.activity'))).not.toMatch(/2345 ?6789 ?0124/);
        // What is kept is not readable without the key.
        const kept = (await rows(`select encode(code, 'escape') e, encode(code, 'hex') h, last4 from drillrig.id_vault where worker_id = 'w1'`))[0];
        expect(kept.last4).toBe('0124');
        expect(kept.e).not.toContain('234567890124');
        expect(kept.h).not.toContain(Buffer.from('234567890124').toString('hex'));
    });
    it('a wrong last 4 from a phone is put right; an empty old field takes nothing away', async () => {
        await push(OWN, worker('w1', { aadhaar: '', aadhaarLast4: '9999' }));
        expect((await record('w1')).aadhaarLast4).toBe('0124');
    });
    it('only the owner opens it; manager, office, view only and a stranger do not', async () => {
        for (const u of [MGR, OFF, VIEW, STR]) { await as(u); expect(await fails(() => rpc('drillrig_id_open', '$1,$2', [co, 'w1']))).toBe(true); }
        await as(OWN);
        expect((await rpc('drillrig_id_open', '$1,$2', [co, 'w1'])).number).toBe('234567890124');
        expect(await rpc('drillrig_id_open', '$1,$2', [co, 'nobody'])).toMatchObject({ ok: false });
    });
    it('the owner allows one person, and sees who opened it; taken back, it is closed again', async () => {
        await as(MGR); expect(await rpc('drillrig_id_info', '$1,$2', [co, 'w1'])).toEqual({ ok: true, can: false });
        expect(await fails(() => rpc('drillrig_id_allow', '$1,$2', [co, MGR]))).toBe(true);
        await as(OWN);
        expect(await fails(() => rpc('drillrig_id_allow', '$1,$2', [co, STR]))).toBe(true);
        expect(await fails(() => rpc('drillrig_id_allow', '$1,$2', [co, VIEW]))).toBe(true);
        await rpc('drillrig_id_allow', '$1,$2', [co, OFF]);
        await as(OFF); expect((await rpc('drillrig_id_open', '$1,$2', [co, 'w1'])).number).toBe('234567890124');
        await as(OWN);
        const info = await rpc('drillrig_id_info', '$1,$2', [co, 'w1']);
        expect(info).toMatchObject({ can: true, owner: true, last4: '0124', person: { id: OFF } });
        expect(info.people.map((x) => x.role).sort()).toEqual(['manager', 'manager', 'office']);
        expect(info.log[0]).toMatchObject({ mine: false }); expect(info.log[1]).toMatchObject({ mine: true });
        await rpc('drillrig_id_allow', '$1,null', [co]);
        await as(OFF); expect(await fails(() => rpc('drillrig_id_open', '$1,$2', [co, 'w1']))).toBe(true);
    });
    it('who may change the person may write the number, not read it; another rig\'s manager may not', async () => {
        await as(MGR); expect(await rpc('drillrig_id_save', '$1,$2,$3', [co, 'w1', '2222 3333 4444'])).toEqual({ ok: true, last4: '4444' });
        await as(MGR2); expect(await fails(() => rpc('drillrig_id_save', '$1,$2,$3', [co, 'w1', NO]))).toBe(true);
        for (const u of [VIEW, STR]) { await as(u); expect(await fails(() => rpc('drillrig_id_save', '$1,$2,$3', [co, 'w1', NO]))).toBe(true); }
        await as(OWN); expect(await rpc('drillrig_id_save', '$1,$2,$3', [co, 'w1', '1234'])).toMatchObject({ ok: false });
        expect((await rpc('drillrig_id_open', '$1,$2', [co, 'w1'])).number).toBe('222233334444');
        // A person being added on this phone now, not in the cloud yet; afterwards it is only for who may edit them.
        await as(MGR2); expect((await rpc('drillrig_id_save', '$1,$2,$3', [co, 'new9', NO])).ok).toBe(true);
        expect(await fails(() => rpc('drillrig_id_save', '$1,$2,$3', [co, 'new9', '9999 8888 7777']))).toBe(true);
        await as(OWN); await rpc('drillrig_id_save', '$1,$2,$3', [co, 'new9', '']);
        expect(await rows(`select 1 from drillrig.id_vault where worker_id = 'new9'`)).toEqual([]);
    });
    it('not more than 40 in an hour', async () => {
        await as(OWN);
        await db.query(`insert into drillrig.id_open_log (company_id, worker_id, user_id) select $1, 'w1', $2 from generate_series(1, 40)`, [co, OWN]);
        expect(await rpc('drillrig_id_open', '$1,$2', [co, 'w1'])).toMatchObject({ ok: false });
        await db.exec('delete from drillrig.id_open_log');
    });
    it('no direct way to the tables or helpers', async () => {
        const t = await rows(`select c.relname, r.rolname from pg_class c join pg_namespace n on n.oid = c.relnamespace cross join pg_roles r
            where n.nspname = 'drillrig' and c.relname in ('id_vault', 'staff_note', 'staff_phone', 'staff_app', 'id_open_log', 'id_person', 'staff_mark') and r.rolname in ('anon', 'authenticated') and has_table_privilege(r.oid, c.oid, 'select')`);
        expect(t).toEqual([]);
        const f = await rows(`select p.proname, r.rolname from pg_proc p join pg_namespace n on n.oid = p.pronamespace cross join pg_roles r
            where r.rolname in ('anon', 'authenticated') and has_function_privilege(r.oid, p.oid, 'execute')
              and ((n.nspname = 'drillrig' and (p.proname like 'id\\_%' or p.proname like 'staff\\_%' or p.proname like 'can\\_open%')) or (r.rolname = 'anon' and n.nspname = 'public' and (p.proname like 'drillrig\\_id%' or p.proname like 'drillrig\\_staff%')))`);
        expect(f.map((x) => x.proname).sort()).toEqual(['drillrig_staff_family', 'drillrig_staff_mark', 'drillrig_staff_mine', 'drillrig_staff_open', 'drillrig_staff_peek', 'drillrig_staff_send']);
    });
});

describe('0061 "My work"', () => {
    let key;
    it('only the owner gives the app; the link works once, on one phone', async () => {
        await push(OWN, worker('w1'), mark('w1', '2026-12-01', 'present'), mark('w1', '2026-12-02', 'half'), mark('w1', '2026-12-03', 'none'), mark('w2', '2026-12-01', 'present'),
            cash('c1', 'w1', 'advance', 500, '2026-12-02'), cash('c2', 'w2', 'advance', 9999, '2026-12-02'), cash('c3', 'w1', 'expense', 77, '2026-12-02'));
        for (const u of [MGR, OFF, STR]) { await as(u); expect(await fails(() => rpc('drillrig_staff_link', '$1,$2', [co, 'w1']))).toBe(true); }
        const first = await link('w1'); const { code } = await link('w1');
        expect(code).toMatch(/^[A-HJ-NP-Z2-9]{20}$/);
        expect((await peek(first.code)).ok).toBe(false); // a newer link stops the one before
        expect(await peek(code)).toEqual({ ok: true, name: 'Ramu', company: 'Co A', who: 'own' });
        expect((await peek(code)).ok).toBe(true); // looking does not use it: a wrong phone can say "not me"
        const r = await open(code); key = r.key;
        expect(key).toMatch(/^[0-9a-f]{64}$/);
        expect(await open(code)).toEqual({ ok: false, error: 'used' });
        expect(await open('')).toEqual({ ok: false, error: 'used' });
        expect(JSON.stringify(await rows('select * from drillrig.staff_phone'))).not.toContain(key); // only the hash is kept
        expect(await link('nobody')).toMatchObject({ ok: false });
    });
    it('they get their own days and money, nobody else\'s, no notes, no full Aadhaar', async () => {
        const m = await mine(key);
        expect(m).toMatchObject({ ok: true, company: 'Co A', who: 'own', days: true, money: true, worker: { id: 'w1', name: 'Ramu', wages: [{ perDay: 800 }] } });
        expect(m.marks).toEqual([['2026-12-01', 'present'], ['2026-12-02', 'half']]);
        expect(m.cash).toHaveLength(1);
        expect(m.cash[0]).toMatchObject({ type: 'advance', amount: 500 });
        const all = JSON.stringify(m);
        for (const bad of ['secret note', 'Boss', 'Mestri', '222233334444', '9999', 'Kumar']) expect(all).not.toContain(bad);
    });
    it('the owner turns money off, then days too; a wrong key sees nothing', async () => {
        await as(OWN); await rpc('drillrig_staff_set', '$1,$2,true,false', [co, 'w1']);
        let m = await mine(key);
        expect(m.cash).toEqual([]); expect(m.worker.wages).toBeUndefined(); expect(m.marks).toHaveLength(2);
        await as(OWN); await rpc('drillrig_staff_set', '$1,$2,false,false', [co, 'w1']);
        m = await mine(key); expect(m.marks).toEqual([]);
        await as(OWN); await rpc('drillrig_staff_set', '$1,$2,true,true', [co, 'w1']);
        for (const k of ['', 'x', 'f'.repeat(64), co, null]) expect(await mine(k)).toEqual({ ok: false, error: 'closed' });
    });
    it('details wait for the owner; yes puts the number in the vault, it stays nowhere else', async () => {
        expect(await send(key, 'details', { name: 'Ramu Kumar' }, NO, false)).toMatchObject({ ok: false }); // did not agree
        expect(await send(key, 'details', { name: '' })).toMatchObject({ ok: false });
        expect((await send(key, 'details', { name: 'Ramu K' }, '5555 6666 7777', true)).ok).toBe(true);
        expect((await send(key, 'details', { name: 'Ramu Kumar', address: 'Example village, Bihar', dob: '1998-05-12', joinedOn: 'soon', emergency: 'Sita, wife', emergencyPhone: '9000000002', wages: 'x', role: 'owner' }, NO, true)).ok).toBe(true);
        expect((await record('w1')).name).toBe('Ramu'); // nothing changed yet
        const a = await apps();
        expect(a.notes).toHaveLength(1); // the newer one takes the place of the first
        expect(a.notes[0]).toMatchObject({ worker: 'w1', kind: 'details', last4: '0124', data: { name: 'Ramu Kumar', dob: '1998-05-12' } });
        expect(Object.keys(a.notes[0].data).sort()).toEqual(['address', 'dob', 'emergency', 'emergencyPhone', 'name']);
        expect(JSON.stringify(a)).not.toContain('234567890124');
        for (const u of [MGR, OFF, STR]) { await as(u); expect(await fails(() => rpc('drillrig_staff_apps', '$1', [co]))).toBe(true); expect(await fails(() => rpc('drillrig_staff_note_id', '$1,$2', [co, a.notes[0].id]))).toBe(true); }
        await as(OWN);
        expect((await rpc('drillrig_staff_note_id', '$1,$2', [co, a.notes[0].id])).number).toBe('234567890124');
        expect(await rpc('drillrig_staff_note_done', '$1,$2,true', [co, a.notes[0].id])).toEqual({ ok: true, last4: '0124' });
        expect(await rpc('drillrig_staff_note_done', '$1,$2,true', [co, a.notes[0].id])).toMatchObject({ ok: false });
        expect((await rpc('drillrig_id_open', '$1,$2', [co, 'w1'])).number).toBe('234567890124');
        expect(await rows('select 1 from drillrig.staff_note where id_code is not null')).toEqual([]);
        expect((await mine(key)).details).toBe('yes');
    });
    it('"not right, ask again" throws the number away and tells them', async () => {
        await send(key, 'details', { name: 'Ramu' }, '9999 8888 7777', true);
        const n = (await apps()).notes[0];
        await rpc('drillrig_staff_note_done', '$1,$2,false', [co, n.id]);
        expect((await mine(key)).details).toBe('again');
        expect(await rows('select 1 from drillrig.staff_note where id_code is not null')).toEqual([]);
        await as(OWN); expect((await rpc('drillrig_id_open', '$1,$2', [co, 'w1'])).number).toBe('234567890124');
    });
    it('"something is wrong" reaches the owner; not more than 10 messages a day', async () => {
        expect((await send(key, 'wrong', { text: 'I worked on 3 Dec', day: '2026-12-03' })).ok).toBe(true);
        expect((await apps()).notes[0]).toMatchObject({ kind: 'wrong', data: { text: 'I worked on 3 Dec', day: '2026-12-03' } });
        let r; for (let i = 0; i < 12; i++) r = await send(key, 'wrong', { text: 'again' });
        expect(r.ok).toBe(false);
        await db.exec(`update drillrig.staff_note set made_at = now() - interval '2 days', status = case when kind = 'wrong' then 'yes' else status end`);
    });
    it('family: two phones at most, only to look, and they never get the details', async () => {
        const fam = async (k, stop = false) => { await as(null); return rpc('drillrig_staff_family', '$1,$2', [k, stop]); };
        const a = await fam(key); expect((await peek(a.code)).who).toBe('family');
        const f1 = (await open(a.code)).key; const f2 = (await open((await fam(key)).code)).key;
        expect((await fam(key)).ok).toBe(false);
        const m = await mine(f1);
        expect(m).toMatchObject({ ok: true, who: 'family', worker: { name: 'Ramu' } });
        expect(m.mine ?? null).toBe(null); expect(m.marks).toHaveLength(2);
        expect((await send(f1, 'wrong', { text: 'x' })).ok).toBe(false); expect((await fam(f1)).ok).toBe(false);
        expect((await mine(key)).family).toBe(2);
        expect((await apps()).apps.find((x) => x.worker === 'w1').family).toBe(2);
        await rpc('drillrig_staff_phone_off', '$1,$2', [co, 'w1']);
        expect((await mine(f2)).ok).toBe(false); expect((await mine(key)).ok).toBe(true);
    });
    it('a new phone of their own takes over; the old one closes', async () => {
        const k2 = (await open((await link('w1')).code)).key;
        expect((await mine(key)).ok).toBe(false); expect((await mine(k2)).ok).toBe(true); key = k2;
    });
    it('a link older than 7 days does not open', async () => {
        const { code } = await link('w2'); await db.exec(`update drillrig.staff_phone set code_until = now() - interval '1 minute' where key_hash is null`);
        expect(await open(code)).toMatchObject({ ok: false });
    });
    it('a manager who signs in already sees their own page with no link, and only their own', async () => {
        await as(MGR); expect(await rpc('drillrig_staff_mine', '$1', [co])).toEqual({ ok: false, error: 'closed' });
        expect(await fails(() => rpc('drillrig_staff_user', '$1,$2,$3', [co, 'w2', MGR]))).toBe(true);
        await as(OWN);
        expect(await fails(() => rpc('drillrig_staff_user', '$1,$2,$3', [co, 'w2', STR]))).toBe(true);
        await rpc('drillrig_staff_user', '$1,$2,$3', [co, 'old1', MGR]); await rpc('drillrig_staff_user', '$1,$2,$3', [co, 'w2', MGR]); // chosen wrong first
        const a = await apps(); expect(a.apps.filter((x) => x.user === MGR).map((x) => x.worker)).toEqual(['w2']); expect(a.people.length).toBe(3);
        await as(MGR); const m = await rpc('drillrig_staff_mine', '$1', [co]);
        expect(m).toMatchObject({ ok: true, who: 'own', worker: { id: 'w2', name: 'Kumar' } }); expect(m.cash[0].amount).toBe(9999);
        for (const u of [MGR2, STR]) { await as(u); expect((await rpc('drillrig_staff_mine', '$1', [co])).ok).toBe(false); }
        await as(OWN); await rpc('drillrig_staff_user', '$1,$2,null', [co, 'w2']);
        await as(MGR); expect((await rpc('drillrig_staff_mine', '$1', [co])).ok).toBe(false);
    });
    it('"I came today": off at first; allowed, it waits for a yes and no wage comes from it before', async () => {
        const day = async (n = 0) => (await rows(`select to_char((now() at time zone 'Asia/Kolkata')::date - $1::int, 'YYYY-MM-DD') d`, [n]))[0].d;
        const say = async (k, d, st) => { await as(null); return rpc('drillrig_staff_mark', '$1,$2,$3', [k, d, st]); };
        const wait = async (u) => { await as(u); return (await rpc('drillrig_staff_marks', '$1', [co])).marks.map((x) => [x.worker, x.day, x.status]); };
        const answer = async (u, list, yes) => { await as(u); return (await rpc('drillrig_staff_marks_done', '$1,$2::jsonb,$3', [co, JSON.stringify(list), yes])).done.length; };
        const [t0, t1, t2] = [await day(), await day(1), await day(2)];
        expect((await mine(key)).mark).toBe(false); expect((await say(key, t0, 'present')).ok).toBe(false);
        await as(OWN); await rpc('drillrig_staff_set', '$1,$2,null,null,true,true', [co, 'w1']);
        expect((await mine(key)).mark).toBe(true);
        expect(await say(key, t0, 'present')).toEqual({ ok: true }); expect(await say(key, t1, 'half')).toEqual({ ok: true });
        expect((await say(key, t2, 'present')).ok).toBe(false); expect((await say(key, await day(-1), 'present')).ok).toBe(false);
        expect(await fails(() => say(key, t0, 'holiday'))).toBe(true);
        let m = await mine(key); expect(m.said).toEqual([[t1, 'half', 'new'], [t0, 'present', 'new']]); expect(m.marks).toHaveLength(2);
        // The rig's manager and the office see it; another rig's manager and view only do not.
        for (const u of [OWN, MGR, OFF]) expect(await wait(u)).toEqual([['w1', t0, 'present'], ['w1', t1, 'half']]);
        for (const u of [MGR2, VIEW]) { expect(await wait(u)).toEqual([]); expect(await answer(u, [{ worker: 'w1', day: t0, status: 'present' }], true)).toBe(0); }
        expect(await fails(() => wait(STR))).toBe(true);
        await say(key, t0, 'half'); // changed their mind: a yes to what was shown before does not count
        expect(await answer(MGR, [{ worker: 'w1', day: t0, status: 'present' }], true)).toBe(0);
        expect(await answer(MGR, [{ worker: 'w1', day: t0, status: 'half' }, { worker: 'w1', day: 'x', status: 'half' }], true)).toBe(1);
        expect((await say(key, t0, 'present')).ok).toBe(false);
        expect(await answer(OFF, [{ worker: 'w1', day: t1, status: 'half' }], false)).toBe(1);
        expect((await mine(key)).said).toEqual([[t1, 'half', 'no']]);
        expect(await push(MGR, mark('w1', t0, 'half'), mark('w1', t1, 'present'))).toEqual([]);
        m = await mine(key); expect(m.said).toEqual([]); expect(m.marks).toHaveLength(4);
        expect((await say(key, t1, 'present')).error).toBe('This day is marked already.');
        // Marked on a phone while it waited: not asked any more. A manager does not answer for themselves.
        await as(OWN); await rpc('drillrig_staff_user', '$1,$2,$3,true,true,true', [co, 'w3', MGR]).catch(() => null);
        await push(OWN, worker('w3', { name: 'Manager man' })); await as(OWN); await rpc('drillrig_staff_user', '$1,$2,$3,true,true,true', [co, 'w3', MGR]);
        await as(MGR); expect(await rpc('drillrig_staff_mark', '$1,$2,$3', [co, t0, 'present'])).toEqual({ ok: true });
        expect(await wait(MGR)).toEqual([]); expect(await answer(MGR, [{ worker: 'w3', day: t0, status: 'present' }], true)).toBe(0);
        expect(await wait(OWN)).toEqual([['w3', t0, 'present']]);
        await push(OWN, mark('w3', t0, 'absent')); expect(await wait(OWN)).toEqual([]);
    });
    it('inactive: closed by itself, open again when active; deleted or taken back: closed', async () => {
        await push(OWN, worker('w1', { status: 'left' })); expect(await mine(key)).toEqual({ ok: false, error: 'left', company: 'Co A' });
        expect((await send(key, 'wrong', { text: 'x' })).ok).toBe(false);
        await push(OWN, worker('w1')); expect((await mine(key)).ok).toBe(true);
        await as(OWN); await rpc('drillrig_staff_set', '$1,$2,null,null,false', [co, 'w1']); expect((await mine(key)).ok).toBe(false);
    });
    it('deleted staff: the number goes 31 days later, not before (the Recycle bin keeps 30)', async () => {
        await push(OWN, { kind: 'worker', id: 'old1', data: {}, deleted: true });
        await apps(); expect(await rows(`select 1 from drillrig.id_vault where worker_id = 'old1'`)).toHaveLength(1);
        await db.exec(`update drillrig.record set updated_at = now() - interval '32 days' where id = 'old1'`);
        await db.query(`insert into drillrig.id_vault (company_id, worker_id, code, last4, set_at) values ($1, 'never', 'x', '1111', now() - interval '32 days')`, [co]); // typed, the person was never saved
        await apps(); expect(await rows(`select 1 from drillrig.id_vault where worker_id in ('old1', 'never')`)).toHaveLength(0);
    });
});
