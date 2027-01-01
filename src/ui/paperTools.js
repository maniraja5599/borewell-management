// The picture maker (html2canvas) and the PDF maker (jsPDF) from cdnjs, 130 KB. They stood in index.html and took the line away from
// the app itself on a slow internet; now they come when the app stands (1 Jan 2027). public/sw.js keeps both on the phone.
// The same files and checks as in public/sw.js (CDN_ASSETS) and reports/fullDownload.js.
const TOOLS = [
    ['https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js', 'sha384-ZZ1pncU3bQe8y31yfZdMFdSpttDoPmOZg2wguVK9almUodir1PghgT0eY7Mrty8H'],
    ['https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js', 'sha384-JcnsjUPPylna1s1fvi1u12X5qjY5OL56iySh75FdtrwhO/SWXgMjoVqcKyIIWOLk']
];
const AGAIN_MS = 20e3;
function load([src, integrity]) {
    if (document.querySelector(`script[src="${src}"]`)) return;
    const s = document.createElement('script');
    Object.assign(s, { src, integrity, crossOrigin: 'anonymous', async: true });
    // It did not come (no signal): before, only closing and opening the app brought it. Now again when the signal is back.
    s.onerror = () => { s.remove(); const next = () => { clearTimeout(timer); window.removeEventListener('online', next); load([src, integrity]); }; const timer = setTimeout(next, AGAIN_MS); window.addEventListener('online', next); };
    document.head.append(s);
}
export function loadPaperTools() { TOOLS.forEach(load); }
