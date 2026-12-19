// 3 Stock (owner picked on canvas, 12 Dec 2026): Menu → Stock, per rig, in one place —
//   casing pipes 7″ / 10″ (stock entries + final bills, stockMath.js), bits & hammers (toolsUI),
//   diesel of this month (option A: only what is bought in Cash → Diesel; litres per ft drilled),
//   and under it each vehicle's tank: about how much is left (dieselUI.js, Dec 2026).
// "+ Add purchase": tabs Pipes / Other items / Bit / hammer / Diesel. Pipes: size cards, − / + count, cost per
// pipe (last price shown), shop chips, date, total + "Also add to Expenses". Bits: opens the Bits &
// hammers purchase form. Diesel: litres × rate into Cash (as Cash → Diesel does).
// Bills card when a rig's pipe is low. Who: anyone with "stock" (owner, managers their rigs).
import { STORAGE_KEYS, storage } from '../../data/storage.js';
import { can, isOwnerOrLocal, visibleRigs, getCurrentRig, lockedText, currentUser, onAccessChange } from '../../cloud/access.js';
import { billRigId, multiRig } from '../team/rigFilter.js';
import { paintIcons } from '../../ui/icon.js';
import { el, btn, input, openSheet, countBox } from '../../ui/sheet.js';
import { svg3d } from '../../ui/icons3d.js';
import { todayYmd } from '../workers/workersMath.js';
import { stockSummary, lowStock, makeStockEntry, stockSettings } from './stockMath.js';
import { readStock, openPipeStock } from './stockUI.js';
import { readTools, openTools } from '../tools/toolsUI.js';
import { openBuyBill } from '../tools/buyBill.js';
import { toolFeet } from '../tools/toolLife.js';
import { toolSummary, shortDate } from '../tools/toolsMath.js';
import { makeEntry, LOCAL_HOLDER, categories } from '../cash/cashMath.js';
import { dieselEditor, cashRig, rigVehicles } from './dieselForm.js';
import { lowTanks } from './dieselUI.js';
import { tankOf } from './dieselMath.js';
import { openDieselPage } from './dieselPage.js';
import { toolsNearEnd } from '../tools/toolLifeCard.js';
import { toolLimits } from '../tools/toolsMath.js';
import { dieselMonth, shopNames, lastPipeCost, pipeReport, lastMonths } from './stockHubMath.js';
import { itemsFor, openOtherItems, addForm as itemAddForm } from './otherItemsUI.js';
import { qtyText } from './otherStockMath.js';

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
export function rigList() {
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
        try { low += itemsFor(app, r.id).low.length; } catch { /* ignore */ }
        if (c1 === null && x.s.tracking) c1 = x.s.casing1.balance;
    }
    // the same things the Bills cards warn about: bits / hammers near the end, diesel tanks low
    try { low += toolsNearEnd(readTools(), app.history || [], toolLimits(app.brand), visibleRigs()).length; } catch { /* ignore */ }
    try { low += lowTanks(app).length; } catch { /* ignore */ }
    const n = names(app);
    if (low) return `⚠ ${low} low · pipes, bits, diesel`;
    return c1 !== null ? `${n.casing1} ${c1.toLocaleString('en-IN')} ft · bits, diesel` : 'Pipes, bits & hammers, diesel';
}

