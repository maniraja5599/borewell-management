// 3 Stock (owner picked on canvas, 12 Dec 2026): Menu → Stock, per rig, in one place —
//   casing pipes 7″ / 10″ (stock entries + final bills, stockMath.js), bits & hammers (toolsUI),
//   diesel of this month (option A: only what is bought in Cash → Diesel; litres per ft drilled),
//   and under it each vehicle's tank: about how much is left (dieselUI.js, Dec 2026).
// "+ Add purchase" = purchase.js ("What did you buy?" and one page for each thing).
// Bills card when a rig's pipe is low. Who: anyone with "stock" (owner, managers their rigs).
import { STORAGE_KEYS, storage } from '../../data/storage.js';
import { can, visibleRigs, getCurrentRig, lockedText, onAccessChange } from '../../cloud/access.js';
import { billRigId } from '../team/rigFilter.js';
import { paintIcons } from '../../ui/icon.js';
import { el, btn, openSheet } from '../../ui/sheet.js';
import { rigPick } from '../../ui/rigPick.js';
import { svg3d } from '../../ui/icons3d.js';
import { rigSlot } from '../../ui/rigArt.js';
import { todayYmd } from '../workers/workersMath.js';
import { stockSummary, lowStock, stockSettings } from './stockMath.js';
import { readStock, openPipeStock } from './stockUI.js';
import { readTools, openTools, billOfTool } from '../tools/toolsUI.js';
import { toolFeet, lifeInfo } from '../tools/toolLife.js';
import { KINDS, TOOL_KINDS, isKind, toolLimits, toolSummary, shortDate } from '../tools/toolsMath.js';
import { isAgent } from '../hire/hireStore.js';
import { openDealers, dealersSub } from '../dealers/dealersUI.js';
import { rigVehicles } from './dieselForm.js';
import { lowTanks } from './dieselUI.js';
import { tankOf } from './dieselMath.js';
import { openDieselPage } from './dieselPage.js';
import { pipeRow } from '../reminders/cardRows.js';
import { names, rigList, toolsRig } from './stockRigs.js';
import { openPurchase } from './purchase.js';
import { toolsNearEnd } from '../tools/toolLifeCard.js';
import { dieselMonth, pipeReport, lastMonths } from './stockHubMath.js';
import { itemsFor, openOtherItems } from './otherItemsUI.js';
import { qtyText } from './otherStockMath.js';
import { openMoveStock } from './moveUI.js';
import { canMove } from './moveStore.js';
import { fiveStock, fiveIsLow, lowFive, showsFive } from './pipe5.js';
import { openFivePipes } from './pipe5Page.js';

const inr = (n) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;
const readCash = () => storage.getList(STORAGE_KEYS.cash) || [];
const month = () => todayYmd().slice(0, 7);
const monthName = () => new Date().toLocaleString('en-IN', { month: 'long' });

export { rigList };
export const canSeeStock = () => can('stock');

