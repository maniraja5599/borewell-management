// Customers ask for a bore by the business's own link (supabase/drillrig/0073) on real Postgres (PGlite).
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const dir = new URL('../supabase/drillrig/', import.meta.url);
const id = (n) => `00000000-0000-4000-8000-0000000f${String(n).padStart(4, '0')}`;
const [A, B, OFF, MAN] = [1, 2, 3, 4].map(id);
let db; const co = {};
const rows = async (s, p) => (await db.query(s, p)).rows;
const as = (u) => db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [u || '']);
const rpc = async (u, f, a = '', p = []) => { await as(u); return Object.values((await rows(`select public.${f}(${a}) r`, p))[0])[0]; };
const link = (u, on = true, c = co[u]) => rpc(u, 'drillrig_book_link', '$1,$2', [c, on]);
const page = (s) => rpc(null, 'drillrig_book_page', '$1', [s]);
const KUMAR = { name: 'Kumar', phone: '98765 43210', village: 'Perundurai', job: 'new', when: 'month' };
const send = (s, more = {}) => rpc(null, 'drillrig_book_send', '$1,$2::jsonb', [s, JSON.stringify({ ...KUMAR, ...more })]);
const list = (u, c = co[A]) => rpc(u, 'drillrig_book_requests', '$1', [c]);
const answer = (u, r, st, b = null, c = co[A]) => rpc(u, 'drillrig_book_answer', '$1,$2,$3,$4', [c, r, st, b]);
let slug;

beforeAll(async () => {
    db = new PGlite();
    await db.exec(`
        create role anon; create role authenticated; create role service_role; create schema auth;
        create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz default now(), raw_user_meta_data jsonb default '{}', created_at timestamptz default now(), last_sign_in_at timestamptz default now());
        create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;`);
    for (const f of readdirSync(dir).filter((x) => /^00\d\d_.*\.sql$/.test(x) && !/^(0002|0036)/.test(x)).sort()) await db.exec(readFileSync(new URL(f, dir), 'utf8'));
    await db.exec(readFileSync(new URL('0073_booking_link.sql', dir), 'utf8')); // safe to run again
    for (const u of [A, B, OFF, MAN]) await db.query(`insert into auth.users (id, email) values ($1, $2)`, [u, `${u.slice(-3)}@z.com`]);
    for (const u of [A, B]) { await as(u); co[u] = (await rows(`select * from public.drillrig_my_company('Murugan Borewells & Co.', 'RB')`))[0].company_id; }
    await db.query(`insert into drillrig.record (company_id, kind, id, data) values ($1, 'setting', 'brand', $2::jsonb)`, [co[A], JSON.stringify({ companyName: 'Murugan Borewells & Co.', phones: '+91 94430 12345, 98427 00000', address: 'Erode,\nTamil Nadu' })]);
    await db.query(`insert into drillrig.member (company_id, user_id, role, perms) values ($1, $2, 'office', '{"bills":true}'), ($1, $3, 'manager', '{}')`, [co[A], OFF, MAN]);
    slug = (await link(A)).slug;
}, 120000);
beforeEach(async () => { await db.exec(`delete from drillrig.book_request; delete from drillrig.book_block; delete from drillrig.alert_queue; update drillrig.book_link set is_on = true; update drillrig.rig set trial_ends_at = now() + interval '30 days'`); });

describe('0073 the link', () => {
    it('no table is open; the customer can only open and send', async () => {
        const open = await rows(`select r, p.proname from pg_proc p, unnest(array['anon', 'authenticated']) r where (p.proname like '%book\\_%' or p.proname = 'can_requests') and has_function_privilege(r, p.oid, 'execute')`);
        expect(open.map((x) => `${x.r} ${x.proname}`).sort()).toEqual(['anon drillrig_book_page', 'anon drillrig_book_send', 'authenticated drillrig_book_answer', 'authenticated drillrig_book_link', 'authenticated drillrig_book_page', 'authenticated drillrig_book_requests', 'authenticated drillrig_book_send']);
        for (const t of ['book_link', 'book_request', 'book_block']) for (const r of ['anon', 'authenticated']) expect((await rows(`select has_table_privilege('${r}', 'drillrig.${t}', 'select') or has_table_privilege('${r}', 'drillrig.${t}', 'insert') x`))[0].x).toBe(false);
    });
    it('the name of the business; the same name twice gets a number; it never changes', async () => {
        expect(slug).toBe('murugan-borewells-co');
        expect((await link(B)).slug).toBe('murugan-borewells-co-2');
        await db.query(`update drillrig.record set data = data || '{"companyName":"New Name"}' where id = 'brand' and company_id = $1`, [co[A]]);
        expect((await link(A)).slug).toBe(slug);
        await db.query(`update drillrig.record set data = data || '{"companyName":"Murugan Borewells & Co."}' where id = 'brand' and company_id = $1`, [co[A]]);
    });
    it('only the owner makes or stops it', async () => {
        for (const u of [B, OFF, MAN, null]) await expect(link(u, false, co[A])).rejects.toThrow();
        expect((await page(slug)).on).toBe(true);
    });
    it('the page: name only; a wrong link; off = the number to call; plan ended = the same', async () => {
        expect(await page(slug)).toEqual({ ok: true, found: true, name: 'Murugan Borewells & Co.', place: 'Erode, Tamil Nadu', on: true, phone: null });
        expect((await page('MURUGAN-borewells-co')).found).toBe(true);
        for (const s of ['nobody', '', null, "x' or 1=1 --"]) expect(await page(s)).toEqual({ ok: true, found: false });
        await link(A, false);
        expect(await page(slug)).toMatchObject({ on: false, phone: '9443012345' });
        expect(await send(slug)).toMatchObject({ ok: false, off: true, phone: '9443012345' });
        await link(A, true); await db.query(`update drillrig.rig set trial_ends_at = now() - interval '1 day' where company_id = $1`, [co[A]]);
        expect(await page(slug)).toMatchObject({ on: false }); expect((await send(slug)).ok).toBe(false);
    });
});

