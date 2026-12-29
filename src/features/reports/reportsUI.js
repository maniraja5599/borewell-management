// Menu › Reports (owner, 23 Dec 2026, canvas "Dealers and reports" R1–R3): every list as an Excel or PDF
// file, for the dates and the rig chosen. One popup for all of them; the lists come from reportRows.js.
// app.openReports() = the list of reports, app.openReport(key, { dealer, worker }) = one of them.
import { STORAGE_KEYS, storage } from '../../data/storage.js';
import { can, getAccess, lockedText, rigById, seesAllSpending, visibleRigs } from '../../cloud/access.js';
import { multiRig, billRigId } from '../team/rigFilter.js';
import { btn, el, field, input, label, openSheet, seg } from '../../ui/sheet.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { svg3d } from '../../ui/icons3d.js';
import { viewOnlyLine } from '../../ui/viewOnly.js';
import { ledgerList, pickLine, totals } from '../../ui/ledger.js';
import { rigPick } from '../../ui/rigPick.js';
import { PDF_ROWS, pdfReady, tablePdf } from '../../ui/tablePdf.js';
import { fileSafe, saveFile, shareFile } from '../../ui/saveFile.js';
import { makeXlsx, XLSX_TYPE } from '../gst/xlsx.js';
import { openGstDownload } from '../gst/gstBillsUI.js';
import { todayYmd, typeOf } from '../workers/workersMath.js';
import { DEALER_KINDS } from '../dealers/dealerMath.js';
import { booksNow, canDealers, dealerMoney, seesAll } from '../dealers/dealerStore.js';
import { dealerPic, kindsText } from '../dealers/dealerPick.js';
import { canWork } from '../work/workPage.js';
import { noteError } from '../../cloud/errorLog.js';
import { rigDiesel } from '../stock/dieselRate.js';
import { moveName } from '../stock/moveStore.js';
import { PERIODS, periodRange, billsReport, paymentsReport, collectReport, expensesReport, dealersReport, staffReport, workReport, reportSheets, reportPdf } from './reportRows.js';
import { hiredReport } from './hiredReport.js';
import { fullReport, pdfLines } from './fullReport.js';
import { monthsWith } from '../report/monthRows.js';
import { monthLong } from '../money/moneyMath.js';
import { advanceMoney } from '../bookings/bookingStore.js';
import { canHire, hireNow, readHireRigs, seesProfit } from '../hire/hireStore.js';

const read = (k) => storage.getList(STORAGE_KEYS[k]) || [];
const money = () => can('reports');

const REPORTS = [
    { key: 'full', group: 'Everything', title: 'Full report', sub: 'Month by month, bills, payments, expenses in one file', ic: 'file-text', ok: money, rigs: true },
    { key: 'gst', group: 'Tax', title: 'GST bills only', sub: 'For your auditor · GSTR-1', ic: 'percent', ok: money, open: (app) => openGstDownload(app) },
    { key: 'bills', group: 'Money', title: 'All bills', sub: 'Every final bill with its balance', ic: 'receipt', ok: money, unit: ['bill', 'bills'], rigs: true },
    { key: 'payments', group: 'Money', title: 'Payments received', sub: 'Who paid, when, cash or UPI', ic: 'wallet', ok: money, unit: ['payment', 'payments'], rigs: true },
    { key: 'collect', group: 'Money', title: 'To collect', sub: 'Customers who still have to pay', ic: 'users', ok: money, unit: ['customer', 'customers'], rigs: true, now: true },
    { key: 'expenses', group: 'Money', title: 'Expenses', sub: 'By date and by type', ic: 'trending-up', ok: () => can('expenses'), unit: ['entry', 'entries'], rigs: true, office: true },
    { key: 'dealers', group: 'Dealers, staff, work', title: 'Dealers', sub: 'One dealer or all: bought, paid, to pay', ic: 'store', ok: () => canDealers() && dealerMoney(), unit: ['line', 'lines'] },
    { key: 'hires', group: 'Dealers, staff, work', title: 'Rigs I hire', sub: 'Bores, feet, paid, to pay', ic: 'rig', ok: () => canHire() && readHireRigs().length > 0 },
    { key: 'staff', group: 'Dealers, staff, work', title: 'Staff', sub: 'Salary, given, balance', ic: 'hard-hat', ok: () => can('workers'), unit: ['line', 'lines'], rigs: true },
    { key: 'work', group: 'Dealers, staff, work', title: 'Work log', sub: 'Feet, hours, diesel for each bore', ic: 'clipboard-list', ok: canWork, unit: ['bill', 'bills'], rigs: true }
];
const mine = () => REPORTS.filter((r) => r.ok());
/** Menu tile: shown when there is a report this person may open. */
export const canReports = () => mine().length > 0;

