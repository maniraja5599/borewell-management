// DrillRig developer admin console (admin.html). Every call is checked on the server
// (supabase/drillrig/0007_admin_console.sql); this page only shows what the server returns.
// All text from the database goes in with textContent.
import { getSupabase, getCurrentAccount, onAccountChange, renderGoogleButton, signOut } from '../cloud/auth.js';
import { osOf } from '../cloud/seen.js';
import { isInstalledApp } from '../platform/appFeel.js';
import { BASE_TYPES, PAPER_TYPES } from '../features/units/unitMath.js';
import { slot3d, svg3d } from '../ui/icons3d.js';
import { usagePages } from './usagePage.js';

// Installed app: the admin console opens inside the app's own window, and Android reopens an app
// on its last page, so DrillRig kept opening on admin (10 Dec 2026). Away 10+ minutes → back to
// billing. A quick trip to WhatsApp / SMS from here comes back to admin.
const BACK_TO_APP_MS = 10 * 60 * 1000;
if (typeof document !== 'undefined' && isInstalledApp()) {
    let hiddenAt = 0;
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) { hiddenAt = Date.now(); return; }
        if (hiddenAt && Date.now() - hiddenAt >= BACK_TO_APP_MS) location.replace('./index.html');
    });
}

const root = document.getElementById('root');
const who = document.getElementById('who');
const signOutBtn = document.getElementById('signOutBtn');