export function stockFor(app, rigId) {
    const entries = readStock();
    const s = stockSummary({ entries, bills: app.history || [], rigId, rigOf: billRigId });
    const st = stockSettings(app.brand);
    // s.pvc5 is there only for companies with 4.75" bores (it has its own "tracking": pipe5.js)
    if (showsFive(app, entries)) s.pvc5 = fiveStock({ entries, bills: app.history || [], rigId, rigOf: billRigId });
    const low5 = s.pvc5 ? fiveIsLow(s.pvc5, lowFive(app.brand?.stockItemLow)) : null;
    const t = toolSummary(readTools(), { rigId: toolsRig(rigId) });
    const d = dieselMonth(readCash(), app.history || [], { month: month(), rigId, rigOf: billRigId });
    return { s, st, low: [...(low5 ? [low5] : []), ...lowStock(s, st.low)], t, d };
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
    if (isAgent(app)) return `${low ? `⚠ ${low} low · ` : ''}${c1 !== null ? `${n.casing1} ${c1.toLocaleString('en-IN')} ft` : 'Pipes and other items'}`;
    if (low) return `⚠ ${low} low · pipes, bits, diesel`;
    return c1 !== null ? `${n.casing1} ${c1.toLocaleString('en-IN')} ft · bits, diesel` : 'Pipes, bits, hammers, diesel';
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
        const agent = isAgent(app); // hires rigs: only pipes and items are his (23 Dec 2026)
        const { s, st, low, d } = stockFor(app, rigId);
        const rigName = rigs.find((r) => r.id === rigId)?.name;
        sheet.setSub(rigName || (s.tracking ? `Pipes counted since ${shortDate(s.since)}` : agent ? 'Pipes and other items' : 'Pipes, bits, hammers, diesel'));
        // Pipes are the big number, feet small (owner, 18 Dec 2026: pipes are counted, not feet).
        const pipe = (key) => {
            const w = low.find((x) => x.key === key);
            const tracking = key === 'pvc5' ? s.pvc5.tracking : s.tracking;
            const bal = s[key].balance;
            const pipes = Math.floor(Math.max(0, bal) / st.pipeFt);
            const ft = `${bal.toLocaleString('en-IN')} ft`;
            const sub = !tracking ? 'Tap to count the pipes on the rig'
                : w ? (w.negative ? `short by ${-bal} ft · add the purchase` : `low · below ${Math.ceil(w.limit / st.pipeFt)} pipes · ${ft}`)
                    : `${ft} · used ${s[key].used.toLocaleString('en-IN')} ft`;
            return card('cylinder', `Casing pipes ${n[key]}`, sub, tracking ? `${pipes.toLocaleString('en-IN')} pipe${pipes === 1 ? '' : 's'}` : '—', { warn: Boolean(w), onclick: () => (key === 'pvc5' ? openFivePipes : openPipeStock)(app, { rigId }) });
        };
        const it = itemsFor(app, rigId);
        const itemSub = it.list.length ? it.list.slice(0, 3).map((x) => `${x.name} ${qtyText(x.balance, x.unit)}`).join(' · ') : 'End cap, MS pipe … · tap to start';
        const rep = pipeReport({ entries: readStock(), bills: app.history || [], month: month(), rigId, rigOf: billRigId, pipeFt: st.pipeFt, five: Boolean(s.pvc5) });
        let near = [];
        const limits = toolLimits(app.brand);
        const feet = agent ? {} : toolFeet(readTools(), app.history || [], { sameRig: billOfTool });
        try { near = toolsNearEnd(readTools(), app.history || [], limits, visibleRigs(), feet); } catch { /* ignore */ }
        const tanks = rigVehicles(rigId).filter((v) => tankOf(v)).length;
        const dSub = [tanks ? `${tanks} tank${tanks === 1 ? '' : 's'}` : '', d.litres ? `${inr(d.amount)}` : 'none bought yet', d.perFt !== null ? `${d.perFt} L/ft` : ''].filter(Boolean).join(' · ');
        sheet.body.replaceChildren(...[
            rigs.length > 1 ? rigPick('shRig', rigs.map((r) => ({ key: r.id, label: r.name })), rigId, (k) => { rigId = k; render(); }) : null,
            s.pvc5 ? pipe('pvc5') : null,
            pipe('casing1'),
            pipe('casing2'),
            card('package', 'Other items', it.low.length ? `${it.low.length} low · ${itemSub}` : itemSub, it.list.length ? `${it.list.length} item${it.list.length === 1 ? '' : 's'}` : '—', { warn: it.low.length > 0, onclick: () => openOtherItems(app, { rigId, rigName }) }),
            // Bits, Hammers and OB hammers apart (owner 19 and 30 Dec 2026): each opens its own page.
            ...(agent ? [] : TOOL_KINDS).map((k) => {
                const K = KINDS[k];
                const tr = toolsRig(rigId);
                const mine = readTools().filter((x) => isKind(x, k) && (!tr || tr === 'local' || x.rigId === tr));
                const c = (st) => mine.filter((x) => (x.status || 'active') === st).length;
                const warnN = near.filter((x) => isKind(x.tool, k) && (!tr || tr === 'local' || x.tool.rigId === tr)).length;
                // a hammer: how many feet are left on the one in use that has run the most
                const left = k === 'bit' ? null : mine.filter((x) => (x.status || 'active') === 'active').map((x) => lifeInfo(x, mine, feet, limits).left).sort((a, b) => a - b)[0] ?? null;
                const sub = [warnN ? (k === 'bit' ? `${warnN} at warning size` : `${warnN} past its feet`) : left !== null ? `${left.toLocaleString('en-IN')} ft left` : null, c('dealer') ? `${c('dealer')} at dealer` : null,
                    c('godown') ? `${c('godown')} in godown` : null, c('office') ? `${c('office')} at office` : null].filter(Boolean).join(' · ') || (mine.length ? 'Tap to see each one' : k === 'ob' ? 'Drills the casing pipe feet · tap to add' : `No ${K.many} yet · tap to add`);
                return card(K.art, K.page, sub, `${c('active')} in use`, { warn: warnN > 0, onclick: () => openTools(app, { rigId: tr, kind: k }) });
            }),
            // Diesel opens its own page: tanks, this month, fills (owner, 18 Dec 2026)
            agent ? null : card('fuel', `Diesel · ${monthName()}`, dSub, `${Math.round(d.litres).toLocaleString('en-IN')} L`, { warn: lowTanks(app).some((x) => !rigId || x.v.rigId === rigId), onclick: () => openDieselPage(app, { rigId }) }),
            el('button', { type: 'button', class: 'sh-report', onclick: () => openPipeReport(app, { rigId, rigName }) }, [
                el('span', { class: 'sh-report-t', text: `📊 Pipe report · ${monthName()}` }),
                el('small', { text: rep.bought.pipes || rep.used.pipes
                    ? `Bought ${rep.bought.pipes} pipe${rep.bought.pipes === 1 ? '' : 's'} ${inr(rep.bought.amount)} · used ${rep.used.pipes}${rep.perBore !== null ? ` · ${rep.perBore} per bore` : ''}`
                    : 'Bought, used in bills, per bore, left' }),
                el('span', { class: 'sh-report-go', 'aria-hidden': 'true', text: '›' })
            ]),
            btn('Add purchase', { kind: 'pri', ic: 'plus', cls: 'sh-add', onclick: () => openPurchase(app, { rigId }) }),
            canMove() && !agent ? el('button', { type: 'button', class: 'tt-btn sh-add mv-open is-change', onclick: () => openMoveStock(app, { rigId }) }, [rigSlot('mv-open-ic', rigId, 26, 'support'), el('span', { text: 'Move to another rig' })]) : null,
            // every shop we buy from, one list for the whole company (22 Dec 2026)
            card('store', 'Dealers', dealersSub(app), '›', { warn: false, onclick: () => openDealers(app, { rigId }) }),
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
        const r = pipeReport({ entries: readStock(), bills: app.history || [], month: m, rigId, rigOf: billRigId, pipeFt: st.pipeFt, five: showsFive(app, readStock()) });
        const sizes = Object.keys(r.size);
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
                stat('Left now', r.left.pipes !== null ? pp(r.left.pipes) : '—', r.left.pipes !== null ? sizes.filter((k) => r.size[k].left !== null).map((k) => `${n[k]}: ${r.size[k].left}`).join(' · ') : 'pipes not counted yet')
            ]),
            el('div', { class: 'sh-lab', text: 'BY SIZE' }),
            el('div', { class: 'dp-fills' }, sizes.map((k) => el('div', { class: 'dp-fill' }, [
                el('span', { class: 'dp-tx' }, [el('strong', { text: n[k] }), el('small', { text: `bought ${r.size[k].bought} · used ${r.size[k].used}${r.size[k].moved ? ` · ${r.size[k].moved > 0 ? `${r.size[k].moved} from` : `${-r.size[k].moved} to`} other rigs` : ''}` })]),
                el('span', { class: 'dp-amt' }, [el('b', { text: inr(r.size[k].amount) })])
            ]))),
            el('p', { class: 'sh-note', text: 'Used = casing feet on final bills ÷ pipe length. Quotations and "Drilling only" are not counted.' })
        ]);
        paintIcons();
    }
    window.addEventListener('drillrig:stock-changed', render);
    render();
}

