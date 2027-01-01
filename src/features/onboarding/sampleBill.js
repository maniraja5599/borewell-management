// First-time users: see what a DrillRig bill looks like before making one (owner's pick, 4 Dec 2026,
// canvas "DrillRig – First-time demo bill": both A and B).
//  A. openSampleBill(app): a SAMPLE bill sheet worked out with the business's own rates and name.
//     Nothing is saved, sent or changed: it only reads app.rates / app.brand.
//  B. maybeShowWelcome(app): two screens, once per phone, for a business with no bills yet:
//     "This is what your customer gets" → "Your first bill in 3 steps" → Start my first bill.
import { storage } from '../../data/storage.js';
import { computeBillTotals, slabLadderEnd } from '../../core/slabEngine.js';
import { buildSavedBillPaper } from '../history/savedBillPaper.js';
import { isPlaceholderCompany } from '../account/profilePrompt.js';

export const WELCOME_KEY = 'drillrig_welcome_tour_done';
const SAMPLE_DEPTH = 450;
const SAMPLE_CASING = 40;
const SAMPLE_ADVANCE = 20000;

function el(tag, attrs = {}, children = []) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
        if (v === undefined || v === null || v === false) continue;
        if (k === 'text') node.textContent = v;
        else if (k === 'class') node.className = v;
        else node.setAttribute(k, v === true ? '' : v);
    }
    for (const c of [].concat(children)) if (c) node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    return node;
}
const inr = (n) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;

/** The sample bill from these rates (pure: used by the sheet, the welcome screen and the tests). */
export function sampleBill(rates = {}) {
    const end = slabLadderEnd(rates);
    const depth = end > 0 ? Math.min(SAMPLE_DEPTH, end) : SAMPLE_DEPTH;
    const r = computeBillTotals({ pvc7Rate: 0, pvc10Rate: 0, gstPercentage: 18, ...rates }, {
        drillingType: 'new', docType: 'INVOICE', totalDepth: depth, oldBoreDepth: 0,
        baseDrillingRate: Number(rates.baseDrillingRate) || 90,
        pvc7Length: SAMPLE_CASING, pvc10Length: 0, gstEnabled: false,
        collarCapCost: 0, transportSurveyCost: 0, customExtraAmount: 0, discountAmount: 0,
        advancePaidAmount: SAMPLE_ADVANCE, extraItems: [], paymentDiscount: 0
    });
    const drilling = Math.round(r.drillingCost || 0);
    const lines = [
        { label: `Drilling ${depth} ft (your slab rates)`, amount: drilling },
        r.pvc7Cost > 0 ? { label: `7" casing ${SAMPLE_CASING} ft × ${inr(r.pvc7Rate)}`, amount: r.pvc7Cost } : null,
        r.boreBataCost > 0 ? { label: 'Bore bata', amount: r.boreBataCost } : null
    ].filter(Boolean);
    const total = r.grandTotal;
    const advance = Math.min(SAMPLE_ADVANCE, total);
    return { depth, lines, total, advance, balance: Math.max(0, total - advance), snapshot: r };
}

// No company name yet (or the app's placeholder): the sample shows a real-looking name (owner, 7 Dec 2026).
export const SAMPLE_COMPANY = 'DrillRig Borewells';
const PLACEHOLDERS = ['', 'your borewell company', 'my borewell company', 'my borewells'];
const companyOf = (app) => {
    const n = String(app?.brand?.companyName || '').trim();
    return (PLACEHOLDERS.includes(n.toLowerCase()) || isPlaceholderCompany(n)) ? SAMPLE_COMPANY : n;
};
/** The app as the sample sees it: same everything, but the company name filled in. */
function sampleApp(app) {
    const a = Object.create(app);
    a.brand = { ...(app?.brand || {}), companyName: companyOf(app) };
    return a;
}
const prefixOf = (app) => String(app?.brand?.billPrefix || '').trim() || 'AB';

function overlay(id, card, onClose) {
    const box = el('div', { class: 'sw-overlay ob-overlay', id }, [card]);
    const close = () => { box.classList.remove('show'); setTimeout(() => box.remove(), 250); onClose?.(); };
    box.addEventListener('click', (e) => { if (e.target === box) close(); });
    box.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
    document.body.appendChild(box);
    requestAnimationFrame(() => box.classList.add('show'));
    return close;
}

