// 3 Stock (owner picked on canvas, 12 Dec 2026): Menu → Stock, per rig, in one place —
//   casing pipes 7″ / 10″ (stock entries + final bills, stockMath.js), bits & hammers (toolsUI),
//   diesel of this month (option A: only what is bought in Cash → Diesel; litres per ft drilled).
// "+ Add purchase": tabs Pipes / Bit / hammer / Diesel. Pipes: size cards, − / + count, cost per
// pipe (last price shown), shop chips, date, total + "Also add to Expenses". Bits: opens the Bits &
// hammers purchase form. Diesel: litres × rate into Cash (as Cash → Diesel does).
// Bills card when a rig's pipe is low. Who: anyone with "stock" (owner, managers their rigs).
import { STORAGE_KEYS, storage } from '../../data/storage.js';
import { can, isOwnerOrLocal, visibleRigs, getCurrentRig, lockedText, currentUser, onAccessChange } from '../../cloud/access.js';
import { billRigId, multiRig } from '../team/rigFilter.js';
import { paintIcons } from '../../ui/icon.js';
import { el, btn, input, openSheet } from '../../ui/sheet.js';
import { svg3d } from '../../ui/icons3d.js';
import { todayYmd } from '../workers/workersMath.js';
import { stockSummary, lowStock, makeStockEntry, stockSettings } from './stockMath.js';
import { readStock, openPipeStock } from './stockUI.js';
import { readTools, openTools } from '../tools/toolsUI.js';
import { toolSummary, shortDate } from '../tools/toolsMath.js';
import { openCash } from '../cash/cashUI.js';
import { makeEntry, PAID_BY, LOCAL_HOLDER, categories, bunkNames } from '../cash/cashMath.js';
import { dieselMonth, shopNames, lastPipeCost } from './stockHubMath.js';

const PIPE_CAT = { key: 'casing_pipes', label: 'Casing pipes' };
const inr = (n) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;
const readCash = () => storage.getList(STORAGE_KEYS.cash) || [];
const save = (app, key, list) => (app?.saveToStorage ? app.saveToStorage(key, list) : (storage.setList(key, list), true));
const canExpense = () => isOwnerOrLocal() || can('expenses');
const names = (app) => ({ casing1: app.getCasing1ShortName?.() || '7"', casing2: app.getCasing2ShortName?.() || '10"' });
const month = () => todayYmd().slice(0, 7);
const monthName = () => new Date().toLocaleString('en-IN', { month: 'long' });

export const canSeeStock = () => can('stock');

/** null = whole company (one rig / no cloud), else each visible rig. */
function rigList() {
    if (!multiRig()) return [{ id: null, name: '' }];
    return visibleRigs().map((r) => ({ id: r.id, name: r.name }));
}
const toolsRig = (rigId) => rigId || visibleRigs()[0]?.id || 'local';

export function stockFor(app, rigId) {
    const s = stockSummary({ entries: readStock(), bills: app.history || [], rigId, rigOf: billRigId });
    const st = stockSettings(app.brand);
    const t = toolSummary(readTools(), { rigId: toolsRig(rigId) });
    const d = dieselMonth(readCash(), app.history || [], { month: month(), rigId, rigOf: billRigId });
    return { s, st, low: lowStock(s, st.low), t, d };
}

/** Menu tile line. */
export function stockTileSub(app) {
    let low = 0;
    let c1 = null;
    for (const r of rigList()) {
        const x = stockFor(app, r.id);
        low += x.low.length;
        if (c1 === null && x.s.tracking) c1 = x.s.casing1.balance;
    }
    const n = names(app);
    if (low) return `⚠ ${low} low · pipes, bits, diesel`;
    return c1 !== null ? `${n.casing1} ${c1.toLocaleString('en-IN')} ft · bits, diesel` : 'Pipes, bits & hammers, diesel';
}

