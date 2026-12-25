// Festival wishes by themselves (supabase/drillrig/0063) on real Postgres (PGlite).
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { alertMessage, joinAlerts, MESSAGE_PICS } from '../supabase/functions/drillrig-push/messages.js';
import { has3d } from '../src/ui/icons3d.js';

const dir = new URL('../supabase/drillrig/', import.meta.url);
const file = readFileSync(new URL('0063_festivals.sql', dir), 'utf8');
const [ADM, OWN] = [0, 1].map((i) => `00000000-0000-4000-8000-0000000000f${i}`);
let db;
const rows = async (s, p) => (await db.query(s, p)).rows;
const as = (u) => db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [u || '']);
const rpc = async (n, a = '', p = []) => Object.values((await rows(`select public.${n}(${a}) r`, p))[0])[0];
const save = async (p) => { await as(ADM); return rpc('drillrig_admin_festival_save', '$1::jsonb', [JSON.stringify(p)]); };
const day = (n) => new Date(Date.now() + 330 * 60000 + n * 864e5).toISOString().slice(0, 10);
const hour = () => new Date(Date.now() + 330 * 60000).getUTCHours();
const fest = async (k) => (await rows(`select *, day::text as d, ok_day::text as ok, last_day::text as last from drillrig.festival where key = $1`, [k]))[0];
const put = (k, set) => db.exec(`update drillrig.festival set ${set} where key = '${k}'`);
const tick = async () => (await rows('select drillrig.notice_tick() n'))[0].n;
const queue = (kind) => rows(`select only_to, data from drillrig.alert_queue where kind = $1 order by id`, [kind]);
const seen = async (u) => { await as(u); return rpc('drillrig_notice'); };
const plusYear = (ymd) => `${Number(ymd.slice(0, 4)) + 1}${ymd.slice(4) === '-02-29' ? '-02-28' : ymd.slice(4)}`;
const clear = () => db.exec(`delete from drillrig.notice; delete from drillrig.alert_queue; update drillrig.festival set day = current_date + 200, ok_day = null, asked_on = null, is_on = true, last_day = null;`);

beforeAll(async () => {
    db = new PGlite();
    await db.exec(`
        create role anon; create role authenticated; create role service_role; create schema auth;
        create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz default now(), raw_user_meta_data jsonb default '{}', created_at timestamptz default now(), last_sign_in_at timestamptz default now());
        create table auth.sessions (id uuid primary key default gen_random_uuid(), user_id uuid, created_at timestamptz default now(), updated_at timestamptz default now(), refreshed_at timestamp, user_agent text);
        create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
        create schema net; create table net.calls (id serial, body jsonb);
        create function net.http_post(url text, headers jsonb, body jsonb, timeout_milliseconds int) returns bigint language sql as $$ insert into net.calls (body) values (body) returning id $$;`);
    for (const [i, u] of [ADM, OWN].entries()) await db.query(`insert into auth.users (id, email) values ($1, $2)`, [u, `f${i}@gmail.com`]);
    for (const f of readdirSync(dir).filter((x) => /^00\d\d_.*\.sql$/.test(x) && !/^(0002|0036)/.test(x)).sort()) await db.exec(readFileSync(new URL(f, dir), 'utf8'));
    await db.query(`insert into drillrig.admin (user_id) values ($1)`, [ADM]);
    for (const [i, u] of [ADM, OWN].entries()) {
        await as(u); const c = (await rows(`select * from public.drillrig_my_company('Biz', 'RB')`))[0].company_id;
        await db.query(`insert into drillrig.push_sub (company_id, user_id, endpoint, p256dh, auth) values ($1, $2, $3, 'pppppppppppppppppppppppp', 'aaaaaaaaaaaa')`, [c, u, `https://push.example.com/f-${i}`]);
    }
}, 120000);

