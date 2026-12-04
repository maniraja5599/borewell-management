// Agents (brokers who bring bores): commission and the money between us and each agent.
// Pure functions, no DOM or storage, so every rule here is unit-tested (tests/agentMath.test.js).
//
// An agent (list 'agents', sync kind 'agent'):
//   { id, name, phone, place, note,
//     rule: { type: 'perft' | 'fixed' | 'none', drill, casing7, casing10, fixed },   usual commission
//     discount,            usual discount on his customers' bills (₹, goes in the bill's Discount box)
//     rateProfileId,       rate card used for his bores ('' = the card in use)
//     payments: [{ id, date, amount, kind: 'paid' | 'advance', mode, note, createdAt, by }],
//     removedPaymentIds,   same sync rules as a bill's payments (merged when two phones add one)
//     createdAt, updatedAt }
//
// A bill booked through an agent carries bill.agent (bills without it are "direct", as before):
//   { id, name, phone, mode, rule, commission, note, noName }
//   mode 'customer'   customer pays us; we owe the agent the commission
//        'agentNet'   agent collects and pays us the bill minus his commission (he keeps it)
//        'agentFull'  agent collects and pays us the full bill (his share comes from the customer)
//   commission        ₹ worked out when the bill was saved (0 for agentFull)
//   noName            the customer's name was not known: the bill is in the agent's name
// For 'agentNet' the bill also carries a payment { id: 'agc_<billId>', mode: 'Via agent',
// agentCommission: true } of the commission, so the bill shows settled once the agent pays the rest.

export const MODES = Object.freeze(['customer', 'agentNet', 'agentFull']);
export const RULE_TYPES = Object.freeze(['perft', 'fixed', 'none']);
export const AGENT_PAY_ID = 'agc_';

const money = (v) => Math.max(0, Math.round(Number(v) || 0));
const rate = (v) => Math.max(0, Math.round((Number(v) || 0) * 100) / 100);

/** A clean commission rule (missing or bad numbers become 0). */
export function cleanRule(rule) {
    const r = rule && typeof rule === 'object' ? rule : {};
    const type = RULE_TYPES.includes(r.type) ? r.type : 'none';
    return { type, drill: rate(r.drill), casing7: rate(r.casing7), casing10: rate(r.casing10), fixed: money(r.fixed) };
}

/**
 * Commission for one bill. `bill` = the bill's figures (snapshot or live result):
 * totalDepth, pvc7Length, pvc7Mode, pvc10Length.
 * - Drilling: on the total depth (also on a re-bore).
 * - 7" casing: only when we gave the pipe ("drilling only" = no 7" commission).
 * Returns { amount, parts: [{ key, label, ft, rate, amount }] }.
 */
export function commissionFor(rule, bill) {
    const r = cleanRule(rule);
    if (r.type === 'none') return { amount: 0, parts: [] };
    if (r.type === 'fixed') return { amount: r.fixed, parts: [{ key: 'fixed', label: 'Fixed for this bore', ft: 0, rate: 0, amount: r.fixed }] };
    const b = bill || {};
    const ft = (v) => Math.max(0, Math.round(Number(v) || 0));
    const c7 = b.pvc7Mode === 'drill' ? 0 : ft(b.pvc7Length);
    const rows = [
        { key: 'drill', label: 'Drilling', ft: ft(b.totalDepth), rate: r.drill },
        { key: 'casing7', label: '7" casing', ft: c7, rate: r.casing7 },
        { key: 'casing10', label: '10" casing', ft: ft(b.pvc10Length), rate: r.casing10 }
    ];
    const parts = rows.filter((p) => p.rate > 0).map((p) => ({ ...p, amount: Math.round(p.ft * p.rate) }));
    return { amount: parts.reduce((s, p) => s + p.amount, 0), parts };
}

