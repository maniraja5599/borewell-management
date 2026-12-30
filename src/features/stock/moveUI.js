// Stock → "Move to another rig" (owner, 23 Dec 2026, canvas M1–M4): pipes and other items leave one rig and
// arrive on another, and their value goes with them in Expenses. Maths: moveMath.js, saving: moveStore.js.
import { STORAGE_KEYS, storage } from '../../data/storage.js';
import { isOwnerOrLocal, visibleRigs, currentUser, lockedText } from '../../cloud/access.js';
import { billRigId } from '../team/rigFilter.js';
import { el, btn, input, openSheet, countBox } from '../../ui/sheet.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { slot3d } from '../../ui/icons3d.js';
import { rigSlot } from '../../ui/rigArt.js';
import { pickRig } from '../../ui/rigPick.js';
import { inr } from '../../ui/ledger.js';
import { PVC5_NAME } from '../../core/boreSize.js';
import { todayYmd } from '../workers/workersMath.js';
import { shortDate } from '../tools/toolsMath.js';
import { spendSummary } from '../cash/cashMath.js';
import { canExpense } from '../cash/payPart.js';
import { stockSummary, stockSettings } from './stockMath.js';
import { itemStock, qtyText } from './otherStockMath.js';
import { lastPipeCost } from './stockHubMath.js';
import { lastItemCost, makeMove } from './moveMath.js';
import { canMove, saveMove, deleteMove } from './moveStore.js';
import { KEY5, NAME5, lastFiveCost, showsFive } from './pipe5.js';

const read = (key) => storage.getList(key) || [];
const FEW = 5;
const counted = (x) => Boolean(x.pipe || x.five); // whole pipes

/** What a rig has: pipes by size and items by key. */
function onRig(app, rigId) {
    const entries = read(STORAGE_KEYS.stock);
    const bills = app.history || [];
    return { pipes: stockSummary({ entries, bills, rigId, rigOf: billRigId }), items: itemStock({ entries, bills, rigId, rigOf: billRigId }) };
}
const monthSpent = (rigId) => spendSummary(read(STORAGE_KEYS.cash), { rigId, start: `${todayYmd().slice(0, 7)}-01`, end: todayYmd() }).total;