function billPaper(app, s, { watermark = true } = {}) {
    const phone = String(app?.brand?.phones || '').trim();
    const place = String(app?.brand?.address || '').trim();
    return el('div', { class: 'ob-paper' }, [
        watermark ? el('span', { class: 'ob-mark', 'aria-hidden': 'true', text: 'SAMPLE' }) : null,
        el('div', { class: 'ob-paper-head' }, [
            el('div', {}, [el('strong', { class: 'ob-co', text: companyOf(app) }),
                (place || phone) ? el('small', { text: [place.split(/[\n,]/)[0], phone].filter(Boolean).join(' · ') }) : null]),
            el('span', { class: 'ob-no', text: `#${prefixOf(app)}-SAMPLE` })
        ]),
        el('div', { class: 'ob-to' }, ['To: ', el('strong', { text: 'Ravi (sample)' }), ' · Paramathi']),
        el('div', { class: 'ob-lines' }, [
            ...s.lines.map((l) => el('div', { class: 'ob-line' }, [el('span', { text: l.label }), el('strong', { text: inr(l.amount) })])),
            el('div', { class: 'ob-line ob-muted' }, [el('span', { text: 'Advance paid' }), el('span', { text: `− ${inr(s.advance)}` })])
        ]),
        el('div', { class: 'ob-total' }, [el('span', { text: 'Balance due' }), el('strong', { text: inr(s.balance) })])
    ]);
}

/** The real A4 bill paper (same as the PDF), with a SAMPLE mark; the simple card if it cannot be built. */
// The paper copies the on-screen letterhead: put the sample's name in it.
function namePaper(paper, app) {
    const h = paper?.querySelector('.receipt-header h2');
    if (h) h.textContent = companyOf(app);
    return paper;
}

function samplePaper(app, s) {
    try {
        const paper = namePaper(buildSavedBillPaper(sampleApp(app), samplePdfItem(app, s)), app);
        if (paper) {
            return el('div', { class: 'ob-a4' }, [
                el('span', { class: 'ob-mark', 'aria-hidden': 'true', text: 'SAMPLE' }),
                el('div', { class: 'sbv-paper ob-a4-paper' }, [paper])
            ]);
        }
    } catch (e) { console.warn('[sample bill]', e); }
    return billPaper(app, s);
}

/** A. The sample bill sheet. "Make my own bill" closes it and points at the customer box. */
export function openSampleBill(app) {
    if (typeof document === 'undefined' || document.getElementById('sampleBillSheet')) return;
    const s = sampleBill(app?.rates || {});
    const closeBtn = el('button', { type: 'button', class: 'ob-x', 'aria-label': 'Close', text: '✕' });
    const mine = el('button', { type: 'button', class: 'sw-btn primary ob-cta', text: 'Make my own bill' });
    const later = el('button', { type: 'button', class: 'sw-link', text: 'Close' });
    const pdfBtn = el('button', { type: 'button', class: 'sw-link ob-pdf', text: '📄 Download sample PDF' });
    const card = el('div', { class: 'sw-card ob-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'sampleBillTitle' }, [
        el('div', { class: 'ob-sheet-head' }, [
            el('div', {}, [el('h2', { id: 'sampleBillTitle', class: 'sw-title', text: 'Sample bill' }),
                el('p', { class: 'sw-sub', text: 'Your rates · not saved · not sent' })]),
            closeBtn
        ]),
        samplePaper(app, s),
        el('p', { class: 'ob-note', text: 'Your customer gets this as a PDF on WhatsApp. Your real bill uses your own customer, depth and pipes.' }),
        el('div', { class: 'sw-actions' }, [mine]),
        el('div', { class: 'sw-links ob-links' }, [pdfBtn, later])
    ]);
    const close = overlay('sampleBillSheet', card);
    pdfBtn.addEventListener('click', async () => {
        if (pdfBtn.disabled) return;
        const was = pdfBtn.textContent; pdfBtn.disabled = true; pdfBtn.textContent = 'Making the PDF…';
        try { await downloadSamplePdf(app, s); } finally { pdfBtn.disabled = false; pdfBtn.textContent = was; }
    });
    closeBtn.addEventListener('click', close);
    later.addEventListener('click', close);
    mine.addEventListener('click', () => { close(); startFirstBill(app); });
    setTimeout(() => { mine.focus({ preventScroll: true }); card.scrollTop = 0; }, 250); // open at the top of the bill, not scrolled to the button
}

/**
 * The sample as a full A4 bill PDF: the same paper as a saved bill (letterhead, logo, table of
 * slabs, totals, amount in words, footer), built off-screen from the sample's own numbers.
 * Nothing is saved and the bill being typed on the New Bill screen is not touched.
 */
