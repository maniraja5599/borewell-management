// Bits & hammers purchase bill (owner pick P1, canvas BitDealer2, 15 Dec 2026):
// FROM (distributor cards) → ITEMS (+ Bit / + Hammer, brand tiles, price filled from the last
// one) → Paid now / Pay later → total bar → Save bill. Logic: buyMath.js.
// + Bit / + Hammer open a small popup on top (owner pick Q1-A, canvas StaffBits, 16 Dec 2026)
// instead of a form inside the list. Work details can open this bill straight at that popup
// (start: 'bit' | 'hammer', Q1-B) and pick the new tool when it is saved.
import { STORAGE_KEYS, storage } from '../../data/storage.js';
import { can, isOwnerOrLocal, currentUser } from '../../cloud/access.js';
import { el, btn, input, seg, openSheet } from '../../ui/sheet.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { todayYmd } from '../workers/workersMath.js';
import { makeEntry, LOCAL_HOLDER, categories } from '../cash/cashMath.js';
import { TOOL_SIZES, NEW_BIT_MM, knownBrands, shortDate } from './toolsMath.js';
import { brandStats } from './toolLife.js';
import {
    TOOL_CAT, dealerNames, lastFrom, suggestPrice, checkItem, makeBuy, billTotal, itemsText, initials, nameColor
} from './buyMath.js';

const readTools = () => storage.getList(STORAGE_KEYS.tools) || [];
const readCash = () => storage.getList(STORAGE_KEYS.cash) || [];
const inr = (n) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;
const save = (app, key, list) => (app?.saveToStorage ? app.saveToStorage(key, list) : (storage.setList(key, list), true));
export const canExpense = () => isOwnerOrLocal() || can('expenses');
/** Distributors for chips / cards (bits & hammers + the owner's saved list). */
export const dealersOf = (app) => dealerNames({ tools: readTools(), saved: app?.brand?.dealers || [] });

