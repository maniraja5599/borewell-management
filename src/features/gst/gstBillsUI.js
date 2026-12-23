// Bills › GST tab and "Download for GST filing" (owner, 21 Dec 2026, canvas boards L1Tab + L2Download):
// GST final bills one month at a time with Taxable / GST / Total at the top; download a month, a
// quarter or From–To dates as Excel (GSTR-1 columns, for the auditor) or a PDF list.
import { el, btn, openSheet } from '../../ui/sheet.js';
import { paintIcons } from '../../ui/icon.js';
import { checkGstin } from '../customers/place.js';
import { hasBusinessGstin } from '../bill/gstGate.js';
import { gstRow, gstRows, gstSummary, filingSheets, monthOf, monthRange, quarterRange, datesRange, addMonths, gstDate, posCell } from './gstReport.js';
import { makeXlsx, XLSX_TYPE } from './xlsx.js';
import { fileSafe, shareOrSave } from '../../ui/saveFile.js';
import { PDF_ROWS, pdfReady, tablePdf } from '../../ui/tablePdf.js';
import { osOf } from '../../cloud/seen.js';

const $ = (id) => document.getElementById(id);
const rupee = (n) => '₹' + Math.round(Number(n) || 0).toLocaleString('en-IN');

export function initGstBills(app) {
    if (typeof document === 'undefined' || !app) return;
    const today = () => app.toLocalYMD ? app.toLocalYMD(new Date()) : new Date().toISOString().slice(0, 10);
    const ownCode = () => checkGstin(app.brand?.gstNumber || '').stateCode;
    const dateOf = (item) => app.getHistoryItemDateStr(item);

    app.hasBusinessGstin = () => hasBusinessGstin(app);
    app.getGstMonth = () => app.gstMonth || monthOf(today());

    app.renderGstPanel = (bills) => {
        const ym = app.getGstMonth();
        const range = monthRange(ym);
        const rows = bills.map((item) => gstRow(item, dateOf, ownCode()));
        const t = gstSummary(rows).total;
        $('gstMonthLabel').textContent = range.label;
        $('gstMonthNext').disabled = ym >= monthOf(today());
        $('gstTotTaxable').textContent = rupee(t.taxable);
        $('gstTotGst').textContent = rupee(t.gst);
        $('gstTotValue').textContent = rupee(t.value);
        $('gstTotSplit').textContent = `CGST ${rupee(t.cgst)} · SGST ${rupee(t.sgst)} · IGST ${rupee(t.igst)}`;
        $('gstMonthCount').textContent = `${t.count} GST bill${t.count === 1 ? '' : 's'} in ${range.label}`;
    };

    const rerender = () => app.renderHistoryList(document.getElementById('historySearchInput')?.value || '');
    $('gstMonthPrev')?.addEventListener('click', () => { app.gstMonth = addMonths(app.getGstMonth(), -1); rerender(); });
    $('gstMonthNext')?.addEventListener('click', () => {
        const next = addMonths(app.getGstMonth(), 1);
        if (next <= monthOf(today())) { app.gstMonth = next; rerender(); }
    });
    $('gstDownloadBtn')?.addEventListener('click', () => openGstDownload(app));
}

