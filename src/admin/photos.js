// The Google photo of a person in the super admin lists (owner, 31 Dec 2026; server: SQL 0094). The server sends only the end of each
// photo's address, once for a visit; the picture comes from Google straight to this phone, so it is not in our own use. The letter
// stays under it: seen until the photo is there, when there is none, or when Google does not send it.
const FRONT = 'https://lh3.googleusercontent.com/';
const waiting = new Map(); // id → the avatars drawn before the list of photos came
let photos = null; let asked = null;

/** The address of the photo, or '' when it is not one of Google's own. */
export function photoUrl(tail) { return /^[A-Za-z0-9_./=-]{1,300}$/.test(String(tail || '')) ? FRONT + tail : ''; }

function put(av, id) {
    const url = photoUrl(photos?.[id]); if (!url) return;
    const img = document.createElement('img');
    img.alt = ''; img.loading = 'lazy'; img.decoding = 'async'; img.referrerPolicy = 'no-referrer'; // Google refuses some pages that say where they come from
    img.addEventListener('error', () => img.remove(), { once: true });
    img.src = url; av.append(img);
}
/** Puts the photo of this person or business on its round letter, now or when the list is here. */
export function withPhoto(av, id) {
    if (!id) return av;
    if (photos) put(av, id); else waiting.set(id, [...(waiting.get(id) || []), av]);
    return av;
}
/** Asked once a visit. A server without 0094, or no signal: the letters stay. */
export function loadPhotos(rpc) {
    asked ||= rpc('drillrig_admin_photos').then((r) => {
        photos = r && typeof r === 'object' ? r : {};
        for (const [id, list] of waiting) for (const av of list) put(av, id);
        waiting.clear();
    }).catch(() => { photos = {}; waiting.clear(); });
    return asked;
}
