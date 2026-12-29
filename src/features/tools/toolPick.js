// "Which bit?" / "Which hammer?" (owner pick, canvas "Bit and hammer", 23 Dec 2026), opened from Work
// details: the biggest bit first (165, 162.5, 160 …), each with its feet and a small bar 165 → 158 mm;
// hammers with their feet out of 10,000. The bin asks what happened (finished / given away / mistake)
// and "+ Add new" is a short form; the full purchase bill is one tap away.
import { STORAGE_KEYS, storage } from '../../data/storage.js';
import { currentUser, isOwnerOrLocal, rigById, visibleRigs } from '../../cloud/access.js';
import { el, btn, input, seg, openSheet } from '../../ui/sheet.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { slot3d } from '../../ui/icons3d.js';
import { todayYmd } from '../workers/workersMath.js';
import { LOCAL_HOLDER, inr, makeEntry } from '../cash/cashMath.js';
import { canExpense, newBuyId, savePurchase, withBuyCats, toolCat } from '../cash/payPart.js';
import { dealerLine } from '../dealers/dealerPick.js';
import { BIT_PROBLEMS, TOOL_SIZES, finishTool, knownBrands, parkTool, sendToDealer } from './toolsMath.js';
import { bitWear, hammerMax } from './toolLife.js';
import { linkedExpense, makeBuy } from './buyMath.js';
import { openBuyBill } from './buyBill.js';
import { dropTool, readTools, saveTools } from './toolsUI.js';

const ft = (n) => Math.round(Number(n) || 0).toLocaleString('en-IN');
const pic = (kind, size) => slot3d('tp-pic', kind === 'bit' ? 'drill' : 'hammer', size);
const changed = () => ['drillrig:tools-changed', 'drillrig:stock-changed'].forEach((n) => window.dispatchEvent(new CustomEvent(n)));

/** Short name: a bit = its ID; a hammer = size + brand (+ number). */
export function chipName(t) {
    if (t.tool === 'bit') return String(t.code || '').trim() || `${t.size || '6.5'}″ bit`;
    return [`${t.size || '6.5'}″`, String(t.brand || '').trim() || 'Hammer', t.code ? `No. ${t.code}` : ''].filter(Boolean).join(' ');
}

const barOf = (pct, state, cls = '') => el('span', { class: `tp-bar is-${state}${cls}` }, [el('i', { style: `width:${Math.min(100, Math.max(0, pct))}%` })]);

/** A bit's small bar: new size (165) on the left, 158 on the right. */
export function bitBar(mm, t, limits) {
    const w = bitWear(mm, t, limits);
    return el('span', { class: 'tp-mmbar', role: 'img', 'aria-label': `${mm ?? '?'} mm, from ${w.top} new to ${w.end}` }, [el('small', { text: String(w.top) }), barOf(w.pct, w.state), el('small', { text: String(w.end) })]);
}
/** A hammer's bar: feet run out of 10,000 (15,000 for 9″). */
export function hammerBar(run, t, limits) {
    const max = hammerMax(t, limits);
    return barOf(max > 0 ? (run / max) * 100 : 0, run >= max ? 'warn' : 'ok', ' is-ft');
}
export function hammerText(run, t, limits) {
    const max = hammerMax(t, limits);
    return run >= max ? `${ft(run)} ft, ${ft(run - max)} ft past ${ft(max)}` : `${ft(run)} of ${ft(max)} ft`;
}

/** Biggest bit first; hammers 6.5″ first, then the one with the most feet left. */
export function sortTools(list, kind, { mmOf, ran }) {
    const name = (a, b) => chipName(a).localeCompare(chipName(b), 'en', { numeric: true });
    return [...list].sort(kind === 'bit'
        ? (a, b) => (mmOf(b) ?? 0) - (mmOf(a) ?? 0) || ran(a.id) - ran(b.id) || name(a, b)
        : (a, b) => ((a.size || '6.5') === '6.5' ? 0 : 1) - ((b.size || '6.5') === '6.5' ? 0 : 1) || ran(a.id) - ran(b.id) || name(a, b));
}

/**
 * pickTool(app, { kind, value, list(), mmOf(t), wasOf(t), ran(id), limits, rigId, canChange, onPick(id), onGone(tool, how) })
 * mmOf = the size it goes in with now, wasOf = at its bore before (null = the same). A bit not picked in this bore is
 * taken out with the size it had last, not 0.5 mm less.
 * list() is read again after something was taken out.
 */
