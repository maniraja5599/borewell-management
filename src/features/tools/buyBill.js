// Buy a bit, or buy a hammer: one form for each (owner, 25 Dec 2026, canvas boards 13-15: "bit and hammer never in one
// place"). Bought from → the bit (Bit ID, brand, new size, price) or the hammer (size, brand, price, number) → "Add one
// more" → bill no., date → Paid now / To pay later → Save. The last price and brand are filled in. After saving, a shop
// that sold the other one too: "Bought a hammer there too?" opens the other form with the shop, bill no. and date.
//   openBuyBill(app, { kind: 'bit' | 'hammer', rigId, dealer, feet, onSaved, askRig, prefill, onTab, date, billNo, other })
// onTab = opened from Add purchase: the tabs on top (stock/buyTabs.js). prefill = typed already in Work details.
// draft / onTab(tab, shop, typed): another tab and back, what was typed is still there (owner, 29 Dec 2026).
// other: false = no "there too?" after saving. Logic: buyMath.js; how it is paid: cash/payPart.js.
import { STORAGE_KEYS, storage } from '../../data/storage.js';
import { rigById, visibleRigs } from '../../cloud/access.js';
import { rigPick } from '../../ui/rigPick.js';
import { el, btn, input, seg, openSheet } from '../../ui/sheet.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { svg3d } from '../../ui/icons3d.js';
import { todayYmd } from '../workers/workersMath.js';
import { payPart, savePurchase, newBuyId, canExpense, toolCat } from '../cash/payPart.js';
import { dealerLine } from '../dealers/dealerPick.js';
import { dealerNamesNow } from '../dealers/dealerStore.js';
import { buyTabs } from '../stock/buyTabs.js';
import { TOOL_SIZES, NEW_BIT_MM, knownBrands } from './toolsMath.js';
import { brandStats } from './toolLife.js';
import { suggestPrice, checkItem, makeBuy, billTotal, itemsText } from './buyMath.js';

const readTools = () => storage.getList(STORAGE_KEYS.tools) || [];
const inr = (n) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;
const PIC = { bit: 'drill', hammer: 'hammer' };
const pic = (kind, size = 40) => { const s = el('span', { class: 'bb-pic', 'aria-hidden': 'true' }); s.innerHTML = svg3d(PIC[kind], size); return s; };
export { canExpense };
/** Shop names for the lists under a text box. */
export const dealersOf = (app) => dealerNamesNow(app);

