// Help tickets (supabase/drillrig/0056) on real Postgres (PGlite).
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const dir = new URL('../supabase/drillrig/', import.meta.url);
const [ADM, OWN, STAFF, OTHER, NONE] = Array.from({ length: 5 }, (_, i) => `00000000-0000-4000-8000-0000000000c${i}`);
let db; const co = {};
const rows = async (s, p) => (await db.query(s, p)).rows;
const as = (u) => db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [u || '']);
const rpc = async (u, n, a = '', p = []) => { await as(u); return Object.values((await rows(`select public.${n}(${a}) r`, p))[0])[0]; };
const send = (u, text = 'The PDF is empty', o = {}) => rpc(u, 'drillrig_ticket_send', '$1::jsonb', [JSON.stringify({ kind: 'problem', text, page: 'history', version: '2.120.0', os: 'android', company: co[OWN], ...o })]);
const mine = (u, c = co[OWN]) => rpc(u, 'drillrig_tickets', '$1', [c]);
const more = (u, id, t) => rpc(u, 'drillrig_ticket_more', '$1, $2', [id, t]);
const okay = (u, id, v) => rpc(u, 'drillrig_ticket_ok', '$1, $2', [id, v]);
const answer = (id, t = 'It is fixed now.') => rpc(ADM, 'drillrig_admin_ticket_answer', '$1, $2', [id, t]);
const news = (u) => rpc(u, 'drillrig_ticket_news');
const queue = (k) => rows(`select only_to, company_id, data from drillrig.alert_queue where kind = $1 order by id`, [k]);

beforeAll(async () => {
    db = new PGlite();
    await db.exec(`
        create role anon; create role authenticated; create role service_role; create schema auth;
        create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz default now(), raw_user_meta_data jsonb default '{}', created_at timestamptz default now(), last_sign_in_at timestamptz default now());
        create table auth.sessions (id uuid primary key default gen_random_uuid(), user_id uuid, created_at timestamptz default now(), updated_at timestamptz default now(), refreshed_at timestamp, user_agent text);
        create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
        create schema net; create table net.calls (id serial, body jsonb);
        create function net.http_post(url text, headers jsonb, body jsonb, timeout_milliseconds int) returns bigint language sql as $$ insert into net.calls (body) values (body) returning id $$;`);
    for (const [i, u] of [ADM, OWN, STAFF, OTHER, NONE].entries()) await db.query(`insert into auth.users (id, email) values ($1, $2)`, [u, `n${i}@gmail.com`]);
    for (const f of readdirSync(dir).filter((x) => /^00\d\d_.*\.sql$/.test(x) && !/^(0002|0036)/.test(x)).sort()) await db.exec(readFileSync(new URL(f, dir), 'utf8'));
    for (const f of ['0056_tickets.sql', '0057_ticket_help.sql', '0057_ticket_help.sql']) await db.exec(readFileSync(new URL(f, dir), 'utf8')); // safe to run again
    await db.query(`insert into drillrig.admin (user_id) values ($1)`, [ADM]);
    for (const u of [ADM, OWN, OTHER]) { await as(u); co[u] = (await rows(`select * from public.drillrig_my_company('Biz', 'RB')`))[0].company_id; }
    await db.query(`insert into drillrig.member (company_id, user_id, role, display_name) values ($1, $2, 'office', 'Kumar')`, [co[OWN], STAFF]);
    await db.query(`insert into drillrig.profile (user_id, phone) values ($1, '+919842712345')`, [OWN]);
    for (const [n, u, c] of [[1, OWN, co[OWN]], [2, ADM, co[ADM]], [3, ADM, co[ADM]]]) await db.query(`insert into drillrig.push_sub (company_id, user_id, endpoint, p256dh, auth) values ($1, $2, $3, 'pppppppppppppppppppppppp', 'aaaaaaaaaaaa')`, [c, u, `https://push.example.com/p-${n}`]);
}, 120000);
beforeEach(() => db.exec('delete from drillrig.ticket; delete from drillrig.alert_queue;'));