export function openStock(app, { rigId: startRig } = {}) {
    if (!can('stock')) { app?.showToast?.(lockedText('Stock')); return; }
    const rigs = rigList();
    let rigId = rigs.some((r) => r.id === startRig) ? startRig : rigs.some((r) => r.id === getCurrentRig()?.id) ? getCurrentRig().id : rigs[0].id;
    const sheet = openSheet({ title: 'Stock', ic: 'package', onClose: () => window.removeEventListener('drillrig:stock-changed', render) });

    const card = (art, title, sub, val, { warn = false, onclick } = {}) => {
        const ic = el('span', { class: 'sh-ic', 'aria-hidden': 'true' });
        ic.innerHTML = svg3d(art, 30);
        return el('button', { type: 'button', class: `sh-card${warn ? ' is-warn' : ''}`, onclick }, [
            ic,
            el('span', { class: 'sh-tx' }, [el('strong', { text: title }), el('small', { text: sub })]),
            el('b', { class: 'sh-val', text: val })
        ]);
    };

    function render() {
        const n = names(app);
        const { s, st, low, t, d } = stockFor(app, rigId);
        const rigName = rigs.find((r) => r.id === rigId)?.name;
        sheet.setSub(rigName || (s.tracking ? `Pipes counted since ${shortDate(s.since)}` : 'Pipes, bits & hammers, diesel'));
        const pipe = (key) => {
            const w = low.find((x) => x.key === key);
            const bal = s[key].balance;
            const pipes = Math.floor(Math.max(0, bal) / st.pipeFt);
            const sub = !s.tracking ? 'Tap to add opening stock'
                : w ? (w.negative ? `short by ${-bal} ft · add the purchase` : `${pipes} pipe${pipes === 1 ? '' : 's'} · low (below ${w.limit} ft)`)
                    : `${pipes} pipe${pipes === 1 ? '' : 's'} · used ${s[key].used.toLocaleString('en-IN')} ft`;
            return card('cylinder', `Casing pipes ${n[key]}`, sub, s.tracking ? `${bal.toLocaleString('en-IN')} ft` : '—', { warn: Boolean(w), onclick: () => openPipeStock(app, { rigId }) });
        };
        const inUse = t.bitsInUse + t.hammersInUse;
        const toolSub = `${t.bitsInUse} bit${t.bitsInUse === 1 ? '' : 's'} · ${t.hammersInUse} hammer${t.hammersInUse === 1 ? '' : 's'} · ${t.finished} finished`;
        const dSub = d.litres ? `${inr(d.amount)}${d.perFt !== null ? ` · ${d.perFt} L per ft drilled` : d.rate ? ` · ₹${d.rate}/L` : ''}` : 'From Cash → Diesel';
        sheet.body.replaceChildren(...[
            rigs.length > 1 ? el('div', { class: 'sh-chips', role: 'radiogroup' }, rigs.map((r) => el('button', {
                type: 'button', class: `sh-chip${r.id === rigId ? ' is-on' : ''}`, 'aria-pressed': String(r.id === rigId), text: r.name,
                onclick: () => { rigId = r.id; render(); }
            }))) : null,
            pipe('casing1'),
            pipe('casing2'),
            card('hammer', 'Bits & hammers', toolSub, `${inUse} in use`, { onclick: () => openTools(app, { rigId: toolsRig(rigId) }) }),
            card('fuel', `Diesel · ${monthName()}`, dSub, `${Math.round(d.litres).toLocaleString('en-IN')} L`, { onclick: () => (can('expenses') ? openCash(app) : null) }),
            btn('Add purchase', { kind: 'pri', ic: 'plus', cls: 'sh-add', onclick: () => openPurchase(app, { rigId }) }),
            el('p', { class: 'sh-note', text: 'Pipes go down by themselves when a final bill is saved. Quotations and "Drilling only" never count.' })
        ].filter(Boolean));
        paintIcons();
    }
    window.addEventListener('drillrig:stock-changed', render);
    render();
}