export function openStock(app, { rigId: startRig } = {}) {
    if (!can('stock')) { app?.showToast?.(lockedText('Stock')); return; }
    const rigs = rigList();
    let rigId = rigs.some((r) => r.id === startRig) ? startRig : rigs.some((r) => r.id === getCurrentRig()?.id) ? getCurrentRig().id : rigs[0].id;
    const sheet = openSheet({ title: 'Stock', ic: 'stock', onClose: () => window.removeEventListener('drillrig:stock-changed', render) });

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
        // Pipes are the big number, feet small (owner, 18 Dec 2026: pipes are counted, not feet).
        const pipe = (key) => {
            const w = low.find((x) => x.key === key);
            const bal = s[key].balance;
            const pipes = Math.floor(Math.max(0, bal) / st.pipeFt);
            const ft = `${bal.toLocaleString('en-IN')} ft`;
            const sub = !s.tracking ? 'Tap to count the pipes on the rig'
                : w ? (w.negative ? `short by ${-bal} ft · add the purchase` : `low · below ${Math.ceil(w.limit / st.pipeFt)} pipes · ${ft}`)
                    : `${ft} · used ${s[key].used.toLocaleString('en-IN')} ft`;
            return card('cylinder', `Casing pipes ${n[key]}`, sub, s.tracking ? `${pipes} pipe${pipes === 1 ? '' : 's'}` : '—', { warn: Boolean(w), onclick: () => openPipeStock(app, { rigId }) });
        };
        const it = itemsFor(app, rigId);
        const itemSub = it.list.length ? it.list.slice(0, 3).map((x) => `${x.name} ${qtyText(x.balance, x.unit)}`).join(' · ') : 'End cap, MS pipe … · tap to start';
        const rep = pipeReport({ entries: readStock(), bills: app.history || [], month: month(), rigId, rigOf: billRigId, pipeFt: st.pipeFt });
        let near = [];
        try { near = toolsNearEnd(readTools(), app.history || [], toolLimits(app.brand), visibleRigs()); } catch { /* ignore */ }
        const tanks = rigVehicles(rigId).filter((v) => tankOf(v)).length;
        const dSub = [tanks ? `${tanks} tank${tanks === 1 ? '' : 's'}` : '', d.litres ? `${inr(d.amount)}` : 'none bought yet', d.perFt !== null ? `${d.perFt} L/ft` : ''].filter(Boolean).join(' · ');
        sheet.body.replaceChildren(...[
            rigs.length > 1 ? el('div', { class: 'sh-chips', role: 'radiogroup' }, rigs.map((r) => el('button', {
                type: 'button', class: `sh-chip${r.id === rigId ? ' is-on' : ''}`, 'aria-pressed': String(r.id === rigId), text: r.name,
                onclick: () => { rigId = r.id; render(); }
            }))) : null,
            pipe('casing1'),
            pipe('casing2'),
            card('package', 'Other items', it.low.length ? `${it.low.length} low · ${itemSub}` : itemSub, it.list.length ? `${it.list.length} item${it.list.length === 1 ? '' : 's'}` : '—', { warn: it.low.length > 0, onclick: () => openOtherItems(app, { rigId, rigName }) }),
            // Bits and Hammers apart (owner 19 Dec 2026): each opens its own page.
            ...['bit', 'hammer'].map((k) => {
                const tr = toolsRig(rigId);
                const mine = readTools().filter((x) => x && x.tool === k && (!tr || tr === 'local' || x.rigId === tr));
                const c = (st) => mine.filter((x) => (x.status || 'active') === st).length;
                const warnN = near.filter((x) => x.tool.tool === k && (!tr || tr === 'local' || x.tool.rigId === tr)).length;
                const sub = [warnN ? (k === 'bit' ? `${warnN} at warning size` : `${warnN} past its feet`) : null, c('dealer') ? `${c('dealer')} at dealer` : null,
                    c('godown') ? `${c('godown')} in godown` : null, c('office') ? `${c('office')} at office` : null].filter(Boolean).join(' · ') || (mine.length ? 'Tap to see each one' : `No ${k}s yet · tap to add`);
                return card(k === 'bit' ? 'drill' : 'hammer', k === 'bit' ? 'Bits' : 'Hammers', sub, `${c('active')} in use`, { warn: warnN > 0, onclick: () => openTools(app, { rigId: tr, kind: k }) });
            }),
            // Diesel opens its own page: tanks, this month, fills (owner, 18 Dec 2026)
            card('fuel', `Diesel · ${monthName()}`, dSub, `${Math.round(d.litres).toLocaleString('en-IN')} L`, { warn: lowTanks(app).some((x) => !rigId || x.v.rigId === rigId), onclick: () => openDieselPage(app, { rigId }) }),
            el('button', { type: 'button', class: 'sh-report', onclick: () => openPipeReport(app, { rigId, rigName }) }, [
                el('span', { class: 'sh-report-t', text: `📊 Pipe report · ${monthName()}` }),
                el('small', { text: rep.bought.pipes || rep.used.pipes
                    ? `Bought ${rep.bought.pipes} pipe${rep.bought.pipes === 1 ? '' : 's'} ${inr(rep.bought.amount)} · used ${rep.used.pipes}${rep.perBore !== null ? ` · ${rep.perBore} per bore` : ''}`
                    : 'Bought, used in bills, per bore, left' }),
                el('span', { class: 'sh-report-go', 'aria-hidden': 'true', text: '›' })
            ]),
            btn('Add purchase', { kind: 'pri', ic: 'plus', cls: 'sh-add', onclick: () => openPurchase(app, { rigId }) }),
            el('p', { class: 'sh-note', text: 'Pipes and other items go down by themselves when a final bill is saved. Quotations and "Drilling only" never count.' })
        ].filter(Boolean));
        paintIcons();
    }
    window.addEventListener('drillrig:stock-changed', render);
    render();
}

