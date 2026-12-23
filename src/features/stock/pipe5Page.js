// Stock → "Casing pipes 5"" (owner, 23 Dec 2026): the 5" pipe of 4.75" bores, in pipes like 7" and 10".
// Never counted: one door, "Count pipes on the rig". Then Purchase, Count again, warn level, entries.
import { STORAGE_KEYS, storage } from '../../data/storage.js';
import { can, isOwnerOrLocal, visibleRigs, lockedText } from '../../cloud/access.js';
import { billRigId, multiRig } from '../team/rigFilter.js';
import { el, btn, input, openSheet, countBox, rowIcons } from '../../ui/sheet.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { rigPick } from '../../ui/rigPick.js';
import { todayYmd } from '../workers/workersMath.js';
import { shortDate } from '../tools/toolsMath.js';
import { stockSettings, buyMarks } from './stockMath.js';
import { ITEM_KINDS } from './otherStockMath.js';
import { isMove } from './moveMath.js';
import { moveName, askDeleteMove } from './moveStore.js';
import { KEY5, NAME5, fiveStock, fiveIsLow, lowFive, makeFiveEntry, pipesOf } from './pipe5.js';

const read = () => storage.getList(STORAGE_KEYS.stock) || [];
const save = (app, list) => (app?.saveToStorage ? app.saveToStorage(STORAGE_KEYS.stock, list) : (storage.setList(STORAGE_KEYS.stock, list), true));
const changed = () => window.dispatchEvent(new CustomEvent('drillrig:stock-changed'));
const num = (n) => Number(n).toLocaleString('en-IN');
const pp = (n) => `${num(n)} pipe${Math.abs(n) === 1 ? '' : 's'}`;
const inr = (n) => `₹${num(Math.round(Number(n) || 0))}`;

