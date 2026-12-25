// The free blank borewell bill for drillrig.in/borewell-bill-format.html (owner, 25 Dec 2026, canvas board 16):
//   node scripts/bill-format-files.mjs   writes public/borewell-bill-format.pdf (print it, write by hand)
// The Excel one: python scripts/bill-format-excel.py. Run again only when the lines change; the files are kept in the repo.
import puppeteer from 'puppeteer-core';

const line = (label, w = 1) => `<span class="f" style="flex:${w}"><i>${label}</i><b></b></span>`;
const rows = ['1 to ______ ft', '______ to ______ ft', '______ to ______ ft', '______ to ______ ft', '______ to ______ ft', '7" casing pipe', '10" casing pipe', 'Bore bata', 'Flushing', 'Transport', '', ''];
const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Borewell bill format (blank)</title><style>
@page{size:A4;margin:12mm}*{box-sizing:border-box}html{background:#fff}body{margin:0;font:11.5pt Arial,sans-serif;color:#0f172a}
.box{border:1.4pt solid #14532d;border-radius:3mm;overflow:hidden}.p{padding:4mm 5mm}.p+.p,.p+table,table+.p{border-top:.8pt solid #64748b}
.r{display:flex;gap:6mm;margin-top:4mm}.r:first-child{margin-top:0}.f{display:flex;align-items:flex-end;gap:2mm;min-height:7mm}.f i{font-style:normal;white-space:nowrap}.f b{flex:1;border-bottom:.8pt solid #475569;height:6mm}
h1{margin:0 0 2mm;font-size:15pt;color:#14532d;text-align:center}
table{width:100%;border-collapse:collapse}th{font-size:10.5pt;text-align:left;background:#ecfdf3;color:#14532d}th,td{border:.6pt solid #94a3b8;padding:0 3mm;height:8mm}th:first-child,td:first-child{border-left:0}th:last-child,td:last-child{border-right:0}
tr:first-child th{border-top:0}tr:last-child td{border-bottom:0}.n{text-align:right;width:24mm}.a{width:36mm}.t td{font-weight:700}
.foot{margin-top:3mm;font-size:9pt;color:#475569;display:flex;justify-content:space-between}</style></head><body><div class="box">
<div class="p"><h1>BILL</h1><div class="r">${line('Business name')}</div><div class="r">${line('Address', 2)}${line('Mobile')}</div></div>
<div class="p"><div class="r">${line('Bill no.')}${line('Date')}</div><div class="r">${line('Customer', 2)}${line('Mobile', 1.2)}</div><div class="r">${line('Bore site (village)', 2)}${line('Bit size', 1.2)}</div>
<div class="r"><span class="f">Work: &nbsp;▢ New bore &nbsp;&nbsp;▢ Re-bore</span>${line('Total feet')}</div></div>
<table><tr><th>Particulars</th><th class="n">Feet</th><th class="n">Rate</th><th class="n a">Amount ₹</th></tr>
${rows.map((x) => `<tr><td>${x}</td><td class="n"></td><td class="n"></td><td class="n a"></td></tr>`).join('')}
${['Total', 'Advance paid on ____ / ____ / ______', 'Balance to pay'].map((x) => `<tr class="t"><td colspan="3">${x}</td><td class="n a"></td></tr>`).join('')}</table>
<div class="p"><div class="r">${line('Amount in words')}</div><div class="r"><span class="f">Paid by: &nbsp;▢ Cash &nbsp;&nbsp;▢ UPI &nbsp;&nbsp;▢ Bank</span></div><div class="r" style="margin-top:11mm">${line('Customer')}${line('For the business')}</div></div></div>
<div class="foot"><span>With GST: write “Tax invoice”, both GSTINs, SAC 995434 and the GST lines.</span><span>drillrig.in</span></div></body></html>`;

const b = await puppeteer.launch({ headless: 'new', executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
const p = await b.newPage();
await p.setContent(html);
await p.pdf({ path: 'public/borewell-bill-format.pdf', format: 'A4', printBackground: true, preferCSSPageSize: true });
if (process.argv[2]) { await p.setViewport({ width: 703, height: 1032 }); await p.screenshot({ path: process.argv[2] }); }
await b.close();
