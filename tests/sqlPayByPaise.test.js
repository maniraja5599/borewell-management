// A payment to the own UPI ID is found by itself (supabase/drillrig/0070) on real Postgres (PGlite).
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { alertMessage } from '../supabase/functions/drillrig-push/messages.js';

const dir = new URL('../supabase/drillrig/', import.meta.url);
const id = (n) => `00000000-0000-4000-8000-0000000d${String(n).padStart(4, '0')}`;
const [ADM, A, B, OTHER] = [1, 2, 3, 4].map(id);
let db; let KEY; const co = {}; const rig = {};
const rows = async (s, p) => (await db.query(s, p)).rows;
const as = (u) => db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [u || '']);
const rpc = async (u, n, a = '', p = []) => { await as(u); return Object.values((await rows(`select public.${n}(${a}) r`, p))[0])[0]; };
const order = (u, months = 12, rigs = [rig[u]]) => rpc(u, 'drillrig_pay_order', '$1,$2::uuid[],$3', [co[u], rigs, months]);
const state = (u, o) => rpc(u, 'drillrig_pay_state', '$1', [o]);
let n = 100; const utr = () => String(600000000000 + (n += 1));
const mail = (m, key = KEY) => rpc(null, 'drillrig_bank_mail', '$1,$2::jsonb', [key, JSON.stringify([].concat(m).map((x) => ({ utr: utr(), payer: 'SELVAM K', at: new Date().toISOString(), sure: true, ...x })))]);
const submit = (u, amount, no, months = 12) => rpc(u, 'drillrig_submit_payment', '$1,$2::uuid[],$3,$4,$5', [co[u], [rig[u]], months, amount, no]);
const news = async () => (await rows(`select data from drillrig.admin_news where kind = 'adm_pay' order by id`)).map((r) => r.data);
const pays = (u) => rows(`select amount, paise, utr, status, auto from drillrig.payment where company_id = $1 order by id`, [co[u]]);
const till = async (u) => new Date((await rows(`select drillrig.rig_end(g) t from drillrig.rig g where g.id = $1`, [rig[u]]))[0].t).getTime();
const older = (o, by) => db.query(`update drillrig.pay_order set created_at = created_at - $2::interval where id = $1`, [o.id, by]);
const bank = () => rpc(ADM, 'drillrig_admin_bank');

beforeAll(async () => {
    db = new PGlite();
    await db.exec(`
        create role anon; create role authenticated; create role service_role; create schema auth;
        create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz default now(), raw_user_meta_data jsonb default '{}', created_at timestamptz default now(), last_sign_in_at timestamptz default now());
        create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;`);
    for (const f of readdirSync(dir).filter((x) => /^00\d\d_.*\.sql$/.test(x) && !/^(0002|0036)/.test(x)).sort()) await db.exec(readFileSync(new URL(f, dir), 'utf8'));
    for (const f of ['0070_pay_by_paise.sql', '0071_pay_by_time.sql', '0077_half_first_year.sql', '0078_one_date.sql', '0082_bill_number_off.sql', '0083_old_pay_order.sql', '0084_coupon_names.sql']) await db.exec(readFileSync(new URL(f, dir), 'utf8')); // safe to run again
    for (const u of [ADM, A, B, OTHER]) await db.query(`insert into auth.users (id, email) values ($1, $2)`, [u, `${u.slice(-3)}@y.com`]);
    await db.query(`insert into drillrig.admin (user_id) values ($1)`, [ADM]);
    for (const [u, name] of [[A, 'Murugan Borewells'], [B, 'Sri Borewells'], [OTHER, 'Third']]) {
        await as(u); co[u] = (await rows(`select * from public.drillrig_my_company($1, 'RB')`, [name]))[0].company_id; await db.query(`update drillrig.company set created_at = least(created_at, '2027-03-01') where id = $1`, [co[u]]); // joined before April 2027: half price, whatever day the test runs
        rig[u] = (await rows(`select id from drillrig.rig where company_id = $1`, [co[u]]))[0].id;
    }
    KEY = await rpc(ADM, 'drillrig_admin_bank_key');
}, 120000);
beforeEach(async () => { await db.exec(`delete from drillrig.pay_order; delete from drillrig.bank_mail; delete from drillrig.balance_entry; delete from drillrig.payment; delete from drillrig.admin_news; update drillrig.plan_settings set fee_on = true`); });