/* ---------- small helpers ---------- */
function h(tag, attrs = {}, children = []) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
        if (v === undefined || v === null || v === false) continue;
        if (k === 'text') n.textContent = v;
        else if (k === 'class') n.className = v;
        else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
        else n.setAttribute(k, v === true ? '' : v);
    }
    for (const c of [].concat(children)) if (c !== null && c !== undefined && c !== false) n.append(c.nodeType ? c : document.createTextNode(String(c)));
    return n;
}
const num = (n) => Number(n || 0).toLocaleString('en-IN');
const inr = (n) => '₹' + Math.round(Number(n || 0)).toLocaleString('en-IN');
// Short Indian money for tiles and report tables: ₹85,400 · ₹15.73 L · ₹1.38 Cr (the full figure stays in the hover title).
const inrS = (n) => {
    const v = Math.round(Number(n || 0)); const a = Math.abs(v);
    const cut = (x) => String(Number(x.toFixed(2)));
    if (a >= 1e7) return `${v < 0 ? '-' : ''}₹${cut(a / 1e7)} Cr`;
    if (a >= 1e5) return `${v < 0 ? '-' : ''}₹${cut(a / 1e5)} L`;
    return inr(v);
};
const monthLabel = (ym) => { const [y, m] = String(ym).split('-').map(Number); return new Date(y, (m || 1) - 1, 1).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' }); };
const missing0008 = (e) => /drillrig_admin_(report|bills|bill|customers|new_businesses)/.test(e?.message || '') && /function|schema cache|does not exist|Could not find/i.test(e?.message || '');
const need0008 = () => h('div', { class: 'empty', text: 'Not installed on the server yet: run supabase/drillrig/0008_admin_business_data.sql in the Supabase SQL editor.' });
const mb = (b) => `${(Number(b || 0) / 1e6).toFixed(Number(b) < 1e7 ? 2 : 0)} MB`;
const day = (s) => (s ? new Date(s).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
const when = (s) => {
    if (!s) return '—';
    const mins = Math.round((Date.now() - Date.parse(s)) / 60000);
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins} min ago`;
    if (mins < 1440) return `${Math.round(mins / 60)} h ago`;
    if (mins < 43200) { const d = Math.round(mins / 1440); return `${d} day${d === 1 ? '' : 's'} ago`; }
    return day(s);
};
const ymd = (s) => (s ? new Date(s).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }) : '');
const endOfDayIst = (v) => (v ? `${v}T23:59:59+05:30` : null);
const STATE_LABEL = { free: 'Free', paid: 'Paid', ended: 'Ended', archived: 'Archived' };
const chip = (state, label) => h('span', { class: `chip ${state}`, text: label || STATE_LABEL[state] || state });

function toast(msg) {
    const t = h('div', { class: 'toast', text: msg });
    document.body.append(t);
    setTimeout(() => t.remove(), 2600);
}

async function rpc(name, args = {}) {
    const sb = await getSupabase();
    const { data, error } = await sb.rpc(name, args);
    if (error) throw new Error(error.message || String(error));
    return data;
}

// Read-only lists are kept for 2 minutes, so moving between tabs does not ask the server again.
// Any change (extend, coupon, pause…) clears it; ⟳ Refresh in the header clears it too.
const cache = new Map();
function cachedRpc(name, args = {}, ttl = 120e3) {
    const key = name + JSON.stringify(args);
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < ttl) return hit.p;
    const p = rpc(name, args).catch((e) => { cache.delete(key); throw e; });
    cache.set(key, { at: Date.now(), p });
    return p;
}
const bust = () => cache.clear();
async function write(name, args) { const r = await rpc(name, args); bust(); return r; }
// A server without migration 0021 yet: the new tabs say so instead of failing.
const isMissing = (e) => /function|schema cache|does not exist|Could not find/i.test(e?.message || '') && /drillrig_/.test(e?.message || '');
const need0021 = () => h('div', { class: 'card empty' }, [h('strong', { text: 'Not installed on the server yet' }),
    h('p', { text: 'Run supabase/drillrig/0021_validity_coupons_referrals.sql in the Supabase SQL editor.' })]);

function show(...nodes) { root.replaceChildren(...nodes); }

// Phones show tables as cards; each cell needs its column name (data-label). Tables are built in
// many places, so label them whenever new rows appear (once per frame, only unlabelled cells).
function labelTables(scope) {
    scope.querySelectorAll('table').forEach((t) => {
        if (!t.querySelector('tbody td:not([data-label])')) return;
        const heads = [...t.querySelectorAll('thead th')].map((th) => th.textContent.trim());
        if (!heads.length) return;
        t.querySelectorAll('tbody tr').forEach((tr) => {
            [...tr.children].forEach((td, i) => { if (!td.hasAttribute('data-label')) td.setAttribute('data-label', heads[i] || ''); });
        });
    });
}
let labelQueued = false;
new MutationObserver(() => {
    if (labelQueued) return;
    labelQueued = true;
    requestAnimationFrame(() => { labelQueued = false; labelTables(document.body); });
}).observe(document.body, { childList: true, subtree: true });
function fail(e) { show(h('div', { class: 'card center' }, [h('strong', { text: 'Something went wrong' }), h('p', { text: e.message || String(e) })])); }

/* ---------- sign-in gate ---------- */
async function start() {
    const account = await getCurrentAccount().catch(() => null);
    if (!account) return showSignIn();
    who.textContent = account.email;
    signOutBtn.hidden = false;
    let me;
    try { me = await rpc('drillrig_admin_whoami'); } catch (e) {
        return fail(/drillrig_admin_whoami/.test(e.message) ? new Error('The admin console is not installed on the server yet. Run supabase/drillrig/0007_admin_console.sql.') : e);
    }
    if (!me?.admin) {
        return show(h('div', { class: 'card center' }, [
            h('strong', { text: 'This account is not an admin' }),
            h('p', { text: `${account.email} can use DrillRig, but not this page.` })
        ]));
    }
    renderShell();
}

function showSignIn() {
    who.textContent = '';
    document.body.classList.remove('shell');
    signOutBtn.hidden = true;
    const slot = h('div', { style: 'display:flex;justify-content:center' });
    const msg = h('p', { class: 'muted', text: 'Sign in with the developer Google account.' });
    show(h('div', { class: 'card center' }, [h('strong', { text: 'DrillRig Admin' }), msg, slot]));
    renderGoogleButton(slot, ({ error }) => { if (error) msg.textContent = error; else start(); })
        .catch((e) => { msg.textContent = e.message; });
}

signOutBtn.addEventListener('click', async () => { await signOut(); showSignIn(); });
onAccountChange(() => {}).catch(() => {});

/* ---------- shell + tabs ---------- */
// [id, name, 3D icon, one line for the Menu tile]. Phone: the first four and Menu sit in the bottom bar, the rest are
// tiles in Menu. Computer: all of them in the side menu.
const TABS = [['overview', 'Home', 'gauge'], ['businesses', 'Business', 'landmark'], ['users', 'Users', 'users'], ['payments', 'Payments', 'wallet'],
    ['usage', 'Usage', 'trending-up', 'Who came, who stopped'], ['notstarted', 'Not started', 'clipboard-list', 'No bill yet'], ['fleet', 'Rigs & vehicles', 'truck', 'Papers, km, service'],
    ['agents', 'Agents', 'handshake', 'Who books the bores'], ['testers', 'Play testers', 'play-store', 'Interested or not'], ['validity', 'Subscriptions', 'calendar-check', 'Free and paid till'],
    ['coupons', 'Coupons', 'percent', 'Offers'], ['referrals', 'Referrals', 'gift', 'Who brought whom'], ['log', 'Admin log', 'list-checks', 'Everything done here']];
const BAR = 4;
const known = (id) => id === 'menu' || TABS.some((t) => t[0] === id);
const inMenu = (id) => TABS.findIndex((t) => t[0] === id) >= BAR;
const hashTab = () => { const t = new URLSearchParams(location.hash.slice(1)).get('tab'); return known(t) ? t : 'overview'; };
let current = hashTab();
const body = h('div', { class: 'stack' });
const refresh = () => { bust(); if (root.querySelector('.tabs')) { go(current); paintTabBadges(); } toast('Fresh data loaded'); };
const pgTitle = h('h1');
const pgBack = h('button', { type: 'button', class: 'pg-back', 'aria-label': 'Back to Menu', text: '←', onclick: () => go('menu') });
const pageHead = h('div', { class: 'pg-head' }, [pgBack, pgTitle, h('div', { class: 'pg-acts' }, [h('button', { type: 'button', class: 'btn', text: 'Refresh', onclick: refresh }), h('a', { class: 'btn', href: './index.html', text: 'Open app' })])]);

function renderShell() {
    const btn = ([id, label, icon], cls = '') => h('button', { type: 'button', role: 'tab', 'data-tab': id, class: cls, onclick: () => go(id) }, [slot3d('tab-ic', icon, 28), h('span', { class: 'tab-t', text: label })]);
    document.body.classList.add('shell');
    show(h('nav', { class: 'tabs', role: 'tablist', 'aria-label': 'Admin' }, [
        h('img', { class: 'side-logo', src: './drillrig_logo.webp', alt: 'DrillRig' }),
        ...TABS.map((t, i) => btn(t, i < BAR ? 'nb' : 'more')), btn(['menu', 'Menu', 'menu'], 'nb only-bar')]), pageHead, body);
    go(current, { first: true });
    paintTabBadges();
}
// What waits for the super admin: the same numbers on Home, the side menu, the bottom bar and the Menu tiles.
const waiting = { payments: 0, testers: 0, validity: 0 };
function paintBadge(host, id) {
    host.querySelector('.tab-badge')?.remove();
    if (waiting[id]) host.append(h('span', { class: 'tab-badge', text: String(waiting[id]) }));
}
async function paintTabBadges() {
    const soft = (p) => p.catch(() => null);
    const [rigs, pays, tests] = await Promise.all([soft(cachedRpc('drillrig_admin_rigs')), soft(cachedRpc('drillrig_admin_payments', { p_status: 'pending' })), soft(cachedRpc('drillrig_admin_testers'))]);
    waiting.validity = Array.isArray(rigs) ? subGroups(rigs).filter((b) => b.status === 'expired' || b.status === 'soon7').length : 0;
    waiting.payments = pays?.length || 0;
    waiting.testers = (tests?.rows || []).filter((x) => x.state === 'yes').length;
    Object.keys(waiting).forEach((id) => root.querySelectorAll(`[data-tab=${id}]`).forEach((b) => paintBadge(b, id)));
}

let goSeq = 0;
function go(id, { first = false, pop = false } = {}) {
    const mine = ++goSeq;
    if (!pop) history[first || id === current ? 'replaceState' : 'pushState'](null, '', `#tab=${id}`); // phone Back = the page before
    if (id !== current) window.scrollTo(0, 0);
    current = id;
    root.querySelectorAll('.tabs button').forEach((b) => { const on = b.dataset.tab === id; b.classList.toggle('on', on || (b.dataset.tab === 'menu' && inMenu(id))); b.setAttribute('aria-selected', String(on)); });
    pgTitle.textContent = id === 'menu' ? 'Menu' : TABS.find((t) => t[0] === id)[1];
    pgBack.hidden = !inMenu(id);
    body.replaceChildren(h('div', { class: 'card empty', text: 'Loading…' }));
    ({ overview, menu, usage: usageUi.usage, businesses, notstarted, fleet, payments, agents, users, testers, validity, coupons, referrals, log })[id]()
        .catch((e) => { if (mine === goSeq) body.replaceChildren(isMissing(e) ? need0021() : h('div', { class: 'card empty', text: e.message })); });
}
addEventListener('popstate', () => { closeSheet(); if (root.querySelector('.tabs')) go(hashTab(), { pop: true }); });

async function menu() {
    body.replaceChildren(h('div', { class: 'mt-grid' }, TABS.slice(BAR).map(([id, label, icon, note]) => {
        const t = h('button', { type: 'button', class: 'mt', 'data-tab': id, onclick: () => go(id) }, [slot3d('mt-ic', icon, 38), h('b', { text: label }), h('small', { text: note })]);
        paintBadge(t, id);
        return t;
    })), h('button', { type: 'button', class: 'btn sign-out', text: `Sign out · ${who.textContent}`, onclick: () => signOutBtn.click() }));
}

const refreshBtn = h('button', { type: 'button', id: 'refreshBtn', title: 'Load fresh data', 'aria-label': 'Refresh', onclick: refresh }, [h('span', { class: 'rf' })]);
document.querySelector('header .app-link').before(refreshBtn);

/* ---------- shared look: stat tiles and name avatars ---------- */
function statTile(label, value, note, icon, tone) {
    return h('div', { class: `tile${tone ? ' ' + tone : ''}` }, [
        h('div', { class: 'tile-top' }, [h('span', { text: label }), icon ? slot3d('tile-ic', icon, 26) : null]),
        h('strong', { text: value }), note ? h('small', { text: note }) : null]);
}
function avatar(name) {
    const t = String(name || '?').trim();
    let hue = 0;
    for (const ch of t) hue = (hue * 31 + ch.codePointAt(0)) % 360;
    return h('span', { class: 'av', 'aria-hidden': 'true', style: `--h:${hue}`, text: (t.match(/[\p{L}\p{N}]/u) || ['?'])[0].toUpperCase() });
}

/* ---------- compact rows + a details sheet: every list shows one short row; tap it to see everything ---------- */
const sheetDlg = h('dialog', { class: 'sheet', 'aria-label': 'Details' });
document.body.append(sheetDlg);
sheetDlg.addEventListener('click', (e) => { if (e.target === sheetDlg) sheetDlg.close(); });
function openSheet({ title, sub, chips = [], mono, body: kids = [] }) {
    const bodyEl = h('div', { class: 'sh-body' }, kids.filter(Boolean));
    sheetDlg.replaceChildren(
        h('div', { class: 'sh-head' }, [
            mono ? slot3d('av mono', mono, 28) : avatar(title),
            h('div', { class: 'sh-title' }, [h('h3', { text: title }), sub ? h('span', { class: 'sub', text: sub }) : null,
                chips.filter(Boolean).length ? h('div', { class: 'sh-chips' }, chips.filter(Boolean)) : null]),
            h('button', { type: 'button', class: 'sh-close', 'aria-label': 'Close', text: '✕', onclick: () => sheetDlg.close() })]),
        bodyEl);
    if (!sheetDlg.open) sheetDlg.showModal();
    bodyEl.scrollTop = 0;
    return bodyEl;
}
const closeSheet = () => { if (sheetDlg.open) sheetDlg.close(); };
/** Label / value pairs in a neat grid; empty values are left out. */
function kv(pairs) {
    return h('div', { class: 'kv2' }, pairs.filter(([, v]) => v !== null && v !== undefined && v !== '' && v !== false)
        .map(([k, v, wide]) => h('div', { class: wide ? 'wide' : null }, [h('span', { class: 'k', text: k }), typeof v === 'string' || typeof v === 'number' ? h('strong', { text: String(v) }) : v])));
}
const sheetSection = (title, kids, note) => h('section', { class: 'sh-sec' }, [h('h4', { text: title }), ...[].concat(kids).filter(Boolean), note ? h('p', { class: 'note', text: note }) : null]);
const copyBtn = (text, label = 'Copy') => h('button', { type: 'button', class: 'btn sm', text: label, onclick: () => navigator.clipboard?.writeText(text).then(() => toast('Copied')).catch(() => toast('Could not copy')) });
const iso = (t) => new Date(t).toISOString();
/** One compact row: avatar, name, one or two grey lines, and a short right side. The whole row opens the details. */
function rowItem({ name, title, tag, sub, meta, side = [], onOpen, mono }) {
    return h('div', { class: 'rw', role: 'button', tabindex: 0, onclick: onOpen, onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen(); } } }, [
        mono ? slot3d('av mono', mono, 28) : avatar(name || title),
        h('div', { class: 'rw-main' }, [h('div', { class: 'rw-t' }, [h('strong', { text: title }), tag]), sub ? h('small', { text: sub }) : null, meta?.nodeType ? meta : meta ? h('small', { class: 'rw-meta', text: meta }) : null]),
        h('div', { class: 'rw-side' }, [].concat(side).filter(Boolean)),
        h('span', { class: 'rw-chev', 'aria-hidden': 'true', text: '›' })
    ]);
}
const LINE = { call: 'M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z', wa: 'M21 11.5a8.4 8.4 0 0 1-12.3 7.4L3 21l2-5.6A8.4 8.4 0 1 1 21 11.5z' };
/** Call and WhatsApp on a row, finger size. Nothing without a mobile. */
function contactBtns(phone, text) {
    if (!phone) return [h('small', { class: 'rw-time', text: 'No mobile' })];
    const one = (cls, path, label, href, extra) => { const a = h('a', { class: `cb${cls}`, href, 'aria-label': label, title: label, onclick: (e) => e.stopPropagation(), onkeydown: (e) => e.stopPropagation(), ...extra });
        a.innerHTML = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`; return a; };
    return [h('div', { class: 'cbs' }, [one('', LINE.call, 'Call', `tel:${phone}`), one(' wa-btn', LINE.wa, 'WhatsApp', waLink(phone, text), { target: '_blank', rel: 'noopener' })])];
}
const rowsOf = (items, empty = 'Nobody yet') => (items.length ? h('div', { class: 'rows' }, items) : h('div', { class: 'empty', text: empty }));
const timeTag = (t, label) => h('small', { class: `rw-time${age(t) >= 30 * DAY_MS ? ' stale' : ''}`, title: full(t), text: t ? `${label ? label + ' ' : ''}${when(t)}` : 'never' });

/* ---------- home ---------- */
async function overview() {
    const mine = goSeq;
    const [parts] = await Promise.all([usageUi.homeParts(), paintTabBadges()]);
    if (mine !== goSeq) return;
    const todo = [['payments', 'wallet', 'Payments to check', 'Owners sent the UPI number'], ['testers', 'play-store', 'Play testers to add', 'They said Interested'], ['validity', 'clock', 'Plans to renew', 'Ended or ending in 7 days']]
        .filter(([id]) => waiting[id]).map(([id, icon, title, sub]) => rowItem({ mono: icon, title, sub, side: [h('span', { class: 'todo-n', text: num(waiting[id]) })], onOpen: () => go(id) }));
    const todoCard = h('section', {}, [h('h2', { text: 'To do now' }), h('div', { class: 'card' }, rowsOf(todo, 'Nothing waiting. All done.'))]);
    const more = h('details', { class: 'all-nums' }, [h('summary', { text: 'All numbers and charts' }), h('div', { class: 'stack' })]);
    more.addEventListener('toggle', () => { const box = more.lastChild; if (more.open && !box.childNodes.length) { box.append(h('div', { class: 'card empty', text: 'Loading…' })); allNumbers(box).catch((e) => box.replaceChildren(h('div', { class: 'card empty', text: e.message }))); } });
    body.replaceChildren(...[parts.note, parts.today, h('div', { class: 'two-col' }, [parts.chart, todoCard]), parts.newest, more].filter(Boolean));
}
async function allNumbers(box) {
    const [o, a] = await Promise.all([cachedRpc('drillrig_admin_overview'), cachedRpc('drillrig_admin_analytics', { p_days: 30 }).catch((e) => ({ error: e }))]);
    const tile = statTile;
    const rigs = o.rigs || {};
    const dbPct = Math.round((Number(o.database_bytes || 0) / 500e6) * 100);
    const t = a.error ? null : a.totals;
    const nodes = [
        h('div', { class: 'tiles' }, [
            tile('Businesses', num(o.businesses), `+${num(o.new_7d)} this week · +${num(o.new_30d)} in 30 days`, 'landmark', 'green'),
            tile('Active (7 days)', num(o.active_7d), `${num(o.active_30d)} in 30 days`, 'zap', 'green'),
            tile('Users', num(o.users), `${num(o.staff)} staff`, 'users', 'blue'),
            t ? tile('Signed in today', num(t.signed_in_today), `${num(t.signed_in_7d)} in 7 days · ${num(t.signed_in_30d)} in 30`, 'phone-user', 'green') : null,
            t ? tile('New users', num(t.new_users_7d), `this week · ${num(t.new_users_30d)} in 30 days`, 'sparkles', 'violet') : null,
            t ? tile('Bills (30 days)', num(t.bills_30d), `${inrS(t.billed_30d)} billed`, 'receipt', 'blue') : tile('Bills in cloud', num(o.bills), null, 'receipt', 'blue'),
            t ? tile('Making bills', `${t.businesses ? Math.round((t.with_bills / t.businesses) * 100) : 0}%`, `${num(t.with_bills)} businesses made bills`, 'trending-up', 'violet') : null,
            t ? tile('Ending in 30 days', num(t.ending_30d), `${num(t.ending_7d)} in 7 days · ${num(t.rigs_ended)} ended`, 'clock', t.ending_7d || t.rigs_ended ? 'red' : 'amber') : null,
            tile('Customers in cloud', num(o.customers), null, 'worker-other', 'violet'),
            tile('Changes (24 h)', num(o.changes_24h), null, 'cog', 'slate'),
            t ? tile('With mobile', num(t.with_phone), `of ${num(t.users)} users`, 'phone-user', 'amber') : null,
            tile('Paused', num(o.paused), 'businesses', 'bell', Number(o.paused) ? 'red' : 'slate'),
            tile('Database', mb(o.database_bytes), `${dbPct}% of 500 MB · DrillRig ${mb(o.cloud_bytes)}`, 'database-backup', dbPct >= 80 ? 'red' : dbPct >= 60 ? 'amber' : 'slate')
        ].filter(Boolean)),
        h('div', { class: 'card rigline' }, [h('h2', { text: 'Rigs' }),
            ...['free', 'paid', 'ended', 'archived'].map((s) => h('span', {}, [chip(s), ' ', h('strong', { text: num(rigs[s]) })])),
            t ? h('button', { type: 'button', class: 'btn sm', text: 'Subscriptions →', onclick: () => go('validity') }) : null])
    ];
    if (a.error) {
        nodes.push(isMissing(a.error) ? h('div', { class: 'card note', text: 'Charts and full user counts appear after supabase/drillrig/0021_validity_coupons_referrals.sql is run.' }) : null, recentUsersCards());
    } else {
        nodes.push(trendCard(a), h('div', { class: 'two-col' }, [topCard(a), referralMini(a)]), recentFromAnalytics(a));
    }
    nodes.push(newBusinessesCard());
    box.replaceChildren(...nodes.filter(Boolean));
}

/* ---------- charts: one series each, plain HTML bars with a hover/focus tooltip ---------- */
function barChart(points, fmt = num) {
    const max = Math.max(1, ...points.map((p) => Number(p.value) || 0));
    const tip = h('div', { class: 'ch-tip', hidden: true });
    const bars = h('div', { class: 'ch-bars', style: `--n:${points.length}` }, points.map((p) => {
        const v = Number(p.value) || 0;
        const show = () => { tip.hidden = false; tip.replaceChildren(h('strong', { text: fmt(v) }), h('span', { text: p.label })); const b = bar.getBoundingClientRect(); const box = bars.getBoundingClientRect();
            tip.style.left = `${Math.min(Math.max(b.left - box.left + b.width / 2, 40), box.width - 40)}px`; };
        const bar = h('div', { class: 'ch-col', tabindex: 0, 'aria-label': `${p.label}: ${fmt(v)}`, onmouseenter: show, onfocus: show, onmouseleave: () => { tip.hidden = true; }, onblur: () => { tip.hidden = true; } },
            h('div', { class: `ch-bar${v ? '' : ' zero'}`, style: `height:${v ? Math.max(3, (v / max) * 100) : 0}%` }));
        return bar;
    }));
    return h('div', { class: 'chart' }, [
        h('div', { class: 'ch-max', text: fmt(max) }),
        h('div', { class: 'ch-plot' }, [h('div', { class: 'ch-grid' }), bars, tip]),
        h('div', { class: 'ch-axis' }, [h('span', { text: points[0]?.short || '' }), h('span', { text: points.at(-1)?.short || '' })])
    ]);
}
function segmented(options, value, onPick, cls = '') {
    const wrap = h('div', { class: `seg ${cls}`.trim(), role: 'group' });
    const paint = (v) => wrap.querySelectorAll('button').forEach((b) => { b.classList.toggle('on', b.dataset.k === v); b.setAttribute('aria-pressed', String(b.dataset.k === v)); });
    options.forEach(([k, label]) => wrap.append(h('button', { type: 'button', 'data-k': k, text: label, onclick: () => { paint(k); onPick(k); } })));
    paint(value);
    return wrap;
}
const dayLabel = (d) => new Date(`${d}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
function trendCard(a) {
    const DAILY = [['users', 'New users', num], ['businesses', 'New businesses', num], ['active', 'Active businesses', num], ['bills', 'Bills made', num], ['billed', 'Billed ₹', inrS]];
    const MONTHLY = [['bills', 'Bills', num], ['billed', 'Billed ₹', inrS], ['businesses', 'New businesses', num], ['users', 'New users', num]];
    const pref = viewPrefs.trend || { range: 'daily', metric: 'users' };
    const slot = h('div');
    const title = h('h2');
    const total = h('span', { class: 'muted' });
    let metricSeg;
    function draw() {
        rememberView('trend', pref);
        const daily = pref.range === 'daily';
        const defs = daily ? DAILY : MONTHLY;
        if (!defs.some((d) => d[0] === pref.metric)) pref.metric = defs[0][0];
        const [key, label, fmt] = defs.find((d) => d[0] === pref.metric);
        const pts = daily
            ? a.daily.map((d) => ({ value: d[key], label: dayLabel(d.d), short: dayLabel(d.d) }))
            : a.months.map((m) => ({ value: m[key], label: monthLabel(m.m), short: monthLabel(m.m) }));
        title.textContent = `${label} · ${daily ? `last ${a.days} days` : 'last 12 months'}`;
        total.textContent = key === 'active' ? `avg ${num(Math.round(pts.reduce((s, p) => s + Number(p.value || 0), 0) / pts.length))} a day` : `total ${fmt(pts.reduce((s, p) => s + Number(p.value || 0), 0))}`;
        const nextSeg = segmented(defs.map(([k, l]) => [k, l]), pref.metric, (k) => { pref.metric = k; draw(); });
        if (metricSeg) metricSeg.replaceWith(nextSeg);
        metricSeg = nextSeg;
        slot.replaceChildren(barChart(pts, fmt));
    }
    metricSeg = h('div');
    const card = h('div', { class: 'card' }, [
        h('div', { class: 'card-head' }, [h('div', {}, [title, total]), segmented([['daily', 'Daily'], ['monthly', 'Monthly']], pref.range, (k) => { pref.range = k; draw(); })]),
        metricSeg, slot]);
    draw();
    return card;
}
function topCard(a) {
    const rows = a.top_30d || [];
    return h('div', { class: 'card' }, [h('h2', { text: 'Top businesses · last 30 days' }), rows.length ? h('table', { class: 'keep' }, [
        h('thead', {}, h('tr', {}, [h('th', { text: 'Business' }), h('th', { class: 'num', text: 'Bills' }), h('th', { class: 'num', text: 'Billed' })])),
        h('tbody', {}, rows.map((r, i) => h('tr', { class: 'click', tabindex: 0, onclick: () => openBusiness(r.id), onkeydown: openOnEnter(() => openBusiness(r.id)) }, [
            h('td', {}, h('div', { class: 'who-cell' }, [h('span', { class: 'rank', text: String(i + 1) }), h('strong', { text: r.name })])),
            h('td', { class: 'num', text: num(r.bills) }), h('td', { class: 'num', text: inrS(r.billed), title: inr(r.billed) })])))
    ]) : h('div', { class: 'empty', text: 'No bills in the last 30 days' })]);
}
function referralMini(a) {
    const t = a.totals;
    return h('div', { class: 'card' }, [h('div', { class: 'card-head' }, [h('h2', { text: 'Offers & referrals' }), h('button', { type: 'button', class: 'btn sm', text: 'Coupons →', onclick: () => go('coupons') })]),
        h('div', { class: 'mini-stats' }, [
            h('div', {}, [h('strong', { text: num(t.coupon_uses_30d) }), h('span', { text: 'coupons used (30 days)' })]),
            h('div', {}, [h('strong', { text: num(t.referrals_pending) }), h('span', { text: 'referrals waiting' })]),
            h('div', {}, [h('strong', { text: num(t.referrals_rewarded) }), h('span', { text: 'referrals rewarded' })]),
            h('div', {}, [h('strong', { text: num(t.rigs_paid) }), h('span', { text: `paid of ${num(t.rigs_active)} rigs` })])
        ])]);
}
function userMiniTable(rows, timeOf, head) {
    return rowsOf((rows || []).map((u) => userItem(u, timeOf(u), head === 'Joined' ? 'joined' : '')));
}
const seeAllUsers = (filter) => h('button', { type: 'button', class: 'btn sm', text: 'See all', onclick: () => { rememberView('users', { ...(viewPrefs.users || {}), filter, sort: filter === 'new30' ? 'joined' : 'signin', rev: false }); go('users'); } });
function recentFromAnalytics(a) {
    return h('div', { class: 'two-col' }, [
        h('div', { class: 'card' }, [h('div', { class: 'card-head' }, [h('h2', { text: 'Recent sign-ins' }), seeAllUsers('all')]), h('div', { class: 'scroll' }, userMiniTable(a.recent_signins, (u) => u.last_sign_in, 'Signed in'))]),
        h('div', { class: 'card' }, [h('div', { class: 'card-head' }, [h('h2', { text: 'Newest users' }), seeAllUsers('new30')]), h('div', { class: 'scroll' }, userMiniTable(a.recent_signups, (u) => u.created_at, 'Joined'))])
    ]);
}

// Who signed in lately and who signed up lately (from the users list, newest 200 sign-ins).
function recentUsersCards() {
    const stats = h('div', { class: 'tiles' }, h('div', { class: 'muted', text: 'Loading users…' }));
    const signIns = h('div', { class: 'scroll' });
    const signUps = h('div', { class: 'scroll' });
    const table = (rows, timeOf, head) => userMiniTable(rows, timeOf, head);
    cachedRpc('drillrig_admin_users', { p_search: null, p_limit: 200 }).then((all) => {
        all = all || [];
        const tile = statTile;
        const count = (f) => all.filter(f).length;
        stats.replaceChildren(
            tile('Signed in today', num(count((u) => age(u.last_sign_in) < DAY_MS)), null, 'phone-user', 'green'),
            tile('Signed in 7 days', num(count((u) => age(u.last_sign_in) < 7 * DAY_MS)), `${num(count((u) => age(u.last_sign_in) < 30 * DAY_MS))} in 30 days`, 'calendar-check', 'blue'),
            tile('New users 7 days', num(count((u) => age(u.created_at) < 7 * DAY_MS)), `${num(count((u) => age(u.created_at) < 30 * DAY_MS))} in 30 days`, 'sparkles', 'violet'),
            tile('With mobile number', num(count((u) => !!u.phone)), `of ${num(all.length)} users`, 'phone-user', 'amber')
        );
        signIns.replaceChildren(table(all.filter((u) => u.last_sign_in).sort(byTime((u) => u.last_sign_in)).slice(0, 10), (u) => u.last_sign_in, 'Signed in'));
        signUps.replaceChildren(table(all.slice().sort(byTime((u) => u.created_at)).filter((u) => age(u.created_at) < 30 * DAY_MS).slice(0, 10), (u) => u.created_at, 'Joined'));
    }).catch((e) => stats.replaceChildren(h('div', { class: 'empty', text: e.message })));
    const allBtn = (label, filter) => h('button', { type: 'button', class: 'btn sm', text: label, onclick: () => { rememberView('users', { ...(viewPrefs.users || {}), filter, sort: filter === 'new30' ? 'joined' : 'signin', rev: false }); go('users'); } });
    return h('div', { style: 'display:flex;flex-direction:column;gap:14px' }, [
        stats,
        h('div', { class: 'two-col' }, [
            h('div', { class: 'card' }, [h('div', { class: 'card-head' }, [h('h2', { text: 'Recent sign-ins' }), allBtn('See all', 'all')]), signIns]),
            h('div', { class: 'card' }, [h('div', { class: 'card-head' }, [h('h2', { text: 'New users (last 30 days)' }), allBtn('See all', 'new30')]), signUps])
        ])
    ]);
}

// Who joined in the last 30 days, newest first (0008).
function newBusinessesCard() {
    const box = h('div', { class: 'scroll' }, h('div', { class: 'muted', text: 'Loading…' }));
    cachedRpc('drillrig_admin_new_businesses', { p_days: 30 }).then((rows) => {
        if (!rows?.length) { box.replaceChildren(h('div', { class: 'empty', text: 'Nobody new in the last 30 days' })); return; }
        box.replaceChildren(rowsOf(rows.map((c) => rowItem({ name: c.name, title: c.name, sub: c.owner_email || 'no owner', meta: `${num(c.bills)} bill${Number(c.bills) === 1 ? '' : 's'}`,
            side: [timeTag(c.created_at, 'joined')], onOpen: () => openBusiness(c.id) }))));
    }).catch((e) => box.replaceChildren(missing0008(e) ? need0008() : h('div', { class: 'empty', text: e.message })));
    return h('div', { class: 'card' }, [h('h2', { text: 'New businesses (last 30 days)' }), box]);
}

/* ---------- list tools: filter chips, sort, CSV (businesses and users) ---------- */
const DAY_MS = 864e5;
const ms = (s) => (s ? Date.parse(s) || 0 : 0);
const age = (s) => (s ? Date.now() - ms(s) : Infinity); // ms since s; never = Infinity
const full = (s) => (s ? new Date(s).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '');
const VIEW_KEY = 'drillrig_admin_view'; // remembers the last filter and sort on this device
const viewPrefs = (() => { try { return JSON.parse(localStorage.getItem(VIEW_KEY) || '{}'); } catch { return {}; } })();
function rememberView(k, v) { viewPrefs[k] = v; try { localStorage.setItem(VIEW_KEY, JSON.stringify(viewPrefs)); } catch { /* ignore */ } }
const byText = (f) => (a, b) => String(f(a) || '').localeCompare(String(f(b) || ''), 'en', { sensitivity: 'base' });
const byNum = (f) => (a, b) => Number(f(b) || 0) - Number(f(a) || 0); // biggest first
const byTime = (f) => (a, b) => ms(f(b)) - ms(f(a)); // newest first

function saveCsv(name, head, lines) {
    const cell = (v) => { let s = String(v ?? ''); if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s) && !/^[+-]?[\d\s.,]+$/.test(s)) s = `'${s}`; /* never a formula in Excel */ return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    const text = [head, ...lines].map((r) => r.map(cell).join(',')).join('\n');
    const a = h('a', { href: URL.createObjectURL(new Blob(['\ufeff' + text], { type: 'text/csv' })), download: `drillrig-${name}-${new Date().toISOString().slice(0, 10)}.csv` });
    document.body.append(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    toast(`Downloaded ${num(lines.length)} rows`);
}
// A list with filter chips (each with its count), a sort menu with a reverse button, and CSV.
// cfg: { key, filters: [[id, label, test]], sorts: [[id, label, compare]], columns: [[label, sortId|null, cls]], row(item), csv: { name, head, line(item) } }
function listView(cfg) {
    const pref = viewPrefs[cfg.key] || {};
    const st = { filter: cfg.filters.some((f) => f[0] === pref.filter) ? pref.filter : 'all', sort: cfg.sorts.some((s) => s[0] === pref.sort) ? pref.sort : cfg.sorts[0][0], rev: !!pref.rev };
    let items = [];
    const chips = h('div', { class: 'fchips', role: 'group', 'aria-label': 'Filter' });
    const select = h('select', { 'aria-label': 'Sort by', onchange: () => { st.sort = select.value; st.rev = false; draw(); } },
        cfg.sorts.map(([id, label]) => h('option', { value: id, text: label })));
    const revBtn = h('button', { type: 'button', class: 'btn', title: 'Reverse order', 'aria-label': 'Reverse order', onclick: () => { st.rev = !st.rev; draw(); } });
    const csvBtn = h('button', { type: 'button', class: 'btn', text: 'CSV', title: 'Download what is shown as a spreadsheet', onclick: () => downloadCsv() });
    const summary = h('p', { class: 'note' });
    const list = h('div', { class: 'scroll' });
    const tools = h('div', { class: 'tools' }, [h('label', { class: 'muted', text: 'Sort' }), select, revBtn, h('span', { style: 'flex:1' }), csvBtn]);
    let shown = [];
    function draw() {
        rememberView(cfg.key, st);
        select.value = st.sort;
        revBtn.textContent = st.rev ? '↑ Reversed' : '↓';
        chips.replaceChildren(...cfg.filters.map(([id, label, test]) => {
            const n = id === 'all' ? items.length : items.filter(test).length;
            return h('button', { type: 'button', class: `fchip${id === st.filter ? ' on' : ''}${n ? '' : ' zero'}`, 'aria-pressed': String(id === st.filter),
                onclick: () => { st.filter = id; draw(); } }, [label, h('b', { text: num(n) })]);
        }));
        const test = cfg.filters.find((f) => f[0] === st.filter)[2];
        const cmp = cfg.sorts.find((s) => s[0] === st.sort)[2];
        shown = items.filter(test).sort((a, b) => (st.rev ? -1 : 1) * cmp(a, b));
        summary.textContent = cfg.summary ? cfg.summary(shown, items) : `${num(shown.length)} of ${num(items.length)}`;
        if (!shown.length) { list.replaceChildren(h('div', { class: 'empty', text: items.length ? 'Nothing matches this filter' : 'Nothing found' })); return; }
        if (cfg.item) { list.replaceChildren(h('div', { class: 'rows' }, shown.map(cfg.item))); return; }
        list.replaceChildren(h('table', { class: 'list-table' }, [
            h('thead', {}, h('tr', {}, cfg.columns.map(([label, sortId, cls]) => h('th', {
                class: [cls, sortId ? 'sortable' : '', sortId === st.sort ? 'sorted' : ''].filter(Boolean).join(' ') || null,
                title: sortId ? `Sort by ${label.toLowerCase()}` : null,
                onclick: sortId ? () => { if (st.sort === sortId) st.rev = !st.rev; else { st.sort = sortId; st.rev = false; } draw(); } : null
            }, [h('span', { text: label }), sortId === st.sort ? h('span', { class: 'arrow', text: st.rev ? ' ▲' : ' ▼' }) : null])))),
            h('tbody', {}, shown.map(cfg.row))
        ]));
    }
    function downloadCsv() {
        saveCsv(cfg.csv.name, cfg.csv.head, shown.flatMap((x) => { const l = cfg.csv.line(x); return Array.isArray(l[0]) ? l : [l]; }));
    }
    return {
        el: h('div', {}, [chips, tools, summary, list]),
        set(rows) { items = rows || []; draw(); },
        redraw: () => draw(),
        shown: () => shown,
        loading(msg = 'Loading…') { list.replaceChildren(h('div', { class: 'empty', text: msg })); }
    };
}
const openOnEnter = (fn) => (e) => { if (e.key === 'Enter') fn(); };
const waLink = (phone, text) => { const d = String(phone || '').replace(/\D/g, ''); return d ? `https://wa.me/${d.length === 10 ? '91' + d : d}${text ? `?text=${encodeURIComponent(text)}` : ''}` : null; };

/* ---------- app on the phone + reach-out by SMS (0024) ---------- */
const OS_LABEL = { android: 'Android phone', ios: 'iPhone', windows: 'computer', mac: 'computer', linux: 'computer', other: 'other device' };
/** How this user opens DrillRig: Play app > installed > browser; before they open v2.35+, only the sign-in device is known. */
function appOn(u) {
    const d = u.devices || [];
    const has = (k) => d.some((x) => x.opened_as === k);
    if (has('play')) return { key: 'play', text: 'Play app', cls: 'free' };
    if (has('installed')) return { key: 'installed', text: 'Installed', cls: 'free' };
    if (d.length) return { key: 'browser', text: `Browser · ${OS_LABEL[d[0].os] || d[0].os}`, cls: 'soon' };
    const os = u.signin_agent ? osOf(u.signin_agent) : null;
    return { key: 'unknown', text: os ? `Not known · ${OS_LABEL[os]}` : 'Not known', cls: 'archived' };
}
const ownBiz = (u) => (u.businesses || []).filter((b) => b.role === 'owner');
const ownerBills = (u) => ownBiz(u).reduce((n, b) => n + (Number(b.bills) || 0), 0);
/** The last time we know this user did anything: sign-in, a change in their business, or opening the app. */
const lastUsed = (u) => Math.max(ms(u.last_sign_in), ...(u.businesses || []).map((b) => ms(b.last_change)), ...(u.devices || []).map((d) => ms(d.last_seen)));
const SMS_KEY = 'drillrig_admin_sms_text';
const SMS_SENT_KEY = 'drillrig_admin_sms_sent';
const DEFAULT_SMS = 'Vanakkam {name}! DrillRig la borewell bill 2 nimishathula podalam, customer ku WhatsApp la anuppalam. 31 Mar 2027 varai FREE. Open: https://drillrig.in - Help venumna indha number ku call pannunga. - Mani, DrillRig';
const smsTemplate = () => { try { return localStorage.getItem(SMS_KEY) || DEFAULT_SMS; } catch { return DEFAULT_SMS; } };
// First name only when it looks like a real name (Google names can be "7g23mohit"): letters only, 3+ long.
const smsFirstName = (u) => { const f = String(u.name || '').trim().split(/\s+/)[0] || ''; return /^[A-Za-z]{3,20}$/.test(f) ? f[0].toUpperCase() + f.slice(1).toLowerCase() : ''; };
const smsFor = (u) => { const first = smsFirstName(u); return smsTemplate().replace(/ ?\{name\}/g, first ? ` ${first}` : ''); };
const smsLink = (phone, text) => { const d = String(phone || '').replace(/\D/g, ''); if (!d) return null; const to = d.length === 10 ? `+91${d}` : `+${d}`; return `sms:${to}?body=${encodeURIComponent(text)}`; };
/** A prompt for another AI or SMS tool: the rules, then one line per person (number | message). */
function smsPrompt(list) {
    const to = (p) => { const d = String(p || '').replace(/\D/g, ''); return d.length === 10 ? `+91${d}` : `+${d}`; };
    return [
        `Send a normal SMS (plain text, not WhatsApp) to each of these ${list.length} mobile numbers, one SMS per number, from my phone.`,
        'Send each person ONLY the message written on their line, exactly as written. Do not change the text, do not add anything, and do not send anyone more than one SMS.',
        'If a number fails, skip it and tell me at the end which numbers failed.',
        '',
        'Number | Message',
        ...list.map((u) => `${to(u.phone)} | ${smsFor(u)}`)
    ].join('\n');
}
const smsSent = () => { try { return JSON.parse(localStorage.getItem(SMS_SENT_KEY) || '{}'); } catch { return {}; } };
function markSms(id) { const m = smsSent(); m[id] = new Date().toISOString(); try { localStorage.setItem(SMS_SENT_KEY, JSON.stringify(m)); } catch { /* ignore */ } }
function smsButton(u, after) {
    const href = smsLink(u.phone, smsFor(u));
    if (!href) return null;
    const sent = smsSent()[u.user_id];
    return h('a', { class: `btn sm${sent ? '' : ' wa-btn'}`, href, title: sent ? `SMS opened ${full(sent)}` : 'Opens your Messages app with the text ready; you tap Send',
        text: sent ? '✓ SMS' : 'SMS', onclick: (e) => { e.stopPropagation(); markSms(u.user_id); setTimeout(() => after?.(), 300); } });
}

/** Billed so far, short Indian money (₹85,400 · ₹15.73 L · ₹1.38 Cr). Nothing until SQL 0027 sends it. */
function billedTag(n) {
    if (n == null) return null;
    return h('span', { class: 'billed-tag', title: `${inr(n)} billed (final bills)`, text: inrS(n) });
}

/* ---------- validity (per rig: the later of free-until and paid-until) ---------- */
const validOf = (g) => Math.max(ms(g.trial_ends_at), ms(g.paid_until));
const daysLeft = (t) => Math.ceil((t - Date.now()) / DAY_MS);
function validBadge(t, short = false) {
    if (!t) return h('span', { class: 'muted', text: '—' });
    const d = daysLeft(t);
    const cls = d <= 7 ? 'bad' : d <= 30 ? 'warn' : 'ok';
    // Within an hour of the end (End now, or a phone clock a little off) it reads as ended, not "1 day left".
    const ago = Math.floor((Date.now() - t) / DAY_MS);
    const text = t <= Date.now() + 3600e3 ? (ago < 1 ? 'Ended today' : `Ended ${num(ago)}d ago`)
        : d <= 1 ? (t - Date.now() < 12 * 3600e3 ? 'Ends today' : '1 day left')
            : short ? `${num(d)}d left` : `${num(d)} days left`;
    return h('span', { class: `days ${cls}`, title: `Valid till ${full(new Date(t).toISOString())}`, text });
}
// company id -> { until: soonest end among its active rigs, rigs }. null when 0021 is not installed.
let validMap = null;
async function loadValidity() {
    try {
        const rigs = await cachedRpc('drillrig_admin_rigs');
        const map = new Map();
        for (const g of rigs) {
            if (g.archived_at) continue;
            const v = map.get(g.company_id) || { until: Infinity, rigs: [] };
            v.rigs.push(g);
            v.until = Math.min(v.until, validOf(g));
            map.set(g.company_id, v);
        }
        validMap = map;
    } catch { validMap = null; }
    return validMap;
}
const companyValid = (id) => { const v = validMap?.get(id); return v && Number.isFinite(v.until) ? v.until : 0; };

/* ---------- businesses ---------- */
let bizSearch = '';
const hasRig = (c, s) => (c.rigs || []).includes(s);
async function businesses() {
    const input = h('input', { type: 'search', placeholder: 'Search name, mail or business id', value: bizSearch, 'aria-label': 'Search businesses' });
    const view = listView({
        key: 'businesses',
        filters: [
            ['all', 'All', () => true],
            ['active7', 'Active 7 days', (c) => age(c.last_change) < 7 * DAY_MS],
            ['new30', 'New 30 days', (c) => age(c.created_at) < 30 * DAY_MS],
            ['idle30', 'Idle 30+ days', (c) => age(c.last_change) >= 30 * DAY_MS],
            ['nobills', 'No bills yet', (c) => !Number(c.bills)],
            ['paid', 'Paid rig', (c) => hasRig(c, 'paid')],
            ['free', 'Free rig', (c) => hasRig(c, 'free')],
            ['ended', 'Ended rig', (c) => hasRig(c, 'ended')],
            ['ending30', 'Ending in 30 days', (c) => { const t = companyValid(c.id); return t && daysLeft(t) >= 0 && daysLeft(t) <= 30; }],
            ['team', 'Has staff', (c) => Number(c.members) > 1],
            ['paused', 'Paused', (c) => !!c.suspended_at]
        ],
        sorts: [
            ['active', 'Last active', byTime((c) => c.last_change)],
            ['joined', 'Newest joined', byTime((c) => c.created_at)],
            ['billed', 'Most billed ₹', byNum((c) => c.billed)],
            ['bills', 'Most bills', byNum((c) => c.bills)],
            ['customers', 'Most customers', byNum((c) => c.customers)],
            ['members', 'Most users', byNum((c) => c.members)],
            ['data', 'Most cloud data', byNum((c) => c.bytes)],
            ['valid', 'Ending soonest', (a, b) => (companyValid(a.id) || Infinity) - (companyValid(b.id) || Infinity)],
            ['name', 'Name A–Z', byText((c) => c.name)]
        ],
        summary: (rows, all) => `${num(rows.length)} of ${num(all.length)} businesses · ${num(rows.reduce((s, c) => s + Number(c.bills || 0), 0))} bills${rows.some((c) => c.billed != null) ? ` · ${inrS(rows.reduce((s, c) => s + Number(c.billed || 0), 0))} billed` : ''} · ${num(rows.reduce((s, c) => s + Number(c.customers || 0), 0))} customers`,
        item: (c) => {
            const rigs = (c.rigs || []).filter((x) => x !== 'archived').length;
            return rowItem({ name: c.name, title: c.name, sub: `${rigs} rig${rigs === 1 ? '' : 's'} · ${num(c.bills)} bill${Number(c.bills) === 1 ? '' : 's'} · ${num(c.customers)} customer${Number(c.customers) === 1 ? '' : 's'}`,
                // Owner, 8 Dec 2026: billed amount (₹ L / Cr) here, not days left (days left stays on the business page and filters).
                side: [c.suspended_at ? chip('paused', 'Paused') : billedTag(c.billed), timeTag(c.last_change, c.last_change ? 'active' : '')],
                onOpen: () => openBusiness(c.id) });
        },
        csv: { name: 'businesses', head: ['Business', 'Owner email', 'Rigs', 'Users', 'Bills', 'Billed ₹', 'Customers', 'Cloud MB', 'Valid till', 'Joined', 'Last active', 'Paused', 'Business id'],
            line: (c) => [c.name, c.owner_email, (c.rigs || []).join(' '), c.members, c.bills, Math.round(Number(c.billed || 0)), c.customers, (Number(c.bytes || 0) / 1e6).toFixed(2),
                companyValid(c.id) ? ymd(new Date(companyValid(c.id)).toISOString()) : '', ymd(c.created_at), ymd(c.last_change), c.suspended_at ? 'yes' : '', c.id] }
    });
    let timer;
    let seq = 0;
    input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => { bizSearch = input.value.trim(); load().catch((e) => view.loading(e.message)); }, 300); });
    const more = h('p', { class: 'note' });
    body.replaceChildren(h('div', { class: 'card' }, [h('div', { class: 'bar' }, [input]), view.el, more]));
    async function load() {
        const mine = ++seq;
        view.loading();
        // Fetch every page (200 at a time, the server's cap) so sort and filters see the whole list.
        const rows = [];
        let total = 0;
        const valid = loadValidity(); // in parallel with the list
        do {
            const r = await cachedRpc('drillrig_admin_companies', { p_search: bizSearch || null, p_limit: 200, p_offset: rows.length });
            if (mine !== seq) return;
            total = r.total;
            rows.push(...r.rows);
            if (!r.rows.length) break;
        } while (rows.length < total && rows.length < 2000);
        await valid;
        if (mine !== seq) return;
        view.set(rows);
        more.textContent = total > rows.length ? `Showing the ${num(rows.length)} most recently active of ${num(total)}. Search to find others.` : '';
    }
    await load();
}