export function openPurchase(app, { rigId = null, tab: startTab = 'pipes' } = {}) {
    if (!can('stock')) { app?.showToast?.(lockedText('Stock')); return; }
    const rigName = rigList().find((r) => r.id === rigId)?.name || '';
    const sheet = openSheet({ title: 'Add purchase', sub: rigName, ic: 'shopping-cart' });
    const st = stockSettings(app.brand);
    const n = names(app);
    let tab = startTab;
    // Pipes form state
    let size = 'casing1';
    let count = 1;
    let shop = shopNames(readStock())[0] || '';
    let toExp = canExpense();
    const costIn = input('shCost', { type: 'number', inputmode: 'numeric', min: '0', step: '1', placeholder: 'e.g. 1850' });
    const shopIn = input('shShop', { type: 'text', maxlength: '60', placeholder: 'Shop name' });
    const dateIn = input('shDate', { type: 'date', value: todayYmd(), max: todayYmd() });
    const setCost = () => { costIn.value = String(lastPipeCost(readStock(), size) || st.cost[size] || ''); };
    setCost();
    // Diesel form state
    const litIn = input('shLit', { type: 'number', inputmode: 'decimal', min: '0', step: '0.5', placeholder: 'e.g. 100' });
    const lastRate = readCash().find((e) => e?.type === 'diesel' && Number(e.rate) > 0)?.rate || '';
    const rateIn = input('shRate', { type: 'number', inputmode: 'decimal', min: '0', step: '0.01', value: String(lastRate), placeholder: 'e.g. 94.50' });
    let bunk = bunkNames(readCash())[0] || '';
    let paidBy = 'cash';

    const lab = (t) => el('div', { class: 'sh-lab', text: t });
    const box = (kids) => el('div', { class: 'sh-box' }, kids);
    const chipRow = (list, cur, onPick, extraIn) => el('div', { class: 'sh-chips is-wrap' }, [
        ...list.map((x) => el('button', { type: 'button', class: `sh-chip${x === cur ? ' is-dark' : ''}`, text: x, onclick: () => onPick(x) })),
        el('button', { type: 'button', class: `sh-chip${cur && !list.includes(cur) ? ' is-dark' : ''}`, text: '+ New', onclick: () => { extraIn.hidden = false; extraIn.focus(); } })
    ]);
    const toggle = (on, text, onFlip) => el('button', { type: 'button', class: `sh-toggle${on ? ' is-on' : ''}`, 'aria-pressed': String(on), onclick: onFlip }, [el('span', { class: 'sh-sw', 'aria-hidden': 'true' }), el('span', { text })]);

    function pipesForm() {
        const s = stockSummary({ entries: readStock(), bills: app.history || [], rigId, rigOf: billRigId });
        const low = lowStock(s, st.low);
        const cost = Math.max(0, Math.round(Number(costIn.value) || 0));
        const total = cost * count;
        const after = (s.tracking ? s[size].balance : 0) + count * st.pipeFt;
        const sizeCard = (key) => {
            const w = low.find((x) => x.key === key);
            return el('button', { type: 'button', class: `sh-size${size === key ? ' is-on' : ''}`, 'aria-pressed': String(size === key), onclick: () => { size = key; setCost(); render(); } }, [
                el('span', { class: 'sh-size-top' }, [el('b', { text: n[key] }), el('span', { class: 'sh-dot', 'aria-hidden': 'true', text: size === key ? '✓' : '' })]),
                el('small', { text: s.tracking ? `${s[key].balance.toLocaleString('en-IN')} ft now${w ? ' · low' : ''}` : 'not started' })
            ]);
        };
        const shops = shopNames(readStock());
        shopIn.hidden = !shop || shops.includes(shop) ? true : false;
        if (!shopIn.hidden) shopIn.value = shop;
        shopIn.oninput = () => { shop = shopIn.value.trim(); };
        const last = lastPipeCost(readStock(), size);
        return [
            lab('SIZE'),
            el('div', { class: 'sh-sizes' }, [sizeCard('casing1'), sizeCard('casing2')]),
            lab('HOW MANY PIPES'),
            el('div', { class: 'sh-step' }, [
                el('button', { type: 'button', class: 'sh-step-b', 'aria-label': 'One less', text: '−', onclick: () => { count = Math.max(1, count - 1); render(); } }),
                el('span', { class: 'sh-step-v' }, [el('b', { text: String(count) }), el('small', { text: ` pipe${count === 1 ? '' : 's'} · ${(count * st.pipeFt).toLocaleString('en-IN')} ft` })]),
                el('button', { type: 'button', class: 'sh-step-b', 'aria-label': 'One more', text: '+', onclick: () => { count = Math.min(5000, count + 1); render(); } })
            ]),
            lab('COST PER PIPE'),
            box([el('span', { class: 'sh-rs', text: '₹' }), costIn, last ? el('small', { class: 'sh-hint', text: `last time ${inr(last)}` }) : null]),
            lab('SHOP'),
            chipRow(shops, shop, (x) => { shop = x; render(); }, shopIn),
            shopIn,
            lab('DATE'),
            box([dateIn]),
            el('div', { class: 'sh-total' }, [
                el('div', { class: 'sh-total-r' }, [el('span', { text: `${count} × ${inr(cost)}` }), el('span', { text: `Stock after: ${after.toLocaleString('en-IN')} ft` })]),
                el('div', { class: 'sh-total-m' }, [el('b', { text: 'Total' }), el('strong', { text: inr(total) })]),
                canExpense() && total > 0 ? toggle(toExp, 'Also add to Expenses (paid in cash)', () => { toExp = !toExp; render(); }) : null
            ]),
            btn('Save purchase', { kind: 'pri', ic: 'check', cls: 'sh-add', onclick: savePipes })
        ];
    }

    function savePipes() {
        const cost = Math.max(0, Math.round(Number(costIn.value) || 0));
        const res = makeStockEntry({
            type: 'purchase', date: dateIn.value,
            casing1Pipes: size === 'casing1' ? count : 0, casing2Pipes: size === 'casing2' ? count : 0,
            cost1: size === 'casing1' ? cost : 0, cost2: size === 'casing2' ? cost : 0,
            pipeFt: st.pipeFt, note: shop, rigId
        });
        if (res.error) { sheet.say(res.error); return; }
        let exp = null;
        if (toExp && canExpense() && res.entry.amount > 0) {
            const e = makeEntry({ type: 'expense', category: PIPE_CAT.key, amount: res.entry.amount, paidBy: 'cash', date: dateIn.value,
                note: `${count} × ${n[size]} pipe${shop ? ` · ${shop}` : ''}`, rigId }, { me: currentUser() || LOCAL_HOLDER, cats: [...categories(app.brand), PIPE_CAT] });
            if (e.error) { sheet.say(e.error); return; }
            exp = e.entry;
        }
        if (!save(app, STORAGE_KEYS.stock, [res.entry, ...readStock()])) return;
        if (exp) save(app, STORAGE_KEYS.cash, [exp, ...readCash()]);
        window.dispatchEvent(new CustomEvent('drillrig:stock-changed'));
        sheet.close();
        app?.showToast?.(`${count} × ${n[size]} pipe added${exp ? ` · ${inr(exp.amount)} in Expenses` : ''}`);
    }

    function dieselForm() {
        if (!can('expenses')) return [el('p', { class: 'sh-note', text: 'Diesel is entered in Expenses. Ask the owner to give you the Expenses tick.' })];
        const l = Number(litIn.value) || 0;
        const r = Number(rateIn.value) || 0;
        const bunks = bunkNames(readCash()).slice(0, 4);
        const bunkIn = input('shBunk', { type: 'text', maxlength: '60', placeholder: 'Bunk name', hidden: true });
        bunkIn.oninput = () => { bunk = bunkIn.value.trim(); };
        litIn.oninput = rateIn.oninput = () => { tot.textContent = inr(Math.round((Number(litIn.value) || 0) * (Number(rateIn.value) || 0))); };
        const tot = el('strong', { text: inr(Math.round(l * r)) });
        return [
            lab('LITRES'), box([litIn, el('small', { class: 'sh-hint', text: 'L' })]),
            lab('RATE PER LITRE'), box([el('span', { class: 'sh-rs', text: '₹' }), rateIn]),
            lab('BUNK'), chipRow(bunks, bunk, (x) => { bunk = x; render(); }, bunkIn), bunkIn,
            lab('PAID BY'), el('div', { class: 'sh-chips is-wrap' }, PAID_BY.map((p) => el('button', { type: 'button', class: `sh-chip${p.key === paidBy ? ' is-dark' : ''}`, text: p.label, onclick: () => { paidBy = p.key; render(); } }))),
            lab('DATE'), box([dateIn]),
            el('div', { class: 'sh-total' }, [el('div', { class: 'sh-total-m' }, [el('b', { text: 'Total' }), tot])]),
            btn('Save diesel', { kind: 'pri', ic: 'check', cls: 'sh-add', onclick: () => {
                const e = makeEntry({ type: 'diesel', litres: litIn.value, rate: rateIn.value, source: 'bunk', bunk, paidBy, date: dateIn.value, rigId }, { me: currentUser() || LOCAL_HOLDER });
                if (e.error) { sheet.say(e.error); return; }
                if (!save(app, STORAGE_KEYS.cash, [e.entry, ...readCash()])) return;
                window.dispatchEvent(new CustomEvent('drillrig:stock-changed'));
                sheet.close();
                app?.showToast?.(`${e.entry.litres} L diesel saved · ${inr(e.entry.amount)}`);
            } })
        ];
    }

    function render() {
        const tabs = [['pipes', 'Pipes', 'cylinder'], ['tools', 'Bit / hammer', 'hammer'], ['diesel', 'Diesel', 'fuel']];
        const tabBar = el('div', { class: 'sh-tabs', role: 'tablist' }, tabs.map(([k, t]) => el('button', {
            type: 'button', role: 'tab', class: `sh-tab${tab === k ? ' is-on' : ''}`, 'aria-selected': String(tab === k), text: t,
            onclick: () => {
                if (k === 'tools') { sheet.close(); openTools(app, { add: true, rigId: toolsRig(rigId) }); return; }
                tab = k; sheet.say(''); render();
            }
        })));
        sheet.body.replaceChildren(tabBar, ...(tab === 'diesel' ? dieselForm() : pipesForm()).filter(Boolean));
        paintIcons();
    }
    render();
}

