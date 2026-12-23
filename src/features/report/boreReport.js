// Work report that reads like a bill (owner pick 20 Dec 2026, canvas "Work details" R1 + R2: both,
// owner only). Pure: bills, staff, tools in, figures out. The papers are drawn in boreReportUI.js.
//
//   boreReportData   one bore: bill no, customer, depth, pipes, bill amount (paid / balance today),
//                    then the job: hour meter, diesel, bit, hammer, team, water, note, what needs care
//   monthReportData  one rig, one month: every bore in a row (date, bill no, customer, type, depth,
//                    pipes, amount, balance, hrs, ft/hr, operator) with totals, pipes used,
//                    operators, compressor & diesel, bits & hammers
//
// Nothing here is saved and nothing on a saved bill changes: amounts come from the bill's own
// snapshot, money received from its payments (the same rule as Home and Reports).
import { boreCount, savedBores } from '../../core/bores.js';
import { isHired } from '../../core/hired.js';
import { isInvoice, billDay, totalOf, dueOf, paidOf } from './reportMath.js';
import { boreSpeed, newDrillFeet, toolUsage, lastMm } from '../work/workMath.js';
import { feetBefore } from '../tools/toolLife.js';

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const r1 = (v) => Math.round(v * 10) / 10;
/** About how many rupees this diesel cost, at the price paid last (null = not known). */
const rupees = (litres, ctx) => (num(ctx.dieselRupees) > 0 && litres > 0 ? Math.round(litres * num(ctx.dieselRupees)) : null);
const live = (b) => b && !b.deleted && !b.isSample && !b.sample;
const nameOf = (list, id) => (list || []).find((x) => x && x.id === id) || null;

/** Whole pipes in a length (20 ft each unless the owner changed it); one decimal when not whole. */
export const pipesIn = (ft, pipeFt = 20) => (ft > 0 && pipeFt > 0 ? r1(ft / pipeFt) : 0);

/** Short tool name for a paper: bit = its ID; hammer = size + brand (+ No.). */
export function toolShort(t) {
    if (!t) return '';
    if (t.tool === 'bit') return String(t.code || '').trim() || `${t.size || '6.5'}″ bit`;
    return [`${t.size || '6.5'}″`, String(t.brand || '').trim() || 'Hammer', t.code ? `No. ${t.code}` : ''].filter(Boolean).join(' ');
}

/** The bill's money lines, as on the bill itself (same order as the saved bill paper). */
export function billLines(snap, { c1 = '7″ casing pipe', c2 = '10″ casing pipe', c7Name = null, extraLabel = null } = {}) {
    const s = snap || {};
    const lines = [];
    const slabs = Array.isArray(s.slabDetails) ? s.slabDetails : [];
    for (const x of slabs) {
        const range = String(x.range || '').replace(/\s*\(Flush\)/i, '').replace(/^0+(?=\d)/, '').replace(/\s*ft$/i, '');
        lines.push({ label: `${x.slabIndex === -1 ? 'Flushing' : 'Drilling'} ${range}`.trim(), qty: `${num(x.depth)} ft`, rate: num(x.rate), amount: Math.round(num(x.cost)) });
    }
    if (!slabs.length && num(s.drillingCost) > 0) lines.push({ label: 'Drilling', qty: `${num(s.totalDepth)} ft`, rate: null, amount: Math.round(num(s.drillingCost)) });
    if (num(s.pvc7Length) > 0) lines.push({ label: c7Name || c1, qty: `${num(s.pvc7Length)} ft`, rate: num(s.pvc7Rate), amount: Math.round(num(s.pvc7Cost)) });
    if (num(s.pvc10Length) > 0) lines.push({ label: c2, qty: `${num(s.pvc10Length)} ft`, rate: num(s.pvc10Rate), amount: Math.round(num(s.pvc10Cost)) });
    for (const it of s.extraItems || []) if (num(it?.amount) > 0) lines.push({ label: extraLabel ? extraLabel(it) : (it.name || 'Other item'), qty: '', rate: null, amount: Math.round(num(it.amount)) });
    if (num(s.boreBataCost) > 0) lines.push({ label: 'Bore bata', qty: savedBores(s).length ? `${savedBores(s).length} bores` : '', rate: null, amount: Math.round(num(s.boreBataCost)) });
    if (num(s.collarCapCost) > 0) lines.push({ label: 'Collar / cap / welding', qty: '', rate: null, amount: Math.round(num(s.collarCapCost)) });
    if (num(s.transportSurveyCost) > 0) lines.push({ label: 'Transport / survey', qty: '', rate: null, amount: Math.round(num(s.transportSurveyCost)) });
    if (num(s.customExtraAmount) > 0) lines.push({ label: s.customExtraLabel || 'Extra charges', qty: '', rate: null, amount: Math.round(num(s.customExtraAmount)) });
    const less = [];
    if (num(s.discountAmount) > 0) less.push({ label: 'Discount', amount: -Math.round(num(s.discountAmount)) });
    if (s.gstEnabled && num(s.gstAmount) > 0) less.push({ label: `GST (${s.gstPercentage ?? 18}%)`, amount: Math.round(num(s.gstAmount)) });
    if (num(s.paymentDiscount) > 0) less.push({ label: 'Discount on payment', amount: -Math.round(num(s.paymentDiscount)) });
    return { lines, less };
}