describe('0063 festivals', () => {
    it('the 13 festivals of 2027, each with words that fit and a picture the app and the phone message have', async () => {
        const all = await rows(`select *, day::text as d from drillrig.festival order by day`);
        expect(all.map((f) => `${f.key} ${f.d}${f.ask ? ' ask' : ''}`)).toEqual(['newyear 2027-01-01', 'pongal 2027-01-15', 'republic 2027-01-26', 'ramzan 2027-03-10 ask', 'ugadi 2027-04-07 ask', 'tamilnewyear 2027-04-14', 'mayday 2027-05-01',
            'bakrid 2027-05-17 ask', 'independence 2027-08-15', 'ganesh 2027-09-04 ask', 'ayudha 2027-10-08 ask', 'deepavali 2027-10-28 ask', 'christmas 2027-12-25']);
        for (const f of all) { expect(has3d(f.pic), f.pic).toBe(true); expect(MESSAGE_PICS, f.pic).toContain(f.pic); expect(f.body).toMatch(/From DrillRig$/); expect(f.moves).toBe(f.ask); }
    });
    it('run again: what was changed stays', async () => {
        await put('pongal', `body = 'Mine'`); await db.exec(file); expect((await fest('pongal')).body).toBe('Mine');
        expect(await rows('select 1 from drillrig.festival')).toHaveLength(13);
    });
    it('only the super admin; nobody reads the table', async () => {
        await as(OWN);
        for (const q of [`drillrig_admin_festivals()`, `drillrig_admin_festival_save('{}'::jsonb)`, `drillrig_admin_festival_delete('pongal')`, `drillrig_admin_festival_test('pongal')`]) await expect(rows(`select public.${q}`)).rejects.toThrow();
        await db.exec('set role authenticated');
        for (const q of ['* from drillrig.festival', 'drillrig.festival_tick()', `drillrig.festival_wish('pongal')`, `drillrig.festival_next('pongal')`]) await expect(rows(`select ${q}`)).rejects.toThrow(/permission/);
        await db.exec('reset role');
        await db.exec('set role anon'); await expect(rows('select public.drillrig_admin_festivals()')).rejects.toThrow(/permission/); await db.exec('reset role');
    });
    it('on the day: once, on every app and phone, with its picture and the refer button; then the next year', async () => {
        await clear(); await put('pongal', `day = '${day(0)}'`);
        expect(await tick()).toBe(2); expect(await tick()).toBe(0);
        expect(await seen(OWN)).toMatchObject({ pic: 'f-pongal', title: 'Happy Pongal!', from: day(0), till: day(1), link: 'refer' });
        expect((await queue('notice')).map((q) => q.data.pic)).toEqual(['f-pongal', 'f-pongal']);
        const f = await fest('pongal'); expect([f.d, f.last, f.ask]).toEqual([plusYear(day(0)), day(0), true]); // the 14th or the 15th: from now on it asks
        await clear(); await put('newyear', `day = '${day(0)}', refer = false`); await tick();
        expect((await seen(OWN)).link).toBe(undefined); expect((await fest('newyear')).ask).toBe(false); await put('newyear', 'refer = true');
    });
    it('turned off, or a day the clock missed: nothing goes, the next year is set', async () => {
        await clear(); await put('mayday', `day = '${day(0)}', is_on = false`); await put('christmas', `day = '${day(-3)}'`); await put('republic', `day = '${day(-800)}'`); await tick();
        expect(await seen(OWN)).toBe(null); expect((await fest('mayday')).d).toBe(plusYear(day(0)));
        for (const k of ['christmas', 'republic']) expect((await fest(k)).d > day(0)).toBe(true);
        expect((await fest('republic')).d < day(366)).toBe(true);
    });
    it('a day that moves: asked 7 and 2 days before, no wish without a yes, then "date to set"', async () => {
        await clear(); await put('ramzan', `day = '${day(7)}'`); await tick(); await tick();
        const q = await queue('adm_fest'); expect(q).toHaveLength(1); expect(q[0].only_to).toBe(ADM);
        expect(alertMessage('adm_fest', q[0].data)).toMatchObject({ title: expect.stringMatching(/^Ramzan: is \d+ \w{3} right\?$/), body: 'In 7 days. Say yes, or change the day. Without a yes no wish goes.', url: './admin.html#tab=festivals' });
        await put('ramzan', `day = '${day(2)}', asked_on = '${day(-5)}'`); await tick(); await tick(); expect(await queue('adm_fest')).toHaveLength(2);
        await put('ramzan', `day = '${day(0)}'`); await tick(); expect(await seen(OWN)).toBe(null);
        expect(await fest('ramzan')).toMatchObject({ d: null, last: day(0) });
        await clear(); await put('deepavali', `day = '${day(0)}', ok_day = '${day(0)}'`); await tick(); expect((await seen(OWN)).title).toBe('Happy Deepavali!');
        await put('bakrid', `day = '${day(5)}', ok_day = '${day(5)}'`); await tick(); expect(await queue('adm_fest')).toHaveLength(0); // yes was said
    });
    it('the list: what waits for a day in a new year', async () => {
        await clear(); await put('ugadi', `day = null, last_day = '2020-04-01'`); await put('ganesh', `day = null, last_day = '${day(0)}'`); await as(ADM);
        const d = await rpc('drillrig_admin_festivals'); const by = Object.fromEntries(d.rows.map((r) => [r.key, r]));
        expect([by.ugadi.to_set, by.ganesh.to_set, by.pongal.to_set]).toEqual([true, false, false]); expect(d.phones).toBe(2); expect(d.today).toBe(day(0));
        expect(alertMessage('adm_fest', { id: 'set', n: 6, year: 2028 })).toMatchObject({ title: 'Festivals of 2028: 6 days to set' });
        expect(joinAlerts([{ kind: 'adm_fest', data: { id: 'ramzan' } }, { kind: 'adm_fest', data: { id: 'ugadi' } }])).toHaveLength(2);
    });
    it('words, day, on or off, and the yes', async () => {
        await clear(); await put('ramzan', `day = '${day(6)}'`);
        await save({ key: 'ramzan', title: ' Eid   Mubarak! ', body: 'New words' }); expect(await fest('ramzan')).toMatchObject({ title: 'Eid Mubarak!', body: 'New words', ok: null }); // words are not a yes
        await expect(save({ key: 'ramzan', ok: day(5) })).rejects.toThrow(/changed/);
        await save({ key: 'ramzan', ok: day(6) }); expect((await fest('ramzan')).ok).toBe(day(6));
        await save({ key: 'ramzan', day: day(8) }); expect(await fest('ramzan')).toMatchObject({ d: day(8), ok: day(8) });
        expect((await save({ key: 'ramzan', on: false })).rows.find((r) => r.key === 'ramzan').on).toBe(false);
        for (const [p, w] of [[{ title: 'x' }, /title/], [{ body: 'y'.repeat(141) }, /140/], [{ day: day(-1) }, /over/], [{ day: day(500) }, /12 months/], [{ day: 'soon' }, /day/]]) await expect(save({ key: 'ramzan', ...p })).rejects.toThrow(w);
        await expect(save({ key: 'nothing', on: true })).rejects.toThrow(/not there/);
        expect((await rows(`select count(*)::int n from drillrig.notice`))[0].n).toBe(0);
    });
    it('said yes on the day itself: it goes at once between 9 AM and 9 PM, never twice', async () => {
        await clear(); await put('ayudha', `day = '${day(0)}'`); const h = hour();
        if (h >= 21) { await expect(save({ key: 'ayudha', ok: day(0) })).rejects.toThrow(/late/); return; }
        const r = await save({ key: 'ayudha', ok: day(0) }); expect(r.sent).toBe(h >= 9);
        if (h >= 9) { expect(r.told).toBe(2); expect(await tick()).toBe(0); expect((await save({ key: 'ayudha', day: day(0) })).sent).toBe(false); }
    });
    it('a festival of their own: added once, deleted; ours can only be turned off', async () => {
        await clear(); const n = { name: 'Onam', title: 'Happy Onam!', body: 'From DrillRig', day: day(30), pic: 'f-lamp', ask: true };
        const r = await save(n); const f = await fest(r.key); expect(f).toMatchObject({ own: true, name: 'Onam', pic: 'f-lamp', ask: true, moves: true, d: day(30), ok: day(30), is_on: true });
        await expect(save({ ...n, name: 'onam' })).rejects.toThrow(/there already/); await expect(save({ ...n, name: '' })).rejects.toThrow(/name/); await expect(save({ ...n, name: 'Other', day: null })).rejects.toThrow(/day/);
        expect((await fest((await save({ ...n, name: 'Odd', pic: '<svg>' })).key)).pic).toBe('gift');
        await expect(rpc('drillrig_admin_festival_delete', '$1', ['pongal'])).rejects.toThrow(/turn it off/i);
        await rpc('drillrig_admin_festival_delete', '$1', [r.key]); expect(await fest(r.key)).toBe(undefined);
    });
    it('a test goes only to the super admin; the one before is taken away', async () => {
        await clear(); await as(ADM); expect((await rpc('drillrig_admin_festival_test', '$1', ['pongal'])).told).toBe(1); await rpc('drillrig_admin_festival_test', '$1', ['christmas']);
        expect((await queue('notice')).map((q) => q.only_to)).toEqual([ADM, ADM]); expect((await seen(ADM)).title).toBe('Merry Christmas!'); expect(await seen(OWN)).toBe(null);
        expect(await rows('select 1 from drillrig.notice where stopped_at is null')).toHaveLength(1);
        await put('newyear', `day = '${day(0)}'`); await tick(); expect((await seen(OWN)).title).toBe('Happy New Year!'); // the test does not stop the real one
    });
    it('a fault in a wish never stops a message', async () => {
        await clear(); await db.exec(`insert into drillrig.notice (pic, title, from_day, till_day, who, phone) values ('bell', 'News', '${day(0)}', '${day(0)}', 'all', true);
            alter function drillrig.festival_wish(text) rename to festival_wish_x;`);
        await put('newyear', `day = '${day(0)}'`); expect(await tick()).toBe(2);
        await db.exec('alter function drillrig.festival_wish_x(text) rename to festival_wish'); expect(await tick()).toBe(2);
    });
});
