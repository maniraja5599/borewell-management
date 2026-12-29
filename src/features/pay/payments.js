// My payments (owner, 28 Dec 2026): how much and when this business paid DrillRig, each with a receipt to download. Opened from My plan. Owner only.
import { getAccess } from '../../cloud/access.js';
import { btn, el, openSheet } from '../../ui/sheet.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { canShoot, paperPdf } from '../../ui/paperShot.js';
import { saveFile, shareOrSave } from '../../ui/saveFile.js';
import { noteError } from '../../cloud/errorLog.js';
import { dayLabel } from '../team/rigPlan.js';
import { inr, rewardsRpc } from '../team/rewardsStore.js';
import { couponText, paiseText, periodText } from './payMath.js';

export const PAY_STATUS = { pending: ['Checking', 'warn'], confirmed: ['Paid', 'ok'], rejected: ['Not found', 'bad'] };
/** What was paid by UPI, with its paise when there are some. */
export const paidText = (p) => (p.paise ? paiseText(p.paise) : inr(p.amount));
/** "1 year" / "Till the date of the other rigs". */
export const forText = (p) => (p.months ? periodText(p.months) : 'Days till the date of the other rigs');
export const receiptNo = (p) => `DR-${String(p.id).padStart(5, '0')}`;

const couponOf = (p) => couponText({ code: p.coupon_code, kind: p.coupon_kind, value: p.coupon_value });
/** What came off, for the list: "Coupon RIG10, 10% off: ₹200". */
export const offText = (p) => [p.coupon ? `${couponOf(p)}: ${inr(p.coupon)}` : '', p.balance ? `From My balance: ${inr(p.balance)}` : ''].filter(Boolean);

/** The lines of a receipt: [[name, value]]. Only what is known; a payment from before 28 Dec 2026 has no "paid till". Pure. */
export function receiptRows(p, company) {
    return [
        ['Receipt number', receiptNo(p)], ['Date', dayLabel(p.decided_at || p.created_at)], ['Business', company || ''], ['Rigs', p.rigs || ''], ['For', forText(p)],
        ['Paid till', p.till ? dayLabel(p.till) : ''], ['Price', p.sum && p.sum !== p.amount ? inr(p.sum) : ''], ['First year half price', p.founding ? `− ${inr(p.founding)}` : ''],
        [couponOf(p), p.coupon ? `− ${inr(p.coupon)}` : ''], ['From My balance', p.balance ? `− ${inr(p.balance)}` : ''], ['UPI number', p.utr || '']
    ].filter((x) => x[1]);
}

async function receiptPdf(p, company) {
    const paper = el('div', { class: 'id-paper pb-paper' }, [
        el('strong', { class: 'pb-paper-by', text: 'DrillRig' }), el('span', { text: 'drillrig.in' }),
        el('h1', { text: 'Payment receipt' }),
        ...receiptRows(p, company).map(([k, v]) => el('div', { class: 'pb-kv' }, [el('span', { text: k }), el('b', { text: v })])),
        el('div', { class: 'pb-kv is-sum' }, [el('span', { text: 'Paid by UPI' }), el('b', { text: paidText(p) })]),
        el('p', { text: 'This is a receipt for your payment. It is not a tax invoice.' })
    ]);
    const host = el('div', { class: 'sp-share-host' }, [paper]);
    document.body.appendChild(host);
    try { return await paperPdf(paper, `DrillRig receipt ${receiptNo(p)}`); } finally { host.remove(); }
}

function openReceipt(app, p, company) {
    const sheet = openSheet({ title: 'Receipt', sub: receiptNo(p), ic: 'receipt' });
    const name = `DrillRig-receipt-${receiptNo(p)}.pdf`;
    const make = (give) => async (e) => {
        const b = e.currentTarget;
        if (!canShoot()) { sheet.say('Needs internet once to make the PDF. Try again when the phone has signal.'); return; }
        b.disabled = true;
        try { await give(await receiptPdf(p, company)); } catch (err) { noteError(err, 'plan receipt'); sheet.say('Could not make the PDF. Try again.'); } finally { b.disabled = false; }
    };
    sheet.body.replaceChildren(
        el('div', { class: 'pb-hero' }, [el('small', { text: 'Paid' }), el('b', { class: 'pb-dt', text: paidText(p) }), el('small', { text: dayLabel(p.decided_at || p.created_at) })]),
        el('div', { class: 'pb-card pb-pd' }, receiptRows(p, company).map(([k, v]) => el('div', { class: 'pb-kv' }, [el('span', { text: k }), el('b', { text: v })]))),
        btn('Download PDF', { kind: 'pri', ic: 'download', cls: 'tt-wide pb-pay', onclick: make((blob) => saveFile(app, blob, name)) }),
        btn('Send it', { ic: 'send', cls: 'tt-wide pb-pay', onclick: make((blob) => shareOrSave(app, blob, name, 'application/pdf', 'DrillRig receipt')) }));
    paintIcons();
    return sheet;
}

export function openPayments(app) {
    const a = getAccess();
    if (!a || a.role !== 'owner') return null;
    const sheet = openSheet({ title: 'My payments', sub: 'What you paid to DrillRig', ic: 'wallet' });
    async function load() {
        sheet.body.replaceChildren(el('p', { class: 'tt-empty', role: 'status', text: 'Loading…' }));
        try {
            const list = await rewardsRpc('drillrig_my_payments', { p_company: a.companyId });
            if (!list?.length) { sheet.body.replaceChildren(el('p', { class: 'tt-empty', text: 'No payment yet. Each payment shows here with its receipt.' })); return; }
            sheet.body.replaceChildren(el('div', { class: 'pb-card pb-bl' }, list.map((p) => {
                const [label, cls] = PAY_STATUS[p.status] || [p.status, ''];
                const ok = p.status === 'confirmed';
                const kids = [el('span', {}, [el('b', { text: paidText(p) }), el('small', { text: dayLabel(p.created_at) }), el('small', { text: [p.rigs, forText(p)].filter(Boolean).join(', ') }),
                    ok && p.till ? el('small', { text: `Paid till ${dayLabel(p.till)}` }) : null, ...(p.status === 'rejected' ? [] : offText(p)).map((t) => el('small', { text: t })), p.status === 'rejected' && p.note ? el('small', { class: 'pb-d', text: p.note }) : null]),
                ok ? el('span', { class: 'pb-rc' }, [icon('download'), el('span', { text: 'Receipt' })]) : el('span', { class: `tt-pill is-${cls}`, text: label })];
                return ok ? el('button', { type: 'button', class: 'pb-br', 'aria-label': `Receipt for ${paidText(p)}, ${dayLabel(p.created_at)}`, onclick: () => openReceipt(app, p, a.companyName) }, kids) : el('div', { class: 'pb-br' }, kids);
            })));
            paintIcons();
        } catch (e) { sheet.body.replaceChildren(el('p', { class: 'tt-empty', text: e.message }), btn('Try again', { ic: 'refresh-cw', cls: 'tt-wide', onclick: load })); paintIcons(); }
    }
    load();
    return sheet;
}
