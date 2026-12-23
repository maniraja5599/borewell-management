// Something moved to another rig: supabase/drillrig/0051_moved_rows.sql on real Postgres (PGlite).
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const dir = new URL('../supabase/drillrig/', import.meta.url);
const [OWN, M1, M2, M3] = ['a1', 'a2', 'a3', 'a4'].map((n) => `00000000-0000-4000-8000-0000000000${n}`);
let db; let co; let rig;
const as = (u) => db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [u]);
const rows = async (s, p) => (await db.query(s, p)).rows;
const push = async (list) => (await rows('select public.drillrig_push($1,$2) r', [co, JSON.stringify(list)]))[0].r;
const pull = async (since = 0) => (await rows('select * from public.drillrig_pull($1,$2,1000)', [co, since]));
const lastRev = async () => Number((await rows('select max(rev) m from drillrig.record'))[0].m);
const put = (kind, id, data) => ({ kind, id, data: { id, ...data } });
const pick = (list) => list.map((r) => [r.kind, r.id, r.deleted, r.data, r.rig_id]);

beforeAll(async () => {
    db = new PGlite();
    await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth;
      create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz default now(), raw_user_meta_data jsonb default '{}', created_at timestamptz default now(), last_sign_in_at timestamptz default now());
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;`);
    for (const u of [OWN, M1, M2, M3]) await db.query('insert into auth.users(id,email,raw_user_meta_data) values($1,$2,$3)', [u, `${u.slice(-2)}@x.com`, { full_name: `Name ${u.slice(-2)}` }]);
    for (const f of readdirSync(dir).filter((x) => /^00\d\d_.*\.sql$/.test(x) && !/^(0002|0036)/.test(x)).sort()) await db.exec(readFileSync(new URL(f, dir), 'utf8'));
    await as(OWN);
    const mine = async () => (await rows(`select * from public.drillrig_my_company('Co A','SM')`))[0];
    co = (await mine()).company_id;
    for (let i = 2; i <= 12; i++) await db.query('select public.drillrig_save_rig($1,null,$2,$3)', [co, `Rig ${i}`, `R${i}`]);
    rig = Object.fromEntries((await mine()).rigs.map((r) => [r.name.replace('Rig ', ''), r.id]));
    for (const [u, list] of [[M1, ['1']], [M2, ['10']], [M3, ['1', '2']]]) {
        await db.query(`insert into drillrig.member(company_id,user_id,email,display_name,role,status) values($1,$2,$3,'Manager','manager','active')`, [co, u, `${u.slice(-2)}@x.com`]);
        for (const n of list) await db.query('insert into drillrig.member_rig(company_id,user_id,rig_id) values($1,$2,$3)', [co, u, rig[n]]);
    }
    await as(OWN);
    await push([put('worker', 'w1', { name: 'Ravi', rigId: rig['1'] }), put('worker', 'w2', { name: 'Kumar', rigId: rig['1'] }),
        put('tool', 't1', { tool: 'bit', code: 'B1', rigId: rig['1'] }), put('vehicle', 'v1', { type: 'lorry', rigId: rig['1'] })]);
}, 120000);

describe('0051 something moved to another rig', () => {
    let before;
    it('the old rig\'s manager is told once and gets nothing of the other rig; the new one gets the record; the owner sees no difference', async () => {
        await as(M1);
        expect((await pull()).map((r) => r.id).sort()).toEqual(['t1', 'v1', 'w1', 'w2']);
        before = await lastRev();
        await as(OWN);
        expect((await push([put('worker', 'w1', { name: 'Ravi', rigId: rig['10'], away: { [rig['1']]: { bal: -500, day: '2026-12-22' } } }), put('tool', 't1', { tool: 'bit', code: 'B1', rigId: rig['10'] })])).rejected).toEqual([]);
        await as(M1);
        expect(pick(await pull(before)).sort()).toEqual([['tool', 't1', true, { moved: true }, null], ['worker', 'w1', true, { moved: true }, null]]);
        expect((await pull(before)).every((r) => r.updated_by === null)).toBe(true);
        expect(await pull(await lastRev())).toEqual([]);
        await as(M2);
        expect(pick(await pull(before)).map((r) => [r[1], r[2], r[4]]).sort()).toEqual([['t1', false, rig['10']], ['w1', false, rig['10']]]);
        expect((await pull(before)).find((r) => r.id === 'w1').data.away).toEqual({ [rig['1']]: { bal: -500, day: '2026-12-22' } });
        await as(OWN);
        expect((await pull(before)).map((r) => [r.id, r.deleted, r.data.moved])).toEqual([['w1', false, undefined], ['t1', false, undefined]]);
    });
    it('a new phone (first download) gets only what is there now', async () => {
        await as(M1);
        expect((await pull(0)).map((r) => r.id).sort()).toEqual(['v1', 'w2']);
    });
    it('a manager of both rigs keeps the record; to a rig neither has: both lose it', async () => {
        await as(OWN);
        let at = await lastRev();
        await push([put('vehicle', 'v1', { type: 'lorry', rigId: rig['2'] })]);
        await as(M3);
        expect((await pull(at)).map((r) => [r.id, r.deleted])).toEqual([['v1', false]]);
        await as(M1);
        expect((await pull(at)).map((r) => [r.id, r.deleted])).toEqual([['v1', true]]);
        await as(OWN);
        at = await lastRev();
        await push([put('vehicle', 'v1', { type: 'lorry', rigId: rig['5'] })]);
        for (const [u, n] of [[M1, 1], [M3, 1], [M2, 0]]) { await as(u); expect((await pull(at)).filter((r) => r.deleted)).toHaveLength(n); }
    });
    it('moved back: the full record again, for the other one the short line; the office has no rig', async () => {
        await as(OWN);
        let at = await lastRev();
        await push([put('worker', 'w1', { name: 'Ravi', rigId: rig['1'] })]);
        await as(M1);
        expect(pick(await pull(at))).toEqual([['worker', 'w1', false, { id: 'w1', name: 'Ravi', rigId: rig['1'] }, rig['1']]]);
        await as(M2);
        expect(pick(await pull(at))).toEqual([['worker', 'w1', true, { moved: true }, null]]);
        expect((await rows(`select moved_from from drillrig.record where id = 'w1'`))[0].moved_from).toEqual([rig['10']]);
        await as(OWN);
        at = await lastRev();
        await push([put('worker', 'w2', { name: 'Kumar', rigId: null })]);
        await as(M1);
        expect(pick(await pull(at))).toEqual([['worker', 'w2', true, { moved: true }, null]]);
    });
    it('a change that is not a move adds nothing; a deleted record stays a plain delete; v2 gives the same lines', async () => {
        await as(OWN);
        const at = await lastRev();
        await push([put('tool', 't1', { tool: 'bit', code: 'B1x', rigId: rig['10'] })]);
        expect((await rows(`select moved_from from drillrig.record where id = 't1'`))[0].moved_from).toEqual([rig['1']]);
        await push([{ kind: 'worker', id: 'w1', data: {}, deleted: true }]);
        await as(M1);
        const got = await pull(at);
        expect(got.map((r) => [r.id, r.deleted, r.data])).toEqual([['t1', true, { moved: true }], ['w1', true, {}]]);
        const v2 = (await rows('select public.drillrig_pull_v2($1,$2,500) r', [co, at]))[0].r.rows;
        expect(v2.map((r) => [r.id, r.deleted, r.data])).toEqual(got.map((r) => [r.id, r.deleted, r.data]));
    });
    it('pages stay in order and complete with moved lines between them', async () => {
        await as(OWN);
        const at = await lastRev();
        await push(Array.from({ length: 30 }, (_, i) => put('tool', `m${i}`, { tool: 'bit', rigId: rig[i % 3 === 0 ? '10' : '1'] })));
        await push(Array.from({ length: 30 }, (_, i) => put('tool', `m${i}`, { tool: 'bit', rigId: rig[i % 2 ? '1' : '10'] })));
        await as(M1);
        const seen = []; let since = at;
        for (;;) {
            const page = await rows('select * from public.drillrig_pull($1,$2,7)', [co, since]);
            seen.push(...page);
            if (page.length < 7) break;
            since = page[page.length - 1].rev;
        }
        expect(seen.map((r) => Number(r.rev))).toEqual([...seen.map((r) => Number(r.rev))].sort((a, b) => a - b));
        // on Rig 1 now: 15 records; went from Rig 1 to Rig 10: i even and not a multiple of 3 = 10
        expect([seen.filter((r) => !r.deleted).length, seen.filter((r) => r.data.moved).length]).toEqual([15, 10]);
    });
    it('the trigger function is not callable from outside; running the file again changes nothing', async () => {
        await as(OWN);
        const all = await pull();
        await db.exec(readFileSync(new URL('0051_moved_rows.sql', dir), 'utf8'));
        expect(await pull()).toEqual(all);
        await expect(db.query('set role anon').then(() => db.query('select * from public.drillrig_pull($1,0,10)', [co]))).rejects.toThrow(/permission denied/);
        await db.query('reset role');
    });
});
