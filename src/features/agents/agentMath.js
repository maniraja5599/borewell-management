// Agents (brokers who bring bores): commission and the money between us and each agent.
// Pure functions, no DOM or storage, so every rule here is unit-tested (tests/agentMath.test.js).
//
// An agent (list 'agents', sync kind 'agent'):
//   { id, name, phone, place, note,
//     rule: { type: 'perft' | 'fixed' | 'none', drill, casing7, casing10, fixed, extra },   usual commission
//           extra = ₹ added once per bore on top of the per-ft commission (8 Dec 2026; only when > 0)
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
//        'agentFull'  agent collects and pays us the full bill. With owed: true (v2.47) we give him
//                     his commission separately (counted like 'customer'); without (older bills)
//                     his share came from the customer and the commission is 0.
//   commission        ₹ worked out when the bill was saved (0 for an older agentFull)
//   noName            the customer's name was not known: the bill is in the agent's name
// For 'agentNet' the bill also carries a payment { id: 'agc_<billId>', mode: 'Via agent',
// agentCommission: true } of the commission, so the bill shows settled once the agent pays the rest.

import { normalizeExtraItems } from '../../core/slabEngine.js';

export const MODES = Object.freeze(['customer', 'agentNet', 'agentFull']);
export const RULE_TYPES = Object.freeze(['perft', 'fixed', 'none']);
export const AGENT_PAY_ID = 'agc_';

const money = (v) => Math.max(0, Math.round(Number(v) || 0));
const rate = (v) => Math.max(0, Math.round((Number(v) || 0) * 100) / 100);

/** The key an "Other items" row is matched by: its name, trimmed, lower case. */
export const itemKey = (name) => String(name || '').trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 60);

/** A clean commission rule (missing or bad numbers become 0). */
export function cleanRule(rule) {
    const r = rule && typeof rule === 'object' ? rule : {};
    const type = RULE_TYPES.includes(r.type) ? r.type : 'none';
    const out = { type, drill: rate(r.drill), casing7: rate(r.casing7), casing10: rate(r.casing10), fixed: money(r.fixed) };
    // Per ft + an extra ₹ for this bore. Kept off the rule when 0, so old rules stay exactly as saved.
    // Kept under None too (v2.52): a bill starts on None and Per ft brings his last rates back.
    if ((type === 'perft' || type === 'none') && money(r.extra) > 0) out.extra = money(r.extra);
    // Other items (v2.52, owner): his ₹ per item, keyed by the item's name in lower case.
    // An item with a qty (MS pipe 20 ft) gets rate × qty; one without (Transport) gets the ₹ once.
    const items = {};
    if (r.items && typeof r.items === 'object') {
        for (const [k, v] of Object.entries(r.items).slice(0, 30)) {
            const key = itemKey(k);
            if (key && rate(v) > 0) items[key] = rate(v);
        }
    }
    if (Object.keys(items).length) out.items = items;
    return out;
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
    if (r.extra > 0) parts.push({ key: 'extra', label: 'Extra for this bore', ft: 0, rate: 0, amount: r.extra });
    for (const it of normalizeExtraItems(b.extraItems)) {
        const k = itemKey(it.name);
        const ir = r.items?.[k] || 0;
        if (!(ir > 0)) continue;
        parts.push({ key: `item:${k}`, label: it.name, ft: it.qty, unit: it.unit, rate: ir, item: true, amount: Math.round(it.qty > 0 ? it.qty * ir : ir) });
    }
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
    if (r.extra > 0) bits.push(`+ ${fmt(r.extra)} extra`);
    return bits.length ? bits.join(' · ') : 'No commission';
}

/** The agent block saved on a bill. Returns null for a direct bill. */
export function bookingForBill(booking, bill) {
    if (!booking || !booking.agentId) return null;
    const mode = MODES.includes(booking.mode) ? booking.mode : 'customer';
    const rule = cleanRule(booking.rule);
    const owed = mode === 'agentFull' && booking.owed === true;
    const commission = mode === 'agentFull' && !owed ? 0 : commissionFor(rule, bill).amount;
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
    if (owed) out.owed = true;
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
        // We owe the commission on 'customer' bills and on 'agentFull' bills saved with owed (an
        // older agentFull bill has commission 0, so it adds nothing).
        const ours = r.mode === 'customer' || r.mode === 'agentFull' ? r.commission : 0;
        earned += ours;
        if (r.mode === 'agentNet') kept += r.commission;
        if (r.mode !== 'customer') heOwes += r.due;
        lines.push({ date: billDay(r.bill), kind: 'bill', amount: ours, bill: r.bill, mode: r.mode, commission: r.commission, due: r.due });
    }
    let paid = 0;
    let advance = 0;
    let back = 0;
    for (const e of Array.isArray(agent?.payments) ? agent.payments : []) {
        // "He gave money back" (v2.37) is stored as a NEGATIVE amount with back: true, so an older
        // app (which drops amounts below 0) never counts it the wrong way round.
        const raw = Math.round(Number(e?.amount) || 0);
        if (e?.back || raw < 0) {
            const amt = Math.abs(raw);
            if (!amt) continue;
            back += amt;
            lines.push({ date: String(e.date || '').slice(0, 10), kind: 'back', amount: amt, entry: e });
            continue;
        }
        const amt = money(raw);
        if (!amt) continue;
        if (e.kind === 'advance') advance += amt; else paid += amt;
        lines.push({ date: String(e.date || '').slice(0, 10), kind: e.kind === 'advance' ? 'advance' : 'paid', amount: -amt, entry: e });
    }
    const given = paid + advance - back;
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
        back,
        heOwes,
        // One number for the owner (Option A, 4 Dec 2026): > 0 = he has to give you, < 0 = you have to give him.
        net: heOwes + given - earned,
        collectBills: rows.filter((r) => r.mode !== 'customer' && r.due > 0),
        lines
    };
}

