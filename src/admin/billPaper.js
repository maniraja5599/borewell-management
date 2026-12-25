// The full bill in the admin console: the app's own bill paper (savedBillPaper.js), so both always look the same.
// Only the letterhead and the footer are made here (from the business's saved company details), because the app
// copies those from its New Bill screen. Everything typed by people goes in as text, never as HTML.
import { FormatMixin } from '../ui/FormatMixin.js';
import { buildSavedBillPaper } from '../features/history/savedBillPaper.js';
import { extraItemLabel } from '../features/bill/extraItemLabel.js';
import { boreSpeed, boreSegments } from '../features/work/workMath.js';
import { sizeLabel } from '../features/tools/toolsMath.js';

const F = FormatMixin.prototype;
const isImage = (u) => /^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(String(u || ''));

/** full = drillrig_admin_bill_full(): { bill, brand, day, company }. h = the page's element maker. */
export function adminBillPaper(h, full) {
    const b = full.brand || {};
    const name = b.companyName || full.company || 'Business';
    const card = h('div', { class: isImage(b.logoDataUrl) ? 'has-logo' : '' }, [
        h('div', { class: 'receipt-header' }, [
            h('div', { class: 'receipt-brand-row' }, [
                isImage(b.logoDataUrl) ? h('div', { class: 'receipt-logo-box' }, h('img', { src: b.logoDataUrl, alt: '' })) : null,
                h('div', { class: 'receipt-company-info' }, [
                    h('h2', { text: name }), b.tagline ? h('p', { class: 'receipt-tagline', text: b.tagline }) : null, b.address ? h('p', { class: 'receipt-address', text: b.address }) : null,
                    h('div', { class: 'receipt-phones-row' }, [b.phones ? h('span', { text: `📞 ${b.phones}` }) : null, b.gstNumber ? h('span', { class: 'gst-pill-badge', text: `GSTIN: ${b.gstNumber}` }) : null])])]),
            h('div', { class: 'receipt-meta-strip' }, [h('span', { class: 'receipt-doc-badge' }), h('div', { class: 'receipt-meta-right' })])]),
        h('div', { class: 'receipt-footer' }, [
            h('div', { class: 'receipt-custom-remark' }, [h('span', { class: 'rcr-lbl', text: 'Note:' }), ' ', h('span', { class: 'rcr-txt' })]),
            h('div', { class: 'receipt-note' }),
            h('div', { class: 'receipt-sign-row' }, h('div', { class: 'sign-box' }, [h('span', { text: 'For ' }), h('strong', { text: name })]))])
    ]);
    return buildSavedBillPaper({
        paperCard: card, brand: b,
        escapeHtml: F.escapeHtml, formatINR: F.formatINR, getDocTypeTitle: F.getDocTypeTitle,
        formatPhoneWithCountryCode: (p) => String(p || ''),
        getHistoryItemDateStr: () => full.day || '',
        getCasing1Name: () => b.casing1Name || '', getCasing2Name: () => b.casing2Name || '',
        casing7LineName: (snap, pipe) => (snap?.pvc7Mode === 'drill' ? `${snap.pvc7DrillName || 'Re-cutting charge'} (${(String(pipe).match(/\d+(?:\.\d+)?["″]/) || ['7"'])[0]}, no pipe)` : pipe),
        extraItemBillLabel: extraItemLabel,
        getDocFooterTermsNote: (doc) => String((doc === 'QUOTATION' ? b.termsNote : b.finalBillTermsNote) || '').trim()
    }, full.bill || {});
}

/** "KB-7" · "6.5″ Mission" · "Removed tool" when it is no longer in the list. */
export function toolText(t) {
    if (!t) return 'Removed tool';
    if (t.tool === 'bit') return t.code || `${sizeLabel(t.size)} bit`;
    return [sizeLabel(t.size), t.brand || 'hammer', t.code ? `No. ${t.code}` : ''].filter(Boolean).join(' ');
}

/** Work details of one bore as label / value lines; [] when none were filled. names = { workers, tools }. */
export function workLines(bill, names = {}) {
    const w = bill?.work;
    if (!w || typeof w !== 'object') return [];
    const person = (id) => (id ? names.workers?.[id] || 'Removed person' : '');
    const s = boreSpeed(w, bill.snapshot || {});
    const n = (v) => Number(v).toLocaleString('en-IN');
    const has = (v) => v !== null && v !== undefined && v !== '';
    const segs = boreSegments(bill);
    const used = (kind) => {
        const list = segs.filter((x) => x.kind === kind).map((x) => `${toolText(names.tools?.[x.toolId])}${has(x.mm) ? ` · ${x.mm} mm` : ''} · ${n(x.from)} to ${n(x.to)} ft`);
        return list.join('\n');
    };
    return [
        ['Operator', [person(w.operatorId), person(w.operator2Id)].filter(Boolean).join(', ')],
        ['Also worked', (Array.isArray(w.helperIds) ? w.helperIds : []).map(person).join(', ')],
        ['Hour meter', has(w.compEnd) ? `${has(w.compStart) ? n(w.compStart) : '—'} to ${n(w.compEnd)}` : ''],
        ['Compressor hours', s.hours !== null ? `${n(s.hours)} hrs` : ''],
        ['Speed', s.perHr ? `${n(s.perHr)} ft an hour` : ''],
        ['Hammer', used('hammer')], ['Bit', used('bit')],
        ['Water', has(w.waterIn) ? `${n(w.waterIn)} inch` : ''], ['Note', w.note || '']
    ].filter(([, v]) => v);
}
