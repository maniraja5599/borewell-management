// What comes while the admin page is open (owner, 25 Dec 2026, canvas boards 13 and 13A; server: supabase/drillrig/0065):
// a new user, first bill, payment, ticket, tester or app error shows as a card at once, bottom right on the computer, on
// top on the phone. It stays until Open or ×. The same words as the message on the phone, and the same switches (My messages).
// Asked every 30 seconds, only while this page is in front.
import { alertMessage } from '../../supabase/functions/drillrig-push/messages.js';

const EVERY = 30e3;
const KEEP = 50;

/** One row of drillrig_admin_news → what the card shows; null when it is nothing we know. */
export function newsItem(row) {
    const m = alertMessage(row?.kind || '', row?.data || {});
    if (!m) return null;
    const tab = new URLSearchParams(String(m.url || '').split('#')[1] || '').get('tab') || 'overview';
    const biz = row.kind === 'adm_user' || row.kind === 'adm_first' ? row.data?.id : null; // these two open the business itself
    return { id: row.id, title: m.title, body: m.body, pic: m.pic, tab, biz, at: row.at };
}

/** ui = the admin page's own helpers. onNews(items) runs when something came. */
export function createNews(ui) {
    const { h, rpc, slot3d, when, go, openBusiness, isMissing, onNews } = ui;
    let last = null; let list = []; let timer = null; let busy = false; let off = true;
    const box = h('div', { class: 'nw-card', role: 'status', hidden: true });

    function paint() {
        const x = list.at(-1); // the newest on top
        box.hidden = !x;
        if (!x) { box.replaceChildren(); return; }
        const time = when(x.at);
        box.replaceChildren(
            h('div', { class: 'nw-top' }, [slot3d('nw-ic', x.pic, 44), h('span', { class: 'nw-t' }, [h('strong', { text: x.title }), h('small', { text: x.body })]),
                h('button', { type: 'button', class: 'nw-x', 'aria-label': list.length > 1 ? 'Close all' : 'Close', text: '✕', onclick: () => { list = []; paint(); } })]),
            h('div', { class: 'nw-foot' }, [h('small', { text: list.length > 1 ? `${list.length} new · ${time}` : time.replace(/^./, (c) => c.toUpperCase()) }),
                h('button', { type: 'button', class: 'btn primary nw-open', text: 'Open', onclick: () => { list = list.filter((y) => y !== x); paint(); if (x.biz) openBusiness(x.biz); else go(x.tab); } })]));
    }
    async function look() {
        clearTimeout(timer);
        if (off || busy || document.hidden) return;
        busy = true;
        try {
            const r = await rpc('drillrig_admin_news', { p_after: last });
            const first = last === null;
            last = Number(r?.last) || 0;
            const came = first ? [] : (r?.rows || []).map(newsItem).filter(Boolean);
            if (came.length && !off) { list = [...list, ...came].slice(-KEEP); onNews?.(came); }
            paint(); // also for "2 min ago"
        } catch (e) { if (isMissing(e)) off = true; } // the server does not have 0065 yet; no signal: the next look
        busy = false;
        if (!off && !document.hidden) timer = setTimeout(look, EVERY);
    }
    document.addEventListener('visibilitychange', look); // back on this page: look at once
    return { start() { off = false; if (!box.isConnected) document.body.append(box); look(); }, stop() { off = true; clearTimeout(timer); list = []; last = null; paint(); }, look };
}
