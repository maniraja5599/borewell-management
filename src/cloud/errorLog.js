// App errors for the super admin (owner, 23 Dec 2026; server: drillrig_app_error, 0049). When something in the
// app breaks on a person's phone, the error waits here and goes to the server after sign-in. Sent: the error
// text with names, numbers and typed words taken out, the file and line, the open tab, app version, kind of
// phone, how many times; since 31 Dec 2026 also the last 5 pages and buttons (steps.js) and the state of the phone.
// Never a customer, an amount or anything typed. Not an outside service.
import { APP_VERSION } from '../config/version.js';
import { getSupabase, getCurrentAccount, badCall } from './auth.js';
import { osOf, openedNow } from './seen.js';
import { lastSteps, watchSteps } from './steps.js';

const KEY = 'drillrig_errors_wait';
const MAX = 10;               // different errors kept on the phone
const SEND_MS = 60e3;         // together, not one call for each
// Not a fault of the app: no signal, a closed share list, browser extensions, the browser's own notes.
const NOISE = /ResizeObserver loop|^Script error|Failed to fetch|Load failed|NetworkError|network error|AbortError|aborted|timed? ?out|Failed to update a ServiceWorker|fetching the script|Importing a module script failed|dynamically imported module|extension:\/\/|NotAllowedError|Java object is gone|webkit\.messageHandlers/i;

/** The error text without anything a person typed (pure). */
export function cleanMessage(text) {
    return String(text ?? '')
        .replace(/https?:\/\/\S+/g, 'link')
        .replace(/\(reading '([\w$]{1,40})'\)/g, '(reading $1)')            // the app's own word: worth keeping
        .replace(/"[^"]*"|`[^`]*`|“[^”]*”|'[^']*'|"[^"]*$/g, '…')
        .replace(/\S+@\S+/g, '#')
        .replace(/[^\x20-\x7E…]+/g, '#')                                    // Tamil and other letters = typed words
        .replace(/₹?\d[\d,. ]{2,}\d/g, '#')
        .replace(/\s+/g, ' ').trim().slice(0, 200);
}
/** "main-p9ux88Y2.js:1:2345": the first line of the stack in the app's own files (pure). */
export function placeOf(stack, origin = '') {
    for (const line of String(stack || '').split('\n')) {
        const m = /(https?:\/\/[^/\s)]+)\/(?:[^\s)?]*\/)?([\w.-]+\.js)(?:\?[^\s:)]*)?:(\d+)(?::(\d+))?/.exec(line);
        if (m && (!origin || m[1] === origin)) return `${m[2]}:${m[3]}${m[4] ? `:${m[4]}` : ''}`.slice(0, 120);
    }
    return '';
}
/** The waiting list with one more error; the same one is only counted (pure). */
export function addError(wait, x) {
    const list = Array.isArray(wait) ? wait : [];
    const at = list.findIndex((e) => e.message === x.message && e.place === x.place);
    if (at >= 0) return list.map((e, i) => (i === at ? { ...e, ...(x.steps ? { steps: x.steps, env: x.env } : {}), times: Math.min(9999, (e.times || 1) + 1) } : e));
    return list.length >= MAX ? list : [...list, { ...x, times: 1 }];
}
/** Sent lines go; what was counted meanwhile stays (pure). */
export function afterSent(wait, sent) {
    return (Array.isArray(wait) ? wait : []).map((e) => { const s = sent.find((q) => q.message === e.message && q.place === e.place); return s ? { ...e, times: e.times - s.times } : e; }).filter((e) => e.times > 0);
}

// Straight localStorage: this must work when the app's own storage is the thing that broke.
const read = () => { try { const l = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(l) ? l : []; } catch { return []; } };
const save = (l) => { try { if (l.length) localStorage.setItem(KEY, JSON.stringify(l)); else localStorage.removeItem(KEY); } catch { /* full: skip */ } };

