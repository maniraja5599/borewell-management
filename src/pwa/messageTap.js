// A tap on a phone message opens the right page (owner, 29 Dec 2026). The service worker (public/sw.js) tells the open app
// what to open; here the way is cleared first (a page under an open popup is not seen), and the worker is told that the app
// heard it. No answer = the worker loads the page again with the address of the message.
// Every page listens for its own message as before (approvals, reminders, home, support, refer, play).
import { onSwMessage } from './swMessages.js';
import { btn, el, openSheet } from '../ui/sheet.js';
import { shown } from '../ui/scrollLock.js';

export const MSG_CACHE = 'msg-tap'; // the text of our own message, kept by the worker for a closed app

/** Close what is open, as a tap on its ✕ does. A form with changes asks "Save your changes?" and stays. */
export function clearWay(app) {
    try { if (shown(document.getElementById('billDetailModalOverlay'))) app.closeBillDetailModal?.(); } catch { /* ignore */ }
    for (let i = 0; i < 10; i += 1) {
        const top = [...document.querySelectorAll('.tt-overlay')].filter(shown).pop();
        const x = top?.querySelector('.tt-icon-btn.is-close');
        if (!x) return;
        x.click();
        if (top.isConnected) return; // it asks first
    }
}

/** The words of a message from us (Super admin, Send a message): else they are gone after the tap. */
export function showOurMessage({ title = '', body = '' } = {}) {
    if (!title && !body) return null;
    const sh = openSheet({ title: String(title || 'DrillRig').slice(0, 90), ic: 'bell' });
    sh.body.replaceChildren(el('p', { class: 'pm-text', text: String(body).slice(0, 600) }), btn('OK', { kind: 'pri', cls: 'fx-ok', onclick: () => sh.close() }));
    return sh;
}

export function initMessageTap(app) {
    if (typeof navigator === 'undefined') return;
    onSwMessage((e) => {
        const type = String(e.data?.type || '');
        if (!type.startsWith('drillrig-open-')) return;
        e.ports?.[0]?.postMessage('ok');
        clearWay(app);
        if (type === 'drillrig-open-msg') showOurMessage(e.data);
    });
    try {
        const u = new URL(location.href);
        if (u.searchParams.get('msg') !== '1') return;
        u.searchParams.delete('msg'); history.replaceState(history.state, '', u.pathname + (u.search || '') + u.hash);
        setTimeout(async () => {
            try { const c = await caches.open(MSG_CACHE); const r = await c.match('./last-message'); if (r) { await c.delete('./last-message'); showOurMessage(await r.json()); } } catch { /* the message is in the phone's list no more */ }
        }, 1800);
    } catch { /* ignore */ }
}
