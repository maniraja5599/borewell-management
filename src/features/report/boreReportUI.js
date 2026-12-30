// Work report papers (owner pick 20 Dec 2026: both reports, OWNER ONLY; canvas "Work details" R1, R2, R3).
//   openBoreReport(app, billId)        one bore, like a bill: bill no, customer, depth, pipes, bill
//                                       amount with paid / balance, then the job / work details
//   openMonthReport(app, { rigId })     one rig, one month: every bore in a row + totals, pipes,
//                                       operators, compressor & diesel, bits & hammers
// Each opens a sheet with the paper (fits the phone; tap to zoom) and PDF / Print / WhatsApp / Picture.
// Opens from: the Work details Saved screen, Work log (each bore's "Report") and Work log → Month report.
// Figures: boreReport.js. Never on the customer's bill.
import { isOwnerOrLocal, getCurrentRig } from '../../cloud/access.js';
import { billRigId, multiRig } from '../team/rigFilter.js';
import { el, openSheet } from '../../ui/sheet.js';
import { rigPick } from '../../ui/rigPick.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { canShoot, shootPaper } from '../../ui/paperShot.js';
import { sharePng } from '../../ui/saveFile.js';
import { noteError } from '../../cloud/errorLog.js';
import { compColor } from '../../ui/compressorArt.js';
import { svg3d } from '../../ui/icons3d.js';
import { readWorkers } from '../workers/workersUI.js';
import { readTools, billOfTool } from '../tools/toolsUI.js';
import { toolFeet } from '../tools/toolLife.js';
import { KINDS, toolLimits, shortDate } from '../tools/toolsMath.js';
import { cachedToolUsage, avgSpeed } from '../work/workMath.js';
import { readVehicles, unitRigs } from '../units/unitsUI.js';
import { compressorOn, rigCompressor } from '../units/unitMath.js';
import { compressorAlerts, compressorRigOf } from '../units/compressorPage.js';
import { rigDiesel } from '../stock/dieselRate.js';
import { stockSettings, billDay } from '../stock/stockMath.js';
import { hammerWord, boreReportData, monthReportData, monthTitle, addMonth, boreWhatsApp, monthWhatsApp } from './boreReport.js';

export const canSeeWorkReport = () => isOwnerOrLocal();

const inr = (v) => `₹${Math.round(Number(v) || 0).toLocaleString('en-IN')}`;
const n1 = (v) => (Math.round(Number(v) * 10) / 10).toLocaleString('en-IN', { maximumFractionDigits: 1 });
const ft = (v) => Math.round(Number(v) || 0).toLocaleString('en-IN');
const dayMon = (ymd) => shortDate(ymd).replace(/ \d{4}$/, '');
const nowText = () => new Date().toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
const pipeCount = (p) => (p ? `${p} pipe${p === 1 ? '' : 's'}` : '');

/** A little 3D picture inside a paper cell (the thing's one picture). */
function pic(name, color) {
    const s = el('span', { class: 'wr-ic', 'aria-hidden': 'true' });
    s.innerHTML = svg3d(name, 18, color);
    return s;
}
const td = (text, cls = '') => el('td', { class: cls || null, text: text === null || text === undefined ? '' : String(text) });
const th = (text, cls = '') => el('th', { class: cls || null, text });
const tr = (cells, cls = '') => el('tr', { class: cls || null }, cells);
const sec = (n, title) => el('div', { class: 'wr-sec' }, [el('i', { text: String(n) }), el('span', { text: title })]);
const stat = (big, small, tone = '') => el('div', { class: tone || null }, [el('b', { text: big }), el('small', { text: small })]);

