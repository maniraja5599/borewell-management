// 1d-2 Phone reminders (owner picked A on the canvas, 13 Dec 2026): one message a day from our
// server, only when something is due. The app decides what is due — the same reminder cards it
// shows on Bills, plus papers that fall due later — and keeps that list on the server with this
// phone's push address (SQL 0034). The edge function "drillrig-push" sends it at the chosen hour.
//   initPhoneReminders(app)     keeps the list fresh; a tap on the message opens the Notifications page
//   phoneRow(app)               the Phone alerts row on the Notifications page
//   openPhoneReminders(app)     on / off, time, what to send, test message
// Owner and manager only; each phone turns it on for itself.
import { getAccess, getRole } from '../../cloud/access.js';
import { getSupabase } from '../../cloud/auth.js';
import { el, btn, openSheet } from '../../ui/sheet.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { svg3d } from '../../ui/icons3d.js';
import { todayYmd } from '../workers/workersMath.js';
import { papersDue, vehicleTitle, shortYmd } from '../units/unitMath.js';
import { readVehicles, unitRigs } from '../units/unitsUI.js';

export const VAPID_PUBLIC = 'BNEJRhCOYnirrdIdyJCL77GjAjiOJBGO8t0id-adsC8HcJ7dk56K9YtyDfJoz3xw2ni7k1VFeqHDjNbzhsXoGLc';
export const KEY = 'drillrig_phone_reminders';
export const HOURS = [6, 7, 8, 9, 18]; // quick picks; any full hour can be chosen (22 Dec 2026)
const okHour = (h) => (Number.isInteger(h) && h >= 0 && h <= 23 ? h : 8);
export const KINDS = [
    ['papers', 'Papers (insurance, FC, permit…)'], ['service', 'Service due'], ['emi', 'Loan EMI'],
    ['payments', 'Customer payments due'], ['stock', 'Low stock, bits & hammers, diesel'], ['readings', 'Meter readings']
];
// At once (owner, 22 Dec 2026; SQL 0038): only for owners, sent by the server when it happens.
export const INSTANT = [
    ['bill', 'New bill', 'When staff save a bill', 'phone-user'], ['paid', 'Payment taken', 'Cash or UPI entered by staff', 'wallet'],
    ['ask', 'Needs your OK', 'Allow or refuse from the message', 'key'], ['joined', 'Person joined', 'Someone accepted your invite', 'users'],
    ['today', 'Today\'s total', 'At 8 PM: feet, got and spent. Nothing on a day without work', 'trending-up']
];
const INSTANT_KEYS = INSTANT.map((x) => x[0]);
const DAILY_DEFAULT = ['papers', 'service', 'emi', 'payments', 'stock'];
export const defaultKinds = (role) => (role === 'owner' ? [...DAILY_DEFAULT, ...INSTANT_KEYS] : [...DAILY_DEFAULT]);
/** The kinds on this phone. Turned on before instant alerts existed (v < 2): an owner gets them too.
 *  Before "Today's total" (v < 3): an owner who gets new bills gets it too, as SQL 0044 does on the server. */
export function kindsOf(s, role) {
    if (!Array.isArray(s?.kinds)) return defaultKinds(role);
    const daily = s.kinds.filter((k) => !INSTANT_KEYS.includes(k));
    if (role !== 'owner') return daily;
    if ((s.v || 1) < 2) return [...daily, ...INSTANT_KEYS];
    return (s.v || 1) < 3 && s.kinds.includes('bill') && !s.kinds.includes('today') ? [...s.kinds, 'today'] : [...s.kinds];
}
// Reminder card on Bills → kind of message.
export const CARD_KIND = { storageCard: 'storage', paperDueCard: 'papers', serviceDueCard: 'service', emiCard: 'emi', payCard: 'payments', stockLowCard: 'stock', toolLifeCard: 'stock', hammerServiceCard: 'service', dieselLowCard: 'stock', readingsCard: 'readings' };