/* ---------- one business ---------- */
const dlg = h('dialog', { 'aria-label': 'Business' });
document.body.append(dlg);

async function openBusiness(id, keepView = false) {
    closeSheet();
    if (!keepView) delete dlg.dataset.view;
    dlg.replaceChildren(h('div', { class: 'dlg-body', text: 'Loading…' }));
    if (!dlg.open) dlg.showModal();
    let d;
    try { d = await rpc('drillrig_admin_company', { p_company: id }); } catch (e) { dlg.replaceChildren(h('div', { class: 'dlg-body', text: e.message })); return; }
    const c = d.company;
    const reload = () => openBusiness(id, true);
    const counts = d.counts || {};

    // Pause / resume
    const reason = h('input', { type: 'text', placeholder: 'Reason shown to the user (e.g. unpaid, misuse)', style: 'flex:1;min-width:200px' });
    const pauseBox = c.suspended_at
        ? h('div', { class: 'bar' }, [chip('paused', `Paused ${day(c.suspended_at)}`), h('span', { class: 'muted', text: c.suspended_reason || '' }),
            h('button', { type: 'button', class: 'btn primary', text: 'Resume cloud sync', onclick: async () => { await write('drillrig_admin_pause', { p_company: id, p_pause: false }); toast('Resumed'); reload(); } })])
        : h('div', { class: 'bar' }, [reason,
            h('button', { type: 'button', class: 'btn warn', text: 'Pause cloud sync', onclick: async () => { await write('drillrig_admin_pause', { p_company: id, p_pause: true, p_reason: reason.value }); toast('Paused'); reload(); } })]);

    // Delete
    const confirmName = h('input', { type: 'text', placeholder: `Type "${c.name}" to delete`, style: 'flex:1;min-width:200px', 'aria-label': 'Type the business name to delete' });
    const delBtn = h('button', { type: 'button', class: 'btn bad', text: 'Delete business and all its cloud data', disabled: true });
    confirmName.addEventListener('input', () => { delBtn.disabled = confirmName.value !== c.name; });
    delBtn.addEventListener('click', async () => {
        const r = await write('drillrig_admin_delete_company', { p_company: id, p_confirm_name: confirmName.value });
        dlg.close();
        toast(`Deleted ${r.deleted}`);
        go(current);
    });

    const liveRigs = (d.rigs || []).filter((r) => !r.archived_at);
    const bizUntil = liveRigs.length ? Math.max(...liveRigs.map(validOf)) : 0;
    const detailsBody = h('div', { class: 'dlg-body' }, [
            liveRigs.length ? h('div', { class: 'section' }, [h('h4', {}, ['Subscription · valid till ', h('span', { text: day(iso(bizUntil)) }), ' ', validBadge(bizUntil)]),
                validityActions({ company: id, name: c.name, until: bizUntil, rig: null, reload, noOpen: true, compact: true }),
                h('p', { class: 'note', text: 'For every rig at once. Change one rig in “Rigs & subscription” below.' })]) : null,
            h('div', { class: 'kv' }, [
                ...[['Created', day(c.created_at)], ['Last active', when(d.last_change)], ['Bills', num(counts.bill)], ['Customers', num(counts.customer)],
                    ['Deleted items', num((counts.bill_deleted || 0) + (counts.customer_deleted || 0))], ['Cloud data', mb(d.bytes)]]
                    .map(([k, v]) => h('div', {}, [h('span', { text: k }), v])),
                h('div', {}, [h('span', { text: 'Business id' }), h('code', { text: c.id, style: 'font-size:0.72rem;word-break:break-all' })])
            ]),
            h('div', { class: 'section' }, [h('h4', { text: 'People' }), h('div', { class: 'scroll' }, h('table', {}, [
                h('thead', {}, h('tr', {}, ['Email', 'Role', 'Status', 'Joined', 'Last sign-in'].map((t) => h('th', { text: t })))),
                h('tbody', {}, d.members.map((m) => h('tr', {}, [
                    h('td', {}, [h('strong', { text: m.email || '—' }), m.name ? h('span', { class: 'sub', text: m.name }) : null]),
                    h('td', { text: m.role }), h('td', { text: m.status }), h('td', { text: day(m.joined) }), h('td', { text: when(m.last_sign_in) })])))
            ])), d.invites.length ? h('p', { class: 'note', text: `Waiting invites: ${d.invites.map((i) => `${i.email} (${i.role})`).join(', ')}` }) : null]),
            h('div', { class: 'section' }, [h('h4', { text: 'Rigs & subscription' }), h('div', { class: 'scroll' }, h('table', {}, [
                h('thead', {}, h('tr', {}, ['Rig', 'State', 'Bills', 'Free until / Paid until'].map((t) => h('th', { text: t })))),
                h('tbody', {}, d.rigs.map((r) => rigRow(r, reload)))
            ]))]),
            h('div', { class: 'section' }, [h('h4', { text: 'Cloud sync' }), pauseBox,
                h('p', { class: 'note', text: 'Paused: the business cannot sync or invite staff. Bills already on their phones stay, and billing on the phone keeps working.' })]),
            h('div', { class: 'section' }, [h('h4', { text: 'Data' }), h('div', { class: 'bar' }, [
                h('button', { type: 'button', class: 'btn', text: 'Export all cloud data (JSON)', onclick: () => exportBusiness(id, c.name) }),
                h('span', { class: 'note', text: 'For support or the user\'s own request. Every export is logged.' })])]),
            h('div', { class: 'section' }, [h('h4', { text: 'Recent activity' }), activityList(d.activity)]),
            h('div', { class: 'danger' }, [h('h4', { text: 'Delete (only when the owner asks)', style: 'margin-bottom:6px' }), h('div', { class: 'bar' }, [confirmName, delBtn]),
                h('p', { class: 'note', text: 'Removes the business, its people, rigs and every cloud record. Phones keep their own copy until they sign out.' })])
        ]);

    // Tabs: Details | Report | Bills | Customers (the last three read the business's data; each view is logged)
    const pane = h('div');
    const VIEWS = [['profile', 'Profile'], ['details', 'Details'], ['report', 'Report'], ['bills', 'Bills'], ['customers', 'Customers']];
    const tabs = h('div', { class: 'tabs dlg-tabs', role: 'tablist' }, VIEWS.map(([k, label]) =>
        h('button', { type: 'button', role: 'tab', 'data-view': k, text: label, onclick: () => openView(k) })));
    function openView(k) {
        dlg.dataset.view = k;
        tabs.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.view === k));
        if (k === 'details') { pane.replaceChildren(detailsBody); return; }
        const box = h('div', { class: 'dlg-body' }, h('div', { class: 'muted', text: 'Loading…' }));
        pane.replaceChildren(box);
        ({ profile: bizProfile, report: bizReport, bills: bizBills, customers: bizCustomers })[k](id, box)
            .catch((e) => box.replaceChildren(
                k === 'profile' && /drillrig_admin_profile/.test(e?.message || '') ? h('div', { class: 'empty', text: 'Not installed on the server yet: run supabase/drillrig/0009_admin_business_profile.sql in the Supabase SQL editor.' })
                    : missing0008(e) ? need0008() : h('div', { class: 'empty', text: e.message })));
    }
    dlg.replaceChildren(
        h('div', { class: 'dlg-head' }, [h('h3', { text: c.name }), c.suspended_at ? chip('paused', 'Paused') : chip('free', 'Active'),
            h('button', { type: 'button', class: 'btn', text: 'Close', onclick: () => dlg.close() })]),
        h('div', { class: 'dlg-tabbar' }, tabs),
        pane
    );
    openView(dlg.dataset.view || 'profile');
}