function companyOf(app) {
    const b = app?.brand || {};
    return { name: String(b.companyName || '').trim() || 'My Borewells', logo: b.logoDataUrl || '', phone: String(b.companyPhone || b.phone || '').trim() };
}
function rigLine(rigId) {
    if (!multiRig()) return '';
    return unitRigs().find((r) => r.id === rigId)?.name || '';
}
function head(app, rigId, tagLines) {
    const c = companyOf(app);
    const initials = c.name.split(/\s+/).map((x) => x[0]).join('').slice(0, 2).toUpperCase();
    const logo = c.logo ? el('img', { class: 'wr-logo is-img', src: c.logo, alt: '' }) : el('span', { class: 'wr-logo', text: initials });
    return el('div', { class: 'wr-hd' }, [
        logo,
        el('span', { class: 'wr-co' }, [el('strong', { text: c.name }), el('small', { text: [rigLine(rigId), c.phone].filter(Boolean).join(' · ') })]),
        el('span', { class: 'wr-tag' }, [el('b', { text: 'WORK REPORT' }), ...tagLines.map((t) => el('small', { text: t }))])
    ]);
}
const foot = (left) => el('div', { class: 'wr-ft' }, [el('span', { text: left }), el('span', { text: `Printed ${nowText()}` })]);

/** day = the day of one bore: the compressor that was on the rig then. */
function ctxFor(app, rigId, day = '') {
    const vehicles = readVehicles();
    const comp = day ? compressorOn(vehicles, rigId, day) : rigCompressor(vehicles, rigId);
    const diesel = rigDiesel(app, comp?.rigId || rigId);
    const st = stockSettings(app.brand);
    return {
        workers: readWorkers(),
        tools: readTools(),
        usage: cachedToolUsage(app.history || [], app._bigListVersion || 0),
        feet: toolFeet(readTools(), app.history || [], { sameRig: billOfTool }),
        limits: toolLimits(app.brand),
        dieselPerHr: diesel.perHr,
        dieselRupees: diesel.rupees,
        compAlerts: compressorAlerts(comp),
        compColor: compColor(comp),
        pipeFt: st.pipeFt,
        names: {
            c1: app.getCasing1Name?.() || '7″ casing pipe',
            c2: app.getCasing2Name?.() || '10″ casing pipe',
            c1Short: app.getCasing1ShortName?.() || '7″',
            c2Short: app.getCasing2ShortName?.() || '10″',
            extraLabel: app.extraItemBillLabel ? (it) => app.extraItemBillLabel(it) : null
        }
    };
}

