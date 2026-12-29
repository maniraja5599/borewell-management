// The one table → PDF maker (owner, 23 Dec 2026: Reports, GST list). Pages are drawn straight on a
// canvas, page by page, so 10 rows and 2,000 rows both work on a small phone (html2canvas on one tall
// page came out empty after about 250 rows) and Tamil names and ₹ come out right.
//   { company, sub, title, period, boxes: [[label, value]], cols: [{ label, w, num }], rows: [[text]],
//     foot: [text], note }
const W = 1684; // A4 on its side, 144 dots an inch
const H = 1191;
const M = 48;
const LINE = 25;
const FONT = 'Inter, "Noto Sans Tamil", Arial, sans-serif';
const GREEN = '#15803d';
/** More rows than this: the Excel file is the right one (a PDF of 90+ pages helps nobody). */
export const PDF_ROWS = 2000;

/** Text in at most `max` lines of this width; what does not fit ends with "…". */
export function wrapText(g, text, width, max = 2) {
    const words = String(text ?? '').replace(/\s+/g, ' ').trim().split(' ');
    const lines = [];
    let line = '';
    const cut = (s) => { let t = s; while (t.length > 1 && g.measureText(`${t}…`).width > width) t = t.slice(0, -1); return `${t}…`; };
    for (let i = 0; i < words.length; i += 1) {
        const next = line ? `${line} ${words[i]}` : words[i];
        if (g.measureText(next).width <= width) { line = next; continue; }
        if (!line || lines.length === max - 1) { lines.push(cut(line ? next : words[i])); line = ''; if (lines.length >= max) return lines; continue; }
        lines.push(line);
        line = words[i];
        if (g.measureText(line).width > width) { lines.push(cut(line)); line = ''; if (lines.length >= max) return lines; }
    }
    if (line) lines.push(line);
    return lines.length ? lines : [''];
}