const pic = (ic, cls = 'lg-ini') => { const s = el('span', { class: `${cls} is-pic`, 'aria-hidden': 'true' }); s.innerHTML = svg3d(ic, 28); return s; };

export function openReports(app) {
    if (!canReports()) { app?.showToast?.(lockedText('Reports')); return null; }
    const sheet = openSheet({ title: 'Reports', sub: 'Download as Excel or PDF', ic: 'file-text' });
    const line = viewOnlyLine();
    if (line) sheet.body.append(line);
    const list = mine();
    for (const g of new Set(list.map((r) => r.group))) {
        sheet.body.append(label(g.startsWith('Dealers') && list.some((r) => r.key === 'hires') ? 'Dealers, rigs, staff, work' : g), ledgerList(list.filter((r) => r.group === g), (r) => [el('button', { type: 'button', class: 'lg-drow', 'data-report': r.key, onclick: () => openReport(app, r.key) }, [
            pic(r.ic), el('span', { class: 'lg-dtx' }, [el('strong', { text: r.title }), el('small', { text: r.sub })]), icon('chevron-right')
        ])]));
    }
    paintIcons();
    return sheet;
}

/** The list for this choice. st: { rig: 'all' | 'office' | id, dealer, kind, worker, hire, me }. */
function build(app, key, r, st) {
    const today = todayYmd();
    const bills = app.history || [];
    const multi = multiRig();
    const nameOf = (id) => rigById(id)?.name || '';
    const onRig = (b) => st.rig === 'all' || billRigId(b) === st.rig;
    const rig = st.rig === 'all' ? null : st.rig;
    const ofBill = multi ? (b) => nameOf(billRigId(b)) : null;
    if (key === 'full') {
        const rigs = getAccess()?.rigs || [];
        return fullReport({ bills, pre: advanceMoney(app), cash: read('cash'), rig, defaultRig: (rigs.find((x) => x.is_default) || rigs[0])?.id || null, rigs, today, spending: seesAllSpending(), onRig, rigName: ofBill, cashRig: multi ? (e) => nameOf(e.rigId) || 'Office' : null, moveText: moveName }, r);
    }
    if (key === 'bills') return billsReport({ bills, onRig, rigName: ofBill }, r);
    if (key === 'payments') return paymentsReport({ bills, onRig, rigName: ofBill }, r);
    if (key === 'collect') return collectReport({ bills, onRig, rigName: ofBill, today });
    // Expenses: "Office" = money of no rig.
    if (key === 'expenses') return expensesReport({ moveText: moveName, cash: read('cash').map((e) => (rig === 'office' && e && !e.rigId ? { ...e, rigId: 'office' } : e)), rig, rigName: multi ? (e) => nameOf(e.rigId) || 'Office' : null }, r);
    if (key === 'dealers') return dealersReport({ books: booksNow(app), dealer: st.dealer, kind: st.kind, full: seesAll(), today, rigName: multi ? (x) => nameOf(x.rigId) : null }, r);
    if (key === 'hires') return hiredReport({ books: hireNow(app), rig: st.hire, me: st.me && seesProfit() }, r);
    if (key === 'staff') return staffReport({ workers: read('workers'), attendance: read('attendance'), cash: read('cash'), worker: st.worker, rig, rigName: multi ? (w) => nameOf(w.rigId) || 'Office' : null }, r);
    const rate = new Map();
    const perHr = (b) => { const id = billRigId(b); if (!rate.has(id)) rate.set(id, rigDiesel(app, id).perHr || 0); return rate.get(id); };
    return workReport({ bills, workers: read('workers'), tools: read('tools'), onRig, rigName: ofBill, perHr }, r);
}

