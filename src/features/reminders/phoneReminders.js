// 1d-2 Phone reminders (owner picked A on the canvas, 13 Dec 2026): one message a day from our
// server, only when something is due. The app decides what is due — the same reminder cards it
// shows on Bills, plus papers that fall due later — and keeps that list on the server with this
// phone's push address (SQL 0034). The edge function "drillrig-push" sends it at the chosen hour.
//   initPhoneReminders(app)     keeps the list fresh; a tap on the message opens the Notifications page
//   phoneRow(app)               the Phone alerts row on the Notifications page
//   openPhoneReminders(app)     on / off, time, what to send, test message
// Owner and manager only; each phone turns it on for itself.
import { canIosPush, iosAddress, iosPermission, iosPushOff } from '../../platform/iosPush.js';
import { onSwMessage } from '../../pwa/swMessages.js';
import { getAccess, getRole } from '../../cloud/access.js';
import { getSupabase } from '../../cloud/auth.js';
import { el, btn, openSheet } from '../../ui/sheet.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { lineBox } from '../../ui/lineRow.js';
import { svg3d } from '../../ui/icons3d.js';
import { todayYmd } from '../workers/workersMath.js';
import { paperRow } from './cardRows.js';
import { pic, rowEl, rowOf } from './reminderRows.js';
import { papersDue, vehicleTitle, shortYmd } from '../units/unitMath.js';
import { readVehicles, unitRigs } from '../units/unitsUI.js';
import { attendItem, readReminder } from '../workers/attendRemind.js';
import { readWorkers } from '../workers/staffForm.js';
import { isActive } from '../workers/attendanceMath.js';
import { BORE_HOURS, EVENING_HOUR, boreItems, readBoreRemind, saveBoreRemind } from '../bookings/boreRemind.js';
import { seesBookings } from '../bookings/bookingStore.js';

export const VAPID_PUBLIC = 'BNEJRhCOYnirrdIdyJCL77GjAjiOJBGO8t0id-adsC8HcJ7dk56K9YtyDfJoz3xw2ni7k1VFeqHDjNbzhsXoGLc';
export const KEY = 'drillrig_phone_reminders';
export const HOURS = [6, 7, 8, 9, 18]; // quick picks; any full hour can be chosen (22 Dec 2026)
const okHour = (h) => (Number.isInteger(h) && h >= 0 && h <= 23 ? h : 8);
export const KINDS = [
    ['papers', 'Papers', 'Insurance, FC, permit …', 'file-text'], ['service', 'Service', 'Compressor and vehicles', 'wrench'], ['emi', 'Loan EMI', 'Before the day', 'landmark'],
    ['payments', 'Customer payments', 'The day they said they pay', 'indian-rupee'], ['stock', 'Pipes and diesel', 'Running low', 'cylinder'],
    ['bits', 'Bits', 'Size getting small', 'drill'], ['hammers', 'Hammers', 'Service, or feet over', 'hammer'], ['readings', 'Meter readings', 'Km and hours', 'gauge']
];
// Bits and hammers have their own switch (owner, 25 Dec 2026). The server knows one kind for both ('stock'), so this
// phone itself leaves out what is switched off.
const APART = ['bits', 'hammers'];
const serverKinds = (kinds) => [...new Set(kinds.map((k) => (APART.includes(k) ? 'stock' : k)))];
// At once (owner, 22 Dec 2026; SQL 0038): only for owners, sent by the server when it happens.
export const INSTANT = [
    ['bill', 'New bill', 'When staff save a bill', 'receipt'], ['paid', 'Payment taken', 'Cash or UPI entered by staff', 'coins'],
    ['spent', 'Money spent', 'When staff enter an expense, diesel or advance', 'wallet'], // from an amount of the owner's choice (SQL 0074)
    ['ask', 'Needs your OK', 'Allow or refuse from the message', 'key'], ['joined', 'Person joined', 'Someone accepted your invite', 'users'],
    ['today', 'Today\'s total', 'At 8 PM: feet, got and spent. Nothing on a day without work', 'trending-up']
];
export const SPENT_FROM = [0, 1000, 5000, 10000]; // quick picks; any amount can be typed
const SPENT_FIRST = 5000; // as push_sub.spent_from on the server
export const okSpent = (n) => (Number.isInteger(n) && n >= 0 && n <= 10000000 ? n : SPENT_FIRST);
const INSTANT_KEYS = INSTANT.map((x) => x[0]);
const DAILY_DEFAULT = ['papers', 'service', 'emi', 'payments', 'stock', 'bits', 'hammers'];
export const defaultKinds = (role) => (role === 'owner' ? [...DAILY_DEFAULT, ...INSTANT_KEYS] : [...DAILY_DEFAULT]);
/** The kinds on this phone. Turned on before instant alerts existed (v < 2): an owner gets them too.
 *  Before "Today's total" (v < 3) and "Money spent" (v < 4): an owner who gets new bills gets them too, as SQL 0044 and 0074 do on the server. */