export function pickTool(app, { kind, value = '', list, mmOf, wasOf = () => null, ran, limits, rigId = null, canChange = false, onPick, onGone }) {
    const bit = kind === 'bit';
    const sheet = openSheet({ title: bit ? 'Which bit?' : 'Which hammer?', sub: bit ? 'Biggest size first' : 'Picked once, it stays for the next bores', ic: bit ? 'drill' : 'hammer' });
    sheet.body.closest('.tt-sheet')?.classList.add('is-tp');
    const pick = (id) => { sheet.close(); onPick(id); };
    const row = (t) => {
        const name = chipName(t);
        const mm = bit ? mmOf(t) : null;
        const was = bit ? wasOf(t) : null;
        const run = ran(t.id);
        return el('div', { class: `tp-row${t.id === value ? ' is-on' : ''}` }, [
            el('button', { type: 'button', class: 'tp-main', 'aria-pressed': String(t.id === value), onclick: () => pick(t.id) }, [
                pic(kind, 40),
                el('span', { class: 'tp-tx' }, [
                    el('strong', { text: name }),
                    el('small', { text: bit ? `${mm ?? '?'} mm${was !== null ? `, was ${was}` : ''} · ${run > 0 ? `${ft(run)} ft run` : 'new'}` : hammerText(run, t, limits) }),
                    bit ? bitBar(mm, t, limits) : hammerBar(run, t, limits)
                ])
            ]),
            canChange ? el('button', { type: 'button', class: 'tp-bin', 'aria-label': `Take out ${name}`, onclick: () => takeOut(app, t, { run, mm: t.id === value ? mm : was ?? mm, onDone: (how) => { onGone?.(t, how); paint(); } }) }, [icon('trash-2')]) : null
        ]);
    };
    function paint() {
        const rows = sortTools(list(), kind, { mmOf, ran });
        sheet.body.replaceChildren(...[
            ...rows.map(row),
            rows.length ? null : el('p', { class: 'tt-empty', text: bit ? 'No bits on this rig yet.' : 'No hammers on this rig yet.' }),
            canChange ? el('button', { type: 'button', class: 'tp-add', onclick: () => addTool(app, { kind, rigId, limits, onSaved: (t) => pick(t.id) }) }, [icon('plus'), el('span', { text: bit ? 'Add new bit' : 'Add new hammer' })])
                : rows.length ? null : el('p', { class: 'tt-hint', text: 'The owner adds them in Stock.' })
        ].filter(Boolean));
        paintIcons();
    }
    paint();
    return sheet;
}