/** Bills card when a rig's casing pipe is low (anyone who can see stock). */
export function initStockCard(app) {
    if (typeof document === 'undefined' || !app) return;
    app.openStock = (o) => openStock(app, o);
    app.openPurchase = (o) => openPurchase(app, o);
    app.openDealers = (o) => openDealers(app, o);
    const anchor = document.getElementById('emiCard') || document.getElementById('unitSetupCard');
    if (!anchor) return;
    const cardEl = el('button', { type: 'button', class: 'sh-billcard', id: 'stockLowCard', hidden: true });
    anchor.insertAdjacentElement('afterend', cardEl);
    const render = () => {
        cardEl.hidden = true;
        if (!can('stock')) return;
        const n = names(app);
        const low = rigList().flatMap((r) => stockFor(app, r.id).low.map((w) => ({ r, w }))).sort((a, b) => a.w.balance - b.w.balance);
        if (!low.length) return;
        const { r, w } = low[0]; // the lowest one is told in full; with more rigs, first how many rigs
        const one = `${r.name ? `${r.name} · ` : ''}${n[w.key]} pipes ${w.negative ? `short by ${-w.balance} ft` : `low: ${w.balance} ft left`}`;
        const onRigs = new Set(low.map((x) => x.r.id)).size;
        const what = onRigs > 1 ? `Pipes low on ${onRigs} rigs · ${one}` : low.length > 1 ? `${one} · ${n[low[1].w.key]} also low` : one;
        cardEl.ntRow = pipeRow({ name: n[w.key], balance: w.balance, negative: w.negative, rig: rigList().length > 1 ? r.name : '', rigs: onRigs, also: onRigs === 1 && low.length > 1 ? n[low[1].w.key] : '' });
        cardEl.replaceChildren(el('span', { 'aria-hidden': 'true', text: '⚠' }), el('span', { class: 'sh-bc-tx', text: what }), el('span', { class: 'sh-bc-go', text: 'Stock ›' }));
        cardEl.onclick = () => openStock(app, { rigId: r.id });
        cardEl.hidden = false;
    };
    const orig = app.switchTab.bind(app);
    app.switchTab = (tabId, ...rest) => { const res = orig(tabId, ...rest); if (tabId === 'tab-history') { try { render(); } catch { /* ignore */ } } return res; };
    window.addEventListener('drillrig:stock-changed', render);
    onAccessChange(() => { try { render(); } catch { /* ignore */ } });
    render();
}
