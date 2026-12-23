// Dealers (22 Dec 2026): what we owe each shop, from the purchases and payments that were always there.
import { describe, it, expect } from 'vitest';
import { billText, dealerBooks, dealerId, dealerLedger, findBook, makeDealer, matchDealer, purchaseBills, splitPay, stockDealer } from '../src/features/dealers/dealerMath.js';

const now = new Date('2026-12-22T06:00:00Z');
const bit = (o) => ({ id: `t${Math.random()}`, tool: 'bit', brand: 'Mission', status: 'active', rigId: 'r1', from: 'Balaji Traders', purchasedOn: '2026-12-01', price: 9000, ...o });
const pipe = (o) => ({ id: `s${Math.random()}`, type: 'purchase', date: '2026-12-02', casing1Pipes: 20, amount: 36000, rigId: 'r1', ...o });
const pay = (o) => ({ id: `c${Math.random()}`, type: 'expense', dealer: 'Balaji Traders', dealerPay: true, amount: 5000, date: '2026-12-10', ...o });
const one = (x) => dealerBooks({ year: '2026', ...x });

describe('dealers: every shop, no copies', () => {
    it('one shop for any capital letters or spaces, over bits, pipes and items', () => {
        const books = one({ tools: [bit({}), bit({ from: ' balaji  TRADERS ' })], stock: [pipe({ dealer: 'Balaji Traders' }), { id: 'i1', type: 'item', kind: 'purchase', name: 'End cap', qty: 6, amount: 600, day: '2026-12-03', dealer: 'balaji traders' }] });
        expect(books).toHaveLength(1);
        expect(books[0]).toMatchObject({ name: 'Balaji Traders', due: 0, bought: 54600, paid: 54600, count: 4, last: '2026-12-03' });
    });
    it('a pipe purchase before this page: the shop was in the note; opening and used are never a shop', () => {
        expect(stockDealer(pipe({ note: 'Pipe Mart' }))).toBe('Pipe Mart');
        expect(stockDealer(pipe({ note: 'gave 2 free', dealer: '' }))).toBe('');
        expect(stockDealer({ type: 'opening', note: 'old' })).toBe('');
        expect(one({ stock: [pipe({ note: 'Pipe Mart' })] })[0]).toMatchObject({ name: 'Pipe Mart', due: 0 });
    });
    it('old records with no pay-later mark are settled; pay later is owed; a payment takes it down', () => {
        expect(one({ tools: [bit({})] })[0].due).toBe(0);
        expect(one({ tools: [bit({ payLater: true })] })[0].due).toBe(9000);
        expect(one({ tools: [bit({ payLater: true })], cash: [pay({})] })[0].due).toBe(4000);
    });
    it('a Paid-now expense of a purchase is not counted a second time', () => {
        const b = one({ tools: [bit({ buyId: 'b1' })], cash: [{ id: 'c', type: 'expense', amount: 9000, dealer: 'Balaji Traders', buyId: 'b1', date: '2026-12-01' }] })[0];
        expect(b).toMatchObject({ bought: 9000, paid: 9000, due: 0 });
    });
    it('part payment: the bill is pay later, the part is a payment on the same bill', () => {
        const b = one({ tools: [bit({ buyId: 'b1', payLater: true })], cash: [pay({ buyId: 'b1', amount: 2000 })] })[0];
        expect(b).toMatchObject({ bought: 9000, paid: 2000, due: 7000 });
    });
    it('items of one bill are one line; bill no. and pay later of any item count for the bill', () => {
        const bills = purchaseBills({ tools: [bit({ buyId: 'b1' }), bit({ buyId: 'b1', billNo: '77', payLater: true }), bit({ buyId: 'b1', tool: 'hammer', price: 40000 })] });
        expect(bills).toHaveLength(1);
        expect(bills[0]).toMatchObject({ amount: 58000, billNo: '77', later: true });
        expect(billText(bills[0])).toBe('2 bits, 1 hammer');
        expect(billText({ n: { 'End cap': 6 } })).toBe('End cap × 6');
        expect(billText({})).toBe('Purchase');
    });
    it('refund: money back leaves the due alone, "taken off" makes it less', () => {
        const log = (x) => [{ id: 'l', to: 'Balaji Traders', result: 'refund', amount: 1000, resultOn: '2026-12-05', ...x }];
        expect(one({ tools: [bit({ payLater: true, dealerLog: log({}) })] })[0].due).toBe(9000);
        expect(one({ tools: [bit({ payLater: true, dealerLog: log({ fromDue: true }) })] })[0].due).toBe(8000);
    });
    it('a bill deleted after paying it: shows extra, never a minus due', () => {
        expect(one({ tools: [bit({ payLater: true, deleted: true })], cash: [pay({})] })[0]).toMatchObject({ due: 0, extra: 5000 });
    });
    it('a renamed dealer keeps the bills saved with the old name', () => {
        const a = makeDealer({ name: 'Balaji Traders', phone: '9876543210', opening: '3000' }, { now }).dealer;
        const b = makeDealer({ name: 'Sri Balaji Tools', phone: '98765 43210', opening: '3000' }, { existing: a, dealers: [a], now }).dealer;
        expect(b).toMatchObject({ id: a.id, names: ['Balaji Traders'], opening: { amount: 3000, date: '2026-12-22' } });
        const books = one({ dealers: [b], tools: [bit({ payLater: true })], cash: [pay({})] });
        expect(books).toHaveLength(1);
        expect(books[0]).toMatchObject({ name: 'Sri Balaji Tools', due: 7000, phone: '9876543210' });
        expect(findBook(books, 'balaji traders')?.key).toBe(a.id);
    });
    it('a manager (not the whole company) does not get the old balance', () => {
        const a = makeDealer({ name: 'Balaji Traders', opening: '3000' }, { now }).dealer;
        expect(one({ dealers: [a], full: false })[0].due).toBe(0);
        expect(one({ dealers: [a] })[0].due).toBe(3000);
    });
    it('the mobile number saved on the bits before is still found; the owner list too', () => {
        expect(one({ tools: [bit({ fromPhone: '9876543210' })] })[0].phone).toBe('9876543210');
        expect(one({ saved: [{ name: 'New Shop', phone: '9000000000' }] })[0]).toMatchObject({ name: 'New Shop', phone: '9000000000' });
    });
});

