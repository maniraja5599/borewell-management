// Customers ask for a bore by themselves (owner's pick A, 26 Dec 2026): the business's own link and QR, and what they sent.
// The page they open: b/index.html + src/book/book.js. Server: SQL 0073.
//   brand.bookSlug   the short name in the link (made once, never changes: it is printed on lorries)
//   brand.bookQr     true = the QR is printed on every bill. Off until the owner switches it on
// A request is not a booking: it waits here until somebody says Accept (then a normal booking is made) or No.
import { onSwMessage } from '../../pwa/swMessages.js';
import QRCode from 'qrcode';
import { STORAGE_KEYS } from '../../data/storage.js';
import { getAccess, getRole, lockedText, subscriptionEnded } from '../../cloud/access.js';
import { plainRpc } from '../../cloud/plainRpc.js';
import { noteError } from '../../cloud/errorLog.js';
import { el, openSheet } from '../../ui/sheet.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { sharePng } from '../../ui/saveFile.js';
import { dialMobile, showMobile } from '../../core/phone.js';
import { todayYmd } from '../workers/workersMath.js';
import { dayText } from './bookingMath.js';
import { seesRequests } from './bookingStore.js';
import { card, wide } from './bookingKit.js';
import { openBookingForm } from './bookingForms.js';

const SITE = 'drillrig.in/b/?';
export const linkText = (slug) => `${SITE}${slug}`;
export const linkUrl = (slug) => `https://${linkText(slug)}`;
export const mapUrl = (r) => (Number.isFinite(r?.lat) && Number.isFinite(r?.lng) ? `https://www.google.com/maps/search/?api=1&query=${r.lat},${r.lng}` : '');
export const whenText = (w) => ({ week: 'this week', month: 'this month' }[w] || 'only asking');

// ------------------------------------------------------------------ what waits
const DONE = 'drillrig_requests_done'; // answered here, the server does not know yet: [{ of, id, state, booking }]
const none = () => ({ of: '', link: null, rows: [], loaded: false });
let state = none();
let at = 0;
let running = null;
const who = () => { const a = getAccess(); return a?.companyId && a.userId ? `${a.companyId}|${a.userId}` : ''; };
const company = () => getAccess()?.companyId;
const tell = () => { try { window.dispatchEvent(new CustomEvent('drillrig:bookings-changed')); } catch { /* ignore */ } };
const readDone = () => { try { const l = JSON.parse(localStorage.getItem(DONE) || '[]'); return Array.isArray(l) ? l : []; } catch { return []; } };
const writeDone = (l) => { try { localStorage.setItem(DONE, JSON.stringify(l.slice(-50))); } catch { /* full: the server is asked again */ } };

/** Requests that wait for an answer, the newest first. */
export function requests() {
    if (!seesRequests() || state.of !== who()) return [];
    const done = new Set(readDone().map((d) => d.id));
    return state.rows.filter((r) => !done.has(r.id));
}
export const bookLink = () => (state.of && state.of === who() ? state.link : null);