/** Bills card when a rig's casing pipe is low (anyone who can see stock). */
export function initStockCard(app) {
    if (typeof document === 'undefined' || !app) return;
    app.openStock = (o) => openStock(app, o);
    const anchor = document.getElementById('moneyLine') || document.getElementById('emiCard') || document.getElementById('unitSetupCard');
    if (!anchor) return;
    const cardEl = el('button', { type: 'button', class: 'sh-billcard', id: 'stockLowCard', hidden: true });
    anchor.insertAdjacentElement('afterend', cardEl);
    const render = () => {
        cardEl.hidden = true;
        if (!can('stock')) return;
        const n = names(app);
        const rigs = rigList();
        for (const r of rigs) {
            const x = stockFor(app, r.id);
            const w = x.low[0];
            if (!w) continue;
            const what = `${n[w.key]} pipes ${w.negative ? `short by ${-w.balance} ft` : `low: ${w.balance} ft left`}`;
            cardEl.replaceChildren(el('span', { 'aria-hidden': 'true', text: '⚠' }), el('span', { class: 'sh-bc-tx', text: `${r.name ? `${r.name} · ` : ''}${what}` }), el('span', { class: 'sh-bc-go', text: 'Stock ›' }));
            cardEl.onclick = () => openStock(app, { rigId: r.id });
            cardEl.hidden = false;
            return;
        }
    };
    const orig = app.switchTab.bind(app);
    app.switchTab = (tabId, ...rest) => { const res = orig(tabId, ...rest); if (tabId === 'tab-history') { try { render(); } catch { /* ignore */ } } return res; };
    window.addEventListener('drillrig:stock-changed', render);
    onAccessChange(() => { try { render(); } catch { /* ignore */ } });
    render();
}
