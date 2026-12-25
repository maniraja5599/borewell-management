// Price while the customer is on the phone (owner, 25 Dec 2026, canvas board 20): the total for each depth from the company's
// own rate card, with casing pipe and bata. Send it on WhatsApp, make the quotation, or book a day.
import { el, countBox, seg, openSheet } from '../../ui/sheet.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { pickFrom } from '../../ui/ledger.js';
import { can, isOwnerOrLocal } from '../../cloud/access.js';
import { computeBillTotals } from '../../core/slabEngine.js';
import { SMALL_DIA, firstSmallCard, ownsFiveInch } from '../../core/boreSize.js';
import { DEPTH_SLABS_DEFINITION } from '../../config/constants.js';
import { DIAS } from './bookingMath.js';
import { canBook } from './bookingStore.js';
import { card, inr, wide } from './bookingKit.js';
import { openBookingForm } from './bookingForms.js';
import { overHalfBill } from './bookingBill.js';

const NEW = [300, 400, 500, 600, 700, 800];
const SMALL = [100, 200, 300, 400, 500, 600];
export const canPrice = () => isOwnerOrLocal() || can('bills');

/** The rate card for this bore size: the same one New Bill takes. */
export function cardForSize(app, dia) {
    const list = app.rateProfiles || [];
    if (dia === SMALL_DIA) return list.find((p) => p?.dia === SMALL_DIA) || firstSmallCard({ rates: app.getDefaultRateProfile?.()?.rates, bills: app.history || [], sample: DEPTH_SLABS_DEFINITION }) || app.getActiveRateProfile?.();
    const on = app.getActiveRateProfile?.();
    return on && !on.dia ? on : list.find((p) => p?.isDefault && !p.dia) || list.find((p) => p && !p.dia) || on;
}
/** One total (pure): the sum of New Bill itself. */
export function priceOf(rates = {}, { job = 'new', depth, old = 0, casing = 0, five = false } = {}) {
    const ft = Math.max(0, Number(casing) || 0);
    const r = computeBillTotals({ pvc7Rate: 0, pvc10Rate: 0, gstPercentage: 18, ...rates }, {
        drillingType: job === 'rebore' ? 'repair' : 'new', docType: 'QUOTATION', totalDepth: Number(depth) || 0, oldBoreDepth: job === 'rebore' ? Number(old) || 0 : 0,
        baseDrillingRate: Number(rates.baseDrillingRate) || 90, oldBoreRate: Number(rates.oldBoreRate) || 40,
        pvc5Length: five ? ft : 0, pvc7Length: five ? 0 : ft, pvc10Length: 0, gstEnabled: false, collarCapCost: 0, transportSurveyCost: 0, customExtraAmount: 0, discountAmount: 0, advancePaidAmount: 0, extraItems: [], paymentDiscount: 0
    });
    return Math.round(Number(r.grandTotal) || 0);
}