describe('0070 pay by an own amount', () => {
    it('the fee is off: no order', async () => {
        await db.exec('update drillrig.plan_settings set fee_on = false');
        expect(await order(A)).toMatchObject({ ok: false }); expect(await rows('select 1 from drillrig.pay_order')).toHaveLength(0);
    });
    it('each person an own amount, never round, the same choice keeps it', async () => {
        const a = await order(A); const b = await order(B);
        expect(a).toMatchObject({ ok: true, total: 1249 });
        for (const x of [a, b]) { expect(x.paise).toBeGreaterThanOrEqual(124801); expect(x.paise).toBeLessThanOrEqual(124899); }
        expect(a.paise).not.toBe(b.paise);
        expect((await order(A)).id).toBe(a.id);
        const m = await order(A, 1); expect(m.id).not.toBe(a.id); expect(m.total).toBe(149);
    });
    it('99 people with the same sum: the hundredth pays up to ₹2 less, still an own amount', async () => {
        await db.query(`insert into drillrig.pay_order (company_id, rig_ids, months, total, paise, created_by) select $1, array[$2::uuid], 12, 1249, 124900 - k, $3 from generate_series(1, 99) k`, [co[OTHER], rig[OTHER], OTHER]);
        const a = await order(A); expect(a.paise).toBeGreaterThanOrEqual(124701); expect(a.paise).toBeLessThanOrEqual(124799);
    });
    it('the bank mail comes: the plan starts by itself, once', async () => {
        const o = await order(A); const before = await till(A);
        expect(await state(A, o.id)).toMatchObject({ status: 'open' });
        const m = { utr: '434512345678', paise: o.paise };
        expect(await mail(m)).toEqual({ ok: true, done: 1, ask: 0 });
        expect(await mail(m)).toEqual({ ok: true, done: 0, ask: 0 }); // the script sends it again
        expect(await pays(A)).toEqual([{ amount: 1249, paise: o.paise, utr: '434512345678', status: 'confirmed', auto: true }]);
        const s = await state(A, o.id); expect(s).toMatchObject({ status: 'paid', utr: '434512345678', paise: o.paise });
        expect(Math.round((await till(A) - before) / 864e5)).toBeGreaterThanOrEqual(365);
        const [x, ...more] = await news(); expect(more).toEqual([]);
        expect(alertMessage('adm_pay', x)).toMatchObject({ title: `₹1,248.${String(o.paise).slice(-2)} received`, body: expect.stringMatching(/^Murugan Borewells\. Their plan is on till \d+ \w{3} 20\d\d\.$/) });
        expect((await order(A)).id).not.toBe(o.id); // the next payment is a new one
    });
    it('0083: an old amount that nobody paid is gone from the phone when the rig was paid with a newer one; its money is still found', async () => {
        const old = await order(A); await older(old, '2 days');
        expect(await state(A, old.id)).toMatchObject({ status: 'open' }); // nothing paid yet: it waits
        const o = await order(A, 1); expect(await mail({ paise: o.paise })).toMatchObject({ done: 1 });
        expect(await state(A, o.id)).toMatchObject({ status: 'paid' });
        expect(await state(A, old.id)).toEqual({ status: 'none' });
        expect(await mail({ paise: old.paise })).toMatchObject({ done: 0, ask: 1 }); // they paid it after all: the super admin is asked, it is not lost
        const next = await order(A); expect(await state(A, next.id)).toMatchObject({ status: 'open' }); // made after the payment: waits as always
    });
    it('a mail without the signature of the bank, or a wrong secret, starts nothing', async () => {
        const o = await order(A);
        await expect(mail({ paise: o.paise }, 'wrong')).rejects.toThrow(/not allowed/);
        expect(await mail({ paise: o.paise, sure: false })).toEqual({ ok: true, done: 0, ask: 1 });
        expect(await state(A, o.id)).toMatchObject({ status: 'open' });
        expect((await bank()).open[0]).toMatchObject({ sure: false, fits: [{ business: 'Murugan Borewells' }] });
    });
    it('a round amount: nobody is guessed, the super admin chooses', async () => {
        const o = await order(A); await order(B);
        expect(await mail({ utr: '434512345670', paise: 124900 })).toEqual({ ok: true, done: 0, ask: 1 });
        expect(alertMessage('adm_pay', (await news())[0])).toMatchObject({ title: '₹1,249.00: whose is it?', body: 'From SELVAM K. Tap to choose the business.' });
        const b = await bank(); expect(b.open[0].fits.map((f) => f.business).sort()).toEqual(['Murugan Borewells', 'Sri Borewells']);
        expect(await rpc(ADM, 'drillrig_admin_bank_pick', '$1,$2', ['434512345670', o.id])).toEqual({ ok: true });
        expect(await state(A, o.id)).toMatchObject({ status: 'paid' }); expect((await bank()).open).toEqual([]);
        expect(await rpc(ADM, 'drillrig_admin_bank_pick', '$1,$2', ['434512345670', o.id])).toMatchObject({ ok: false });
        expect((await pays(A))[0]).toMatchObject({ auto: false, paise: 124900 });
    });
    it('0071: a round amount within 30 minutes, only one business asked: the plan starts by itself', async () => {
        const o = await order(A); await older(o, '20 minutes'); const before = await till(A);
        const m = { utr: '434512345680', paise: 124900 };
        expect(await mail(m)).toEqual({ ok: true, done: 1, ask: 0 }); expect(await mail(m)).toEqual({ ok: true, done: 0, ask: 0 });
        expect(await state(A, o.id)).toMatchObject({ status: 'paid', paise: 124900 }); expect(await pays(A)).toEqual([{ amount: 1249, paise: 124900, utr: '434512345680', status: 'confirmed', auto: true }]);
        expect(Math.round((await till(A) - before) / 864e5)).toBeGreaterThanOrEqual(365);
        expect(await mail({ paise: 124900 })).toEqual({ ok: true, done: 0, ask: 1 }); expect(await pays(A)).toHaveLength(1); // money once more: no second year, the super admin hears it
    });
    it('0071: not clear = asked, never guessed', async () => {
        const nothing = async (m) => { expect(await mail(m)).toEqual({ ok: true, done: 0, ask: 1 }); expect([...await pays(A), ...await pays(B)]).toHaveLength(0); await db.exec('delete from drillrig.bank_mail'); };
        const a = await order(A); await older(a, '31 minutes'); await nothing({ paise: 124900 }); // too long ago
        await older(a, '-31 minutes'); await nothing({ paise: 124900, sure: false }); // not signed by the bank
        await nothing({ paise: 124700 }); // neither the own amount nor the round one
        const b = await order(B); await older(b, '10 hours'); await nothing({ paise: 124900 }); // another one asked today
        await db.query(`update drillrig.pay_order set status = 'paid' where id = $1`, [b.id]); await nothing({ paise: 124900 }); // that one paid already: maybe paid twice
        await older(b, '6 days'); await nothing({ paise: 124900 }); // an amount is good for 7 days: maybe that one pays now
        await older(b, '20 hours'); expect(await mail({ paise: 124900 })).toMatchObject({ done: 1 }); expect(await pays(A)).toHaveLength(1);
        for (const role of ['anon', 'authenticated']) { await db.exec(`set role ${role}`); await expect(rows('select drillrig.pay_by_time(null)')).rejects.toThrow(/permission/); await db.exec('reset role'); }
    });
    it('other money of the owner is not kept and not told', async () => {
        await order(A);
        expect(await mail([{ paise: 50000 }, { paise: 125600 }, { paise: 12 }, { utr: 'x', paise: 124900 }])).toEqual({ ok: true, done: 0, ask: 0 });
        expect(await rows('select 1 from drillrig.bank_mail')).toHaveLength(0); expect(await news()).toEqual([]);
    });
    it('the UPI number first, then the mail: one payment only, also when the number was typed wrong', async () => {
        for (const typed of ['434512345671', '999999999999']) {
            const o = await order(A); const before = await till(A);
            expect(await submit(A, 1249, typed)).toMatchObject({ ok: true, paid: false });
            expect(await state(A, o.id)).toMatchObject({ status: 'check' });
            expect((await mail({ utr: '434512345671', paise: o.paise })).done).toBe(1);
            expect(await pays(A)).toEqual([{ amount: 1249, paise: o.paise, utr: '434512345671', status: 'confirmed', auto: true }]);
            expect(Math.round((await till(A) - before) / 864e5)).toBeLessThanOrEqual(366);
            await db.exec('delete from drillrig.pay_order; delete from drillrig.bank_mail; delete from drillrig.payment');
        }
    });
    it('the mail first (round amount), then the UPI number: it starts at once', async () => {
        const o = await order(A); await older(o, '2 hours'); await mail({ utr: '434512345672', paise: 124900 });
        expect(await submit(A, 1249, '434512345672')).toMatchObject({ ok: true, paid: true });
        expect((await bank()).open).toEqual([]);
        expect(await submit(B, 1249, '434512345672')).toMatchObject({ ok: false }); // nobody else can use the number
    });
    it('confirmed by hand before the mail: the mail adds nothing', async () => {
        const o = await order(A); await submit(A, 1249, '434512345673');
        const p = (await rows('select id from drillrig.payment'))[0].id;
        await rpc(ADM, 'drillrig_admin_confirm_payment', '$1,$2,$3', [p, true, 'UTR checked']);
        expect(await state(A, o.id)).toMatchObject({ status: 'paid' });
        expect(await mail({ utr: '434512345673', paise: o.paise })).toEqual({ ok: true, done: 0, ask: 0 });
        expect(await pays(A)).toHaveLength(1);
    });
    it('"Not found" by hand, then the money does come: the order still works', async () => {
        const o = await order(A); await submit(A, 1249, '434512345674');
        const p = (await rows('select id from drillrig.payment'))[0].id;
        await rpc(ADM, 'drillrig_admin_confirm_payment', '$1,$2,$3', [p, false, 'no']);
        expect(await state(A, o.id)).toMatchObject({ status: 'open' });
        expect((await mail({ utr: '434512345674', paise: o.paise })).done).toBe(1);
        expect((await pays(A)).map((x) => x.status)).toEqual(['rejected', 'confirmed']);
    });
    it('the price changed after the order was made: asked, not guessed, and nothing half done', async () => {
        const o = await order(A);
        await db.exec(`update drillrig.plan_settings set year_inr = '{2999,1499,999,799}'`);
        expect(await mail({ utr: '434512345675', paise: o.paise })).toEqual({ ok: true, done: 0, ask: 1 });
        expect(await pays(A)).toHaveLength(0);
        expect(await rpc(ADM, 'drillrig_admin_bank_pick', '$1,$2', ['434512345675', o.id])).toEqual({ ok: true });
        await db.exec(`update drillrig.plan_settings set year_inr = '{2499,1499,999,799}'`);
    });
    it('My balance comes off in the order and in the payment, once', async () => {
        await db.query(`insert into drillrig.balance_entry (company_id, amount, kind) values ($1, 300, 'back')`, [co[A]]);
        const o = await order(A); expect(o).toMatchObject({ total: 949, balance: 300 });
        await mail({ paise: o.paise });
        expect(await state(A, o.id)).toMatchObject({ status: 'paid' });
        expect((await rows('select drillrig.balance_of($1) b', [co[A]]))[0].b).toBe(0);
    });
    it('0078: the same amount paid twice, or paid after 7 days: nothing starts, the super admin hears it and sees whose it is', async () => {
        const o = await order(A); await mail({ paise: o.paise });
        expect(await mail({ paise: o.paise })).toEqual({ ok: true, done: 0, ask: 1 }); expect(await pays(A)).toHaveLength(1);
        const [m] = (await bank()).open; expect(m.fits).toMatchObject([{ business: 'Murugan Borewells', paid: true }]);
        expect(await rpc(ADM, 'drillrig_admin_bank_pick', '$1,$2', [m.utr, o.id])).toMatchObject({ ok: false }); // one amount never starts two years
        await rpc(ADM, 'drillrig_admin_bank_pick', '$1,$2', [m.utr, null]);
        const late = await order(B); await older(late, '9 days'); expect(await mail({ paise: late.paise })).toEqual({ ok: true, done: 0, ask: 1 });
        const [x] = (await bank()).open; expect(x.fits).toMatchObject([{ business: 'Sri Borewells', paid: false }]);
        expect(await rpc(ADM, 'drillrig_admin_bank_pick', '$1,$2', [x.utr, late.id])).toEqual({ ok: true }); expect(await pays(B)).toHaveLength(1);
        await older(o, '31 days'); expect(await mail({ paise: o.paise })).toEqual({ ok: true, done: 0, ask: 0 });
    });
    it('0078: one payment at a time for a rig; the super admin sees what the bank said about the number', async () => {
        await submit(A, 1249, '434512345690');
        expect((await submit(A, 0, null)).error).toMatch(/being checked/); expect((await order(A)).error).toMatch(/being checked/);
        expect((await rpc(A, 'drillrig_pay_quote', '$1,$2::uuid[],$3', [co[A], [rig[A]], 12])).error).toMatch(/being checked/);
        expect((await order(B)).ok).toBe(true);
        for (let i = 1; i < 10; i++) expect((await submit(A, 1249, `43451234580${i}`)).ok).toBe(true); // money that was sent is never refused
        expect((await submit(A, 1249, '434512345899')).error).toMatch(/Ten payments/); // but not hundreds of made up numbers
        for (const m of [2, 3, 24, -1]) expect((await submit(B, 1249, '434512345692', m)).ok, String(m)).toBe(false);
        const list = async () => (await rpc(ADM, 'drillrig_admin_payments', `'pending'`)).find((x) => x.utr === '434512345690');
        expect((await list()).bank).toBe(null); await mail({ utr: '434512345690', paise: 200000 });
        expect((await list()).bank).toEqual({ paise: 200000, payer: 'SELVAM K', sure: true });
    });
    it('0078: the script is silent while somebody pays: told once in 6 hours', async () => {
        const silent = async () => (await news()).filter((x) => x.step === 'silent');
        await db.exec(`update drillrig.bank_key set seen_at = now() - interval '80 minutes'`); await order(A); expect(await silent()).toHaveLength(0);
        await db.exec(`update drillrig.bank_key set seen_at = now() - interval '2 hours'`); await order(A); await order(B);
        const [x, ...more] = await silent(); expect(more).toEqual([]);
        expect(alertMessage('adm_pay', x)).toMatchObject({ title: 'The bank mail script is silent', body: expect.stringMatching(/^Murugan Borewells is paying now\./) });
        await db.exec('update drillrig.bank_key set seen_at = now()');
    });
    it('an amount older than 7 days starts nothing by itself', async () => {
        const o = await order(A); await db.exec(`update drillrig.pay_order set created_at = now() - interval '7 days 1 hour'`);
        expect(await mail({ paise: o.paise })).toEqual({ ok: true, done: 0, ask: 1 });
        expect(await pays(A)).toHaveLength(0);
    });
    it('from the first free day to the end and back: money, days and locks always say the same, for the owner and the super admin', async () => {
        const push = async (kind, id) => (await rpc(A, 'drillrig_push', '$1,$2::jsonb', [co[A], JSON.stringify([{ kind, id, data: { id, name: 'x', billNo: id, rigId: rig[A] } }])])).rejected.map((r) => r.reason);
        const move = (sql) => db.query(`update drillrig.rig set ${sql} where id = $1`, [rig[A]]);
        const seen = async () => (await rpc(ADM, 'drillrig_admin_rigs')).find((x) => x.id === rig[A]);
        const mine = async () => { await as(A); return (await rows(`select * from public.drillrig_my_company('Murugan Borewells', 'RB')`))[0].rigs.find((x) => x.id === rig[A]); };
        const KINDS = ['bill', 'stock', 'tool', 'worker', 'cash', 'attendance', 'agent', 'dealer', 'booking', 'customer', 'vehicle', 'asset'];
        // the free days end: nothing new of any kind, both sides see it
        await move(`trial_ends_at = now() - interval '1 minute', paid_until = null, fee_secs = 0`);
        for (const k of KINDS) expect([k, await push(k, `${k}-1`)]).toEqual([k, ['subscription']]);
        expect((await mine()).active).toBe(false); expect((await seen()).state).toBe('ended');
        // one month paid by UPI: open at once, one month from now, the same day on every page
        const o = await order(A, 1); await mail({ paise: o.paise });
        for (const k of KINDS) expect([k, await push(k, `${k}-2`)]).toEqual([k, []]);
        const g = await seen(); const m = await mine(); const days = (Date.parse(g.valid_until) - Date.now()) / 864e5;
        expect(g.state).toBe('paid'); expect(m.active).toBe(true); expect(Date.parse(m.paid_until)).toBe(Date.parse(g.valid_until)); expect(days).toBeGreaterThan(27.9); expect(days).toBeLessThan(31.1);
        // one payment: the same for the owner, the super admin, the bank mail and the order
        const list = (await rpc(ADM, 'drillrig_admin_payments', 'null')).filter((x) => x.company_id === co[A]); const own = await rpc(A, 'drillrig_my_payments', '$1', [co[A]]);
        expect(list).toHaveLength(1); expect(own).toHaveLength(1);
        expect(list[0]).toMatchObject({ id: own[0].id, status: 'confirmed', auto: true, paise: o.paise, amount: o.total, due: o.total, utr: own[0].utr, months: 1 });
        expect(await rows(`select b.status, b.payment_id::int id, o.status os, o.payment_id::int oid from drillrig.bank_mail b join drillrig.pay_order o on o.payment_id = b.payment_id`)).toEqual([{ status: 'done', id: own[0].id, os: 'paid', oid: own[0].id }]);
        // the month is over: closed again, what was made stays and can be changed
        await move(`paid_until = now() - interval '1 minute'`);
        for (const k of KINDS) expect([k, await push(k, `${k}-3`)]).toEqual([k, ['subscription']]);
        expect(await push('bill', 'bill-2')).toEqual([]); expect((await seen()).state).toBe('ended'); expect((await mine()).active).toBe(false);
        await move(`trial_ends_at = now() + interval '30 days', paid_until = null`);
    });
    it('only the own business sees its order; the tables and the inside functions are closed', async () => {
        const o = await order(A);
        await expect(state(B, o.id)).rejects.toThrow(); await expect(rpc(B, 'drillrig_pay_order', '$1,$2::uuid[],$3', [co[A], [rig[A]], 12])).rejects.toThrow();
        for (const q of ['drillrig_admin_bank()', 'drillrig_admin_bank_key()', `drillrig_admin_bank_pick('1', null)`]) { await as(A); await expect(rows(`select public.${q}`)).rejects.toThrow(/not an admin/); }
        for (const role of ['anon', 'authenticated']) {
            await db.exec(`set role ${role}`);
            for (const q of ['select * from drillrig.pay_order', 'select * from drillrig.bank_mail', 'select * from drillrig.bank_key', `select drillrig.pay_settle(1, true, '', null)`]) await expect(rows(q)).rejects.toThrow(/permission/);
            await db.exec('reset role');
        }
        await db.exec('set role anon'); await expect(rows(`select public.drillrig_pay_state(null)`)).rejects.toThrow(/permission/); await db.exec('reset role');
    });
    it('the script is heard, its secret is not readable, a new one stops the old one', async () => {
        await mail([]); const b = await bank(); expect(b.seen_at).toBeTruthy(); expect(JSON.stringify(b)).not.toContain(KEY);
        const old = KEY; KEY = await rpc(ADM, 'drillrig_admin_bank_key');
        await expect(mail([], old)).rejects.toThrow(/not allowed/); expect((await mail([])).ok).toBe(true);
    });
});

