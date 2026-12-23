// Give a made file (Excel, PDF) to the person: save it on this phone, or the phone's Share list (WhatsApp).
import { el } from './sheet.js';

export const fileSafe = (s) => String(s).replace(/[–—]/g, '-').replace(/[\\/:*?"<>|\s,.&+()]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 80);

export function saveFile(app, blob, name) {
    const url = URL.createObjectURL(blob);
    const a = el('a', { href: url, download: name });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    app?.showToast?.(`Saved ${name}`);
}

/** The Share list. Returns 'shared', 'closed' (the person closed it) or 'no' (this phone cannot share files). */
export async function shareFile(blob, name, type) {
    const file = new File([blob], name, { type });
    if (!navigator.canShare?.({ files: [file] })) return 'no';
    try { await navigator.share({ files: [file], title: name }); return 'shared'; } catch (e) { return e?.name === 'AbortError' ? 'closed' : 'no'; }
}

export async function shareOrSave(app, blob, name, type) {
    if (await shareFile(blob, name, type) === 'no') saveFile(app, blob, name);
}
