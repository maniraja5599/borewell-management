// "Buy the same again" on Add purchase (owner's pick A, 1 Jan 2027): the last different things that were bought, each
// opens its page filled in (count, price, shop). Maths only. Nothing is saved before Save is tapped.
//   buyAgain({ stock, tools, cash, names, limit }) → [{ tab, art, text, sub, dealer, draft, size? }], newest first
import { KINDS, isKind, TOOL_KINDS } from '../tools/toolsMath.js';
import { isFive, pipesOf } from './pipe5.js';

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const inr = (n) => `₹${Math.round(num(n)).toLocaleString('en-IN')}`;
const line = (...x) => x.filter(Boolean).join(', ');
const shop = (v) => String(v || '').replace(/\s+/g, ' ').trim();
const plural = (n, one) => `${n.toLocaleString('en-IN')} ${one}${n === 1 ? '' : 's'}`;

export function buyAgain({ stock = [], tools = [], cash = [], names = {}, kinds = null, limit = 3, rigId = null } = {}) {
    const out = [];
    // Several rigs: what this rig bought; only when it bought nothing yet, what the others did.
    if (rigId) { const mine = (l) => (l || []).filter((e) => e?.rigId === rigId); const own = buyAgain({ stock: mine(stock), tools: mine(tools), cash: mine(cash), names, kinds, limit }); if (own.length) return own; }
    const add = (day, at, key, row) => { if (!kinds || kinds.includes(row.tab)) out.push({ day: String(day || ''), at: String(at || ''), key: `${key}|${shop(row.dealer).toLowerCase()}`, ...row }); };
    const pipes = (e, size, count, cost, dealer) => count > 0 && add(e.date || e.day, e.createdAt, `pipe ${size}`, {
        tab: 'pipes', art: 'cylinder', dealer, size, text: `${names[size] || size} pipe, ${plural(count, 'pipe')}`, sub: line(dealer, cost ? `${inr(cost)} each` : ''),
        draft: { size, count, cost: cost ? String(cost) : '' }
    });
    for (const e of stock || []) {
        if (!e || e.deleted) continue;
        if (isFive(e)) { if (e.kind === 'purchase') pipes(e, 'pvc5', Math.round(pipesOf(e)), num(e.costPipe), shop(e.dealer)); continue; }
        if (e.type === 'purchase') {
            pipes(e, 'casing1', num(e.casing1Pipes), num(e.cost1), shop(e.dealer));
            pipes(e, 'casing2', num(e.casing2Pipes), num(e.cost2), shop(e.dealer));
        } else if (e.type === 'item' && e.kind === 'purchase' && num(e.qty) > 0) {
            add(e.day, e.createdAt, `item ${e.key || e.name}`, { tab: 'items', art: 'package', dealer: shop(e.dealer), text: `${e.name}, ${num(e.qty).toLocaleString('en-IN')}${e.unit === 'ft' ? ' ft' : ''}`,
                sub: line(shop(e.dealer), num(e.cost) ? `${inr(e.cost)} each` : ''), draft: { key: e.key, qty: num(e.qty), cost: num(e.cost) ? String(e.cost) : '' } });
        }
    }
    for (const t of tools || []) {
        const kind = TOOL_KINDS.find((k) => isKind(t, k));
        if (!kind || t.deleted || !(num(t.price) > 0)) continue; // no price = put in by hand, not bought
        add(t.purchasedOn, t.createdAt, `${kind} ${shop(t.brand).toLowerCase()}`, { tab: kind, art: KINDS[kind].art, dealer: shop(t.from), text: line(KINDS[kind].name, shop(t.brand)), sub: line(shop(t.from), inr(t.price)), draft: { brand: shop(t.brand), price: String(num(t.price)) } });
    }
    for (const e of cash || []) {
        if (e?.type !== 'diesel' || e.deleted || e.source === 'vehicle' || !(num(e.litres) > 0)) continue;
        add(e.date, e.createdAt, `diesel ${e.vehicleId || ''}`, { tab: 'diesel', art: 'fuel', dealer: shop(e.bunk), text: `Diesel, ${num(e.litres).toLocaleString('en-IN')} L`, sub: line(shop(e.bunk), num(e.rate) ? `₹${num(e.rate)} a litre` : ''),
            draft: { litres: e.litres, ...(num(e.rate) ? { rate: e.rate } : {}), bunk: shop(e.bunk), ...(e.vehicleId ? { vehicleId: e.vehicleId } : {}) } });
    }
    const seen = new Set();
    const later = (a, b) => (a < b ? 1 : a > b ? -1 : 0); // days as text: quick also with 10,000 entries
    return out.sort((a, b) => later(a.day, b.day) || later(a.at, b.at)).filter((r) => !seen.has(r.key) && seen.add(r.key)).slice(0, limit)
        .map(({ day, at, key, ...r }) => r);
}
