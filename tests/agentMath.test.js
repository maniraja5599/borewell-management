// Agents / brokers: commission rules and the money between us and an agent (src/features/agents/agentMath.js).
import { describe, it, expect } from 'vitest';
import { commissionFor, cleanRule, ruleText, bookingForBill, syncAgentPayment, agentLedger, agentsTotals, noNameCustomer, agentStatement, gaveSplit, gotSplit, searchBills } from '../src/features/agents/agentMath.js';

const rule = { type: 'perft', drill: 5, casing7: 20, casing10: 50 };
const bill = { totalDepth: 520, pvc7Length: 40, pvc10Length: 20 };
const fmt = (n) => `₹${n}`;

describe('commission for one bill', () => {
    it('per ft: drilling on total depth + each casing size at its own rate', () => {
        const c = commissionFor(rule, bill);
        expect(c.amount).toBe(520 * 5 + 40 * 20 + 20 * 50);
        expect(c.parts.map((p) => [p.key, p.ft, p.amount])).toEqual([['drill', 520, 2600], ['casing7', 40, 800], ['casing10', 20, 1000]]);
    });

    it('7" "drilling only" (no pipe from us) gives no 7" commission', () => {
        expect(commissionFor(rule, { ...bill, pvc7Mode: 'drill' }).amount).toBe(2600 + 1000);
    });

    it('re-bore: drilling commission on the total depth', () => {
        expect(commissionFor({ type: 'perft', drill: 5 }, { totalDepth: 700, oldBoreDepth: 400 }).amount).toBe(3500);
    });

    it('fixed per bore and none', () => {
        expect(commissionFor({ type: 'fixed', fixed: 3000 }, bill).amount).toBe(3000);
        expect(commissionFor({ type: 'none', drill: 9 }, bill).amount).toBe(0);
        expect(commissionFor(null, bill).amount).toBe(0);
    });

    it('bad numbers never break it', () => {
        expect(cleanRule({ type: 'x', drill: 'abc', casing7: -4 })).toEqual({ type: 'none', drill: 0, casing7: 0, casing10: 0, fixed: 0 });
        expect(commissionFor({ type: 'perft', drill: '5.5' }, { totalDepth: '100' }).amount).toBe(550);
    });

    it('rule text', () => {
        expect(ruleText(rule, fmt)).toBe('₹5/ft drilling · 7" ₹20/ft · 10" ₹50/ft');
        expect(ruleText({ type: 'fixed', fixed: 3000 }, fmt)).toBe('₹3000 per bore');
        expect(ruleText(null, fmt)).toBe('No commission');
    });
});

describe('agent block on a bill', () => {
    const booking = { agentId: 'agt1', agentName: 'Selvaraj', mode: 'customer', rule, note: ' took 2000 extra ' };
    it('direct bill = no block', () => {
        expect(bookingForBill(null, bill)).toBeNull();
        expect(bookingForBill({ mode: 'customer' }, bill)).toBeNull();
    });
    it('keeps who, mode, rule, commission and note', () => {
        expect(bookingForBill(booking, bill)).toEqual({ id: 'agt1', name: 'Selvaraj', phone: '', mode: 'customer', rule: cleanRule(rule), commission: 4400, note: 'took 2000 extra' });
    });
    it('agent pays the full bill: no commission from us', () => {
        expect(bookingForBill({ ...booking, mode: 'agentFull' }, bill).commission).toBe(0);
    });
    it('unknown customer name', () => {
        expect(bookingForBill({ ...booking, noName: true }, bill).noName).toBe(true);
        expect(noNameCustomer('Selvaraj')).toBe("Selvaraj's customer");
    });
});

describe('commission payment on "agent pays bill − commission" bills', () => {
    const agent = { id: 'agt1', name: 'Selvaraj', mode: 'agentNet', commission: 3400 };
    it('added once, updated when the commission changes, removed when the mode changes', () => {
        const pays = [{ id: 'adv_1', amount: 10000, isAdvance: true }];
        expect(syncAgentPayment('1', agent, pays, '2026-12-04')).toEqual([]);
        expect(pays.map((p) => [p.id, p.amount, p.agentCommission || false])).toEqual([['adv_1', 10000, false], ['agc_1', 3400, true]]);
        syncAgentPayment('1', agent, pays, '2026-12-04');
        expect(pays).toHaveLength(2);
        syncAgentPayment('1', { ...agent, commission: 3000 }, pays, '2026-12-04');
        expect(pays[1].amount).toBe(3000);
        expect(syncAgentPayment('1', { ...agent, mode: 'customer' }, pays, '2026-12-04')).toEqual(['agc_1']);
        expect(pays.map((p) => p.id)).toEqual(['adv_1']);
    });
    it('never touches ordinary payments', () => {
        const pays = [{ id: 'p1', amount: 500, mode: 'Cash' }];
        syncAgentPayment('1', null, pays, '2026-12-04');
        expect(pays).toEqual([{ id: 'p1', amount: 500, mode: 'Cash' }]);
    });
});

