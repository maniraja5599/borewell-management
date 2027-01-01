// Add purchase (owner's pick A, 1 Jan 2027). First "What did you buy?": a picture for each thing with what is left of it,
// and "Buy the same again". Then one page for that thing, every page in the same order (stock/buyForm.js):
//   what, how many and the price → which shop → paid how → Save, which says what it saves.
// Pipes and other items never counted on this rig: the same page asks once "were some there already?" (0 = none), so the
// first purchase does not start the count too low. Bits and hammers: tools/buyBill.js. Diesel: dieselForm.js.
//   openPurchase(app, { rigId, tab, size, vehicleId, dealer, askRig, drafts })
// tab: '' = the first page, else pipes | bit | hammer | ob | diesel | items. askRig = no rig chosen yet: ask on top.
// drafts = what was typed in each page, so another page and back loses nothing (owner, 29 Dec 2026).
import { STORAGE_KEYS, storage } from '../../data/storage.js';
import { can, getCurrentRig, lockedText } from '../../cloud/access.js';
import { billRigId } from '../team/rigFilter.js';
import { paintIcons } from '../../ui/icon.js';
import { el, input, openSheet, countBox } from '../../ui/sheet.js';
import { inr } from '../../ui/ledger.js';
import { rigPick } from '../../ui/rigPick.js';
import { picks, pic3d } from '../../ui/picks.js';
import { todayYmd } from '../workers/workersMath.js';
import { stockSummary, makeStockEntry, stockSettings } from './stockMath.js';
import { readStock } from './stockUI.js';
import { readTools, billOfTool } from '../tools/toolsUI.js';
import { openBuyBill } from '../tools/buyBill.js';
import { toolFeet } from '../tools/toolLife.js';
import { KINDS, TOOL_KINDS, isKind, shortDate } from '../tools/toolsMath.js';
import { payPart, savePurchase, newBuyId, PIPE_CAT } from '../cash/payPart.js';
import { isAgent } from '../hire/hireStore.js';
import { dieselEditor, cashRig } from './dieselForm.js';
import { lastPipeCost } from './stockHubMath.js';
import { itemsFor, addForm as itemAddForm } from './otherItemsUI.js';
import { fiveStock, lastFiveCost, makeFiveEntry, showsFive } from './pipe5.js';
import { names, rigList, toolsRig } from './stockRigs.js';
import { buyAgain } from './buyAgain.js';
import { card, lab, two, cell, rupeeBox, shopPick, dayBill, buyFoot, otherLink } from './buyForm.js';

const readCash = () => storage.getList(STORAGE_KEYS.cash) || [];
const say3 = (n) => n.toLocaleString('en-IN');

