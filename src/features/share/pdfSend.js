// The bill's PDF is ready: send it or keep it (owner pick A, 31 Dec 2026; a user asked how to send the bill as PDF).
// A web app may not put a file into a chosen chat, so the phone's Share list opens: WhatsApp, then the customer.
// Making the PDF takes longer than a tap stays "fresh", so Send is a tap of its own. A computer downloads it as before.
import { btn, el, openSheet } from '../../ui/sheet.js';
import { shareFile } from '../../ui/saveFile.js';

const TYPE = 'application/pdf';

/** May this phone share a PDF? */
export function canSendPdf() {
    try { return matchMedia('(pointer: coarse)').matches && Boolean(navigator.canShare?.({ files: [new File(['x'], 'x.pdf', { type: TYPE })] })); } catch { return false; }
}

/** save() keeps the file on the phone. custName: the person to pick in WhatsApp, when the bill has one. */
export function openPdfSend({ blob, name, billNo, custName = '', docType = '', save }) {
    const what = docType === 'INVOICE' ? 'Bill' : 'Quotation';
    const sh = openSheet({ title: 'PDF is ready', sub: [`${what} ${billNo}`, custName].filter(Boolean).join(' · '), ic: 'file-text' });
    const keep = (text) => { save(); sh.say(text, true); };
    const send = btn('Send on WhatsApp', { kind: 'pri', ic: 'message-circle', cls: 'lg-wide', onclick: async () => {
        send.disabled = true;
        const did = await shareFile(blob, name, TYPE, `${what} ${billNo}`);
        send.disabled = false;
        if (did === 'shared') sh.close();
        else if (did === 'no') keep('Saved on this phone. In WhatsApp open the chat, tap the clip, Document, and pick it.');
    } });
    sh.body.append(el('p', { class: 'lg-hint', text: `Your phone shows its Share list. Tap WhatsApp, then pick ${custName || 'the customer'}.` }),
        send, btn('Save on this phone', { ic: 'download', cls: 'lg-wide', onclick: () => keep('Saved in Downloads on this phone.') }));
    return sh;
}