export function openPrice(app) {
    if (!canPrice()) { app.showToast?.('Ask the owner for "Make bills & take payments".'); return null; }
    const st = { job: 'new', dia: DIAS.includes(app.state?.boreDia) ? app.state.boreDia : '6.5"', casing: 40, old: 300, on: 0, more: [] };
    const sheet = openSheet({ title: 'Price', sub: 'From your own rate card', ic: 'price' });
    sheet.body.classList.add('bk');
    sheet.body.closest('.tt-sheet')?.classList.add('is-page');
    const small = () => st.dia === SMALL_DIA;
    const five = () => small() && !ownsFiveInch(app.getCasing1Name?.(), app.getCasing2Name?.());
    const rates = () => cardForSize(app, st.dia)?.rates || app.rates || {};
    const pipe = () => (five() ? { name: '5"', rate: Number(rates().pvc5Rate) || 300 } : { name: app.getCasing1ShortName?.() || '7"', rate: Number(rates().pvc7Rate) || 0 });
    const depths = () => {
        const base = st.job === 'rebore' ? [100, 200, 300, 400, 500, 600].map((x) => st.old + x) : small() ? SMALL : NEW;
        return [...new Set([...base, ...st.more.filter((d) => st.job !== 'rebore' || d > st.old)])].sort((a, b) => a - b);
    };
    const total = (d) => priceOf(rates(), { job: st.job, depth: d, old: st.old, casing: st.casing, five: five() });
    const workText = () => `${st.job === 'rebore' ? `Re-bore from ${st.old} ft` : 'New bore'}, ${st.dia}`;
    const message = () => [app.brand?.companyName ? `*${app.brand.companyName}*` : null, `Borewell price. ${workText()}`, st.casing ? `With ${st.casing} ft of ${pipe().name} casing pipe` : 'Without casing pipe', '',
        ...depths().map((d) => `${st.job === 'rebore' ? 'To ' : ''}${d.toLocaleString('en-IN')} ft: ${inr(total(d))}`), '',
        `${bata() ? `Bore bata ${inr(bata())} is in it. ` : ''}GST is not added.`, 'The bill is for the feet drilled.'].filter((x) => x !== null).join('\n');
    const bata = () => Number(rates().boreBataRate) || 0;
    const listBox = el('div', { class: 'bk-list' });

    function quotation() {
        overHalfBill(app, () => {
            sheet.close();
            app.startNewBill({ fresh: true, quiet: true });
            document.querySelector('#docTypePills .doc-pill[data-doc="QUOTATION"]')?.click();
            document.querySelector(`#drillingTypeToggle .mini-seg-btn[data-type="${st.job === 'rebore' ? 'repair' : 'new'}"]`)?.click();
            app.setBoreSize?.(st.dia);
            const put = (id, v) => { const b = document.getElementById(id); if (!b || !v) return; b.value = String(v); b.dispatchEvent(new Event('input', { bubbles: true })); b.dispatchEvent(new Event('change', { bubbles: true })); };
            if (st.job === 'rebore') put('oldBoreDepth', st.old);
            put('totalDepth', st.on);
            put(five() ? 'pvc5Length' : 'pvc7Length', st.casing);
            app.calculateAndRender();
            app.showToast?.('Now choose the customer');
        });
    }
    function drawList() {
        const list = depths();
        if (!list.includes(st.on)) st.on = list.includes(500) && st.job === 'new' && !small() ? 500 : list[Math.min(2, list.length - 1)];
        listBox.replaceChildren(
            card([...list.map((d) => el('button', { type: 'button', 'aria-pressed': String(d === st.on), 'data-ft': String(d), class: `bk-price${d === st.on ? ' is-on' : ''}`, onclick: () => { st.on = d; drawList(); } }, [
                el('span', { text: `${st.job === 'rebore' ? 'To ' : ''}${d.toLocaleString('en-IN')} ft` }), el('strong', { text: inr(total(d)) })])),
            el('button', { type: 'button', class: 'bk-home-all', id: 'prMore', text: 'Another depth', onclick: another })], 'is-list'),
            el('p', { class: 'bk-say', text: `Your own rate card${st.casing ? ', with pipe' : ''}${bata() ? ` and ${inr(bata())} bore bata` : ''}. GST not added.` }),
            wide('Send these prices on WhatsApp', null, { cls: 'is-pri', id: 'prWa', href: `https://wa.me/?text=${encodeURIComponent(message())}` }),
            el('div', { class: 'bk-two' }, [
                wide(`Quotation, ${st.on.toLocaleString('en-IN')} ft`, quotation, { id: 'prQuote' }),
                canBook() ? wide('Book a day', () => { sheet.close(); openBookingForm(app, { feet: st.on, job: st.job, dia: st.dia }); }, { id: 'prBook' }) : null
            ].filter(Boolean))
        );
        paintIcons();
    }
    function another() {
        const pad = openSheet({ title: 'Which depth?', sub: st.job === 'rebore' ? `More than ${st.old} ft` : 'In feet', ic: 'ruler' });
        pad.body.classList.add('bk');
        const box = el('input', { id: 'prDepth', class: 'tt-input', type: 'number', inputmode: 'numeric', min: '1', max: '3000', maxlength: '4', placeholder: 'e.g. 550', 'aria-label': 'Depth in feet' });
        const ok = () => {
            const d = Math.round(Number(box.value) || 0);
            if (d < 10 || d > 3000 || (st.job === 'rebore' && d <= st.old)) { pad.say(st.job === 'rebore' ? `Type more than ${st.old} ft.` : 'Type the depth in feet, 10 to 3,000.'); return; }
            st.more = [...st.more, d]; st.on = d; pad.close(); drawList();
        };
        box.addEventListener('keydown', (e) => { if (e.key === 'Enter') ok(); });
        pad.body.append(box, wide('Show the price', ok, { cls: 'is-pri', id: 'prDepthOk' }));
        setTimeout(() => box.focus(), 120);
    }
    function draw() {
        const p = pipe();
        const casing = countBox('prCasing', { value: st.casing, max: 2000, after: () => 'ft', label: 'Casing pipe in feet', lessLabel: 'Less pipe', moreLabel: 'More pipe', onChange: (n) => { st.casing = n; drawList(); } });
        // − / + go by 20 ft, one pipe; any number can be typed.
        casing.el.querySelectorAll('.sh-step-b').forEach((b, i) => { const n = b.cloneNode(true); b.replaceWith(n); n.addEventListener('click', () => { casing.input.value = String(Math.max(0, Math.min(2000, casing.value() + (i ? 20 : -20)))); casing.input.dispatchEvent(new Event('input', { bubbles: true })); }); });
        const old = st.job === 'rebore' ? countBox('prOld', { value: st.old, min: 10, max: 2900, after: () => 'ft', label: 'Depth of the old bore', onChange: (n) => { st.old = n; drawList(); } }) : null;
        sheet.body.replaceChildren(...[
            el('div', { class: 'bk-two is-wide-l' }, [
                seg('prJob', [{ key: 'new', label: 'New bore' }, { key: 'rebore', label: 'Re-bore' }], st.job, (k) => { st.job = k; draw(); }),
                el('button', { type: 'button', class: 'bk-chip is-on', id: 'prDia', 'aria-label': `Bore size ${st.dia}`, onclick: () => pickFrom({ title: 'Bore size', ic: 'ruler', value: st.dia, options: DIAS.map((d) => ({ key: d, label: d })), onPick: (d) => { st.dia = d; draw(); } }) }, [el('span', { text: st.dia }), icon('chevron-down')])
            ]),
            card([
                old ? el('div', { class: 'bk-step' }, [el('span', { class: 'bk-row-tx' }, [el('strong', { text: 'Old bore' }), el('small', { text: 'Depth now' })]), old.el]) : null,
                el('div', { class: 'bk-step' }, [el('span', { class: 'bk-row-tx' }, [el('strong', { text: `${p.name} casing pipe` }), el('small', { text: p.rate ? `${inr(p.rate)} a foot` : 'No rate in your card' })]), casing.el])
            ].filter(Boolean), 'is-list'),
            listBox
        ]);
        drawList();
    }
    draw();
    return sheet;
}