export function openReport(app, key, { dealer = '', worker = '', hire = '' } = {}) {
    const def = REPORTS.find((r) => r.key === key);
    if (!def || !def.ok()) { app?.showToast?.(lockedText('Reports')); return null; }
    if (def.open) return def.open(app);
    const today = todayYmd();
    const st = { period: dealer || worker ? 'year' : 'month', from: '', to: '', month: '', rig: 'all', dealer, kind: '', worker, hire, me: false, type: key === 'hires' ? 'pdf' : 'xlsx' };
    if (key === 'hires' && !hire) { const only = hireNow(app); if (only.length === 1) st.hire = only[0].id; }
    const sheet = openSheet({ title: def.title, sub: 'Download', ic: def.ic });
    let rep = null;
    let range = null;
    let busy = false;

    // ---- which dealer / which staff
    const who = el('div', { class: 'rx-who' });
    const HIRED = { key: '', label: 'All rigs', pic: pic('rig') };
    function paintWho() {
        if (key === 'hires') { paintHire(); return; }
        if (key !== 'dealers' && key !== 'staff') return;
        const books = key === 'dealers' ? booksNow(app) : [];
        const people = key === 'staff' ? read('workers').filter((w) => w && !w.deleted && w.id) : [];
        const text = whoText(books, people);
        const line = pickLine('rxWho', key === 'dealers' ? {
            text, title: 'Which dealer?', ic: 'store', value: st.dealer || `k:${st.kind}`, find: 'Search dealer or mobile',
            options: [{ key: 'k:', label: 'All dealers', pic: pic('store') }, ...DEALER_KINDS.filter((k) => books.some((b) => b.sells.includes(k.key))).map((k) => ({ key: `k:${k.key}`, label: k.label, sub: 'All who sell this', pic: pic(k.ic) })),
                ...books.map((b) => ({ key: b.key, label: b.name, sub: kindsText(b), pic: dealerPic(b), find: b.phone }))],
            onPick: (k) => { if (k.startsWith('k:')) { st.dealer = ''; st.kind = k.slice(2); } else { st.dealer = k; st.kind = ''; } paintWho(); paint(); }
        } : {
            text, title: 'Which staff?', ic: 'hard-hat', value: st.worker, find: 'Search name',
            options: [{ key: '', label: 'All staff', pic: pic('hard-hat') }, ...people.map((w) => ({ key: w.id, label: w.name || 'Worker', sub: [typeOf(w.type).label, w.status === 'left' ? 'left' : ''].filter(Boolean).join(' · '), pic: pic('hard-hat') }))],
            onPick: (k) => { st.worker = k; paintWho(); paint(); }
        });
        who.replaceChildren(el('span', { class: 'lg-lab', text: key === 'dealers' ? 'Which dealer?' : 'Which staff?' }), line);
        paintIcons();
    }
    /** Which hired rig, and for one rig: is the file for that rig or for me only? */
    function paintHire() {
        const books = hireNow(app);
        const one = books.find((b) => b.id === st.hire);
        who.replaceChildren(...[
            el('span', { class: 'lg-lab', text: 'Which rig?' }),
            pickLine('rxWho', { text: one?.name || HIRED.label, title: 'Which rig?', ic: 'rig', value: st.hire, find: 'Search rig, mobile or place',
                options: [HIRED, ...books.map((b) => ({ key: b.id, label: b.name, sub: b.place || '', pic: pic('rig'), find: `${b.phone} ${b.place}` }))],
                onPick: (k) => { st.hire = k; paintWho(); paint(); } }),
            one && seesProfit() ? el('span', { class: 'lg-lab rx-for', text: 'Who is it for?' }) : null,
            one && seesProfit() ? seg('rxFor', [{ key: 'rig', label: 'The rig' }, { key: 'me', label: 'Me only' }], st.me ? 'me' : 'rig', (k) => { st.me = k === 'me'; paint(); }) : null
        ].filter(Boolean));
        paintIcons();
    }
    const hireName = () => hireNow(app).find((b) => b.id === st.hire)?.name || HIRED.label;
    /** The name on the file. */
    const fileTitle = () => (key !== 'hires' ? def.title : !st.hire ? 'Rigs I hire' : st.me ? 'Rigs I hire, my copy' : 'Rig account');
    const whoText = (books, people) => (key === 'dealers' ? books.find((b) => b.key === st.dealer)?.name || DEALER_KINDS.find((k) => k.key === st.kind)?.label || 'All dealers' : people.find((w) => w.id === st.worker)?.name || 'All staff');

    // ---- dates
    const chips = el('div', { class: 'rx-chips', role: 'radiogroup', 'aria-label': 'Which dates?' }, PERIODS.map((p) => el('button', { type: 'button', role: 'radio', 'data-p': p.key, text: p.label, onclick: () => {
        if (p.key === 'dates' && st.period !== 'dates') { st.from = range.from; st.to = range.to; }
        if (p.key === 'one' && !st.month) st.month = months[1] || months[0]; // This month has its own button
        st.period = p.key; paint();
    } })));
    const months = monthsWith({ bills: app.history || [], cash: can('expenses') ? read('cash') : [] }, today);
    const pickMonth = el('select', { class: 'tt-input', id: 'rxMonth', 'aria-label': 'Which month?', onchange: () => { st.month = pickMonth.value; paint(); } }, months.map((m) => el('option', { value: m, text: monthLong(m) })));
    const monthBox = el('div', { hidden: true }, [pickMonth]);
    const from = input('rxFrom', { type: 'date', max: today });
    const to = input('rxTo', { type: 'date', max: today });
    const typed = () => { if (!from.value || !to.value) return; st.period = 'dates'; st.from = from.value; st.to = to.value; paint(); };
    from.addEventListener('change', typed); to.addEventListener('change', typed);
    const dates = def.now ? el('p', { class: 'lg-hint', text: 'All balances as of today.' }) : el('div', { class: 'lg-stack' }, [
        el('div', {}, [el('span', { class: 'lg-lab', text: 'Which dates?' }), chips]), monthBox,
        el('div', { class: 'tt-fields is-half' }, [field('rxFrom', 'From', from), field('rxTo', 'To', to)])
    ]);

    // ---- rig
    const rigs = getAccess()?.rigs || [];
    const rigOpts = [{ key: 'all', label: 'All rigs' }, ...rigs.map((r) => ({ key: r.id, label: r.archived ? `${r.name} (hidden)` : r.name })), ...(def.office && seesAll() ? [{ key: 'office', label: 'Office' }] : [])];
    const rigBox = def.rigs && multiRig() && (visibleRigs().length > 1 || rigs.length > 1) ? el('div', {}, [el('span', { class: 'lg-lab', text: 'Which rig?' }), rigPick('rxRig', rigOpts, st.rig, (k) => { st.rig = k; paint(); })]) : null;

    const sums = el('div', { 'aria-live': 'polite' });
    const hint = el('p', { class: 'lg-hint' });
    const type = el('div', {}, [el('span', { class: 'lg-lab', text: 'File type' }), seg('rxType', [{ key: 'xlsx', label: 'Excel' }, { key: 'pdf', label: 'PDF' }], st.type, (k) => { st.type = k; paintButtons(); })]);
    const go = btn('Download', { kind: 'pri', ic: 'download', cls: 'lg-wide', onclick: () => make(false) });
    const send = btn('Send on WhatsApp', { cls: 'lg-wide', onclick: () => make(true) });

    function paint() {
        sheet.say(''); // "Saved ..." was about the file before this choice
        range = def.now ? { from: today, to: today, label: `As of ${periodRange('dates', today, { from: today, to: today }).label}` } : periodRange(st.period, today, st);
        chips.querySelectorAll('button').forEach((b) => { const on = b.dataset.p === st.period; b.classList.toggle('is-on', on); b.setAttribute('aria-checked', String(on)); });
        monthBox.hidden = st.period !== 'one';
        if (st.month) pickMonth.value = st.month;
        from.value = range.from; to.value = range.to;
        try { rep = build(app, key, range, st); } catch (e) { console.warn('[reports]', e); noteError(e, `report ${key}`); rep = null; }
        sums.replaceChildren(rep ? totals(rep.totals) : el('p', { class: 'tt-empty', text: 'Could not read this list.' }));
        paintButtons();
    }
    const lines = () => (key === 'full' ? pdfLines(rep) : rep.rows.length);
    function paintButtons() {
        const none = !rep?.count;
        const big = st.type === 'pdf' && rep && lines() > PDF_ROWS;
        hint.textContent = none ? 'Nothing in these dates.' : big ? `${lines().toLocaleString('en-IN')} lines are too many for a PDF. Choose Excel, or fewer dates.` : `${rep.rows.length.toLocaleString('en-IN')} ${def.unit?.[rep.rows.length === 1 ? 0 : 1]} in the file. ${rep.note}`;
        if (rep?.hint && !none && !big) hint.textContent = rep.hint;
        go.disabled = none || big || busy;
        send.disabled = go.disabled;
        // A file with my profit, or with every rig's money, must not go to a rig by a wrong tap.
        send.hidden = key === 'hires' && (!st.hire || st.me);
    }

    async function make(share) {
        if (busy || !rep?.count) return;
        const pdf = st.type === 'pdf';
        if (pdf && !pdfReady()) { sheet.say('PDF maker not loaded yet. Check the internet and try again, or choose Excel.'); return; }
        busy = true; paintButtons();
        try {
            const choice = key === 'dealers' ? whoText(booksNow(app), []) : key === 'staff' ? whoText([], read('workers').filter(Boolean)) : key === 'hires' ? hireName() : '';
            const about = { title: fileTitle(), company: app?.brand?.companyName || getAccess()?.companyName || '', period: range.label, choice, today, rig: rigBox ? rigOpts.find((o) => o.key === st.rig)?.label : '' };
            const name = `${fileSafe(['DrillRig', fileTitle(), st.dealer || st.kind || st.worker || st.hire ? choice : '', st.rig !== 'all' ? about.rig : '', range.label].filter(Boolean).join('-'))}.${st.type}`;
            const mime = pdf ? 'application/pdf' : XLSX_TYPE;
            const blob = pdf ? await tablePdf(reportPdf(rep, about)) : new Blob([makeXlsx(reportSheets(rep, about))], { type: XLSX_TYPE });
            const did = share ? await shareFile(blob, name, mime) : 'no';
            if (did === 'no') {
                saveFile(null, blob, name); // said once, in the popup
                sheet.say(share ? `Saved ${name}. Now attach it in WhatsApp.` : `Saved ${name}`, true);
            }
        } catch (e) {
            console.warn('[reports]', e); noteError(e, `report ${key}`);
            sheet.say('Could not make the file. Try again.');
        } finally { busy = false; paintButtons(); }
    }

    if (key === 'dealers' || key === 'staff' || key === 'hires') { paintWho(); sheet.body.append(who); }
    sheet.body.append(...[dates, rigBox, sums, type, hint, go, send].filter(Boolean));
    paint();
    paintIcons();
    return sheet;
}

export function initReports(app) {
    if (!app || typeof document === 'undefined') return;
    app.openReports = () => openReports(app);
    app.openReport = (key, opts) => openReport(app, key, opts);
}
