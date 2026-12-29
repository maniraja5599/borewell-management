// Menu > Support (owner, 24 Dec 2026): Write to us (help ticket: a problem, an idea, a question), My tickets with our
// answers, WhatsApp, call, Instagram. The owner and every staff member can write; staff see their own tickets, the
// owner also sees the staff's. With a ticket go the page, the app version and the kind of phone, never a customer or a bill.
import { getSupabase } from '../../cloud/auth.js';
import { getAccess, getRole, onAccessChange } from '../../cloud/access.js';
import { osOf } from '../../cloud/seen.js';
import { APP_VERSION } from '../../config/version.js';
import { PLANS } from '../../config/plans.js';
import { storage } from '../../data/storage.js';
import { el, btn, openSheet } from '../../ui/sheet.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { callRow, pic, rowIn } from './contact.js';
import { openTopic } from '../help/helpGuide.js';
import { artOf, matchTopics, stepsText } from '../help/helpMatch.js';
import { popupBusy } from '../reminders/openReminders.js';
import { KINDS, MAX, chipOf, countLine, failText, kindOf, letters, lineOf, textProblem, whenText } from './ticketMath.js';

const DRAFT = 'drillrig_ticket_draft'; // { user, kind, text }: what is typed and not sent yet
const NEWS_MS = 15 * 60e3;
const WA = `https://wa.me/${PLANS.supportWhatsApp}?text=${encodeURIComponent('Hi Maniraja, I am using DrillRig Borewell Billing App and need assistance:')}`;

let app = null;
let lastPage = 'home';     // the page used before Support was opened
let news = 0;              // answers not opened yet
let newsAt = 0;
let telling = false;       // the popup "DrillRig answered you" waits for its turn
let missing = false;       // the server does not have it yet
let paintSupport = () => {};
let paintList = () => {};
let supportSheet = null;   // the Support popup under "Write to us"
let have = null;           // { user, list }: the last list from the server
const me = () => getAccess()?.userId || '';
const list = () => (have && have.user === me() ? have.list : []);

async function rpc(name, args) {
    const sb = await getSupabase();
    const { data, error } = await sb.rpc(name, args);
    if (!error) return data;
    const e = new Error(error.message || 'It did not go. Try again.');
    if (error.code === 'PGRST202' || /could not find the function|function .* does not exist/i.test(e.message)) { e.missing = true; missing = true; }
    throw e;
}
function setNews(n) {
    news = Math.max(0, Number(n) || 0);
    const sub = document.getElementById('smrSupportSub');
    if (sub) { sub.textContent = news ? 'We answered you. Tap to read.' : 'Write to us, WhatsApp or call'; sub.classList.toggle('is-news', news > 0); }
    paintSupport();
    window.dispatchEvent(new CustomEvent('drillrig:ticket-news')); // Notifications page: "DrillRig answered you"
}
/** One ticket to us: Write to us, and "Not right" in Ask DrillRig. Gives back { id } or throws (failText says why). */
export const sendTicket = ({ kind, text, page = lastPage, help = '' }) => rpc('drillrig_ticket_send', { p: { kind, text, page, version: APP_VERSION, os: osOf(navigator.userAgent) || '', company: getAccess()?.companyId || '', ...(help ? { help } : {}) } });
/** Answers not opened yet, and the way to them. */
export const ticketNews = () => news;
export const openTicketNews = () => openList(null);

async function load() {
    const user = me();
    const rows = await rpc('drillrig_tickets', { p_company: getAccess()?.companyId || null });
    if (me() !== user) return; // another person signed in meanwhile
    have = { user, list: Array.isArray(rows) ? rows : [] };
    setNews(have.list.filter((t) => t.news).length);
    paintList();
}
const TOLD = 'drillrig_ticket_told'; // { ticket: time of the answer }: each answer pops up once, then it stays in Notifications and Support
const readTold = () => { try { return JSON.parse(storage.getRaw(TOLD) || '{}') || {}; } catch { return {}; } };
const toTell = () => { const had = readTold(); return list().filter((t) => t.mine && t.news && had[t.id] !== t.last_at); };