/** "You gave him ₹X": how much clears his commission due and how much is extra (advance). */
export function gaveSplit(ledger, amount) {
    const amt = money(amount);
    const due = Math.max(0, money(ledger?.earned) - Math.round(Number(ledger?.given) || 0));
    const toCommission = Math.min(amt, due);
    return { amount: amt, due, toCommission, extra: amt - toCommission };
}

/**
 * "You got ₹X from him": which bills it goes on. With a bill picked, only that bill (up to its due).
 * Without, his unsettled "he collects" bills, oldest first. What is left over is money he gave
 * back (advance back / extra), kept on his account.
 * bills: [{ bill, due }]. Returns { parts: [{ bill, amount }], back, overBill }.
 */
export function gotSplit(ledger, amount, pick = null) {
    let left = money(amount);
    const parts = [];
    if (pick) {
        const due = money(pick.due);
        const put = Math.min(left, due);
        if (put > 0) parts.push({ bill: pick.bill, amount: put });
        return { parts, back: 0, overBill: Math.max(0, left - put) };
    }
    const oldest = [...(ledger?.collectBills || [])].sort((a, b) => billDay(a.bill).localeCompare(billDay(b.bill)));
    for (const r of oldest) {
        if (left <= 0) break;
        const put = Math.min(left, money(r.due));
        if (put > 0) { parts.push({ bill: r.bill, amount: put }); left -= put; }
    }
    return { parts, back: left, overBill: 0 };
}

/**
 * What this agent was given on his latest bill (newest bill date, then last saved): { mode, rule,
 * owed } or null. New Bill starts from it, so his last choice and commission come back.
 */
export function lastBooking(agentId, bills) {
    const id = String(agentId ?? '');
    let best = null;
    let key = '';
    for (const b of bills || []) {
        if (!b?.agent || String(b.agent.id) !== id) continue;
        const k = `${billDay(b)}|${String(b.updatedAt || b.createdAt || '')}`;
        if (!best || k > key) { best = b; key = k; }
    }
    if (!best) return null;
    const mode = MODES.includes(best.agent.mode) ? best.agent.mode : 'customer';
    return { mode, rule: cleanRule(best.agent.rule), owed: mode === 'agentFull' && best.agent.owed === true, date: billDay(best) };
}

const norm = (v) => String(v ?? '').toLowerCase();
/** Saved final bills matching name / place / bill number / mobile (every word must match), newest first. */
export function searchBills(bills, query, limit = 8) {
    const words = norm(query).trim().split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    return (bills || [])
        .filter((b) => b && isInvoice(b))
        .filter((b) => {
            const hay = [b.billNo, `#${b.billNo || ''}`, b.custName, b.custLocation, b.snapshot?.custLocation, b.custPhone, String(b.custPhone || '').replace(/\D/g, '').slice(-10)].map(norm).join(' ');
            return words.every((w) => hay.includes(w.replace(/^#/, '')) || hay.includes(w));
        })
        .sort((a, b) => billDay(b).localeCompare(billDay(a)))
        .slice(0, limit)
        .map((b) => ({ bill: b, due: dueOf(b) }));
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
        else tail = `${r.commission > 0 ? `commission ${fmt(r.commission)}, ` : ''}${r.due > 0 ? `due ${fmt(r.due)}` : 'settled'}`;
        L.push(`${billDay(b)} · #${b.billNo || ''} · ${who}${ft ? ` · ${ft} ft` : ''} · ${tail}`);
    }
    L.push('');
    if (ledger.earned) L.push(`Your commission: ${fmt(ledger.earned)}`);
    if (ledger.given + (ledger.back || 0)) L.push(`We gave you: ${fmt(ledger.given + (ledger.back || 0))}`);
    if (ledger.back) L.push(`You gave back: ${fmt(ledger.back)}`);
    if (ledger.heOwes) L.push(`Bills you collect, still due: ${fmt(ledger.heOwes)}`);
    const net = Number.isFinite(ledger.net) ? ledger.net : ledger.heOwes + ledger.advance - ledger.weOwe;
    if (net > 0) L.push(`*You have to give us: ${fmt(net)}*`);
    else if (net < 0) L.push(`*We have to give you: ${fmt(-net)}*`);
    else L.push('*All settled*');
    return L.join('\n');
}

/**
 * Agents for the picker (v2.51.1, owner): the 3 used most recently first, then the rest by how many
 * bills they brought (most first), then by name. Returns { recent, rest }.
 */
export function agentOrder(agents, bills, recentCount = 3) {
    const use = new Map();
    for (const b of bills || []) {
        if (!b?.agent?.id) continue;
        const id = String(b.agent.id);
        const k = `${billDay(b)}|${String(b.updatedAt || b.createdAt || '')}`;
        const u = use.get(id) || { n: 0, last: '' };
        u.n += 1;
        if (k > u.last) u.last = k;
        use.set(id, u);
    }
    const info = (a) => use.get(String(a.id)) || { n: 0, last: '' };
    const byName = (a, b) => String(a.name || '').localeCompare(String(b.name || ''));
    const list = [...(agents || [])];
    const recent = list.filter((a) => info(a).n > 0).sort((a, b) => info(b).last.localeCompare(info(a).last)).slice(0, recentCount);
    const ids = new Set(recent.map((a) => a.id));
    const rest = list.filter((a) => !ids.has(a.id)).sort((a, b) => info(b).n - info(a).n || byName(a, b));
    return { recent, rest };
}
