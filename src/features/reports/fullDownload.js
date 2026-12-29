// The Excel / PDF buttons of the Full report page (dashboard.html): the same file as Menu › Reports › Full report.
import { STORAGE_KEYS, storage } from '../../data/storage.js';
import { getAccess, seesAllSpending } from '../../cloud/access.js';
import { advanceMoney } from '../bookings/bookingStore.js';
import { moveName } from '../stock/moveStore.js';
import { makeXlsx, XLSX_TYPE } from '../gst/xlsx.js';
import { dayText } from '../gst/gstReport.js';
import { PDF_ROWS, tablePdf } from '../../ui/tablePdf.js';
import { fileSafe, saveFile } from '../../ui/saveFile.js';
import { fullReport, pdfLines } from './fullReport.js';
import { reportPdf, reportSheets } from './reportRows.js';

const read = (k) => storage.getList(STORAGE_KEYS[k]) || [];
/** The PDF maker is not on this page until it is asked for. Same file and check as in index.html. */
function loadPdf() {
    if (window.jspdf) return Promise.resolve(true);
    return new Promise((done) => {
        const s = document.createElement('script');
        s.src = 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js';
        s.integrity = 'sha384-JcnsjUPPylna1s1fvi1u12X5qjY5OL56iySh75FdtrwhO/SWXgMjoVqcKyIIWOLk';
        s.crossOrigin = 'anonymous';
        s.onload = () => done(Boolean(window.jspdf));
        s.onerror = () => { s.remove(); done(false); };
        document.head.append(s);
    });
}

/** Makes and saves the file; returns what to say. range = { start, end }, rig = id or null. */
export async function downloadFull({ type, range, rig = null, rigName = '', today }) {
    const rigs = getAccess()?.rigs || [];
    const defaultRig = (rigs.find((x) => x.is_default) || rigs[0])?.id || null;
    const bills = read('history');
    const brand = JSON.parse(localStorage.getItem('borebill_brand') || '{}') || {};
    const nameOf = (id) => rigs.find((x) => x.id === id)?.name || '';
    const billRig = (b) => b.rigId || defaultRig;
    const several = rigs.length > 1;
    const rep = fullReport({
        bills, pre: advanceMoney({ history: bills }), cash: read('cash'), rig, defaultRig, rigs, today, spending: seesAllSpending(), moveText: moveName,
        onRig: (b) => rig === null || billRig(b) === rig, rigName: several ? (b) => nameOf(billRig(b)) : null, cashRig: several ? (e) => nameOf(e.rigId) || 'Office' : null
    }, { from: range.start, to: range.end });
    if (!rep.count) return 'Nothing in these dates.';
    if (type === 'pdf' && pdfLines(rep) > PDF_ROWS) return `${pdfLines(rep).toLocaleString('en-IN')} lines are too many for a PDF. Choose Excel, or fewer dates.`;
    if (type === 'pdf' && !await loadPdf()) return 'PDF maker not loaded. Check the internet and try again, or choose Excel.';
    const period = range.start === range.end ? dayText(range.start) : `${dayText(range.start)} to ${dayText(range.end)}`;
    const about = { title: 'Full report', company: brand.companyName || getAccess()?.companyName || '', period, choice: '', today, rig: several ? rigName || 'All rigs' : '' };
    const name = `${fileSafe(['DrillRig', about.title, rigName, period].filter(Boolean).join('-'))}.${type}`;
    const blob = type === 'pdf' ? await tablePdf(reportPdf(rep, about)) : new Blob([makeXlsx(reportSheets(rep, about))], { type: XLSX_TYPE });
    saveFile(null, blob, name);
    return `Saved ${name}`;
}