export function openFivePipes(app, { rigId: startRig = null } = {}) {
    if (!can('stock')) { app?.showToast?.(lockedText('Pipe stock')); return; }
    const rigs = multiRig() ? visibleRigs().map((r) => ({ id: r.id, name: r.name })) : [{ id: null, name: '' }];
    let rigId = rigs.some((r) => r.id === startRig) ? startRig : rigs[0]?.id ?? null;
    let counting = false;
    let editId = null;
    const sheet = openSheet({ title: `Casing pipes ${NAME5}`, ic: 'cylinder', onClose: () => window.removeEventListener('drillrig:stock-changed', render) });
    const pipeFt = () => stockSettings(app.brand).pipeFt;
    const after = (c) => `pipe${c === 1 ? '' : 's'} · ${num(c * pipeFt())} ft`;
    const put = (entry, said) => {
        if (!save(app, [entry, ...read()])) { sheet.say('Could not save. Try again.'); return; }
        counting = false;
        sheet.say(said, true);
        changed();
    };

    function countForm(s) {
        const first = !s.tracking;
        const b = countBox('p5Count', { value: first ? 0 : Math.max(0, Math.floor(s.balance / pipeFt())), after, label: `${NAME5} pipes on the rig now` });
        const go = (zero) => {
            const n = zero ? 0 : b.value();
            if (first && !zero && !n) { sheet.say('Count the pipes on the rig (or tap "No pipes on the rig now").'); return; }
            const res = first
                ? makeFiveEntry({ kind: 'opening', pipes: n, pipeFt: pipeFt(), day: todayYmd(), rigId })
                : makeFiveEntry({ kind: 'adjust', ft: Math.round((n * pipeFt() - s.balance) * 10) / 10, day: todayYmd(), rigId, note: 'Counted again' });
            if (res.error) { sheet.say(res.error); return; }
            put(res.entry, first ? `${n ? 'Pipes counted' : 'Pipes start at 0'}. Purchases add to it; final bills take out by themselves.` : `${pp(n)} now. The difference is saved.`);
        };
        return el('div', { class: 'tt-card oi-add' }, [
            el('div', { class: 'sh-lab', text: `${NAME5} PIPES ON THE RIG NOW` }), b.el,
            el('small', { class: 'df-per', text: first ? 'Count them once. Purchases add to it and final bills take out by themselves.' : 'Type the real number. The difference is saved (cut, damaged, lost or found).' }),
            el('div', { class: 'df-acts' }, [
                btn('Cancel', { onclick: () => { counting = false; sheet.say(''); render(); } }),
                btn('Save the count', { kind: 'pri', ic: 'check', cls: 'p5-save', onclick: () => go(false) })
            ]),
            first ? btn('No pipes on the rig now (start at 0)', { cls: 'sh-add sh-zero', onclick: () => go(true) }) : null
        ].filter(Boolean));
    }

    /** ✏️ an entry: saved over the same entry (same id). */
    function entryForm(e) {
        const id = String(e.id).slice(-6);
        const adjust = e.kind === 'adjust';
        const n = adjust
            ? input(`p5n${id}`, { type: 'number', inputmode: 'decimal', step: 'any', 'data-pad': 'signed', value: String(e.qty), 'aria-label': 'Feet, minus takes out' })
            : countBox(`p5n${id}`, { value: pipesOf(e, pipeFt()), decimal: true, after: (c) => `pipe${c === 1 ? '' : 's'}`, label: `${NAME5} pipes` });
        const cost = e.kind === 'purchase' ? input(`p5c${id}`, { type: 'number', inputmode: 'numeric', min: '0', step: '1', value: String(e.costPipe || Math.round((Number(e.cost) || 0) * pipeFt()) || ''), 'aria-label': 'Cost per pipe' }) : null;
        const day = input(`p5d${id}`, { type: 'date', value: e.day, max: todayYmd(), 'aria-label': 'Date' });
        const go = () => {
            const res = makeFiveEntry({ kind: e.kind, ...(adjust ? { ft: n.value } : { pipes: n.input.value }), costPipe: cost?.value, pipeFt: Number(e.pipeFt) || pipeFt(), day: day.value, rigId: e.rigId, note: e.note, ...buyMarks(e) });
            if (res.error) { sheet.say(res.error); return; }
            const next = { ...res.entry, id: e.id, createdAt: e.createdAt || res.entry.createdAt, editedAt: new Date().toISOString() };
            if (!save(app, read().map((x) => (x.id === e.id ? next : x)))) return;
            editId = null;
            sheet.say('Entry changed.', true);
            changed();
        };
        return el('div', { class: 'oi-add oi-edit' }, [
            el('div', { class: 'sh-lab', text: adjust ? 'FEET (MINUS TAKES OUT)' : 'HOW MANY PIPES' }), adjust ? el('div', { class: 'sh-box' }, [n]) : n.el,
            cost ? el('div', { class: 'sh-lab', text: 'COST PER PIPE' }) : null,
            cost ? el('div', { class: 'sh-box' }, [el('span', { class: 'sh-rs', text: '₹' }), cost]) : null,
            el('div', { class: 'sh-lab', text: 'DATE' }), el('div', { class: 'sh-box' }, [day]),
            el('div', { class: 'df-acts' }, [btn('Cancel', { onclick: () => { editId = null; render(); } }), btn('Save changes', { kind: 'pri', ic: 'check', onclick: go })])
        ].filter(Boolean));
    }

    function entryRow(e) {
        const signed = isMove(e) || e.kind === 'adjust';
        const n = pipesOf(e, pipeFt());
        const plus = signed && e.qty > 0 ? '+' : '';
        const kind = isMove(e) ? moveName(e) : e.kind === 'opening' ? 'Opening count' : e.kind === 'adjust' ? 'Count again' : ITEM_KINDS[e.kind] || e.kind;
        const sub = [`${plus}${num(e.qty)} ft`, e.amount ? `${inr(e.amount)}${e.payLater ? ' · pay later' : ''}` : '', e.dealer || '', e.billNo ? `Bill no. ${e.billNo}` : '', e.note && e.note !== 'Counted again' ? e.note : ''].filter(Boolean).join(' · ');
        return [el('div', { class: 'dp-fill' }, [
            el('span', { class: 'dp-tx' }, [el('strong', { text: `${kind} · ${shortDate(e.day)}` }), el('small', { text: sub })]),
            el('span', { class: 'dp-amt' }, [el('b', { text: `${plus}${pp(n)}` })]),
            rowIcons({
                what: 'entry',
                onEdit: isMove(e) ? null : () => { editId = editId === e.id ? null : e.id; sheet.say(''); render(); },
                onDelete: isOwnerOrLocal() ? () => (isMove(e) ? askDeleteMove(app, e) : app.confirmDeleteModal?.({
                    title: 'Delete this stock entry?', subtitle: 'Only if it was added by mistake', itemLabel: `${kind} · ${shortDate(e.day)}`,
                    message: `The stock changes at once.${e.amount ? ' If this purchase is in Expenses, delete it there too.' : ''}`, confirmBtnLabel: 'Delete',
                    onConfirm: () => { save(app, read().filter((x) => x.id !== e.id)); changed(); }
                })) : null
            })
        ].filter(Boolean)), ...(editId === e.id ? [entryForm(e)] : [])];
    }

    function lowBox(limit) {
        const inp = input('p5Low', { type: 'number', inputmode: 'numeric', min: '0', step: '1', value: String(Math.round(limit / pipeFt())), 'aria-label': 'Pipes' });
        const go = () => {
            const n = Math.max(0, Math.floor(Number(inp.value) || 0));
            Object.assign(app.brand, { stockItemLow: { ...(app.brand.stockItemLow || {}), [KEY5]: n * pipeFt() } });
            app.saveToStorage?.(STORAGE_KEYS.brand, app.brand);
            sheet.say(n ? `Warns when ${pp(n)} or less are left.` : 'No warning for 5" pipes.', true);
            changed();
        };
        return [el('div', { class: 'sh-lab', text: 'WARN WHEN PIPES LEFT ARE' }), el('div', { class: 'sh-box' }, [inp, btn('Save', { kind: 'soft', onclick: go })])];
    }

    function render() {
        const s = fiveStock({ entries: read(), bills: app.history || [], rigId, rigOf: billRigId });
        const limit = lowFive(app.brand?.stockItemLow);
        const w = fiveIsLow(s, limit);
        const left = Math.floor(Math.max(0, s.balance) / pipeFt());
        sheet.setSub([rigs.find((r) => r.id === rigId)?.name, s.tracking ? pp(left) : 'Not started yet'].filter(Boolean).join(' · '));
        const act = (text, ic, hint, pri, onclick) => el('button', { type: 'button', class: `tt-btn ps-act ${pri ? 'is-pri' : 'is-soft'}`, onclick }, [icon(ic), el('span', { class: 'ps-act-txt' }, [el('span', { class: 'ps-act-t', text }), el('small', { text: hint })])]);
        sheet.body.replaceChildren(...[
            rigs.length > 1 ? rigPick('p5Rig', rigs.map((r) => ({ key: r.id, label: r.name })), rigId, (k) => { rigId = k; counting = false; editId = null; sheet.say(''); render(); }) : null,
            el('div', { class: 'tt-card df-big' }, [el('div', {}, [
                el('strong', { text: s.tracking ? `${pp(left)} left` : 'Not counted yet' }),
                el('small', { text: s.tracking ? `${num(s.balance)} ft · came in ${num(s.in)} ft · used ${num(s.used)} ft (from ${shortDate(s.since)})` : 'For 4.75" bores. Count the pipes on the rig once.' })
            ])]),
            w ? el('p', { class: 'wk-warn' }, [icon('triangle-alert'), el('span', { text: w.negative ? `Bills used ${num(-w.balance)} ft more than you have. Add the purchase or count again.` : `5" is low: ${num(w.balance)} ft left (alert at ${num(limit)} ft).` })]) : null,
            counting ? countForm(s) : null,
            !counting && !s.tracking ? btn('Count pipes on the rig', { kind: 'pri', ic: 'cylinder', cls: 'tt-wide ps-count', onclick: () => { counting = true; sheet.say(''); render(); } }) : null,
            !counting && s.tracking ? el('div', { class: 'ps-acts is-change' }, [
                act('Purchase', 'shopping-cart', 'Bought new pipes', true, () => app.openPurchase?.({ rigId, tab: 'pipes', size: 'pvc5' })),
                act('Count again', 'cylinder', 'You counted the pipes on the rig', false, () => { counting = true; sheet.say(''); render(); })
            ]) : null,
            ...(isOwnerOrLocal() && s.tracking ? lowBox(limit) : []),
            s.entries.length ? el('div', { class: 'sh-lab', text: 'ENTRIES' }) : null,
            s.entries.length ? el('div', { class: 'dp-fills' }, s.entries.slice(0, 40).flatMap(entryRow)) : null
        ].filter(Boolean));
        paintIcons();
    }
    window.addEventListener('drillrig:stock-changed', render);
    render();
}