describe('agent account', () => {
    const mk = (id, mode, commission, total, payments = [], extra = {}) => ({
        id, billNo: `SM-${id}`, billDate: `2026-12-0${id}`, custName: `C${id}`,
        snapshot: { docType: 'INVOICE', grandTotal: total, totalDepth: 500 },
        payments, agent: { id: 'agt1', name: 'Selvaraj', mode, commission }, ...extra
    });
    const bills = [
        mk('1', 'customer', 3000, 70000, [{ id: 'x', amount: 40000 }]),
        mk('2', 'agentNet', 3400, 71400, [{ id: 'agc_2', amount: 3400, agentCommission: true }]),
        mk('3', 'agentFull', 0, 50000, [{ id: 'y', amount: 20000 }]),
        mk('4', 'customer', 2000, 60000, [], { snapshot: { docType: 'QUOTATION', grandTotal: 60000 } }), // quotations never count
        { ...mk('5', 'customer', 9999, 1000), agent: { id: 'other', mode: 'customer', commission: 9999 } }
    ];
    const agent = { id: 'agt1', name: 'Selvaraj', payments: [{ id: 'ap1', kind: 'paid', amount: 1000, date: '2026-12-05' }, { id: 'ap2', kind: 'advance', amount: 500, date: '2026-12-06' }] };

    it('we owe = commission on "customer pays us" bills − paid − advances', () => {
        const l = agentLedger(agent, bills);
        expect(l.bills.map((r) => r.bill.id)).toEqual(['3', '2', '1']);
        expect(l.earned).toBe(3000);
        expect(l.kept).toBe(3400);
        expect(l.weOwe).toBe(1500);
        expect(l.advance).toBe(0);
    });

    it('he owes = what is due on bills he collects', () => {
        expect(agentLedger(agent, bills).heOwes).toBe((71400 - 3400) + (50000 - 20000));
        expect(agentLedger(agent, bills).collectBills).toHaveLength(2);
    });

    it('an advance bigger than the commission stays as advance (cut from the next commissions)', () => {
        const a = { ...agent, payments: [{ id: 'ap', kind: 'advance', amount: 5000, date: '2026-12-01' }] };
        const l = agentLedger(a, bills);
        expect(l.weOwe).toBe(0);
        expect(l.advance).toBe(2000);
        const more = [...bills, mk('6', 'customer', 2500, 40000)];
        expect(agentLedger(a, more)).toMatchObject({ weOwe: 500, advance: 0 });
    });

    it('totals over agents and the WhatsApp statement', () => {
        expect(agentsTotals([agent], bills)).toEqual({ weOwe: 1500, heOwes: 98000, advance: 0 });
        const text = agentStatement(agent, agentLedger(agent, bills), fmt, 'Sri Murugan');
        expect(text).toContain('Bills you collect, still due: ₹98000');
        expect(text).toContain('*You have to give us: ₹96500*');
        expect(text).not.toContain('SM-5');
    });

    it('one number: net = bills he collects + money given − his commission (Option A)', () => {
        expect(agentLedger(agent, bills).net).toBe(98000 - 1500);
        const onlyComm = agentLedger(agent, bills.filter((b) => b.agent.mode === 'customer' || b.id === '5'));
        expect(onlyComm.net).toBe(-onlyComm.weOwe);
    });

    it('"he gave back" is a negative amount: lowers what was given; older apps skip it', () => {
        const a = { ...agent, payments: [{ id: 'ap', kind: 'advance', amount: 5000, date: '2026-12-01' }, { id: 'bk', kind: 'paid', back: true, amount: -1200, date: '2026-12-02' }] };
        const l = agentLedger(a, bills);
        expect(l.back).toBe(1200);
        expect(l.given).toBe(3800);
        expect(l.advance).toBe(800);
        expect(l.lines.find((x) => x.kind === 'back').amount).toBe(1200);
    });

    it('"You gave ₹": clears commission due first, the rest is advance', () => {
        const l = agentLedger(agent, bills); // 1500 due
        expect(gaveSplit(l, 1000)).toMatchObject({ toCommission: 1000, extra: 0 });
        expect(gaveSplit(l, 4000)).toMatchObject({ toCommission: 1500, extra: 2500 });
        const paidUp = agentLedger({ ...agent, payments: [...(agent.payments || []), { id: 'p', kind: 'paid', amount: 1500, date: '2026-12-01' }] }, bills);
        expect(gaveSplit(paidUp, 2000)).toMatchObject({ due: 0, toCommission: 0, extra: 2000 });
    });

    it('"You got ₹": oldest bill he collects first, leftover is money back; a picked bill is capped', () => {
        const l = agentLedger(agent, bills);
        const oldestFirst = [...l.collectBills].sort((x, y) => String(x.bill.billDate || x.bill.createdAt).localeCompare(String(y.bill.billDate || y.bill.createdAt)));
        const first = oldestFirst[0];
        const s = gotSplit(l, first.due + 100);
        expect(s.parts[0]).toMatchObject({ bill: first.bill, amount: first.due });
        expect(s.parts[1].amount).toBe(100);
        const all = gotSplit(l, l.heOwes + 700);
        expect(all.back).toBe(700);
        expect(gotSplit(l, 999999, { bill: first.bill, due: first.due })).toMatchObject({ overBill: 999999 - first.due });
    });

    it('bill search: name, place, bill number, mobile; every word must match', () => {
        const list = [
            { id: 'x1', billNo: 'SM-118', custName: 'Ravi', custLocation: 'Mulanur', custPhone: '+91 94431 50290', billDate: '2026-11-25', snapshot: { docType: 'INVOICE', grandTotal: 1000 } },
            { id: 'x2', billNo: 'SM-120', custName: 'Kannan', custLocation: 'Kangeyam', custPhone: '9842712345', billDate: '2026-11-28', snapshot: { docType: 'INVOICE', grandTotal: 2000 }, payments: [{ amount: 500 }] },
            { id: 'q1', billNo: 'SM-Q5', custName: 'Ravi', snapshot: { docType: 'QUOTATION' } }
        ];
        expect(searchBills(list, 'ravi').map((r) => r.bill.id)).toEqual(['x1']);
        expect(searchBills(list, 'kangeyam')[0]).toMatchObject({ due: 1500 });
        expect(searchBills(list, '#sm-118').map((r) => r.bill.id)).toEqual(['x1']);
        expect(searchBills(list, '9443150290').map((r) => r.bill.id)).toEqual(['x1']);
        expect(searchBills(list, 'ravi kangeyam')).toEqual([]);
        expect(searchBills(list, '')).toEqual([]);
    });
});