const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { return {}; } };
const write = (s) => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* ignore */ } };
export const hourText = (h) => `${h % 12 || 12} ${h >= 12 ? 'PM' : 'AM'}`;

export const supported = () => typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
export const phoneAlertsOn = () => Boolean(read().on);
export const allowed = () => Boolean(getAccess()) && ['owner', 'manager'].includes(getRole() || '');

const addDays = (ymd, n) => { const d = new Date(`${ymd}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

/** What the server may send: the shown reminder cards (good for 3 days) + papers due later. */
export function collectItems(today = todayYmd(), doc = document) {
    const out = [];
    for (const [id, kind] of Object.entries(CARD_KIND)) {
        const c = doc.getElementById(id);
        if (!c || c.hidden) continue;
        // Small Bills cards (low pipes, bit near the end, diesel low) keep their text in .sh-bc-tx: not the icon or "Stock ›".
        const title = (c.querySelector('strong')?.textContent || c.querySelector('.sh-bc-tx')?.textContent || c.textContent || '').replace(/\s+/g, ' ').trim();
        const text = [...c.querySelectorAll('small')].map((s) => s.textContent.replace(/\s+/g, ' ').trim()).filter(Boolean).join(' · ');
        if (title) out.push({ kind, title: title.slice(0, 80), text: text.slice(0, 200), on: today, until: addDays(today, 3) });
    }
    try {
        const list = readVehicles();
        const rigs = unitRigs();
        const whose = (x) => (rigs.length > 1 ? [rigs.find((r) => r.id === x.rigId)?.name, x.v.number].filter(Boolean).join(' · ') : '');
        for (const x of papersDue(list, rigs.map((r) => r.id), today)) {
            if (x.state !== 'ok' || x.days > 120) continue; // due / expired ones are already on the card
            out.push({
                kind: 'papers',
                title: `${x.paper.label.replace(' (fitness)', '')} · ${vehicleTitle(x.v, list)}`.slice(0, 80),
                text: [`Due ${shortYmd(x.paper.till, true)}`, whose(x)].filter(Boolean).join(' · ').slice(0, 200),
                on: addDays(x.paper.till, -15), until: addDays(x.paper.till, 30)
            });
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
    const items = collectItems();
    const sig = JSON.stringify(items);
    if (!force && sig === s.sig && Date.now() - (s.sentAt || 0) < 6 * 3600 * 1000) return;
    try {
        await rpc('drillrig_push_items', { p_company: getAccess().companyId, p_endpoint: s.endpoint, p_items: items });
        write({ ...read(), sig, sentAt: Date.now() });
    } catch { /* next time */ }
}

export async function turnOn(app, { hour = 8, kinds = kindsOf(read(), getRole()) } = {}) {
    if (!supported()) throw new Error('This phone cannot show reminders from DrillRig. Add DrillRig to the home screen and try again.');
    if (!allowed()) throw new Error('Sign in as the owner or a manager to get phone reminders.');
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') throw new Error('Notifications are blocked for DrillRig. Allow them in the phone settings, then try again.');
    const reg = await navigator.serviceWorker.ready;
    const sub = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(VAPID_PUBLIC) });
    const j = sub.toJSON();
    const r = await rpc('drillrig_push_save', { p_company: getAccess().companyId, p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth, p_hour: hour, p_kinds: kinds });
    if (r && r.ok === false) throw new Error(r.error || 'Could not turn on reminders');
    write({ ...read(), on: true, endpoint: j.endpoint, hour, kinds, sig: '', v: getRole() === 'owner' ? 3 : 1 });
    await pushItems(true);
    return true;
}

export async function turnOff() {
    const s = read();
    try { if (s.endpoint) await rpc('drillrig_push_off', { p_endpoint: s.endpoint }); } catch { /* ignore */ }
    try { const reg = await navigator.serviceWorker.ready; await (await reg.pushManager.getSubscription())?.unsubscribe(); } catch { /* ignore */ }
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
    const sheet = openSheet({ title: 'Phone alerts', sub: s.on ? `On · ${hourText(hour)}` : 'Off on this phone', ic: 'bell' });
    const head = sheet.body.closest('.tt-sheet')?.querySelector('.tt-head .tt-tile.is-head');
    if (head) { head.innerHTML = svg3d('bell', 30); head.classList.add('is-3d'); }
    const busy = async (fn, ok) => { try { await fn(); if (ok) sheet.say(ok, true); render(); window.dispatchEvent(new CustomEvent('drillrig:phone-reminders')); } catch (e) { sheet.say(e.message); } };
    const save = () => busy(() => turnOn(app, { hour, kinds: [...kinds] }), 'Saved.');
    const pic = (art) => { const p = el('span', { class: 'pr-ic', 'aria-hidden': 'true' }); p.innerHTML = svg3d(art, 38); return p; };
    const sw = (on, label, onclick, { sub = '', art = '' } = {}) => el('button', { type: 'button', class: `pr-row${on ? ' is-on' : ''}${art ? ' has-ic' : ''}`, role: 'switch', 'aria-checked': String(on), onclick }, [
        art ? pic(art) : null, sub ? el('span', { class: 'pr-tx' }, [el('strong', { text: label }), el('small', { text: sub })]) : el('span', { class: 'pr-tx', text: label }), el('span', { class: 'pr-sw', 'aria-hidden': 'true' })
    ]);
    const kindSw = (k, label, more) => sw(kinds.has(k), label, () => { if (kinds.has(k)) kinds.delete(k); else kinds.add(k); save(); }, more);
    function otherTime() {
        const own = !HOURS.includes(hour);
        const box = el('select', { id: 'prHour', class: own ? 'is-on' : '' }, [
            ...(own ? [] : [el('option', { value: '', text: 'Choose' })]),
            ...Array.from({ length: 24 }, (_, h) => el('option', { value: String(h), text: hourText(h) }))
        ]);
        box.value = own ? String(hour) : '';
        box.addEventListener('change', () => { if (box.value !== '') { hour = Number(box.value); save(); } });
        return box;
    }
    function render() {
        const cur = read();
        sheet.setSub(cur.on ? `On · ${hourText(hour)}` : 'Off on this phone');
        sheet.body.replaceChildren(...[
            !supported() ? el('p', { class: 'tt-note' }, [icon('info'), el('span', { text: 'This phone cannot show reminders from DrillRig. On iPhone, add DrillRig to the home screen first.' })]) : null,
            el('div', { class: 'tt-card' }, [sw(Boolean(cur.on), 'Phone alerts', () => busy(cur.on ? turnOff : () => turnOn(app, { hour, kinds: [...kinds] }), cur.on ? 'Turned off on this phone.' : isOwner ? 'Turned on. New bills, payments and questions come at once.' : 'Turned on. One message a day when something is due.'))]),
            cur.on && isOwner ? el('div', { class: 'nt-lbl', text: 'Instant · comes at once' }) : null,
            cur.on && isOwner ? el('div', { class: 'tt-card' }, INSTANT.map(([k, label, sub, art]) => kindSw(k, label, { sub, art }))) : null,
            cur.on && isOwner ? el('div', { class: 'nt-lbl', text: 'Once a day · reminders' }) : null,
            cur.on ? el('div', { class: 'tt-card' }, [
                el('div', { class: 'pr-lbl', text: 'Time' }),
                el('div', { class: 'pr-chips' }, HOURS.map((h) => el('button', { type: 'button', class: `pr-chip${h === hour ? ' is-on' : ''}`, onclick: () => { hour = h; save(); } }, [hourText(h)]))),
                el('label', { class: 'pr-other' }, [el('span', { text: 'Other time' }), otherTime()])
            ]) : null,
            cur.on ? el('div', { class: 'tt-card' }, [
                el('div', { class: 'pr-lbl', text: 'What to send' }),
                ...KINDS.map(([k, label]) => kindSw(k, label))
            ]) : null,
            cur.on ? btn('Send a test message', { ic: 'send', onclick: () => busy(sendTest, 'Sent. It should show on this phone now.') }) : null,
            el('p', { class: 'tt-note' }, [icon('info'), el('span', { text: isOwner ? 'What you do yourself is never sent. Reminders: one message a day, only when something is due. Each phone turns it on for itself.' : 'One message a day, only when something is due. The owner\'s answers to your questions come at once. Each phone turns it on for itself.' })])
        ].filter(Boolean));
        paintIcons();
    }
    render();
    return sheet;
}

/**
 * The "📱 Phone alerts" row on top of the Notifications page (owner 3-A, 16 Dec 2026): Off → Turn on;
 * On → "On · 8 AM · Change ›" (this page: time, what to send, test). null when this login cannot
 * get them (not signed in as the owner or a manager).
 */
export function phoneRow(app, repaint) {
    if (!allowed()) return null;
    const s = read();
    const ic = el('span', { class: 'nt-ph-ic', 'aria-hidden': 'true', text: '📱' });
    if (!supported()) {
        return el('div', { class: 'nt-phone' }, [ic, el('div', { class: 'nt-ph-tx' }, [el('strong', { text: 'Phone alerts · Not on this phone' }), el('small', { text: 'On iPhone, add DrillRig to the home screen first.' })])]);
    }
    if (s.on) {
        return el('button', { type: 'button', class: 'nt-phone is-on', onclick: () => openPhoneReminders(app) }, [ic,
            el('div', { class: 'nt-ph-tx' }, [el('strong', { text: `Phone alerts · On · ${hourText(okHour(s.hour))}` })]),
            el('span', { class: 'nt-ph-go', text: 'Change ›' })]);
    }
    if (typeof Notification !== 'undefined' && Notification.permission === 'denied') {
        return el('div', { class: 'nt-phone' }, [ic, el('div', { class: 'nt-ph-tx' }, [el('strong', { text: 'Phone alerts · Blocked' }), el('small', { text: 'Allow notifications for DrillRig in the phone settings, then come back.' })])]);
    }
    return el('div', { class: 'nt-phone is-off' }, [ic,
        el('div', { class: 'nt-ph-tx' }, [el('strong', { text: 'Phone alerts · Off' }), el('small', { text: getRole() === 'owner' ? 'New bills, payments and questions from staff at once, and a daily reminder. Even when DrillRig is closed.' : 'A message on this phone when something is due, even when DrillRig is closed.' })]),
        btn('Turn on', { kind: 'pri', onclick: async () => {
            try { await turnOn(app); app.showToast?.('Phone alerts are on'); } catch (e) { app.showToast?.(`⚠️ ${e.message}`); }
            window.dispatchEvent(new CustomEvent('drillrig:phone-reminders')); repaint?.();
        } })]);
}

export function initPhoneReminders(app) {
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
    window.addEventListener('drillrig:vehicles-changed', later);
    // Alerts already on, from before a new kind (v < 3): the owner's phone gets it, once.
    setTimeout(async () => {
        const s = read();
        if (!s.on || (s.v || 1) >= 3 || getRole() !== 'owner' || !supported() || Notification.permission !== 'granted') return;
        try { await turnOn(app, { hour: okHour(s.hour), kinds: kindsOf(s, 'owner') }); } catch { /* next time */ }
    }, 6000);
    // Tap on the message: the Notifications page.
    const openPage = () => { try { app.openNotifications?.(); } catch { /* ignore */ } };
    navigator.serviceWorker?.addEventListener?.('message', (e) => { if (e.data?.type === 'drillrig-open-reminders') openPage(); });
    try {
        const u = new URL(location.href);
        if (u.searchParams.get('reminders') === '1') { u.searchParams.delete('reminders'); history.replaceState(history.state, '', u.pathname + (u.search || '') + u.hash); setTimeout(openPage, 1500); }
    } catch { /* ignore */ }
}