export function samplePdfItem(app, s) {
    const today = new Date();
    const ymd = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    return {
        id: 'sample',
        billNo: `${prefixOf(app)}-SAMPLE`,
        billDate: ymd,
        createdAt: today.toISOString(),
        custName: 'Ravi (sample)',
        custPhone: '',
        custLocation: 'Paramathi',
        payments: [],
        snapshot: { ...s.snapshot, docType: 'INVOICE', boreDia: '6.5"' }
    };
}

function downloadSamplePdf(app, s) {
    if (!app?.exportBillAsPDF) return;
    const item = samplePdfItem(app, s);
    let paper;
    const sa = sampleApp(app);
    try { paper = namePaper(buildSavedBillPaper(sa, item), app); } catch (e) { console.error('[sample pdf]', e); }
    if (!paper) { app.showToast?.('❌ Could not make the sample PDF.'); return; }
    return sa.exportBillAsPDF({ card: paper, billNo: item.billNo, custName: 'Sample', docType: 'INVOICE' });
}

function startFirstBill(app) {
    try { app?.switchTab?.('tab-bill'); } catch { /* ignore */ }
    setTimeout(() => {
        const box = document.querySelector('#wizStepPanel1 .wiz-search-input-wrap') || document.getElementById('quickCustSearchInput');
        box?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        document.getElementById('quickCustSearchInput')?.focus();
    }, 300);
}

/** Should the two welcome screens open now? (pure) */
export function shouldWelcome({ done, bills, placeholderName, busy }) {
    return !done && bills === 0 && !placeholderName && !busy;
}

/** B. Two welcome screens, once. Returns true when shown. */
export function showWelcome(app) {
    if (typeof document === 'undefined' || document.getElementById('welcomeTour')) return false;
    try { storage.setRaw(WELCOME_KEY, String(Date.now())); } catch { /* ignore */ }
    const s = sampleBill(app?.rates || {});
    const dots = el('div', { class: 'sw-dots', 'aria-hidden': 'true' }, [el('span', { class: 'on' }), el('span')]);
    const title = el('h2', { id: 'welcomeTitle', class: 'sw-title', text: 'This is what your customer gets' });
    const sub = el('p', { class: 'sw-sub', text: 'A clean bill with your name, sent on WhatsApp in one tap.' });
    const page1 = el('div', { class: 'ob-page' }, [
        billPaper(app, s, { watermark: false }),
        el('p', { class: 'ob-pill', text: 'Sent as PDF on WhatsApp · balance tracked for you' })
    ]);
    const step = (n, head, line) => el('li', { class: 'ob-step' }, [el('span', { class: 'ob-n', 'aria-hidden': 'true', text: String(n) }),
        el('span', {}, [el('strong', { text: head }), el('small', { text: line })])]);
    const page2 = el('ol', { class: 'ob-page ob-steps', hidden: true }, [
        step(1, 'Customer', 'Name, mobile, village'),
        step(2, 'Depth & pipes', 'Total is worked out from your rates'),
        step(3, 'Save & WhatsApp', 'Customer gets the PDF bill')
    ]);
    const next = el('button', { type: 'button', class: 'sw-btn primary ob-cta', text: 'Next' });
    const back = el('button', { type: 'button', class: 'sw-link', text: 'Skip' });
    const card = el('div', { class: 'sw-card ob-welcome', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'welcomeTitle' }, [
        dots, title, sub, page1, page2, el('div', { class: 'sw-actions' }, [next]), el('div', { class: 'sw-links' }, [back])
    ]);
    const close = overlay('welcomeTour', card);
    let at = 1;
    const go = (n) => {
        at = n;
        page1.hidden = n !== 1;
        page2.hidden = n !== 2;
        dots.children[0].classList.toggle('on', n === 1);
        dots.children[1].classList.toggle('on', n === 2);
        title.textContent = n === 1 ? 'This is what your customer gets' : 'Your first bill in 3 steps';
        sub.textContent = n === 1 ? 'A clean bill with your name, sent on WhatsApp in one tap.' : 'About 2 minutes. Your rates are already set.';
        next.textContent = n === 1 ? 'Next' : 'Start my first bill';
        back.textContent = n === 1 ? 'Skip' : 'Back';
        next.focus();
    };
    next.addEventListener('click', () => { if (at === 1) go(2); else { close(); startFirstBill(app); } });
    back.addEventListener('click', () => { if (at === 1) close(); else go(1); });
    setTimeout(() => next.focus(), 250);
    return true;
}