export function openBuyBill(app, { kind = 'bit', rigId = null, dealer: startDealer = '', feet = {}, onSaved, askRig = false, prefill = null, onTab = null, date = '', billNo = '', other = true, draft: was = null } = {}) {
    const bit = kind === 'bit';
    let dealer = startDealer || '';
    let items = was?.items || [];
    let done = false;
    let hSize = was?.size || (!bit && prefill?.size ? prefill.size : '6.5');
    let priceAuto = false; // the price in the box came from the last one, not from the person

    const billIn = input('bbBill', { type: 'text', maxlength: '30', placeholder: 'Optional', value: was?.billNo || billNo });
    const dateIn = input('bbDate', { type: 'date', value: was?.date || date || todayYmd(), max: todayYmd() });
    const from = dealerLine(app, { value: dealer, kind, onChange: (n) => { dealer = n; if (priceAuto) fillPrice(); paintNow(); } });
    const cashRigId = () => (rigId && rigId !== 'local' ? rigId : null);
    const brandIn = input('bbBrand', { type: 'text', maxlength: '60', placeholder: 'e.g. Mission' });
    const codeIn = input('bbCode', { type: 'text', maxlength: '40', placeholder: bit ? 'e.g. KB-1031' : 'Optional', autocapitalize: 'characters' });
    const priceIn = input('bbPrice', { type: 'number', inputmode: 'numeric', min: '0', step: '1', placeholder: bit ? '9200' : '48000' });
    const mmIn = input('bbMm', { type: 'number', inputmode: 'decimal', min: '50', max: '400', step: '0.5', value: String(NEW_BIT_MM['6.5']) });
    // Hidden from the eye, seen by the "Changes not saved" check: the items added so far.
    const itemsMark = el('input', { type: 'text', class: 'bb-mark', tabindex: '-1', 'aria-hidden': 'true', readonly: true, value: '0' });

    const sheet = openSheet({
        title: onTab ? 'New purchase' : bit ? 'Buy a bit' : 'Buy a hammer', sub: !askRig && visibleRigs().length > 1 ? rigById(rigId)?.name || '' : '', ic: PIC[kind],
        save: { text: 'Save', head: false, onSave: () => saveBill() } // one Save, at the bottom (owner, 19 Dec 2026)
    });

    const size = () => (bit ? '6.5' : hSize);
    const brandNow = () => brandIn.value.replace(/\s+/g, ' ').trim();
    /** The last price of this brand and size, from this shop first. */
    function fillPrice() {
        const p = brandNow() ? suggestPrice(readTools(), { kind, size: size(), brand: brandNow(), dealer }) : null;
        if (!priceIn.value || priceAuto) { priceIn.value = p ? String(p) : ''; priceAuto = Boolean(p); }
    }
    /** Is something in the boxes that belongs to the purchase? The first one always; "one more" only once it is typed. */
    const typed = () => Boolean(codeIn.value.trim() || (!bit && (brandNow() || priceIn.value)));
    let taken = false; // saving: what is in the boxes is in the list already, never counted twice
    const counts = () => !taken && (!items.length || typed());
    const draft = () => ({ tool: kind, size: size(), brand: brandNow(), code: codeIn.value, newMm: bit ? mmIn.value : null, price: priceIn.value });
    const total = () => billTotal(items) + (counts() ? billTotal([draft()]) : 0);
    const count = () => items.length + (counts() ? 1 : 0);

    function setBrand(b) { brandIn.value = b; fillPrice(); paintNow(); }
    priceIn.addEventListener('input', () => { priceAuto = false; paintNow(); });
    brandIn.addEventListener('input', () => paintNow());
    brandIn.addEventListener('change', () => { fillPrice(); paintNow(); });
    codeIn.addEventListener('input', () => paintNow());

    function itemRow(x, i) {
        const name = bit ? `Bit ${x.code}` : `Hammer ${TOOL_SIZES.find((s) => s.key === x.size)?.label || ''}`.trim();
        const sub = [x.brand, bit ? `${x.newMm || NEW_BIT_MM['6.5']} mm` : x.code ? `No. ${x.code}` : ''].filter(Boolean).join(' · ');
        return el('div', { class: 'bb-it' }, [
            pic(kind, 32),
            el('span', { class: 'bb-it-t' }, [el('b', { text: name }), sub ? el('small', { text: sub }) : null]),
            el('strong', { class: 'bb-it-p', text: x.price ? inr(x.price) : '—' }),
            el('button', { type: 'button', class: 'bb-x', 'aria-label': `Remove ${name}`, onclick: () => { items.splice(i, 1); markChanged(); render(); } }, [icon('x')])
        ]);
    }
    const markChanged = () => { itemsMark.value = String(items.length); sheet.body.dispatchEvent(new Event('input', { bubbles: true })); };

    const headSub = el('small', {});
    const chips = el('div', { class: 'tp-chips bb-brands', role: 'group', 'aria-label': 'Brands you bought before' });
    const pay = payPart(app, { id: 'bb', total, dealer: () => dealer, rig: cashRigId });
    const saveTxt = el('span', {});
    const go = el('button', { type: 'button', class: 'tt-btn is-pri bb-go', onclick: () => saveBill() }, [icon('check'), saveTxt]);
    const moreBtn = btn(`Add one more ${kind}`, { kind: 'soft', ic: 'plus', cls: 'tt-wide bb-more', onclick: () => addItem() });

    /** What follows the boxes while typing: nothing is drawn again, the keyboard stays open. */
    function paintNow() {
        const b = brandNow().toLowerCase();
        const st = b ? brandStats(readTools(), feet, kind, size()).find((s) => s.brand.toLowerCase() === b) : null;
        const last = b ? suggestPrice(readTools(), { kind, size: size(), brand: brandNow(), dealer }) : null;
        headSub.textContent = [last ? `Last one ${inr(last)}` : '', st ? `lasts ${st.avgFt.toLocaleString('en-IN')} ft` : ''].filter(Boolean).join(' · ') || (bit ? 'Number on the bit, brand and price' : 'Brand, size and price');
        for (const c of chips.children) { const on = c.textContent.toLowerCase() === b; c.classList.toggle('is-on', on); c.setAttribute('aria-pressed', String(on)); }
        const t = total();
        pay.refresh();
        pay.el.hidden = !(t > 0);
        saveTxt.textContent = [count() > 1 ? `Save ${count()} ${kind}s` : 'Save', t ? inr(t) : ''].filter(Boolean).join(count() > 1 ? ' · ' : ' ');
    }

    const f = (id, text, box) => el('div', { class: 'bb-f' }, [el('label', { class: 'lg-lab', for: id, text }), box]);
    function render() {
        const rigs = visibleRigs();
        const brands = knownBrands(readTools(), kind).slice(0, 5);
        chips.hidden = !brands.length;
        chips.replaceChildren(...brands.map((b) => el('button', { type: 'button', text: b, onclick: () => setBrand(b) })));
        sheet.body.replaceChildren(...[
            onTab ? buyTabs(kind, (k) => { sheet.close(); onTab(k, dealer, { items, size: hSize, code: codeIn.value, brand: brandIn.value, mm: mmIn.value, price: priceAuto ? '' : priceIn.value, billNo: billIn.value, date: dateIn.value }); }) : null,
            el('div', { class: 'lg-stack' }, [
            askRig && rigs.length > 1 ? rigPick('bbRig', rigs.map((r) => ({ key: r.id, label: r.name })), rigId, (k) => { rigId = k; paintNow(); }, { title: 'For which rig?' }) : null,
            el('div', {}, [el('span', { class: 'lg-lab', text: 'Bought from' }), from.el]),
            ...items.map(itemRow),
            el('div', { class: 'bb-form' }, [
                el('div', { class: 'bb-head' }, [pic(kind), el('span', { class: 'bb-it-t' }, [el('b', { text: bit ? 'Bit 6.5″' : 'Hammer' }), headSub])]),
                bit ? null : seg('bbHSize', TOOL_SIZES, hSize, (v) => { hSize = v; fillPrice(); paintNow(); }),
                bit ? el('div', { class: 'lg-half' }, [f('bbCode', 'Bit ID', codeIn), f('bbBrand', 'Brand', brandIn)]) : el('div', { class: 'lg-half' }, [f('bbBrand', 'Brand', brandIn), f('bbPrice', 'Price (₹)', priceIn)]),
                chips,
                bit ? el('div', { class: 'lg-half' }, [f('bbMm', 'New size (mm)', mmIn), f('bbPrice', 'Price (₹)', priceIn)]) : f('bbCode', 'Hammer number', codeIn)
            ]),
            moreBtn,
            el('div', { class: 'lg-half' }, [f('bbBill', 'Bill no.', billIn), f('bbDate', 'Date', dateIn)]),
            pay.el,
            el('div', { class: 'bb-foot' }, [go]),
            itemsMark
            ].filter(Boolean))
        ].filter(Boolean));
        paintNow();
        paintIcons();
    }

    /** The boxes → one checked item in the list. true = added. */
    function take() {
        const r = checkItem(draft(), { dealer, date: dateIn.value, rigId: rigId || 'local', tools: readTools(), items: items.map((x) => ({ ...x, status: 'active' })) });
        if (r.error) { sheet.say(r.error); return false; }
        const { tool, size: s, brand, code, newMm, price } = r.tool;
        items.push({ tool, size: s, brand, code, newMm, price });
        return true;
    }
    function addItem() {
        if (!take()) return;
        sheet.say('');
        codeIn.value = '';
        // The next bit is mostly the same brand and price; a second hammer is typed new.
        if (!bit) { brandIn.value = ''; priceIn.value = ''; priceAuto = false; }
        markChanged();
        render();
        (bit ? codeIn : brandIn).focus();
    }

    function saveBill() {
        if (done) return; // two quick taps = one bill
        const before = items.length;
        if (counts() && !take()) return;
        taken = true;
        const back = () => { taken = false; items.length = before; paintNow(); };
        const sum = billTotal(items);
        const buyId = newBuyId();
        const paid = sum > 0 ? pay.entries({ date: dateIn.value, note: `${dealer ? `${dealer} · ` : ''}${itemsText(items)}`, cat: toolCat({ [kind]: items.length }), buyId }) : { payLater: false, cash: [], text: '' };
        if (paid.error) { back(); sheet.say(paid.error); return; }
        const res = makeBuy({ dealer, date: dateIn.value, items, payLater: paid.payLater, billNo: billIn.value, buyId, rigId: rigId || 'local' }, { tools: readTools() });
        if (res.error) { back(); sheet.say(res.error); return; }
        if (!savePurchase(app, STORAGE_KEYS.tools, res.tools, paid.cash)) { back(); sheet.say('Could not save. Nothing was saved, try again.'); return; }
        done = true;
        setTimeout(() => {
            window.dispatchEvent(new CustomEvent('drillrig:tool-saved'));
            window.dispatchEvent(new CustomEvent('drillrig:tools-changed'));
            window.dispatchEvent(new CustomEvent('drillrig:stock-changed'));
        }, 0);
        sheet.close();
        onSaved?.(res);
        if (other && dealer) thereToo({ what: items.length === 1 ? items[0].code || items[0].brand : itemsText(items), sum, text: paid.text });
        else app?.showToast?.(`✅ ${itemsText(items)} saved · ${paid.text || inr(sum)}`);
    }

    /** "Bit saved. Bought a hammer there too?" */
    function thereToo({ what, sum, text }) {
        const next = bit ? 'hammer' : 'bit';
        const s = openSheet({ title: `${bit ? 'Bit' : 'Hammer'}${items.length > 1 ? 's' : ''} saved`, sub: [what, sum ? inr(sum) : '', dealer].filter(Boolean).join(' · '), ic: PIC[kind] });
        s.body.append(...[
            text ? el('p', { class: 'lg-hint bb-done', text }) : null,
            el('button', { type: 'button', class: 'bb-too', onclick: () => { s.close(); openBuyBill(app, { kind: next, rigId, dealer, feet, date: dateIn.value, billNo: billIn.value, onSaved, other: false }); } }, [
                pic(next), el('span', { class: 'bb-it-t' }, [el('b', { text: `Bought a ${next} there too?` }), el('small', { text: 'Shop, bill no. and date are filled in' })]), el('span', { class: 'bb-too-go', text: 'Add' })
            ]),
            btn('Done', { kind: 'pri', cls: 'tt-wide', onclick: () => s.close() })
        ].filter(Boolean));
        paintIcons();
    }

    const typedNow = was || prefill;
    codeIn.value = typedNow?.code || '';
    if (typedNow?.mm) mmIn.value = typedNow.mm;
    brandIn.value = typedNow?.brand?.trim() || knownBrands(readTools(), kind)[0] || '';
    if (typedNow?.price) priceIn.value = typedNow.price; else fillPrice();
    if (items.length) itemsMark.value = String(items.length);
    render();
    if (bit && !codeIn.value) setTimeout(() => codeIn.focus(), 60);
    return sheet;
}