/** Ask the server. Nothing is asked for a business that has no link. maxAge = not again within these ms. */
export async function refreshRequests(app, maxAge = 0, { always = false } = {}) {
    const me = who();
    if (!me || !seesRequests() || (!always && !app?.brand?.bookSlug) || (typeof navigator !== 'undefined' && navigator.onLine === false)) return false;
    if (running) return running;
    if (maxAge && state.of === me && Date.now() - at < maxAge) return true;
    at = Date.now();
    running = (async () => {
        try {
            const mine = readDone().filter((d) => d.of === me);
            for (const d of mine) { await plainRpc('drillrig_book_answer', { p_company: company(), p_id: d.id, p_state: d.state, p_booking: d.booking || null }).catch((e) => { if (e.why !== 'said') throw e; }); writeDone(readDone().filter((x) => x.id !== d.id)); state.rows = state.rows.filter((r) => r.id !== d.id); }
            const r = await plainRpc('drillrig_book_requests', { p_company: company() });
            if (who() !== me) return false;
            const was = JSON.stringify([state.rows, state.link]);
            state = { of: me, link: r?.link || null, rows: Array.isArray(r?.rows) ? r.rows : [], loaded: true };
            keepSlug(app);
            if (was !== JSON.stringify([state.rows, state.link])) tell();
            return true;
        } catch { return false; } finally { running = null; }
    })();
    return running;
}
/** The link goes with the company's details, so the bill on every phone can print its QR. Only the owner writes them. */
function keepSlug(app) {
    if (!state.link?.slug || getRole() !== 'owner' || app.brand.bookSlug === state.link.slug) return;
    saveBrand(app, { bookSlug: state.link.slug });
}
function saveBrand(app, patch) {
    Object.assign(app.brand, patch);
    app.saveToStorage(STORAGE_KEYS.brand, app.brand);
    app.applyBrandToUI?.();
}
/** Taken off the list at once; the server hears it now, or when the signal is back. */
function answer(app, r, how, booking = '') {
    writeDone([...readDone().filter((d) => d.id !== r.id), { of: who(), id: r.id, state: how, booking }]);
    if (how === 'block') state.rows = state.rows.filter((x) => x.id === r.id || x.phone !== r.phone);
    tell();
    refreshRequests(app);
}

// ------------------------------------------------------------------ Bookings page: "Requests 2"
export function requestsPart(app) {
    const list = requests();
    if (!list.length) return [];
    const today = todayYmd();
    const one = (r) => {
        const tel = dialMobile(r.phone);
        const map = mapUrl(r);
        const day = dayOf(r.at);
        return el('div', { class: 'bk-card bk-req', 'data-id': r.id }, [
            el('div', { class: 'bk-req-top' }, [el('span', { class: 'bk-row-tx' }, [el('strong', { text: r.name }), el('small', { text: r.village })]), el('small', { text: day === today ? 'Today' : dayText(day, today) })]),
            el('p', { text: `${r.job === 'rebore' ? 'Re-bore' : 'New bore'}, ${whenText(r.when)}` }),
            el('a', { class: 'bk-btn is-pri', href: `tel:${tel}` }, [icon('phone'), el('span', { text: `Call ${showMobile(r.phone)}` })]),
            map ? el('a', { class: 'bk-btn', href: map, target: '_blank', rel: 'noopener' }, [icon('map-pin'), el('span', { text: 'See the place on the map' })]) : null,
            el('div', { class: 'bk-two' }, [wide('Accept', () => accept(app, r), { cls: 'is-soft' }), wide('No', () => openNo(app, r))])
        ].filter(Boolean));
    };
    return [el('div', { class: 'bk-dayhead' }, [el('h3', {}, ['Requests ', el('b', { class: 'bk-count', text: String(list.length) })]), el('span', { text: 'From your link' })]), ...list.slice(0, 30).map(one)];
}
const dayOf = (iso) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? todayYmd() : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
/** The booking form with their words in it: only the day and the rig are left to choose. */
function accept(app, r) {
    const old = (app.customers || []).find((c) => c && !c.deleted && dialMobile(c.phone) === dialMobile(r.phone));
    openBookingForm(app, {
        job: r.job, customer: { id: '', name: r.name, phone: old?.phone || r.phone, village: r.village, loc: Number.isFinite(r.lat) ? { lat: r.lat, lng: r.lng } : null },
        onSaved: (b) => answer(app, r, 'yes', b.id)
    });
}
function openNo(app, r) {
    const sheet = openSheet({ title: `Say no to ${r.name}?`, sub: 'They are not told. Call them if you want', ic: 'booking' });
    sheet.body.classList.add('bk');
    sheet.body.replaceChildren(
        wide('No, take it off the list', () => { sheet.close(); answer(app, r, 'no'); app.showToast?.(`${r.name}: taken off`); }, { cls: 'is-pri', id: 'bkNo' }),
        wide('No, and block this number', () => { sheet.close(); answer(app, r, 'block'); app.showToast?.(`${showMobile(r.phone)} is blocked`); }, { cls: 'is-red-t', id: 'bkBlock' }),
        el('p', { class: 'bk-say', text: 'A blocked number cannot send you requests again.' })
    );
}
/** Home: "2 new requests". Null when nothing waits. */
export function requestsLine(app, open) {
    const n = requests().length;
    return n ? el('button', { type: 'button', class: 'bk-reqline', id: 'homeRequests', onclick: () => open(app) }, [el('b', { class: 'bk-count', text: String(n) }), el('span', { text: n === 1 ? `New request: ${requests()[0].name}` : 'New requests' }), icon('chevron-right')]) : null;
}