/** Our answer as a popup on the person's own phone (owner, 29 Dec 2026). It waits until no other popup is open and nobody is typing. */
async function tellAnswer() {
    if (telling) return;
    telling = true;
    const user = me();
    try {
        await load();
        let tries = 0;
        const tick = () => {
            if (me() !== user || !toTell().length) { telling = false; return; }
            if (popupBusy() || window.__drillrigRemindersPending || window.__drillrigFinishPending || document.visibilityState !== 'visible' || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '')) {
                if ((tries += 1) < 200) setTimeout(tick, 1500); else telling = false; // the next opening tells it
                return;
            }
            telling = false; showAnswer(toTell());
        };
        tick();
    } catch { telling = false; }
}
function showAnswer(all) {
    const t = all[0];
    const answer = [...(t.says || [])].reverse().find((s) => s.us)?.text || '';
    try { const had = readTold(); all.forEach((x) => { had[x.id] = x.last_at; }); storage.setRaw(TOLD, JSON.stringify(Object.fromEntries(Object.entries(had).slice(-50)))); } catch { /* it pops up once more */ }
    const sh = openSheet({ title: 'DrillRig answered you', sub: all.length > 1 ? `${all.length} new answers` : `${kindOf(t.kind).label} #T-${t.id}`, ic: 'headphones' });
    sh.body.append(el('div', { class: 'su-talk' }, [
        el('div', { class: 'su-say is-me' }, [el('b', { text: 'You wrote' }), el('p', { text: cutText([...(t.says || [])].reverse().find((s) => !s.us)?.text || '', 160) })]),
        el('div', { class: 'su-say' }, [el('b', { text: 'DrillRig' }), el('p', { text: answer })])
    ]), el('div', { class: 'su-two' }, [
        btn('Later', { onclick: () => sh.close() }),
        btn(all.length > 1 ? 'See all' : 'Open and reply', { kind: 'pri', onclick: () => { sh.close(); openList(all.length > 1 ? null : t.id); } })]));
}
const cutText = (s, n) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

async function checkNews() {
    if (!me() || missing || navigator.onLine === false || Date.now() - newsAt < NEWS_MS) return;
    newsAt = Date.now();
    const user = me();
    try {
        const n = Number(await rpc('drillrig_ticket_news')) || 0;
        if (me() !== user) return;
        setNews(n);
        if (n) await tellAnswer();
    } catch { /* no signal or an older server: asked again later */ }
}

const chip = ([text, cls]) => el('span', { class: `su-chip ${cls}`, text });
const kindChip = (k) => chip([kindOf(k).label, `is-${kindOf(k).key}`]);
const big = (label, onclick) => btn(label, { kind: 'pri', cls: 'su-big', onclick });

export function openSupport() {
    // The page on the screen now: the first page (a half-typed bill) comes without switchTab passing here.
    const on = document.querySelector('.tab-panel.active')?.id;
    if (on && on !== 'tab-brand') lastPage = on.replace('tab-', '').slice(0, 40);
    const sh = openSheet({ title: 'Support', sub: 'We reply in Tamil or English', ic: 'headphones', onClose: () => { paintSupport = () => {}; supportSheet = null; } });
    supportSheet = sh;
    const mine = el('button', { type: 'button', class: 'su-row', id: 'suMine', onclick: () => openList() });
    const out = (ic, title, sub, href) => el('a', { class: 'su-row', href, target: '_blank', rel: 'noopener noreferrer' }, rowIn(ic, title, sub));
    paintSupport = () => {
        mine.hidden = !me();
        mine.replaceChildren(...rowIn('clipboard-list', 'My tickets', have && have.user === me() ? countLine(list()) : 'What you sent and our answers', news ? chip(['New answer', 'is-new']) : null).filter(Boolean));
        paintIcons();
    };
    sh.body.append(
        big('Write to us', () => { if (me()) openWrite(); else sh.say('To write here, sign in with Google first (Menu, on top). Or use WhatsApp below.'); }),
        el('div', { class: 'su-box' }, [mine]),
        el('p', { class: 'su-lbl', text: 'Or talk to us' }),
        el('div', { class: 'su-box' }, [out('whatsapp', 'WhatsApp', 'Send a picture of the screen', WA), callRow(), out('instagram', 'Instagram', '@maniraja__', 'https://www.instagram.com/maniraja__/')])
    );
    paintSupport();
    if (me() && navigator.onLine !== false) load().catch(() => { /* the row stays without numbers */ });
    return sh;
}