/* ---------- one business: what the owner entered in the app (0009) ---------- */
async function bizProfile(id, box) {
    const p = await rpc('drillrig_admin_profile', { p_company: id });
    const b = p.brand || {};
    const o = p.owner || {};
    const val = (v) => (v === undefined || v === null || String(v).trim() === '' ? h('span', { class: 'muted', text: 'Not filled' }) : String(v));
    const kv = (rows) => h('div', { class: 'kv' }, rows.map(([k, v]) => h('div', {}, [h('span', { text: k }), typeof v === 'object' && v?.nodeType ? v : val(v)])));
    const phone = b.phones ? `${b.phoneCountryCode && !String(b.phones).startsWith('+') ? b.phoneCountryCode + ' ' : ''}${b.phones}` : '';
    const logo = b.logoDataUrl ? h('img', { src: b.logoDataUrl, alt: 'Logo', style: 'width:64px;height:64px;object-fit:contain;border-radius:12px;border:1px solid #e2e8f0;background:#fff' })
        : h('span', { class: 'muted', text: b.hasLogo ? 'Logo set (too big to show)' : 'No logo' });
    const cards = (p.rateCards || []);
    box.replaceChildren(
        h('div', { class: 'section' }, [h('h4', { text: 'Google account (owner)' }), kv([
            ['Name', o.name], ['Email', o.email], ['Signed up', day(o.signed_up)], ['Last sign-in', when(o.last_sign_in)]])]),
        p.brand ? h('div', { class: 'section' }, [h('h4', { text: 'Company profile (from the app)' }),
            h('div', { class: 'bar', style: 'align-items:center;gap:12px;margin-bottom:8px' }, [logo, h('div', {}, [h('strong', { text: b.companyName || '—', style: 'font-size:1.05rem' }), b.tagline ? h('div', { class: 'muted', text: b.tagline }) : null])]),
            kv([['Phone', phone], ['Address / place', b.address], ['GSTIN', b.gstNumber], ['UPI ID', b.upiId], ['UPI name', b.upiName], ['Website', b.website],
                ['Bill prefix', b.billPrefix], ['Next bill no.', b.billPrefix && b.nextBillSeq ? `${b.billPrefix}-${b.nextBillSeq}` : b.nextBillSeq],
                ['Next quotation no.', b.billPrefix && b.nextQuoteSeq ? `${b.billPrefix}-Q${b.nextQuoteSeq}` : b.nextQuoteSeq],
                ['Pipe 1 name', b.casing1Name], ['Pipe 2 name', b.casing2Name], ['Colour theme', b.theme],
                ['Final bill footer', b.finalBillTermsNote], ['Quotation footer', b.termsNote]])])
            : h('div', { class: 'section' }, [h('h4', { text: 'Company profile (from the app)' }), h('div', { class: 'empty', text: 'This business has not synced its company profile yet.' })]),
        h('div', { class: 'section' }, [h('h4', { text: `Rate cards (${cards.length})` }), cards.length ? h('div', { class: 'scroll' }, h('table', {}, [
            h('thead', {}, h('tr', {}, ['Rate', 'Drilling', '7" pipe', '10" pipe', 'Bata', 'Flush', 'Grace', 'GST', 'Slabs'].map((t) => h('th', { text: t })))),
            h('tbody', {}, cards.map((c) => h('tr', {}, [
                h('td', {}, [h('strong', { text: c.name || '—' }), c.isDefault ? h('span', { class: 'sub', text: 'Default' }) : null]),
                h('td', { class: 'num', text: c.base != null ? `₹${c.base}/ft` : '—' }), h('td', { class: 'num', text: c.pvc7 != null ? `₹${c.pvc7}` : '—' }),
                h('td', { class: 'num', text: c.pvc10 != null ? `₹${c.pvc10}` : '—' }), h('td', { class: 'num', text: c.bata != null ? inr(c.bata) : '—' }),
                h('td', { class: 'num', text: c.flush != null ? `₹${c.flush}` : '—' }), h('td', { class: 'num', text: c.grace != null ? `${c.grace} ft` : '—' }),
                h('td', { class: 'num', text: c.gst != null ? `${c.gst}%` : '—' }), h('td', { class: 'num', text: `${c.slabs || 0}${c.maxDepth ? ` · to ${num(c.maxDepth)} ft` : ''}` })])))
        ])) : h('div', { class: 'empty', text: 'No rate cards synced yet.' })]),
        h('p', { class: 'note', text: 'Read-only. This view is written to the admin log.' })
    );
}

/* ---------- one business: report / bills / customers (0008) ---------- */
async function bizReport(id, box) {
    const r = await rpc('drillrig_admin_report', { p_company: id });
    const tile = (label, value, note, full) => h('div', { class: 'tile' }, [h('span', { text: label }), h('strong', { text: value, title: full || '' }), note ? h('small', { text: note }) : null]);
    const money = (label, n, note) => tile(label, inrS(n), note, inr(n));
    const period = (title, p) => h('div', { class: 'section' }, [h('h4', { text: title }), h('div', { class: 'tiles' }, [
        tile('Bills', num(p.bills), `${num(p.feet)} ft drilled`), money('Billed', p.billed), money('Received', p.received)])]);
    const months = (r.months || []).slice().reverse();
    box.replaceChildren(
        h('div', { class: 'section' }, [h('h4', { text: 'All time (final bills)' }), h('div', { class: 'tiles' }, [
            tile('Bills', num(r.all.bills), `${num(r.quotes)} quotations · ${num(r.all.feet)} ft`),
            money('Billed', r.all.billed), money('Received', r.all.received),
            money('Due', r.all.due, `${num(r.all.unpaid_bills)} unpaid bills`)])]),
        period('This month', r.this_month),
        period('Last month', r.last_month),
        h('div', { class: 'section' }, [h('h4', { text: 'Last 12 months' }), h('div', { class: 'scroll' }, h('table', {}, [
            h('thead', {}, h('tr', {}, ['Month', 'Bills', 'Feet', 'Billed', 'Received'].map((t, i) => h('th', { class: i ? 'num' : '', text: t })))),
            h('tbody', {}, months.map((m) => h('tr', {}, [h('td', { text: monthLabel(m.month) }), h('td', { class: 'num', text: num(m.bills) }),
                h('td', { class: 'num', text: num(m.feet) }), h('td', { class: 'num', text: inrS(m.billed), title: inr(m.billed) }), h('td', { class: 'num', text: inrS(m.received), title: inr(m.received) })])))
        ]))]),
        h('div', { class: 'section' }, [h('h4', { text: 'Biggest dues' }), (r.top_dues || []).length ? h('div', { class: 'scroll' }, h('table', {}, [
            h('thead', {}, h('tr', {}, ['Customer', 'Unpaid bills', 'Oldest', 'Due'].map((t, i) => h('th', { class: i ? 'num' : '', text: t })))),
            h('tbody', {}, r.top_dues.map((d) => h('tr', {}, [h('td', {}, [h('strong', { text: d.customer }), d.phone ? h('span', { class: 'sub', text: d.phone }) : null]),
                h('td', { class: 'num', text: num(d.bills) }), h('td', { class: 'num', text: d.oldest ? day(d.oldest) : '—' }), h('td', { class: 'num', text: inrS(d.due), title: inr(d.due) })])))
        ])) : h('div', { class: 'muted', text: 'No dues' })]),
        (r.rigs || []).length > 1 ? h('div', { class: 'section' }, [h('h4', { text: 'By rig' }), h('div', { class: 'scroll' }, h('table', {}, [
            h('thead', {}, h('tr', {}, ['Rig', 'Bills', 'Billed', 'Due'].map((t, i) => h('th', { class: i ? 'num' : '', text: t })))),
            h('tbody', {}, r.rigs.map((g) => h('tr', {}, [h('td', { text: g.rig }), h('td', { class: 'num', text: num(g.bills) }),
                h('td', { class: 'num', text: inrS(g.billed), title: inr(g.billed) }), h('td', { class: 'num', text: inrS(g.due), title: inr(g.due) })])))
        ]))]) : null,
        h('p', { class: 'note', text: 'Same maths as the app’s Report page. Opening this report is written to the admin log.' })
    );
}

async function bizBills(id, box) {
    let search = '';
    let status = 'all';
    let offset = 0;
    const input = h('input', { type: 'search', placeholder: 'Search bill no, customer, phone, place', 'aria-label': 'Search bills' });
    const pills = h('div', { class: 'tabs' }, [['all', 'All bills'], ['due', 'Unpaid'], ['paid', 'Paid'], ['quote', 'Quotations']].map(([k, label]) =>
        h('button', { type: 'button', 'data-k': k, class: k === status ? 'on' : '', text: label, onclick: () => { status = k; pills.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.k === k)); load(true).catch((e) => toast(e.message)); } })));
    const sum = h('p', { class: 'note' });
    const tbody = h('tbody');
    const more = h('button', { type: 'button', class: 'btn', text: 'Load more', hidden: true, onclick: () => load(false).catch((e) => toast(e.message)) });
    const detail = h('div');
    let timer;
    input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => { search = input.value.trim(); load(true).catch((e) => toast(e.message)); }, 300); });
    box.replaceChildren(h('div', { class: 'bar' }, [input]), pills, sum, h('div', { class: 'scroll' }, h('table', {}, [
        h('thead', {}, h('tr', {}, ['Bill', 'Customer', 'Depth', 'Total', 'Paid', 'Due'].map((t, i) => h('th', { class: i >= 2 ? 'num' : '', text: t })))), tbody])), more, detail);
    async function load(reset) {
        if (reset) { offset = 0; tbody.replaceChildren(); detail.replaceChildren(); }
        const r = await rpc('drillrig_admin_bills', { p_company: id, p_search: search || null, p_status: status, p_limit: 50, p_offset: offset });
        offset += r.rows.length;
        sum.textContent = `${num(r.total)} ${status === 'quote' ? 'quotations' : 'bills'} · billed ${inrS(r.sum.billed)} · received ${inrS(r.sum.received)} · due ${inrS(r.sum.due)}`;
        if (!r.rows.length && reset) tbody.replaceChildren(h('tr', {}, h('td', { colspan: 6, class: 'empty', text: 'No bills found' })));
        tbody.append(...r.rows.map((b) => h('tr', { class: 'click', tabindex: 0, onclick: () => showBill(b), onkeydown: (e) => { if (e.key === 'Enter') showBill(b); } }, [
            h('td', {}, [h('strong', { text: b.bill_no || '—' }), h('span', { class: 'sub', text: [b.day ? day(b.day) : '', b.rig].filter(Boolean).join(' · ') })]),
            h('td', {}, [h('strong', { text: b.customer || 'Direct bill' }), h('span', { class: 'sub', text: [b.phone, b.place].filter(Boolean).join(' · ') })]),
            h('td', { class: 'num', text: b.depth ? `${num(b.depth)} ft` : '—' }),
            h('td', { class: 'num', text: inr(b.total) }),
            h('td', { class: 'num', text: inr(b.paid) }),
            h('td', { class: 'num' }, Number(b.due) > 0 ? h('strong', { style: 'color:var(--bad)', text: inr(b.due) }) : (b.doc === 'quote' ? '—' : chip('free', 'Paid')))
        ])));
        more.hidden = offset >= r.total;
    }
    async function showBill(b) {
        detail.replaceChildren(h('div', { class: 'muted', text: 'Loading bill…' }));
        let full;
        try { full = await rpc('drillrig_admin_bill', { p_company: id, p_bill: b.id }); } catch (e) { detail.replaceChildren(h('div', { class: 'empty', text: e.message })); return; }
        const pays = Array.isArray(full.payments) ? full.payments : [];
        detail.replaceChildren(h('div', { class: 'section card', style: 'margin-top:10px' }, [
            h('h4', { text: `${full.billNo || b.bill_no} · ${full.custName || 'Direct bill'}` }),
            h('div', { class: 'kv' }, [['Date', b.day ? day(b.day) : '—'], ['Place', full.custLocation || '—'], ['Phone', full.custPhone || '—'],
                ['Depth', `${num(full.snapshot?.totalDepth)} ft`], ['Total', inr(b.total)], ['Paid', inr(b.paid)], ['Due', inr(b.due)], ['Made by', b.made_by || '—']]
                .map(([k, v]) => h('div', {}, [h('span', { text: k }), v]))),
            pays.length ? h('p', { class: 'note', text: 'Payments: ' + pays.map((p) => `${inr(p.amount)}${Number(p.discount) > 0 ? ` + ${inr(p.discount)} discount` : ''}${p.date ? ` on ${day(p.date)}` : ''}${p.mode ? ` (${p.mode})` : ''}`).join(', ') }) : null,
            h('details', {}, [h('summary', { text: 'Full bill data (JSON)' }), h('pre', { style: 'white-space:pre-wrap;font-size:0.72rem;max-height:320px;overflow:auto', text: JSON.stringify(full, null, 2) })])
        ]));
        detail.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
    await load(true);
}

async function bizCustomers(id, box) {
    let search = '';
    let offset = 0;
    const input = h('input', { type: 'search', placeholder: 'Search name, phone, village', 'aria-label': 'Search customers' });
    const note = h('p', { class: 'note' });
    const tbody = h('tbody');
    const more = h('button', { type: 'button', class: 'btn', text: 'Load more', hidden: true, onclick: () => load(false).catch((e) => toast(e.message)) });
    let timer;
    input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => { search = input.value.trim(); load(true).catch((e) => toast(e.message)); }, 300); });
    box.replaceChildren(h('div', { class: 'bar' }, [input]), note, h('div', { class: 'scroll' }, h('table', {}, [
        h('thead', {}, h('tr', {}, ['Customer', 'Bills', 'Billed', 'Due', 'Last bill'].map((t, i) => h('th', { class: i ? 'num' : '', text: t })))), tbody])), more);
    async function load(reset) {
        if (reset) { offset = 0; tbody.replaceChildren(); }
        const r = await rpc('drillrig_admin_customers', { p_company: id, p_search: search || null, p_limit: 50, p_offset: offset });
        offset += r.rows.length;
        note.textContent = `${num(r.total)} customers · biggest due first`;
        if (!r.rows.length && reset) tbody.replaceChildren(h('tr', {}, h('td', { colspan: 5, class: 'empty', text: 'No customers found' })));
        tbody.append(...r.rows.map((c) => h('tr', {}, [
            h('td', {}, [h('strong', { text: c.name || '—' }), h('span', { class: 'sub', text: [c.phone, c.village].filter(Boolean).join(' · ') })]),
            h('td', { class: 'num', text: num(c.bills) }),
            h('td', { class: 'num', text: inrS(c.billed), title: inr(c.billed) }),
            h('td', { class: 'num' }, Number(c.due) > 0 ? h('strong', { style: 'color:var(--bad)', text: inrS(c.due), title: inr(c.due) }) : '—'),
            h('td', { class: 'num', text: c.last_day ? day(c.last_day) : '—' })
        ])));
        more.hidden = offset >= r.total;
    }
    await load(true);
}

function rigRow(r, reload) {
    const trial = h('input', { type: 'date', value: ymd(r.trial_ends_at), 'aria-label': `${r.name} free until` });
    const paid = h('input', { type: 'date', value: ymd(r.paid_until), 'aria-label': `${r.name} paid until` });
    const save = async (args) => {
        await write('drillrig_admin_set_rig_dates', { p_rig: r.id, p_trial_ends_at: null, p_paid_until: null, p_clear_paid: false, ...args });
        toast(`${r.name} updated`);
        reload();
    };
    const addMonths = (n) => {
        const base = Math.max(Date.now(), Date.parse(r.paid_until || '') || 0);
        const d = new Date(base); d.setMonth(d.getMonth() + n);
        return save({ p_paid_until: endOfDayIst(d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })) });
    };
    return h('tr', { class: 'rig-row' }, [
        h('td', {}, [h('strong', { text: r.name }), h('span', { class: 'sub', text: r.bill_prefix })]),
        h('td', {}, [chip(r.state), r.archived_at ? null : validBadge(validOf(r), true)]),
        h('td', { text: num(r.bills) }),
        h('td', {}, h('div', { class: 'rig-dates' }, [
            h('label', { class: 'muted', text: 'Free' }), trial, h('label', { class: 'muted', text: 'Paid' }), paid,
            h('button', { type: 'button', class: 'btn', text: 'Save', onclick: () => save({ p_trial_ends_at: endOfDayIst(trial.value), p_paid_until: endOfDayIst(paid.value), p_clear_paid: !paid.value }) }),
            h('button', { type: 'button', class: 'btn', text: '+1 month paid', onclick: () => addMonths(1) }),
            h('button', { type: 'button', class: 'btn', text: '+12 months', onclick: () => addMonths(12) })
        ]))
    ]);
}

function activityList(items) {
    if (!items?.length) return h('div', { class: 'muted', text: 'No activity yet (or 0004 not installed).' });
    return h('div', { class: 'scroll' }, h('table', {}, h('tbody', {}, items.map((a) => h('tr', {}, [
        h('td', { text: when(a.at) }), h('td', { text: `${a.action} ${a.kind}` }),
        h('td', { text: a.summary?.billNo || a.summary?.name || a.record_id }), h('td', { class: 'muted', text: a.by || '' })])))));
}