// ---------- one bore (R1) ----------
export function borePaper(app, bill, d) {
    const rigId = billRigId(bill);
    const meta = [
        ['Bill no', `#${d.billNo} · ${d.final ? 'Final Bill' : 'Quotation'}`], ['Date', shortDate(d.day)],
        ['Customer', d.cust.name || '—'], ['Phone', d.cust.phone || '—'],
        ['Site', d.cust.site || '—'], ['Booked', d.booked ? `Agent · ${d.booked}` : 'Direct']
    ];
    const vs = d.perHr > 0 && d.avg ? `avg ${d.avg} ${d.perHr > d.avg ? '▲' : d.perHr < d.avg ? '▼' : ''}`.trim() : 'speed';
    const bore = d.bore;
    const pipeRows = [];
    for (let i = 0; i < d.pipes.length; i += 2) {
        const a = d.pipes[i];
        const b = d.pipes[i + 1];
        const cell = (p) => (p ? [th(p.label), td(`${ft(p.ft)} ft${p.noPipe ? ' · no pipe' : p.pipes ? ` · ${pipeCount(p.pipes)}` : ''}`)] : [th(''), td('')]);
        pipeRows.push(tr([...cell(a), ...cell(b)]));
    }
    const money = [tr([th('Item'), th('Qty', 'r'), th('Rate', 'r'), th('Amount', 'r')])];
    for (const l of d.lines) money.push(tr([td(l.label), td(l.qty, 'r'), td(l.rate ? inr(l.rate) : '', 'r'), td(inr(l.amount), 'r')]));
    for (const l of d.less) money.push(tr([el('td', { colspan: '3', text: l.label }), td(l.amount < 0 ? `− ${inr(-l.amount)}` : inr(l.amount), 'r')]));
    money.push(tr([el('td', { colspan: '3', text: 'Total' }), td(inr(d.total), 'r')], 'is-tot'));
    const payNote = d.payments.length === 1 ? ` · ${dayMon(d.payments[0].date)}${d.payments[0].mode ? ` (${d.payments[0].mode.toLowerCase()})` : ''}` : d.payments.length > 1 ? ` · ${d.payments.length} payments` : '';
    money.push(tr([el('td', { colspan: '3', text: `Paid${payNote}` }), td(inr(d.paid), 'r')], 'is-paid'));
    money.push(d.due > 0
        ? tr([el('td', { colspan: '3', text: 'Balance to collect' }), td(inr(d.due), 'r')], 'is-bal')
        : tr([el('td', { colspan: '3', text: 'Balance' }), td('Fully paid', 'r')], 'is-paid'));

    const job = [tr([th('Item'), th('Details'), th('This bore', 'r')])];
    if (!d.hasWork) job.push(tr([el('td', { colspan: '3', class: 'wr-mut', text: 'Work details not filled for this bill yet.' })]));
    if (d.meter) job.push(tr([el('td', {}, [pic('compressor', d.compColor), 'Compressor']), td(`Hour meter ${n1(d.meter.start ?? d.meter.end)} → ${n1(d.meter.end)}`), td(d.hours !== null ? `${n1(d.hours)} hrs` : '—', 'r')]));
    if (d.diesel) job.push(tr([el('td', {}, [pic('compressor', d.compColor), 'Diesel']), td(`${n1(d.hours)} hrs × ${d.diesel.perHr} L/hr`), td(`≈ ${ft(d.diesel.litres)} L${d.diesel.amount ? ` · ₹${ft(d.diesel.amount)}` : ''}`, 'r')]));
    for (const b of d.bits) job.push(tr([el('td', {}, [pic('drill'), `Bit ${b.name}`]), td([b.mm ? `${b.mm} mm` : '', b.from ? `from ${ft(b.from)} ft` : '', `total ${ft(b.lifeFt)} ft`].filter(Boolean).join(' · ')), td(`${ft(b.ft)} ft`, 'r')]));
    for (const h of d.hammers) job.push(tr([el('td', {}, [pic(KINDS[h.ob ? 'ob' : 'hammer'].art), hammerWord(h)]), td(`${ft(h.lifeFt)} of ${ft(h.max)} ft`), td(`${ft(h.ft)} ft`, 'r')]));
    if (d.team.length) job.push(tr([el('td', {}, [pic('hard-hat'), 'Team']), td(d.team.map((x) => x.name + (x.op ? ' (operator)' : '')).join(', ')), td(`${d.team.length} present`, 'r')]));
    if (d.water) job.push(tr([td('Water'), td(`${d.water} inch`), td('', 'r')]));
    if (d.note) job.push(tr([td('Note'), el('td', { colspan: '2', text: d.note })]));

    return el('div', { class: 'wr-paper is-bore' }, [
        head(app, rigId, [`Bill #${d.billNo}`, 'Not for the customer']),
        el('div', { class: 'wr-meta' }, meta.flatMap(([k, v]) => [el('span', { text: k }), el('b', { text: v })])),
        el('div', { class: 'wr-big is-4' }, [
            stat(`${ft(bore.depth)} ft`, bore.repair ? `depth · ${ft(bore.newFt)} ft new` : 'depth'),
            stat(d.hours !== null ? `${n1(d.hours)} hrs` : '—', 'drilling time'),
            stat(d.perHr !== null ? `${d.perHr} ft/hr` : '—', vs),
            stat(inr(d.total), 'bill amount', 'is-g')
        ]),
        sec(1, 'Bore & pipes'),
        el('table', {}, [
            tr([th('Bore'), td(`${bore.type} · ${bore.dia}`), th('Depth'), el('td', { class: 'r' }, [el('b', { text: `${ft(bore.depth)} ft` }), bore.repair ? el('span', { class: 'wr-mut', text: ` (old ${ft(bore.oldDepth)})` }) : null])]),
            ...(pipeRows.length ? pipeRows : [tr([th('Pipes'), el('td', { colspan: '3', class: 'wr-mut', text: 'No casing pipe on this bill' })])])
        ]),
        sec(2, 'Bill amount'),
        el('table', {}, money),
        sec(3, 'Job / work details'),
        el('table', {}, job),
        d.attention.length ? sec('!', 'Needs attention') : null,
        d.attention.length ? el('table', {}, d.attention.map((a) => tr([td(a, 'wr-warn')]))) : null,
        foot('Made with DrillRig')
    ]);
}