function draft() {
    try { const d = JSON.parse(storage.getRaw(DRAFT) || 'null'); if (d && d.user === me()) return d; } catch { /* not readable */ }
    return null;
}
function keep(kind, text) {
    try { if (text.trim()) storage.setRaw(DRAFT, JSON.stringify({ user: me(), kind, text })); else storage.remove(DRAFT); } catch { /* storage full: it stays on the screen */ }
}

/** pre: { text, help, kind } from the Help guide ("No, write to us") or the Pay page. Words typed before and not sent come first. */
function openWrite(pre = {}) {
    const d = draft() || (pre.text ? { kind: pre.kind || 'question', text: pre.text } : null);
    let kind = kindOf(d?.kind).key;
    let helpT = 0;
    const sh = openSheet({ title: 'Write to us', sub: 'Your answer comes here in the app', ic: 'headphones', onClose: () => clearTimeout(helpT) });
    // Help while typing (owner pick A, 24 Dec 2026): at most two Help topics that fit the words. Sending works as before.
    let seen = pre.help || '', shown = '';
    const helpList = el('div', {}), help = el('div', { class: 'su-help', role: 'region', 'aria-label': 'This may help you now', hidden: true }, [el('p', { text: 'This may help you now' }), helpList]);
    const drawHelp = () => {
        const topics = matchTopics(box.value), ids = topics.map((t) => t.id).join();
        if (ids === shown) return;
        shown = ids; help.hidden = !topics.length;
        helpList.replaceChildren(...topics.map((t) => el('button', { type: 'button', class: 'su-row', 'data-topic': t.id, onclick: () => openHelpTopic(t) }, rowIn(artOf(t), t.title, stepsText(t)))));
        paintIcons();
    };
    const openHelpTopic = (t) => {
        seen = t.id;
        openTopic(app, t, {
            under: () => { sh.close(); supportSheet?.close(); },
            foot: (one) => [
                btn('No, send my message', { onclick: () => { one.close(); send.click(); } }),
                btn('Yes, thank you', { kind: 'pri', onclick: () => { keep(kind, ''); one.close(); sh.close(); app?.showToast?.('✅ Good. Nothing was sent.'); } })]
        });
    };
    const picks = el('div', { class: 'su-kinds', role: 'radiogroup', 'aria-label': 'What is it?' });
    const drawPicks = () => picks.replaceChildren(...KINDS.map((k) => el('button', { type: 'button', role: 'radio', 'aria-checked': String(k.key === kind), class: `su-kind${k.key === kind ? ' is-on' : ''}`, onclick: () => { kind = k.key; keep(kind, box.value); drawPicks(); picks.querySelector('.is-on').focus(); } }, [pic(k.ic, 28), el('span', { text: k.label })])));
    const box = el('textarea', { id: 'suText', 'data-limit': 'own', class: 'tt-input su-text', rows: '4', 'aria-describedby': 'suCount', placeholder: 'Example: the casing amount is not on the PDF' });
    box.value = d?.text || '';
    const count = el('p', { class: 'su-hint', id: 'suCount' });
    const paint = () => { const n = letters(box.value); count.textContent = `Tamil, English or both. ${n.toLocaleString('en-IN')} of ${MAX.toLocaleString('en-IN')} letters.`; count.classList.toggle('is-bad', n > MAX); };
    box.addEventListener('input', () => { sh.say(''); paint(); keep(kind, box.value); clearTimeout(helpT); helpT = setTimeout(drawHelp, 300); });
    const send = big('Send', async () => {
        if (send.disabled) return;
        const bad = textProblem(box.value);
        if (bad) { sh.say(bad); box.focus(); return; }
        const text = box.value, user = me();
        send.disabled = true; send.lastChild.textContent = 'Sending…'; box.readOnly = true;
        try {
            const r = await sendTicket({ kind, text, help: seen });
            if (me() === user) keep(kind, '');
            sh.close();
            app?.showToast?.(`✅ Sent. Your answer comes in Support, My tickets (T-${r?.id}).`);
            load().catch(() => { /* the list is asked again when it opens */ });
        } catch (e) {
            sh.say(failText(e, navigator.onLine !== false));
        } finally {
            send.disabled = false; send.lastChild.textContent = 'Send'; box.readOnly = false;
        }
    });
    drawPicks(); paint(); drawHelp();
    const owner = getRole() === 'owner';
    sh.body.append(
        el('p', { class: 'su-q', text: 'What is it?' }), picks,
        el('label', { class: 'su-q', for: 'suText', text: 'Tell us in your words' }), box, count, help,
        el('p', { class: 'su-info', text: `Also sent: business name, your mobile, app version, kind of phone, the last page and the Help topic you opened. No customer, no bill, no amount.${owner ? '' : ' The owner of the business can read it too.'}` }),
        send
    );
    return sh;
}