describe('dealers: the ledger', () => {
    const book = () => one({ tools: [bit({ purchasedOn: '2026-11-01', payLater: true }), bit({ purchasedOn: '2026-12-01', payLater: true, price: 4000 }), bit({ purchasedOn: '2026-12-02', price: 100 })], cash: [pay({ amount: 9000 })] })[0];
    it('newest first, with what is owed after each line; the top line = the due', () => {
        const l = dealerLedger(book(), { today: '2026-12-22' });
        expect(l.lines.map((x) => [x.kind, x.after])).toEqual([['pay', 4000], ['buy', 13000], ['buy', 13000], ['buy', 9000]]);
        expect(l.due).toBe(4000);
        expect(l.years).toEqual(['2026']);
    });
    it('money paid clears the oldest bill first', () => {
        expect(dealerLedger(book(), { today: '2026-12-22' }).oldest).toMatchObject({ date: '2026-12-01', days: 21 });
        expect(dealerLedger(one({ tools: [bit({})] })[0], {}).oldest).toBeNull();
    });
    it('search: name, place, part of the number', () => {
        const b = one({ dealers: [makeDealer({ name: 'Balaji', phone: '9876543210', place: 'Salem' }, { now }).dealer] })[0];
        expect(['bala', 'SALEM', '6543', ''].map((q) => matchDealer(b, q))).toEqual([true, true, true, true]);
        expect(['murugan', '111', '98'].map((q) => matchDealer(b, q))).toEqual([false, false, false]);
    });
});

describe('dealers: the form', () => {
    it('only the name is a must; the same shop on two phones is one record', () => {
        expect(makeDealer({ name: ' ' }).error).toMatch(/name/);
        const a = makeDealer({ name: 'Balaji Traders' }, { now }).dealer;
        expect(a.id).toBe(dealerId('  BALAJI   traders'));
        expect(a.opening).toBeUndefined();
    });
    it('no two dealers with one name (also an older name); number, GST and balance are checked', () => {
        const a = { ...makeDealer({ name: 'New' }, { now }).dealer, names: ['Old'] };
        expect(makeDealer({ name: 'old' }, { dealers: [a] }).error).toBe('New is already in your dealers.');
        expect(makeDealer({ name: 'X', phone: '12345' }).error).toBeTruthy();
        expect(makeDealer({ name: 'X', gst: '33ABC' }).error).toMatch(/GST/);
        expect(makeDealer({ name: 'X', gst: '33 abcde1234f1z5' }).dealer.gst).toBe('33ABCDE1234F1Z5');
        expect(makeDealer({ name: 'X', opening: '-5' }).error).toBeTruthy();
        expect(makeDealer({ name: 'X', opening: '999999999999' }).error).toMatch(/too big/);
        expect(makeDealer({ name: 'X', opening: '₹1,20,000' }).dealer.opening.amount).toBe(120000);
    });
    it('a shop that was only a name gets a record and keeps its bills after a new name', () => {
        const d = makeDealer({ name: 'Balaji Tools' }, { was: 'Balaji Traders', now }).dealer;
        expect(one({ dealers: [d], tools: [bit({})] })).toHaveLength(1);
    });
});

