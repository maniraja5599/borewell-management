// The UPI ID inside a picture of a QR (owner, 25 Dec 2026): a screenshot of the owner's GPay / PhonePe / Paytm QR
// or a photo of the QR board. Read on this phone only: the picture goes nowhere and is not kept.
import { upiKind } from './upiQr.js';

const text = (v) => { try { return decodeURIComponent(String(v || '').replace(/\+/g, ' ')); } catch { return String(v || ''); } };

/** The parts of a shop QR of a bank ("000201…"): two digits what, two digits how long, the value. */
function emvParts(s) {
    const out = {};
    for (let i = 0; i + 4 <= s.length;) {
        const n = Number(s.slice(i + 2, i + 4));
        if (!/^\d{4}$/.test(s.slice(i, i + 4)) || i + 4 + n > s.length) break;
        out[s.slice(i, i + 2)] = s.slice(i + 4, i + 4 + n);
        i += 4 + n;
    }
    return out;
}

/** What a QR says: { upiId, upiName } or null when it is not a QR to pay by UPI. */
export function upiFromQr(raw) {
    const s = String(raw || '').trim();
    let id = '', name = '';
    if (/^upi:\/\/pay\/?\?/i.test(s)) {
        for (const part of s.slice(s.indexOf('?') + 1).split('&')) {
            const [k, ...v] = part.split('=');
            if (k.toLowerCase() === 'pa') id = text(v.join('=')).trim();
            if (k.toLowerCase() === 'pn') name = text(v.join('=')).trim();
        }
    } else if (/^000201/.test(s)) {
        const all = emvParts(s);
        for (let t = 26; t <= 51 && !id; t += 1) id = Object.values(emvParts(all[t] || '')).find((x) => upiKind(x) === 'ok') || '';
        name = String(all['59'] || '').trim();
    }
    if (upiKind(id) !== 'ok') return null;
    return { upiId: id, upiName: name.replace(/\s+/g, ' ').slice(0, 60) };
}

const load = (file) => new Promise((done, fail) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => done({ img, free: () => URL.revokeObjectURL(url) });
    img.onerror = () => { URL.revokeObjectURL(url); fail(new Error('not a picture')); };
    img.src = url;
});

/**
 * Read a picture. { upiId, upiName } | { why: 'picture' | 'none' | 'other' | 'net' }.
 * none = no QR seen in it, other = a QR but not for UPI, net = the reader is not on this phone yet.
 */
export async function readQrPicture(file) {
    let jsQR;
    try { jsQR = (await import('jsqr')).default; } catch { return { why: 'net' }; }
    let pic;
    try { pic = await load(file); } catch { return { why: 'picture' }; }
    try {
        const { img } = pic;
        const long = Math.max(img.naturalWidth, img.naturalHeight);
        if (!long) return { why: 'picture' };
        const c = document.createElement('canvas');
        const x = c.getContext('2d', { willReadFrequently: true });
        let other = false;
        // A big photo first small (fast, less noise), then sharper for a small QR on a big board.
        for (const size of [...new Set([1000, 600, 1600, 2400].map((n) => Math.min(n, long)))]) {
            const k = size / long;
            c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
            x.fillStyle = '#ffffff'; x.fillRect(0, 0, c.width, c.height); // a see-through picture
            x.drawImage(img, 0, 0, c.width, c.height);
            const got = jsQR(x.getImageData(0, 0, c.width, c.height).data, c.width, c.height);
            await new Promise((r) => setTimeout(r, 0)); // the page stays alive between the tries
            if (!got?.data) continue;
            const upi = upiFromQr(got.data);
            if (upi) return upi;
            other = true;
        }
        return { why: other ? 'other' : 'none' };
    } catch { return { why: 'picture' }; } finally { pic.free(); }
}