function ticketRow(t) {
    return el('button', { type: 'button', class: 'su-tick', 'data-id': t.id, onclick: () => openOne(t.id) }, [
        el('span', { class: 'su-tick-top' }, [kindChip(t.kind), el('span', { class: 'su-no', text: `#T-${t.id}` }), chip(chipOf(t))]),
        el('strong', { text: t.says?.[0]?.text || '' }),
        el('small', { text: `${t.mine ? '' : `${t.by || 'Staff'} · `}${lineOf(t)}` })
    ]);
}

function openList(thenId = null) {
    const sh = openSheet({ title: 'My tickets', sub: '', ic: 'clipboard-list', onClose: () => { paintList = () => {}; } });
    const box = el('div', { class: 'su-list' });
    let state = 'wait';
    paintList = () => {
        const all = list(), mine = all.filter((t) => t.mine), staff = all.filter((t) => !t.mine);
        sh.setSub(all.length || state === 'ok' ? countLine(all) : '');
        const kids = [];
        if (mine.length) kids.push(el('div', { class: 'su-box' }, mine.map(ticketRow)));
        if (staff.length) kids.push(el('p', { class: 'su-lbl', text: 'From your staff' }), el('div', { class: 'su-box' }, staff.map(ticketRow)));
        if (!all.length) kids.push(el('p', { class: 'su-empty', text: state === 'wait' ? 'Loading…' : state === 'ok' ? 'Nothing yet. Tell us about a problem, an idea or a question.' : state }));
        box.replaceChildren(...kids);
        paintIcons();
    };
    sh.body.append(box, big('Write to us', () => openWrite()));
    paintList();
    load().then(() => { state = 'ok'; paintList(); if (thenId && list().some((t) => t.id === thenId)) openOne(thenId); })
        .catch((e) => { state = e.missing ? 'This opens after the next update. Please use WhatsApp for now.' : 'No signal. Your tickets show when the signal comes.'; paintList(); });
    return sh;
}