/** The download sheet: Month / Quarter / From–To, Excel or PDF. */
export function openGstDownload(app) {
    const today = app.toLocalYMD ? app.toLocalYMD(new Date()) : new Date().toISOString().slice(0, 10);
    const ownCode = checkGstin(app.brand?.gstNumber || '').stateCode;
    const dateOf = (item) => app.getHistoryItemDateStr(item);
    const sh = openSheet({ title: 'Download for GST filing', sub: 'For your auditor · GSTR-1', ic: 'download' });
    const st = { mode: 'month', ym: app.getGstMonth(), from: '', to: '', type: 'xlsx' };
    { const r = monthRange(st.ym); st.from = r.from; st.to = r.to; }

    const range = () => {
        if (st.mode === 'quarter') return quarterRange(st.ym);
        if (st.mode === 'dates') return datesRange(st.from || today, st.to || today);
        return monthRange(st.ym);
    };

    const pills = (name, options, get, set) => {
        const wrap = el('div', { class: 'gd-pills', role: 'radiogroup', 'aria-label': name });
        const paintP = () => wrap.querySelectorAll('button').forEach((b) => { const on = b.dataset.k === get(); b.classList.toggle('is-on', on); b.setAttribute('aria-checked', String(on)); });
        options.forEach(([k, label]) => wrap.append(el('button', { type: 'button', role: 'radio', 'data-k': k, text: label, onclick: () => { set(k); paintP(); paint(); } })));
        paintP();
        return wrap;
    };
    const modePills = pills('Which bills', [['month', 'Month'], ['quarter', 'Quarter'], ['dates', 'From – To']], () => st.mode, (k) => { st.mode = k; });
    const navLabel = el('strong', { 'aria-live': 'polite' });
    const prev = el('button', { type: 'button', class: 'gp-arrow', 'aria-label': 'Earlier', text: '‹', onclick: () => { st.ym = addMonths(st.ym, st.mode === 'quarter' ? -3 : -1); paint(); } });
    const next = el('button', { type: 'button', class: 'gp-arrow', 'aria-label': 'Later', text: '›', onclick: () => { st.ym = addMonths(st.ym, st.mode === 'quarter' ? 3 : 1); paint(); } });
    const nav = el('div', { class: 'gp-month is-sheet' }, [prev, navLabel, next]);
    const fromIn = el('input', { type: 'date', id: 'gstDlFrom', class: 'tt-input', value: st.from, max: today });
    const toIn = el('input', { type: 'date', id: 'gstDlTo', class: 'tt-input', value: st.to, max: today });
    fromIn.addEventListener('change', () => { st.from = fromIn.value; paint(); });
    toIn.addEventListener('change', () => { st.to = toIn.value; paint(); });
    const dates = el('div', { class: 'gd-dates' }, [
        el('label', { class: 'gd-date' }, [el('span', { text: 'From' }), fromIn]),
        el('label', { class: 'gd-date' }, [el('span', { text: 'To' }), toIn])
    ]);
    const info = el('p', { class: 'gd-info', 'aria-live': 'polite' });
    const typeCard = (k, title, sub) => el('button', { type: 'button', role: 'radio', class: 'gd-type', 'data-k': k, onclick: () => { st.type = k; paint(); } },
        [el('span', { class: 'gd-dot', 'aria-hidden': 'true' }), el('span', { class: 'gd-type-txt' }, [el('strong', { text: title }), el('small', { text: sub })])]);
    const types = el('div', { class: 'gd-types', role: 'radiogroup', 'aria-label': 'File type' }, [
        typeCard('xlsx', 'Excel for your auditor', 'B2B, B2C, SAC summary and bill list, in GSTR-1 order'),
        typeCard('pdf', 'PDF list', 'To read or print: every GST bill + totals')
    ]);
    const go = btn('Download', { kind: 'pri', ic: 'download', cls: 'gd-go' });
    const hint = el('p', { class: 'gd-hint' });

    let cur = null;
    function paint() {
        const r = range();
        nav.hidden = st.mode === 'dates';
        dates.hidden = st.mode !== 'dates';
        navLabel.textContent = r.label;
        next.disabled = monthOf(r.to) >= monthOf(today);
        const rows = gstRows(app.history, r, dateOf, ownCode);
        cur = { r, sum: gstSummary(rows) };
        const t = cur.sum.total;
        info.textContent = t.count ? `${t.count} GST bill${t.count === 1 ? '' : 's'} · Taxable ${rupee(t.taxable)} · GST ${rupee(t.gst)}` : `No GST bills in ${r.label}`;
        types.querySelectorAll('.gd-type').forEach((b) => { const on = b.dataset.k === st.type; b.classList.toggle('is-on', on); b.setAttribute('aria-checked', String(on)); });
        go.querySelector('span').textContent = `Download ${st.mode === 'dates' ? 'these dates' : r.label}`;
        go.disabled = !t.count;
        // Android shares a PDF but not an Excel file: that one is saved, and attached by hand. An iPhone shares both.
        hint.textContent = st.type === 'pdf' || osOf(navigator.userAgent) === 'ios' ? 'On a phone, choose WhatsApp on the next screen to send it to your auditor.' : 'The file is saved in Downloads. Attach it in WhatsApp to send it to your auditor.';
    }
    go.addEventListener('click', async () => {
        if (!cur?.sum.total.count) return;
        go.disabled = true;
        try {
            const did = st.type === 'xlsx' ? await saveExcel(app, cur.sum, cur.r) : await savePdf(app, cur.sum, cur.r, sh);
            if (did === 'saved') sh.say(`Saved ${fileName(cur.r, st.type)} in Downloads. Attach it in WhatsApp.`, true);
        } finally { go.disabled = false; }
    });

    sh.body.append(
        el('p', { class: 'gd-lbl', text: 'Which bills' }), modePills, nav, dates, info,
        el('p', { class: 'gd-lbl', text: 'File type' }), types, go, hint
    );
    paint();
    paintIcons();
    return sh;
}

