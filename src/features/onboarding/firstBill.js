// New users → their first bill (owner picked 1 + 2 on canvas, 12 Dec 2026; live data: 63 of 96
// businesses had no bill, 14 of the 18 who joined after the sample bill too).
//  1. A "Your first bill · 1 minute" card at the top of Bills while the business has no bill:
//     rate ✓ → customer → depth & casing, and "Make my first bill".
//  2. A quick form with 5 boxes (customer, phone, village / site, depth, 7″ casing; New Bill's
//     preview needs the site too). "Make bill" fills the normal
//     New Bill with them (the same customer popup and boxes a person uses) and opens its preview,
//     where the bill is saved and sent as always. The form keeps what was typed (a half bill).
import { storage } from '../../data/storage.js';
import { isOwnerOrLocal, can, onAccessChange } from '../../cloud/access.js';
import { el, btn, field, input, openSheet } from '../../ui/sheet.js';
import { paintIcons } from '../../ui/icon.js';
import { computeBillTotals } from '../../core/slabEngine.js';
import { focusSoon } from '../../ui/focusSoon.js';

export const DRAFT_KEY = 'drillrig_first_bill_draft';
const inr = (n) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;

export function readDraft() {
    try { const d = JSON.parse(storage.getRaw(DRAFT_KEY) || 'null'); return d && typeof d === 'object' ? d : {}; } catch { return {}; }
}
const saveDraft = (d) => { try { storage.setRaw(DRAFT_KEY, JSON.stringify(d)); } catch { /* ignore */ } };

/** Which step is next: 2 = customer, 3 = depth, 4 = ready (pure). */
export function nextStep(d = {}) {
    if (!String(d.name || '').trim() || !String(d.village || '').trim()) return 2;
    if (!(Number(d.depth) > 0)) return 3;
    return 4;
}

/** About what the bill comes to with these rates (pure; the real bill shows the exact total). */
export function quickTotal(rates = {}, { depth, casing } = {}) {
    const ft = Math.max(0, Number(depth) || 0);
    if (!ft) return 0;
    const r = computeBillTotals({ pvc7Rate: 0, pvc10Rate: 0, gstPercentage: 18, ...rates }, {
        drillingType: 'new', docType: 'INVOICE', totalDepth: ft, oldBoreDepth: 0,
        baseDrillingRate: Number(rates.baseDrillingRate) || 90,
        pvc7Length: Math.max(0, Number(casing) || 0), pvc10Length: 0, gstEnabled: false,
        collarCapCost: 0, transportSurveyCost: 0, customExtraAmount: 0, discountAmount: 0,
        advancePaidAmount: 0, extraItems: [], paymentDiscount: 0
    });
    return Number(r.grandTotal) || 0;
}

const canBill = () => isOwnerOrLocal() || can('bills');
const hasBills = (app) => (app?.history || []).some((b) => b && !b.deleted);

function setBox(id, value) {
    const e = document.getElementById(id);
    if (!e) return false;
    e.value = String(value ?? '');
    e.dispatchEvent(new Event('input', { bubbles: true }));
    e.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
}
const later = (ms) => new Promise((r) => setTimeout(r, ms));

/** Put the quick form's values into New Bill and open its preview. */
export async function fillNewBill(app, d) {
    app?.switchTab?.('tab-bill');
    await later(250);
    document.getElementById('headerAddCustPopupBtn')?.click();
    await later(300);
    setBox('crmCustName', String(d.name || '').trim());
    setBox('crmCustPhone', String(d.phone || '').replace(/\D/g, '').slice(-10));
    setBox('crmCustVillage', String(d.village || '').trim());
    document.getElementById('saveCrmCustomerBtn')?.click();
    await later(400);
    setBox('totalDepth', Number(d.depth) || '');
    if (Number(d.casing) > 0) setBox('pvc7Length', Number(d.casing));
    await later(300);
    document.getElementById('openBillPreviewBtn')?.click();
}

