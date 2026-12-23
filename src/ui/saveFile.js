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

/**
 * The Share list. Returns 'shared', 'closed' (the person closed it) or 'no': this phone cannot share the file
 * (Android refuses Excel even after it said yes), or the tap was too long ago.
 */
export async function shareFile(blob, name, type, title = name) {
    const file = new File([blob], name, { type });
    if (!navigator.canShare?.({ files: [file] })) return 'no';
    try { await navigator.share({ files: [file], title }); return 'shared'; } catch (e) { return e?.name === 'AbortError' ? 'closed' : 'no'; }
}

/** The Share list, or saved on this phone when it does not open. Returns 'shared' | 'closed' | 'saved'. */
export async function shareOrSave(app, blob, name, type, title) {
    const did = await shareFile(blob, name, type, title);
    if (did !== 'no') return did;
    saveFile(app, blob, name);
    return 'saved';
}

/** A drawn paper (canvas) as a picture file: Share list or saved. */
export async function sharePng(app, canvas, name, title) {
    const blob = canvas ? await new Promise((resolve) => canvas.toBlob(resolve, 'image/png')) : null;
    if (!blob) throw new Error('no picture');
    return shareOrSave(app, blob, name, 'image/png', title);
}