async function exportBusiness(id, name) {
    const data = await rpc('drillrig_admin_export', { p_company: id });
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = h('a', { href: URL.createObjectURL(blob), download: `drillrig-${name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-${new Date().toISOString().slice(0, 10)}.json` });
    document.body.append(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    toast(`Exported ${num(data.records.length)} records`);
}

/* ---------- users ---------- */
let userSearch = '';
const roles = (u) => (u.businesses || []).map((b) => b.role);
function phoneLinks(phone) {
    if (!phone) return h('span', { class: 'muted', text: '—' });
    const wa = waLink(phone);
    return h('span', { class: 'phone-links' }, [
        h('a', { href: `tel:${phone}`, text: phone, onclick: (e) => e.stopPropagation() }),
        wa ? h('a', { class: 'wa', href: wa, target: '_blank', rel: 'noopener', title: 'WhatsApp', text: 'WhatsApp', onclick: (e) => e.stopPropagation() }) : null
    ]);
}
/** A user as one row (lists and overview); tap for the full details. */
function userItem(u, t = u.last_sign_in, label = '', onSms = null) {
    const biz = u.businesses || [];
    return rowItem({ name: u.name || u.email, title: u.name || u.email || '—', tag: age(u.created_at) < 7 * DAY_MS ? h('span', { class: 'chip soon', text: 'New' }) : null,
        sub: [u.phone || 'No mobile', biz.length ? biz.map((b) => `${b.name}${b.role === 'owner' ? '' : ` (${b.role})`}`).join(', ') : 'No business yet'].join(' · '),
        side: [
            u.devices !== undefined && u.phone && !ownerBills(u) && ownBiz(u).length ? smsButton(u, onSms) : null,
            timeTag(t, label)],
        onOpen: () => userSheet(u) });
}
function userSheet(u) {
    const biz = u.businesses || [];
    const wa = waLink(u.phone);
    const kinds = [...new Set(roles(u))];
    openSheet({
        title: u.name || u.email || 'User', sub: u.name ? u.email : null,
        chips: [age(u.created_at) < 7 * DAY_MS ? h('span', { class: 'chip paid', text: 'New' }) : null, ...kinds.map((r) => h('span', { class: `chip ${r === 'owner' ? 'free' : 'archived'}`, text: r }))],
        body: [
            h('div', { class: 'act-row sh-acts' }, [
                u.phone ? h('a', { class: 'btn sm', href: `tel:${u.phone}`, text: 'Call' }) : null,
                wa ? h('a', { class: 'btn sm wa-btn', href: wa, target: '_blank', rel: 'noopener', text: 'WhatsApp' }) : null,
                u.devices !== undefined ? smsButton(u) : null,
                u.email ? h('a', { class: 'btn sm', href: `mailto:${u.email}`, text: 'Email' }) : null,
                u.email ? copyBtn(u.email, 'Copy email') : null]),
            kv([['Name', u.name || 'Not given'], ['Mobile', u.phone || 'Not given'], ['Email', u.email, true],
                ['Last sign-in', u.last_sign_in ? `${when(u.last_sign_in)} · ${full(u.last_sign_in)}` : 'Never', true],
                ['Joined', u.created_at ? `${day(u.created_at)} · ${when(u.created_at)}` : '—'], ['Businesses', num(biz.length)],
                ...(u.devices !== undefined ? [['App on phone', appOn(u).text],
                    ['Last used', lastUsed(u) > 0 ? `${when(new Date(lastUsed(u)).toISOString())} · ${full(new Date(lastUsed(u)).toISOString())}` : 'Never', true],
                    ['Opened from', (u.devices || []).length ? (u.devices || []).map((d) => `${{ play: 'Play app', installed: 'Installed', browser: 'Browser' }[d.opened_as]} on ${OS_LABEL[d.os] || d.os} · ${when(d.last_seen)}${d.version ? ` · v${d.version}` : ''}`).join(' | ') : 'Not seen since this was added (v2.35)', true]] : []),
                ['User id', h('code', { text: u.user_id || '—' }), true]]),
            sheetSection('Businesses', biz.length ? rowsOf(biz.map((b) => rowItem({ name: b.name, title: b.name,
                sub: [b.role, b.status !== 'active' ? b.status : null, b.paused ? 'paused' : null].filter(Boolean).join(' · '),
                meta: b.bills !== undefined ? `${num(b.bills)} bills · ${num(b.customers)} customers${b.last_change ? ` · last change ${when(b.last_change)}` : ''}` : null,
                side: [companyValid(b.company_id) ? validBadge(companyValid(b.company_id), true) : null], onOpen: () => openBusiness(b.company_id) })))
                : h('p', { class: 'muted', text: 'Not in any business yet (signed in but did not finish setup).' }))
        ]
    });
}
async function users() {
    const input = h('input', { type: 'search', placeholder: 'Search email, name or mobile', value: userSearch, 'aria-label': 'Search users' });
    const view = listView({
        key: 'users',
        filters: [
            ['all', 'All', () => true],
            ['today', 'Signed in today', (u) => age(u.last_sign_in) < DAY_MS],
            ['week', 'Signed in 7 days', (u) => age(u.last_sign_in) < 7 * DAY_MS],
            ['new7', 'New 7 days', (u) => age(u.created_at) < 7 * DAY_MS],
            ['new30', 'New 30 days', (u) => age(u.created_at) < 30 * DAY_MS],
            ['idle30', 'Not seen 30+ days', (u) => age(u.last_sign_in) >= 30 * DAY_MS],
            ['nobills', 'Owner, no bills yet', (u) => u.devices !== undefined && ownBiz(u).length > 0 && ownerBills(u) === 0],
            ['quiet14', 'Not used 14+ days', (u) => u.devices !== undefined && Date.now() - lastUsed(u) >= 14 * DAY_MS],
            ['noapp', 'App not seen yet', (u) => u.devices !== undefined && !['play', 'installed'].includes(appOn(u).key)],
            ['hasapp', 'App on phone', (u) => ['play', 'installed'].includes(appOn(u).key)],
            ['owner', 'Owners', (u) => roles(u).includes('owner')],
            ['staff', 'Staff', (u) => roles(u).some((r) => r !== 'owner')],
            ['multi', '2+ businesses', (u) => (u.businesses || []).length > 1],
            ['mobile', 'Has mobile', (u) => !!u.phone],
            ['nomobile', 'No mobile', (u) => !u.phone]
        ],
        sorts: [
            ['signin', 'Recent sign-in', byTime((u) => u.last_sign_in)],
            ['joined', 'Newest joined', byTime((u) => u.created_at)],
            ['name', 'Name A–Z', byText((u) => u.name || u.email)],
            ['email', 'Email A–Z', byText((u) => u.email)],
            ['biz', 'Most businesses', byNum((u) => (u.businesses || []).length)]
        ],
        summary: (rows, all) => {
            const today = all.filter((u) => age(u.last_sign_in) < DAY_MS).length;
            const fresh = all.filter((u) => age(u.created_at) < 7 * DAY_MS).length;
            return `${num(rows.length)} of ${num(all.length)} users · ${num(today)} signed in today · ${num(fresh)} new this week`;
        },
        item: (u) => userItem(u, u.last_sign_in, '', () => view.redraw()),
        csv: { name: 'users', head: ['Name', 'Email', 'Mobile', 'Businesses', 'Roles', 'Own bills', 'App on phone', 'Last used', 'Last sign-in', 'Joined'],
            line: (u) => [u.name, u.email, u.phone, (u.businesses || []).map((b) => b.name).join('; '), roles(u).join('; '),
                u.devices !== undefined ? ownerBills(u) : '', u.devices !== undefined ? appOn(u).text : '',
                u.devices !== undefined && lastUsed(u) > 0 ? full(new Date(lastUsed(u)).toISOString()) : '', full(u.last_sign_in), ymd(u.created_at)] }
    });
    const more = h('p', { class: 'note' });
    let timer;
    let seq = 0;
    input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => { userSearch = input.value.trim(); load().catch((e) => view.loading(e.message)); }, 300); });
    // Reach-out SMS: the text (kept on this computer/phone), and "Next SMS" = the next person shown with a
    // mobile who has not had one yet. Each opens the Messages app with the text ready; you tap Send.
    const smsBox = h('textarea', { rows: 3, class: 'sms-text', 'aria-label': 'SMS text', maxlength: 480 });
    smsBox.value = smsTemplate();
    const smsCount = h('small', { class: 'muted' });
    const countSms = () => { smsCount.textContent = `${smsBox.value.length} letters · {name} = first name`; };
    smsBox.addEventListener('input', () => { try { localStorage.setItem(SMS_KEY, smsBox.value.trim() ? smsBox.value : ''); } catch { /* ignore */ } countSms(); });
    countSms();
    const nextSms = h('button', { type: 'button', class: 'btn sm primary', text: 'Next SMS ›', onclick: () => {
        const sent = smsSent();
        const u = view.shown().find((x) => x.phone && !sent[x.user_id]);
        if (!u) { toast('Everyone shown with a mobile has had an SMS'); return; }
        markSms(u.user_id);
        location.href = smsLink(u.phone, smsFor(u));
        toast(`SMS to ${u.name || u.email}`);
        setTimeout(() => view.redraw(), 300);
    } });
    // For sending through another AI / SMS tool: one prompt with each number and its own message.
    const copyPrompt = h('button', { type: 'button', class: 'btn sm', text: 'Copy prompt', title: 'Copy a prompt with every number shown + its message', onclick: async () => {
        const list = view.shown().filter((x) => x.phone);
        if (!list.length) { toast('Nobody shown has a mobile'); return; }
        const text = smsPrompt(list);
        try { await navigator.clipboard.writeText(text); toast(`Prompt copied · ${list.length} numbers`); } catch { window.prompt('Copy this prompt', text); }
    } });
    const resetSms = h('button', { type: 'button', class: 'btn sm', text: 'Clear ✓ marks', onclick: () => { try { localStorage.removeItem(SMS_SENT_KEY); } catch { /* ignore */ } view.redraw(); toast('SMS marks cleared'); } });
    const smsCard = h('details', { class: 'sms-card' }, [h('summary', { text: 'Reach-out SMS (from your phone)' }),
        h('p', { class: 'note', text: 'Pick a filter (e.g. "Owner, no bills yet"), then tap Next SMS on your phone: Messages opens with the text and number; you tap Send. ✓ marks who already got one.' }),
        smsBox, smsCount, h('div', { class: 'act-row' }, [nextSms, copyPrompt, resetSms])]);
    body.replaceChildren(h('div', { class: 'card' }, [h('div', { class: 'bar' }, [input]), smsCard, view.el, more]));
    async function load() {
        const mine = ++seq;
        view.loading();
        const [rows] = await Promise.all([cachedRpc('drillrig_admin_users', { p_search: userSearch || null, p_limit: 200 }), loadValidity()]);
        if (mine !== seq) return;
        view.set(rows || []);
        more.textContent = (rows || []).length >= 200 ? 'Showing the 200 most recent sign-ins (the server’s limit). Search to find others.' : '';
    }
    await load();
}

/* ---------- not started: owners whose business has no bill yet (owner's pick, 12 Dec 2026) ---------- */
const WA_FIRST_BILL = 'Hi{name}, this is Mani from DrillRig. Need help making your first borewell bill? Reply here and we will set up your rates for you. It takes 1 minute: https://drillrig.in';
const waFirstText = (u) => { const f = smsFirstName(u); return WA_FIRST_BILL.replace('{name}', f ? ` ${f}` : ''); };
function notStartedRows(users) {
    const owners = (users || []).filter((u) => ownBiz(u).length);
    const none = owners.filter((u) => ownerBills(u) === 0).sort((a, b) => ms(b.created_at) - ms(a.created_at));
    return { owners: owners.length, none, made: owners.length - none.length };
}
async function notstarted() {
    const rows = await cachedRpc('drillrig_admin_users', { p_search: null, p_limit: 200 });
    const { owners, none, made } = notStartedRows(rows);
    const tile = statTile;
    const item = (u) => {
        const biz = ownBiz(u).map((b) => b.name).filter(Boolean).join(', ');
        const seen = (u.devices || []).length ? `opened ${when(new Date(lastUsed(u)).toISOString())}` : 'app not opened since sign-up';
        return rowItem({ name: u.name || u.email, title: biz || u.name || u.email || '—',
            sub: [u.name || u.email, u.phone || 'No mobile'].filter(Boolean).join(' · '),
            meta: `joined ${when(u.created_at)} · ${seen}`, side: contactBtns(u.phone, waFirstText(u)),
            onOpen: () => go('users') });
    };
    body.replaceChildren(
        h('div', { class: 'tiles' }, [
            tile('Owners signed up', num(owners), 'last 200 sign-ins', 'worker-operator', 'blue'),
            tile('No bill yet', num(none.length), owners ? `${Math.round((none.length / owners) * 100)}% of owners` : '', 'clipboard-list', 'amber'),
            tile('Made bills', num(made), '', 'receipt', 'green')
        ]),
        h('div', { class: 'card' }, [
            h('h3', { text: 'No bill yet · newest first' }),
            h('p', { class: 'note', text: 'WhatsApp opens with a ready message offering to set up their rates. Talk to them: ask where they got stuck.' }),
            rowsOf(none.map(item), 'Everyone has made a bill')
        ])
    );
}

/* ---------- validity: every rig, how long it can bill, add days ---------- */
const STATE_ORDER = { ended: 0, free: 1, paid: 2, archived: 3 };
function reminderText(g) {
    const t = validOf(g);
    return `Hi ${g.owner_name || ''}, your DrillRig plan for ${g.company} (${g.name}) ${daysLeft(t) < 0 ? 'ended on' : 'is valid till'} ${day(new Date(t).toISOString())}. Reply here to renew. – DrillRig`;
}
/* ---------- subscriptions: every business (or every rig) — active, ending soon, expired ---------- */
// A business is expired when every rig has ended (then the app locks new entries and paid features,
// migration 0023). "Ends" = the day its last rig ends; "next" = the first rig that ends.
function subGroups(rigs) {
    const map = new Map();
    for (const g of rigs || []) {
        if (g.archived_at) continue;
        let b = map.get(g.company_id);
        if (!b) {
            b = { id: g.company_id, company: g.company, owner_name: g.owner_name, owner_email: g.owner_email, owner_phone: g.owner_phone,
                paused: !!g.paused, created_at: g.created_at, rigs: [], until: 0, next: Infinity, paid: false, offers: 0 };
            map.set(g.company_id, b);
        }
        b.rigs.push(g);
        b.until = Math.max(b.until, validOf(g));
        b.next = Math.min(b.next, validOf(g));
        b.paid = b.paid || g.state === 'paid';
        b.offers += Number(g.offers) || 0;
        if (ms(g.created_at) < ms(b.created_at)) b.created_at = g.created_at;
    }
    for (const b of map.values()) {
        const d = daysLeft(b.until);
        b.status = b.until <= Date.now() + 3600e3 ? 'expired' : d <= 7 ? 'soon7' : d <= 30 ? 'soon30' : 'active';
        b.ended_rigs = b.rigs.filter((g) => validOf(g) <= Date.now()).length;
    }
    return [...map.values()];
}
const SUB_LABEL = { expired: 'Expired', soon7: 'Ends in 7 days', soon30: 'Ends in 30 days', active: 'Active' };
const subChip = (b) => h('span', { class: `chip ${b.status === 'expired' ? 'ended' : b.status === 'active' ? 'free' : 'soon'}`, text: SUB_LABEL[b.status] });
function bizReminder(b) {
    return `Hi ${b.owner_name || ''}, your DrillRig plan for ${b.company} ${b.until <= Date.now() ? 'ended on' : 'is valid till'} ${day(new Date(b.until).toISOString())}.`
        + `${b.until <= Date.now() ? ' Old bills are safe; new bills and reports are locked until renewal.' : ''} Reply here to renew. – DrillRig`;
}

/** Add days / set a date / end now, for one rig (rig) or every rig of a business (rig = null). */
function validityActions({ company, rig, name, until, phone, reminder, reload, compact, noOpen }) {
    const custom = h('input', { type: 'number', inputmode: 'numeric', min: -3650, max: 3650, placeholder: 'days', 'aria-label': 'Days to add', class: 'days-in' });
    const date = h('input', { type: 'date', 'aria-label': 'Valid till', value: until ? ymd(new Date(until).toISOString()) : '', class: 'date-in' });
    const run = async (fn, args, msg) => {
        try { await write(fn, args); toast(msg); reload(); paintTabBadges(); } catch (e) { toast(e.message); }
    };
    const add = (days) => {
        if (!days) { toast('Type the number of days'); return; }
        run('drillrig_admin_extend', { p_company: company, p_rig: rig, p_days: days, p_note: null }, `${days > 0 ? 'Added' : 'Took off'} ${Math.abs(days)} days · ${name}`);
    };
    const setDate = () => {
        if (!date.value) { toast('Pick a date'); return; }
        run('drillrig_admin_set_valid', { p_company: company, p_rig: rig, p_until: endOfDayIst(date.value), p_note: null }, `${name} valid till ${day(endOfDayIst(date.value))}`);
    };
    const wa = waLink(phone, reminder);
    return h('div', { class: 'act-row' }, [
        h('button', { type: 'button', class: 'btn sm', text: '+30', title: 'Add 30 days', onclick: () => add(30) }),
        h('button', { type: 'button', class: 'btn sm', text: '+90', title: 'Add 90 days', onclick: () => add(90) }),
        h('button', { type: 'button', class: 'btn sm', text: '+1 yr', title: 'Add 365 days', onclick: () => add(365) }),
        compact ? null : custom, compact ? null : h('button', { type: 'button', class: 'btn sm', text: 'Add', onclick: () => add(Math.trunc(Number(custom.value))) }),
        date, h('button', { type: 'button', class: 'btn sm primary', text: 'Set date', title: 'Valid till this day (end of day, India time)', onclick: setDate }),
        until > Date.now() ? sureButton('End now', () => run('drillrig_admin_end_now', { p_company: company, p_rig: rig, p_note: null }, `${name}: ended now`)) : null,
        wa ? h('a', { class: 'btn sm wa-btn', href: wa, target: '_blank', rel: 'noopener', title: 'WhatsApp reminder to the owner', text: 'Remind' }) : null,
        noOpen ? null : h('button', { type: 'button', class: 'btn sm', text: 'Open business', title: 'Open the business', onclick: () => openBusiness(company) })
    ]);
}

let subMode = viewPrefs.subMode === 'rigs' ? 'rigs' : 'biz';
async function validity() {
    const tilesBox = h('div', { class: 'tiles sub-tiles' });
    const listBox = h('div');
    let bizView = null;
    let rigView = null;
    const load = async () => {
        const rigs = await cachedRpc('drillrig_admin_rigs');
        const groups = subGroups(rigs);
        const count = (s) => groups.filter((b) => b.status === s).length;
        const pick = (filter) => () => {
            subMode = 'biz';
            rememberView('subMode', 'biz');
            rememberView('subs', { ...(viewPrefs.subs || {}), filter });
            render();
        };
        const tile = (label, value, note, icon, tone, filter) => {
            const t = statTile(label, num(value), note, icon, tone);
            t.classList.add('click');
            t.setAttribute('role', 'button');
            t.tabIndex = 0;
            t.addEventListener('click', pick(filter));
            t.addEventListener('keydown', openOnEnter(pick(filter)));
            return t;
        };
        tilesBox.replaceChildren(
            tile('Active', count('active'), 'more than 30 days left', 'shield', 'green', 'active'),
            tile('Ending in 7 days', count('soon7'), 'remind them now', 'bell', count('soon7') ? 'red' : 'slate', 'soon7'),
            tile('Ending in 30 days', count('soon7') + count('soon30'), 'including the 7-day ones', 'clock', count('soon30') ? 'amber' : 'slate', 'soon30'),
            tile('Expired', count('expired'), 'new entries and paid features locked', 'key', count('expired') ? 'red' : 'slate', 'expired'),
            tile('Paused', groups.filter((b) => b.paused).length, 'blocked by you', 'bell', 'slate', 'paused')
        );
        if (subMode === 'biz') { bizView = bizView || bizList(load); bizView.set(groups); listBox.replaceChildren(bizView.el); }
        else { rigView = rigView || rigList(load); rigView.set(rigs); listBox.replaceChildren(rigView.el); }
        return { groups, rigs };
    };
    const modeSeg = segmented([['biz', 'By business'], ['rigs', 'By rig']], subMode, (m) => { subMode = m; rememberView('subMode', m); load().catch((e) => toast(e.message)); });
    function render() {
        modeSeg.querySelectorAll('button').forEach((b) => { b.classList.toggle('on', b.dataset.k === subMode); b.setAttribute('aria-pressed', String(b.dataset.k === subMode)); });
        bizView = null;
        load().catch((e) => toast(e.message));
    }
    body.replaceChildren(
        tilesBox,
        h('div', { class: 'card' }, [
            h('div', { class: 'card-head' }, [modeSeg]),
            listBox,
            h('p', { class: 'note', text: 'Valid till = the later of free-until and paid-until. + days count from today or the current end, whichever is later; a minus number takes days off. “Set date” makes it valid till that exact day; “End now” stops it at once. When every rig of a business has ended, the app takes no new bills or entries and locks reports, P&L, workers, stock, expenses and agents — old bills and payments still work. Every change is in the admin log; the owner’s phone updates on its next sync.' })
        ]));
    await load();
}