export function openMoveStock(app, { rigId = null, onDone } = {}) {
    if (!canMove()) { app?.showToast?.(lockedText('Move to another rig')); return; }
    const rigs = visibleRigs();
    let from = rigs.find((r) => r.id === rigId) || rigs[0];
    let to = rigs.find((r) => r.id !== from.id);
    const st = stockSettings(app.brand);
    const pipeName = { casing1: app.getCasing1ShortName?.() || '7"', casing2: app.getCasing2ShortName?.() || '10"' };
    const money = canExpense();
    const n = new Map(); // key → how many go
    const before = new Map(); // key → how many the other rig had, when it was never counted
    let all = false;
    let typed = null; // the total typed by hand, null = worked out
    let busy = false;
    const sheet = openSheet({ title: 'Move to another rig', sub: 'Pipes and other items', ic: 'support' });

    /** Everything the giving rig has, pipes first. */
    function things() {
        const g = onRig(app, from.id);
        const t = onRig(app, to.id);
        const entries = read(STORAGE_KEYS.stock);
        const pipes = ['casing1', 'casing2'].map((k) => ({
            id: k, pipe: k, name: pipeName[k], label: `${pipeName[k]} pipe`, unit: 'pipes', has: g.pipes.tracking ? Math.floor(Math.max(0, g.pipes[k].balance) / st.pipeFt) : 0,
            cost: lastPipeCost(entries, k) || st.cost[k] || 0, uncounted: !t.pipes.tracking
        }));
        // 5" pipes are kept as an item in feet; here they go as whole pipes, first in the list
        const isPipe5 = (i) => i.key === KEY5 && showsFive(app, entries);
        const five = g.items.filter(isPipe5).map((i) => ({ id: `i:${i.key}`, pipe: null, five: true, key: i.key, name: NAME5, label: `${NAME5} pipe`, unit: 'pipes', has: Math.floor(Math.max(0, i.balance) / st.pipeFt), cost: lastFiveCost(entries, st.pipeFt), uncounted: !t.items.some((x) => x.key === i.key) }));
        const items = g.items.filter((i) => !isPipe5(i)).map((i) => ({ id: `i:${i.key}`, pipe: null, key: i.key, name: i.name, label: i.name, unit: i.unit, has: Math.max(0, i.balance), cost: lastItemCost(entries, i.key), uncounted: !t.items.some((x) => x.key === i.key) }));
        return [...five, ...pipes, ...items].filter((x) => x.has > 0);
    }
    const chosen = (list) => list.filter((x) => (n.get(x.id) || 0) > 0);
    const worth = (list) => Math.round(chosen(list).reduce((s, x) => s + n.get(x.id) * x.cost, 0));

    const rigBox = (rig, role) => el('button', {
        type: 'button', class: `mv-rig${role === 'Gets' ? ' is-to' : ''}`, 'data-role': role, 'aria-label': `${role}: ${rig.name}. Change rig`,
        onclick: () => pickRig(role === 'Gives' ? 'Which rig gives?' : 'Which rig gets it?', rigs.map((r) => ({ key: r.id, label: r.name })), rig.id, (id) => {
            const picked = rigs.find((r) => r.id === id);
            const other = role === 'Gives' ? to : from;
            // the same rig on both sides: they change places
            if (role === 'Gives') { if (picked.id === other.id) to = from; from = picked; } else { if (picked.id === other.id) from = to; to = picked; }
            n.clear(); before.clear(); typed = null; sheet.say(''); render();
        })
    }, [rigSlot('mv-art', rig, 32), el('span', { class: 'mv-rt' }, [el('strong', { text: rig.name }), el('small', { text: role })]), icon('chevron-down')]);

    function render() {
        const list = things();
        const shown = all ? list : list.slice(0, FEW);
        const value = el('div', {});
        const goBtn = btn(`Move to ${to.name}`, { kind: 'pri', cls: 'sh-add mv-go', onclick: save });
        const drawValue = () => {
            const go = chosen(list);
            goBtn.disabled = !go.length;
            const ask = go.filter((x) => x.uncounted);
            // Pipes are counted together: the first pipe on a new rig asks for both sizes.
            const pipeAsk = ask.some((x) => x.pipe) ? ['casing1', 'casing2'].map((k) => ({ id: k, label: `${pipeName[k]} pipe`, unit: 'pipes' })) : [];
            const rows = [...pipeAsk, ...ask.filter((x) => !x.pipe)];
            value.replaceChildren(...[
                rows.length ? el('div', { class: 'mv-card is-ask' }, [
                    el('h3', { text: `What did ${to.name} have before this?` }),
                    el('p', { class: 'mv-hint', text: 'It was never counted there. Leave 0 if there was nothing.' }),
                    ...rows.map((x) => line(x, before, null, `mvHad_${x.id}`))
                ]) : null,
                go.length && money ? el('div', { class: 'mv-card' }, [
                    el('h3', { text: 'Value that goes with it' }),
                    ...go.map((x) => el('div', { class: 'mv-sum' }, [
                        el('span', { text: `${qtyText(n.get(x.id), counted(x) ? '' : x.unit)} ${counted(x) ? (n.get(x.id) === 1 ? `pipe ${x.name}` : `pipes ${x.name}`) : x.name}${x.cost ? ` × ${inr(x.cost)}` : ''}` }),
                        el('b', { text: x.cost ? inr(n.get(x.id) * x.cost) : 'no price yet' })
                    ])),
                    totalLine(list, go)
                ]) : null
            ].filter(Boolean));
            paintIcons();
        };
        const line = (x, map, max, id) => {
            const cb = countBox(id, { value: map.get(x.id) || 0, max: max ?? 5000, decimal: x.unit === 'ft', after: () => (x.pipe || x.unit === 'pipes' ? 'pipes' : x.unit), label: x.label, lessLabel: `One less ${x.label}`, moreLabel: `One more ${x.label}`, onChange: (v) => { map.set(x.id, v); if (map === n) { typed = null; drawValue(); } } });
            return el('div', { class: 'mv-row' }, [
                slot3d('mv-ic', x.unit === 'pipes' ? 'cylinder' : 'package', 26),
                el('span', { class: 'mv-tx' }, [el('strong', { text: x.label }), max !== null ? el('small', { text: `${from.name} has ${qtyText(x.has, counted(x) ? '' : x.unit)}` }) : null]),
                cb.el
            ]);
        };
        sheet.body.replaceChildren(...[
            el('div', { class: 'mv-rigs' }, [rigBox(from, 'Gives'), el('span', { class: 'mv-arrow', 'aria-hidden': 'true' }, [icon('chevron-right')]), rigBox(to, 'Gets')]),
            list.length ? el('div', { class: 'mv-card' }, [
                el('h3', { text: 'What goes?' }),
                ...shown.map((x) => line(x, n, x.has, `mvN_${x.id}`)),
                list.length > FEW && !all ? el('button', { type: 'button', class: 'mv-all', text: `Show all ${list.length} items`, onclick: () => { all = true; render(); } }) : null
            ]) : el('p', { class: 'tt-empty', text: `${from.name} has no counted pipes or items to give. Count its stock first, or choose another rig.` }),
            value,
            list.length ? goBtn : null,
            list.length && !money ? el('p', { class: 'sh-note', text: 'Only the stock moves. The value in Expenses needs the Expenses tick from the owner.' }) : null
        ].filter(Boolean));
        drawValue();
    }

    function totalLine(list, go) {
        const inp = input('mvTotal', { 'data-money': '1', type: 'number', inputmode: 'numeric', min: '0', step: '1', value: String(typed ?? (worth(list) || '')), placeholder: '0', 'aria-label': 'Value in rupees' });
        inp.addEventListener('input', () => { typed = inp.value; });
        inp.addEventListener('focus', () => inp.select?.());
        const none = go.filter((x) => !x.cost).length;
        return el('div', {}, [
            el('label', { class: 'mv-sum is-total', for: 'mvTotal' }, [el('span', { text: 'Total' }), el('span', { class: 'mv-edit' }, [el('span', { text: '₹' }), inp, icon('pencil')])]),
            el('p', { class: 'mv-hint', text: none ? 'No price from a purchase for all of it. Type the value, or leave it empty: then only the stock moves.' : 'Price from your last purchase. You can change it.' })
        ]);
    }

    function save() {
        if (busy) return; // two quick taps = one move
        const list = things();
        const go = chosen(list);
        const askPipes = go.some((x) => x.pipe && x.uncounted);
        const lines = go.map((x) => {
            const k = x.five ? st.pipeFt : 1; // 5" pipes are kept in feet
            const line = { ...x, n: n.get(x.id) * k, has: x.has * k, before: x.uncounted ? (before.get(x.id) || 0) * k : null };
            return x.five ? { ...line, name: PVC5_NAME, unit: 'ft', pipes: n.get(x.id) } : line;
        });
        // the size that does not go may still have been there: its count goes in as well
        if (askPipes) for (const k of ['casing1', 'casing2']) if (!lines.some((l) => l.pipe === k)) lines.push({ pipe: k, name: pipeName[k], n: 0, has: 0, before: before.get(k) || 0 });
        const m = makeMove({ from, to, lines, value: money ? (typed ?? worth(list)) : 0, day: todayYmd(), pipeFt: st.pipeFt, me: currentUser() });
        if (m.error) { sheet.say(m.error); return; }
        const was = snapshot(go);
        if (!saveMove(app, m)) { sheet.say('Could not save. Nothing was moved, try again.'); return; }
        busy = true;
        sheet.close();
        openMoved(app, { from, to, go, was, now: snapshot(go), move: m, money, onDone });
        onDone?.();
    }

    /** Numbers of both rigs, for "before to after". */
    function snapshot(go) {
        const of = (rig) => {
            const x = onRig(app, rig.id);
            return { spent: money ? monthSpent(rig.id) : 0, n: go.map((g) => (g.pipe ? Math.floor(Math.max(0, x.pipes[g.pipe].balance) / st.pipeFt) : g.five ? Math.floor(Math.max(0, x.items.find((i) => i.key === g.key)?.balance || 0) / st.pipeFt) : x.items.find((i) => i.key === g.key)?.balance || 0)) };
        };
        return { from: of(from), to: of(to), company: money ? monthSpent(null) : 0 };
    }
    render();
}