describe('0056 help tickets', () => {
    it('0057: the Help topic that was opened goes to the super admin only; an older app sends none', async () => {
        const a = await send(OWN, 'PDF varala', { help: 'whatsapp' }); const b = await send(OWN, 'Another one'); const c = await send(OWN, 'Long one', { help: 'x'.repeat(200) }); const d = await send(OWN, 'Empty one', { help: '' });
        const seen = async (id) => (await rpc(ADM, 'drillrig_admin_ticket', '$1', [id])).help;
        expect([await seen(a.id), await seen(b.id), (await seen(c.id)).length, await seen(d.id)]).toEqual(['whatsapp', null, 40, null]);
        expect((await rpc(ADM, 'drillrig_admin_tickets')).rows.find((r) => r.id === a.id).help).toBe('whatsapp');
        expect('help' in (await mine(OWN))[0]).toBe(false);
        await expect(rpc(OWN, 'drillrig_admin_ticket', '$1', [a.id])).rejects.toThrow();
        const who = (await rows(`select has_function_privilege('anon', 'public.drillrig_ticket_send(jsonb)', 'execute') a, has_function_privilege('authenticated', 'public.drillrig_ticket_send(jsonb)', 'execute') b, has_function_privilege('authenticated', 'drillrig.ticket_row(drillrig.ticket)', 'execute') c`))[0];
        expect(who).toEqual({ a: false, b: true, c: false });
    });
    it('the owner and the staff can write; the super admin gets one message on their phone', async () => {
        const a = await send(OWN); const b = await send(STAFF, 'How do I add a pipe?', { kind: 'question' });
        expect([a.ok, b.ok]).toEqual([true, true]);
        const q = await queue('ticket');
        expect(q.map((x) => [x.only_to, x.company_id, x.data.step, x.data.business, x.data.text])).toEqual([[ADM, co[ADM], 'new', 'Biz', 'The PDF is empty'], [ADM, co[ADM], 'new', 'Biz', 'How do I add a pipe?']]);
        expect((await mine(OWN)).map((t) => [t.id, t.mine, t.by])).toEqual([[b.id, false, 'Kumar'], [a.id, true, null]]);
    });
    it('staff see only their own; another business sees nothing, even when it asks for this one', async () => {
        await send(OWN); await send(STAFF, 'My own words');
        expect((await mine(STAFF)).map((t) => t.says[0].text)).toEqual(['My own words']);
        expect(await mine(OTHER)).toEqual([]); expect(await mine(NONE)).toEqual([]); expect(await mine(null)).toEqual([]);
    });
    it('a removed staff member keeps their own; the owner of another business cannot put a ticket in this one', async () => {
        const r = await send(OTHER, 'Not my business', { company: co[OWN] });
        expect((await rows('select company_id from drillrig.ticket where id = $1', [r.id]))[0].company_id).toBe(co[OTHER]);
        expect(await mine(OWN)).toEqual([]);
        const n = await send(NONE, 'No business yet'); expect((await rows('select company_id from drillrig.ticket where id = $1', [n.id]))[0].company_id).toBe(null);
        expect((await rpc(ADM, 'drillrig_admin_ticket', '$1', [n.id])).business).toBe('No business yet');
    });
    it('nobody reads the tables; only the super admin uses the admin functions; signed out = nothing', async () => {
        const { id } = await send(OWN);
        await db.exec('set role authenticated');
        for (const t of ['ticket', 'ticket_say']) await expect(rows(`select * from drillrig.${t}`)).rejects.toThrow(/permission/);
        await expect(rows(`select drillrig.ticket_says(${id})`)).rejects.toThrow(/permission/);
        await db.exec('reset role');
        for (const u of [OWN, STAFF]) for (const q of ['drillrig_admin_tickets()', `drillrig_admin_ticket(${id})`, `drillrig_admin_ticket_answer(${id}, 'Hello there')`, `drillrig_admin_ticket_state(${id}, 'done')`]) { await as(u); await expect(rows(`select public.${q}`)).rejects.toThrow(); }
        await db.exec('set role anon'); for (const q of [`drillrig_ticket_send('{}'::jsonb)`, 'drillrig_tickets()', 'drillrig_ticket_news()']) await expect(rows(`select public.${q}`)).rejects.toThrow(/permission/); await db.exec('reset role');
        await expect(send(null)).rejects.toThrow(/Sign in/);
    });
    it('another person cannot write, answer or mark a ticket that is not theirs, not even the owner', async () => {
        const { id } = await send(STAFF); await answer(id);
        for (const u of [OWN, OTHER]) {
            await expect(more(u, id, 'I am in your ticket')).rejects.toThrow(/not there/);
            expect(await okay(u, id, true)).toMatchObject({ again: true }); await rpc(u, 'drillrig_ticket_seen', '$1', [id]);
        }
        expect((await mine(STAFF))[0]).toMatchObject({ news: true, answered: true, state: 'looking' }); expect((await mine(OWN))[0].news).toBe(false);
    });
    it('sent twice (double tap, answer lost on a weak signal) is one ticket and one phone message', async () => {
        const [a, b] = await Promise.all([send(OWN), send(OWN)]); const c = await send(OWN, ' The PDF is empty \n');
        expect(new Set([a.id, b.id, c.id]).size).toBe(1); expect(await queue('ticket')).toHaveLength(1);
    });
    it('5 a day for one person, not for the whole business; tomorrow again', async () => {
        for (let i = 0; i < 5; i++) await send(OWN, `Problem number ${i}`);
        await expect(send(OWN, 'One more')).rejects.toThrow(/5 today/); expect((await send(STAFF, 'Mine still goes')).ok).toBe(true);
        await db.query(`update drillrig.ticket set made_at = made_at - interval '1 day' where user_id = $1`, [OWN]); expect((await send(OWN, 'One more')).ok).toBe(true);
    });
    it('wrong input says what to do; 1,000 letters in Tamil go, new lines stay', async () => {
        await expect(send(OWN, ' a ')).rejects.toThrow(/few words/); await expect(send(OWN, 'x'.repeat(1001))).rejects.toThrow(/1,000/);
        await expect(send(OWN, 'Hello there', { kind: 'bug' })).rejects.toThrow(/Choose/); await expect(send(OWN, 'Hello there', { kind: null })).rejects.toThrow(/Choose/);
        expect((await send(OWN, 'அ'.repeat(1000))).ok).toBe(true);
        const r = await send(OWN, 'One\r\n\n\n\nTwo\u0007', { page: 'p'.repeat(99), version: 'v'.repeat(99), os: 'o'.repeat(99) });
        expect((await rpc(ADM, 'drillrig_admin_ticket', '$1', [r.id])).says[0].text).toBe('One\n\nTwo');
    });
    it('our answer: new for the person until they open it, one phone message only to them', async () => {
        const { id } = await send(OWN); expect(await news(OWN)).toBe(0);
        expect(await answer(id)).toMatchObject({ ok: true, told: 1 }); expect(await answer(id)).toMatchObject({ again: true }); // a second tap
        expect(await news(OWN)).toBe(1); expect(await news(STAFF)).toBe(0);
        expect((await queue('ticket_answer')).map((q) => [q.only_to, q.data.text])).toEqual([[OWN, 'It is fixed now.']]);
        await rpc(OWN, 'drillrig_ticket_seen', '$1', [id]); expect(await news(OWN)).toBe(0);
        const s = await send(STAFF); expect(await answer(s.id)).toMatchObject({ told: 0 }); // no phone alerts: they see it in the app
        expect(await news(STAFF)).toBe(1);
    });
    it('"Yes" makes it done; "Not yet" opens it again and tells us; two taps count once', async () => {
        const { id } = await send(OWN); await db.exec('delete from drillrig.alert_queue');
        await okay(OWN, id, false); expect((await mine(OWN))[0].says).toHaveLength(1); // no answer yet: nothing to say yes or no to
        await answer(id); await okay(OWN, id, true); await okay(OWN, id, true);
        expect((await mine(OWN))[0]).toMatchObject({ state: 'done', ok: true, answered: false }); expect((await mine(OWN))[0].says).toHaveLength(3); expect(await queue('ticket')).toHaveLength(0);
        await answer(id, 'Glad to hear it.'); await okay(OWN, id, false); await okay(OWN, id, false);
        expect((await mine(OWN))[0]).toMatchObject({ state: 'new', ok: false }); expect((await queue('ticket')).map((q) => q.data.step)).toEqual(['not_yet']);
    });
    it('writing more: opens a done one again; many lines give us one message until we answer; 20 a day', async () => {
        const { id } = await send(OWN); await rpc(ADM, 'drillrig_admin_ticket_state', '$1, $2', [id, 'done']); await db.exec('delete from drillrig.alert_queue');
        await more(OWN, id, 'It came back'); expect((await mine(OWN))[0].state).toBe('new');
        for (let i = 0; i < 18; i++) await more(OWN, id, `Line ${i}`);
        await expect(more(OWN, id, 'Line 99')).rejects.toThrow(/WhatsApp/); expect(await queue('ticket')).toHaveLength(1);
    });
    it('the admin page: true numbers, who, phone, bills, errors', async () => {
        const { id } = await send(OWN); await send(STAFF, 'An idea for you', { kind: 'idea' });
        await rpc(OWN, 'drillrig_app_error', '$1::jsonb', [JSON.stringify([{ message: 'pdf broke', place: 'a.js:1', times: 2 }])]);
        const l = await rpc(ADM, 'drillrig_admin_tickets'); expect(l).toMatchObject({ new: 2, looking: 0, done: 0, phones: 2 }); expect(l.rows).toHaveLength(2);
        expect(await rpc(ADM, 'drillrig_admin_ticket', '$1', [id])).toMatchObject({ business: 'Biz', role: 'owner', phone: '+919842712345', bills: 0, page: 'history', version: '2.120.0', os: 'android', errors: { count: 1, message: 'pdf broke' } });
        await expect(rpc(ADM, 'drillrig_admin_ticket_state', '$1, $2', [id, 'gone'])).rejects.toThrow(/Choose/);
        for (const c of [rpc(ADM, 'drillrig_admin_ticket', '$1', [999999])]) await expect(c).rejects.toThrow(/not there/);
        await expect(answer(999999)).rejects.toThrow(/not there/);
    });
    it('0081: the person closes their own ticket, answered or not; nobody else can; writing opens it again', async () => {
        const shut = (u, id) => rpc(u, 'drillrig_ticket_close', '$1', [id]); const { id } = await send(STAFF); await db.exec('delete from drillrig.alert_queue');
        for (const u of [OWN, OTHER]) await expect(shut(u, id)).rejects.toThrow(/not there/);
        await expect(shut(null, id)).rejects.toThrow();
        expect(await shut(STAFF, id)).toEqual({ ok: true }); expect((await shut(STAFF, id)).again).toBe(true);
        const t = (await mine(STAFF))[0]; expect([t.state, t.says.length, t.says[1].text]).toEqual(['done', 2, 'I closed this ticket.']); expect(await queue('ticket')).toHaveLength(0);
        await more(STAFF, id, 'It came back'); expect((await mine(STAFF))[0].state).toBe('new'); expect(await queue('ticket')).toHaveLength(1);
        await answer(id); expect(await news(STAFF)).toBe(1); await shut(STAFF, id); expect(await news(STAFF)).toBe(0);
    });
    it('a deleted person or business takes its tickets along; old alert kinds still work', async () => {
        await db.query(`insert into auth.users (id, email) values ('00000000-0000-4000-8000-0000000000d9', 'gone@gmail.com')`);
        await send('00000000-0000-4000-8000-0000000000d9', 'I will leave'); await db.exec(`delete from auth.users where id = '00000000-0000-4000-8000-0000000000d9'`);
        expect(await rows('select 1 from drillrig.ticket')).toHaveLength(0); expect(await rows('select 1 from drillrig.ticket_say')).toHaveLength(0);
        for (const k of ['bill', 'paid', 'ask', 'joined', 'answer', 'tester', 'store', 'day', 'refer', 'today', 'notice']) await db.query('insert into drillrig.alert_queue (company_id, kind) values ($1, $2)', [co[OWN], k]);
    });
});
