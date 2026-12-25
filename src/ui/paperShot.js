// A picture of one paper (a bill, a report, an account), made with html2canvas.
//
// html2canvas copies the WHOLE page, with the worked-out style of every element, before it draws. With all the
// app's pages in it (8,000+ elements) one bill PDF took 7 s on a fast computer and up to a minute on a small
// phone, and by then the phone no longer opened its Share list (a tap counts for about 5 s). Now only the
// paper, what it stands in and the styles are copied: the same picture in a blink (23 Dec 2026).

/** False while the picture maker (a file from the internet) is not loaded. */
export const canShoot = () => typeof window !== 'undefined' && typeof window.html2canvas !== 'undefined';

/** What html2canvas may leave out: everything that is not in the paper, around it, or a style. */
export const leaveOut = (paper) => (e) => !(paper.contains(e) || e.contains(paper) || document.head.contains(e));

/** The paper (an element that is on the page) as a canvas. */
export const shootPaper = (paper, opts = {}) => window.html2canvas(paper, { backgroundColor: '#ffffff', logging: false, ignoreElements: leaveOut(paper), ...opts });

/** The paper (an element that is on the page) as a one-page A4 PDF file. */
export async function paperPdf(paper, title = '') {
    const canvas = await shootPaper(paper, { scale: 2 });
    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF({ orientation: 'p', unit: 'mm', format: 'a4', compress: true });
    const w = pdf.internal.pageSize.getWidth() - 20;
    pdf.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG', 10, 10, w, Math.min((canvas.height / canvas.width) * w, pdf.internal.pageSize.getHeight() - 20), undefined, 'FAST');
    pdf.setProperties({ title, creator: 'DrillRig' });
    return pdf.output('blob');
}
