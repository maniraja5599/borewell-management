// Help guide (Menu → Help guide) and "What's new" after an update (owner, 4 Dec 2026).
//  - openHelp(app): search in your own words, Most asked, Call us, then the groups (owner pick A, 24 Dec 2026);
//    a topic opens as its own popup: short steps, Good to know, an example, "Show me", "Did this help?".
//  - What's new: after an update, once, the new features in plain words (whatsNew.json).
//    A brand-new user (no bills, never seen it) is not shown old news: the welcome screens do that job.
import { HELP_GROUPS, HELP_TOPICS, MOST_ASKED } from './helpTopics.js';
import { artOf, findTopics, stepsText, topicOf } from './helpMatch.js';
import { callRow, pic, rowIn } from '../support/contact.js';
import WHATS_NEW from './whatsNew.json';
import { openSheet, el, btn } from '../../ui/sheet.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { has3d } from '../../ui/icons3d.js';
import { storage } from '../../data/storage.js';
import { APP_VERSION } from '../../config/version.js';
import { openSampleBill } from '../onboarding/sampleBill.js';

export const SEEN_KEY = 'drillrig_whats_new_seen';

/** Help + What's new open as a bottom sheet on phones (help-guide.css: .hg-sheet), not a full-height card. */
function asBottomSheet(sh) {
    const sheet = sh.body.closest('.tt-sheet');
    sheet?.classList.add('hg-sheet');
    sheet?.parentElement?.classList.add('hg-overlay');
    return sh;
}

/** -1 / 0 / 1 for "2.35.1" vs "2.36.0" (pure). */
export function cmpVersion(a, b) {
    const pa = String(a || '0').split('.').map((n) => parseInt(n, 10) || 0);
    const pb = String(b || '0').split('.').map((n) => parseInt(n, 10) || 0);
    for (let i = 0; i < 3; i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) < (pb[i] || 0) ? -1 : 1;
    return 0;
}

/**
 * Which "What's new" entries to show now (pure).
 * seen = last version shown on this phone (null = never); current = the running app.
 * Never seen + no bills = a new user: nothing (and remember the current version).
 * Never seen + bills = an old user getting this for the first time: only the newest entry.
 */
export function newsToShow({ seen, current, bills, list = WHATS_NEW }) {
    const live = list.filter((e) => cmpVersion(e.version, current) <= 0);
    if (!seen) return bills > 0 ? live.slice(0, 1) : [];
    return live.filter((e) => cmpVersion(e.version, seen) > 0).slice(0, 3);
}

/** 'page:Dealers|Stock': the first of these pages of Menu that this person has now. */
const pageOf = (app, where) => { const have = app?.menuPages?.() || []; return where.slice(5).split('|').map((n) => have.find((x) => x.title === n)).find(Boolean) || null; };
const canGo = (app, where) => Boolean(where) && (!where.startsWith('page:') || Boolean(pageOf(app, where)));

function go(app, where) {
    if (where.startsWith('page:')) { app.switchTab('tab-brand'); setTimeout(() => pageOf(app, where)?.open(), 80); return; }
    const settings = (view) => { app.switchTab('tab-brand'); setTimeout(() => app.switchSettingsView?.(view), 50); };
    switch (where) {
        case 'home': app.switchTab('tab-home'); break;
        case 'bill': app.switchTab('tab-bill'); break;
        case 'sample': app.switchTab('tab-bill'); setTimeout(() => openSampleBill(app), 250); break;
        case 'history': app.switchTab('tab-history'); break;
        case 'customers': app.switchTab('tab-customers'); break;
        case 'agents': if (app.openAgentsList) app.openAgentsList(); else app.switchTab('tab-customers'); break;
        case 'rates': app.switchTab('tab-rates'); break;
        case 'rates-slabs': app.switchTab('tab-rates'); app.showRatesView?.('slabs'); break;
        case 'rates-casing': app.switchTab('tab-rates'); app.showRatesView?.('casing'); break;
        case 'rates-items': app.switchTab('tab-rates'); app.showRatesView?.('items'); break;
        case 'menu': app.switchTab('tab-brand'); break;
        case 'company': settings('set-view-company'); break;
        case 'theme': settings('set-view-theme'); break;
        case 'backup': settings('set-view-vault'); break;
        case 'notif': app.openNotifications?.(); break;
        case 'support': settings('set-view-support'); break;
        case 'team': app.switchTab('tab-brand'); setTimeout(() => document.getElementById('teamCard')?.click(), 80); break;
        case 'vehicles': app.switchTab('tab-brand'); setTimeout(() => app.openVehicles?.(), 80); break;
        case 'reports': app.switchTab('tab-brand'); setTimeout(() => app.openReports?.(), 80); break;
        case 'refer': app.openRefer?.(); break;
        case 'upi': settings('set-view-company'); setTimeout(() => app.openCompanyPart?.('upi'), 120); break;
        default: break;
    }
}