export function openBuyBill(app, { rigId = null, dealer: startDealer = '', feet = {}, onSaved, start = null } = {}) {
    let dealer = startDealer || '';
    let items = [];
    let adding = null; // 'bit' | 'hammer' | null — the item popup is open
    let itemSheet = null;
    let payLater = false;
    let toExp = canExpense();
    // item form state
    let brand = '';
    let hSize = '6.5';
    let priceAuto = false;

    const dateIn = input('bbDate', { type: 'date', value: todayYmd(), max: todayYmd() });
    const newDealerIn = input('bbDealerNew', { type: 'text', maxlength: '60', placeholder: 'Distributor name', 'aria-label': 'New distributor name', hidden: true });
    newDealerIn.oninput = () => { dealer = newDealerIn.value.replace(/\s+/g, ' ').trim(); paintFoot(); };
    const newBrandIn = input('bbBrandNew', { type: 'text', maxlength: '60', placeholder: 'Brand (company)', 'aria-label': 'New brand', hidden: true });
    const codeIn = input('bbCode', { type: 'text', maxlength: '40', placeholder: 'e.g. KB-1031', autocapitalize: 'characters', 'aria-label': 'Bit ID' });
    const priceIn = input('bbPrice', { type: 'number', inputmode: 'numeric', min: '0', step: '1', placeholder: '9200', 'aria-label': 'Price' });
    const mmIn = input('bbMm', { type: 'number', inputmode: 'decimal', min: '50', max: '400', step: '0.5', value: String(NEW_BIT_MM['6.5']), 'aria-label': 'New size in mm' });
    priceIn.oninput = () => { priceAuto = false; };
    // Hidden from the eye, seen by the "Changes not saved" check: the items in the bill.
    const itemsMark = el('input', { type: 'text', class: 'bb-mark', tabindex: '-1', 'aria-hidden': 'true', readonly: true, value: '0' });

    const sheet = openSheet({
        title: 'New purchase', sub: 'Bits & hammers', ic: 'shopping-cart',
        // one Save (owner, 19 Dec 2026, like Work details): only the bottom "Save bill"; the head has ✕
        save: { text: 'Save', head: false, onSave: () => saveBill() }
    });

    const lab = (t, extra) => el('div', { class: 'sh-lab bb-lab' }, [el('span', { text: t }), extra || null]);
    const markChanged = () => { itemsMark.value = String(items.length); sheet.body.dispatchEvent(new Event('input', { bubbles: true })); };

    function pickBrand(b) {
        brand = b;
        newBrandIn.hidden = true;
        const p = suggestPrice(readTools(), { kind: adding, size: adding === 'bit' ? '6.5' : hSize, brand: b, dealer });
        if (p && (!priceIn.value || priceAuto)) { priceIn.value = String(p); priceAuto = true; }
        paintItem();
    }

    /** The small "Add a bit / hammer" popup on top of the bill. */
    function openItem(kind) {
        if (itemSheet) return;
        adding = kind;
        brand = knownBrands(readTools(), kind)[0] || '';
        codeIn.value = '';
        priceIn.value = '';
        priceAuto = false;
        newBrandIn.hidden = true;
        itemSheet = openSheet({
            title: kind === 'bit' ? 'Add a bit' : 'Add a hammer',
            sub: dealer ? `From ${dealer}` : 'Bits & hammers', ic: kind === 'bit' ? 'drill' : 'hammer',
            onClose: () => {
                itemSheet = null; adding = null; brand = ''; priceIn.value = ''; priceAuto = false; codeIn.value = '';
                mmIn.value = String(NEW_BIT_MM['6.5']);
                render();
            }
        });
        itemSheet.body.closest('.tt-sheet')?.classList.add('bb-item-sheet');
        if (brand) pickBrand(brand); else paintItem();
        if (kind === 'bit') setTimeout(() => codeIn.focus(), 60);
    }
    function paintItem() {
        if (!itemSheet) return;
        itemSheet.body.replaceChildren(itemForm());
        paintIcons();
    }

    function dealerCards() {
        const names = dealersOf(app);
        const tools = readTools();
        const card = (name) => {
            const last = lastFrom(tools, name);
            const on = dealer && name.toLowerCase() === dealer.toLowerCase();
            return el('button', { type: 'button', class: `bb-dc${on ? ' is-on' : ''}`, 'aria-pressed': String(Boolean(on)), onclick: () => { dealer = name; newDealerIn.hidden = true; newDealerIn.value = ''; render(); } }, [
                el('span', { class: 'bb-ini', style: `background:${nameColor(name)}`, text: initials(name) }),
                el('b', { text: name }),
                el('small', { text: last ? `Last ${shortDate(last.date).replace(/ \d{4}$/, '')}${last.brand && last.price ? ` · ${last.brand} ${inr(last.price)}` : ''}` : 'Not bought yet' })
            ]);
        };
        const typed = dealer && !names.some((n) => n.toLowerCase() === dealer.toLowerCase());
        return [
            lab('FROM'),
            el('div', { class: 'bb-dz' }, [
                ...names.map(card),
                el('button', { type: 'button', class: `bb-dc is-new${typed || !newDealerIn.hidden ? ' is-on' : ''}`, onclick: () => { newDealerIn.hidden = false; render(); newDealerIn.focus(); } }, [
                    el('span', { class: 'bb-ini is-plus' }, [icon('plus')]), el('b', { text: typed ? dealer : 'New' }), el('small', { text: 'distributor' })
                ])
            ]),
            newDealerIn
        ];
    }

    function itemRow(x, i) {
        const name = x.tool === 'bit' ? `${x.brand ? `${x.brand} bit` : 'Bit'} · ${x.code}` : `${x.brand} hammer ${TOOL_SIZES.find((s) => s.key === x.size)?.label || ''}`;
        const sub = x.tool === 'bit' ? `${x.newMm || NEW_BIT_MM['6.5']} mm · 6.5″` : (x.code ? `No. ${x.code}` : 'No number');
        return el('div', { class: 'bb-it' }, [
            el('span', { class: 'bb-bl', style: `background:${nameColor(x.brand || x.tool)}`, text: String(x.brand || x.tool).slice(0, 3).toUpperCase() }),
            el('span', { class: 'bb-it-t' }, [el('b', { text: name }), el('small', { text: sub })]),
            el('strong', { class: 'bb-it-p', text: x.price ? inr(x.price) : '—' }),
            el('button', { type: 'button', class: 'bb-x', 'aria-label': `Remove ${name}`, onclick: () => { items.splice(i, 1); markChanged(); render(); } }, [icon('x')])
        ]);
    }

    function itemForm() {
        const kind = adding;
        const tools = readTools();
        const size = kind === 'bit' ? '6.5' : hSize;
        const stats = brandStats(tools, feet, kind, size);
        const brands = knownBrands(tools, kind).slice(0, 5);
        const tile = (b) => {
            const st = stats.find((s) => s.brand.toLowerCase() === b.toLowerCase());
            const here = dealer ? suggestPriceHere(tools, kind, size, b) : null;
            return el('button', { type: 'button', class: `bb-bt${brand && brand.toLowerCase() === b.toLowerCase() ? ' is-on' : ''}`, onclick: () => pickBrand(b) }, [
                el('b', { text: b }),
                el('small', { text: [st ? `Lasts ${st.avgFt.toLocaleString('en-IN')} ft` : null, here ? `Last ${inr(here)} here` : (dealer ? 'Not bought here yet' : null)].filter(Boolean).join(' · ') || ' ' })
            ]);
        };
        const typedBrand = brand && !brands.some((b) => b.toLowerCase() === brand.toLowerCase());
        newBrandIn.oninput = () => { brand = newBrandIn.value.replace(/\s+/g, ' ').trim(); };
        if (typedBrand) { newBrandIn.hidden = false; newBrandIn.value = brand; }
        codeIn.placeholder = kind === 'bit' ? 'e.g. KB-1031' : 'If it has one';
        codeIn.setAttribute('aria-label', kind === 'bit' ? 'Bit ID' : 'Hammer number');
        return el('div', { class: 'bb-form is-pop' }, [
            kind === 'hammer' ? seg('bbHSize', TOOL_SIZES, hSize, (v) => { hSize = v; if (brand) pickBrand(brand); }) : null,
            el('div', { class: 'sh-lab', text: 'BRAND' }),
            el('div', { class: 'bb-bts' }, [
                ...brands.map(tile),
                el('button', { type: 'button', class: `bb-bt is-new${typedBrand || !newBrandIn.hidden ? ' is-on' : ''}`, onclick: () => { brand = ''; newBrandIn.hidden = false; newBrandIn.value = ''; paintItem(); newBrandIn.focus(); } }, [el('b', { text: '+ New brand' })])
            ]),
            newBrandIn,
            el('div', { class: 'bb-row' }, [
                el('label', { class: 'bb-f is-grow' }, [el('span', { text: kind === 'bit' ? 'Bit ID' : 'Hammer number (optional)' }), codeIn]),
                el('label', { class: 'bb-f is-price' }, [el('span', { text: 'Price ₹' }), priceIn])
            ]),
            kind === 'bit' ? el('label', { class: 'bb-f is-mm' }, [el('span', { text: 'New size (mm)' }), mmIn]) : null,
            priceAuto && brand ? el('p', { class: 'bb-hint', text: `Price filled from your last ${brand} ${kind}. Change it if it is different.` }) : null,
            el('div', { class: 'tt-acts is-two' }, [
                kind === 'bit' ? btn('Add & next bit', { onclick: () => addItem(true) }) : btn('Cancel', { onclick: () => itemSheet?.close() }),
                btn('Add to bill', { kind: 'pri', ic: 'plus', onclick: () => addItem(false) })
            ])
        ]);
    }

    const suggestPriceHere = (tools, kind, size, b) => {
        const p = suggestPrice(tools.filter((t) => String(t.from || '').toLowerCase() === dealer.toLowerCase()), { kind, size, brand: b, dealer });
        return p || null;
    };

    function addItem(next) {
        const kind = adding;
        const item = {
            tool: kind, size: kind === 'bit' ? '6.5' : hSize, brand, code: codeIn.value,
            newMm: kind === 'bit' ? mmIn.value : null, price: priceIn.value
        };
        const r = checkItem(item, { dealer, date: dateIn.value, rigId: rigId || 'local', tools: readTools(), items: items.map((x) => ({ ...x, status: 'active' })) });
        if (r.error) { itemSheet?.say(r.error); return; }
        items.push({ tool: r.tool.tool, size: r.tool.size, brand: r.tool.brand, code: r.tool.code, newMm: r.tool.newMm, price: r.tool.price });
        codeIn.value = '';
        markChanged();
        if (!next) { itemSheet?.close(); return; } // closing draws the bill again
        render();
        paintItem();
        itemSheet?.say(`Added ${r.tool.code || 'the bit'} · ${items.length} in the bill`, true);
        setTimeout(() => codeIn.focus(), 30);
    }

    const totalEl = el('b', {});
    const totalSub = el('span', {});
    function paintFoot() {
        const t = billTotal(items);
        totalEl.textContent = inr(t);
        totalSub.textContent = !items.length ? 'Add a bit or a hammer'
            : `${itemsText(items)} · ${payLater ? `to pay${dealer ? ` ${dealer}` : ''}` : toExp && canExpense() && t > 0 ? 'goes to Expenses' : 'paid'}`;
    }

    function render() {
        const kids = [
            ...dealerCards(),
            lab('ITEMS', el('span', { class: 'bb-date' }, [dateIn])),
            ...items.map(itemRow),
            el('div', { class: 'bb-add' }, [
                btn('Bit', { kind: 'soft', ic: 'plus', onclick: () => openItem('bit') }),
                btn('Hammer', { kind: 'soft', ic: 'plus', onclick: () => openItem('hammer') })
            ]),
            el('div', { class: 'sh-lab', text: 'PAYMENT' }),
            el('div', { class: 'sh-tabs bb-pay', role: 'radiogroup' }, [['now', 'Paid now'], ['later', 'Pay later']].map(([k, t]) => el('button', {
                type: 'button', class: `sh-tab${(k === 'later') === payLater ? ' is-on' : ''}`, 'aria-pressed': String((k === 'later') === payLater), text: t,
                onclick: () => { payLater = k === 'later'; render(); }
            }))),
            payLater ? el('p', { class: 'bb-hint', text: dealer ? `Added to what you owe ${dealer}. Pay it from Bits & hammers → Distributors.` : 'Choose who you bought from above.' })
                : canExpense() && billTotal(items) > 0 ? el('button', { type: 'button', class: `sh-toggle${toExp ? ' is-on' : ''}`, 'aria-pressed': String(toExp), onclick: () => { toExp = !toExp; render(); } }, [el('span', { class: 'sh-sw', 'aria-hidden': 'true' }), el('span', { text: 'Also add to Expenses (paid in cash)' })]) : null,
            el('div', { class: 'bb-foot' }, [
                el('div', { class: 'bb-foot-t' }, [totalEl, totalSub]),
                el('button', { type: 'button', class: 'bb-go', onclick: () => saveBill() }, [icon('check'), el('span', { text: 'Save bill' })])
            ]),
            itemsMark
        ];
        sheet.body.replaceChildren(...kids.filter(Boolean));
        paintFoot();
        paintIcons();
    }

    function saveBill() {
        // The item popup covers the bill, so an item is always Added (or the popup closed) first.
        if (itemSheet) return;
        const tools = readTools();
        const res = makeBuy({ dealer, date: dateIn.value, items, payLater, rigId: rigId || 'local' }, { tools });
        if (res.error) { sheet.say(res.error); return; }
        const total = billTotal(items);
        let exp = null;
        if (!payLater && toExp && canExpense() && total > 0) {
            const e = makeEntry({
                type: 'expense', category: TOOL_CAT.key, amount: total, paidBy: 'cash', date: dateIn.value,
                note: `${dealer ? `${dealer} · ` : ''}${itemsText(items)}`, rigId: rigId && rigId !== 'local' ? rigId : null
            }, { me: currentUser() || LOCAL_HOLDER, cats: [...categories(app.brand), TOOL_CAT] });
            if (e.error) { sheet.say(e.error); return; }
            exp = { ...e.entry, dealer: dealer || '', buyId: res.buyId };
        }
        // Expenses first, then the tools; if the tools cannot be saved the expense is taken back,
        // so there is never a half-saved bill (audit 15 Dec 2026).
        const cashBefore = readCash();
        if (exp && !save(app, STORAGE_KEYS.cash, [exp, ...cashBefore])) { sheet.say('Could not save. Nothing was saved, try again.'); return; }
        if (!save(app, STORAGE_KEYS.tools, [...res.tools, ...tools])) {
            if (exp) save(app, STORAGE_KEYS.cash, cashBefore);
            sheet.say('Could not save. Nothing was saved, try again.');
            return;
        }
        setTimeout(() => {
            window.dispatchEvent(new CustomEvent('drillrig:tool-saved'));
            window.dispatchEvent(new CustomEvent('drillrig:tools-changed'));
            window.dispatchEvent(new CustomEvent('drillrig:stock-changed'));
        }, 0);
        sheet.close();
        app?.showToast?.(`✅ ${itemsText(items)} saved · ${inr(total)}${payLater ? ` to pay${dealer ? ` ${dealer}` : ''}` : exp ? ' in Expenses' : ''}`);
        onSaved?.(res);
    }

    render();
    if (start === 'bit' || start === 'hammer') openItem(start);
    return sheet;
}
