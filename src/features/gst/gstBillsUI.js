// Bills › GST tab and "Download for GST filing" (owner, 21 Dec 2026, canvas boards L1Tab + L2Download):
// GST final bills one month at a time with Taxable / GST / Total at the top; download a month, a
// quarter or From–To dates as Excel (GSTR-1 columns, for the auditor) or a PDF list.
import { el, btn, openSheet } from '../../ui/sheet.js';
import { paintIcons } from '../../ui/icon.js';
import { checkGstin } from '../customers/place.js';
import { hasBusinessGstin } from '../bill/gstGate.js';
import { gstRow, gstRows, gstSummary, filingSheets, monthOf, monthRange, quarterRange, datesRange, addMonths, gstDate, posCell } from './gstReport.js';
import { makeXlsx, XLSX_TYPE } from './xlsx.js';

const $ = (id) => document.getElementById(id);
const rupee = (n) => '₹' + Math.round(Number(n) || 0).toLocaleString('en-IN');
const fileSafe = (s) => String(s).replace(/[–—]/g, '-').replace(/[^A-Za-z0-9-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');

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
    const hint = el('p', { class: 'gd-hint', text: 'On a phone, share it to your auditor on WhatsApp from the next screen.' });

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
    }
    go.addEventListener('click', async () => {
        if (!cur?.sum.total.count) return;
        go.disabled = true;
        try {
            if (st.type === 'xlsx') await saveExcel(app, cur.sum, cur.r);
            else await savePdf(app, cur.sum, cur.r, sh);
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

async function shareOrSave(app, blob, name, type) {
    const file = new File([blob], name, { type });
    if (navigator.canShare?.({ files: [file] })) {
        try { await navigator.share({ files: [file], title: name }); return; } catch (e) { if (e?.name === 'AbortError') return; }
    }
    const url = URL.createObjectURL(blob);
    const a = el('a', { href: url, download: name });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    app?.showToast?.(`Saved ${name}`);
}

/** The Excel file (GSTR-1 columns + bill list). */
export async function saveExcel(app, sum, r) {
    const biz = { name: app.brand?.companyName || '', gstin: checkGstin(app.brand?.gstNumber || '').value };
    const bytes = makeXlsx(filingSheets(sum, biz, r));
    await shareOrSave(app, new Blob([bytes], { type: XLSX_TYPE }), fileName(r, 'xlsx'), XLSX_TYPE);
}

/** The PDF list: a paper drawn off screen, then html2canvas → jsPDF (like the work report). */
export function gstPaper(app, sum, r) {
    const t = sum.total;
    const cell = (tag, text, cls = '') => el(tag, { class: cls, text: String(text ?? '') });
    const head = ['Date', 'Bill no', 'Customer', 'Customer GSTIN', 'Place of supply', 'Taxable', 'CGST', 'SGST', 'IGST', 'Bill value'];
    const table = el('table', { class: 'gpp-table' }, [
        el('thead', {}, [el('tr', {}, head.map((h, i) => cell('th', h, i >= 5 ? 'n' : '')))]),
        el('tbody', {}, sum.rows.map((x) => el('tr', {}, [
            cell('td', gstDate(x.date)), cell('td', x.billNo), cell('td', x.custName || '—'), cell('td', x.custGstin || '—'), cell('td', posCell(x.posCode, x.posName)),
            cell('td', rupee(x.taxable), 'n'), cell('td', rupee(x.cgst), 'n'), cell('td', rupee(x.sgst), 'n'), cell('td', rupee(x.igst), 'n'), cell('td', rupee(x.value), 'n')
        ]))),
        el('tfoot', {}, [el('tr', {}, [cell('td', `Total · ${t.count} bill${t.count === 1 ? '' : 's'}`), cell('td', ''), cell('td', ''), cell('td', ''), cell('td', ''),
            cell('td', rupee(t.taxable), 'n'), cell('td', rupee(t.cgst), 'n'), cell('td', rupee(t.sgst), 'n'), cell('td', rupee(t.igst), 'n'), cell('td', rupee(t.value), 'n')])])
    ]);
    const box = (label, value) => el('div', { class: 'gpp-box' }, [cell('span', label), cell('strong', value)]);
    return el('div', { class: 'gpp-paper' }, [
        el('div', { class: 'gpp-head' }, [
            el('div', {}, [cell('h1', app.brand?.companyName || 'GST bills'), cell('p', `GSTIN ${checkGstin(app.brand?.gstNumber || '').value || '—'}`)]),
            el('div', { class: 'gpp-period' }, [cell('strong', 'GST bills'), cell('span', r.label)])
        ]),
        el('div', { class: 'gpp-boxes' }, [box('Bills', String(t.count)), box('Taxable value', rupee(t.taxable)), box('CGST', rupee(t.cgst)), box('SGST', rupee(t.sgst)), box('IGST', rupee(t.igst)), box('Total GST', rupee(t.gst))]),
        table,
        cell('p', `B2B (customer GSTIN): ${sum.b2b.length} · B2C: ${t.count - sum.b2b.length} · SAC 995434 (water well drilling) - please confirm with your auditor.${sum.hasOld ? ' Some bills were saved before the tax invoice: counted as your own state.' : ''}`, 'gpp-note'),
        el('p', { class: 'gpp-foot', 'data-no-logo': true }, ['Made with ', el('img', { class: 'gpp-logo', src: 'drillrig_mark.webp', alt: 'DrillRig' })])
    ]);
}

async function savePdf(app, sum, r, sh) {
    /* global html2canvas */
    if (typeof html2canvas === 'undefined' || typeof window.jspdf === 'undefined') { sh.say('PDF maker not loaded yet. Check the internet and try again.'); return; }
    const host = el('div', { class: 'gpp-host' }, [gstPaper(app, sum, r)]);
    document.body.appendChild(host);
    try {
        app?.showToast?.('Making the PDF…');
        await Promise.all([...host.querySelectorAll('img')].map((i) => i.decode?.().catch(() => {})));
        const canvas = await html2canvas(host.firstChild, { scale: 2, backgroundColor: '#ffffff', logging: false });
        const { jsPDF } = window.jspdf;
        const pdf = new jsPDF({ orientation: 'l', unit: 'mm', format: 'a4', compress: true });
        const pw = pdf.internal.pageSize.getWidth();
        const ph = pdf.internal.pageSize.getHeight();
        const margin = 8;
        const w = pw - margin * 2;
        const pagePx = Math.floor(((ph - margin * 2) / w) * canvas.width);
        for (let y = 0, page = 0; y < canvas.height; y += pagePx, page += 1) {
            const h = Math.min(pagePx, canvas.height - y);
            const part = document.createElement('canvas');
            part.width = canvas.width; part.height = h;
            const g = part.getContext('2d');
            g.fillStyle = '#ffffff'; g.fillRect(0, 0, part.width, h);
            g.drawImage(canvas, 0, y, canvas.width, h, 0, 0, canvas.width, h);
            if (page) pdf.addPage();
            pdf.addImage(part.toDataURL('image/jpeg', 0.92), 'JPEG', margin, margin, w, (h / canvas.width) * w, undefined, 'FAST');
        }
        pdf.setProperties({ title: `GST bills ${r.label}`, creator: 'DrillRig' });
        await shareOrSave(app, pdf.output('blob'), fileName(r, 'pdf'), 'application/pdf');
    } catch {
        sh.say('Could not make the PDF. Try again.');
    } finally { host.remove(); }
}