function subSheet(b, refresh) {
    const again = async () => { const d = await refresh(); const nb = d?.groups.find((x) => x.id === b.id); if (nb) subSheet(nb, refresh); else closeSheet(); };
    openSheet({
        title: b.company, sub: [b.owner_name, b.owner_email].filter(Boolean).join(' · '),
        chips: [subChip(b), b.paid ? chip('paid') : null, b.paused ? chip('paused', 'Paused') : null, b.offers ? h('span', { class: 'chip paid', text: `${b.offers} offer` }) : null],
        body: [
            kv([['Valid till', h('span', {}, [h('strong', { text: day(iso(b.until)) }), validBadge(b.until)])],
                ['First rig ends', b.rigs.length > 1 && b.next < b.until ? day(iso(b.next)) : null],
                ['Rigs', `${b.rigs.length}${b.ended_rigs ? ` · ${b.ended_rigs} ended` : ''}`], ['Joined', day(b.created_at)],
                ['Owner', b.owner_name || '—'], ['Mobile', b.owner_phone ? phoneLinks(b.owner_phone) : 'Not given'], ['Email', b.owner_email, true]]),
            sheetSection('Whole business (every rig)', validityActions({ company: b.id, rig: null, name: b.company, until: b.until, phone: b.owner_phone, reminder: bizReminder(b), reload: again }),
                b.status === 'expired' ? 'Expired: the app takes no new bills or entries and locks reports, P&L, workers, stock, expenses and agents. Add days to open it again.' : null),
            sheetSection('Each rig', b.rigs.map((g) => h('div', { class: 'rig-card' }, [
                h('div', { class: 'rig-card-head' }, [h('strong', { text: `${g.name} · ${g.bill_prefix}` }), chip(g.state), validBadge(validOf(g), true)]),
                h('small', { class: 'muted', text: `Free until ${day(g.trial_ends_at)}${g.paid_until ? ` · paid until ${day(g.paid_until)}` : ''}` }),
                validityActions({ company: b.id, rig: g.id, name: `${b.company} · ${g.name}`, until: validOf(g), reload: again, compact: true, noOpen: true })
            ])))
        ]
    });
}
function rigSheet(g, refresh) {
    const again = async () => { const d = await refresh(); const ng = d?.rigs.find((x) => x.id === g.id); if (ng) rigSheet(ng, refresh); else closeSheet(); };
    openSheet({
        title: g.company, sub: `${g.name} · bills ${g.bill_prefix}`,
        chips: [chip(g.state), g.paused ? chip('paused', 'Paused') : null, Number(g.offers) ? h('span', { class: 'chip paid', text: `${g.offers} offer` }) : null],
        body: [
            kv([['Valid till', h('span', {}, [h('strong', { text: day(iso(validOf(g))) }), g.archived_at ? null : validBadge(validOf(g))])],
                ['Free until', day(g.trial_ends_at)], ['Paid until', g.paid_until ? day(g.paid_until) : 'Not paid'], ['Archived', g.archived_at ? day(g.archived_at) : null],
                ['Rig added', day(g.created_at)], ['Owner', g.owner_name || '—'], ['Mobile', g.owner_phone ? phoneLinks(g.owner_phone) : 'Not given'], ['Email', g.owner_email, true]]),
            g.archived_at ? h('p', { class: 'note', text: 'Archived rig: nothing to change.' })
                : sheetSection('Control', validityActions({ company: g.company_id, rig: g.id, name: `${g.company} · ${g.name}`, until: validOf(g), phone: g.owner_phone, reminder: reminderText(g), reload: again }))
        ]
    });
}
function bizList(reload) {
    return listView({
        key: 'subs',
        filters: [
            ['all', 'All', () => true],
            ['active', 'Active', (b) => b.status === 'active'],
            ['soon7', 'Ending in 7 days', (b) => b.status === 'soon7'],
            ['soon30', 'Ending in 30 days', (b) => b.status === 'soon7' || b.status === 'soon30'],
            ['expired', 'Expired', (b) => b.status === 'expired'],
            ['partly', 'A rig ended', (b) => b.status !== 'expired' && b.ended_rigs > 0],
            ['paid', 'Paid', (b) => b.paid],
            ['offers', 'Has a discount offer', (b) => b.offers > 0],
            ['paused', 'Paused', (b) => b.paused]
        ],
        sorts: [
            ['until', 'Ending soonest', (a, b) => a.until - b.until],
            ['company', 'Business A–Z', byText((b) => b.company)],
            ['rigs', 'Most rigs', (a, b) => b.rigs.length - a.rigs.length],
            ['created', 'Newest', byTime((b) => b.created_at)]
        ],
        summary: (rows, all) => `${num(rows.length)} of ${num(all.length)} businesses · ${num(all.filter((b) => b.status === 'expired').length)} expired · ${num(all.filter((b) => b.status === 'soon7' || b.status === 'soon30').length)} ending in 30 days`,
        item: (b) => rowItem({ name: b.company, title: b.company, sub: [b.owner_name || b.owner_email, b.owner_phone].filter(Boolean).join(' · ') || 'no owner',
            meta: `${b.rigs.length} rig${b.rigs.length === 1 ? '' : 's'} · valid till ${day(iso(b.until))}${b.rigs.length > 1 && b.next < b.until ? ` · first rig ends ${day(iso(b.next))}` : ''}`,
            side: [b.paused ? chip('paused', 'Paused') : subChip(b), validBadge(b.until, true)], onOpen: () => subSheet(b, reload) }),
        csv: { name: 'subscriptions', head: ['Business', 'Owner', 'Email', 'Mobile', 'Rigs', 'Status', 'Valid till', 'Days left', 'First rig ends', 'Paid', 'Paused'],
            line: (b) => [b.company, b.owner_name, b.owner_email, b.owner_phone, b.rigs.length, SUB_LABEL[b.status], ymd(new Date(b.until).toISOString()), daysLeft(b.until),
                ymd(new Date(b.next).toISOString()), b.paid ? 'yes' : '', b.paused ? 'yes' : ''] }
    });
}

function rigList(reload) {
    return listView({
        key: 'validity',
        filters: [
            ['all', 'All rigs', (g) => !g.archived_at],
            ['ending7', 'Ending in 7 days', (g) => !g.archived_at && daysLeft(validOf(g)) >= 0 && daysLeft(validOf(g)) <= 7],
            ['ending30', 'Ending in 30 days', (g) => !g.archived_at && daysLeft(validOf(g)) >= 0 && daysLeft(validOf(g)) <= 30],
            ['ended', 'Ended', (g) => g.state === 'ended'],
            ['paid', 'Paid', (g) => g.state === 'paid'],
            ['free', 'Free / trial', (g) => g.state === 'free'],
            ['offers', 'Has a discount offer', (g) => Number(g.offers) > 0],
            ['paused', 'Paused business', (g) => g.paused],
            ['archived', 'Archived', (g) => !!g.archived_at]
        ],
        sorts: [
            ['valid', 'Ending soonest', (a, b) => validOf(a) - validOf(b)],
            ['state', 'State', (a, b) => STATE_ORDER[a.state] - STATE_ORDER[b.state] || validOf(a) - validOf(b)],
            ['company', 'Business A–Z', byText((g) => g.company)],
            ['created', 'Newest rig', byTime((g) => g.created_at)]
        ],
        summary: (rows, all) => {
            const live = all.filter((g) => !g.archived_at);
            const soon = live.filter((g) => { const d = daysLeft(validOf(g)); return d >= 0 && d <= 30; }).length;
            return `${num(rows.length)} shown · ${num(soon)} ending in 30 days · ${num(live.filter((g) => g.state === 'ended').length)} ended · ${num(live.filter((g) => g.state === 'paid').length)} paid`;
        },
        item: (g) => rowItem({ name: g.company, title: g.company, sub: `${g.name} · ${g.bill_prefix} · ${g.owner_name || g.owner_email || 'no owner'}`,
            meta: g.archived_at ? `archived ${day(g.archived_at)}` : `free until ${day(g.trial_ends_at)}${g.paid_until ? ` · paid until ${day(g.paid_until)}` : ''}`,
            side: [chip(g.state), g.archived_at ? null : validBadge(validOf(g), true)], onOpen: () => rigSheet(g, reload) }),
        csv: { name: 'validity', head: ['Business', 'Rig', 'Prefix', 'Owner', 'Email', 'Mobile', 'State', 'Free until', 'Paid until', 'Valid till', 'Days left'],
            line: (g) => [g.company, g.name, g.bill_prefix, g.owner_name, g.owner_email, g.owner_phone, g.state, ymd(g.trial_ends_at), ymd(g.paid_until),
                ymd(new Date(validOf(g)).toISOString()), daysLeft(validOf(g))] }
    });
}

/* ---------- coupons ---------- */
const couponRules = (c) => [c.for_company ? `only ${c.for_company_name || 'one business'}` : null,
    c.per_business > 1 ? `${c.per_business}× per business` : 'once per business', c.new_only_days ? `new (≤${c.new_only_days}d)` : null,
    c.min_rigs > 1 ? `${c.min_rigs}+ rigs` : null, c.starts_at ? `from ${day(c.starts_at)}` : null, c.ends_at ? `till ${day(c.ends_at)}` : null].filter(Boolean).join(' · ');
const offerText = (c) => {
    const main = c.kind === 'days' ? `${num(c.value)} free days` : c.kind === 'percent' ? `${Number(c.value)}% off` : `${inr(c.value)} off`;
    return c.kind !== 'days' && Number(c.bonus_days) > 0 ? `${main} + ${num(c.bonus_days)} free days` : main;
};
function couponState(c) {
    if (!c.active) return ['archived', 'Off'];
    if (c.ends_at && ms(c.ends_at) < Date.now()) return ['ended', 'Expired'];
    if (c.starts_at && ms(c.starts_at) > Date.now()) return ['paid', 'Scheduled'];
    if (c.max_uses && Number(c.uses) >= Number(c.max_uses)) return ['ended', 'Used up'];
    return ['free', 'Live'];
}
const randomCode = (prefix = 'DRILL') => prefix + Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => '23456789ABCDEFGHJKMNPQRSTUVWXYZ'[b % 31]).join('');
// Every field is label → control → one hint line (always there, empty or not), so a row of fields lines up.
const field = (label, input, hint) => h('label', { class: 'fld' }, [h('span', { text: label }), input,
    hint && typeof hint !== 'string' ? hint : h('small', { text: hint || ' ' })]);
const dateIn = (v) => h('input', { type: 'date', value: v ? ymd(v) : '' });

// Pick one business by name or email (for a coupon only that business can use).
function businessPicker(initialId, initialName, onChange) {
    let picked = initialId ? { id: initialId, name: initialName || 'Business' } : null;
    const input = h('input', { type: 'search', placeholder: 'Search business name or email', 'aria-label': 'Search business', autocomplete: 'off' });
    const list = h('div', { class: 'bp-list', role: 'listbox', hidden: true });
    const chosen = h('div', { class: 'bp-chosen', hidden: true });
    const paint = () => {
        chosen.hidden = !picked; input.hidden = !!picked; list.hidden = true;
        chosen.title = picked?.email || '';
        chosen.replaceChildren(...(picked ? [h('strong', { text: picked.name }),
            h('button', { type: 'button', class: 'btn sm', text: 'Change', onclick: () => { picked = null; onChange(null); paint(); input.value = ''; input.focus(); } })] : []));
    };
    let timer; let seq = 0;
    input.addEventListener('input', () => {
        clearTimeout(timer);
        const q = input.value.trim();
        if (q.length < 2) { list.hidden = true; return; }
        timer = setTimeout(async () => {
            const mine = ++seq;
            try {
                const r = await cachedRpc('drillrig_admin_companies', { p_search: q, p_limit: 8, p_offset: 0 });
                if (mine !== seq) return;
                list.replaceChildren(...(r.rows.length ? r.rows.map((c) => h('button', { type: 'button', role: 'option', class: 'bp-opt', onclick: () => { picked = { id: c.id, name: c.name, email: c.owner_email }; onChange(picked); paint(); } },
                    [h('strong', { text: c.name || 'No name' }), h('small', { text: c.owner_email || '' })])) : [h('div', { class: 'bp-none', text: 'No business found' })]));
                list.hidden = false;
            } catch (e) { list.replaceChildren(h('div', { class: 'bp-none', text: e.message })); list.hidden = false; }
        }, 250);
    });
    paint();
    return { el: h('div', { class: 'bp' }, [input, chosen, list]), get: () => picked };
}

function couponForm(existing, onSaved, onCancel) {
    const c = existing || { kind: 'days', value: 30, per_business: 1, min_rigs: 1, active: true };
    let kind = c.kind;
    let who = c.for_company ? 'one' : 'all';
    let forBiz = c.for_company ? { id: c.for_company, name: c.for_company_name } : null;
    const numIn = (attrs) => h('input', { type: 'number', inputmode: 'numeric', ...attrs });
    const code = h('input', { type: 'text', value: c.code || '', placeholder: 'FREE30', maxlength: 20, class: 'code-in', autocapitalize: 'characters', spellcheck: 'false', required: true, 'aria-label': 'Coupon code' });
    const value = numIn({ min: 1, value: c.value ?? '', required: true, 'aria-label': 'Amount' });
    const bonus = numIn({ min: 1, max: 3650, value: c.bonus_days ?? '', placeholder: 'None', 'aria-label': 'Extra free days' });
    const pre = h('span', { class: 'affix pre' });
    const suf = h('span', { class: 'affix suf' });
    const maxUses = numIn({ min: 1, value: c.max_uses ?? '', placeholder: 'No limit', 'aria-label': 'Total uses' });
    const perBiz = numIn({ min: 1, max: 100, value: c.per_business ?? 1, 'aria-label': 'Times per business' });
    const newOnly = numIn({ min: 1, max: 3650, value: c.new_only_days ?? '', placeholder: 'Everyone', 'aria-label': 'New businesses only' });
    const minRigs = numIn({ min: 1, max: 100, value: c.min_rigs ?? 1, 'aria-label': 'Minimum rigs' });
    const starts = dateIn(c.starts_at);
    starts.setAttribute('aria-label', 'Starts');
    // Every coupon needs an end date (0023). New ones start at 30 days from today.
    const ends = dateIn(c.ends_at || new Date(Date.now() + 30 * DAY_MS).toISOString());
    ends.setAttribute('aria-label', 'Ends');
    ends.required = true;
    ends.min = ymd(new Date().toISOString());
    const note = h('input', { type: 'text', value: c.note || '', maxlength: 200, placeholder: 'Who is it for? Only you see this', 'aria-label': 'Note' });
    const active = h('input', { type: 'checkbox', checked: c.active !== false });
    const err = h('p', { class: 'form-err', hidden: true });
    const kindHint = h('small');
    const summary = h('div', { class: 'cf-summary', role: 'status' });
    const group = (input, before, after) => h('div', { class: 'in-group' }, [before, input, after]);
    const picker = businessPicker(c.for_company, c.for_company_name, (b) => { forBiz = b; paint(); });
    const bonusFld = field('+ Extra free days', group(bonus, null, h('span', { class: 'affix suf', text: 'days' })), 'Also added to every rig');
    const pickerFld = field('Which business', picker.el, 'Only this business can use the code');
    const anyoneFlds = [];
    const wide = (f) => { f.classList.add('cf-wide'); return f; };

    const paint = () => {
        pre.textContent = kind === 'flat' ? '₹' : '';
        pre.hidden = kind !== 'flat';
        suf.textContent = kind === 'days' ? 'days' : kind === 'percent' ? '%' : 'off';
        value.max = kind === 'percent' ? 100 : kind === 'days' ? 3650 : 1000000;
        kindHint.textContent = kind === 'days' ? 'Added to every rig at once' : 'Given by you at the next renewal';
        bonusFld.hidden = kind === 'days';
        pickerFld.hidden = who !== 'one';
        for (const f of anyoneFlds) f.hidden = who === 'one';
        const v = Number(value.value) || 0;
        const b = kind !== 'days' ? Number(bonus.value) || 0 : 0;
        const gives = (kind === 'days' ? `${num(v)} free days` : kind === 'percent' ? `${v}% off` : `${inr(v)} off`) + (b ? ` + ${num(b)} free days` : '');
        const rules = [who === 'one' ? `only ${forBiz?.name || '(pick a business)'}` : null,
            Number(perBiz.value) > 1 ? `${perBiz.value}× per business` : 'once per business',
            who === 'all' ? (maxUses.value ? `${num(maxUses.value)} uses in all` : 'no total limit') : null,
            who === 'all' && newOnly.value ? `new businesses (≤${newOnly.value} days)` : null, Number(minRigs.value) > 1 ? `${minRigs.value}+ rigs` : null,
            starts.value ? `from ${day(`${starts.value}T00:00:00+05:30`)}` : null, ends.value ? `till ${day(endOfDayIst(ends.value))}` : 'no end date yet'].filter(Boolean);
        summary.replaceChildren(h('strong', { class: 'code', text: (code.value || 'CODE').toUpperCase().replace(/[^A-Z0-9]/g, '') || 'CODE' }),
            h('span', { text: ` · ${gives} · ${rules.join(' · ')}` }));
    };
    const kindSeg = segmented([['days', 'Free days'], ['percent', '% off'], ['flat', '₹ off']], kind, (k) => { kind = k; paint(); });
    kindSeg.classList.add('seg-full');
    const whoSeg = segmented([['all', 'Everyone'], ['one', 'One business']], who, (k) => { who = k; paint(); });
    whoSeg.classList.add('seg-full');
    for (const el of [code, value, bonus, maxUses, perBiz, newOnly, minRigs, starts, ends]) el.addEventListener('input', paint);
    code.addEventListener('input', () => { const p = code.selectionStart; code.value = code.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); code.setSelectionRange?.(p, p); });

    // End date in one tap.
    const setEnd = (d) => { ends.value = ymd(d.toISOString()); paint(); };
    const endPresets = h('div', { class: 'cf-presets' }, [
        ['30 days', () => setEnd(new Date(Date.now() + 30 * DAY_MS))],
        ['90 days', () => setEnd(new Date(Date.now() + 90 * DAY_MS))],
        ['31 Mar 2027', () => setEnd(new Date('2027-03-31T12:00:00+05:30'))]
    ].map(([t, fn]) => h('button', { type: 'button', class: 'chip-btn', text: t, onclick: fn })));

    const totalFld = field('Total uses', maxUses, 'Blank = no limit');
    const newFld = field('New businesses only', group(newOnly, null, h('span', { class: 'affix suf', text: 'days old' })), 'Blank = everyone');
    anyoneFlds.push(totalFld, newFld);
    paint();

    const save = h('button', { type: 'submit', class: 'btn primary', text: existing ? 'Save changes' : 'Create coupon' });
    const section = (title, kids) => h('fieldset', { class: 'cf-sec' }, [h('legend', { text: title }), h('div', { class: 'cf-grid' }, kids)]);
    return h('form', { class: 'coupon-form', onsubmit: async (e) => {
        e.preventDefault();
        err.hidden = true;
        const fail = (t) => { err.textContent = t; err.hidden = false; };
        if (!ends.value) return fail('Pick the last day this coupon works.');
        if (who === 'one' && !forBiz) return fail('Pick the business this coupon is for.');
        save.disabled = true;
        try {
            const saved = await write('drillrig_admin_save_coupon', { p: {
                id: existing?.id || null, code: code.value, kind, value: Number(value.value),
                bonus_days: kind !== 'days' && bonus.value ? Number(bonus.value) : null, for_company: who === 'one' ? forBiz.id : null,
                max_uses: who === 'all' ? (maxUses.value || null) : null, per_business: perBiz.value || 1,
                new_only_days: who === 'all' ? (newOnly.value || null) : null, min_rigs: minRigs.value || 1,
                starts_at: starts.value ? `${starts.value}T00:00:00+05:30` : null, ends_at: ends.value ? endOfDayIst(ends.value) : null,
                active: active.checked, note: note.value } });
            toast(`${existing ? 'Saved' : 'Created'} ${saved.code}`);
            onSaved(saved);
        } catch (ex) { fail(/bonus_days|for_company/.test(ex.message) ? 'Run supabase/drillrig/0025_coupon_for_one_business_and_bonus_days.sql first.' : ex.message); } finally { save.disabled = false; }
    } }, [
        section('Offer', [
            field('Code', h('div', { class: 'in-row' }, [code, h('button', { type: 'button', class: 'btn icon-btn', text: 'New', title: 'Make a random code', 'aria-label': 'Make a random code', onclick: () => { code.value = randomCode(); paint(); } })]), 'Letters and numbers, 3–20'),
            field('What it gives', kindSeg, kindHint),
            field('Amount', group(value, pre, suf)),
            bonusFld
        ]),
        section('Who can use it', [
            wide(field('For', whoSeg)),
            wide(pickerFld),
            field('Times per business', group(perBiz, null, h('span', { class: 'affix suf', text: 'times' })), '1 = one time, per person too'),
            totalFld,
            newFld,
            field('Minimum rigs', minRigs)
        ]),
        section('When', [
            field('Starts', starts, 'Blank = today'),
            field('Ends (required)', ends, endPresets),
            field('Note', note)
        ]),
        summary,
        err,
        h('div', { class: 'cf-actions' }, [
            h('label', { class: 'check' }, [active, h('span', { text: 'Live — people can use it' })]),
            h('span', { class: 'cf-spacer' }),
            onCancel ? h('button', { type: 'button', class: 'btn', text: 'Cancel', onclick: onCancel }) : null, save])
    ]);
}