export function openBoreReport(app, billId) {
    if (!canSeeWorkReport()) { app?.showToast?.('Only the owner can see work reports.'); return null; }
    const bill = (app.history || []).find((b) => b && b.id === billId);
    if (!bill) return null;
    const rigId = compressorRigOf(bill);
    const ctx = ctxFor(app, rigId, billDay(bill));
    const rigOf = (b) => (multiRig() ? billRigId(b) : null);
    ctx.avg = avgSpeed(app.history, { rig: rigOf(bill), rigOf, exceptId: bill.id });
    const d = { ...boreReportData(bill, ctx), compColor: ctx.compColor };
    const paper = borePaper(app, bill, d);
    return reportSheet(app, {
        title: 'Work report',
        sub: `#${d.billNo} · ${d.cust.name || 'Customer'}`,
        paper: () => paper,
        file: `Work-report-${d.billNo || 'bill'}`,
        landscape: false,
        text: () => boreWhatsApp(d, { company: companyOf(app).name, n1 })
    });
}

// ---------- one rig, one month (R2) ----------
export function monthPaper(app, d, rigId) {
    const t = d.totals;
    const [y, m] = d.month.split('-').map(Number);
    const last = new Date(y, m, 0).getDate();
    const rows = [tr(['Date', 'Bill no', 'Customer', 'Type', 'Depth ft', 'Pipe 7″ / 10″', 'Bill amount', 'Balance', 'Hrs', 'ft/hr', 'Operator']
        .map((x, i) => th(x, [4, 6, 7, 8, 9].includes(i) ? 'r' : i === 5 ? 'c' : '')))];
    for (const r of d.rows) {
        rows.push(tr([
            td(dayMon(r.day)), el('td', {}, [el('b', { text: `#${r.billNo}` })]), td(r.cust), td(r.type),
            el('td', { class: 'r' }, [String(ft(r.depth)), r.oldDepth ? el('span', { class: 'wr-mut', text: ` (old ${ft(r.oldDepth)})` }) : null]),
            td(`${r.p7 ? ft(r.p7) : '—'} / ${r.p10 ? ft(r.p10) : '—'}`, 'c'),
            td(inr(r.total), 'r'),
            r.total > 0 ? td(r.due > 0 ? inr(r.due) : 'Paid', `r ${r.due > 0 ? 'wr-red' : 'wr-green'}`) : td('—', 'r wr-mut'),
            td(r.hours !== null ? n1(r.hours) : '—', 'r'), td(r.perHr !== null ? r.perHr : '—', 'r'),
            td(r.noWork ? 'not filled' : r.operator, r.noWork ? 'wr-mut' : '')
        ]));
    }
    if (!d.rows.length) rows.push(tr([el('td', { colspan: '11', class: 'c wr-mut', text: 'No final bills in this month.' })]));
    else rows.push(tr([el('td', { colspan: '4', text: `Total · ${t.bores} bore${t.bores === 1 ? '' : 's'}` }), td(t.newFt === t.depth ? ft(t.newFt) : `${ft(t.newFt)} new`, 'r'), td(`${ft(t.p7)} / ${ft(t.p10)}`, 'c'), td(inr(t.billed), 'r'),
        td(t.due > 0 ? inr(t.due) : 'Paid', `r ${t.due > 0 ? 'wr-red' : 'wr-green'}`), td(t.hours ? n1(t.hours) : '—', 'r'), td(t.perHr ?? '—', 'r'), td('')], 'is-tot'));

    const pipes = [tr([th('Pipe'), th('Feet', 'r'), th('Pipes', 'r'), th('Amount', 'r')])];
    for (const p of d.pipes) pipes.push(tr([td(p.label), td(`${ft(p.ft)} ft`, 'r'), td(p.pipes || '—', 'r'), td(inr(p.amount), 'r')]));
    if (d.pipes.length > 1) pipes.push(tr([td('Total'), td(`${ft(d.pipes.reduce((s, p) => s + p.ft, 0))} ft`, 'r'), td(n1(d.pipes.reduce((s, p) => s + p.pipes, 0)), 'r'), td(inr(d.pipes.reduce((s, p) => s + p.amount, 0)), 'r')], 'is-tot'));
    if (!d.pipes.length) pipes.push(tr([el('td', { colspan: '4', class: 'wr-mut', text: 'No casing pipe this month' })]));

    const ops = [tr([th('Name'), th('Bores', 'r'), th('Feet', 'r'), th('ft/hr', 'r'), th('Days', 'r')])];
    for (const o of d.operators) ops.push(tr([td(o.name), td(o.bores, 'r'), td(ft(o.feet), 'r'), td(o.perHr ?? '—', 'r'), td(o.days, 'r')]));
    if (!d.operators.length) ops.push(tr([el('td', { colspan: '5', class: 'wr-mut', text: 'No work details yet' })]));

    const c = d.compressor;
    const comp = [
        tr([el('td', {}, [pic('compressor', d.compColor), 'Hour meter']), td(c.from !== null ? `${n1(c.from)} → ${n1(c.to)}` : '—', 'r')]),
        tr([td('Hours'), td(c.hours ? `${n1(c.hours)} hrs${c.perBore ? ` · ${n1(c.perBore)} per bore` : ''}` : '—', 'r')]),
        tr([td(`Diesel (${c.perHr} L/hr)`), td(c.litres ? `≈ ${ft(c.litres)} L${c.amount ? ` · ₹${ft(c.amount)}` : ''}` : '—', 'r')]),
        ...c.alerts.map((a) => tr([el('td', { colspan: '2', class: 'wr-warn', text: a })]))
    ];
    // Bits, hammers and the OB hammer each in their own table (owner, 25 and 30 Dec 2026).
    const tools = (kind) => { const l = d.tools.filter((x) => x.kind === kind); return l.length
        ? l.map((x) => tr([el('td', {}, [pic(KINDS[kind].art), x.name]), td(`${ft(x.monthFt)} ft`, 'r'), td(x.warn || x.state, x.warn ? 'wr-warn' : '')]))
        : [tr([el('td', { colspan: '3', class: 'wr-mut', text: `No ${KINDS[kind].one} in work details this month` })])]; };

    return el('div', { class: 'wr-paper is-month' }, [
        head(app, rigId, [monthTitle(d.month), `1 – ${last} ${monthTitle(d.month).split(' ')[0].slice(0, 3)} ${y}`]),
        el('div', { class: 'wr-big is-6' }, [
            stat(String(t.bores), `bore${t.bores === 1 ? '' : 's'}`),
            stat(`${ft(t.newFt)} ft`, 'drilled'),
            stat(inr(t.billed), 'billed', 'is-g'),
            stat(inr(t.collected), 'collected'),
            stat(inr(t.due), 'to collect', t.due > 0 ? 'is-o' : ''),
            stat(t.hours ? `${n1(t.hours)} hrs` : '—', [t.perHr ? `${t.perHr} ft/hr` : '', c.litres ? `≈ ${ft(c.litres)} L` : ''].filter(Boolean).join(' · ') || 'compressor')
        ]),
        sec(1, 'Bills & bores'),
        el('table', { class: 'wr-rows' }, rows),
        t.missing ? el('p', { class: 'wr-mut wr-small', text: `${t.missing} bill${t.missing === 1 ? '' : 's'} without work details: hours and operator are blank.` }) : null,
        el('div', { class: 'wr-two' }, [el('div', {}, [sec(2, 'Pipes used'), el('table', {}, pipes)]), el('div', {}, [sec(3, 'Operators'), el('table', {}, ops)])]),
        el('div', { class: 'wr-two' }, [el('div', {}, [sec(4, 'Compressor & diesel'), el('table', {}, comp)]), el('div', {}, [sec(5, 'Bits'), el('table', {}, tools('bit')), sec(6, 'Hammers'), el('table', {}, tools('hammer')), ...(d.tools.some((x) => x.kind === 'ob') ? [sec(7, 'OB hammers'), el('table', {}, tools('ob'))] : [])])]),
        foot('Made with DrillRig · Not for customers')
    ]);
}