/** Draws every page on one canvas; onPage(canvas, pageNo) after each. Returns the number of pages. */
export async function drawPages(doc, onPage, { canvas = document.createElement('canvas'), logo = null, before = 0 } = {}) {
    canvas.width = W; canvas.height = H;
    const g = canvas.getContext('2d');
    const inner = W - M * 2;
    const all = doc.cols.reduce((s, c) => s + c.w, 0);
    const cols = [];
    let x = M;
    for (const c of doc.cols) { const w = (c.w / all) * inner; cols.push({ ...c, x, w }); x += w; }
    const font = (size, weight = 400) => { g.font = `${weight} ${size}px ${FONT}`; };
    const text = (s, px, py, { color = '#111827', right = false } = {}) => { g.fillStyle = color; g.textAlign = right ? 'right' : 'left'; g.fillText(s, px, py); };
    const cell = (c, s, y) => text(s, c.num ? c.x + c.w - 8 : c.x + 8, y, { right: c.num });
    const measure = (row, weight = 400) => { font(17, weight); return cols.map((c, i) => wrapText(g, row[i], c.w - 16, 2)); };
    let page = 0;
    let y = 0;
    const start = () => {
        page += 1;
        g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, H);
        g.textBaseline = 'alphabetic';
        y = M;
        if (page === 1) {
            font(32, 700); text(wrapText(g, doc.company || 'My business', inner * 0.6, 1)[0], M, y + 30, { color: GREEN });
            font(24, 700); text(doc.title, W - M, y + 28, { right: true });
            font(18, 400); if (doc.sub) text(wrapText(g, doc.sub, inner * 0.55, 1)[0], M, y + 60, { color: '#374151' });
            text(doc.period || '', W - M, y + 60, { color: '#374151', right: true });
            y += 78;
            g.fillStyle = GREEN; g.fillRect(M, y, inner, 3);
            y += 20;
            const boxes = (doc.boxes || []).slice(0, 6);
            if (boxes.length) {
                const bw = (inner - (boxes.length - 1) * 12) / boxes.length;
                boxes.forEach(([k, v], i) => {
                    const bx = M + i * (bw + 12);
                    g.strokeStyle = '#d1d5db'; g.lineWidth = 1.5; g.strokeRect(bx, y, bw, 70);
                    font(15, 600); text(wrapText(g, k, bw - 24, 1)[0], bx + 12, y + 27, { color: '#6b7280' });
                    font(22, 700); text(String(v), bx + 12, y + 55);
                });
                y += 88;
            }
        } else {
            font(16, 600); text(wrapText(g, [doc.company, doc.title, doc.period].filter(Boolean).join(' · '), inner, 1)[0], M, y + 16, { color: '#374151' });
            y += 30;
        }
        font(16, 700);
        const heads = cols.map((c) => wrapText(g, c.label, c.w - 16, 2));
        const hh = Math.max(...heads.map((h) => h.length)) * 21 + 15;
        g.fillStyle = GREEN; g.fillRect(M, y, inner, hh);
        cols.forEach((c, i) => heads[i].forEach((s, n) => text(s, c.num ? c.x + c.w - 8 : c.x + 8, y + 24 + n * 21, { color: '#ffffff', right: c.num })));
        y += hh;
    };
    const end = async () => {
        font(15, 400);
        text(`Page ${before + page}`, M, H - 26, { color: '#6b7280' });
        const lw = logo ? (logo.naturalWidth / logo.naturalHeight) * 20 : 0;
        if (logo) g.drawImage(logo, W - M - lw, H - 42, lw, 20);
        text(logo ? 'Made with' : 'Made with DrillRig', W - M - (lw ? lw + 8 : 0), H - 26, { color: '#6b7280', right: true });
        await onPage(canvas, page);
    };
    const bottom = H - M - 22;
    const put = async (cells, weight, top = false) => {
        const h = Math.max(...cells.map((c) => c.length)) * LINE + 12;
        if (y + h > bottom) { await end(); start(); }
        font(17, weight);
        g.fillStyle = top ? '#111827' : '#e5e7eb';
        g.fillRect(M, top ? y : y + h - 1, inner, top ? 2 : 1);
        cols.forEach((c, i) => cells[i].forEach((s, n) => cell(c, s, y + 25 + n * LINE)));
        y += h;
    };
    start();
    for (const r of doc.rows) await put(measure(r), 400);
    if (doc.foot) await put(measure(doc.foot, 700), 700, true);
    if (doc.note) {
        font(15, 400);
        const lines = wrapText(g, doc.note, inner, 4);
        if (y + 16 + lines.length * 22 > bottom) { await end(); start(); font(15, 400); }
        lines.forEach((s, i) => text(s, M, y + 30 + i * 22, { color: '#4b5563' }));
    }
    await end();
    return page;
}

export const pdfReady = () => typeof window !== 'undefined' && typeof window.jspdf !== 'undefined';

/** The PDF file; a list of docs = one file, each list starts on its own page. A page takes a few hundredths of a second. */
export async function tablePdf(what) {
    const docs = [what].flat();
    const doc = docs[0];
    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF({ orientation: 'l', unit: 'mm', format: 'a4', compress: true });
    const pw = pdf.internal.pageSize.getWidth();
    const ph = pdf.internal.pageSize.getHeight();
    try { await Promise.all([400, 600, 700].map((w) => document.fonts.load(`${w} 17px Inter`, 'A₹'))); } catch { /* the phone's own letters */ }
    const logo = await new Promise((done) => { const i = new Image(); i.onload = () => done(i.naturalHeight ? i : null); i.onerror = () => done(null); i.src = 'drillrig_logo.webp'; });
    let done = 0;
    for (const d of docs) {
        const before = done;
        await drawPages(d, async (canvas) => {
            done += 1;
            if (done > 1) pdf.addPage();
            pdf.addImage(canvas.toDataURL('image/jpeg', 0.86), 'JPEG', 0, 0, pw, ph, undefined, 'FAST');
            if (done % 5 === 0) await new Promise((r) => setTimeout(r, 0)); // let the phone breathe
        }, { logo, before });
    }
    pdf.setProperties({ title: `${doc.title} ${doc.period || ''}`.trim(), creator: 'DrillRig' });
    return pdf.output('blob');
}