/** Pipe report of a month (owner, 18 Dec 2026): bought, used in bills, per bore, left now; by size. */
export function openPipeReport(app, { rigId = null, rigName = '' } = {}) {
    const months = lastMonths(todayYmd(), 4);
    let m = months[0];
    const label = (ym, long = false) => new Date(`${ym}-01T00:00:00Z`).toLocaleString('en-IN', { month: long ? 'long' : 'short', timeZone: 'UTC' });
    const sheet = openSheet({ title: 'Pipe report', ic: 'bar-chart-3', onClose: () => window.removeEventListener('drillrig:stock-changed', render) });
    function render() {
        const n = names(app);
        const st = stockSettings(app.brand);
        const r = pipeReport({ entries: readStock(), bills: app.history || [], month: m, rigId, rigOf: billRigId, pipeFt: st.pipeFt });
        sheet.setSub([label(m, true), rigName].filter(Boolean).join(' · '));
        const stat = (t, big, small = '') => el('div', { class: 'dp-stat' }, [el('small', { text: t }), el('strong', { text: big }), small ? el('small', { text: small }) : null].filter(Boolean));
        const pp = (x) => `${x.toLocaleString('en-IN')} pipe${x === 1 ? '' : 's'}`;
        sheet.body.replaceChildren(...[
            el('div', { class: 'sh-chips', role: 'radiogroup' }, months.map((ym) => el('button', {
                type: 'button', class: `sh-chip${ym === m ? ' is-on' : ''}`, 'aria-pressed': String(ym === m), text: label(ym), onclick: () => { m = ym; render(); }
            }))),
            el('div', { class: 'dp-stats is-two' }, [
                stat('Bought', pp(r.bought.pipes), inr(r.bought.amount)),
                stat('Used in bills', pp(r.used.pipes), `${r.used.bores} bore${r.used.bores === 1 ? '' : 's'}`),
                stat('Per bore', r.perBore !== null ? pp(r.perBore) : '—'),
                stat('Left now', r.left.pipes !== null ? pp(r.left.pipes) : '—', r.left.pipes !== null ? `${n.casing1}: ${r.size.casing1.left} · ${n.casing2}: ${r.size.casing2.left}` : 'pipes not counted yet')
            ]),
            el('div', { class: 'sh-lab', text: 'BY SIZE' }),
            el('div', { class: 'dp-fills' }, ['casing1', 'casing2'].map((k) => el('div', { class: 'dp-fill' }, [
                el('span', { class: 'dp-tx' }, [el('strong', { text: n[k] }), el('small', { text: `bought ${r.size[k].bought} · used ${r.size[k].used}` })]),
                el('span', { class: 'dp-amt' }, [el('b', { text: inr(r.size[k].amount) })])
            ]))),
            el('p', { class: 'sh-note', text: 'Used = casing feet on final bills ÷ pipe length. Quotations and "Drilling only" are not counted.' })
        ]);
        paintIcons();
    }
    window.addEventListener('drillrig:stock-changed', render);
    render();
}

