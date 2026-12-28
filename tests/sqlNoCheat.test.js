// Nobody gets more rig days than they paid for (owner, 28 Dec 2026): thousands of random moves of somebody who tries to cheat, on the real SQL (PGlite), against our own count.
// The count: at every moment k rigs have paid time (hidden ones too, they are a paid place). The lowest price a day for k rigs is the sum of the yearly prices of the 1st to the k-th rig / 366,
// half of it in the first year. That, summed over all the time that was given, can never be more than the money that came.
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const dir = new URL('../supabase/drillrig/', import.meta.url);
const [OWN, ADM] = ['e1', 'e2'].map((n) => `00000000-0000-4000-8000-0000000000${n}`);
const DAY = 864e5; const FREE = Date.parse('2027-03-31T18:29:59Z'); const YEAR = [2999, 1499, 999, 799];
let db; let KEY; let nUtr = 300000000000; let nCo = 0;
const rows = async (s, p) => (await db.query(s, p)).rows;
const as = (u) => db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [u || '']);
const rpc = async (u, n, a = '', p = []) => { await as(u); return Object.values((await rows(`select public.${n}(${a}) r`, p))[0])[0]; };
const at = (t) => db.query(`select set_config('test.now', $1, false)`, [new Date(t).toISOString()]);

beforeAll(async () => {
    db = new PGlite();
    await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; set time zone 'UTC';
      create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz default now(), raw_user_meta_data jsonb default '{}', created_at timestamptz default now(), last_sign_in_at timestamptz default now());
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
      create schema test_now; create function test_now.now() returns timestamptz language sql stable as $$ select coalesce(nullif(current_setting('test.now', true), '')::timestamptz, pg_catalog.now()) $$;`);
    for (const u of [OWN, ADM]) await db.query('insert into auth.users(id,email) values($1,$2)', [u, `${u.slice(-2)}@x.com`]);
    for (const f of readdirSync(dir).filter((x) => /^00\d\d_.*\.sql$/.test(x) && !/^(0002|0036)/.test(x)).sort()) await db.exec(readFileSync(new URL(f, dir), 'utf8'));
    const fns = await rows(`select pg_get_functiondef(p.oid) d from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('drillrig','public') and p.prokind='f' and p.prosrc ~ '\\mnow\\(\\)'`);
    for (const f of fns) await db.exec(f.d.replace(/(?<![\w.])now\(\)/g, 'test_now.now()'));
    await db.exec(`alter table drillrig.pay_order alter created_at set default test_now.now(); alter table drillrig.payment alter created_at set default test_now.now(); alter table drillrig.rig_move alter at set default test_now.now();
      alter table drillrig.rig alter created_at set default clock_timestamp()`);
    await db.query('insert into drillrig.admin(user_id) values($1)', [ADM]);
    await db.exec(`update drillrig.plan_settings set fee_on=true, month_inr='{359,179,119,99}', year_inr='{2999,1499,999,799}' where id`);
    const k = await rpc(ADM, 'drillrig_admin_bank_key'); KEY = typeof k === 'string' ? k : k.key;
}, 120000);

/** The lowest price of the time from a to b when k rigs have it. */
const worth = (k, a, b, half) => {
    let day = 0; for (let i = 0; i < k; i++) day += YEAR[Math.min(i, 3)] / 366;
    const cheap = half ? Math.max(0, Math.min(b, half) - a) : 0;
    return (day * (b - a - cheap / 2)) / DAY;
};
/** The worth of all paid time from t on. */
const ahead = (ends, t, half) => {
    let sum = 0; let from = Math.max(t, FREE);
    for (const [i, e] of ends.filter((x) => x > from).sort((x, y) => x - y).entries()) { const k = ends.filter((x) => x > from).length; if (e > from) { sum += worth(k, from, e, half); from = e; } void i; }
    return sum;
};

async function cheat(seed, steps) {
    let s = seed; const rnd = (n) => { s = (s * 48271) % 2147483647; return s % n; }; const pick = (a) => a[rnd(a.length)];
    await as(OWN);
    const co = (await rows(`insert into drillrig.company(name, created_by, created_at) values($1, $2, '2026-12-01') returning id`, [`Cheat ${++nCo}`, OWN]))[0].id;
    await db.query(`insert into drillrig.member(company_id, user_id, role) values($1,$2,'owner')`, [co, OWN]);
    await db.query(`insert into drillrig.rig(company_id, name, bill_prefix, trial_ends_at) values($1,'R1','A0',$2)`, [co, new Date(FREE)]);
    let t = FREE - rnd(60) * DAY; await at(t);
    let money = 0; let used = 0; let paid = 0; let half = 0; let n = 0; const open = []; const log = [];
    const list = async () => rows(`select id, archived_at is not null as off, paid_until from drillrig.rig where company_id=$1`, [co]);
    const ends = async () => (await list()).map((r) => (r.paid_until ? r.paid_until.getTime() : 0));
    const settled = async () => { // what really came: the money of the confirmed payments
        const y = await rows(`select amount, cardinality(rig_ids) k, starts_at, months, created_at from drillrig.payment where company_id=$1 and status='confirmed' order by created_at, id`, [co]);
        money = y.reduce((a, x) => a + x.amount, 0); paid = y.reduce((a, x) => a + x.k, 0);
        if (y.length && !half) { const d = new Date(y[0].starts_at); d.setUTCFullYear(d.getUTCFullYear() + 1); half = d.getTime() + 3 * DAY; }
    };
    for (let i = 0; i < steps; i++) {
        const r = await list(); const on = r.filter((x) => !x.off); const some = on.filter(() => rnd(2)); const ids = (some.length ? some : on).map((x) => x.id); const months = pick([0, 0, 1, 1, 6, 12, 12]);
        const what = rnd(12);
        if (what < 3) { // time goes by; what was used of the paid time is counted
            const to = t + rnd(pick([2, 10, 40, 200])) * DAY + rnd(DAY); const e = await ends(); used += ahead(e, t, half) - ahead(e, to, half); t = to; await at(t);
        } else if (what === 3 && r.length < 7) await rpc(OWN, 'drillrig_save_rig', '$1,null,$2,$3', [co, `R${++n}`, `B${n}`]);
        else if (what < 6) await rpc(OWN, 'drillrig_archive_rig', '$1,$2,$3', [co, pick(r).id, rnd(2) === 0]).catch((e) => expect(e.message).toMatch(/keep at least one/));
        else if (what < 9) { // straight to the server with a UPI number, also when the app says wait; the amount = what the server counts, or less
            const q = (await rows('select drillrig.pay_sum($1,$2::uuid[],$3) q', [co, ids, months]))[0].q; if (!q.ok) continue;
            const amount = Math.max(1, rnd(4) ? q.total : Math.floor(q.total / 2)); const utr = String(++nUtr);
            const x = await rpc(OWN, 'drillrig_submit_payment', '$1,$2::uuid[],$3,$4,$5', [co, ids, months, amount, utr]); if (x.ok) open.push({ utr, paise: amount * 100 - pick([0, 0, 40, 499]), id: x.id, by: t + 3 * DAY });
        } else if (what === 9) { const x = await rpc(OWN, 'drillrig_pay_order', '$1,$2::uuid[],$3', [co, ids, months]); if (x.ok && x.paise) open.push({ utr: String(++nUtr), paise: x.paise }); } else if (open.length) { // the money comes, in any order, also late or twice
            const m = open.splice(rnd(open.length), 1)[0]; if (m.by < t) { await rpc(ADM, 'drillrig_admin_confirm_payment', '$1,$2', [m.id, false]).catch(() => 0); continue; } // a UPI number is there only when the money was sent: it comes in these days or never
            if (!rnd(6)) open.push({ utr: String(++nUtr), paise: m.paise });
            await rpc(null, 'drillrig_bank_mail', '$1,$2::jsonb', [KEY, JSON.stringify([{ utr: m.utr, paise: m.paise, payer: 'X', at: new Date(t).toISOString(), sure: true }])]);
            if (m.id && rnd(2)) { // the super admin says yes only when the whole sum was sent, else no
                const y = (await rows('select status, amount, due from drillrig.payment where id=$1', [m.id]))[0];
                if (y.status === 'pending') await rpc(ADM, 'drillrig_admin_confirm_payment', '$1,$2', [m.id, y.amount >= y.due]);
            }
        }
        await settled(); log.push([what, months, ids.length]);
        const given = used + ahead(await ends(), t, half);
        const slack = paid * 6 + 2; // rounding, and less than half a day for a rig in a payment
        if (given > money + slack) throw new Error(`seed ${seed} step ${i}: time worth ${given.toFixed(1)} for ${money} (${JSON.stringify(log.slice(-6))})`);
    }
    return { money, given: used + ahead(await ends(), t, half), paid };
}

describe('nobody gets time that was not paid for', () => {
    for (let g = 0; g < 4; g++) it(`random cheating, part ${g + 1}`, async () => {
        let money = 0; let given = 0; const N = Number(process.env.CHEAT_RUNS) || 12;
        for (let i = 0; i < N; i++) { const r = await cheat(1000 * (g + 1) + 77 * i + 5 + (Number(process.env.CHEAT_SEED) || 0), 60); money += r.money; given += r.given; }
        expect(money).toBeGreaterThan(5000); expect(given).toBeGreaterThan(money * 0.3); // the moves really buy and use time
        if (process.env.CHEAT_RUNS) console.log(`part ${g + 1}: ${N * 60} moves, ₹${money} came, time worth ₹${given.toFixed(0)} given`);
    }, 180000);
    it('two payments for a year at the same time: the second one is not half price', async () => {
        const co = (await rows(`insert into drillrig.company(name, created_by, created_at) values('Two', '${OWN}', '2026-12-01') returning id`))[0].id; await at('2027-05-01T04:00:00Z');
        await db.query(`insert into drillrig.member(company_id, user_id, role) values($1,$2,'owner')`, [co, OWN]);
        const rig = (await rows(`insert into drillrig.rig(company_id, name, bill_prefix, trial_ends_at) values($1,'R1','A0',$2) returning id`, [co, new Date(FREE)]))[0].id;
        const utr = [String(++nUtr), String(++nUtr)]; for (const u of utr) expect((await rpc(OWN, 'drillrig_submit_payment', '$1,$2::uuid[],$3,$4,$5', [co, [rig], 12, 1499, u])).ok).toBe(true);
        const mail = (u) => rpc(null, 'drillrig_bank_mail', '$1,$2::jsonb', [KEY, JSON.stringify([{ utr: u, paise: 149900, payer: 'X', at: '2027-05-01T04:01:00Z', sure: true }])]);
        expect((await mail(utr[0])).done).toBe(1); expect(await mail(utr[1])).toMatchObject({ done: 0, ask: 1 });
        expect((await rows(`select status, amount, due from drillrig.payment where company_id=$1 order by id`, [co])).map((x) => [x.status, x.amount, x.due])).toEqual([['confirmed', 1499, 1499], ['pending', 1499, 2999]]);
        expect((await rows('select paid_until from drillrig.rig where id=$1', [rig]))[0].paid_until.toISOString().slice(0, 10)).toBe('2028-05-01');
    });
});
