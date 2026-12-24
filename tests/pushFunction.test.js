// The edge function drillrig-push itself (supabase/functions), run here against real Postgres (PGlite) with a
// stand-in for web-push: who gets what, Allow / Don't allow from the message, nothing sent twice.
import { describe, it, expect, beforeAll } from 'vitest';
import { stripTypeScriptTypes } from 'node:module';
import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import * as messages from '../supabase/functions/drillrig-push/messages.js';

const dir = new URL('../supabase/drillrig/', import.meta.url);
const [OWN, MGR, PAR] = ['a1', 'a2', 'a4'].map((n) => `00000000-0000-4000-8000-0000000000${n}`);
let db; let co; let rig; let handler;
const out = []; // every phone message: { to, title, body, ask, ... }
let fail = null;
const as = (u) => db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [u]);
const rows = async (s, p) => (await db.query(s, p)).rows;
const rpc = async (n, a, p) => Object.values((await rows(`select public.${n}(${a}) r`, p))[0])[0];
const push = async (uid, data) => {
    await as(uid);
    const full = { rigId: rig, createdAt: new Date().toISOString(), snapshot: { docType: 'INVOICE', grandTotal: 90000 }, payments: [], ...data };
    return rpc('drillrig_push', '$1,$2::jsonb', [co, JSON.stringify([{ kind: 'bill', id: data.id, data: full }])]);
};
const phone = async (uid, n, kinds, hour = 8) => {
    await as(uid);
    return rpc('drillrig_push_save', '$1,$2,$3,$4,$5,$6::text[]', [co, `https://fcm.googleapis.com/fcm/send/${n}`, 'B'.repeat(80), `${n}${'C'.repeat(20)}`, hour, kinds]);
};
const call = async (body, key = 'ck') => (await handler(new Request('https://x/', { method: 'POST', headers: { 'x-cron-key': key }, body: JSON.stringify(body) }))).json();
const take = () => out.splice(0);