export function openMonthReport(app, { rigId = null, month = null } = {}) {
    if (!canSeeWorkReport()) { app?.showToast?.('Only the owner can see work reports.'); return null; }
    const rigs = unitRigs();
    let rid = rigId || (multiRig() ? (getCurrentRig()?.id || rigs[0].id) : rigs[0].id);
    const now = new Date();
    let mon = month || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    let data = null;
    const rigOf = (b) => compressorRigOf(b);
    const build = () => {
        const ctx = ctxFor(app, rid);
        data = { ...monthReportData(app.history || [], mon, { ...ctx, rigId: multiRig() ? rid : null, rigOf }), compColor: ctx.compColor };
        return monthPaper(app, data, rid);
    };
    const rigName = () => rigs.find((r) => r.id === rid)?.name || '';
    const controls = () => el('div', { class: 'wr-ctl' }, [
        el('div', { class: 'wr-month' }, [
            el('button', { type: 'button', class: 'tt-icon-btn wr-prev', 'aria-label': 'Month before', onclick: () => { mon = addMonth(mon, -1); sheet.refresh(); } }, [icon('chevron-left')]),
            el('strong', { class: 'wr-mname', text: monthTitle(mon) }),
            el('button', { type: 'button', class: 'tt-icon-btn wr-next', 'aria-label': 'Next month', onclick: () => { mon = addMonth(mon, 1); sheet.refresh(); } }, [icon('chevron-right')])
        ]),
        multiRig() ? rigPick('wrRig', rigs.map((r) => ({ key: r.id, label: r.name })), rid, (v) => { rid = v; sheet.refresh(); }) : null
    ]);
    const sheet = reportSheet(app, {
        title: 'Month report',
        sub: multiRig() ? 'Work of one rig' : 'Work of the month',
        top: controls,
        paper: build,
        file: () => `Work-report-${mon}${multiRig() ? `-${rigName().replace(/[^\w]+/g, '-')}` : ''}`,
        landscape: true,
        text: () => monthWhatsApp(data, { company: companyOf(app).name, rigName: multiRig() ? rigName() : '' })
    });
    return sheet;
}