// ------------------------------------------------------------------ the owner's link and QR
/** The row on the Bookings page that opens it. Only the owner. */
export function linkRow(app) {
    if (getRole() !== 'owner') return null;
    const l = bookLink();
    const has = l || app.brand?.bookSlug;
    return el('button', { type: 'button', class: 'bk-linkrow', id: 'bkLink', onclick: () => openBookLink(app) }, [
        icon('qr-code'), el('span', { class: 'bk-row-tx' }, [el('strong', { text: 'Your booking link' }), el('small', { text: !has ? 'Customers send their name and place to you' : l && !l.on ? 'Off now: no requests come' : 'Send it, or print the QR' })]), icon('chevron-right')]);
}
/** The QR with a white edge. Returns false when it could not be drawn. */
export function drawBookQr(canvas, slug, scale = 6) {
    if (!canvas || !slug) return false;
    try { QRCode.toCanvas(canvas, linkUrl(slug), { scale, margin: 2, errorCorrectionLevel: 'M', color: { dark: '#000000', light: '#ffffff' } }, (e) => { if (e) console.warn('booking QR not drawn', e); }); return true; } catch { return false; }
}
/** A big picture for the lorry or the shop: name, "Scan to book a bore", QR, link, phone. */
export function lorryPicture(brand, slug) {
    const W = 1200; const H = 1600;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d');
    const line = (text, y, size, color, weight = 800) => { let s = size; do { x.font = `${weight} ${s}px Inter, system-ui, sans-serif`; s -= 2; } while (x.measureText(text).width > W - 120 && s > 26); x.fillStyle = color; x.textAlign = 'center'; x.fillText(text, W / 2, y); };
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, W, H);
    x.fillStyle = '#14532d'; x.fillRect(0, 0, W, 330);
    line(String(brand.companyName || 'Borewells'), 150, 92, '#ffffff');
    line('Scan to book a bore', 255, 64, '#d5f5e0', 700);
    const q = document.createElement('canvas');
    if (!drawBookQr(q, slug, 24)) return null;
    x.imageSmoothingEnabled = false;
    x.drawImage(q, 150, 380, 900, 900);
    line(linkText(slug), 1360, 50, '#0f1a14', 700);
    const phone = String(brand.phones || '').split(',')[0].trim();
    if (phone) line(phone, 1490, 84, '#14532d');
    return c;
}
export function openBookLink(app) {
    if (getRole() !== 'owner') { app.showToast?.('Only the owner can do this. Sign in first.'); return null; }
    const sheet = openSheet({ title: 'Your booking link', sub: 'Customers ask without an app and without sign-in', ic: 'booking' });
    sheet.body.classList.add('bk');
    let busy = false;
    let bad = '';
    const set = async (on) => {
        if (busy) return;
        busy = true; bad = ''; draw();
        try {
            const r = await plainRpc('drillrig_book_link', { p_company: company(), p_on: on });
            state = { ...(state.of === who() ? state : none()), of: who(), link: { slug: r.slug, on: r.on } };
            keepSlug(app); tell();
        } catch (e) { bad = e.message; }
        busy = false; draw();
    };
    const sw = (id, title, text, on, onclick) => el('button', { type: 'button', role: 'switch', id, 'aria-checked': String(on), class: `bk-sw${on ? ' is-on' : ''}`, onclick }, [el('span', { class: 'bk-row-tx' }, [el('strong', { text: title }), el('small', { text })]), el('i')]);
    const save = async (e) => {
        const b = e.currentTarget; b.disabled = true;
        try { await sharePng(app, lorryPicture(app.brand, bookLink().slug), 'Booking-QR.png', 'Booking QR'); } catch (err) { noteError(err, 'booking QR'); app.showToast?.('The picture could not be made. Try again.'); }
        b.disabled = false;
    };
    function draw() {
        if (!sheet.body.isConnected) return;
        const l = bookLink();
        const err = bad ? el('p', { class: 'bk-warn', role: 'alert' }, [icon('triangle-alert'), el('span', { text: bad })]) : null;
        if (!l) {
            sheet.body.replaceChildren(...[
                card([el('ol', { class: 'bk-how' }, ['You send the link on WhatsApp, or paste the QR on the lorry.', 'The customer types name, mobile number and village. No price is shown.', 'You get a phone message and call them. Accept makes it a booking.'].map((t) => el('li', { text: t })))]),
                err,
                wide(busy ? 'Making your link…' : 'Make my link', () => { if (subscriptionEnded()) { app.showToast?.(lockedText('Booking link')); return; } set(true); }, { cls: 'is-pri', id: 'bkMakeLink' }),
                el('p', { class: 'bk-say', text: `The page shows your company name${app.brand?.address ? ' and address' : ''}, and your phone number after they send.` })
            ].filter(Boolean));
        } else {
            const qr = el('canvas', { class: 'bk-qr', 'aria-label': 'QR code of your booking link' });
            sheet.body.replaceChildren(...[
                el('div', { class: `bk-qrbox${l.on ? '' : ' is-off'}` }, [qr, el('strong', { text: linkText(l.slug) }), l.on ? null : el('small', { text: 'Off now. The page asks them to call you.' })].filter(Boolean)),
                err,
                wide('Send on WhatsApp', null, { cls: 'is-pri', id: 'bkLinkWa', href: `https://wa.me/?text=${encodeURIComponent(`Need a borewell? Send us your name and place here, we call you back:\n${linkUrl(l.slug)}\n\n${app.brand?.companyName || ''}`.trim())}` }),
                el('div', { class: 'bk-two' }, [wide('Save the QR for the lorry', save, { id: 'bkQrSave' }), wide('See the page', null, { id: 'bkLinkSee', href: linkUrl(l.slug) })]),
                card([
                    sw('bkQrBill', 'Print the QR on every bill', 'At the bottom of the bill', app.brand?.bookQr === true, () => { saveBrand(app, { bookQr: app.brand?.bookQr !== true }); draw(); }),
                    sw('bkTake', 'Take requests', 'Switch off when all rigs are full', l.on, () => set(!l.on))
                ], 'is-list')
            ].filter(Boolean));
            drawBookQr(qr, l.slug, 6);
        }
        paintIcons();
    }
    draw();
    if (!bookLink()) refreshRequests(app, 0, { always: true }).then(() => { if (!busy) draw(); });
    return sheet;
}

/** The strip at the bottom of the bill (index.html #rcptBookBox). Called whenever the company's details are painted. */
export function paintBillQr(brand) {
    const box = document.getElementById('rcptBookBox');
    if (!box) return;
    const on = Boolean(brand?.bookQr === true && brand.bookSlug && drawBookQr(document.getElementById('rcptBookQr'), brand.bookSlug));
    box.style.display = on ? 'flex' : 'none';
    if (on) document.getElementById('rcptBookLink').textContent = linkText(brand.bookSlug);
}

export function initBookLink(app) {
    app.openBookLink = () => openBookLink(app);
    const look = (age) => { refreshRequests(app, age); };
    setTimeout(() => look(0), 4000); // after the app is open and signed in
    document.addEventListener('visibilitychange', () => { if (!document.hidden) look(2 * 60000); });
    window.addEventListener('online', () => look(5000));
    onSwMessage((e) => { if (e.data?.type === 'drillrig-alert' || (e.data?.type === 'drillrig-open-reminders' && e.data.card === 'bookings')) look(0); });
}