/** Short text of a rule: "₹5/ft drilling · 7″ ₹20/ft · 10″ ₹50/ft", "₹3,000 per bore", "No commission". */
export function ruleText(rule, fmt = (n) => `₹${n}`) {
    const r = cleanRule(rule);
    if (r.type === 'none') return 'No commission';
    if (r.type === 'fixed') return `${fmt(r.fixed)} per bore`;
    const bits = [];
    if (r.drill > 0) bits.push(`${fmt(r.drill)}/ft drilling`);
    if (r.casing7 > 0) bits.push(`7" ${fmt(r.casing7)}/ft`);
    if (r.casing10 > 0) bits.push(`10" ${fmt(r.casing10)}/ft`);
    return bits.length ? bits.join(' · ') : 'No commission';
}

/** The agent block saved on a bill. Returns null for a direct bill. */
export function bookingForBill(booking, bill) {
    if (!booking || !booking.agentId) return null;
    const mode = MODES.includes(booking.mode) ? booking.mode : 'customer';
    const rule = cleanRule(booking.rule);
    const commission = mode === 'agentFull' ? 0 : commissionFor(rule, bill).amount;
    const out = {
        id: String(booking.agentId),
        name: String(booking.agentName || '').trim().slice(0, 80),
        phone: String(booking.agentPhone || '').slice(0, 20),
        mode,
        rule,
        commission
    };
    const note = String(booking.note || '').trim().slice(0, 300);
    if (note) out.note = note;
    if (booking.noName) out.noName = true;
    return out;
}

/** Bill name when the customer is not known: "Selvaraj's customer – Mulanur". */
export function noNameCustomer(agentName, site = '') {
    const who = String(agentName || 'Agent').trim() || 'Agent';
    const place = String(site || '').trim();
    return `${who}'s customer${place ? ` – ${place}` : ''}`;
}

const isInvoice = (b) => (b?.snapshot?.docType || 'QUOTATION') === 'INVOICE';
const paidOf = (b) => (Array.isArray(b?.payments) ? b.payments.reduce((s, p) => s + (Math.round(Number(p?.amount) || 0)), 0) : money(b?.snapshot?.advancePaidAmount));
const dueOf = (b) => Math.max(0, money(b?.snapshot?.grandTotal) - paidOf(b));
const billDay = (b) => String(b?.billDate || b?.createdAt || '').slice(0, 10);

/** The commission payment an 'agentNet' bill should carry (null = none). */
export function agentPaymentFor(billId, agent, date) {
    if (!agent || agent.mode !== 'agentNet' || !(agent.commission > 0)) return null;
    return {
        id: `${AGENT_PAY_ID}${billId}`,
        date,
        amount: agent.commission,
        mode: 'Via agent',
        note: `Commission kept by ${agent.name || 'agent'}`,
        agentCommission: true
    };
}

/**
 * Put the bill's agent commission payment in step with bill.agent (call before the bill's
 * payment totals are worked out). Edits `payments` in place; returns ids removed.
 */
export function syncAgentPayment(billId, agent, payments, date, nowIso = new Date().toISOString()) {
    const want = agentPaymentFor(billId, agent, date);
    const removed = [];
    for (let i = payments.length - 1; i >= 0; i--) {
        const p = payments[i];
        if (!p?.agentCommission) continue;
        if (want && p.id === want.id) {
            if (Math.round(Number(p.amount) || 0) !== want.amount || p.note !== want.note) {
                payments[i] = { ...p, amount: want.amount, note: want.note, editedAt: nowIso };
            }
            continue;
        }
        removed.push(p.id);
        payments.splice(i, 1);
    }
    if (want && !payments.some((p) => p?.id === want.id)) payments.push({ ...want, createdAt: nowIso });
    return removed;
}

/**
 * Everything between us and one agent.
 * bills: the bill book. Only final bills count (quotations never).
 * Returns {
 *   bills: [{ bill, mode, commission, due }],  newest first
 *   earned    commission on 'customer' bills (we owe it),
 *   kept      commission he kept on 'agentNet' bills (already settled),
 *   given     paid + advances given to him,
 *   weOwe     earned − given (> 0: we still owe him),
 *   advance   given − earned (> 0: advance left, cut from his next commissions),
 *   heOwes    what is still due on bills he collects ('agentNet' / 'agentFull'),
 *   collectBills  those bills with something due,
 *   lines     account lines, newest first: { date, kind: 'bill'|'paid'|'advance', amount, bill?, entry? }
 * }
 */