describe('0073 a request', () => {
    it('arrives with clean words, and the owner gets a message without the mobile number', async () => {
        expect(await send(slug, { name: ' <b>Kumar</b>\n ', lat: 11.27512345, lng: 77.58 })).toEqual({ ok: true, name: 'Murugan Borewells & Co.', phone: '9443012345' });
        const l = await list(A);
        expect(l).toMatchObject({ see: true, link: { slug, on: true } });
        expect(l.rows).toHaveLength(1);
        expect(l.rows[0]).toMatchObject({ name: 'b Kumar /b', phone: '9876543210', village: 'Perundurai', job: 'new', when: 'month', lat: 11.27512, lng: 77.58 });
        const q = await rows(`select kind, data from drillrig.alert_queue where company_id = $1`, [co[A]]);
        for (const x of q) expect(JSON.stringify(x)).not.toMatch(/98765/);
    });
    it('what is missing is said', async () => {
        expect(await send(slug, { name: '  ' })).toMatchObject({ ok: false, field: 'name' });
        for (const phone of ['12345', '5876543210', '', null, '+1 9876543210 1']) expect(await send(slug, { phone })).toMatchObject({ ok: false, field: 'phone' });
        expect(await send(slug, { village: '' })).toMatchObject({ ok: false, field: 'village' });
        expect((await send('nobody')).ok).toBe(false);
        expect(await send(slug, { phone: '+91 98765-43210', job: 'x', when: 'x', lat: 'a', lng: 5 })).toMatchObject({ ok: true });
        expect((await list(A)).rows[0]).toMatchObject({ job: 'new', when: 'asking', lat: null, lng: null });
        expect((await rpc(null, 'drillrig_book_send', '$1,$2::jsonb', [slug, '[]'])).ok).toBe(false);
        expect((await send(slug, { phone: '9000000009', website: 'http://x' })).ok).toBe(true); // a machine
        expect((await list(A)).rows).toHaveLength(1);
    });
    it('two taps = one request; 3 a day from one number; 30 a day for one link', async () => {
        await send(slug); await send(slug, { when: 'week' });
        expect((await list(A)).rows.map((r) => r.when)).toEqual(['week']);
        await send(slug, { village: 'Erode' }); await send(slug, { village: 'Bhavani' });
        expect(await send(slug, { village: 'Salem' })).toMatchObject({ ok: false, phone: '9443012345' });
        for (let i = 0; i < 27; i += 1) expect((await send(slug, { phone: String(9000000000 + i) })).ok).toBe(true);
        expect((await send(slug, { phone: '9111111111' })).ok).toBe(false);
        expect((await list(A)).rows).toHaveLength(30);
        expect((await rows(`select count(*)::int n from drillrig.alert_queue where kind = 'request'`))[0].n).toBeLessThanOrEqual(10);
    });
    it('only this business sees them: owner and office; a manager no; another business no', async () => {
        await send(slug);
        expect((await list(OFF)).rows).toHaveLength(1);
        expect(await list(MAN)).toMatchObject({ see: false, rows: [] });
        await expect(list(B)).rejects.toThrow(); expect((await list(B, co[B])).rows).toEqual([]);
    });
});

describe('0073 the answer', () => {
    it('yes and no take it off the list; the first answer stays; a stranger cannot', async () => {
        await send(slug); const [r] = (await list(A)).rows;
        await expect(answer(B, r.id, 'no')).rejects.toThrow(); await expect(answer(MAN, r.id, 'no')).rejects.toThrow();
        expect((await answer(B, r.id, 'no', null, co[B])).ok).toBe(false); await expect(answer(A, r.id, 'maybe')).rejects.toThrow();
        expect(await answer(OFF, r.id, 'yes', 'bk-1')).toEqual({ ok: true });
        expect((await list(A)).rows).toEqual([]);
        expect(await answer(A, r.id, 'no')).toMatchObject({ ok: true, before: 'yes' });
        expect((await rows(`select state, booking_id from drillrig.book_request`))[0]).toEqual({ state: 'yes', booking_id: 'bk-1' });
    });
    it('block: all from this number go, new ones do not come, and the sender is not told', async () => {
        await send(slug); await send(slug, { village: 'Erode' }); await send(slug, { phone: '9000000001' });
        await answer(A, (await list(A)).rows.find((r) => r.village === 'Erode').id, 'block');
        expect((await list(A)).rows.map((r) => r.phone)).toEqual(['9000000001']);
        expect((await send(slug, { village: 'Salem' })).ok).toBe(true);
        expect((await list(A)).rows).toHaveLength(1);
    });
    it('answered ones go away after 60 days', async () => {
        await send(slug); await answer(A, (await list(A)).rows[0].id, 'no');
        await db.exec(`update drillrig.book_request set done_at = now() - interval '61 days', made_at = now() - interval '62 days'`);
        await send(slug, { village: 'Erode' });
        expect((await rows(`select village from drillrig.book_request`)).map((r) => r.village)).toEqual(['Erode']);
    });
});
