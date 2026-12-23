// View only (partner, auditor): supabase/drillrig/0053_view_only.sql on real Postgres (PGlite).
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const dir = new URL('../supabase/drillrig/', import.meta.url);
const [OWN, V1, V2, V3, MAN, OFF] = ['a1', 'a2', 'a3', 'a4', 'a5', 'a6'].map((n) => `00000000-0000-4000-8000-0000000000${n}`);
let db; let co; let rig;
const as = (u) => db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [u]);
const rows = async (s, p) => (await db.query(s, p)).rows;
const one = async (s, p) => (await rows(s, p))[0].r;
const push = (list) => one('select public.drillrig_push($1,$2) r', [co, JSON.stringify(list)]);
const pull = (since = 0) => rows('select * from public.drillrig_pull($1,$2,1000)', [co, since]);
const ids = async (since) => (await pull(since)).filter((r) => r.kind !== 'setting').map((r) => r.id).sort();
const put = (kind, id, data) => ({ kind, id, data: { id, ...data } });
const invite = (u, role, rigs, perms) => one('select public.drillrig_invite($1,$2,$3,$4,$5) r', [co, `${u.slice(-2)}@x.com`, role, rigs, perms ? JSON.stringify(perms) : null]);
const join = async (u, role, rigs, perms) => { await as(OWN); const id = await invite(u, role, rigs, perms); await as(u); await db.query('select public.drillrig_accept_invite($1)', [id]); };
const setMember = async (u, role, rigs, perms, active = true) => { await as(OWN); await db.query('select public.drillrig_set_member($1,$2,$3,$4,$5,$6)', [co, u, role, rigs, active, perms ? JSON.stringify(perms) : null]); await as(u); };
const lastRev = async () => Number(await one('select max(rev) r from drillrig.record'));