function openOne(id) {
    const now = () => list().find((t) => t.id === id);
    const t0 = now();
    if (!t0) return null;
    const k = kindOf(t0.kind);
    const sh = openSheet({ title: `${k.label} #T-${id}`, sub: `Sent ${whenText(t0.made_at)}`, ic: k.ic });
    const talk = el('div', { class: 'su-talk', 'aria-live': 'polite' });
    const more = el('input', { type: 'text', id: 'suMore', class: 'tt-input', maxlength: String(MAX), placeholder: 'Write more', 'aria-label': 'Write more', autocomplete: 'off', enterkeyhint: 'send' });
    let busy = false;
    const act = async (name, args, done) => {
        if (busy) return;
        busy = true; sh.body.querySelectorAll('button').forEach((b) => { b.disabled = true; });
        try { await rpc(name, args); done?.(); await load().catch(() => { /* saved; the list comes with the signal */ }); sh.say(''); }
        catch (e) { sh.say(failText(e, navigator.onLine !== false)); }
        finally { busy = false; sh.body.querySelectorAll('button').forEach((b) => { b.disabled = false; }); draw(); }
    };
    const sendMore = () => { const bad = textProblem(more.value); if (bad) { sh.say(bad); more.focus(); return; } act('drillrig_ticket_more', { p_id: id, p_text: more.value }, () => { more.value = ''; }); };
    more.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); sendMore(); } });
    const ask = el('div', { class: 'su-ask' });
    const top = el('div', { class: 'su-top' });
    // Its own button, always at the end (owner, 29 Dec 2026). It asks once, in the same place.
    const end = el('div', { class: 'su-end' });
    let sure = false;
    const close = () => act('drillrig_ticket_close', { p_id: id }, () => { sure = false; app?.showToast?.(`✅ Ticket T-${id} is closed.`); });
    const draw = () => {
        const t = now() || t0;
        talk.replaceChildren(...(t.says || []).map((s) => el('div', { class: `su-say${s.us ? '' : ' is-me'}` }, [el('b', { text: `${s.us ? 'DrillRig' : t.mine ? 'You' : t.by || 'Staff'}, ${whenText(s.at)}` }), el('p', { text: s.text })])));
        const shut = t.state === 'done';
        top.replaceChildren(kindChip(t.kind), chip(chipOf(t)));
        const wait = t.mine && t.answered && !shut;
        ask.hidden = !wait;
        ask.replaceChildren(...(wait ? [el('p', { text: 'Is it OK now?' }), el('div', { class: 'su-two' }, [
            btn('Not yet', { onclick: () => act('drillrig_ticket_ok', { p_id: id, p_ok: false }) }),
            btn('Yes, thank you', { kind: 'pri', onclick: () => act('drillrig_ticket_ok', { p_id: id, p_ok: true }) })])] : []));
        end.replaceChildren(...(!t.mine ? [] : shut ? [el('p', { class: 'su-shut', text: 'This ticket is closed. Write here to open it again.' })]
            : sure ? [el('p', { text: 'Close this ticket? You can open it again by writing in it.' }), el('div', { class: 'su-two' }, [btn('Keep it open', { onclick: () => { sure = false; draw(); } }), btn('Yes, close it', { kind: 'pri', cls: 'su-close-yes', onclick: close })])]
                : [btn('Close this ticket', { cls: 'su-close', ic: 'circle-check', onclick: () => { sure = true; draw(); } })]));
        paintIcons();
    };
    sh.body.append(...[top, talk, ask, t0.mine ? el('div', { class: 'su-more' }, [more, btn('Send', { kind: 'soft', onclick: sendMore })]) : el('p', { class: 'su-hint', text: 'Your staff member wrote this. The answer goes to them.' }), end]);
    draw();
    if (t0.news) {
        // Opened = read. Shown as read here at once; the server is told quietly.
        t0.news = false; setNews(list().filter((x) => x.news).length); paintList();
        rpc('drillrig_ticket_seen', { p_id: id }).catch(() => { /* told again the next time it is opened */ });
    }
    return sh;
}

/** The phone message "DrillRig answered you" (drillrig-push → ./?ticket=14) opens that ticket. */
function openFromMessage(id) { if (me()) openList(Number(id) || null); else openSupport(); }

export function initSupport(a) {
    app = a;
    a.openSupport = openSupport;
    a.writeTicket = (pre) => { if (me()) openWrite(pre); else a.writeToUs(pre); }; // straight to the box, over the page that is open (Pay)
    a.writeToUs = (pre) => { const s = openSupport(); if (me()) openWrite(pre); else s.say('To write here, sign in with Google first (Menu, on top). Or call us, or use WhatsApp below.'); };
    // Every way to Support (Menu row, Help guide) opens the popup.
    const view = a.switchSettingsView.bind(a);
    a.switchSettingsView = (id) => (id === 'set-view-support' ? openSupport() : view(id));
    const tab = a.switchTab.bind(a);
    a.switchTab = (id, ...rest) => { if (id !== 'tab-brand') lastPage = String(id || '').replace('tab-', '').slice(0, 40); return tab(id, ...rest); };
    setNews(0);
    let who = me();
    onAccessChange(() => { if (me() === who) return; who = me(); have = null; newsAt = 0; setNews(0); setTimeout(checkNews, 4000); });
    setTimeout(checkNews, 6000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) checkNews(); });
    navigator.serviceWorker?.addEventListener?.('message', (e) => {
        if (e.data?.type === 'drillrig-open-ticket') openFromMessage(e.data.id);
        if (e.data?.type === 'drillrig-alert') { newsAt = 0; setTimeout(checkNews, 1500); } // a phone message came: maybe our answer
    });
    try {
        const u = new URL(window.location.href);
        const id = u.searchParams.get('ticket');
        if (id) { u.searchParams.delete('ticket'); history.replaceState(history.state, '', u.pathname + (u.search || '') + u.hash); setTimeout(() => openFromMessage(id), 1500); }
    } catch { /* ignore */ }
}