export function kindsOf(s, role) {
    if (!Array.isArray(s?.kinds)) return defaultKinds(role);
    // Saved before bits and hammers had their own switch: on if "Low stock, bits & hammers" was on (hammer service was "Service").
    if (!s.apart) return kindsOf({ ...s, apart: true, kinds: [...s.kinds, ...(s.kinds.includes('stock') ? ['bits'] : []), ...(s.kinds.includes('stock') || s.kinds.includes('service') ? ['hammers'] : [])] }, role);
    const daily = s.kinds.filter((k) => !INSTANT_KEYS.includes(k));
    if (role !== 'owner') return daily;
    if ((s.v || 1) < 2) return [...daily, ...INSTANT_KEYS];
    const add = s.kinds.includes('bill') ? [(s.v || 1) < 3 && 'today', (s.v || 1) < 4 && 'spent'].filter((k) => k && !s.kinds.includes(k)) : [];
    return [...s.kinds, ...add];
}
// Reminder card on Bills → kind of message.
export const CARD_KIND = { storageCard: 'storage', paperDueCard: 'papers', serviceDueCard: 'service', emiCard: 'emi', payCard: 'payments', stockLowCard: 'stock', toolLifeCard: 'bits', hammerLifeCard: 'hammers', hammerServiceCard: 'hammers', dieselLowCard: 'stock', readingsCard: 'readings', attendCard: 'attendance' };

const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { return {}; } };
const write = (s) => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* ignore */ } };
export const hourText = (h) => `${h % 12 || 12} ${h >= 12 ? 'PM' : 'AM'}`;

const webPush = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
export const supported = () => typeof window !== 'undefined' && (canIosPush() || webPush());
/** 'granted' | 'denied' | 'default', in a browser and in the iPhone app. */
export const permission = () => (canIosPush() ? iosPermission() : typeof Notification === 'undefined' ? 'default' : Notification.permission);
/** This phone's address for messages, as { endpoint, keys }; asks the person when it has to. */
async function address() {
    const no = () => new Error('Notifications are blocked for DrillRig. Allow them in the phone settings, then try again.');
    if (canIosPush()) { const a = await iosAddress(); if (!a) throw no(); return a; }
    if (await Notification.requestPermission() !== 'granted') throw no();
    const reg = await navigator.serviceWorker.ready;
    return ((await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(VAPID_PUBLIC) })).toJSON();
}
export const phoneAlertsOn = () => Boolean(read().on);
export const allowed = () => Boolean(getAccess()) && ['owner', 'manager'].includes(getRole() || '');