const row = (ic, title, sub, onclick, extra = {}) => el('button', { type: 'button', class: 'su-row', onclick, ...extra }, rowIn(ic, title, sub));
const boxOf = (kids) => el('div', { class: 'su-box' }, kids);
const label = (text) => el('h3', { class: 'hg-lbl', text });

/**
 * One topic as its own popup: steps, Good to know, example, Show me, "Did this help?", Call us.
 * foot: other buttons in place of "Did this help?" (Write to us). under: closes the popups below this one.
 */
export function openTopic(app, t, { foot = null, under = () => {}, text = '' } = {}) {
    const sh = asBottomSheet(openSheet({ title: t.title, sub: 'From the Help guide', ic: artOf(t) }));
    const leave = () => { sh.close(); under(); };
    sh.body.classList.add('hg-one');
    sh.body.append(...[
        el('ol', { class: 'hg-steps' }, t.steps.map((s, i) => el('li', {}, [el('span', { class: 'hg-n', 'aria-hidden': 'true', text: String(i + 1) }), el('span', { text: s })]))),
        t.more ? el('details', { class: 'hg-more' }, [el('summary', {}, [el('span', { text: 'Good to know' }), icon('chevron-down')]), el('ul', {}, t.more.map((m) => el('li', { text: m })))]) : null,
        t.example ? el('div', { class: 'hg-example' }, [el('strong', { text: 'Example' }), el('span', { text: t.example })]) : null,
        canGo(app, t.go) ? btn('Show me', { kind: foot ? '' : 'pri', cls: 'hg-show', onclick: () => { leave(); go(app, t.go); } }) : null,
        el('p', { class: 'su-did', text: 'Did this help?' }),
        el('div', { class: 'su-two' }, foot ? foot(sh) : [btn('No, write to us', { onclick: () => { leave(); app.writeToUs?.({ text, help: t.id }); } }), btn('Yes, thank you', { onclick: () => sh.close() })]),
        boxOf([callRow()])
    ].filter(Boolean));
    paintIcons();
    return sh;
}
const topicRow = (app, t, opts) => row(artOf(t), t.title, stepsText(t), () => openTopic(app, t, opts), { 'data-topic': t.id });

function openGroup(app, g, under) {
    const topics = HELP_TOPICS.filter((t) => t.group === g.id);
    const sh = asBottomSheet(openSheet({ title: g.title, sub: `${topics.length} topics`, ic: g.icon }));
    sh.body.append(boxOf(topics.map((t) => topicRow(app, t, { under: () => { sh.close(); under(); } }))));
    paintIcons();
}

/** 3D when there is a picture of it, else the line icon. */
export const newsIcon = (name) => (has3d(name) ? pic(name, 30) : icon(name));