// ---------- the sheet: paper preview + PDF / Print / WhatsApp / Picture (R3) ----------
function reportSheet(app, { title, sub, paper, top = null, file, landscape, text }) {
    const sheet = openSheet({ title, sub, ic: 'file-text', onClose: () => window.removeEventListener('resize', fit) });
    sheet.body.closest('.tt-sheet')?.classList.add('is-wr');
    let current = null;
    let zoom = false;
    const frame = el('div', { class: 'wr-frame', title: 'Tap to zoom' });
    const hint = el('p', { class: 'wr-hint', text: 'Tap the report to zoom' });
    const fileName = () => (typeof file === 'function' ? file() : file).replace(/[^\w.-]+/g, '-');

    function fit() {
        if (!current || !frame.isConnected) return;
        const w = frame.clientWidth || 340;
        const pw = current.offsetWidth || 560;
        const s = zoom ? 1 : Math.min(1, w / pw);
        current.style.transform = `scale(${s})`;
        frame.style.height = `${Math.ceil(current.offsetHeight * s)}px`;
        frame.classList.toggle('is-zoom', zoom);
        hint.textContent = zoom ? 'Tap again to fit the screen' : 'Tap the report to zoom';
    }
    frame.addEventListener('click', () => { zoom = !zoom; fit(); });
    window.addEventListener('resize', fit);

    const action = (label, ic, cls, fn) => el('button', { type: 'button', class: `wr-act ${cls}`, onclick: fn }, [el('span', { class: 'wr-act-ic', 'aria-hidden': 'true' }, [icon(ic)]), el('span', { text: label })]);
    const actions = el('div', { class: 'wr-acts' }, [
        action('PDF', 'file-down', 'is-pdf', () => makePdf(app, current, fileName(), landscape, sheet)),
        action('Print', 'printer', 'is-print', () => printPaper(current)),
        action('WhatsApp', 'message-circle', 'is-wa', () => { window.open(`https://wa.me/?text=${encodeURIComponent(text())}`, '_blank', 'noopener'); }),
        action('Picture', 'image', 'is-pic', () => makePicture(app, current, fileName(), sheet))
    ]);

    sheet.refresh = () => {
        current = paper();
        frame.replaceChildren(current);
        sheet.body.replaceChildren(...[top ? top() : null, actions, frame, hint, el('p', { class: 'wr-own', text: 'Only you (the owner) see this report. It is never on the customer\'s bill.' })].filter(Boolean));
        paintIcons();
        requestAnimationFrame(fit);
        setTimeout(fit, 120);
    };
    sheet.refresh();
    return sheet;
}