const addDays = (ymd, n) => { const d = new Date(`${ymd}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

/** A row (cardRows.js) as a message for later. One thing with a date takes it along: the server counts the days when it sends. */
function itemOf(kind, r, on, days) {
    if (!r.title) return null;
    const dated = r.till && !r.list;
    return {
        kind, title: r.title.slice(0, 80), text: (kind === 'papers' && dated ? `Till ${shortYmd(r.till)}` : r.sub || '').slice(0, 200), art: r.art, on, until: addDays(on, days),
        ...(dated ? { what: r.what.slice(0, 40), who: r.who.slice(0, 80), till: r.till } : {})
    };
}

/** What the server may send: the shown reminder cards (good for 3 days) + papers due later. */
export function collectItems(today = todayYmd(), doc = document, on = null) {
    const out = [];
    for (const [id, kind] of Object.entries(CARD_KIND)) {
        const c = doc.getElementById(id);
        if (!c || c.hidden || kind === 'attendance' || (on && APART.includes(kind) && !on.includes(kind))) continue;
        const item = itemOf(serverKinds([kind])[0], rowOf(c), today, 3);
        if (item) out.push(item);
    }
    try {
        const list = readVehicles();
        const rigs = unitRigs();
        for (const x of papersDue(list, rigs.map((r) => r.id), today)) {
            if (x.state !== 'ok' || x.days > 120) continue; // due / expired ones are already on the card
            const r = paperRow([{ label: x.paper.label, days: x.days, till: x.paper.till, vehicle: vehicleTitle(x.v, list), number: x.v.number, rig: rigs.length > 1 ? rigs.find((y) => y.id === x.rigId)?.name : '' }]);
            out.push(itemOf('papers', r, addDays(x.paper.till, -15), 45));
            if (out.length >= 30) break;
        }
    } catch { /* no vehicles yet */ }
    return out;
}

function b64ToBytes(s) {
    const pad = '='.repeat((4 - (s.length % 4)) % 4);
    const raw = atob((s + pad).replace(/-/g, '+').replace(/_/g, '/'));
    return Uint8Array.from(raw, (ch) => ch.charCodeAt(0));
}
// The raw database text ("permission denied for function ...") must never reach the user (audit 16 Dec 2026)
export function plainRpcError(error) {
    const t = `${error?.message || ''} ${error?.code || ''} ${error?.status || ''}`.toLowerCase();
    if (/permission denied|jwt|not authenticated|unauthori|42501|pgrst30|\b401\b|\b403\b/.test(t)) return 'Please sign in again, then try.';
    if (/failed to fetch|network|load failed|timeout|offline/.test(t)) return 'Could not reach DrillRig. Check the internet and try again.';
    return 'Could not save on this phone. Try again.';
}
async function rpc(name, args) {
    const sb = await getSupabase();
    let res;
    try { res = await sb.rpc(name, args); } catch (e) { throw new Error(plainRpcError(e)); }
    if (res.error) throw new Error(plainRpcError(res.error));
    return res.data;
}

async function pushItems(force = false) {
    const s = read();
    if (!s.on || !s.endpoint || !allowed()) return;
    const attend = attendItem(readReminder(), readWorkers().filter(isActive).map((w) => w.id)); // its own hour; the server looks at the marks
    const bores = seesBookings() ? boreItems(readBoreRemind()) : []; // their own hours too; the server reads the bookings
    const items = [...collectItems(todayYmd(), document, kindsOf(s, getRole())), attend, ...bores].filter(Boolean);
    const sig = JSON.stringify(items);
    if (!force && sig === s.sig && Date.now() - (s.sentAt || 0) < 6 * 3600 * 1000) return;
    try {
        await rpc('drillrig_push_items', { p_company: getAccess().companyId, p_endpoint: s.endpoint, p_items: items });
        write({ ...read(), sig, sentAt: Date.now() });
    } catch { /* next time */ }
}

export async function turnOn(app, { hour = 8, kinds = kindsOf(read(), getRole()), spentFrom = okSpent(read().spentFrom) } = {}) {
    if (!supported()) throw new Error('This phone cannot show reminders from DrillRig. Add DrillRig to the home screen and try again.');
    if (!allowed()) throw new Error('Sign in as the owner or a manager to get phone reminders.');
    const j = await address();
    const r = await rpc('drillrig_push_save', { p_company: getAccess().companyId, p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth, p_hour: hour, p_kinds: serverKinds(kinds), ...(getRole() === 'owner' ? { p_spent_from: spentFrom } : {}) });
    if (r && r.ok === false) throw new Error(r.error || 'Could not turn on reminders');
    write({ ...read(), on: true, endpoint: j.endpoint, hour, kinds, spentFrom, apart: true, sig: '', v: getRole() === 'owner' ? 4 : 1 });
    await pushItems(true);
    return true;
}

export async function turnOff() {
    const s = read();
    try { if (s.endpoint) await rpc('drillrig_push_off', { p_endpoint: s.endpoint }); } catch { /* ignore */ }
    try { if (canIosPush()) await iosPushOff(); else { const reg = await navigator.serviceWorker.ready; await (await reg.pushManager.getSubscription())?.unsubscribe(); } } catch { /* ignore */ }
    write({ ...s, on: false, endpoint: null });
}

async function sendTest() {
    const s = read();
    const sb = await getSupabase();
    const { data, error } = await sb.functions.invoke('drillrig-push', { body: { mode: 'test', endpoint: s.endpoint } });
    if (error) throw new Error('Could not send. Check the internet and try again.');
    if (!data?.ok) throw new Error(data?.error || 'Could not send.');
}

export function openPhoneReminders(app) {
    const s = read();
    let hour = okHour(s.hour);
    const isOwner = getRole() === 'owner';
    let kinds = new Set(kindsOf(s, getRole()));
    let spentFrom = okSpent(s.spentFrom);
    let otherSpent = !SPENT_FROM.includes(spentFrom); // the box for an own amount is open
    const sheet = openSheet({ title: 'Phone alerts', sub: s.on ? `On · ${hourText(hour)}` : 'Off on this phone', ic: 'bell', onClose: () => window.removeEventListener('drillrig:attend-reminder', render) });
    window.addEventListener('drillrig:attend-reminder', render);
    const head = sheet.body.closest('.tt-sheet')?.querySelector('.tt-head .tt-tile.is-head');
    if (head) { head.innerHTML = svg3d('bell', 30); head.classList.add('is-3d'); }
    const busy = async (fn, ok) => { try { await fn(); if (ok) sheet.say(ok, true); render(); window.dispatchEvent(new CustomEvent('drillrig:phone-reminders')); } catch (e) { sheet.say(e.message); } };
    const save = () => busy(() => turnOn(app, { hour, kinds: [...kinds], spentFrom }), 'Saved.');
    const rowPic = (art) => { const p = el('span', { class: 'pr-ic', 'aria-hidden': 'true' }); p.innerHTML = svg3d(art, 38); return p; };
    const sw = (on, label, onclick, { sub = '', art = '' } = {}) => el('button', { type: 'button', class: `pr-row${on ? ' is-on' : ''}${art ? ' has-ic' : ''}`, role: 'switch', 'aria-checked': String(on), onclick }, [
        art ? rowPic(art) : null, sub ? el('span', { class: 'pr-tx' }, [el('strong', { text: label }), el('small', { text: sub })]) : el('span', { class: 'pr-tx', text: label }), el('span', { class: 'pr-sw', 'aria-hidden': 'true' })
    ]);
    const kindSw = (k, label, more) => sw(kinds.has(k), label, () => { if (kinds.has(k)) kinds.delete(k); else kinds.add(k); save(); }, more);
    function otherTime(id = 'prHour', now = hour, quick = HOURS, pick = (h) => { hour = h; save(); }) {
        const own = !quick.includes(now);
        const box = el('select', { id, class: own ? 'is-on' : '' }, [
            ...(own ? [] : [el('option', { value: '', text: 'Choose' })]),
            ...Array.from({ length: 24 }, (_, h) => el('option', { value: String(h), text: hourText(h) }))
        ]);
        box.value = own ? String(now) : '';
        box.addEventListener('change', () => { if (box.value !== '') pick(Number(box.value)); });
        return box;
    }
    const timeChips = (hours, now, pick) => el('div', { class: 'pr-chips' }, hours.map((h) => el('button', { type: 'button', class: `pr-chip${h === now ? ' is-on' : ''}`, onclick: () => pick(h) }, [hourText(h)])));
    /** Under "Money spent": from which amount it is told. */
    function spentBox() {
        const chip = (text, on, onclick) => el('button', { type: 'button', class: `pr-chip${on ? ' is-on' : ''}`, 'aria-pressed': String(on), onclick }, [text]);
        const box = otherSpent ? el('input', { type: 'text', id: 'prSpentOther', class: 'tt-input', inputmode: 'numeric', maxlength: '8', placeholder: 'e.g. 3000', value: SPENT_FROM.includes(spentFrom) ? '' : String(spentFrom), autocomplete: 'off' }) : null;
        box?.addEventListener('change', () => {
            const n = Number(box.value.replace(/[^\d]/g, ''));
            if (!box.value.trim() || n === spentFrom) return;
            if (!(n > 0) || n > 10000000) { sheet.say('Type an amount up to ₹1 crore.'); return; }
            spentFrom = n; otherSpent = !SPENT_FROM.includes(n); save();
        });
        return el('div', { class: 'pr-from', id: 'prSpent' }, [
            el('div', { class: 'pr-lbl', text: 'Tell me from' }),
            el('div', { class: 'pr-chips' }, [
                ...SPENT_FROM.map((n) => chip(n ? `₹${n.toLocaleString('en-IN')}` : 'Any amount', !otherSpent && n === spentFrom, () => { spentFrom = n; otherSpent = false; save(); })),
                chip('Other', otherSpent, () => { otherSpent = true; render(); document.getElementById('prSpentOther')?.focus(); })]),
            box ? el('label', { class: 'pr-other' }, [el('span', { text: 'Amount in ₹' }), box]) : null
        ].filter(Boolean));
    }
    /** The bores booked for the day (canvas board 21C): their own switches and time. */
    function boresCard() {
        const b = readBoreRemind();
        const put = (x) => { const ok = saveBoreRemind({ ...b, ...x }); render(); sheet.say(ok ? 'Saved.' : 'Could not save on this phone.', ok); };
        return el('div', { class: 'tt-card', id: 'prBores' }, [
            sw(b.morning, 'Today\'s bores', () => put({ morning: !b.morning }), { sub: 'In the morning, only when a bore is booked', art: 'booking' }),
            ...(b.morning ? [
                timeChips(BORE_HOURS, b.hour, (h) => put({ hour: h })),
                el('label', { class: 'pr-other' }, [el('span', { text: 'Other time' }), otherTime('prBoreHour', b.hour, BORE_HOURS, (h) => put({ hour: h }))])
            ] : []),
            sw(b.evening, 'Tomorrow\'s bores', () => put({ evening: !b.evening }), { sub: `The evening before, at ${hourText(EVENING_HOUR)}`, art: 'booking' })
        ]);
    }
    function render() {
        const cur = read();
        sheet.setSub(cur.on ? `On · ${hourText(hour)}` : 'Off on this phone');
        const attend = cur.on ? app.attendRemindRow?.() : null;
        sheet.body.replaceChildren(...[
            !supported() ? el('p', { class: 'tt-note' }, [icon('info'), el('span', { text: 'This phone cannot show reminders from DrillRig. On iPhone, add DrillRig to the home screen first.' })]) : null,
            el('div', { class: 'tt-card' }, [sw(Boolean(cur.on), 'Phone alerts', () => busy(cur.on ? turnOff : () => turnOn(app, { hour, kinds: [...kinds], spentFrom }), cur.on ? 'Turned off on this phone.' : isOwner ? 'Turned on. New bills, payments and questions come at once.' : 'Turned on. One message a day when something is due.'))]),
            cur.on && seesBookings() ? el('div', { class: 'nt-lbl', text: 'Bookings' }) : null,
            cur.on && seesBookings() ? boresCard() : null,
            cur.on && isOwner ? el('div', { class: 'nt-lbl', text: 'Comes at once' }) : null,
            cur.on && isOwner ? el('div', { class: 'tt-card' }, INSTANT.flatMap(([k, label, sub, art]) => [kindSw(k, label, { sub, art }), k === 'spent' && kinds.has('spent') ? spentBox() : null].filter(Boolean))) : null,
            cur.on && isOwner ? el('div', { class: 'nt-lbl', text: 'Once a day' }) : null,
            cur.on ? el('div', { class: 'tt-card' }, [
                el('div', { class: 'pr-lbl', text: 'Time' }),
                timeChips(HOURS, hour, (h) => { hour = h; save(); }),
                el('label', { class: 'pr-other' }, [el('span', { text: 'Other time' }), otherTime()])
            ]) : null,
            cur.on ? el('div', { class: 'tt-card' }, [
                el('div', { class: 'pr-lbl', text: 'What to send' }),
                ...KINDS.map(([k, label, sub, art]) => kindSw(k, label, { sub, art }))
            ]) : null,
            attend ? lineBox([attend]) : null, // it has its own time
            cur.on ? btn('Send a test message', { ic: 'send', onclick: () => busy(sendTest, 'Sent. It should show on this phone now.') }) : null,
            el('p', { class: 'tt-note' }, [icon('info'), el('span', { text: isOwner ? 'What you do yourself is never sent. Reminders: one message a day, only when something is due. Each phone turns it on for itself.' : 'One message a day, only when something is due. The owner\'s answers to your questions come at once. Each phone turns it on for itself.' })])
        ].filter(Boolean));
        paintIcons();
    }
    render();
    return sheet;
}

/**
 * The "Phone alerts" row of the Notifications page (owner 3-A, 16 Dec 2026): off → Turn on, on top of the
 * page; on → the last row, a tap opens this page (time, what to send, test). null when this login cannot
 * get them (not signed in as the owner or a manager).
 */
export function phoneRow(app, repaint) {
    if (!allowed()) return null;
    const s = read();
    const ic = pic('phone-user');
    const say = (title, sub) => el('div', { class: 'nr-tx' }, [el('strong', { text: title }), el('small', { text: sub })]);
    if (!supported()) {
        return el('div', { class: 'nt-phone' }, [ic, say('No phone alerts on this phone', 'On iPhone, add DrillRig to the home screen first.')]);
    }
    if (s.on) {
        const row = rowEl({ art: 'phone-user', title: 'Phone alerts are on', sub: `${getRole() === 'owner' ? 'Bills and payments at once, reminders' : 'Reminders'} at ${hourText(okHour(s.hour))}`, arrow: true }, () => openPhoneReminders(app));
        row.classList.add('nt-phone', 'is-on');
        return row;
    }
    if (permission() === 'denied') {
        return el('div', { class: 'nt-phone' }, [ic, say('Phone alerts are blocked', 'Allow notifications for DrillRig in the phone settings, then come back.')]);
    }
    return el('div', { class: 'nt-phone is-off' }, [ic,
        say('Phone alerts are off', getRole() === 'owner' ? 'Get new bills and payments at once, and one reminder a day.' : 'Get one message a day when something is due.'),
        btn('Turn on', { kind: 'pri', onclick: async () => {
            try { await turnOn(app); app.showToast?.('Phone alerts are on'); } catch (e) { app.showToast?.(`⚠️ ${e.message}`); }
            window.dispatchEvent(new CustomEvent('drillrig:phone-reminders')); repaint?.();
        } })]);
}

export function initPhoneReminders(app) {
    if (app) app.phoneAlertRow = (repaint) => phoneRow(app, repaint); // also on the last page of the rig set-up
    if (typeof document === 'undefined') return;
    app.openPhoneReminders = () => openPhoneReminders(app);
    // Keep the server's list fresh: when cards change, after sync, and on start.
    let t = null;
    const later = () => { clearTimeout(t); t = setTimeout(() => { pushItems(); }, 1500); };
    const mo = new MutationObserver(later);
    setTimeout(() => {
        for (const id of Object.keys(CARD_KIND)) { const c = document.getElementById(id); if (c) mo.observe(c, { attributes: true, attributeFilter: ['hidden'], childList: true, subtree: true, characterData: true }); }
        later();
    }, 1200);
    for (const ev of ['drillrig:vehicles-changed', 'drillrig:workers-changed', 'drillrig:attend-reminder', 'drillrig:bore-remind']) window.addEventListener(ev, later);
    // Alerts already on, from before a new kind (v < 4): the owner's phone gets it, once.
    setTimeout(async () => {
        const s = read();
        if (!s.on || (s.v || 1) >= 4 || getRole() !== 'owner' || !supported() || permission() !== 'granted') return;
        try { await turnOn(app, { hour: okHour(s.hour), kinds: kindsOf(s, 'owner') }); } catch { /* next time */ }
    }, 6000);
    // The iPhone app: Apple can give the phone a new address, and the old one is dead. Looked at on every start, without asking.
    if (canIosPush()) setTimeout(async () => {
        const s = read();
        if (!s.on || !allowed()) return;
        try { const a = await iosAddress({ quiet: true }); if (a && a.endpoint !== s.endpoint) await turnOn(app, { hour: okHour(s.hour), kinds: kindsOf(s, getRole()) }); } catch { /* next time */ }
    }, 8000);
    // Tap on the message: the Notifications page; on the day's bores: Bookings; on money spent: Expenses of that day ("expenses-2026-12-26"); several bills or payments: Bills; somebody joined: Team.
    const openPage = (card) => { try { if (card === 'bookings' && app.openBookings) app.openBookings(); else if (/^expenses/.test(card || '') && app.openExpenses) app.openExpenses({ day: String(card).slice(9) }); else if (card === 'bills') app.switchTab('tab-history'); else if (card === 'team' && app.canOpenTeam?.()) app.openTeam(); else app.openNotifications?.({ card: String(card || '') }); } catch { /* ignore */ } };
    onSwMessage((e) => { if (e.data?.type === 'drillrig-open-reminders') openPage(e.data.card); });
    try {
        const u = new URL(location.href);
        if (u.searchParams.get('reminders') === '1') { const card = u.searchParams.get('card'); u.searchParams.delete('reminders'); u.searchParams.delete('card'); history.replaceState(history.state, '', u.pathname + (u.search || '') + u.hash); setTimeout(() => openPage(card), 1500); }
    } catch { /* ignore */ }
}