export function openQuickBill(app) {
    const d = readDraft();
    const sheet = openSheet({ onClose: () => window.dispatchEvent(new CustomEvent('drillrig:firstbill-changed')), title: 'Your first bill', sub: 'Only 5 things. The rest can be added later.', ic: 'file-text' });
    const name = input('fbName', { type: 'text', maxlength: '80', placeholder: 'e.g. Murugan', value: d.name || '', autocomplete: 'off' });
    const phone = input('fbPhone', { type: 'tel', inputmode: 'numeric', maxlength: '14', placeholder: '10-digit mobile', value: d.phone || '' });
    const village = input('fbVillage', { type: 'text', maxlength: '80', placeholder: 'e.g. Paramathi', value: d.village || '', autocomplete: 'off' });
    const depth = input('fbDepth', { type: 'number', inputmode: 'numeric', min: '1', max: '2500', placeholder: 'e.g. 450', value: d.depth || '' });
    const casing = input('fbCasing', { type: 'number', inputmode: 'numeric', min: '0', placeholder: '0', value: d.casing || '' });
    const total = el('strong', { class: 'fb-total-v' });
    const cur = () => ({ name: name.value.trim(), phone: phone.value.trim(), village: village.value.trim(), depth: depth.value, casing: casing.value });
    const paint = () => { const t = quickTotal(app?.rates || {}, cur()); total.textContent = t ? inr(t) : '—'; saveDraft(cur()); };
    [name, phone, village, depth, casing].forEach((x) => x.addEventListener('input', paint));
    paint();
    sheet.body.append(
        field('fbName', 'Customer name', name),
        field('fbPhone', 'Phone (for WhatsApp)', phone),
        field('fbVillage', 'Village / site', village),
        field('fbDepth', 'Depth drilled (ft)', depth),
        field('fbCasing', `${app?.getCasing1ShortName?.() || '7"'} casing (ft)`, casing),
        el('div', { class: 'fb-total' }, [el('span', { text: 'Bill total (your rates, about)' }), total]),
        btn('Make bill', {
            kind: 'pri', ic: 'check', cls: 'fb-go',
            onclick: () => {
                const v = cur();
                if (!v.name) { sheet.say('Type the customer name.'); name.focus(); return; }
                if (!v.village) { sheet.say('Type the village or site of the bore.'); village.focus(); return; }
                if (!(Number(v.depth) > 0) || Number(v.depth) > 2500) { sheet.say('Type the depth drilled in feet (for example 450).'); depth.focus(); return; }
                sheet.close();
                fillNewBill(app, v);
            }
        }),
        el('p', { class: 'fb-note', text: 'Next you see the bill. Check it, then Save and send it on WhatsApp. Bata, extras and advance can be added there.' })
    );
    paintIcons();
    focusSoon(nextStep(d) === 3 ? depth : name, 300);
}

export function initFirstBillCard(app) {
    if (typeof document === 'undefined' || !app) return;
    app.openQuickBill = () => openQuickBill(app);
    const host = document.querySelector('#tab-history .ui-card .page-head-row');
    if (!host) return;
    const card = el('section', { class: 'fb-card', id: 'firstBillCard', hidden: true, 'aria-label': 'Your first bill' });
    host.insertAdjacentElement('afterend', card);
    const row = (n, title, sub, state) => el('div', { class: `fb-step is-${state}` }, [
        el('span', { class: 'fb-num', 'aria-hidden': 'true', text: state === 'done' ? '✓' : String(n) }),
        el('span', { class: 'fb-tx' }, [el('strong', { text: title }), el('small', { text: sub })])
    ]);
    const render = () => {
        const show = canBill() && !hasBills(app);
        card.hidden = !show;
        if (!show) { card.replaceChildren(); return; }
        // a customer already waits on New Bill: go on with that one, never ask the name again
        const wait = app.waitingBill?.();
        const d = wait ? { name: wait.name, village: wait.village, depth: app.state?.totalDepth } : readDraft();
        const step = wait ? (Number(d.depth) > 0 ? 4 : 3) : nextStep(d);
        const rate = Number(app.rates?.baseDrillingRate) || 0;
        const done = step - 1; // of 3
        card.replaceChildren(
            el('div', { class: 'fb-head' }, [el('strong', { text: 'Your first bill · 1 minute' }), el('small', { text: `${done} of 3 done` })]),
            el('div', { class: 'fb-bar', 'aria-hidden': 'true' }, [el('span', { style: `width:${Math.round((done / 3) * 100)}%` })]),
            row(1, 'Your drilling rate', rate ? `${inr(rate)}/ft to start · change it any time in Rates` : 'Set in Rates', 'done'),
            row(2, 'Customer, phone & village', d.name ? [d.name, d.village].filter(Boolean).join(' · ') : 'Who the bore was for', step > 2 ? 'done' : 'now'),
            row(3, 'Depth & casing', step > 3 ? `${d.depth} ft · ready to send` : 'Then the bill is ready to send on WhatsApp', step > 3 ? 'done' : step === 3 ? 'now' : 'todo'),
            btn(d.name ? 'Finish my first bill' : 'Make my first bill', { kind: 'pri', cls: 'fb-go', onclick: () => (wait ? app.openFinishBill() : openQuickBill(app)) })
        );
        paintIcons();
    };
    const orig = app.switchTab?.bind(app);
    if (orig) app.switchTab = (tabId, ...rest) => { const r = orig(tabId, ...rest); if (tabId === 'tab-history') { try { render(); } catch { /* ignore */ } } return r; };
    onAccessChange?.(() => { try { render(); } catch { /* ignore */ } });
    window.addEventListener('drillrig:firstbill-changed', render);
    render();
}