/** Pipes on a bill: [{ key: 'c1'|'c2', label, ft, pipes, noPipe }] ("drilling only" 7″ keeps no pipe). */
export function billPipes(snap, { c1 = '7″ casing', c2 = '10″ pipe', pipeFt = 20 } = {}) {
    const s = snap || {};
    const out = [];
    const ft7 = num(s.pvc7Length);
    const ft10 = num(s.pvc10Length);
    if (ft7 > 0) { const noPipe = s.pvc7Mode === 'drill'; out.push({ key: 'c1', label: c1, ft: ft7, pipes: noPipe ? 0 : pipesIn(ft7, pipeFt), noPipe }); }
    if (ft10 > 0) out.push({ key: 'c2', label: c2, ft: ft10, pipes: pipesIn(ft10, pipeFt), noPipe: false });
    return out;
}

/** The bore itself: New bore / Re-bore, size, depth, old depth and new feet. */
export function boreOf(snap) {
    const s = snap || {};
    const repair = s.drillingType === 'repair';
    return {
        repair,
        type: repair ? 'Re-bore' : 'New bore',
        dia: String(s.boreDia || '6.5"').replace(/"/g, '″'),
        depth: Math.round(num(s.totalDepth)),
        oldDepth: repair ? Math.round(num(s.oldBoreDepth)) : 0,
        newFt: newDrillFeet(s)
    };
}

/**
 * One bore. ctx:
 *   workers, tools           lists (removed people / tools show as "(removed)")
 *   usage                    toolUsage of all bills (a tool's life)
 *   limits                   toolsMath.toolLimits(brand)
 *   avg                      the rig's usual ft/hr (workMath.avgSpeed) or null
 *   dieselPerHr              litres per hour of the rig's compressor
 *   compAlerts               [{ text }] the compressor's services due now
 *   names                    { c1, c2, c7Name, extraLabel } bill wording
 *   pipeFt                   feet in one pipe
 *   agentName                when the bill was booked through an agent
 */
export function boreReportData(bill, ctx = {}) {
    const s = bill?.snapshot || {};
    const w = bill?.work || null;
    const workers = ctx.workers || [];
    const tools = ctx.tools || [];
    const usage = ctx.usage || {};
    const limits = ctx.limits || { bitWarnMm: 160, hammerWarnFt: { '6.5': 10000 } };
    const names = ctx.names || {};
    const bore = boreOf(s);
    const sp = w ? boreSpeed(w, s) : { hours: null, newFt: bore.newFt, perHr: null };
    const dph = num(ctx.dieselPerHr) > 0 ? num(ctx.dieselPerHr) : 62;
    const pays = (Array.isArray(bill?.payments) ? bill.payments : []).filter((p) => p && num(p.amount) > 0);
    const total = totalOf(bill);
    const paid = Math.round(paidOf(bill));
    const due = dueOf(bill);

    // Job: bits in order, hammers, the OB hammer when there was one.
    const bits = (w?.bits || []).filter((b) => b && b.toolId).map((b, i, all) => {
        const t = nameOf(tools, b.toolId);
        const from = i === 0 ? (bore.repair ? bore.oldDepth : num(w.obFeet)) : num(b.atFt);
        const to = all[i + 1] ? num(all[i + 1].atFt) : bore.depth;
        const now = t ? lastMm(t, usage) : null;
        return {
            name: t ? toolShort(t) : 'Bit (removed)',
            mm: b.mm ?? null,
            from, ft: Math.max(0, Math.round(to - from)),
            lifeFt: usage[b.toolId]?.feet || 0,
            warn: b.mm !== null && b.mm !== undefined && b.mm <= limits.bitWarnMm ? `${b.mm} mm · at your warning size (${limits.bitWarnMm} mm)` : null,
            nowMm: now
        };
    });
    const hammerIds = [w?.hammerId, w?.hammer2Id].filter(Boolean);
    const hammers = hammerIds.map((id, i) => {
        const t = nameOf(tools, id);
        const max = t ? (limits.hammerWarnFt?.[t.size || '6.5'] || limits.hammerWarnFt?.['6.5'] || 10000) : 10000;
        const life = usage[id]?.feet || 0;
        const start = bore.repair ? bore.oldDepth : num(w?.obFeet);
        const change = w?.hammer2Id && num(w.hammerChangeFt) > start ? num(w.hammerChangeFt) : bore.depth;
        const ft = i === 0 ? change - start : bore.depth - change;
        return { name: t ? toolShort(t) : 'Hammer (removed)', ft: Math.max(0, Math.round(ft)), lifeFt: life, max, warn: life >= max ? `${life.toLocaleString('en-IN')} ft · past ${max.toLocaleString('en-IN')} ft` : null };
    });
    if (w?.obHammerId && num(w.obFeet) > 0 && !bore.repair) {
        const t = nameOf(tools, w.obHammerId);
        hammers.unshift({ name: `${t ? toolShort(t) : 'Hammer'} (casing)`, ft: Math.round(num(w.obFeet)), lifeFt: usage[w.obHammerId]?.feet || 0, max: 0, warn: null });
    }
    const team = [w?.operatorId, w?.operator2Id, ...(w?.helperIds || [])].filter(Boolean)
        .filter((id, i, a) => a.indexOf(id) === i)
        .map((id) => { const p = nameOf(workers, id); return { name: p ? String(p.name || '').trim() || 'Worker' : '(removed)', op: id === w.operatorId || id === w.operator2Id }; });

    const attention = [];
    for (const a of ctx.compAlerts || []) attention.push(`Compressor · ${a.text}`);
    for (const b of bits) if (b.warn) attention.push(`Bit ${b.name} · ${b.warn}`);
    for (const h of hammers) if (h.warn) attention.push(`Hammer ${h.name} · ${h.warn}`);
    if (due > 0) attention.push(`Balance ₹${due.toLocaleString('en-IN')} to collect · ${bill.custName || 'Customer'}`);

    const bl = billLines(s, names);
    return {
        billNo: String(bill?.billNo || ''),
        final: isInvoice(bill),
        day: billDay(bill),
        cust: { name: String(bill?.custName || '').trim(), phone: String(bill?.custPhone || '').trim(), site: String(bill?.custLocation || '').trim() },
        booked: ctx.agentName || bill?.agent?.name || '',
        bore,
        pipes: billPipes(s, { c1: names.c1Short ? `${names.c1Short} casing` : '7″ casing', c2: names.c2Short ? `${names.c2Short} pipe` : '10″ pipe', pipeFt: ctx.pipeFt || 20 }),
        lines: bl.lines,
        less: bl.less,
        subtotal: Math.round(num(s.grossSubtotal)),
        total, paid, due,
        payments: pays.map((p) => ({ date: String(p.date || '').slice(0, 10), amount: Math.round(num(p.amount)), mode: String(p.mode || '').trim() })),
        hasWork: !!w,
        hours: sp.hours,
        perHr: sp.perHr,
        newFt: sp.newFt,
        avg: ctx.avg ?? null,
        meter: w && w.compEnd !== null && w.compEnd !== undefined ? { start: w.compStart ?? null, end: w.compEnd } : null,
        diesel: sp.hours !== null && sp.hours > 0 ? { perHr: dph, litres: Math.round(sp.hours * dph), amount: rupees(Math.round(sp.hours * dph), ctx) } : null,
        bits, hammers, team,
        water: w && num(w.waterIn) > 0 ? num(w.waterIn) : null,
        note: String(w?.note || '').trim(),
        attention
    };
}

/** Bills of one rig in one month ('YYYY-MM'): final, not deleted, oldest first. */
export function monthBills(bills, month, { rigId = null, rigOf = (b) => b.rigId || null } = {}) {
    return (bills || []).filter((b) => live(b) && isInvoice(b) && !isHired(b) && billDay(b).startsWith(month) && (rigId === null || rigOf(b) === rigId))
        .sort((a, b) => billDay(a).localeCompare(billDay(b)) || String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
}

/**
 * One rig, one month. ctx: { workers, tools, usage, limits, dieselPerHr, compAlerts, pipeFt, names, rigId, rigOf }.
 * bills = every bill (the month and rig are picked here).
 */
export function monthReportData(bills, month, ctx = {}) {
    const list = monthBills(bills, month, { rigId: ctx.rigId ?? null, rigOf: ctx.rigOf });
    const workers = ctx.workers || [];
    const tools = ctx.tools || [];
    const pipeFt = ctx.pipeFt || 20;
    const dph = num(ctx.dieselPerHr) > 0 ? num(ctx.dieselPerHr) : 62;
    const limits = ctx.limits || { bitWarnMm: 160, hammerWarnFt: { '6.5': 10000 } };
    const ops = new Map();
    const t = { bores: 0, depth: 0, newFt: 0, p7: 0, p10: 0, p7Amt: 0, p10Amt: 0, p7Pipes: 0, p10Pipes: 0, billed: 0, collected: 0, due: 0, hours: 0, timedFt: 0, withWork: 0 };
    let meterFrom = null;
    let meterTo = null;
    const rows = list.map((b) => {
        const s = b.snapshot || {};
        const bore = boreOf(s);
        const sp = b.work ? boreSpeed(b.work, s) : { hours: null, perHr: null, newFt: bore.newFt };
        const p7 = num(s.pvc7Length);
        const p10 = num(s.pvc10Length);
        const total = totalOf(b);
        const due = dueOf(b);
        const op = b.work?.operatorId ? nameOf(workers, b.work.operatorId) : null;
        t.bores += boreCount(s); t.depth += bore.depth; t.newFt += bore.newFt;
        t.p7 += p7; t.p10 += p10;
        t.p7Amt += Math.round(num(s.pvc7Cost)); t.p10Amt += Math.round(num(s.pvc10Cost));
        if (s.pvc7Mode !== 'drill') t.p7Pipes += p7;
        t.p10Pipes += p10;
        t.billed += total; t.collected += Math.min(total, Math.round(paidOf(b))); t.due += due;
        if (b.work) t.withWork += 1;
        if (sp.hours !== null && sp.hours > 0) { t.hours += sp.hours; t.timedFt += sp.newFt; }
        if (b.work && b.work.compEnd !== null && b.work.compEnd !== undefined) {
            const st = b.work.compStart ?? b.work.compEnd;
            if (meterFrom === null || st < meterFrom) meterFrom = Number(st);
            if (meterTo === null || b.work.compEnd > meterTo) meterTo = Number(b.work.compEnd);
        }
        for (const id of [b.work?.operatorId, b.work?.operator2Id].filter(Boolean)) {
            if (!ops.has(id)) { const p = nameOf(workers, id); ops.set(id, { name: p ? String(p.name || '').trim() || 'Worker' : '(removed)', bores: 0, feet: 0, hours: 0, timedFt: 0, days: new Set() }); }
            const o = ops.get(id);
            o.bores += boreCount(s); o.feet += bore.newFt; o.days.add(billDay(b));
            if (sp.hours > 0) { o.hours += sp.hours; o.timedFt += sp.newFt; }
        }
        return {
            id: b.id, day: billDay(b), billNo: String(b.billNo || ''), cust: String(b.custName || '').trim() || 'Customer',
            type: bore.repair ? 'Re-bore' : 'New', depth: bore.depth, oldDepth: bore.oldDepth,
            p7, p10, total, due, hours: sp.hours, perHr: sp.perHr, operator: op ? String(op.name || '').trim() : (b.work?.operatorId ? '(removed)' : ''),
            noWork: !b.work
        };
    });
    t.hours = r1(t.hours);
    const perHr = t.hours > 0 ? Math.round(t.timedFt / t.hours) : null;
    const timed = rows.filter((r) => r.hours > 0).length;

    // Bits & hammers used this month: feet this month and in their life.
    const inMonth = toolUsage(list);
    const life = ctx.usage || toolUsage(bills);
    const used = Object.entries(inMonth).map(([id, u]) => {
        const tool = nameOf(tools, id);
        const lifeFt = (life[id]?.feet || u.feet) + feetBefore(tool);
        let warn = null;
        let state = '';
        if (tool?.tool === 'bit') {
            const mm = lastMm(tool, life);
            state = mm !== null ? `${mm} mm now` : '';
            if (mm !== null && mm <= limits.bitWarnMm) warn = `at ${limits.bitWarnMm} mm`;
        } else if (tool) {
            const max = limits.hammerWarnFt?.[tool.size || '6.5'] || limits.hammerWarnFt?.['6.5'] || 10000;
            state = `${lifeFt.toLocaleString('en-IN')} / ${max.toLocaleString('en-IN')} ft`;
            if (lifeFt >= max) warn = `past ${max.toLocaleString('en-IN')} ft`;
        }
        return { id, kind: tool?.tool || 'bit', name: tool ? toolShort(tool) : 'Removed tool', monthFt: u.feet, bores: u.bores, lifeFt, state, warn };
    }).sort((a, b) => (a.kind === b.kind ? b.monthFt - a.monthFt : a.kind === 'bit' ? -1 : 1));

    const names = ctx.names || {};
    const pipes = [];
    if (t.p7 > 0) pipes.push({ label: names.c1Short ? `${names.c1Short} casing` : '7″ casing', ft: t.p7, pipes: pipesIn(t.p7Pipes, pipeFt), amount: t.p7Amt });
    if (t.p10 > 0) pipes.push({ label: names.c2Short ? `${names.c2Short} pipe` : '10″ pipe', ft: t.p10, pipes: pipesIn(t.p10Pipes, pipeFt), amount: t.p10Amt });

    return {
        month,
        rows,
        totals: { ...t, perHr, missing: list.length - t.withWork },
        pipes,
        operators: [...ops.values()].map((o) => ({ name: o.name, bores: o.bores, feet: o.feet, perHr: o.hours > 0 ? Math.round(o.timedFt / o.hours) : null, days: o.days.size }))
            .sort((a, b) => b.feet - a.feet || a.name.localeCompare(b.name)),
        compressor: {
            from: meterFrom, to: meterTo, hours: t.hours,
            perBore: timed ? r1(t.hours / timed) : null,
            perHr: dph,
            litres: t.hours > 0 ? Math.round(t.hours * dph) : 0,
            amount: t.hours > 0 ? rupees(Math.round(t.hours * dph), ctx) : null,
            alerts: (ctx.compAlerts || []).map((a) => a.text)
        },
        tools: used
    };
}

/** "December 2026" for 'YYYY-MM'. */
export function monthTitle(month) {
    const [y, m] = String(month).split('-').map(Number);
    const names = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    return y && m ? `${names[m - 1]} ${y}` : '';
}

/** 'YYYY-MM' moved by n months. */
export function addMonth(month, n) {
    const [y, m] = String(month).split('-').map(Number);
    const d = new Date(Date.UTC(y, m - 1 + n, 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

/** WhatsApp text of one bore (to a partner / to oneself). */
export function boreWhatsApp(d, { company = '', inr = (v) => `₹${Math.round(v).toLocaleString('en-IN')}`, n1 = (v) => String(r1(v)) } = {}) {
    const lines = [`🛠️ *WORK REPORT* · Bill #${d.billNo}`, company ? company : '', `${d.cust.name || 'Customer'}${d.cust.site ? ` · ${d.cust.site}` : ''}`, ''];
    lines.push(`• ${d.bore.type} ${d.bore.dia} · *${d.bore.depth} ft*${d.bore.repair ? ` (old ${d.bore.oldDepth} ft)` : ''}`);
    for (const p of d.pipes) lines.push(`• ${p.label}: ${p.ft} ft${p.noPipe ? ' (no pipe)' : p.pipes ? ` · ${p.pipes} pipe${p.pipes === 1 ? '' : 's'}` : ''}`);
    lines.push(`• Bill amount: *${inr(d.total)}* · paid ${inr(d.paid)}${d.due > 0 ? ` · balance *${inr(d.due)}*` : ' · fully paid'}`);
    if (d.hours !== null) lines.push(`• Hour meter ${n1(d.meter?.start ?? d.meter?.end)} → ${n1(d.meter?.end)} · *${n1(d.hours)} hrs* · ${d.perHr} ft/hr`);
    if (d.diesel) lines.push(`• Diesel ≈ ${d.diesel.litres} L (${d.diesel.perHr} L/hr)${d.diesel.amount ? ` · ≈ ₹${d.diesel.amount.toLocaleString('en-IN')}` : ''}`);
    for (const b of d.bits) lines.push(`• Bit ${b.name}${b.mm ? ` · ${b.mm} mm` : ''} · ${b.ft} ft`);
    for (const h of d.hammers) lines.push(`• Hammer ${h.name} · ${h.ft} ft`);
    if (d.team.length) lines.push(`• Team: ${d.team.map((x) => x.name + (x.op ? ' (operator)' : '')).join(', ')}`);
    if (d.note) lines.push(`• Note: ${d.note}`);
    if (d.attention.length) { lines.push('', '⚠️ *Needs attention*'); for (const a of d.attention) lines.push(`• ${a}`); }
    return lines.filter((x, i) => x !== '' || i > 2).join('\n').replace(/\n{3,}/g, '\n\n');
}

/** WhatsApp text of a month. */
export function monthWhatsApp(d, { company = '', rigName = '', inr = (v) => `₹${Math.round(v).toLocaleString('en-IN')}` } = {}) {
    const t = d.totals;
    const lines = [`🛠️ *WORK REPORT* · ${monthTitle(d.month)}`, [company, rigName].filter(Boolean).join(' · '), ''];
    lines.push(`• Bores: *${t.bores}* · ${t.newFt.toLocaleString('en-IN')} ft drilled`);
    lines.push(`• Billed: *${inr(t.billed)}* · collected ${inr(t.collected)}`);
    if (t.due > 0) lines.push(`• To collect: *${inr(t.due)}*`);
    if (t.hours > 0) lines.push(`• Compressor: ${t.hours} hrs${t.perHr ? ` · ${t.perHr} ft/hr` : ''} · diesel ≈ ${d.compressor.litres.toLocaleString('en-IN')} L${d.compressor.amount ? ` (≈ ₹${d.compressor.amount.toLocaleString('en-IN')})` : ''}`);
    for (const p of d.pipes) lines.push(`• ${p.label}: ${p.ft} ft · ${p.pipes} pipes · ${inr(p.amount)}`);
    for (const o of d.operators) lines.push(`• ${o.name}: ${o.bores} bore${o.bores === 1 ? '' : 's'}, ${o.feet.toLocaleString('en-IN')} ft${o.perHr ? `, ${o.perHr} ft/hr` : ''}`);
    if (t.missing) lines.push(`• ${t.missing} bill${t.missing === 1 ? '' : 's'} without work details`);
    return lines.filter((x, i) => x !== '' || i > 1).join('\n');
}