describe('0077 one place for the prices (owner, 28 Dec 2026)', () => {
    const now = { month: [359, 179, 119, 99], year: [2999, 1499, 999, 799] };
    it('the super admin changes them: the public list, My plan and the sum to pay change together', async () => {
        expect(await rpc(ADM, 'drillrig_admin_prices', '$1', [now])).toEqual({ ...now, on: true });
        await db.exec(`select set_config('request.jwt.claim.sub', '', false)`); // nobody signed in
        expect((await rows('select public.drillrig_list_prices() r'))[0].r).toEqual(now);
        expect((await rpc(A, 'drillrig_my_rewards', '$1', [co[A]])).plan).toMatchObject(now);
        expect(await order(A)).toMatchObject({ ok: true, total: 1499 });
        const up = { month: [400, 200, 150, 100], year: [4000, 2000, 1500, 1000] };
        await rpc(ADM, 'drillrig_admin_prices', '$1', [up]);
        expect((await rpc(A, 'drillrig_my_rewards', '$1', [co[A]])).plan).toMatchObject(up);
        expect(await order(A)).toMatchObject({ total: 2000 });
        expect(await rpc(ADM, 'drillrig_admin_prices')).toEqual({ ...up, on: true }); // only looking changes nothing
    });
    it('wrong numbers, and people who are not the super admin', async () => {
        for (const [p, why] of [[{ ...now, year: [2999, 3999, 999, 799] }, /further rig/], [{ ...now, year: [2999, 1499] }, /every box/], [{ month: now.month }, /every box/], [{ ...now, month: ['x', 1, 1, 1] }, /every box/], [{ ...now, year: [5000, 1499, 999, 799] }, /12 months/], [{ ...now, month: [0, 0, 0, 0] }, /./]]) await expect(rpc(ADM, 'drillrig_admin_prices', '$1', [p])).rejects.toThrow(why);
        await expect(rpc(A, 'drillrig_admin_prices', '$1', [now])).rejects.toThrow();
        const may = (await rows(`select has_function_privilege('anon', 'public.drillrig_list_prices()', 'execute') list, has_function_privilege('anon', 'public.drillrig_admin_prices(jsonb)', 'execute') change, has_function_privilege('authenticated', 'drillrig.half_left(uuid)', 'execute') inside`))[0];
        expect(may).toEqual({ list: true, change: false, inside: false });
    });
    it('the first year is over after 12 paid months: the second payment is the full price', async () => {
        await rpc(ADM, 'drillrig_admin_prices', '$1', [now]);
        const a = await order(A); expect(a.total).toBe(1499); await mail({ utr: '434512349901', paise: a.paise });
        expect(await order(A)).toMatchObject({ total: 2999 });
        expect((await rpc(A, 'drillrig_my_rewards', '$1', [co[A]])).plan).toMatchObject({ founding: false, half: { [rig[A]]: 0 } });
        await db.exec(`update drillrig.plan_settings set month_inr = '{299,179,119,99}', year_inr = '{2499,1499,999,799}'`);
    });
    it('0078: the person who paid gets a message, so nobody has to stay on the page', async () => {
        await db.query('delete from drillrig.alert_queue'); await db.query(`insert into drillrig.push_sub (endpoint, company_id, user_id, p256dh, auth) values ('https://fcm.googleapis.com/x1', $1, $2, 'pppppppppppppppppppppppp', 'aaaaaaaaaaaa') on conflict do nothing`, [co[A], A]);
        const o = await order(A); await mail({ paise: o.paise });
        const [m] = await rows(`select kind, only_to, data from drillrig.alert_queue where kind = 'notice'`);
        expect(m.only_to).toBe(A); const t = alertMessage('notice', m.data);
        expect(t.title).toBe('Your DrillRig plan is on'); expect(t.body).toMatch(/^₹[\d,]+\.\d\d received\. Paid till \d+ \w{3} \d{4}\.$/);
        await db.query('delete from drillrig.push_sub'); await db.query('delete from drillrig.alert_queue');
    });
});