/** "Moved": what changed on both rigs. Undo is for the owner (the server lets nobody else delete); office staff move it back. */
function openMoved(app, { from, to, go, was, now, move, money, onDone }) {
    const month = new Date().toLocaleString('en-IN', { month: 'long' });
    const sheet = openSheet({ title: 'Moved', sub: `${from.name} to ${to.name} · ${shortDate(todayYmd())}`, ic: 'support' });
    const change = (label, a, b, good) => el('div', { class: 'mv-sum' }, [el('span', { text: label }), el('span', { class: 'mv-ba' }, [el('span', { text: `${a} to ` }), el('b', { class: good ? 'is-good' : 'is-bad', text: b })])]);
    const card = (rig, side, word, gave) => el('div', { class: 'mv-card', 'data-rig': rig.id }, [
        el('div', { class: 'mv-hd' }, [rigSlot('mv-art', rig, 34), el('h3', { text: `${rig.name} ${word}` })]),
        ...go.map((g, i) => change(counted(g) ? `${g.name} pipes` : g.label, qtyText(was[side].n[i], counted(g) ? '' : g.unit), qtyText(now[side].n[i], counted(g) ? '' : g.unit), !gave)),
        move.cash.length ? change(`Spent in ${month}`, inr(was[side].spent), inr(now[side].spent), gave) : null
    ]);
    const undo = isOwnerOrLocal() ? btn('Undo', { onclick: () => { if (deleteMove(app, move.moveId, move.opening)) { sheet.close(); app?.showToast?.('Move undone. Both rigs are as before.'); onDone?.(); } } }) : null;
    sheet.body.replaceChildren(...[
        card(from, 'from', 'gave', true),
        card(to, 'to', 'got', false),
        money && move.cash.length ? el('div', { class: 'mv-same' }, [el('b', { text: 'Whole company: no change. ' }), `${inr(was.company)} before and ${inr(now.company)} after. No cash leaves anyone's hand.`]) : null,
        el('div', { class: `mv-acts${undo ? '' : ' is-one'}` }, [undo, btn('OK', { kind: 'pri', onclick: () => sheet.close() })].filter(Boolean))
    ].filter(Boolean));
    paintIcons();
}
