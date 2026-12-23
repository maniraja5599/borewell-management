// Help guide (Menu → Help guide) and "What's new" after an update (owner, 4 Dec 2026).
//  - openHelp(app): a search box, then every topic by group; tap a topic for its numbered steps
//    and a "Show me" button that opens that screen.
//  - What's new: after an update, once, the new features in plain words (whatsNew.json).
//    A brand-new user (no bills, never seen it) is not shown old news: the welcome screens do that job.
import { HELP_GROUPS, HELP_TOPICS, searchTopics } from './helpTopics.js';
import WHATS_NEW from './whatsNew.json';
import { openSheet, el, btn } from '../../ui/sheet.js';
import { icon, paintIcons } from '../../ui/icon.js';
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

function go(app, where) {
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
        case 'support': settings('set-view-support'); break;
        case 'team': app.switchTab('tab-brand'); setTimeout(() => document.getElementById('teamCard')?.click(), 80); break;
        case 'vehicles': app.switchTab('tab-brand'); setTimeout(() => app.openVehicles?.(), 80); break;
        case 'reports': app.switchTab('tab-brand'); setTimeout(() => app.openReports?.(), 80); break;
        case 'refer': app.openRefer?.(); break;
        case 'upi': settings('set-view-company'); setTimeout(() => app.openCompanyPart?.('upi'), 120); break;
        default: break;
    }
}

function topicRow(app, t, close, openFirst = false) {
    const steps = el('ol', { class: 'hg-steps' }, t.steps.map((s, i) => el('li', {}, [
        el('span', { class: 'hg-n', 'aria-hidden': 'true', text: String(i + 1) }), el('span', { text: s })
    ])));
    const show = t.go ? btn('Show me', { kind: 'pri', ic: 'arrow-right', cls: 'hg-go', onclick: () => { close(); go(app, t.go); } }) : null;
    const example = t.example ? el('div', { class: 'hg-example' }, [
        el('strong', { text: 'Example' }), el('span', { text: t.example })
    ]) : null;
    const body = el('div', { class: 'hg-body', hidden: !openFirst }, [steps, example, show]);
    const head = el('button', { type: 'button', class: 'hg-head', 'aria-expanded': String(openFirst) }, [
        el('span', { class: `hg-ic is-${t.group}`, 'aria-hidden': 'true' }, [icon(t.icon)]),
        el('span', { class: 'hg-tx' }, [el('strong', { text: t.title }), el('small', { text: t.short })]),
        el('span', { class: 'hg-chev', 'aria-hidden': 'true' }, [icon('chevron-down')])
    ]);
    const row = el('div', { class: `hg-topic${openFirst ? ' is-open' : ''}`, 'data-topic': t.id }, [head, body]);
    head.addEventListener('click', () => {
        const open = body.hidden;
        body.hidden = !open;
        head.setAttribute('aria-expanded', String(open));
        row.classList.toggle('is-open', open);
        if (open) paintIcons();
    });
    return row;
}

function newsCard(entry) {
    return el('div', { class: 'hg-news' }, [
        el('div', { class: 'hg-news-head' }, [el('strong', { text: `New in v${entry.version}` }), el('small', { text: entry.date ? new Date(entry.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '' })]),
        ...entry.items.map((it) => el('div', { class: 'hg-news-item' }, [
            el('span', { class: 'hg-ic is-new', 'aria-hidden': 'true' }, [icon(it.icon)]),
            el('span', { class: 'hg-tx' }, [el('strong', { text: it.title }), el('small', { text: it.text })])
        ]))
    ]);
}

/** Menu → Help guide. opts.query pre-fills the search. */
export function openHelp(app, opts = {}) {
    const sh = asBottomSheet(openSheet({ title: 'Help guide', sub: 'Simple steps · tap a topic', ic: 'book-open' }));
    const search = el('input', { type: 'search', id: 'helpSearch', class: 'tt-input hg-search', placeholder: 'Search: payment, rates…', 'aria-label': 'Search help', autocomplete: 'off', enterkeyhint: 'search' });
    search.value = opts.query || '';
    const list = el('div', { class: 'hg-list', 'aria-live': 'polite' });
    const latest = WHATS_NEW.find((e) => cmpVersion(e.version, APP_VERSION) <= 0);
    const newsBtn = latest ? el('button', { type: 'button', class: 'hg-newsbtn' }, [
        el('span', { class: 'hg-ic is-new', 'aria-hidden': 'true' }, [icon('sparkles')]),
        el('span', { class: 'hg-tx' }, [el('strong', { text: "What's new" }), el('small', { text: latest.headline })]),
        el('span', { class: 'hg-chev', 'aria-hidden': 'true' }, [icon('chevron-right')])
    ]) : null;
    newsBtn?.addEventListener('click', () => { sh.close(); showWhatsNew(app, { all: true }); });

    const draw = () => {
        const q = search.value.trim();
        if (q) {
            const found = searchTopics(q);
            list.replaceChildren(found.length
                ? el('div', { class: 'hg-group' }, [el('p', { class: 'hg-count', text: `${found.length} found` }), ...found.map((t, i) => topicRow(app, t, sh.close, i === 0))])
                : el('div', { class: 'hg-empty' }, [
                    el('p', { text: `Nothing found for "${q}". Try another word, or ask us.` }),
                    btn('Ask on WhatsApp', { kind: 'soft', ic: 'message-circle', onclick: () => { sh.close(); go(app, 'support'); } })
                ]));
        } else {
            list.replaceChildren(newsBtn, ...HELP_GROUPS.map((g) => el('section', { class: 'hg-group' }, [
                el('h3', { class: 'hg-gtitle' }, [icon(g.icon), el('span', { text: g.title })]),
                ...HELP_TOPICS.filter((t) => t.group === g.id).map((t) => topicRow(app, t, sh.close))
            ])));
        }
        paintIcons();
    };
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