beforeAll(async () => {
    db = new PGlite();
    await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; create schema net;
      create function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds integer default 5000) returns bigint language sql as $$ select 1::bigint $$;
      create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz default now(), raw_user_meta_data jsonb default '{}', created_at timestamptz default now(), last_sign_in_at timestamptz default now());
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;`);
    for (const [u, n] of [[OWN, 'Mani'], [MGR, 'Kumar'], [PAR, 'Priya']]) await db.query('insert into auth.users(id,email,raw_user_meta_data) values($1,$2,$3)', [u, `${n}@x.com`, { full_name: n }]);
    for (const f of readdirSync(dir).filter((x) => /^00\d\d_.*\.sql$/.test(x) && !/^(0002|0036)/.test(x)).sort()) await db.exec(readFileSync(new URL(f, dir), 'utf8'));
    await db.exec(`insert into drillrig.push_config (vapid_public, vapid_private, cron_key) values ('p','s','ck')`);
    await as(OWN);
    const c = (await rows(`select * from public.drillrig_my_company('Co A','A')`))[0];
    co = c.company_id;
    rig = c.rigs[0].id;
    for (const [u, role, ph] of [[MGR, 'manager', '9840011111'], [PAR, 'owner', '9840033333']]) {
        await as(OWN);
        const inv = await rpc('drillrig_invite_link', '$1,$2,$3,$4,$5::uuid[],$6::jsonb', [co, ph, 'x', role, [rig], '{}']);
        await as(u);
        await rpc('drillrig_join_with_code', '$1', [inv.code]);
    }
    await phone(OWN, 'own', ['bill', 'paid', 'ask']);
    await phone(PAR, 'par', ['ask']);
    await phone(MGR, 'mgr', ['bill', 'paid', 'ask', 'stock']);

    // The function as it is deployed; only its imports are handed in here.
    const sql = async (parts, ...vals) => rows(parts.reduce((s, x, i) => s + x + (i < vals.length ? `$${i + 1}` : ''), ''), vals);
    const webpush = {
        setVapidDetails() {},
        async sendNotification(sub, text, opt) {
            if (fail) throw fail;
            out.push({ to: sub.endpoint.split('/').pop(), ...JSON.parse(text), urgency: opt.urgency });
        }
    };
    const src = readFileSync(new URL('../supabase/functions/drillrig-push/index.ts', import.meta.url), 'utf8').replace(/^import .*$/gm, '');
    const load = new Function('postgres', 'webpush', 'createClient', 'alertMessage', 'dailyMessage', 'joinAlerts', 'Deno', stripTypeScriptTypes(src));
    load(() => sql, webpush, () => ({}), messages.alertMessage, messages.dailyMessage, messages.joinAlerts, { env: { get: () => 'x' }, serve: (h) => { handler = h; } });
}, 120000);

describe('drillrig-push', () => {
    it('a wrong key sends nothing', async () => {
        expect(await call({ mode: 'instant' }, 'nope')).toEqual({ ok: false });
        expect(take()).toEqual([]);
    });

    it('new bill by the manager: the owner who wants bills, at once and once; not the manager', async () => {
        await push(MGR, { id: 'b1', billNo: 'A-1', custName: 'Ravi' });
        expect((await call({ mode: 'instant' })).sent).toBe(1);
        expect(take()).toEqual([expect.objectContaining({ to: 'own', title: 'New bill ₹90,000', body: 'Kumar made A-1. Ravi', pic: 'receipt', acts: [{ a: 'open', t: 'Open bill' }], url: './?openbill=b1', urgency: 'high' })]);
        expect((await call({ mode: 'instant' })).sent).toBe(0);
    });

    it('a question: each owner has an own key; Allow works; the second is too late; the manager is told', async () => {
        await as(MGR);
        const id = (await rpc('drillrig_ask', '$1,$2,$3', [co, 'bill_delete', 'b1'])).row.id;
        await call({ mode: 'instant' });
        const got = take();
        expect(got.map((x) => x.to).sort()).toEqual(['own', 'par']);
        expect(got[0].title).toBe('Kumar needs your OK');
        expect(got[0].body).toBe('Delete bill A-1 (Ravi), ₹90,000?');
        const key = Object.fromEntries(got.map((x) => [x.to, x.ask]));
        expect(key.own).toMatch(/^[0-9a-f]{48}$/);
        expect(key.own).not.toBe(key.par);
        expect((await call({ mode: 'answer', key: 'x', yes: true }, '')).ok).toBe(false);
        expect(await call({ mode: 'answer', key: key.par, yes: true }, '')).toMatchObject({ ok: true, already: false, status: 'yes', by: 'Kumar', answered_by: 'Priya' });
        expect((await call({ mode: 'answer', key: key.own, yes: false }, '')).ok).toBe(false);
        expect((await rows('select status from drillrig.approval where id=$1', [id]))[0].status).toBe('yes');
        expect((await rows(`select deleted from drillrig.record where id='b1'`))[0].deleted).toBe(true);
        await call({ mode: 'instant' });
        expect(take()).toEqual([expect.objectContaining({ to: 'mgr', title: 'Priya said yes' })]);
    });

    it('a question already answered is not sent any more; a phone that is gone is dropped', async () => {
        await push(MGR, { id: 'b2', billNo: 'A-2' });
        await call({ mode: 'instant' });
        take();
        await as(MGR);
        const id = (await rpc('drillrig_ask', '$1,$2,$3', [co, 'skip_work', 'b2'])).row.id;
        await as(OWN);
        await rpc('drillrig_decide', '$1,$2,$3', [co, id, false]);
        await call({ mode: 'instant' });
        expect(take().map((x) => x.title)).toEqual(['Mani did not allow it']);
        await push(MGR, { id: 'b3', billNo: 'A-3' });
        fail = Object.assign(new Error('gone'), { statusCode: 410 });
        await call({ mode: 'instant' });
        fail = null;
        expect(await rows('select 1 from drillrig.push_sub where user_id=$1', [OWN])).toHaveLength(0);
    });

    it('the hourly run: daily reminders as before, and what was left over', async () => {
        const hour = new Date(Date.now() + 330 * 60000).getUTCHours();
        await phone(MGR, 'mgr', ['stock'], hour);
        await phone(OWN, 'own', ['bill'], (hour + 1) % 24);
        await as(MGR);
        await rpc('drillrig_push_items', '$1,$2,$3::jsonb', [co, 'https://fcm.googleapis.com/fcm/send/mgr', JSON.stringify([{ kind: 'stock', title: 'Pipes low', text: '12 left' }])]);
        await push(MGR, { id: 'b4', billNo: 'A-4' });
        expect(await call({ mode: 'cron' })).toMatchObject({ ok: true, sent: 1, late: 1 });
        expect(take().map((x) => [x.to, x.title])).toEqual([['own', 'New bill ₹90,000'], ['mgr', 'Pipes low']]);
    });
});
