// iPhone app: "Look first with a sample business" on the sign-in page (owner 1 Jan 2027, pick A). Apple wants to see the whole
// app without an account of its own, and a new person may look before signing in.
//
// The sample never mixes with real work: it opens only on a phone with no bills and nobody signed in, nothing of it goes to the
// cloud (no account = no sync), and leaving it empties the phone again before the sign-in page comes.
import { el } from '../../ui/sheet.js';
import { inIosApp } from '../../platform/iosApp.js';
import { storage, STORAGE_KEYS } from '../../data/storage.js';
import { clearPhoneAndReload } from '../../cloud/sync.js';

const KEY = 'drillrig_sample_shop'; // what was on the phone before (settings, no bills): put back when the sample goes
const DAY = 86400000;
const names = () => Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i));

export const sampleOn = () => { try { return inIosApp() && !!localStorage.getItem(KEY); } catch { return false; } };

/** Every date of the sample moved by whole days, so that its last day is today. */
export function toToday(text, from, now = new Date()) {
    const days = Math.round((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.parse(`${from}T00:00:00Z`)) / DAY);
    return text.replace(/\b20\d\d-\d\d-\d\d(?=["T])/g, (d) => new Date(Date.parse(`${d}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10));
}

/** false = there is already something on this phone: then no sample. */
export async function openSample(reload = () => location.reload()) {
    const { default: shop } = await import('./sampleShop.json');
    if (Object.keys(shop.lists).some((k) => storage.getList(k).length)) return false;
    localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(names().map((k) => [k, localStorage.getItem(k)])))); // first of all: a sample that was cut off in the middle is still known as one
    const d = JSON.parse(toToday(JSON.stringify(shop), shop.day));
    for (const h of d.lists[STORAGE_KEYS.history]) if (h.snapshot.rates === 1) h.snapshot.rates = structuredClone(d.rates);
    for (const [k, v] of Object.entries(d.lists)) storage.setList(k, v);
    for (const [k, v] of Object.entries(d.settings)) storage.setRaw(k, JSON.stringify(v));
    for (const k of ['drillrig_open_reminders_off', 'drillrig_setup_skipped', 'drillrig_welcome_tour_done']) localStorage.setItem(k, '1'); // no popups on top of it
    localStorage.setItem('drillrig_whats_new_seen', '99.0.0');
    await storage.flush().catch(() => {});
    reload();
    return true;
}

/** The phone as it was before the sample, then the sign-in page. */
export function leaveSample(reload = () => location.reload()) {
    return clearPhoneAndReload(() => {
        let before = {};
        try { before = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* all goes */ }
        for (const k of names()) if (k !== 'drillrig_auth') localStorage.removeItem(k); // a sign-in that came meanwhile stays
        for (const [k, v] of Object.entries(before)) if (k !== 'drillrig_auth') localStorage.setItem(k, v);
        reload();
    });
}

const leaveBtn = (cls) => el('button', { type: 'button', class: cls, text: 'Start my own', onclick: (e) => { e.currentTarget.disabled = true; leaveSample(); } });

/** In the sample: a line on top of Home, and the same button on the Menu in place of the sign-in buttons. */
export function showSampleLine() {
    document.getElementById('tab-home')?.before(el('div', { class: 'sample-line' }, [ // before Home: Home draws itself anew
        el('span', {}, [el('strong', { text: 'Sample business' }), el('small', { text: 'Try everything. Nothing here is real.' })]), leaveBtn('tt-btn is-pri')
    ]));
    const text = document.querySelector('#accSignedOut .acc-text');
    text?.replaceChildren(el('strong', { text: 'This is a sample business' }), el('span', { text: 'Sign in to start your own. The sample then goes away.' }));
    document.getElementById('googleBtnSlot')?.replaceChildren(leaveBtn('tt-btn is-pri tt-wide'));
}