/** The bin: what happened to it? Nothing is lost by a wrong tap: only "Added by mistake" deletes. */
export function takeOut(app, t, { run = 0, mm = null, onDone } = {}) {
    const bit = t.tool === 'bit';
    const name = chipName(t);
    let how = 'finished';
    let place = 'godown';
    let problem = '';
    let withExpense = true;
    const exp = Number(t.price) > 0 ? linkedExpense(storage.getList(STORAGE_KEYS.cash), t) : null;
    const sheet = openSheet({ title: `Take out ${name}?`, sub: [mm ? `${mm} mm` : '', run > 0 ? `${ft(run)} ft run` : 'Not used yet'].filter(Boolean).join(' · '), ic: bit ? 'drill' : 'hammer' });
    sheet.body.closest('.tt-sheet')?.classList.add('is-tp');
    const card = (key, art, title, sub, more = null) => el('div', { class: `tp-why${how === key ? ' is-on' : ''}` }, [
        el('button', { type: 'button', role: 'radio', 'aria-checked': String(how === key), class: 'tp-whyb', onclick: () => { how = key; paint(); } }, [
            slot3d('tp-pic', art, 38), el('span', { class: 'tp-tx' }, [el('strong', { text: title }), el('small', { text: sub })]), el('span', { class: 'tp-dot', 'aria-hidden': 'true' }, [icon('check')])
        ]),
        how === key ? more : null
    ]);
    function paint() {
        sheet.body.replaceChildren(...[
            card('finished', 'file-check', 'It is finished', 'Out of the list. Its feet stay in reports.'),
            card('given', 'store', bit ? 'Given to the dealer or godown' : 'Given to the godown or office', 'Out of the list until it comes back.', el('div', { class: 'tp-more' }, [
                seg('tpPlace', bit ? [{ key: 'godown', label: 'Godown' }, { key: 'dealer', label: 'Dealer' }] : [{ key: 'godown', label: 'Godown' }, { key: 'office', label: 'Office' }], place, (k) => { place = k; paint(); }),
                bit && place === 'dealer' ? el('div', { class: 'tp-chips', role: 'radiogroup', 'aria-label': 'Problem' }, BIT_PROBLEMS.map((p) => el('button', { type: 'button', role: 'radio', 'aria-checked': String(p === problem), class: p === problem ? 'is-on' : '', text: p, onclick: () => { problem = p; paint(); } }))) : null
            ])),
            isOwnerOrLocal() ? card('mistake', 'trash-2', 'Added by mistake', run > 0 ? 'Deleted fully, also from the bores it drilled.' : 'Deleted fully.', exp ? el('div', { class: 'tp-more' }, [
                el('p', { class: 'tt-hint', text: `Its price ${inr(t.price)} is in Expenses.` }),
                seg('tpExp', [{ key: 'yes', label: 'Take it off' }, { key: 'no', label: 'Keep it' }], withExpense ? 'yes' : 'no', (k) => { withExpense = k === 'yes'; })
            ]) : null) : null,
            el('div', { class: 'wk-foot tp-foot' }, [btn('Take it out', { kind: 'pri', cls: 'tt-wide tp-out', onclick: go }), btn('Cancel', { cls: 'tt-wide', onclick: () => sheet.close() })])
        ].filter(Boolean));
        paintIcons();
    }
    function go() {
        const now = readTools().find((x) => x.id === t.id);
        if (!now) { sheet.close(); onDone?.('mistake'); return; } // gone already (another phone)
        let ok;
        if (how === 'mistake') ok = dropTool(app, now, !!exp && withExpense);
        else {
            let next;
            if (how === 'finished') next = finishTool(now, { reason: 'Life over' });
            else if (place === 'dealer') {
                const r = sendToDealer(now, { problem, mm });
                if (r.error) { sheet.say(r.error); return; }
                next = r.tool;
            } else next = parkTool(now, place);
            ok = saveTools(app, readTools().map((x) => (x.id === now.id ? next : x)));
        }
        if (!ok) { sheet.say('Could not save. Try again.'); return; }
        changed();
        sheet.close();
        onDone?.(how);
    }
    paint();
    return sheet;
}