beforeAll(async () => {
    db = new PGlite();
    await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth;
      create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz default now(), raw_user_meta_data jsonb default '{}', created_at timestamptz default now(), last_sign_in_at timestamptz default now());
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;`);
    for (const u of [OWN, V1, V2, V3, MAN, OFF]) await db.query('insert into auth.users(id,email,raw_user_meta_data) values($1,$2,$3)', [u, `${u.slice(-2)}@x.com`, { full_name: `Name ${u.slice(-2)}` }]);
    const files = readdirSync(dir).filter((x) => /^00\d\d_.*\.sql$/.test(x) && !/^(0002|0036)/.test(x)).sort();
    for (const f of files) await db.exec(readFileSync(new URL(f, dir), 'utf8'));
    await db.exec(readFileSync(new URL('0053_view_only.sql', dir), 'utf8')); // safe to run again
    await as(OWN);
    const mine = async () => (await rows(`select * from public.drillrig_my_company('Co A','SM')`))[0];
    co = (await mine()).company_id;
    await db.query(`select public.drillrig_save_rig($1,null,'Rig 2','R2')`, [co]);
    rig = Object.fromEntries((await mine()).rigs.map((r) => [r.name.replace('Rig ', ''), r.id]));
    const res = await push([
        put('customer', 'c1', { name: 'Ravi' }), put('setting', 'brand', { companyName: 'Co A' }), put('dealer', 'd1', { name: 'Shop' }), put('agent', 'g1', { name: 'Agent' }),
        ...['1', '2'].flatMap((n) => [
            put('bill', `b${n}`, { billNo: `X-${n}`, rigId: rig[n], snapshot: { docType: 'INVOICE', grandTotal: 1000 } }),
            put('stock', `s${n}`, { type: 'purchase', rigId: rig[n] }), put('tool', `t${n}`, { tool: 'bit', rigId: rig[n] }), put('vehicle', `v${n}`, { type: 'lorry', rigId: rig[n] }),
            put('worker', `w${n}`, { name: 'Kumar', rigId: rig[n] }), put('attendance', `a${n}`, { workerId: `w${n}`, rigId: rig[n] }),
            put('cash', `x${n}`, { type: 'expense', category: 'diesel', amount: 500, rigId: rig[n] }), put('cash', `y${n}`, { type: 'advance', amount: 900, rigId: rig[n] }), put('cash', `z${n}`, { type: 'wage', amount: 800, rigId: rig[n] })
        ]),
        put('worker', 'w0', { name: 'Office person' }), put('cash', 'x0', { type: 'expense', amount: 5 }), put('asset', 'as1', { rigId: rig['1'], price: 5 })
    ]);
    expect(res.rejected).toEqual([]);
    await join(V1, 'viewer', [], { reports: true, expenses: true, all_rigs: true, team: true, pnl: true });
}, 120000);

describe('0053 what a viewer sees', () => {
    it('ticks are cleaned: reports bring bills, never team or profit; role and all rigs are saved', async () => {
        const m = (await rows('select role, perms from drillrig.member where user_id=$1', [V1]))[0];
        expect(m).toEqual({ role: 'viewer', perms: { reports: true, expenses: true, all_rigs: true, bills: true } });
        await as(V1);
        const c = (await rows(`select * from public.drillrig_my_company('Hacked','ZZ')`))[0];
        expect([c.role, c.company_name, c.rigs.length]).toEqual(['viewer', 'Co A', 2]);
        expect(await one('select public.drillrig_my_perms($1) r', [co])).toEqual(m.perms);
    });
    it('bills + expenses: no salary, no staff, no stock, no agents, no loan', async () => {
        await as(V1);
        expect(await ids()).toEqual(['b1', 'b2', 'c1', 'x0', 'x1', 'x2']);
        expect((await one('select public.drillrig_pull_v2($1,0,1000) r', [co])).rows.some((r) => ['advance', 'wage'].includes(r.data.type))).toBe(false);
        const log = await rows('select * from public.drillrig_activity($1)', [co]);
        expect([...new Set(log.map((a) => a.kind))].sort()).toEqual(['bill', 'customer', 'setting'].filter((k) => log.some((a) => a.kind === k)));
        expect(log.some((a) => a.kind === 'bill')).toBe(true);
    });
    it('each tick opens only its own part, on every rig', async () => {
        const all = async (p) => { await setMember(V1, 'viewer', [], { ...p, all_rigs: true }); return ids(); };
        expect(await all({ bills: true })).toEqual(['b1', 'b2', 'c1']);
        expect(await all({ expenses: true })).toEqual(['x0', 'x1', 'x2']);
        expect(await all({ workers: true })).toEqual(['a1', 'a2', 'w0', 'w1', 'w2', 'y1', 'y2', 'z1', 'z2']);
        expect(await all({ stock: true })).toEqual(['d1', 's1', 's2', 't1', 't2', 'v1', 'v2']);
        expect((await all({ bills: true, reports: true, expenses: true, workers: true, stock: true })).some((x) => ['g1', 'as1'].includes(x))).toBe(false);
    });
    it('only the chosen rig, nothing of the other one and nothing of the office; a rig added later is not shown', async () => {
        await join(V2, 'viewer', [rig['1']], { bills: true, expenses: true, workers: true, stock: true });
        expect(await ids()).toEqual(['a1', 'b1', 'c1', 'd1', 's1', 't1', 'v1', 'w1', 'x1', 'y1', 'z1']);
        expect((await rows('select * from public.drillrig_my_company()'))[0].rigs.map((r) => r.name)).toEqual(['Rig 1']);
        const at = await lastRev();
        await as(OWN);
        await push([put('tool', 't1', { tool: 'bit', rigId: rig['2'] })]);
        await as(V2);
        expect((await pull(at)).map((r) => [r.id, r.deleted, r.data])).toEqual([['t1', true, { moved: true }]]);
        await as(OWN);
        await push([put('tool', 't1', { tool: 'bit', rigId: rig['1'] })]);
    });
    it('chosen rigs hidden before they accept: they see nothing, never everything', async () => {
        await as(OWN);
        const r3 = (await one(`select public.drillrig_save_rig($1,null,'Rig 3','R3') r`, [co])).id;
        const iv = await invite(V3, 'viewer', [r3], { bills: true });
        await db.query('update drillrig.rig set archived_at = now() where id = $1', [r3]);
        await as(V3);
        await db.query('select public.drillrig_accept_invite($1)', [iv]);
        expect((await ids()).filter((x) => x.startsWith('b'))).toEqual([]);
    });
});

describe('0053 a viewer changes nothing', () => {
    it('every kind is refused, new, changed or deleted; the records stay as they were', async () => {
        await setMember(V1, 'viewer', [], { bills: true, reports: true, expenses: true, workers: true, stock: true, all_rigs: true });
        const kinds = ['customer', 'bill', 'setting', 'stock', 'worker', 'tool', 'cash', 'attendance', 'agent', 'vehicle', 'asset', 'dealer'];
        const was = await rows('select kind, id, data, deleted, rev from drillrig.record order by kind, id');
        const list = [...kinds.map((k) => put(k, 'new1', { name: 'N', rigId: rig['1'] })), put('bill', 'b1', { billNo: 'X-1', hacked: true }), put('customer', 'c1', { name: 'Other' }), { kind: 'bill', id: 'b2', deleted: true }];
        const res = await push(list);
        expect(res.rejected).toEqual(list.map((r) => ({ kind: r.kind, id: r.id, reason: 'role' })));
        expect(await rows('select kind, id, data, deleted, rev from drillrig.record order by kind, id')).toEqual(was);
    });
    it('no bill number, no invite, no team page, no rig, no push alerts, no question to the owner', async () => {
        await as(V1);
        const no = (s, p) => expect(db.query(s, p)).rejects.toThrow();
        await no(`select public.drillrig_claim_number($1,'INVOICE',1,$2)`, [co, rig['1']]);
        await no('select public.drillrig_team($1)', [co]);
        await no(`select public.drillrig_invite($1,'n@x.com','manager',$2)`, [co, [rig['1']]]);
        await no('select public.drillrig_set_member($1,$2,$3,$4,$5,$6)', [co, V1, 'owner', [], true, null]);
        await no(`select public.drillrig_save_rig($1,$2,'Mine','ZZ')`, [co, rig['1']]);
        await no(`select public.drillrig_push_save($1,'https://fcm.googleapis.com/x','a','b',8,array['stock'])`, [co]);
    });
    it('helper functions are not open to the app', async () => {
        for (const f of ['viewer_perms(jsonb)', 'viewer_sees(uuid, text)', 'viewer_row(uuid, text, jsonb)']) {
            expect(await one(`select has_function_privilege('authenticated', 'drillrig.${f}', 'execute') r`)).toBe(false);
        }
    });
});

describe('0053 the owner and the others', () => {
    it('nothing ticked or no rig is refused; the link invite works too', async () => {
        await as(OWN);
        await expect(invite(MAN, 'viewer', [], { all_rigs: true })).rejects.toThrow(/choose what they can see/);
        await expect(invite(MAN, 'viewer', [], { bills: true })).rejects.toThrow(/choose at least one rig/);
        const l = await one(`select public.drillrig_invite_link($1,'9876543210','Kumar','viewer',$2,$3) r`, [co, [rig['2']], JSON.stringify({ stock: true })]);
        expect((await rows('select role, perms, rig_ids from drillrig.invite where code=$1', [l.code]))[0]).toEqual({ role: 'viewer', perms: { stock: true }, rig_ids: [rig['2']] });
    });
    it('office staff with "team" cannot add, change or remove a viewer', async () => {
        await join(OFF, 'office', [], { team: true });
        await expect(invite(MAN, 'viewer', [], { bills: true, all_rigs: true })).rejects.toThrow(/only the owner/);
        await expect(db.query('select public.drillrig_set_member($1,$2,$3,$4,$5,$6)', [co, V1, 'viewer', [], false, null])).rejects.toThrow(/only the owner/);
    });
    it('the team page shows when a viewer last opened the app (nobody else)', async () => {
        await as(V1);
        await db.query(`select public.drillrig_seen('device-one','browser','android','2.113.0')`);
        await as(OWN);
        const t = await one('select public.drillrig_team($1) r', [co]);
        expect(Date.now() - Date.parse(t.members.find((m) => m.user_id === V1).seen_at)).toBeLessThan(60000);
        expect(t.members.filter((m) => m.role !== 'viewer').every((m) => m.seen_at === null)).toBe(true);
    });
    it('"Let them edit too" makes office staff; stop access works at once and forgets the ticks', async () => {
        await setMember(V1, 'office', [], { bills: true });
        expect((await push([put('bill', 'b9', { billNo: 'X-9', rigId: rig['1'], snapshot: {} })])).rejected).toEqual([]);
        await setMember(V1, 'viewer', [], { bills: true, all_rigs: true }, false);
        await expect(pull()).rejects.toThrow(/not a member/);
        expect((await rows('select status, perms from drillrig.member where user_id=$1', [V1]))[0]).toEqual({ status: 'removed', perms: {} });
    });
    it('managers and owners as before', async () => {
        await join(MAN, 'manager', [rig['2']]);
        expect((await push([put('cash', 'm1', { type: 'expense', amount: 5, rigId: rig['2'], holderId: MAN }), put('bill', 'b1', { rigId: rig['1'] })])).rejected).toEqual([{ kind: 'bill', id: 'b1', reason: 'rig' }]);
        expect((await ids()).filter((x) => /1$/.test(x) && !['c1', 'd1', 'g1', 'm1'].includes(x))).toEqual([]);
        await as(OWN);
        expect((await ids()).length).toBeGreaterThan(20);
    });
});