export function agentLedger(agent, bills) {
    const id = String(agent?.id ?? '');
    const mine = (bills || []).filter((b) => b && isInvoice(b) && b.agent && String(b.agent.id) === id);
    const rows = mine.map((b) => ({ bill: b, mode: MODES.includes(b.agent.mode) ? b.agent.mode : 'customer', commission: money(b.agent.commission), due: dueOf(b) }));
    let earned = 0;
    let kept = 0;
    let heOwes = 0;
    const lines = [];
    for (const r of rows) {
        if (r.mode === 'customer') earned += r.commission;
        if (r.mode === 'agentNet') kept += r.commission;
        if (r.mode !== 'customer') heOwes += r.due;
        lines.push({ date: billDay(r.bill), kind: 'bill', amount: r.mode === 'customer' ? r.commission : 0, bill: r.bill, mode: r.mode, commission: r.commission, due: r.due });
    }
    let paid = 0;
    let advance = 0;
    for (const e of Array.isArray(agent?.payments) ? agent.payments : []) {
        const amt = money(e?.amount);
        if (!amt) continue;
        if (e.kind === 'advance') advance += amt; else paid += amt;
        lines.push({ date: String(e.date || '').slice(0, 10), kind: e.kind === 'advance' ? 'advance' : 'paid', amount: -amt, entry: e });
    }
    const given = paid + advance;
    lines.sort((a, b) => b.date.localeCompare(a.date) || (a.kind === 'bill' ? -1 : 1));
    rows.sort((a, b) => billDay(b.bill).localeCompare(billDay(a.bill)));
    return {
        bills: rows,
        earned,
        kept,
        paid,
        advanceGiven: advance,
        given,
        weOwe: Math.max(0, earned - given),
        advance: Math.max(0, given - earned),
        heOwes,
        collectBills: rows.filter((r) => r.mode !== 'customer' && r.due > 0),
        lines
    };
}

/** Totals over all agents: { weOwe, heOwes, advance }. */
export function agentsTotals(agents, bills) {
    const t = { weOwe: 0, heOwes: 0, advance: 0 };
    for (const a of agents || []) {
        const l = agentLedger(a, bills);
        t.weOwe += l.weOwe;
        t.heOwes += l.heOwes;
        t.advance += l.advance;
    }
    return t;
}

/** WhatsApp statement for one agent (plain text). */
export function agentStatement(agent, ledger, fmt, company = '') {
    const L = [];
    L.push(`*${company || 'Statement'}*`);
    L.push(`Agent: ${agent?.name || ''}`);
    L.push('');
    for (const r of ledger.bills.slice(0, 30)) {
        const b = r.bill;
        const who = b.custName || '';
        const ft = Math.round(Number(b.snapshot?.totalDepth) || 0);
        let tail = '';
        if (r.mode === 'customer') tail = `commission ${fmt(r.commission)}`;
        else if (r.mode === 'agentNet') tail = `you kept ${fmt(r.commission)}${r.due > 0 ? `, due ${fmt(r.due)}` : ', settled'}`;
        else tail = r.due > 0 ? `due ${fmt(r.due)}` : 'settled';
        L.push(`${billDay(b)} · #${b.billNo || ''} · ${who}${ft ? ` · ${ft} ft` : ''} · ${tail}`);
    }
    L.push('');
    if (ledger.earned) L.push(`Commission: ${fmt(ledger.earned)}`);
    if (ledger.given) L.push(`Paid to you: ${fmt(ledger.given)}`);
    if (ledger.weOwe) L.push(`*We owe you: ${fmt(ledger.weOwe)}*`);
    if (ledger.advance) L.push(`*Advance with you: ${fmt(ledger.advance)}* (cut from next commission)`);
    if (ledger.heOwes) L.push(`*You owe us: ${fmt(ledger.heOwes)}*`);
    return L.join('\n');
}