/** A copy of the paper at full size, off screen, for html2canvas / print. */
function offscreen(paper) {
    const copy = paper.cloneNode(true);
    copy.style.transform = 'none';
    const host = el('div', { class: 'wr-shot-host' }, [copy]);
    document.body.appendChild(host);
    return { host, copy };
}

async function shoot(paper) {
    const { host, copy } = offscreen(paper);
    try { return await shootPaper(copy, { scale: 2, useCORS: true }); } finally { host.remove(); }
}

async function makePicture(app, paper, name, sheet) {
    if (!canShoot()) { sheet.say('Picture maker not loaded yet. Check the internet and try again.'); return; }
    try {
        await sharePng(app, await shoot(paper), `${name}.png`, 'Work report');
    } catch (e) {
        noteError(e, 'report picture');
        sheet.say('Could not make the picture. Try again.');
    }
}

async function makePdf(app, paper, name, landscape, sheet) {
    if (!canShoot() || typeof window.jspdf === 'undefined') { sheet.say('PDF maker not loaded yet. Check the internet and try again.'); return; }
    try {
        app?.showToast?.('Making the PDF…');
        const canvas = await shoot(paper);
        const { jsPDF } = window.jspdf;
        const pdf = new jsPDF({ orientation: landscape ? 'l' : 'p', unit: 'mm', format: 'a4', compress: true });
        const pw = pdf.internal.pageSize.getWidth();
        const ph = pdf.internal.pageSize.getHeight();
        const margin = 8;
        const w = pw - margin * 2;
        const pagePx = Math.floor(((ph - margin * 2) / w) * canvas.width); // canvas pixels that fit on one page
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
        pdf.setProperties({ title: name.replace(/-/g, ' '), creator: 'DrillRig' });
        pdf.save(`${name}.pdf`);
        app?.showToast?.('PDF saved');
    } catch (e) {
        noteError(e, 'report PDF');
        sheet.say('Could not make the PDF. Try again.');
    }
}

/** Print only the paper: the page hides everything else while printing (work-report.css). */
function printPaper(paper) {
    const { host } = offscreen(paper);
    host.id = 'wrPrintHost';
    document.documentElement.classList.add('wr-printing');
    const done = () => { document.documentElement.classList.remove('wr-printing'); host.remove(); window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
    try { window.print(); } catch { /* no print here */ }
    setTimeout(() => { if (host.isConnected && !matchMedia('print').matches) done(); }, 60000);
}