function sureButton(label, onSure, cls = 'btn sm bad') {
    const b = h('button', { type: 'button', class: cls, text: label });
    b.addEventListener('click', () => {
        if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'Sure?'; setTimeout(() => { b.dataset.sure = ''; b.textContent = label; }, 3000); return; }
        onSure();
    });
    return b;
}

async function coupons() {
    const formBox = h('div');
    const view = listView({
        key: 'coupons',
        filters: [
            ['all', 'All', () => true],
            ['live', 'Live', (c) => couponState(c)[1] === 'Live'],
            ['days', 'Free days', (c) => c.kind === 'days'],
            ['discount', 'Discounts', (c) => c.kind !== 'days'],
            ['open', 'Offers to give', (c) => Number(c.open_offers) > 0],
            ['done', 'Expired / used up / off', (c) => !['Live', 'Scheduled'].includes(couponState(c)[1])]
        ],
        sorts: [
            ['created', 'Newest', byTime((c) => c.created_at)],
            ['uses', 'Most used', byNum((c) => c.uses)],
            ['code', 'Code A–Z', byText((c) => c.code)]
        ],
        summary: (rows, all) => `${num(rows.length)} of ${num(all.length)} coupons · used ${num(all.reduce((s, c) => s + Number(c.uses || 0), 0))} times · ${num(all.reduce((s, c) => s + Number(c.days_given || 0), 0))} free days given`,
        item: (c) => {
            const [st, label] = couponState(c);
            return rowItem({ mono: 'percent', title: c.code, sub: `${offerText(c)}${c.note ? ` · ${c.note}` : ''}`, meta: couponRules(c),
                side: [chip(st, label), Number(c.open_offers) ? h('span', { class: 'chip paid', text: `${c.open_offers} to give` }) : null,
                    h('small', { class: 'rw-time', text: `${num(c.uses)}${c.max_uses ? ` / ${num(c.max_uses)}` : ''} used` })],
                onOpen: () => couponSheet(c) });
        },
        csv: { name: 'coupons', head: ['Code', 'Gives', 'Kind', 'Value', 'Used', 'Max uses', 'Per business', 'New only days', 'Min rigs', 'Starts', 'Ends', 'Status', 'Note'],
            line: (c) => [c.code, offerText(c), c.kind, c.value, c.uses, c.max_uses, c.per_business, c.new_only_days, c.min_rigs, ymd(c.starts_at), ymd(c.ends_at), couponState(c)[1], c.note] }
    });
    const newBtn = h('button', { type: 'button', class: 'btn primary', text: '+ New coupon', onclick: () => openForm(null) });
    function couponSheet(c) {
        const [st, label] = couponState(c);
        const share = `Use code ${c.code} in DrillRig (Settings → Team & Rigs → Offers) to get ${offerText(c)}. https://drillrig.in`;
        const toggle = async () => {
            try { await write('drillrig_admin_save_coupon', { p: { ...c, active: !c.active } }); toast(`${c.code} ${c.active ? 'off' : 'on'}`); closeSheet(); load(); } catch (e) { toast(e.message); }
        };
        const remove = async () => {
            try { const r = await write('drillrig_admin_delete_coupon', { p_id: c.id }); toast(r.deleted ? `Deleted ${c.code}` : `${c.code} switched off`); closeSheet(); load(); } catch (e) { toast(e.message); }
        };
        const usesBox = h('div', {}, h('div', { class: 'muted', text: 'Loading…' }));
        openSheet({
            title: c.code, mono: 'percent', sub: offerText(c),
            chips: [chip(st, label), Number(c.open_offers) ? h('span', { class: 'chip paid', text: `${c.open_offers} to give` }) : null],
            body: [
                h('div', { class: 'act-row sh-acts' }, [
                    h('button', { type: 'button', class: 'btn sm', text: 'Copy code', onclick: () => navigator.clipboard?.writeText(c.code).then(() => toast(`Copied ${c.code}`)) }),
                    h('a', { class: 'btn sm wa-btn', href: `https://wa.me/?text=${encodeURIComponent(share)}`, target: '_blank', rel: 'noopener', text: 'Share on WhatsApp' }),
                    h('button', { type: 'button', class: 'btn sm primary', text: 'Edit', onclick: () => { closeSheet(); openForm(c); } }),
                    h('button', { type: 'button', class: 'btn sm', text: c.active ? 'Turn off' : 'Turn on', onclick: toggle }),
                    sureButton(Number(c.uses) ? 'Off for good' : 'Delete', remove)]),
                kv([['Gives', offerText(c)], ['Used', `${num(c.uses)}${c.max_uses ? ` of ${num(c.max_uses)}` : ' (no limit)'}`],
                    ['Per business', `${num(c.per_business)}×`], ['New businesses only', c.new_only_days ? `joined in the last ${num(c.new_only_days)} days` : 'No, everyone'],
                    ['Minimum rigs', num(c.min_rigs)], ['Starts', c.starts_at ? day(c.starts_at) : 'At once'], ['Ends', c.ends_at ? day(c.ends_at) : 'Never'],
                    ['Free days given', Number(c.days_given) ? num(c.days_given) : null], ['Last used', c.last_used ? `${when(c.last_used)} · ${full(c.last_used)}` : null],
                    ['Made', day(c.created_at)], ['Note', c.note, true]]),
                sheetSection('Who used it', usesBox)
            ]
        });
        showUses(c, usesBox).catch((e) => usesBox.replaceChildren(h('div', { class: 'empty', text: e.message })));
    }
    function openForm(c) {
        formBox.replaceChildren(h('div', { class: 'card' }, [h('h2', { text: c ? `Edit ${c.code}` : 'New coupon' }),
            couponForm(c, () => { formBox.replaceChildren(); load().catch((e) => toast(e.message)); }, () => formBox.replaceChildren())]));
        formBox.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    async function showUses(c, box) {
        const rows = await cachedRpc('drillrig_admin_coupon_uses', { p_id: c.id });
        const given = async (u) => {
            try { await write('drillrig_admin_settle_offer', { p_use: u.id, p_given: !u.settled_at }); toast('Saved'); await showUses(c, box); load(); } catch (e) { toast(e.message); }
        };
        box.replaceChildren(rowsOf(rows.map((u) => h('div', { class: 'rw static' }, [
            avatar(u.company),
            h('div', { class: 'rw-main' }, [h('button', { type: 'button', class: 'link', text: u.company, onclick: () => openBusiness(u.company_id) }),
                h('small', { text: `${u.by || '—'} · ${when(u.at)}` }),
                h('small', { class: 'rw-meta', text: u.discount_kind ? (u.discount_kind === 'percent' ? `${Number(u.discount_value)}% off` : `${inr(u.discount_value)} off`) : `${num(u.days)} free days` })]),
            h('div', { class: 'rw-side' }, u.discount_kind ? h('button', { type: 'button', class: `btn sm${u.settled_at ? '' : ' primary'}`, text: u.settled_at ? `Given ${day(u.settled_at)} · undo` : 'Mark given', onclick: () => given(u) }) : null)
        ])), 'Nobody has used it yet'));
    }
    body.replaceChildren(formBox, h('div', { class: 'card' }, [h('div', { class: 'card-head' }, [newBtn]), view.el]));
    async function load() {
        const rows = await cachedRpc('drillrig_admin_coupons');
        view.set(rows);
        if (!rows.length && !formBox.firstChild) openForm(null);
    }
    await load();
}

/* ---------- agents: the brokers each business adds in the app (0022), with the bores booked through them (0028) ---------- */
const ruleText = (r) => {
    if (!r || typeof r !== 'object' || r.type === 'none') return '';
    if (r.type === 'fixed') return Number(r.fixed) ? `₹${num(r.fixed)} per bore` : '';
    const parts = [['drill', 'drilling'], ['casing7', '7" casing'], ['casing10', '10" casing']].filter(([k]) => Number(r[k])).map(([k, l]) => `₹${num(r[k])}/ft ${l}`);
    if (Number(r.extra)) parts.push(`+ ₹${num(r.extra)} extra`);
    return parts.join(' · ');
};
async function agents() {
    let rows;
    try { rows = await cachedRpc('drillrig_admin_agents', { p_company: null }); }
    catch (e) {
        if (!isMissing(e)) throw e;
        body.replaceChildren(h('div', { class: 'card empty' }, [h('strong', { text: 'Agents list not installed on the server yet' }),
            h('p', { class: 'note', text: 'Run supabase/drillrig/0028_admin_agents.sql in the Supabase SQL editor, then tap Refresh.' })]));
        return;
    }
    rows = Array.isArray(rows) ? rows : [];
    function agentSheet(a) {
        const wa = waLink(a.phone);
        openSheet({
            title: a.name || 'Agent', sub: a.company_name,
            body: [
                a.phone ? h('div', { class: 'act-row sh-acts' }, [
                    h('a', { class: 'btn sm', href: `tel:${String(a.phone).replace(/[^\d+]/g, '')}`, text: 'Call' }),
                    wa ? h('a', { class: 'btn sm', href: wa, target: '_blank', rel: 'noopener', text: 'WhatsApp' }) : null]) : null,
                kv([['Business', h('button', { type: 'button', class: 'link', text: a.company_name, onclick: () => openBusiness(a.company_id) })],
                    ['Mobile', a.phone], ['Place', a.place], ['Commission rule', ruleText(a.rule) || '—'],
                    ['Bores booked', num(a.bores)], ['Billed', inr(a.billed)], ['Commission', inr(a.commission)],
                    ['Given to agent', inr(a.given)], ['Still due on bills', inr(a.due)],
                    ['Last bill', a.last_bill ? ymd(a.last_bill) : '—'], ['Added', a.created_at ? ymd(a.created_at) : '—']])
            ]
        });
    }
    const view = listView({
        key: 'agents',
        filters: [['all', 'All', () => true], ['booked', 'Booked bores', (x) => Number(x.bores) > 0], ['none', 'No bores yet', (x) => !Number(x.bores)]],
        sorts: [['billed', 'Most billed ₹', byNum((x) => x.billed)], ['bores', 'Most bores', byNum((x) => x.bores)], ['name', 'Name A–Z', byText((x) => x.name)], ['biz', 'Business A–Z', byText((x) => x.company_name)]],
        item: (x) => rowItem({ name: x.name, title: x.name || 'Agent', sub: x.company_name,
            meta: [x.phone, x.place, `${num(x.bores)} bore${Number(x.bores) === 1 ? '' : 's'}`, Number(x.commission) ? `commission ${inrS(x.commission)}` : ''].filter(Boolean).join(' · '),
            side: [billedTag(x.billed)], onOpen: () => agentSheet(x) }),
        csv: { name: 'agents', head: ['Agent', 'Business', 'Mobile', 'Place', 'Rule', 'Bores', 'Billed ₹', 'Commission ₹', 'Given ₹', 'Due ₹', 'Last bill'],
            line: (x) => [x.name, x.company_name, x.phone, x.place, ruleText(x.rule), x.bores, x.billed, x.commission, x.given, x.due, x.last_bill || ''] }
    });
    const input = h('input', { type: 'search', placeholder: 'Search agent, mobile, place, business', 'aria-label': 'Search agents',
        oninput: () => { const q = input.value.trim().toLowerCase(); view.set(q ? rows.filter((x) => [x.name, x.phone, x.place, x.company_name].join(' ').toLowerCase().includes(q)) : rows); } });
    view.set(rows);
    const sum = (k) => rows.reduce((t, x) => t + Number(x[k] || 0), 0);
    body.replaceChildren(
        h('div', { class: 'tiles' }, [
            statTile('Agents', num(rows.length), `${num(new Set(rows.map((x) => x.company_id)).size)} businesses`, 'handshake', 'green'),
            statTile('Bores booked', num(sum('bores')), 'final bills through an agent', 'drill', 'amber'),
            statTile('Billed', inrS(sum('billed')), `commission ${inrS(sum('commission'))}`, '₹', 'violet')
        ]),
        h('div', { class: 'card' }, [h('div', { class: 'bar' }, [input]), view.el])
    );
}

/* ---------- rigs & vehicles (0032): every rig, its business, dates and vehicles with full details ---------- */
const plural = (n, one, many = `${one}s`) => `${num(n)} ${Number(n) === 1 ? one : many}`;
const typeLabel = (v) => BASE_TYPES.find((t) => t.key === v.type)?.label || v.type_name || v.type || 'Vehicle';
const paperLabel = (k) => PAPER_TYPES.find((t) => t.key === k)?.label || k;
const daysTo = (d) => Math.round((new Date(`${d}T00:00:00+05:30`) - Date.now()) / DAY_MS);
const rigState = (r) => {
    const until = [r.paid_until, r.trial_ends_at].filter(Boolean).map((t) => new Date(t).getTime()).sort((a, b) => b - a)[0];
    if (!until) return { cls: '', text: 'No end date' };
    const d = Math.ceil((until - Date.now()) / DAY_MS);
    return d < 0 ? { cls: 'bad', text: `Ended ${day(until)}` } : { cls: d <= 7 ? 'warn' : 'ok', text: `${r.paid_until ? 'Paid' : 'Trial'} till ${day(until)}` };
};
const papersDue = (v) => (v.papers || []).filter((p) => p.till && daysTo(p.till) <= 15);
function vehicleCard(v) {
    const meter = (m, unit) => (m?.now != null ? `${num(m.now)} ${unit}${m.on ? ` (${day(m.on)})` : ''}` : null);
    const ic = h('span', { class: 'fl-ic', 'aria-hidden': 'true' });
    ic.innerHTML = svg3d(BASE_TYPES.find((t) => t.key === v.type)?.ic || 'cog', 34);
    const svc = v.service?.on ? (v.service.items || []).map((x) => `${x.label || x.key}: every ${num(x.every)} ${x.meter || ''}${x.lastAt != null ? `, last at ${num(x.lastAt)}` : ''}`).join(' · ') : (v.service ? 'Off' : null);
    return h('div', { class: 'fl-veh' }, [
        h('div', { class: 'fl-vhead' }, [ic, h('div', {}, [h('strong', { text: v.number || v.name || typeLabel(v) }), h('small', { text: [typeLabel(v), v.number && v.name ? v.name : ''].filter(Boolean).join(' · ') })])]),
        kv([['Km', meter(v.km, 'km')], ['Hours', meter(v.hrs, 'hrs')],
            ['Papers', (v.papers || []).length ? h('div', { class: 'fl-papers' }, v.papers.map((p) => {
                const d = p.till ? daysTo(p.till) : null;
                return h('span', { class: `chip ${d == null ? '' : d < 0 ? 'bad' : d <= 15 ? 'warn' : 'ok'}`, text: `${paperLabel(p.key)} ${p.till ? day(p.till) : '—'}` });
            })) : null, true],
            ['Service', svc, true], ['Added', v.created_at ? day(v.created_at) : null], ['Last change', v.updated_at ? when(v.updated_at) : null]])
    ]);
}
async function fleet() {
    let rows;
    try { rows = await cachedRpc('drillrig_admin_fleet'); }
    catch (e) {
        if (!isMissing(e) && !/drillrig_admin_fleet/.test(e?.message || '')) throw e;
        body.replaceChildren(h('div', { class: 'card empty' }, [h('strong', { text: 'Rigs & vehicles not installed on the server yet' }),
            h('p', { class: 'note', text: 'Run supabase/drillrig/0032_admin_fleet.sql in the Supabase SQL editor, then tap Refresh.' })]));
        return;
    }
    rows = Array.isArray(rows) ? rows : [];
    const rigSheet = (r) => {
        const st = rigState(r);
        openSheet({ title: r.rig_name || 'Rig', sub: r.company_name, chips: [h('span', { class: `chip ${st.cls}`, text: st.text })],
            body: [
                kv([['Business', h('button', { type: 'button', class: 'link', text: r.company_name, onclick: () => openBusiness(r.company_id) })],
                    ['Vehicles', num(r.vehicle_count)], ['Rig added', day(r.created_at)], ['Trial ends', r.trial_ends_at ? day(r.trial_ends_at) : '—'], ['Paid till', r.paid_until ? day(r.paid_until) : '—']]),
                sheetSection('Vehicles', r.vehicles.length ? r.vehicles.map(vehicleCard) : h('div', { class: 'empty', text: 'No vehicles added yet' }), 'Value and loan stay private to the owner.')
            ] });
    };
    const flat = rows.flatMap((r) => r.vehicles.map((v) => ({ ...v, r })));
    const view = listView({
        key: 'fleet',
        filters: [['all', 'All rigs', () => true], ['veh', 'With vehicles', (x) => x.vehicle_count > 0], ['none', 'No vehicles', (x) => !x.vehicle_count],
            ['papers', 'Papers due', (x) => x.vehicles.some((v) => papersDue(v).length)], ['ended', 'Ended', (x) => rigState(x).cls === 'bad']],
        sorts: [['veh', 'Most vehicles', byNum((x) => x.vehicle_count)], ['new', 'Newest rig', byNum((x) => new Date(x.created_at).getTime())], ['biz', 'Business A–Z', byText((x) => x.company_name)]],
        item: (x) => {
            const st = rigState(x);
            const due = x.vehicles.reduce((t, v) => t + papersDue(v).length, 0);
            return rowItem({ name: x.company_name, title: `${x.rig_name} · ${x.company_name}`,
                sub: x.vehicles.length ? x.vehicles.map((v) => v.number || v.name || typeLabel(v)).join(', ') : 'No vehicles yet',
                meta: [st.text, due ? `${due} paper${due === 1 ? '' : 's'} due` : ''].filter(Boolean).join(' · '),
                side: [h('span', { class: `chip ${x.vehicle_count ? 'free' : ''}`, text: plural(x.vehicle_count, 'vehicle') })], onOpen: () => rigSheet(x) });
        },
        csv: { name: 'vehicles', head: ['Business', 'Rig', 'Type', 'Number', 'Name', 'Km', 'Hours', 'Papers'],
            line: (x) => (x.vehicles.length ? x.vehicles : [{}]).map((v) => [x.company_name, x.rig_name, v.type ? typeLabel(v) : '', v.number || '', v.name || '', v.km?.now ?? '', v.hrs?.now ?? '',
                (v.papers || []).map((p) => `${paperLabel(p.key)} ${p.till || ''}`).join('; ')]) }
    });
    const input = h('input', { type: 'search', placeholder: 'Search rig, business or number', 'aria-label': 'Search rigs',
        oninput: () => { const q = input.value.trim().toLowerCase(); view.set(q ? rows.filter((x) => [x.rig_name, x.company_name, ...x.vehicles.map((v) => `${v.number} ${v.name} ${typeLabel(v)}`)].join(' ').toLowerCase().includes(q)) : rows); } });
    view.set(rows);
    const byType = {};
    for (const v of flat) byType[typeLabel(v)] = (byType[typeLabel(v)] || 0) + 1;
    body.replaceChildren(
        h('div', { class: 'tiles' }, [
            statTile('Rigs registered', num(rows.length), `${plural(new Set(rows.map((x) => x.company_id)).size, 'business', 'businesses')} · ${num(rows.filter((x) => rigState(x).cls !== 'bad').length)} running`, 'drill', 'green'),
            statTile('Vehicles', num(flat.length), Object.entries(byType).map(([k, n]) => `${n} ${k}`).join(' · ') || 'none yet', 'truck', 'amber'),
            statTile('Papers due (15 days)', num(flat.reduce((t, v) => t + papersDue(v).length, 0)), `${plural(rows.filter((x) => x.vehicle_count).length, 'rig')} added vehicles`, 'file-text', 'violet')
        ]),
        h('div', { class: 'card' }, [h('div', { class: 'bar' }, [input]), view.el])
    );
}

/* ---------- Play Store testers (0039): people who said Interested in the app, and the mail they gave ---------- */
const TESTER_STATE = { yes: ['New', 'warn'], added: ['Added', 'paid'], installed: ['Installed', 'ok'], later: ['No answer', ''], no: ['Not interested', ''], none: ['—', ''] };
const PLAY_JOIN = 'https://play.google.com/apps/testing/in.drillrig.app';
const testerHi = (x) => `Hello${x.name ? ` ${String(x.name).split(' ')[0]}` : ''},`;
// Not added yet: only a thank you. Added: the two steps. Not interested: an empty chat.
const testerText = (x) => (x.state === 'no' ? '' : x.state === 'yes' ? `${testerHi(x)} thank you for helping us launch DrillRig on Play Store. We are adding ${x.mail} now and will message you here when it is ready.`
    : `${testerHi(x)} your DrillRig Play Store app is ready.\n1. Open this and tap "Become a tester" (use ${x.mail}): ${PLAY_JOIN}\n2. Then install it from Play Store. All your bills are already there.\nPlease keep it for at least 14 days. Thank you!`);
async function testers() {
    let d;
    try { d = await cachedRpc('drillrig_admin_testers'); }
    catch (e) {
        if (!isMissing(e) && !/drillrig_admin_testers/.test(e?.message || '')) throw e;
        body.replaceChildren(h('div', { class: 'card empty' }, [h('strong', { text: 'Play testers not installed on the server yet' }),
            h('p', { class: 'note', text: 'Run supabase/drillrig/0039_play_testers.sql in the Supabase SQL editor, then tap Refresh.' })]));
        return;
    }
    const rows = d?.rows || [];
    const of = (...s) => rows.filter((x) => s.includes(x.state));
    const fresh = of('yes');
    const partners = of('yes', 'added', 'installed');
    const line = (x) => ({ yes: `Said yes ${when(x.answered_at)}`, added: `Added ${when(x.added_at)} · not opened yet`, installed: `Installed ${day(x.play_first)} · last opened ${when(x.play_last)}`, later: `Saw it ${when(x.shown_at)}`, no: `Said no ${when(x.answered_at)}` }[x.state] || '');
    const sheetOf = (x) => openSheet({ title: x.name || x.login, sub: x.business, chips: [h('span', { class: `chip ${TESTER_STATE[x.state][1]}`, text: TESTER_STATE[x.state][0] })], body: [
        h('div', { class: 'act-row sh-acts' }, [x.mail ? copyBtn(x.mail, 'Copy mail') : null,
            x.phone ? h('a', { class: 'btn sm', href: `tel:${x.phone}`, text: 'Call' }) : null,
            x.phone && partners.includes(x) ? h('a', { class: 'btn sm wa-btn', href: waLink(x.phone, testerText(x)), target: '_blank', rel: 'noopener', text: x.state === 'yes' ? 'WhatsApp' : 'WhatsApp the steps' }) : null]),
        kv([['Play Store mail', x.mail, true], ['DrillRig sign-in', x.login, true], ['Mobile', x.phone || 'Not given'], ['Now', line(x), true]])] });
    const added = h('button', { type: 'button', class: 'btn primary', text: '2. Added', title: 'Tells them on the phone that the app is ready', onclick: async () => {
        added.disabled = true;
        try {
            const r = await write('drillrig_admin_testers_added', { p_users: fresh.map((x) => x.user_id) });
            toast(`${num(r.added)} added · ${num(r.told)} got a phone message`);
            go('testers'); paintTabBadges();
        } catch (e) { added.disabled = false; toast(e.message); }
    } });
    const LISTS = { yes: ['Interested', partners, 'Nobody yet. Each person who taps Interested shows up here with the mobile number.'], no: ['Not interested', of('no'), 'Nobody said no.'], later: ['No answer', of('later', 'none'), 'Everybody answered.'] };
    /** One row: mobile number first, with Call and WhatsApp on the row itself. */
    const row = (x) => rowItem({ name: x.name || x.login, title: x.name || x.login, tag: partners.includes(x) ? h('span', { class: `chip ${TESTER_STATE[x.state][1]}`, text: TESTER_STATE[x.state][0] }) : null,
        sub: [x.phone || 'No mobile', x.business].filter(Boolean).join(' · '), side: x.phone ? contactBtns(x.phone, testerText(x)) : [], onOpen: () => sheetOf(x) });
    // After Google approves production: one tap tells everyone (0041). Not before: until then only listed testers can install.
    const setLive = async (on) => { try { const r = await write('drillrig_admin_play_live', { p_on: on }); toast(on ? `On · ${num(r.told)} got a phone message` : 'Off'); go('testers'); } catch (e) { toast(e.message); } };
    const people = plural(Number(d?.store_people || 0), 'person', 'people');
    const launch = d?.store_people === undefined ? '' : h('div', { class: 'card', id: 'launchCard' }, [
        h('div', { class: 'add-head' }, [slot3d('', 'play-store', 36), h('div', {}, [h('strong', { text: d.live_at ? 'Everyone is being told' : 'When Google approves the app' }),
            h('small', { text: d.live_at ? `On since ${day(d.live_at)}. ${people} on Android did not install yet: each sees "DrillRig is on Play Store" once.`
                : `Then tap this. ${people} on Android see "DrillRig is on Play Store" once${d.told_at ? '' : `, and ${num(d.store_phones)} of them get a phone message`}. Not before: Play Store shows "not available" until then.` })])]),
        h('div', { class: 'act-row launch-act' }, [d.live_at ? sureButton('Stop telling people', () => setLive(false)) : sureButton('It is on Play Store: tell everyone', () => setLive(true), 'btn primary')])]);
    const slot = h('div', { class: 'card', id: 'testerList' });
    const pick = (k) => { rememberView('testers', { list: k }); slot.replaceChildren(rowsOf(LISTS[k][1].map(row), LISTS[k][2])); };
    const first = LISTS[viewPrefs.testers?.list] ? viewPrefs.testers.list : 'yes';
    body.replaceChildren(
        h('p', { class: 'pg-note', text: `${num(rows.length)} asked · ${num(partners.length)} interested · ${num(of('installed').length)} installed · ${num(d?.waiting_to_see)} more will see it when they open the app` }),
        fresh.length ? h('div', { class: 'card' }, [h('div', { class: 'add-head' }, [slot3d('', 'mail', 36), h('div', {}, [h('strong', { text: `${plural(fresh.length, 'new mail')} to add` }), h('small', { text: 'Copy, paste into the tester list "Mani Test" in Play Console, save there, then tap 2.' })])]),
            h('p', { class: 'mails' }, fresh.map((x) => h('code', { text: x.mail }))),
            h('div', { class: 'two-btn' }, [copyBtn(fresh.map((x) => x.mail).join(', '), `1. Copy ${plural(fresh.length, 'mail')}`), added])]) : '',
        segmented(Object.entries(LISTS).map(([k, [label, list]]) => [k, `${label} ${num(list.length)}`]), first, pick, 'big'), slot, launch,
        rows.length ? h('button', { type: 'button', class: 'btn', text: 'Download everyone (CSV)', onclick: () => saveCsv('play-testers', ['Name', 'Play Store mail', 'Sign-in', 'Mobile', 'Business', 'State'], rows.map((x) => [x.name || '', x.mail || '', x.login, x.phone || '', x.business || '', TESTER_STATE[x.state][0]])) }) : ''
    );
    pick(first);
}

/* ---------- payments (0033): owners paid by UPI and sent the UTR; check it in the UPI app, then Confirm ---------- */
let payStatus = 'pending';
async function payments() {
    let rows;
    try { rows = await cachedRpc('drillrig_admin_payments', { p_status: payStatus }); }
    catch (e) {
        if (!isMissing(e) && !/drillrig_admin_payments/.test(e?.message || '')) throw e;
        body.replaceChildren(h('div', { class: 'card empty' }, [h('strong', { text: 'Payments not installed on the server yet' }),
            h('p', { class: 'note', text: 'Run supabase/drillrig/0033_payments.sql in the Supabase SQL editor, then tap Refresh.' })]));
        return;
    }
    rows = Array.isArray(rows) ? rows : [];
    const decide = async (p, ok) => {
        try {
            const r = await write('drillrig_admin_confirm_payment', { p_id: p.id, p_ok: ok, p_note: ok ? 'UTR checked' : 'UTR not found' });
            toast(ok ? `Confirmed · ${r.rigs} rig${r.rigs === 1 ? '' : 's'} paid ${p.months} month${p.months === 1 ? '' : 's'}` : 'Marked not found');
            paintTabBadges(); go('payments');
        } catch (e) { toast(e.message); }
    };
    const chips = h('div', { class: 'fchips', role: 'group', 'aria-label': 'Filter' }, [['pending', 'To check'], ['confirmed', 'Confirmed'], ['rejected', 'Not found']].map(([k, label]) =>
        h('button', { type: 'button', class: `fchip${k === payStatus ? ' on' : ''}`, text: label, onclick: () => { payStatus = k; go('payments'); } })));
    const item = (p) => h('div', { class: 'pay-row' }, [
        h('div', { class: 'pay-top' }, [h('strong', { text: inr(p.amount) }), h('span', { class: `chip ${p.status === 'confirmed' ? 'ok' : p.status === 'rejected' ? 'bad' : 'warn'}`, text: p.status === 'pending' ? 'To check' : p.status === 'confirmed' ? 'Confirmed' : 'Not found' })]),
        kv([['Business', h('button', { type: 'button', class: 'link', text: p.company_name, onclick: () => openBusiness(p.company_id) })],
            ['UTR', h('span', { class: 'pay-utr' }, [h('strong', { text: p.utr }), copyBtn(p.utr)])],
            ['Rigs', (p.rigs || []).map((g) => `${g.name}${g.paid_until ? ` (paid till ${day(g.paid_until)})` : ''}`).join(', ')],
            ['Months', num(p.months)], ['Sent by', p.by_email], ['Sent', when(p.created_at)], ['Decided', p.decided_at ? when(p.decided_at) : null], ['Note', p.note]]),
        p.status === 'pending' ? h('div', { class: 'act-row' }, [
            h('button', { type: 'button', class: 'btn primary', text: `Confirm · add ${p.months} month${p.months === 1 ? '' : 's'}`, onclick: () => decide(p, true) }),
            sureButton('Not found', () => decide(p, false))]) : null
    ]);
    body.replaceChildren(h('div', { class: 'card' }, [
        h('p', { class: 'note', text: `Owners pay ${'8300030123@ybl'} and send the 12-digit UTR. Find the UTR in your UPI app, check the amount, then Confirm: each rig gets the months after its free / paid time.` }),
        chips,
        rows.length ? h('div', { class: 'pay-list' }, rows.map(item)) : h('div', { class: 'empty', text: payStatus === 'pending' ? 'Nothing to check' : 'None yet' })
    ]));
}

/* ---------- referrals ---------- */
async function referrals() {
    const r = await cachedRpc('drillrig_admin_referrals');
    const s = r.settings || {};
    const numIn = (v, min, max) => h('input', { type: 'number', min, max, value: v });
    const on = h('input', { type: 'checkbox', checked: !!s.referrals_on });
    const inputs = { referrer_days: numIn(s.referrer_days, 0, 365), referee_days: numIn(s.referee_days, 0, 365), min_bills: numIn(s.min_bills, 0, 1000),
        new_business_days: numIn(s.new_business_days, 1, 365), max_rewards: numIn(s.max_rewards, 0, 1000) };
    const settings = h('form', { class: 'card', onsubmit: async (e) => {
        e.preventDefault();
        try {
            await write('drillrig_admin_reward_settings', { p: { referrals_on: on.checked, ...Object.fromEntries(Object.entries(inputs).map(([k, i]) => [k, Number(i.value)])) } });
            toast('Referral rules saved');
            go('referrals');
        } catch (ex) { toast(ex.message); }
    } }, [
        h('div', { class: 'card-head' }, [h('h2', { text: 'Referral rules' }), h('label', { class: 'check' }, [on, h('span', { text: 'Referrals on' })])]),
        h('div', { class: 'form-grid' }, [
            field('Referrer gets (days)', inputs.referrer_days, 'Added to every rig of the business that shared the code'),
            field('New business gets (days)', inputs.referee_days, 'Added at once when they enter the code (0 = nothing)'),
            field('Referrer is rewarded after', inputs.min_bills, 'bills made by the new business'),
            field('Code can be entered within', inputs.new_business_days, 'days of the new business joining'),
            field('Max rewards per referrer', inputs.max_rewards)
        ]),
        h('div', { class: 'bar' }, [h('button', { type: 'submit', class: 'btn primary', text: 'Save rules' }),
            h('span', { class: 'note', text: 'Each business finds its code in Settings → Team & Rigs → Offers. Link: drillrig.in/?ref=CODE' })])
    ]);
    const rows = r.rows || [];
    const refChip = (x) => chip(x.status === 'rewarded' ? 'free' : x.status === 'pending' ? 'paid' : 'ended', x.status === 'rewarded' ? `Rewarded +${x.referrer_days}d` : x.status === 'pending' ? 'Waiting' : 'Rejected');
    function refSheet(x) {
        const decide = async (approve) => { try { await write('drillrig_admin_referral_decide', { p_id: x.id, p_approve: approve }); toast(approve ? 'Approved' : 'Rejected'); closeSheet(); go('referrals'); } catch (e) { toast(e.message); } };
        openSheet({
            title: x.referred, sub: `referred by ${x.referrer}`, chips: [refChip(x)],
            body: [
                x.status === 'pending' ? h('div', { class: 'act-row sh-acts' }, [
                    h('button', { type: 'button', class: 'btn sm primary', text: 'Approve now', onclick: () => decide(true) }), sureButton('Reject', () => decide(false))]) : null,
                kv([['New business', h('button', { type: 'button', class: 'link', text: x.referred, onclick: () => openBusiness(x.referred_id) })],
                    ['Referred by', h('button', { type: 'button', class: 'link', text: x.referrer, onclick: () => openBusiness(x.referrer_id) })],
                    ['When', `${when(x.at)} · ${full(x.at)}`, true], ['Bills made', `${num(x.referred_bills)}${x.status === 'pending' ? ` of ${num(s.min_bills)} needed` : ''}`],
                    ['Referrer got', Number(x.referrer_days) ? `${num(x.referrer_days)} days` : '—'], ['New business got', Number(x.referee_days) ? `${num(x.referee_days)} days` : '—'],
                    ['Note', x.note, true]])
            ]
        });
    }
    const view = listView({
        key: 'referrals',
        filters: [['all', 'All', () => true], ['pending', 'Waiting', (x) => x.status === 'pending'], ['rewarded', 'Rewarded', (x) => x.status === 'rewarded'], ['rejected', 'Rejected', (x) => x.status === 'rejected']],
        sorts: [['at', 'Newest', byTime((x) => x.at)], ['bills', 'Most bills', byNum((x) => x.referred_bills)], ['referrer', 'Referrer A–Z', byText((x) => x.referrer)]],
        item: (x) => rowItem({ name: x.referred, title: x.referred, sub: `referred by ${x.referrer}`,
            meta: `${num(x.referred_bills)}${x.status === 'pending' ? ` of ${num(s.min_bills)}` : ''} bills${x.note ? ` · ${x.note}` : ''}`,
            side: [refChip(x), timeTag(x.at)], onOpen: () => refSheet(x) }),
        csv: { name: 'referrals', head: ['New business', 'Referred by', 'When', 'Bills', 'Status', 'Referrer days', 'New business days'],
            line: (x) => [x.referred, x.referrer, ymd(x.at), x.referred_bills, x.status, x.referrer_days, x.referee_days] }
    });
    view.set(rows);
    const top = r.top || [];
    body.replaceChildren(
        h('div', { class: 'tiles' }, [
            statTile('Referrals', num(rows.length), null, 'gift', 'green'),
            statTile('Waiting', num(rows.filter((x) => x.status === 'pending').length), `until ${num(s.min_bills)} bills`, 'clock', 'amber'),
            statTile('Rewarded', num(rows.filter((x) => x.status === 'rewarded').length), `${num(rows.reduce((t, x) => t + Number(x.referrer_days || 0), 0))} days given`, 'gift', 'violet')
        ]),
        settings,
        h('div', { class: 'card' }, [view.el]),
        top.length ? h('div', { class: 'card' }, [h('h2', { text: 'Top referrers' }), rowsOf(top.map((t) => rowItem({ name: t.name, title: t.name,
            sub: `${num(t.count)} referred · ${num(t.rewarded)} rewarded`, side: [h('small', { class: 'rw-time', text: `${num(t.days)} days earned` })], onOpen: () => openBusiness(t.id) })))]) : ''
    );
}

/* ---------- admin log ---------- */
async function log() {
    const rows = await cachedRpc('drillrig_admin_log', { p_limit: 200 }, 15e3);
    const label = { view_business: 'Opened', set_rig_dates: 'Changed rig dates', pause: 'Paused', resume: 'Resumed', export: 'Exported data', delete_business: 'Deleted',
        view_report: 'Viewed report', view_bills: 'Viewed bills', view_bill: 'Opened a bill', view_customers: 'Viewed customers',
        extend: 'Changed validity', set_valid: 'Set valid-till date', end_now: 'Ended subscription now', save_coupon: 'Saved coupon', delete_coupon: 'Deleted coupon', play_live_on: 'Told everyone: on Play Store', play_live_off: 'Stopped the Play Store message', disable_coupon: 'Switched coupon off', offer_given: 'Gave an offer', offer_undo: 'Undid an offer',
        reward_settings: 'Changed referral rules', referral_approve: 'Approved referral', referral_reject: 'Rejected referral' };
    const input = h('input', { type: 'search', placeholder: 'Search business, admin or action', 'aria-label': 'Search the admin log' });
    const list = h('div');
    const note = h('p', { class: 'note' });
    const text = (l) => [l.admin, label[l.action] || l.action, l.company || l.target].join(' ').toLowerCase();
    const ICON = { view: 'file-text', set: 'calendar-check', extend: 'clock', end: 'key', pause: 'bell', resume: 'zap', export: 'download', delete: 'trash-2', save: 'percent', disable: 'percent', offer: 'gift', reward: 'gift', referral: 'gift' };
    const iconOf = (a) => ICON[Object.keys(ICON).find((k) => String(a).startsWith(k))] || 'list-checks';
    const pretty = (v) => (v === null || v === undefined ? '—' : typeof v === 'object' ? JSON.stringify(v, null, 2) : String(v));
    function logSheet(l) {
        const d = l.details && typeof l.details === 'object' ? l.details : {};
        openSheet({
            title: label[l.action] || l.action, mono: iconOf(l.action), sub: l.company || l.target || '(deleted)',
            body: [
                kv([['When', `${when(l.at)} · ${full(l.at)}`, true], ['Admin', l.admin || '—', true], ['Business', l.company || '(deleted)'], ['Target', l.target && l.target !== l.company ? l.target : null]]),
                Object.keys(d).length ? sheetSection('Details', kv(Object.entries(d).map(([k, v]) => [k.replace(/_/g, ' '), typeof v === 'object' && v !== null ? h('pre', { text: pretty(v) }) : pretty(v), typeof v === 'object']))) : null
            ]
        });
    }
    function draw() {
        const q = input.value.trim().toLowerCase();
        const shown = q ? rows.filter((l) => text(l).includes(q)) : rows;
        note.textContent = `${num(shown.length)} of ${num(rows.length)} entries`;
        list.replaceChildren(rowsOf(shown.map((l) => rowItem({ mono: iconOf(l.action), title: label[l.action] || l.action, sub: l.company || l.target || '(deleted)',
            meta: l.admin || '', side: [timeTag(l.at)], onOpen: () => logSheet(l) })), 'Nothing matches'));
    }
    input.addEventListener('input', draw);
    body.replaceChildren(h('div', { class: 'card' }, [rows.length ? h('div', {}, [h('div', { class: 'bar' }, [input]), note, list]) : h('div', { class: 'empty', text: 'Nothing yet' })]));
    if (rows.length) draw();
}

const usageUi = usagePages({ h, body, num, when, day, cachedRpc, rowItem, rowsOf, openSheet, kv, segmented, contactBtns, saveCsv, waLink, firstName: smsFirstName, go, openBusiness, firstBillText: waFirstText, view: viewPrefs, rememberView, osLabel: (o) => OS_LABEL[o] || o });
start().catch(fail);