/** Short form: number, size, price, money. "More details" = the full purchase bill with what was typed. */
export function addTool(app, { kind, rigId = null, limits, onSaved }) {
    const bit = kind === 'bit';
    const money = canExpense();
    let pay = 'paid';
    let size = '6.5';
    let dealer = '';
    let done = false;
    const code = input('tpCode', { type: 'text', maxlength: '40', autocapitalize: 'characters', placeholder: bit ? 'e.g. KB-1032' : 'If it has one' });
    const brand = input('tpBrand', { type: 'text', maxlength: '60', placeholder: 'e.g. Mission' });
    const mm = input('tpMm', { type: 'number', inputmode: 'decimal', step: '0.5', min: '100', max: '300', value: String(limits.newBitMm) });
    const price = input('tpPrice', { type: 'number', inputmode: 'numeric', step: '1', min: '0', placeholder: 'Optional' });
    const from = dealerLine(app, { kind, onChange: (n) => { dealer = n; } });
    const fromBox = el('div', { hidden: true }, [el('span', { class: 'lg-lab', text: 'Bought from' }), from.el]);
    const hint = el('p', { class: 'tt-hint' });
    const paintPay = () => {
        fromBox.hidden = pay !== 'later';
        hint.textContent = pay === 'later' ? 'You owe this dealer the price.' : pay === 'none' ? 'Only the price is kept. Nothing goes to Expenses.' : money ? 'The price goes to Expenses (cash). Leave it empty if you bought it long ago.' : 'Leave the price empty if it was bought long ago.';
    };
    const rigName = rigId && visibleRigs().length > 1 ? rigById(rigId)?.name : '';
    const sheet = openSheet({ title: bit ? 'Add new bit' : 'Add new hammer', sub: rigName ? `Into Stock of ${rigName}` : 'Into your Stock', ic: bit ? 'drill' : 'hammer' });
    sheet.body.closest('.tt-sheet')?.classList.add('is-tp');
    const f = (id, text, box) => el('div', { class: 'tp-f' }, [el('label', { class: 'lg-lab', for: id, text }), box]);
    const brands = bit ? [] : knownBrands(readTools(), 'hammer').slice(0, 4);
    const pays = money ? [{ key: 'paid', label: 'Paid' }, { key: 'later', label: 'Pay later' }, { key: 'none', label: 'No expense' }] : [{ key: 'paid', label: 'Paid' }, { key: 'later', label: 'Pay later' }];
    sheet.body.append(...[
        bit ? null : f('tpBrand', 'Brand', brand),
        brands.length ? el('div', { class: 'tp-chips' }, brands.map((b) => el('button', { type: 'button', text: b, onclick: () => { brand.value = b; } }))) : null,
        bit ? null : el('div', { class: 'tp-f' }, [el('span', { class: 'lg-lab', text: 'Size' }), seg('tpSize', TOOL_SIZES, size, (k) => { size = k; })]),
        bit ? f('tpCode', 'Bit number', code) : null,
        el('div', { class: 'lg-half' }, [bit ? f('tpMm', 'Size (mm)', mm) : f('tpCode', 'Number', code), f('tpPrice', 'Price (₹)', price)]),
        el('div', { class: 'tp-f' }, [el('span', { class: 'lg-lab', text: 'Money' }), seg('tpPay', pays, pay, (k) => { pay = k; paintPay(); })]),
        fromBox, hint,
        el('div', { class: 'wk-foot tp-foot' }, [
            btn('Save and use in this bore', { kind: 'pri', cls: 'tt-wide tp-save', onclick: save }),
            btn('More details: dealer, date, bill no.', { cls: 'tt-wide', onclick: () => openBuyBill(app, {
                rigId, kind, dealer, other: false, prefill: { code: code.value, mm: mm.value, price: price.value, brand: brand.value, size },
                onSaved: (res) => { const t = (res?.tools || []).find((x) => x.tool === kind); if (t) { done = true; sheet.close(); onSaved(t); } }
            }) })
        ])
    ].filter(Boolean));
    function save() {
        if (done) return; // two quick taps = one purchase
        const cost = Number(price.value) || 0;
        const later = pay === 'later' && cost > 0;
        if (pay === 'later' && !cost) { sheet.say('Enter the price you will pay later.'); return; }
        const date = todayYmd();
        const buyId = newBuyId();
        const res = makeBuy({ dealer: pay === 'later' ? dealer : '', date, payLater: later, buyId, rigId: rigId || 'local', items: [{ tool: kind, size: bit ? '6.5' : size, brand: bit ? '' : brand.value, code: code.value, newMm: bit ? mm.value : null, price: price.value }] }, { tools: readTools() });
        if (res.error) { sheet.say(res.error); return; }
        const t = res.tools[0];
        const cash = [];
        if (money && pay === 'paid' && cost > 0) {
            const r = makeEntry({ type: 'expense', category: toolCat({ [kind]: 1 }).key, amount: t.price, paidBy: 'cash', date, note: `${bit ? 'Bit' : 'Hammer'} ${chipName(t)}`, rigId: rigId && rigId !== 'local' ? rigId : null }, { me: currentUser() || LOCAL_HOLDER, cats: withBuyCats(app?.brand) });
            if (r.error) { sheet.say(r.error); return; }
            cash.push({ ...r.entry, dealer: '', buyId });
        }
        if (!savePurchase(app, STORAGE_KEYS.tools, res.tools, cash)) { sheet.say('Could not save. Nothing was saved, try again.'); return; }
        done = true;
        window.dispatchEvent(new CustomEvent('drillrig:tool-saved'));
        changed();
        sheet.close();
        app?.showToast?.(`✅ ${chipName(t)} added${cash.length ? ` · ${inr(t.price)} in Expenses` : later ? ` · ${inr(t.price)} to pay ${dealer}` : ''}`);
        onSaved(t);
    }
    paintPay();
    paintIcons();
    return sheet;
}