/** The page the person sees: the sign-in page lies over the tab that is open under it (a report said "New Bill", 26 Dec 2026). */
export const pageNow = () => (document.getElementById('signInGate') ? (document.querySelector('#signInGate .fp') ? 'front' : 'signin') : document.querySelector('.tab-panel.active')?.id?.replace('tab-', '') || '');

/** The phone at that moment: memory in GB, free room in MB when it is little, the signal, opened how, how many bills (pure). */
export function envOf({ memory, room, net, online = true, as = '', bills = 0 }) {
    return { ...(memory > 0 ? { mem: memory } : {}), ...(Number.isFinite(room) ? { free: Math.max(0, Math.round(room / 1048576)) } : {}), net: online ? net || '' : 'off', as, bills: Math.max(0, Math.round(bills) || 0) };
}
let room; // free room of the phone in bytes, asked once by appHealth.js
export const knowRoom = (bytes) => { room = bytes; };
const envNow = () => { try { return envOf({ memory: navigator.deviceMemory, room, net: navigator.connection?.effectiveType, online: navigator.onLine !== false, as: openedNow(), bills: window.boreBillApp?.history?.length }); } catch { return {}; } };

/** A call to our server that came back wrong: what it is called and why, or null when that is no fault of the app (pure).
 *  P0001 = the server's own words for the person ("Choose the days."); 401, 403, 42501, PGRST30x = signed out or not allowed. */
export function badServer(url, status, code = '') {
    const m = /\/rest\/v1\/(?:rpc\/)?([\w]{2,60})/.exec(String(url)) || /\/functions\/v1\/([\w-]{2,60})/.exec(String(url));
    if (!m || m[1] === 'drillrig_app_error' || status < 400 || [401, 403, 408, 429].includes(status) || /^(P0001|42501|PGRST30\d)$/.test(code) || (status < 500 && !code)) return null;
    return { message: `Server said no: ${m[1]}`, place: `${m[1]}:${code || status}` };
}

/** Note an error the app caught itself. where = a short word for the part ("start: Money"). Never throws. */
export function noteError(err, where = '', at = {}) {
    try {
        const raw = [where, err?.name && err.name !== 'Error' && !String(err.message).startsWith(err.name) ? `${err.name}:` : '', err?.message ?? err].filter(Boolean).join(' ');
        if (!raw || NOISE.test(raw)) return;
        const message = cleanMessage(raw);
        if (!message) return;
        const page = at.page || pageNow();
        save(addError(read(), { message, place: at.place || placeOf(err?.stack, location.origin), page, version: String(APP_VERSION).slice(0, 20), os: osOf(navigator.userAgent) || '', steps: at.steps || lastSteps(), env: envNow() }));
        if (ready) later();
    } catch { /* noting an error must never make another */ }
}

let ready = false;
let timer = 0;
const later = () => { if (!timer) timer = setTimeout(() => { timer = 0; send(); }, SEND_MS); };
async function send() {
    const list = read();
    if (!list.length || navigator.onLine === false) return;
    try {
        if (!await getCurrentAccount()) return;
        const { error } = await (await getSupabase()).rpc('drillrig_app_error', { p: list });
        if (!error) save(afterSent(read(), list));
    } catch { /* no signal: it waits */ }
}
/** After sign-in: send what waits, and from now on what comes. */
export function startErrorLog() { if (!ready) { ready = true; send(); } }

/** First thing in main.js: anything nobody caught. */
export function watchErrors() {
    watchSteps(pageNow, (name) => noteError(`Button did nothing: ${name}`));
    badCall.tell = (url, status, code) => { const x = badServer(url, status, code); if (x) noteError(x.message, '', { place: x.place }); };
    window.addEventListener('error', (e) => { if (e.error || e.message) { if (e.filename && !e.filename.startsWith(location.origin)) return; noteError(e.error || { message: e.message, stack: `${e.filename}:${e.lineno}:${e.colno}` }); } });
    window.addEventListener('unhandledrejection', (e) => { if (e.reason && (e.reason.message || typeof e.reason === 'string')) noteError(e.reason); });
}
