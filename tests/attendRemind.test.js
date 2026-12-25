// "Mark today's attendance" at the hour each phone chose (owner, 25 Dec 2026), and the last bore of a helper.
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { attendDue, attendItem, attendRow, readReminder } from '../src/features/workers/attendRemind.js';
import { attendMessage, dailyMessage } from '../supabase/functions/drillrig-push/messages.js';
import { lastBoreOf } from '../src/features/workers/idSheet.js';

describe('the setting and the row', () => {
    it('off until a time is chosen; odd values = 7 PM, off', () => {
        expect(readReminder({})).toEqual({ on: false, hour: 19 });
        expect(readReminder({ on: true, hour: 0 })).toEqual({ on: true, hour: 0 });
        expect(readReminder({ on: 'yes', hour: 99 })).toEqual({ on: false, hour: 19 });
    });
    it('due only from the hour on, with somebody not marked', () => {
        const s = { on: true, hour: 19 };
        expect(attendDue(s, { active: 4, unmarked: 1, hour: 18 })).toBe(false);
        expect(attendDue(s, { active: 4, unmarked: 1, hour: 19 })).toBe(true);
        expect(attendDue(s, { active: 4, unmarked: 0, hour: 21 })).toBe(false);
        expect(attendDue(s, { active: 0, unmarked: 0, hour: 21 })).toBe(false);
        expect(attendDue({ on: false, hour: 0 }, { active: 4, unmarked: 4, hour: 21 })).toBe(false);
    });
    it('the row says who is left', () => {
        expect(attendRow({ active: 7, unmarked: 3, day: 'Friday' }).sub).toBe('Friday: 3 of 7 not marked yet');
        expect(attendRow({ active: 7, unmarked: 7, day: 'Friday' }).sub).toBe('Friday: nobody is marked yet');
        expect(attendRow({ active: 1, unmarked: 1, day: 'Friday' }).sub).toBe('Friday: not marked yet');
    });
    it('the item: its own hour, 100 people at most; the old daily message never takes it', () => {
        const it1 = attendItem({ on: true, hour: 19 }, ['a', 'b']);
        expect(it1).toEqual({ kind: 'attendance', at: 19, ids: ['a', 'b'], title: 'Mark today\'s attendance' });
        expect(attendItem({ on: true, hour: 19 }, Array.from({ length: 300 }, (_, i) => `wkr_1766600000000_${i}`)).ids).toHaveLength(100);
        expect(attendItem({ on: true, hour: 19 }, [])).toBe(null);
        expect(attendItem({ on: false, hour: 19 }, ['a'])).toBe(null);
        expect(dailyMessage([it1], ['papers', 'stock'], '2026-12-25')).toBe(null);
    });
});

describe('the phone message', () => {
    it('counts who is left, quiet when all are marked', () => {
        const ids = ['a', 'b', 'c'];
        expect(attendMessage({ ids }, 0)).toMatchObject({ title: 'Mark today\'s attendance', body: 'Nobody is marked yet.', url: './?reminders=1&card=attendance' });
        expect(attendMessage({ ids }, 2).body).toBe('1 of 3 not marked yet.');
        expect(attendMessage({ ids: ['a'] }, 0).body).toBe('Not marked yet.');
        expect(attendMessage({ ids }, 3)).toBe(null);
        expect(attendMessage({}, 0)).toBe(null);
    });
});

describe('the server\'s two questions, on real Postgres', () => {
    let db; let ask;
    const co = '00000000-0000-4000-8000-0000000000c1';
    beforeAll(async () => {
        db = new PGlite();
        await db.exec(`create schema drillrig;
            create table drillrig.push_sub (id int, company_id uuid, endpoint text, p256dh text, auth text, items jsonb, fails int);
            create table drillrig.record (company_id uuid, kind text, id text, data jsonb, deleted boolean default false);`);
        // the same text as in the function: ${...} → $1, $2 …
        const src = readFileSync(new URL('../supabase/functions/drillrig-push/index.ts', import.meta.url), 'utf8');
        const part = src.slice(src.indexOf('const phones = await sql`'));
        const texts = [...part.matchAll(/await sql`((?:select)[\s\S]*?)`;/g)].slice(0, 1).map((m) => m[1]);
        const count = part.slice(part.indexOf('await sql`select count(*)') + 10, part.indexOf(`<> 'none'\``) + 9);
        const num = (t) => { let n = 0; return t.replace(/\$\{(?:[^{}`]|`[^`]*`|\{[^}]*\})*\}/g, () => `$${++n}`); };
        ask = [num(texts[0]), num(count)];
    });
    it('phones whose hour it is, then the marks of that day', async () => {
        const items = (at) => JSON.stringify([{ kind: 'papers', title: 'x' }, { kind: 'attendance', at, ids: ['a', 'b', 'c'] }]);
        await db.query(`insert into drillrig.push_sub values (1,$1,'e1','p','a',$2,0),(2,$1,'e2','p','a',$3,0),(3,$1,'e3','p','a','[]',0),(4,$1,'e4','p','a',$2,10)`, [co, items(19), items(8)]);
        const got = (await db.query(ask[0], ['19'])).rows;
        expect(got.map((r) => r.id)).toEqual([1]);
        expect(got[0].item.ids).toEqual(['a', 'b', 'c']);
        const m = (id, status, deleted = false) => db.query(`insert into drillrig.record values ($1,'attendance',$2,$3,$4)`, [co, id, JSON.stringify({ status }), deleted]);
        await m('att_a_2026-12-25', 'present'); await m('att_b_2026-12-25', 'none'); await m('att_c_2026-12-25', 'half', true); await m('att_c_2026-12-24', 'present');
        const n = (await db.query(ask[1], [co, ['att_a_2026-12-25', 'att_b_2026-12-25', 'att_c_2026-12-25']])).rows[0].n;
        expect(n).toBe(1);
        expect(attendMessage(got[0].item, n).body).toBe('2 of 3 not marked yet.');
    });
});

describe('the last bore of somebody work details do not name', () => {
    const bill = (id, day, more = {}) => ({ id, billNo: id, billDate: day, custLocation: `Place ${id}`, rigId: 'r1', snapshot: { docType: 'INVOICE' }, ...more });
    const at = (day, status = 'present', rigId = 'r1') => ({ workerId: 'h', date: day, status, rigId });
    it('a helper: a bore of their rig on a day they were at work', () => {
        const bills = [bill('1', '2026-12-10'), bill('2', '2026-12-12'), bill('3', '2026-12-14', { rigId: 'r2' }), bill('4', '2026-12-15'), bill('5', '2026-12-16', { snapshot: { docType: 'QUOTATION' } }), bill('6', '2026-12-17', { hire: { id: 'x' } })];
        const attendance = [at('2026-12-10'), at('2026-12-12', 'half'), at('2026-12-14'), at('2026-12-15', 'absent'), at('2026-12-16'), at('2026-12-17')];
        expect(lastBoreOf(bills, 'h', { attendance })).toEqual({ billNo: '2', place: 'Place 2', day: '2026-12-12' });
        expect(lastBoreOf(bills, 'h')).toBe(null);
    });
    it('named on the bill (operator, or a helper of an old bill)', () => {
        expect(lastBoreOf([bill('7', '2026-12-11', { work: { operatorId: 'h' } })], 'h').billNo).toBe('7');
        expect(lastBoreOf([bill('8', '2026-12-11', { work: { helperIds: ['h'] } })], 'h').billNo).toBe('8');
    });
});