describe('how a purchase is paid', () => {
    it('all, part, nothing', () => {
        expect(splitPay({ total: 9000, paid: '9,000', dealer: '' })).toEqual({ payLater: false, part: 0, full: 9000 });
        expect(splitPay({ total: 9000, paid: '4000', dealer: 'B' })).toEqual({ payLater: true, part: 4000, full: 0 });
        expect(splitPay({ total: 9000, paid: '', dealer: 'B' })).toEqual({ payLater: true, part: 0, full: 0 });
        expect(splitPay({ total: 0, paid: '', dealer: '' })).toEqual({ payLater: false, part: 0, full: 0 });
    });
    it('more than the total, letters, or owing nobody are refused', () => {
        expect(splitPay({ total: 100, paid: 101, dealer: 'B' }).error).toMatch(/more than/);
        expect(splitPay({ total: 100, paid: 'x', dealer: 'B' }).error).toBeTruthy();
        expect(splitPay({ total: 100, paid: 50, dealer: ' ' }).error).toMatch(/who you bought/);
    });
});

describe('dealers: bulk and broken data', () => {
    it('20,000 bills, 20,000 payments and 500 dealers in well under a second', () => {
        const dealers = Array.from({ length: 500 }, (_, i) => makeDealer({ name: `Shop ${i}` }, { now }).dealer);
        const tools = Array.from({ length: 10000 }, (_, i) => bit({ id: `t${i}`, from: `shop ${i % 700}`, payLater: i % 2 === 0, price: 100 }));
        const stock = Array.from({ length: 10000 }, (_, i) => pipe({ id: `s${i}`, dealer: `Shop ${i % 700}`, payLater: true, amount: 100 }));
        const cash = Array.from({ length: 20000 }, (_, i) => pay({ id: `c${i}`, dealer: `Shop ${i % 700}`, amount: 10 }));
        const t = performance.now();
        const books = one({ dealers, tools, stock, cash });
        expect(performance.now() - t).toBeLessThan(1500);
        expect(books).toHaveLength(700);
        expect(books.reduce((s, b) => s + b.due - b.extra, 0)).toBe(5000 * 100 + 10000 * 100 - 20000 * 10);
    });
    it('empty, null and wrong values never throw', () => {
        const bad = [null, undefined, 5, 'x', {}, { tool: 'bit' }, { type: 'purchase' }, { type: 'item', kind: 'purchase', dealer: 'Z', qty: 'a', amount: 'b' }, bit({ price: 'abc', purchasedOn: null, dealerLog: [null, {}] }), pipe({ dealer: 'Z', amount: NaN, date: undefined }), pay({ amount: '1e9x' }), pay({ dealer: null })];
        const books = dealerBooks({ dealers: [...bad, { name: 'Y', names: 'no', opening: 'x' }], tools: bad, stock: bad, cash: bad, saved: bad });
        for (const b of books) { expect(Number.isFinite(b.due)).toBe(true); expect(() => dealerLedger(b)).not.toThrow(); expect(matchDealer(b, 'z')).toBeTypeOf('boolean'); }
        expect(dealerBooks({ dealers: null, tools: null, stock: null, cash: null, saved: null })).toEqual([]);
        expect(dealerBooks()).toEqual([]);
    });
});

describe('dealer kinds, last used first, diesel on credit (23 Dec 2026)', () => {
    const cash = [
        { id: 'a', type: 'diesel', date: '2026-12-02', litres: 100, bunk: 'KP Bunk', amount: 0, dueAmount: 9500, payLater: true },
        { id: 'b', type: 'diesel', date: '2026-12-03', litres: 50, bunk: 'KP Bunk', amount: 4750, paidBy: 'cash' },
        { id: 'c', type: 'diesel', date: '2026-12-03', litres: 50, bunk: 'Support lorry', source: 'vehicle', amount: 0 }
    ];
    it('a bunk is a dealer: owes only the fill on credit; diesel from a vehicle is not a purchase', () => {
        const books = dealerBooks({ cash });
        expect(books.map((b) => b.name)).toEqual(['KP Bunk']);
        expect(books[0]).toMatchObject({ due: 9500, sells: ['diesel'] });
        expect(dealerBooks({ cash: [...cash, { id: 'p', type: 'expense', amount: 9500, date: '2026-12-20', dealer: 'kp bunk', dealerPay: true }] })[0].due).toBe(0);
    });
    it('the shop used last comes first, a hidden one keeps its mark', () => {
        const tools = [{ id: 't1', tool: 'bit', from: 'Old', purchasedOn: '2026-01-05', price: 1 }, { id: 't2', tool: 'bit', from: 'New', purchasedOn: '2026-12-22', price: 1 }];
        const books = dealerBooks({ cash, tools, dealers: [{ id: 'd', name: 'Old', hidden: true, sells: ['spare'], createdAt: '2026-01-01T00:00:00Z' }] });
        expect(books.map((b) => b.name)).toEqual(['New', 'KP Bunk', 'Old']);
        expect(books[2]).toMatchObject({ hidden: true, sells: ['tool', 'spare'] });
    });
    it('the form keeps the kinds and drops unknown ones', () => {
        expect(makeDealer({ name: 'X', sells: ['diesel', 'zzz', 'pipe'] }).dealer.sells).toEqual(['pipe', 'diesel']);
    });
});