function newsCard(entry) {
    return el('div', { class: 'hg-news' }, [
        el('div', { class: 'hg-news-head' }, [el('strong', { text: `New in v${entry.version}` }), el('small', { text: entry.date ? new Date(entry.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '' })]),
        ...entry.items.map((it) => el('div', { class: 'hg-news-item' }, [
            el('span', { class: 'hg-ic is-new', 'aria-hidden': 'true' }, [newsIcon(it.icon)]),
            el('span', { class: 'hg-tx' }, [el('strong', { text: it.title }), el('small', { text: it.text })])
        ]))
    ]);
}

const FOUND = 8; // rows shown for a search before "Show all"
/** Menu → Help guide. opts.query pre-fills the search. */
export function openHelp(app, opts = {}) {
    const sh = asBottomSheet(openSheet({ title: 'Help guide', sub: 'Short steps for every job', ic: 'book-open' }));
    const search = el('input', { type: 'search', id: 'helpSearch', class: 'tt-input hg-search', placeholder: 'What do you want to do?', 'aria-label': 'Search help in your own words', autocomplete: 'off', enterkeyhint: 'search' });
    search.value = opts.query || '';
    const list = el('div', { class: 'hg-list', 'aria-live': 'polite' });
    const latest = WHATS_NEW.find((e) => cmpVersion(e.version, APP_VERSION) <= 0);
    const under = () => sh.close();
    const home = () => [
        label('Most asked'),
        el('div', { class: 'hg-tiles' }, MOST_ASKED.map(([id, name]) => el('button', { type: 'button', class: 'hg-tile', 'data-topic': id, onclick: () => openTopic(app, topicOf(id), { under }) }, [pic(artOf(topicOf(id)), 34), el('span', { text: name })]))),
        boxOf([callRow()]),
        label('All help'),
        boxOf([...HELP_GROUPS.map((g) => row(g.icon, g.title, `${HELP_TOPICS.filter((t) => t.group === g.id).length} topics`, () => openGroup(app, g, under), { 'data-group': g.id })),
            latest ? row('sparkles', "What's new", latest.headline, () => { sh.close(); showWhatsNew(app, { all: true }); }, { 'data-group': 'news' }) : null].filter(Boolean))
    ];
    const found = (q, all = false) => {
        const topics = findTopics(q), rows = all ? topics : topics.slice(0, FOUND);
        return [
            topics.length ? label('This may help you') : el('p', { class: 'hg-empty', text: `Nothing found for "${q}". Try another word, or ask us.` }),
            topics.length ? boxOf(rows.map((t) => topicRow(app, t, { under, text: q }))) : null,
            rows.length < topics.length ? btn(`Show all ${topics.length}`, { cls: 'hg-all', onclick: () => { list.replaceChildren(...found(q, true)); paintIcons(); } }) : null,
            boxOf([row('headphones', topics.length ? 'Not here? Write to us' : 'Write to us', 'We answer you in the app', () => { sh.close(); app.writeToUs?.({ text: q }); }, { 'data-write': '1' }), callRow()])
        ].filter(Boolean);
    };
    const draw = () => { const q = search.value.trim(); list.replaceChildren(...(q ? found(q) : home())); paintIcons(); };
    search.addEventListener('input', draw);
    sh.body.replaceChildren(el('div', { class: 'hg-searchbox' }, [icon('search'), search]), list);
    draw();
    if (opts.query) setTimeout(() => search.focus(), 80);
    return sh;
}

/** The "What's new" sheet. opts.all = from the Help guide: show the last few, whatever was seen. */
export function showWhatsNew(app, opts = {}) {
    const items = opts.items || WHATS_NEW.filter((e) => cmpVersion(e.version, APP_VERSION) <= 0).slice(0, 3);
    if (!items.length) return null;
    const sh = asBottomSheet(openSheet({ title: "What's new", sub: `DrillRig v${APP_VERSION}`, ic: 'sparkles' }));
    sh.body.replaceChildren(
        ...items.map(newsCard),
        el('div', { class: 'hg-actions' }, [
            btn('Got it', { kind: 'pri', cls: 'hg-ok', onclick: () => sh.close() }),
            btn('Open Help guide', { ic: 'book-open', onclick: () => { sh.close(); openHelp(app); } })
        ])
    );
    paintIcons();
    return sh;
}

/** On start: show what is new since this phone last looked, once, when nothing else is open. */
export function initWhatsNew(app) {
    if (!app || typeof document === 'undefined') return;
    app.openHelp = (opts) => openHelp(app, opts);
    let tries = 0;
    const tick = () => {
        tries += 1;
        let seen = null;
        try { seen = storage.getRaw(SEEN_KEY); } catch { /* ignore */ }
        if (seen && cmpVersion(seen, APP_VERSION) >= 0) return;
        const busy = !!document.querySelector('#appSplashScreen:not(.fade-out)') || !!window.__drillrigSetupBusy
            || !!window.__drillrigFinishPending || !!window.__drillrigFinishShown // "Finish Kumar's bill": the news waits for the next open
            || !!window.__drillrigRemindersPending // "Today's reminders" goes first (openReminders.js)
            || document.documentElement.classList.contains('signin-gate-open')
            || [...document.querySelectorAll('.sw-overlay, .tt-overlay, .signin-gate, [role="dialog"][aria-modal="true"]')]
                .some((d) => d.getClientRects().length > 0 && getComputedStyle(d).visibility !== 'hidden');
        if (busy) { if (tries < 40) setTimeout(tick, 3000); return; }
        const items = newsToShow({ seen, current: APP_VERSION, bills: (app.history || []).length });
        try { storage.setRaw(SEEN_KEY, APP_VERSION); } catch { /* ignore */ }
        if (items.length) showWhatsNew(app, { items });
    };
    setTimeout(tick, 2500);
}