export function openPurchase(app, { rigId = null, tab: startTab = '', vehicleId = null, dealer = '', askRig = false, size: startSize = '', drafts = {} } = {}) {
    if (!can('stock')) { app?.showToast?.(lockedText('Stock')); return; }
    const rigs = rigList();
    if (!rigs.some((r) => r.id === rigId)) rigId = rigs.some((r) => r.id === getCurrentRig()?.id) ? getCurrentRig().id : rigs[0]?.id ?? null;
    const rigName = () => rigs.find((r) => r.id === rigId)?.name || '';
    const agent = isAgent(app); // hires rigs: only pipes and items are his (23 Dec 2026)
    const kinds = ['pipes', ...(agent || !can('expenses') ? [] : ['diesel']), ...(agent ? [] : TOOL_KINDS), 'items'];
    let shop = dealer; // chosen in one page, kept for the next
    let live = null; // the page that is open: { typed() }
    const allTyped = () => { if (live) { const t = live.typed(); if (t) drafts = { ...drafts, [tab]: t }; } return drafts; };
    const openTool = (kind) => {
        const feet = toolFeet(readTools(), app.history, { sameRig: billOfTool });
        openBuyBill(app, { draft: drafts[kind] || null, kind, rigId: toolsRig(rigId), askRig, feet, dealer: shop, onOther: (d, typed, rig) => openPurchase(app, { rigId: rigs.some((r) => r.id === rig) ? rig : rigId, dealer: d === shop ? shop : d, askRig, drafts: { ...drafts, [kind]: typed } }), onSaved: () => window.dispatchEvent(new CustomEvent('drillrig:stock-changed')) });
    };
    let tab = kinds.includes(startTab) || (startTab === 'diesel' && !agent) ? startTab : '';
    if (KINDS[tab]) { openTool(tab); return; }
    const sheet = openSheet({ title: 'What did you buy?', sub: rigName(), ic: 'shopping-cart', onBack: () => { if (!tab) return false; go(''); return true; } });
    sheet.body.closest('.tt-sheet').classList.add('is-buy');
    const st = stockSettings(app.brand);
    const n = names(app);
    const has5 = showsFive(app, readStock());

    function go(k, row = null) {
        allTyped();
        if (row) { drafts = { ...drafts, [k]: row.draft }; shop = row.dealer || shop; }
        live = null;
        sheet.say('');
        if (KINDS[k]) { sheet.close(); openTool(k); return; }
        tab = k;
        render();
        sheet.scroller.scrollTop = 0;
    }

    /** What is on the rig now: { casing1, casing2, pvc5?: { tracking, since, balance } }. */
    function pipesNow() {
        const s = stockSummary({ entries: readStock(), bills: app.history || [], rigId, rigOf: billRigId });
        const of = (k) => ({ tracking: s.tracking, since: s.since, balance: s[k].balance });
        return { ...(has5 ? { pvc5: fiveStock({ entries: readStock(), bills: app.history || [], rigId, rigOf: billRigId }) } : {}), casing1: of('casing1'), casing2: of('casing2') };
    }
    const count = (ft) => Math.floor(Math.max(0, ft) / st.pipeFt);
    const pipeWord = (c) => `pipe${c === 1 ? '' : 's'}`;
    const leftText = (x) => (!x.tracking ? 'not counted yet' : x.balance < 0 ? `short ${say3(-x.balance)} ft` : `${say3(count(x.balance))} ${pipeWord(count(x.balance))} left`);

    // ---------------------------------------------------------------- "What did you buy?"
    function firstPage() {
        const now = pipesNow();
        const sizes = Object.keys(now).filter((k) => now[k].tracking && (now[k].balance || k === 'casing1'));
        const mine = (k) => readTools().filter((x) => isKind(x, k) && (x.status || 'active') === 'active' && (!rigId || x.rigId === rigId)).length;
        const fill = readCash().filter((e) => e?.type === 'diesel' && Number(e.litres) > 0 && (!rigId || e.rigId === rigId)).sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.createdAt || '').localeCompare(String(a.createdAt || '')))[0];
        const its = kinds.includes('items') ? itemsFor(app, rigId).list : [];
        const sub = {
            pipes: !sizes.length ? 'Not counted yet' : sizes.length === 1 ? leftText(now[sizes[0]]) : sizes.map((k) => `${n[k]} ${now[k].balance < 0 ? 'short' : say3(count(now[k].balance))}`).join(', '),
            diesel: fill ? `Last ${say3(Math.round(fill.litres))} L, ${shortDate(fill.date)}` : 'Litres and rate',
            items: its.length ? its.slice(0, 2).map((x) => x.name).join(', ') : 'End cap, MS pipe'
        };
        const tile = (k, text, art, small) => el('button', { type: 'button', class: 'by-tile', 'data-buy': k, onclick: () => go(k) }, [pic3d(art, 42, 'by-tile-p'), el('b', { text }), el('small', { text: small })]);
        const again = buyAgain({ stock: readStock(), tools: readTools(), cash: kinds.includes('diesel') ? readCash() : [], names: n, kinds, rigId: rigs.length > 1 ? rigId : null });
        return [
            el('div', { class: 'by-tiles' }, kinds.map((k) => (KINDS[k] ? tile(k, KINDS[k].name, KINDS[k].art, mine(k) ? `${mine(k)} in use` : 'None in use')
                : tile(k, { pipes: 'Casing pipes', diesel: 'Diesel', items: 'Other item' }[k], { pipes: 'cylinder', diesel: 'fuel', items: 'package' }[k], sub[k])))),
            again.length ? card([el('h3', { class: 'by-h', text: 'Buy the same again' }), ...again.map((r) => el('div', { class: 'by-again' }, [
                pic3d(r.art, 32), el('span', { class: 'by-again-t' }, [el('b', { text: r.text }), r.sub ? el('small', { text: r.sub }) : null]),
                el('button', { type: 'button', class: 'by-again-b', 'aria-label': `Buy again: ${r.text}`, text: 'Again', onclick: () => go(r.tab, r) })
            ]))]) : null
        ];
    }

    // ---------------------------------------------------------------- casing pipes
    function pipesForm() {
        const was = drafts.pipes || {};
        const now = pipesNow();
        const sizes = Object.keys(now);
        let size = sizes.includes(was.size) ? was.size : has5 && startSize === 'pvc5' ? 'pvc5' : 'casing1';
        const lastOf = (k) => (k === 'pvc5' ? lastFiveCost(readStock(), st.pipeFt) : lastPipeCost(readStock(), k)) || st.cost[k] || '';
        let costAuto = !was.cost; // the last price filled in, not typed
        const costIn = input('shCost', { 'data-money': '1', type: 'number', inputmode: 'numeric', min: '0', step: '1', placeholder: 'e.g. 1850', value: was.cost || String(lastOf(size)) });
        const cost = () => Math.max(0, Math.round(Number(costIn.value) || 0));
        const many = countBox('shCount', { value: was.count ?? 1, min: 0, max: 5000, label: 'How many pipes', lessLabel: 'One pipe less', moreLabel: 'One pipe more', onChange: () => paint() });
        const open = was.open || {}; // on the rig before this purchase, asked once
        const from = shopPick(app, { value: was.shop === '' ? null : was.shop || shop, kind: 'pipe', onChange: (x) => { shop = x; paint(); } });
        const pay = payPart(app, { id: 'sh', total: () => cost() * many.value(), dealer: from.value, rig: () => cashRig(rigId), onChange: () => paint() });
        pay.set(was.pay);
        const day = dayBill({ id: 'sh', date: was.date, billNo: was.billNo });
        const after = el('p', { class: 'by-after' });
        const firstBox = el('div');
        const foot = buyFoot({ cls: 'sh-save', onSave: () => save() });
        // The 7" and 10" pipes start together, the 5" pipe on its own.
        const asks = () => (now[size].tracking ? [] : size === 'pvc5' ? ['pvc5'] : ['casing1', 'casing2']);
        const sizeRow = picks('shSize', sizes.map((k) => ({ key: k, label: n[k], sub: leftText(now[k]) })), size, (k) => {
            size = k;
            if (costAuto) costIn.value = String(lastOf(size));
            sheet.say('');
            drawFirst(); paint();
        }, { cols: sizes.length, label: 'Size' });
        costIn.addEventListener('input', () => { costAuto = !costIn.value; paint(); });

        function drawFirst() {
            const list = asks();
            firstBox.hidden = !list.length;
            firstBox.replaceChildren(...(list.length ? [card([
                el('b', { class: 'by-first-h', text: 'Were pipes on the rig already?' }),
                ...list.map((k) => el('div', { class: 'by-first-r' }, [el('span', { text: `${n[k]} pipes` }), countBox(`shOpen_${k}`, { value: open[k] || 0, max: 5000, label: `${n[k]} pipes on the rig before this`, lessLabel: `One ${n[k]} pipe less`, moreLabel: `One ${n[k]} pipe more`, onChange: (v) => { open[k] = v; paint(); } }).el])),
                el('small', { text: 'Asked only once, without the new ones. None there: leave it at 0.' })
            ], 'is-first')] : []));
            // a purchase cannot be older than the first count
            day.dateIn.min = now[size].tracking ? now[size].since : todayYmd();
            day.refresh();
        }
        function paint() {
            const c = many.value();
            const have = now[size].tracking ? now[size].balance : (open[size] || 0) * st.pipeFt;
            const ft = have + c * st.pipeFt;
            after.textContent = ft < 0 ? `Still short by ${say3(-ft)} ft after this` : `After this: ${say3(count(ft))} ${pipeWord(count(ft))}${rigName() ? ` on ${rigName()}` : ''}, ${say3(ft)} ft`;
            pay.refresh();
            foot.set([`${say3(c)} ${pipeWord(c)}`, cost() ? pay.text() : ''].filter(Boolean).join(', '), cost() * c);
        }
        let done = false;
        function save() {
            if (done) return; // two quick taps = one purchase
            const c = many.value();
            if (!c) { sheet.say('Enter how many pipes.'); many.input.focus(); return; }
            if (!cost()) { sheet.say('Enter the price of one pipe.'); costIn.focus(); return; } // owner, 18 Dec 2026: no ₹0 purchases
            const at = from.value();
            const buyId = newBuyId();
            const paid = pay.entries({ date: day.dateIn.value, note: `${c} × ${n[size]} pipe${at ? ` · ${at}` : ''}`, cat: PIPE_CAT, buyId });
            if (paid.error) { sheet.say(paid.error); return; }
            const more = { rigId, dealer: at, payLater: paid.payLater, buyId, billNo: day.textIn.value };
            const list = asks();
            const note = 'Counted before the first purchase';
            const made = [
                size === 'pvc5' ? makeFiveEntry({ ...more, kind: 'purchase', pipes: c, costPipe: cost(), pipeFt: st.pipeFt, day: day.dateIn.value }) : makeStockEntry({
                    ...more, type: 'purchase', date: day.dateIn.value, casing1Pipes: size === 'casing1' ? c : 0, casing2Pipes: size === 'casing2' ? c : 0,
                    cost1: size === 'casing1' ? cost() : 0, cost2: size === 'casing2' ? cost() : 0, pipeFt: st.pipeFt, note: at
                }),
                list.includes('casing1') ? makeStockEntry({ type: 'opening', date: todayYmd(), casing1Pipes: open.casing1 || 0, casing2Pipes: open.casing2 || 0, pipeFt: st.pipeFt, note, rigId, zeroOk: true }) : null,
                list.includes('pvc5') ? makeFiveEntry({ kind: 'opening', pipes: open.pvc5 || 0, pipeFt: st.pipeFt, day: todayYmd(), note, rigId }) : null
            ].filter(Boolean);
            const bad = made.find((x) => x.error);
            if (bad) { sheet.say(bad.error); return; }
            if (!savePurchase(app, STORAGE_KEYS.stock, made.map((x) => x.entry), paid.cash)) { sheet.say('Could not save. Nothing was saved, try again.'); return; }
            done = true;
            window.dispatchEvent(new CustomEvent('drillrig:stock-changed'));
            sheet.close();
            app?.showToast?.(`${c} × ${n[size]} pipe added${paid.text ? ` · ${paid.text}` : ''}`);
        }
        live = { typed: () => ({ size, count: many.value(), cost: costAuto ? '' : costIn.value, billNo: day.textIn.value, date: day.dateIn.value, shop: from.value(), open: { ...open }, pay: pay.typed() }) };
        drawFirst(); paint();
        return [
            card([lab('Size'), sizeRow.el, two(cell('How many pipes', many.el, 'shCount'), cell('Price of one', rupeeBox(costIn), 'shCost')), after]),
            firstBox, card([from.el, pay.el]), day.el, otherLink(() => go('')), foot.el
        ];
    }

    // ---------------------------------------------------------------- diesel, other items
    function dieselForm() {
        if (!can('expenses')) return [el('p', { class: 'sh-note', text: 'Diesel is entered in Expenses. Ask the owner to give you the Expenses tick.' }), otherLink(() => go(''))];
        const form = dieselEditor(app, {
            start: drafts.diesel || null, rigId: cashRig(rigId), vehicleId, bunk: drafts.diesel ? '' : dealer, // one rig: Stock is "the whole company", the money entry gets the rig
            say: (t) => sheet.say(t), under: otherLink(() => go('')),
            onSaved: (e) => {
                sheet.close();
                app?.showToast?.(`${e.litres} L diesel saved · ${e.payLater ? `${inr(e.dueAmount)} to pay ${e.bunk}` : `${inr(e.amount)}${e.amount ? ' in Expenses' : ''}`}`);
            }
        });
        live = form;
        return [form];
    }
    // The same form as Stock › Other items › Add stock; after a save it stays open for the next item (owner, 19 Dec 2026).
    function itemsForm() {
        const form = itemAddForm(app, { start: drafts.items || {}, rigId, sheet, counted: itemsFor(app, rigId).list, withCancel: false, buying: true, dealer: shop, under: otherLink(() => go('')), onDealer: (x) => { shop = x; }, onDone: () => { live = null; drafts = { ...drafts, items: null }; render(); } });
        live = form;
        return [form];
    }

    const HEAD = { pipes: ['Buy casing pipes', 'cylinder'], diesel: ['Buy diesel', 'fuel'], items: ['Buy other items', 'package'] };
    function render() {
        sheet.setHead(...(HEAD[tab] || ['What did you buy?', 'shopping-cart']));
        sheet.setSub(rigName());
        const which = askRig && rigs.length > 1 ? rigPick('shBuyRig', rigs.map((r) => ({ key: r.id, label: r.name })), rigId, (k) => { allTyped(); rigId = k; render(); }, { title: 'For which rig?' }) : null;
        const kids = tab === 'diesel' ? dieselForm() : tab === 'items' ? itemsForm() : tab === 'pipes' ? pipesForm() : firstPage();
        sheet.body.replaceChildren(...[which, ...kids].filter(Boolean));
        paintIcons();
    }
    render();
}