export function openPurchase(app, { rigId = null, tab: startTab = 'pipes', vehicleId = null } = {}) {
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

    const lab = (t) => el('div', { class: 'sh-lab', text: t });
    const box = (kids) => el('div', { class: 'sh-box' }, kids);
    const chipRow = (list, cur, onPick, extraIn) => el('div', { class: 'sh-chips is-wrap' }, [
        ...list.map((x) => el('button', { type: 'button', class: `sh-chip${x === cur ? ' is-dark' : ''}`, text: x, onclick: () => onPick(x) })),
        el('button', { type: 'button', class: `sh-chip${cur && !list.includes(cur) ? ' is-dark' : ''}`, text: '+ New', onclick: () => { extraIn.hidden = false; extraIn.focus(); } })
    ]);
    const toggle = (on, text, onFlip) => el('button', { type: 'button', class: `sh-toggle${on ? ' is-on' : ''}`, 'aria-pressed': String(on), onclick: onFlip }, [el('span', { class: 'sh-sw', 'aria-hidden': 'true' }), el('span', { text })]);

    // Opening stock first (owner, 18 Dec 2026): when pipes were never counted on this rig, a
    // purchase first asks how many are on the rig now — else a purchase would start the count at 0
    // and the next bills would show a false "short by". Example: 40 on the rig + 5 bought = 45.
    const opening = { casing1: 0, casing2: 0 };
    const pipesText = (c) => `pipe${c === 1 ? '' : 's'} · ${(c * st.pipeFt).toLocaleString('en-IN')} ft`;
    function openingAsk() {
        // type the count (owner, 19 Dec 2026: 40 pipes = type 40, not 40 taps); − / + for one more or less
        const stepper = (key) => countBox(`shOpen_${key}`, {
            value: opening[key], max: 5000, after: pipesText, label: `${n[key]} pipes on the rig now`,
            lessLabel: `One less ${n[key]} pipe`, moreLabel: `One more ${n[key]} pipe`,
            onChange: (v) => { opening[key] = v; }
        }).el;
        const saveOpening = (zero) => {
            const res = makeStockEntry({ type: 'opening', date: todayYmd(), casing1Pipes: zero ? 0 : opening.casing1, casing2Pipes: zero ? 0 : opening.casing2, pipeFt: st.pipeFt, note: 'Counted before the first purchase', rigId, zeroOk: zero });
            if (res.error) { sheet.say(zero ? res.error : 'Count the pipes with + (or tap "No pipes on the rig now").'); return; }
            if (!save(app, STORAGE_KEYS.stock, [res.entry, ...readStock()])) return;
            window.dispatchEvent(new CustomEvent('drillrig:stock-changed'));
            sheet.say(zero ? 'Pipes start at 0. Now add the purchase.' : 'Opening stock saved. Now add the purchase.', true);
            render();
        };
        return [
            el('div', { class: 'sh-open' }, [
                el('strong', { text: 'First, how many pipes are on the rig now?' }),
                el('small', { text: 'Count them once. Then purchases add to it and final bills take out by themselves.' })
            ]),
            lab(`${n.casing1} PIPES ON THE RIG NOW`), stepper('casing1'),
            lab(`${n.casing2} PIPES ON THE RIG NOW`), stepper('casing2'),
            btn('Save and add the purchase ›', { kind: 'pri', cls: 'sh-add', onclick: () => saveOpening(false) }),
            btn('No pipes on the rig now (start at 0)', { cls: 'sh-add sh-zero', onclick: () => saveOpening(true) })
        ];
    }

    function pipesForm() {
        const s = stockSummary({ entries: readStock(), bills: app.history || [], rigId, rigOf: billRigId });
        if (!s.tracking) return openingAsk();
        // a purchase cannot be dated before the counting started
        dateIn.min = s.since;
        if (dateIn.value < s.since) dateIn.value = s.since;
        const low = lowStock(s, st.low);
        // the total line follows the count and the cost as they are typed (no re-render, keeps the keyboard open)
        const totR = el('span');
        const totAfter = el('span');
        const totM = el('strong');
        const totals = () => {
            const cost = Math.max(0, Math.round(Number(costIn.value) || 0));
            totR.textContent = `${count} × ${inr(cost)}`;
            totAfter.textContent = `Stock after: ${((s.tracking ? s[size].balance : 0) + count * st.pipeFt).toLocaleString('en-IN')} ft`;
            totM.textContent = inr(cost * count);
        };
        costIn.oninput = totals;
        totals();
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
            countBox('shCount', { value: count, min: 1, max: 5000, after: pipesText, label: 'How many pipes', onChange: (v) => { count = v; totals(); } }).el,
            lab('COST PER PIPE'),
            box([el('span', { class: 'sh-rs', text: '₹' }), costIn, last ? el('small', { class: 'sh-hint', text: `last time ${inr(last)}` }) : null]),
            lab('SHOP'),
            chipRow(shops, shop, (x) => { shop = x; render(); }, shopIn),
            shopIn,
            lab('DATE'),
            box([dateIn]),
            el('div', { class: 'sh-total' }, [
                el('div', { class: 'sh-total-r' }, [totR, totAfter]),
                el('div', { class: 'sh-total-m' }, [el('b', { text: 'Total' }), totM]),
                canExpense() ? toggle(toExp, 'Also add to Expenses (paid in cash)', () => { toExp = !toExp; render(); }) : null
            ]),
            btn('Save purchase', { kind: 'pri', ic: 'check', cls: 'sh-add', onclick: savePipes })
        ];
    }

    function savePipes() {
        const cost = Math.max(0, Math.round(Number(costIn.value) || 0));
        if (!cost) { sheet.say('Enter the cost per pipe.'); costIn.focus(); return; } // owner, 18 Dec 2026: no ₹0 purchases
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
                note: `${count} × ${n[size]} pipe${shop ? ` · ${shop}` : ''}`, rigId: cashRig(rigId) }, { me: currentUser() || LOCAL_HOLDER, cats: [...categories(app.brand), PIPE_CAT] });
            if (e.error) { sheet.say(e.error); return; }
            exp = e.entry;
        }
        if (!save(app, STORAGE_KEYS.stock, [res.entry, ...readStock()])) return;
        const expOk = !exp || save(app, STORAGE_KEYS.cash, [exp, ...readCash()]);
        window.dispatchEvent(new CustomEvent('drillrig:stock-changed'));
        sheet.close();
        app?.showToast?.(`${count} × ${n[size]} pipe added${!expOk ? ' · ⚠️ the expense was NOT saved (storage full): add it in Expenses' : exp ? ` · ${inr(exp.amount)} in Expenses` : ''}`);
    }

    function dieselForm() {
        if (!can('expenses')) return [el('p', { class: 'sh-note', text: 'Diesel is entered in Expenses. Ask the owner to give you the Expenses tick.' })];
        return [dieselEditor(app, {
            rigId: cashRig(rigId), vehicleId, // one rig: Stock is "the whole company", the money entry gets the rig
            say: (t) => sheet.say(t),
            onSaved: (e) => {
                sheet.close();
                app?.showToast?.(`${e.litres} L diesel saved · ${inr(e.amount)}${e.amount ? ' in Expenses' : ''}`);
            }
        })];
    }

    // Other items (End cap, MS pipe …) in Add purchase too (owner, 19 Dec 2026): the same form as
    // Stock › Other items › Add stock; after a save it stays open for the next item.
    function itemsForm() {
        return [itemAddForm(app, { rigId, sheet, counted: itemsFor(app, rigId).list, withCancel: false, onDone: () => render() })];
    }

    function render() {
        const tabs = [['pipes', 'Pipes', 'cylinder'], ['items', 'Other items', 'package'], ['tools', 'Bit / hammer', 'hammer'], ['diesel', 'Diesel', 'fuel']];
        const tabBar = el('div', { class: 'sh-tabs', role: 'tablist' }, tabs.map(([k, t]) => el('button', {
            type: 'button', role: 'tab', class: `sh-tab${tab === k ? ' is-on' : ''}`, 'aria-selected': String(tab === k), text: t,
            onclick: () => {
                // Straight to the bits & hammers purchase; closing it goes back to Stock (owner, 18 Dec 2026).
                if (k === 'tools') {
                    sheet.close();
                    const feet = toolFeet(readTools(), app.history, { sameRig: (b, t) => t.rigId === 'local' || !multiRig() || billRigId(b) === t.rigId });
                    openBuyBill(app, { rigId: toolsRig(rigId), feet, onSaved: () => window.dispatchEvent(new CustomEvent('drillrig:stock-changed')) });
                    return;
                }
                tab = k; sheet.say(''); render();
            }
        })));
        sheet.body.replaceChildren(tabBar, ...(tab === 'diesel' ? dieselForm() : tab === 'items' ? itemsForm() : pipesForm()).filter(Boolean));
        paintIcons();
    }
    render();
}

/** Bills card when a rig's casing pipe is low (anyone who can see stock). */
export function initStockCard(app) {
    if (typeof document === 'undefined' || !app) return;
    app.openStock = (o) => openStock(app, o);
    app.openPurchase = (o) => openPurchase(app, o);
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