const fileName = (r, ext) => `DrillRig-GST-${fileSafe(r.label)}.${ext}`;

/** The Excel file (GSTR-1 columns + bill list). */
export async function saveExcel(app, sum, r) {
    const biz = { name: app.brand?.companyName || '', gstin: checkGstin(app.brand?.gstNumber || '').value };
    const bytes = makeXlsx(filingSheets(sum, biz, r));
    return shareOrSave(app, new Blob([bytes], { type: XLSX_TYPE }), fileName(r, 'xlsx'), XLSX_TYPE);
}

/** The PDF list: every GST bill with totals (ui/tablePdf.js, the same maker as Menu › Reports). */
export function gstPdf(app, sum, r) {
    const t = sum.total;
    const c = (label, w, num = false) => ({ label, w, num });
    return {
        company: app.brand?.companyName || 'GST bills', sub: `GSTIN ${checkGstin(app.brand?.gstNumber || '').value || '—'}`, title: 'GST bills', period: r.label,
        boxes: [['Bills', String(t.count)], ['Taxable value', rupee(t.taxable)], ['CGST', rupee(t.cgst)], ['SGST', rupee(t.sgst)], ['IGST', rupee(t.igst)], ['Total GST', rupee(t.gst)]],
        cols: [c('Date', 10), c('Bill no', 10), c('Customer', 20), c('Customer GSTIN', 17), c('Place of supply', 15), c('Taxable', 11, true), c('CGST', 9, true), c('SGST', 9, true), c('IGST', 9, true), c('Bill value', 11, true)],
        rows: sum.rows.map((x) => [gstDate(x.date), x.billNo, x.custName || '—', x.custGstin || '—', posCell(x.posCode, x.posName), rupee(x.taxable), rupee(x.cgst), rupee(x.sgst), rupee(x.igst), rupee(x.value)]),
        foot: ['Total', '', `${t.count} bill${t.count === 1 ? '' : 's'}`, '', '', rupee(t.taxable), rupee(t.cgst), rupee(t.sgst), rupee(t.igst), rupee(t.value)],
        note: `B2B (customer GSTIN): ${sum.b2b.length} · B2C: ${t.count - sum.b2b.length} · SAC 995434 (water well drilling) - please confirm with your auditor.${sum.hasOld ? ' Some bills were saved before the tax invoice: counted as your own state.' : ''}`
    };
}

async function savePdf(app, sum, r, sh) {
    if (!pdfReady()) { sh.say('PDF maker not loaded yet. Check the internet and try again.'); return null; }
    if (sum.rows.length > PDF_ROWS) { sh.say('Too many bills for a PDF. Choose Excel, or fewer dates.'); return null; }
    try {
        app?.showToast?.('Making the PDF…');
        return await shareOrSave(app, await tablePdf(gstPdf(app, sum, r)), fileName(r, 'pdf'), 'application/pdf');
    } catch { sh.say('Could not make the PDF. Try again.'); return null; }
}