import { agentOrder } from '../src/features/agents/agentMath.js';
describe('agentOrder (picker)', () => {
    it('recent first, then most bills, then name', () => {
        const ag = ['A', 'B', 'C', 'D', 'E'].map((n) => ({ id: n, name: n }));
        const bill = (id, d) => ({ agent: { id }, billDate: d });
        const bills = [bill('E', '2026-12-01'), bill('E', '2026-12-02'), bill('E', '2026-12-03'), bill('D', '2026-12-10'), bill('C', '2026-12-09'), bill('B', '2026-11-01'), bill('B', '2026-11-02')];
        const { recent, rest } = agentOrder(ag, bills, 2);
        expect(recent.map((a) => a.name)).toEqual(['D', 'C']);
        expect(rest.map((a) => a.name)).toEqual(['E', 'B', 'A']);
    });
});

describe('commission on other items (v2.52)', () => {
    it('qty items: rate × qty; no-qty items: rate once; unknown items: nothing', () => {
        const rule = { type: 'perft', drill: 3, casing7: 20, items: { 'MS pipe': 10, transport: 200 } };
        const bill = { totalDepth: 600, pvc7Length: 40, extraItems: [{ name: 'MS Pipe', qty: 20, unit: 'ft', rate: 250 }, { name: 'Transport', qty: '', rate: 1500 }, { name: 'Cap', qty: 1, rate: 300 }] };
        const c = commissionFor(rule, bill);
        expect(c.amount).toBe(1800 + 800 + 200 + 200);
    });
    it('None keeps the rates (they come back on Per ft) but gives 0', () => {
        const r = cleanRule({ type: 'none', drill: 3, extra: 500, items: { transport: 200 } });
        expect(r).toMatchObject({ type: 'none', drill: 3, extra: 500, items: { transport: 200 } });
        expect(commissionFor(r, { totalDepth: 600 }).amount).toBe(0);
    });
});
