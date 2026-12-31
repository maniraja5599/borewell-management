// Menu → "Team" (owner, or office staff with "team"; cloud migrations 0003 + 0010 + 0011 (+ 0012)).
// Only people (owner's pick B, 22 Dec 2026): tiles, each its own page —
//   App users  who can open DrillRig (owners, managers, office staff, invitations) + Add person
//   Rules      what managers and office staff may do (switches)
//   Recent activity
// then where workers without the app are (Menu → Staff). Rigs, Offers and hidden rigs are in
// Menu → Rigs & vehicles (features/units/unitsUI.js, features/team/rigActions.js).
// Invited people must Accept (or Reject) in their own app — see invitations.js.
// Every action is an owner-only server function; this file is only the screen.
import { ASK_RULES, askRuleOn } from '../approvals/approvalRules.js';
import { getSupabase } from '../../cloud/auth.js';
import { getAccess, hasRigs, onAccessChange, can } from '../../cloud/access.js';
import { syncNow } from '../../cloud/sync.js';
import { fetchActivity, renderActivityList } from '../../cloud/activity.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { slot3d, svg3d } from '../../ui/icons3d.js';
import { ROLE_INFO } from './invitations.js';
import { STORAGE_KEYS } from '../../data/storage.js';
import { FEATURES } from '../../config/features.js';
import { gateOn, skipWho, SKIP_PROBLEMS } from '../work/workGate.js';
import { seg } from '../../ui/sheet.js';
import { phoneBox } from '../../ui/phoneBox.js';
import { dialMobile, mobileHelp } from '../../core/phone.js';
import { rigNames } from '../../ui/rigPick.js';
import { paymentEditSettings, PAYMENT_EDIT_HOUR_CHOICES } from '../payments/paymentEditRules.js';
import { openStaff } from '../workers/staffPage.js';
import { shortDate } from '../tools/toolsMath.js';

const ROLE_LABEL = { owner: 'Owner', manager: 'Manager', office: 'Office staff', viewer: 'View only', driver: 'Manager' };
/** What the owner can tick for office staff (server: drillrig.clean_perms, migration 0014). */
const PERM_INFO = [
    ['bills', 'Make bills & take payments', 'All rigs'],
    ['reports', 'See bills & reports', 'Bill book, dashboard'],
    ['workers', 'Workers & attendance', 'Operators, helpers, drivers'],
    ['stock', 'Stock & purchases', 'Bits, hammers, casing pipes'],
    ['expenses', 'Expenses & cash', 'Expenses, diesel, cash; tick hand-overs received'],
    ['agents', 'Agents & commission', 'Agents list, commission, money given to agents'],
    ['team', 'Add managers', 'Invite managers and change their rigs'],
    ['pnl', 'Profit & loss', 'Only in Ask DrillRig: the profit of a month']
];
const DEFAULT_OFFICE_PERMS = { reports: true, workers: true, stock: true };
/** "+91 98427 12345" with spaces that never break: the number stays on one line. */
const showPhone = (p) => {
    const d = String(p || '').replace(/[^0-9+]/g, '');
    const m = d.match(/^\+91(\d{5})(\d{5})$/);
    return m ? `+91\u00a0${m[1]}\u00a0${m[2]}` : d;
};
const appUrl = () => location.origin + location.pathname.replace(/[^/]*$/, '');
const initial = (s) => String(s || '?').trim().charAt(0).toUpperCase() || '?';

function el(tag, attrs = {}, children = []) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
        if (v === undefined || v === null || v === false) continue;
        if (k === 'text') node.textContent = v;
        else if (k === 'class') node.className = v;
        else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
        else node.setAttribute(k, v === true ? '' : v);
    }
    for (const c of [].concat(children)) if (c) node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    return node;
}

/** One button style everywhere: [icon] label. kind: '' (white), 'pri' (green), 'soft' (light green), 'danger'. */
function btn(label, { kind = '', ic = null, onclick, href, cls = '', type = 'button' } = {}) {
    const k = `tt-btn${kind ? ` is-${kind}` : ''}${cls ? ` ${cls}` : ''}`;
    const kids = [ic ? icon(ic) : null, el('span', { text: label })];
    if (href) return el('a', { class: k, href, target: '_blank', rel: 'noopener' }, kids);
    return el('button', { type, class: k, onclick }, kids);
}

async function rpc(name, args) {
    const sb = await getSupabase();
    const { data, error } = await sb.rpc(name, args);
    if (error) {
        const e = new Error(error.message || 'Request failed');
        e.missing = /function .* does not exist|schema cache/i.test(error.message || '');
        throw e;
    }
    return data;
}

const checkedIds = (root, name) => [...root.querySelectorAll(`input[name="${name}"]:checked`)].map((i) => i.value);

/** Permission tick boxes for office staff. */
function permChecks(selected, name) {
    return el('div', { class: 'tt-perms', role: 'group', 'aria-label': 'What can they do?' }, PERM_INFO.map(([k, t, d]) =>
        el('label', { class: 'tt-perm' }, [
            el('input', { type: 'checkbox', name, value: k, checked: !!selected?.[k] }),
            el('span', { class: 'tt-perm-box', 'aria-hidden': 'true' }, [icon('check')]),
            el('span', { class: 'tt-perm-txt' }, [el('strong', { text: t }), el('small', { text: d })])
        ])));
}
/** View only (owner, 23 Dec 2026): what the owner can tick (server: drillrig.viewer_perms, 0053). */
const VIEW_INFO = [
    ['bills', 'receipt', 'Bills and customers', 'Bill book, who has to pay'],
    ['reports', 'bar-chart-3', 'Reports', 'Month totals, GST, downloads'],
    ['expenses', 'wallet', 'Expenses and cash', 'Diesel, spending, cash'],
    ['workers', 'worker-operator', 'Staff and salary', 'Attendance, advance, salary'],
    ['stock', 'stock', 'Stock and dealers', 'Pipes, bits, vehicles, dealers']
];
const DEFAULT_VIEW = { bills: true, reports: true, expenses: true, all_rigs: true };
/** "What can they see?" and "Which rigs?" of a View only person. value() = { perms, rigIds, error }. */
function viewPart(rigs, { perms = DEFAULT_VIEW, rigIds = [] } = {}, name) {
    const tick = Object.fromEntries(VIEW_INFO.map(([k]) => [k, el('input', { type: 'checkbox', name, value: k, checked: !!perms[k] })]));
    // Reports are made from the bills: with one comes the other.
    tick.reports.addEventListener('change', () => { if (tick.reports.checked) tick.bills.checked = true; });
    tick.bills.addEventListener('change', () => { if (!tick.bills.checked) tick.reports.checked = false; });
    const live = rigs.filter((r) => !r.archived);
    const all = el('input', { type: 'checkbox', class: 'tt-all-rigs', checked: perms.all_rigs === true || live.length < 2 });
    const some = live.map((r) => el('input', { type: 'checkbox', name: `${name}Rig`, value: r.id, checked: !all.checked && rigIds.includes(r.id) }));
    all.addEventListener('change', () => { if (all.checked) some.forEach((t) => { t.checked = false; }); else all.checked = !some.some((t) => t.checked); });
    some.forEach((t) => t.addEventListener('change', () => { all.checked = !some.some((x) => x.checked); }));
    const chip = (box, text) => el('label', { class: 'tt-chip' }, [box, icon('check', 'tt-chip-tick'), el('span', { text })]);
    return {
        el: el('div', { class: 'tt-block tt-view' }, [
            el('span', { class: 'tt-mini', text: 'What can they see?' }),
            el('div', { class: 'tt-perms', role: 'group', 'aria-label': 'What can they see?' }, VIEW_INFO.map(([k, art, t, d]) => el('label', { class: 'tt-perm' }, [
                tick[k], slot3d('tt-perm-pic', art, 28),
                el('span', { class: 'tt-perm-txt' }, [el('strong', { text: t }), el('small', { text: d })]),
                el('span', { class: 'tt-perm-box', 'aria-hidden': 'true' }, [icon('check')])
            ]))),
            live.length > 1 ? el('span', { class: 'tt-mini', text: 'Which rigs?' }) : null,
            live.length > 1 ? el('div', { class: 'tt-chips', role: 'group', 'aria-label': 'Which rigs?' }, [chip(all, 'All rigs'), ...live.map((r, i) => chip(some[i], r.name))]) : null
        ]),
        value: () => {
            const p = Object.fromEntries(VIEW_INFO.filter(([k]) => tick[k].checked).map(([k]) => [k, true]));
            const ids = all.checked ? [] : some.filter((t) => t.checked).map((t) => t.value);
            return { perms: all.checked ? { ...p, all_rigs: true } : p, rigIds: ids, error: Object.keys(p).length ? '' : 'Tick at least one thing they can see' };
        }
    };
}
/** "Opened today, 10:20 am": when a View only person last opened the app. */
function openedText(at, now = new Date()) {
    const d = at ? new Date(at) : null;
    if (!d || Number.isNaN(d.getTime())) return 'Not opened yet';
    const days = Math.round((new Date(now).setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 864e5);
    const day = days <= 0 ? 'today' : days === 1 ? 'yesterday' : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
    return `Opened ${day}, ${d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}`;
}
const permsOf = (root, name) => Object.fromEntries(checkedIds(root, name).map((k) => [k, true]));

/** Rig chips (tick the rigs this person works on). Four rigs and more: "All rigs" first, one tap for all of them. */
function rigChips(rigs, selected, name) {
    const live = rigs.filter((r) => !r.archived);
    const chip = (input, text) => el('label', { class: 'tt-chip' }, [input, icon('check', 'tt-chip-tick'), el('span', { text })]);
    const ticks = live.map((r) => el('input', { type: 'checkbox', name, value: r.id, checked: selected.includes(r.id) }));
    const all = live.length > 3 ? el('input', { type: 'checkbox', class: 'tt-all-rigs' }) : null;
    const box = el('div', { class: 'tt-chips', role: 'group', 'aria-label': 'Rigs' }, [all ? chip(all, 'All rigs') : null, ...live.map((r, i) => chip(ticks[i], r.name))]);
    if (all) {
        const paint = () => { all.checked = ticks.every((t) => t.checked); };
        all.addEventListener('change', () => { ticks.forEach((t) => { t.checked = all.checked; }); });
        ticks.forEach((t) => t.addEventListener('change', paint));
        paint();
    }
    return box;
}

/** Role cards (radio) with what each role means. */
function roleCards(name, roles, value, onChange) {
    const wrap = el('div', { class: 'tt-roles', role: 'radiogroup', 'aria-label': 'What will they do?' });
    roles.forEach((r) => {
        const c = ROLE_INFO[r];
        const input = el('input', { type: 'radio', name, value: r, checked: r === value });
        input.addEventListener('change', () => onChange(r));
        wrap.appendChild(el('label', { class: `tt-role is-${r}` }, [
            input,
            slot3d('tt-tile is-3d', c.art, 32),
            el('span', { class: 'tt-role-txt' }, [el('strong', { text: c.title }), el('span', { text: c.text })]),
            el('span', { class: 'tt-radio', 'aria-hidden': 'true' })
        ]));
    });
    return wrap;
}

/** One rule: picture, what it does, a switch. */
function ruleSwitch(art, tick, title, text) {
    return el('label', { class: 'tr-rule' }, [
        slot3d('tr-ic', art, 42), el('span', { class: 'tr-t' }, [el('strong', { text: title }), el('small', { text })]),
        tick, el('span', { class: 'tr-sw', 'aria-hidden': 'true' })
    ]);
}

/** Owner: what staff may ask for, and what must wait for an OK (22 Dec 2026). Company setting, synced. */
export function askRulesCards(app) {
    const card = (group, title) => el('div', { class: 'tt-card tr-asks' }, [
        el('div', { class: 'tr-asks-h', text: title }),
        ...ASK_RULES.filter((r) => r.group === group).map((r) => {
            const tick = el('input', { type: 'checkbox', role: 'switch', id: `ttAsk_${r.key}`, checked: askRuleOn(app.brand, r.key) });
            tick.addEventListener('change', () => {
                app.brand.approvals = { ...(app.brand.approvals || {}), [r.key]: tick.checked };
                app.saveToStorage(STORAGE_KEYS.brand, app.brand);
                app.showToast?.(group === 'can'
                    ? (tick.checked ? `✅ Staff can ask you: ${r.title.toLowerCase()}` : `🔒 Staff cannot ask: ${r.title.toLowerCase()}`)
                    : (tick.checked ? `🔑 Staff need your OK: ${r.title.toLowerCase()}` : `✅ No OK needed: ${r.title.toLowerCase()}`));
            });
            return ruleSwitch(r.art, tick, r.title, r.text);
        })
    ]);
    return [card('can', 'Staff can ask you'), card('must', 'Staff must ask you first')];
}

/** Owner: may managers change work details already saved on a bill? (They can always add new ones.) */
export function workEditCard(app) {
    const tick = el('input', { type: 'checkbox', role: 'switch', id: 'ttWorkEditOn', checked: app.brand?.workEditManagers === true });
    tick.addEventListener('change', () => {
        app.brand.workEditManagers = tick.checked;
        app.saveToStorage(STORAGE_KEYS.brand, app.brand);
        app.showToast?.(tick.checked ? '✅ Managers can now edit saved work details' : '🔒 Managers can add work details, but only you can change saved ones');
    });
    return el('div', { class: 'tt-card' }, [ruleSwitch('clipboard-list', tick, 'Managers can edit work details', 'They can always add new ones. With this on, they can also change saved ones.')]);
}

/** Owner: work details before the next bill (on by default) and who may skip (owner picks 3 + 4, 20 Dec 2026). */
export function workGateCard(app) {
    const tick = el('input', { type: 'checkbox', role: 'switch', id: 'ttWorkGateOn', checked: gateOn(app.brand) });
    const save = (msg) => { app.saveToStorage(STORAGE_KEYS.brand, app.brand); app.showToast?.(msg); };
    const who = el('div', { class: 'tt-gate-who' }, [
        el('strong', { text: 'Who can skip' }),
        seg('ttWorkSkip', [{ key: 'owner', label: 'Only me' }, { key: 'all', label: 'Me and managers' }, { key: 'none', label: 'Nobody' }], skipWho(app.brand), (k) => {
            app.brand.workSkip = k;
            save(k === 'none' ? 'Nobody can skip work details' : k === 'all' ? 'You and managers can skip' : 'Only you can skip');
        }),
        el('small', { class: 'tt-gate-if', text: `If skipped: ${SKIP_PROBLEMS.join(' ')}` })
    ]);
    const paintWho = () => { who.hidden = !tick.checked; };
    tick.addEventListener('change', () => {
        app.brand.workGate = tick.checked;
        paintWho();
        save(tick.checked ? 'Work details are needed before the next bill' : 'New bills no longer wait for work details');
    });
    paintWho();
    return el('div', { class: 'tt-card' }, [
        ruleSwitch('clipboard-list', tick, 'Work details before next bill', 'A new bill waits until the last bore on that rig has its hour meter, team, bit and hammer.'),
        who
    ]);
}

/** Owner: may staff change a saved payment, and for how long. Company setting, synced. */
export function paymentEditCard(app) {
    const cur = paymentEditSettings(app.brand);
    const save = (next) => {
        app.brand.staffPaymentEdit = next;
        app.saveToStorage(STORAGE_KEYS.brand, app.brand);
        app.showToast?.(next.on
            ? `✅ Staff can change a payment for ${next.hours} hours after entering it`
            : '🔒 Only owners can change payments');
    };
    const hoursBlock = el('div', { class: 'tt-block' }, [
        el('span', { class: 'tt-mini', text: 'For how long after entry' }),
        el('div', { class: 'tt-seg tt-seg-hours', role: 'radiogroup', 'aria-label': 'Hours' }, PAYMENT_EDIT_HOUR_CHOICES.map((h) => {
            const input = el('input', { type: 'radio', name: 'ttPayEditHours', value: String(h), checked: h === cur.hours });
            input.addEventListener('change', () => save({ on: true, hours: h }));
            return el('label', {}, [input, el('span', { text: `${h} hrs` })]);
        }))
    ]);
    hoursBlock.hidden = !cur.on;
    const tick = el('input', { type: 'checkbox', role: 'switch', id: 'ttPayEditOn', checked: cur.on });
    tick.addEventListener('change', () => {
        hoursBlock.hidden = !tick.checked;
        const hours = Number(hoursBlock.querySelector('input:checked')?.value) || cur.hours;
        save({ on: tick.checked, hours });
    });
    return el('div', { class: 'tt-card' }, [
        ruleSwitch('wallet', tick, 'Staff can change payments', 'They can fix a wrong amount, date or mode. Owners can always change any payment.'),
        hoursBlock
    ]);
}

export function initTeamUI(app) {
    // The "Payments by staff" card on its own (the Team page needs the cloud; e2e/payedit checks the
    // card in the built app through this).
    app.buildPaymentEditCard = () => paymentEditCard(app);
    const account = document.getElementById('accountCard');
    if (!account) return;
    const card = el('button', { type: 'button', class: 'team-card tt-entry', id: 'teamCard', hidden: true, onclick: () => openSheet(app) });
    account.insertAdjacentElement('afterend', card);

    const renderCard = () => {
        const a = getAccess();
        const show = !!a && can('team') && hasRigs() && !document.getElementById('accSignedIn')?.hidden;
        card.hidden = !show;
        if (!show) return;
        card.replaceChildren(
            slot3d('tt-tile', 'users', 34),
            el('span', { class: 'tt-entry-txt' }, [
                el('strong', { text: 'Team' }),
                el('small', { text: 'App users, rules' })
            ]),
            el('span', { class: 'tt-chev', 'aria-hidden': 'true' }, [icon('chevron-right')])
        );
        paintIcons();
    };
    app.canOpenTeam = () => !!getAccess() && can('team') && hasRigs();
    app.openTeam = (opts) => { if (app.canOpenTeam()) openSheet(app, opts); };
    onAccessChange(renderCard);
    // The signed-in/out card toggles without an access change.
    new MutationObserver(renderCard).observe(document.getElementById('accSignedIn') || account, { attributes: true, attributeFilter: ['hidden'] });
    renderCard();
}

function openSheet(app, { view: firstView = 'home' } = {}) {
    const a = getAccess();
    if (!a) return;
    const company = a.companyId;
    const body = el('div', { class: 'tt-content' }, [el('p', { class: 'tt-loading', text: 'Loading team…' })]);
    const msg = el('div', { class: 'tt-msg', role: 'alert', hidden: true });
    const sub = el('p', { text: 'People who use the app' });
    const title = el('h2', { id: 'tmTitle', text: 'Team' });
    const headTile = el('span', { class: 'tt-tile is-head' });
    const close = () => { overlay.remove(); document.removeEventListener('keydown', onKey); };
    // Escape / phone back: one page back, then close.
    const onKey = (e) => { if (e.key !== 'Escape' || e.defaultPrevented) return; if (view !== 'home') { goBack(); return; } close(); };
    const scroller = el('div', { class: 'tt-body' }, [msg, body]);
    const overlay = el('div', { class: 'tm-overlay tt-overlay', onclick: (e) => { if (e.target === overlay) close(); } }, [
        el('div', { class: 'tt-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'tmTitle' }, [
            el('div', { class: 'tt-head' }, [
                headTile,
                el('div', { class: 'tt-head-txt' }, [title, sub]),
                el('button', { type: 'button', class: 'tt-icon-btn is-close', 'aria-label': 'Close', onclick: close }, [icon('x')])
            ]),
            scroller
        ])
    ]);
    document.addEventListener('keydown', onKey);
    document.body.appendChild(overlay);
    paintIcons();

    const say = (text, ok = false) => {
        msg.hidden = !text;
        msg.className = `tt-msg${ok ? ' is-ok' : ''}`;
        msg.replaceChildren(...(text ? [icon(ok ? 'circle-check' : 'circle-alert'), el('span', { text })] : []));
        if (text) { scroller.scrollTo({ top: 0, behavior: 'smooth' }); paintIcons(); }
    };
    const run = async (fn, okText) => {
        say('');
        try {
            await fn();
            await load();
            if (okText) say(okText, true);
            syncNow(); // refresh this phone's own rigs/access
        } catch (err) {
            say(err.message);
        }
    };

    let team = null;
    async function load() {
        try {
            team = await rpc('drillrig_team', { p_company: company });
        } catch (err) {
            body.replaceChildren(el('p', { class: 'tt-loading is-bad', text: `Could not load the team: ${err.message}` }));
            return;
        }
        // The first rig always uses the company's Settings prefix; keep the server in step.
        const def = team.rigs.find((r) => r.is_default);
        const brandPrefix = String(app.brand?.billPrefix || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
        if (def && brandPrefix && def.bill_prefix !== brandPrefix) {
            try {
                await rpc('drillrig_save_rig', { p_company: company, p_rig: def.id, p_name: def.name, p_prefix: brandPrefix });
                def.bill_prefix = brandPrefix;
            } catch { /* another rig already uses it: shown as is */ }
        }
        render();
    }

    // The pages: home → users / rules / activity.
    let view = firstView;
    const go = (next) => { view = next; say(''); render(); };
    function goBack() { go('home'); }
    const HEAD = { home: ['Team', 'phone-user'], users: ['App users', 'phone-user'], rules: ['Rules', 'key'], activity: ['Recent activity', 'clock'] };

    function render() {
        if (!team) return;
        const activeIds = new Set(team.rigs.filter((r) => !r.archived).map((r) => r.id));
        const isOwner = (team.my_role || 'owner') === 'owner';
        const onRig = (role) => !['owner', 'office', 'viewer'].includes(role);
        const hasRig = (x) => (x.rig_ids || []).some((id) => activeIds.has(id));
        const noRig = team.members.filter((m) => onRig(m.role) && !hasRig(m));
        const noRigInvites = team.invites.filter((iv) => onRig(iv.role) && !hasRig(iv));
        const openInvites = team.invites.filter((iv) => !iv.declined && !iv.expired).length;
        const n = team.members.length;
        const people = `${n === 1 && !openInvites ? 'Only you' : `${n} ${n === 1 ? 'person' : 'people'}`}${openInvites ? ` · ${openInvites} invited` : ''}`;
        const [name, art] = HEAD[view];
        title.textContent = name;
        headTile.innerHTML = svg3d(art, 30);
        headTile.classList.add('is-3d');
        sub.textContent = {
            home: people, users: `${people} · who can use the app`, rules: 'What managers and office staff can do', activity: 'Who did what, from every phone'
        }[view];
        const pages = {
            home: () => homePage({ isOwner, people, waiting: noRig.length + noRigInvites.length }),
            users: () => usersPage({ hasRig, onRig, noRig, noRigInvites, isOwner }),
            rules: () => [paymentEditCard(app), FEATURES.workDetails ? workGateCard(app) : null, FEATURES.workDetails ? workEditCard(app) : null, ...askRulesCards(app)],
            activity: () => activityPage()
        };
        const back = view === 'home' ? null : el('button', { type: 'button', class: 'tt-backrow', onclick: goBack }, [icon('chevron-left'), el('span', { text: 'Team' })]);
        body.replaceChildren(...[back, ...pages[view]()].filter(Boolean));
        body.dataset.view = view;
        scroller.scrollTo?.({ top: 0 });
        paintIcons();
    }

    const chev = () => el('span', { class: 'tt-chev', 'aria-hidden': 'true' }, [icon('chevron-right')]);
    const bigTile = (key, art, name, lines, onclick) => el('button', { type: 'button', class: 'tr-tile', 'data-go': key, onclick }, [
        slot3d('tr-ic', art, 54), el('span', { class: 'tr-t' }, [el('strong', { text: name }), ...lines.filter(Boolean)]), chev()
    ]);

    function homePage({ isOwner, people, waiting }) {
        const small = (text, cls = '') => el('small', { class: cls, text });
        return [
            bigTile('users', 'phone-user', 'App users', [small(`${people} · who can use the app`), waiting ? small(`${waiting} not on a rig yet`, 'is-warn') : null], () => go('users')),
            isOwner ? bigTile('rules', 'key', 'Rules', [small('What managers and office staff can do')], () => go('rules')) : null,
            bigTile('activity', 'clock', 'Recent activity', [small('Who did what')], () => go('activity')),
            can('workers') ? el('button', { type: 'button', class: 'tr-hint', onclick: () => { close(); openStaff(app); } }, [
                slot3d('tr-ic', 'hard-hat', 36), el('span', { class: 'tr-t' }, [el('span', {}, ['Operators, drivers and helpers do not use the app. They are in ', el('b', { text: 'Menu › Staff' }), '.'])]), chev()
            ]) : null
        ];
    }

    function usersPage({ hasRig, onRig, noRig, noRigInvites, isOwner }) {
        const shown = team.members.filter((m) => !onRig(m.role) || hasRig(m)).sort((x, y) => (y.is_me ? 1 : 0) - (x.is_me ? 1 : 0));
        const inv = team.invites.filter((iv) => !onRig(iv.role) || hasRig(iv));
        const group = (text, test) => {
            const rows = [...shown.filter((m) => test(m.role)).map((m) => personItem(m)), ...inv.filter((iv) => test(iv.role)).map((iv) => inviteItem(iv))];
            return rows.length ? [label(text, String(rows.length)), el('div', { class: 'tt-card' }, [el('div', { class: 'tt-list' }, rows)])] : [];
        };
        const firstTime = team.members.every((m) => m.role === 'owner') && !team.invites.some((iv) => iv.role !== 'owner');
        return [
            noRig.length || noRigInvites.length ? el('div', { class: 'tt-card is-warn' }, [
                el('p', { class: 'tt-note' }, [icon('info'), el('span', { text: 'Not on a rig yet: they cannot make bills until you give them a rig. Tap a name.' })]),
                el('div', { class: 'tt-list' }, [...noRig.map((m) => personItem(m)), ...noRigInvites.map((iv) => inviteItem(iv))])
            ]) : null,
            ...group('Owners', (x) => x === 'owner'),
            ...group('Managers · bills on their rig', onRig),
            ...group('Office staff', (x) => x === 'office'),
            ...group('View only', (x) => x === 'viewer'),
            firstTime ? el('div', { class: 'tt-card tt-first' }, [
                el('strong', { text: 'Add your manager' }),
                el('span', { text: 'Their bills come under your rig, on your phone too. 1 minute: mobile number → WhatsApp → they tap Accept.' })
            ]) : null,
            addPersonBlock(isOwner ? ['manager', 'office', 'viewer', 'owner'] : ['manager']),
            howTheyStart()
        ];
    }

    function label(text, count = null) {
        return el('div', { class: 'tt-label' }, [el('span', { text }), count ? el('span', { class: 'tt-count', text: count }) : null]);
    }

    /** A row that opens (people, invites). */
    function item({ avatar, title, subText, pill, bodyKids, foot = null, cls = '' }) {
        const main = el('span', { class: 'tt-row-main' }, [
            el('strong', { text: title }),
            subText ? el('small', { text: subText }) : null
        ]);
        if (!bodyKids) {
            return el('div', { class: `tt-item ${cls}` }, [el('div', { class: 'tt-row is-static' }, [avatar, main, pill]), foot]);
        }
        const bodyEl = el('div', { class: 'tt-item-body', hidden: true }, bodyKids);
        const row = el('button', { type: 'button', class: 'tt-row', 'aria-expanded': 'false' }, [
            avatar, main, pill, el('span', { class: 'tt-chev', 'aria-hidden': 'true' }, [icon('chevron-right')])
        ]);
        const wrap = el('div', { class: `tt-item ${cls}` }, [row, foot, bodyEl]);
        row.addEventListener('click', () => {
            const open = bodyEl.hidden;
            bodyEl.hidden = !open;
            wrap.classList.toggle('is-open', open);
            row.setAttribute('aria-expanded', String(open));
        });
        return wrap;
    }

    /** Under a name: the link on WhatsApp to their number, or by any other app (a computer copies it) (owner, 27 Dec 2026). */
    function shareRow(phone, text, mainLabel) {
        const canShare = typeof navigator.share === 'function';
        const other = btn(canShare ? 'Share' : 'Copy', {
            ic: canShare ? 'share-2' : 'copy', cls: 'tt-share-any',
            onclick: async () => {
                try {
                    if (canShare) await navigator.share({ text });
                    else { await navigator.clipboard.writeText(text); say('Copied. Paste it in a message to them.', true); }
                } catch (err) {
                    if (err?.name !== 'AbortError') say('This phone did not allow it. Use WhatsApp.');
                }
            }
        });
        return el('div', { class: 'tt-share' }, [
            btn(mainLabel, { kind: 'soft', ic: 'message-circle', cls: 'tt-share-wa', href: `https://wa.me/${String(phone || '').replace(/\D/g, '')}?text=${encodeURIComponent(text)}` }),
            other
        ]);
    }

    /** How the added person starts: always on the page, the owner tells them the same. */
    const howTheyStart = () => el('div', { class: 'tt-card tt-start' }, [
        el('strong', { text: 'How they start' }),
        el('ol', {}, ['They tap your link', 'Sign in with Google', 'Tap Accept'].map((t, n) => el('li', {}, [el('b', { text: String(n + 1), 'aria-hidden': 'true' }), el('span', { text: t })])))
    ]);

    const avatarOf = (name, cls = '') => el('span', { class: `tt-avatar ${cls}`, 'aria-hidden': 'true', text: initial(name) });
    const pillOf = (text, cls) => el('span', { class: `tt-pill ${cls}`, text });

    /** "+ Add person" button that opens the one add-person form in place. */
    function addPersonBlock(roles) {
        const panel = el('div', { class: 'tt-add-panel', hidden: true });
        const open = el('button', {
            type: 'button', class: 'tt-btn is-pri tt-addperson is-big',
            onclick: () => {
                panel.replaceChildren(addPersonForm({ roles, onCancel: () => { panel.hidden = true; open.hidden = false; } }));
                panel.hidden = false;
                open.hidden = true;
                paintIcons();
                panel.querySelector('input')?.focus();
            }
        }, [icon('user-plus'), el('span', { text: 'Add person' })]);
        return el('div', {}, [open, panel]);
    }

    /** "Rig 1, Rig 2 + 4 more" of a person or an invitation. */
    const rigNamesOf = (ids) => { const live = team.rigs.filter((r) => !r.archived); return rigNames(live.filter((r) => (ids || []).includes(r.id)).map((r) => r.name), { all: live.length }); };

    // ----- a person (member) -----
    function personItem(m) {
        const name = `${m.name || m.email || 'Staff'}${m.is_me ? ' (you)' : ''}`;
        const contact = m.phone ? showPhone(m.phone) : m.email || '';
        const onRigs = (m.role === 'manager' || m.role === 'driver') ? rigNamesOf(m.rig_ids) : m.role === 'viewer' ? openedText(m.seen_at) : '';
        const subText = [m.is_creator ? 'Started the company' : '', onRigs, contact, shortDate(m.joined) && `Joined ${shortDate(m.joined)}`].filter(Boolean).join(' · ');
        const pill = pillOf(ROLE_LABEL[m.role] || m.role, `is-${m.role}`);
        // You cannot change yourself here, and nobody else can change the person who started the company.
        if (m.is_me || m.is_creator) return item({ cls: 'is-wrap2', avatar: avatarOf(m.name || m.email, `is-r-${m.role}`), title: name, subText, pill });

        const i = m.user_id;
        const isOwner = (team.my_role || 'owner') === 'owner';
        const view = m.role === 'viewer';
        let role = m.role === 'driver' ? 'manager' : m.role;
        const help = el('p', { class: 'tt-hint', text: ROLE_INFO[role]?.text || '' });
        const chips = rigChips(team.rigs, m.rig_ids || [], `ttRigs${i}`);
        const rigsBlock = el('div', { class: 'tt-block' }, [el('span', { class: 'tt-mini', text: 'Works on' }), chips]);
        const perms = permChecks(m.perms || {}, `ttPerms${i}`);
        const permsBlock = el('div', { class: 'tt-block' }, [el('span', { class: 'tt-mini', text: 'What can they do?' }), perms]);
        const seeing = viewPart(team.rigs, view ? { perms: m.perms || {}, rigIds: m.rig_ids || [] } : {}, `ttView${i}`);
        const showFor = (r) => { rigsBlock.hidden = r !== 'manager'; permsBlock.hidden = r !== 'office'; seeing.el.hidden = r !== 'viewer'; };
        // Office staff (with "team") change managers' rigs only; the owner chooses roles.
        const roleTicks = {};
        const seg = isOwner ? el('div', { class: 'tt-seg is-roles', role: 'radiogroup', 'aria-label': 'Role' }, ['manager', 'office', 'viewer', 'owner'].map((r) => {
            const input = roleTicks[r] = el('input', { type: 'radio', name: `ttRole${i}`, value: r, checked: r === role });
            input.addEventListener('change', () => { role = r; help.textContent = ROLE_INFO[r]?.text || ''; showFor(r); });
            return el('label', {}, [input, el('span', { text: ROLE_LABEL[r] })]);
        })) : null;
        showFor(role);
        const remove = () => app.confirmDeleteModal({
            title: view ? 'Stop access?' : 'Remove from team?',
            subtitle: view ? 'They see nothing from their next sync' : 'They lose access on their next sync',
            itemLabel: m.name || m.email,
            message: view ? 'Your bills stay as they are. You can invite them again later.' : 'The bills they made stay in your bill book. You can invite them again later.',
            confirmBtnLabel: view ? 'Stop access' : 'Remove',
            onConfirm: () => run(() => rpc('drillrig_set_member', {
                p_company: company, p_user: m.user_id, p_role: m.role, p_rig_ids: [], p_active: false
            }), view ? 'Access stopped' : 'Removed from the team')
        });
        // View only (canvas screen 7): what they see now and three buttons; the form opens under them.
        const formEl = el('div', { hidden: view }, []);
        const start = view ? el('div', { class: 'tt-block' }, [
            el('dl', { class: 'tt-facts' }, [
                el('dt', { text: 'Sees' }), el('dd', { text: VIEW_INFO.filter(([k]) => m.perms?.[k]).map((x) => x[2]).join(', ') || 'Nothing' }),
                el('dt', { text: 'Rigs' }), el('dd', { text: m.perms?.all_rigs ? 'All rigs' : rigNamesOf(m.rig_ids) || 'None' })
            ]),
            btn('Change what they see', { ic: 'pencil', cls: 'tt-wide', onclick: () => openForm('viewer') }),
            btn('Let them edit too', { ic: 'user-check', cls: 'tt-wide', onclick: () => openForm('office') }),
            btn('Stop access', { kind: 'danger', ic: 'user-minus', cls: 'tt-wide', onclick: remove })
        ]) : null;
        function openForm(r) {
            role = r; roleTicks[r].checked = true; help.textContent = ROLE_INFO[r].text; showFor(r);
            start.hidden = true; formEl.hidden = false;
        }
        formEl.append(...[
                el('div', { class: 'tt-block' }, [el('span', { class: 'tt-mini', text: 'Role' }), seg, help]),
                rigsBlock,
                permsBlock,
                seeing.el,
                el('div', { class: 'tt-acts' }, [
                    btn('Save', {
                        kind: 'pri', ic: 'check',
                        onclick: () => {
                            const v = role === 'viewer' ? seeing.value() : null;
                            if (v?.error) { say(v.error); return; }
                            const rigIds = v ? v.rigIds : role === 'manager' ? checkedIds(chips, `ttRigs${i}`) : [];
                            if (role === 'manager' && !rigIds.length) { say('Choose at least one rig'); return; }
                            const args = { p_company: company, p_user: m.user_id, p_role: role, p_rig_ids: rigIds, p_active: true };
                            if (v) args.p_perms = v.perms;
                            if (role === 'office') args.p_perms = permsOf(perms, `ttPerms${i}`);
                            run(() => rpc('drillrig_set_member', args),
                                `${m.name || 'Updated'}: saved. Their phone changes on its next sync.`);
                        }
                    }),
                    m.phone ? el('a', { class: 'tt-btn', href: `tel:${m.phone}` }, [icon('phone'), el('span', { text: 'Call' })]) : null,
                    view ? btn('Cancel', { onclick: () => { formEl.hidden = true; start.hidden = false; } }) : btn('Remove', { kind: 'danger', ic: 'user-minus', onclick: remove })
                ])
        ]);
        return item({ cls: 'is-wrap2', avatar: avatarOf(m.name || m.email, `is-r-${m.role}`), foot: shareRow(m.phone, memberText(m), 'Send app link'), title: name, subText, pill, bodyKids: [start, formEl].filter(Boolean) });
    }

    // ----- an invitation: waiting / rejected / expired -----
    function inviteItem(iv) {
        const who = iv.name || (iv.phone ? showPhone(iv.phone) : iv.email);
        const days = iv.expires_at ? Math.ceil((Date.parse(iv.expires_at) - Date.now()) / 864e5) : null;
        const expired = !iv.declined && (iv.expired || (days !== null && days <= 0));
        const open = !iv.declined && !expired;
        const state = iv.declined ? { pill: 'Rejected', cls: 'is-bad', ic: 'x', text: 'They rejected the invitation.' }
            : expired ? { pill: 'Expired', cls: 'is-muted', ic: 'clock', text: 'The link expired. Remove it and invite again.' }
                : { pill: 'Waiting', cls: 'is-warn', ic: 'clock', text: iv.code ? `Waiting for them to tap Accept · link works ${days} more day${days === 1 ? '' : 's'}.` : 'Waiting for them to sign in with this Gmail and tap Accept.' };
        const contact = iv.name ? (iv.phone ? showPhone(iv.phone) : iv.email) : '';
        const link = iv.code ? `${appUrl()}?join=${iv.code}` : appUrl();
        const text = iv.code ? inviteText(iv.name, link) : inviteMessage(iv.email);
        return item({
            cls: `is-invite is-wrap2 ${state.cls}`,
            avatar: el('span', { class: `tt-avatar ${state.cls}`, 'aria-hidden': 'true' }, [icon(state.ic)]),
            title: who,
            subText: [ROLE_LABEL[iv.role] || iv.role, iv.role === 'manager' || (iv.role === 'viewer' && iv.rig_ids?.length) ? rigNamesOf(iv.rig_ids) : '', contact].filter(Boolean).join(' · '),
            pill: pillOf(state.pill, state.cls),
            // Office staff do not get the code of some invitations (0037): then there is no link to send.
            foot: open && (iv.code || iv.email) ? shareRow(iv.phone, text, 'Send link again') : null,
            bodyKids: [
                el('p', { class: 'tt-hint', text: state.text }),
                el('div', { class: 'tt-acts' }, [
                    btn(open ? 'Cancel invite' : 'Remove', {
                        kind: 'danger', ic: open ? 'x' : 'trash-2',
                        onclick: () => run(() => rpc('drillrig_revoke_invite', { p_company: company, p_invite: iv.id }), open ? 'Invite cancelled' : null)
                    })
                ])
            ]
        });
    }

    // ----- add a person: mobile (shows who it is) + name, or Gmail; role -----
    function addPersonForm({ roles, onCancel }) {
        let role = roles[0];
        let byEmail = false;
        let blocked = false;
        const uid = Math.random().toString(36).slice(2, 7);
        const nameIn = el('input', { type: 'text', id: `ttName${uid}`, placeholder: 'e.g. Murugan', maxlength: '80', autocomplete: 'off', class: 'tt-input' });
        const mobile = phoneBox(app, `ttPhone${uid}`, { placeholder: '98427 12345' });
        const phoneIn = mobile.input;
        const email = el('input', { type: 'email', id: `ttEmail${uid}`, placeholder: 'their.name@gmail.com', autocomplete: 'off', class: 'tt-input', inputmode: 'email' });
        const found = el('div', { class: 'tt-found', hidden: true, 'aria-live': 'polite' });
        const sendBtn = btn('Send on WhatsApp', { kind: 'pri', ic: 'send' });
        const perms = roles.includes('office') ? permChecks(DEFAULT_OFFICE_PERMS, `ttNewPerms${uid}`) : null;
        const liveRigs = team.rigs.filter((r) => !r.archived);
        // Managers pick their rig(s) here; one rig = ticked already.
        const rigPick = roles.includes('manager') ? rigChips(team.rigs, liveRigs.length === 1 ? [liveRigs[0].id] : [], `ttNewRigs${uid}`) : null;
        const rigBlock = rigPick ? el('div', { class: 'tt-block' }, [el('span', { class: 'tt-mini', text: 'Which rig?' }), rigPick]) : null;
        const permBlock = perms ? el('div', { class: 'tt-block' }, [el('span', { class: 'tt-mini', text: 'What can they do?' }), perms]) : null;
        const seeing = roles.includes('viewer') ? viewPart(team.rigs, {}, `ttNewView${uid}`) : null;
        const showRole = () => { if (rigBlock) rigBlock.hidden = role !== 'manager'; if (permBlock) permBlock.hidden = role !== 'office'; if (seeing) seeing.el.hidden = role !== 'viewer'; };
        const extra = () => (role === 'viewer' ? { p_perms: seeing.value().perms } : role === 'office' && perms ? { p_perms: permsOf(perms, `ttNewPerms${uid}`) } : {});
        const setSendLabel = () => { sendBtn.querySelector('span').textContent = byEmail ? 'Send invite' : 'Send on WhatsApp'; };

        // Who is this number? (owner-only lookup, migration 0012; quietly skipped on an older server)
        let lookupTimer = null;
        let lookupFor = '';
        let autoName = '';
        const showFound = (kind, iconName, title, text) => {
            found.hidden = !kind;
            found.className = `tt-found ${kind ? `is-${kind}` : ''}`;
            found.replaceChildren(...(kind ? [
                el('span', { class: 'tt-found-ic' }, [icon(iconName)]),
                el('span', { class: 'tt-found-txt' }, [title ? el('strong', { text: title }) : null, el('span', { text })])
            ] : []));
            paintIcons();
        };
        const lookup = async () => {
            const digits = dialMobile(mobile.value);
            blocked = false;
            sendBtn.disabled = false;
            if (!digits) { lookupFor = ''; showFound(null); return; }
            if (lookupFor === digits) return;
            lookupFor = digits;
            let r;
            try {
                r = await rpc('drillrig_phone_lookup', { p_company: company, p_phone: digits });
            } catch { showFound(null); return; }
            if (lookupFor !== digits || !r) return; // typed on
            const nm = r.name || '';
            if (r.is_me) { blocked = true; showFound('bad', 'circle-alert', 'This is your own number', 'Enter the mobile number of the person you want to add.'); }
            else if (r.member_role) { blocked = true; showFound('warn', 'user-check', nm || 'Already in your team', `Already in your team as ${ROLE_LABEL[r.member_role] || r.member_role}. Tap their name in the list to change their rig.`); }
            else if (r.found) {
                showFound('ok', 'badge-check', nm || 'Uses DrillRig', r.invited ? 'Uses DrillRig. Already invited and waiting; sending again makes a new link.' : 'Uses DrillRig. They will see your invitation and tap Accept.');
                if (nm && (!nameIn.value.trim() || nameIn.value === autoName)) { nameIn.value = nm; autoName = nm; }
            } else showFound('new', 'smartphone', null, r.invited ? 'Already invited and waiting. Sending again makes a new link.' : 'Not on DrillRig yet. They get a WhatsApp link to open it and sign in.');
            sendBtn.disabled = blocked;
        };
        phoneIn.addEventListener('input', () => { clearTimeout(lookupTimer); lookupTimer = setTimeout(lookup, 350); });

        const phoneBlock = el('div', { class: 'tt-block' }, [
            el('div', { class: 'tt-field' }, [el('label', { for: `ttPhone${uid}`, text: 'Mobile number (WhatsApp)' }), mobile.el]),
            found,
            el('div', { class: 'tt-field' }, [el('label', { for: `ttName${uid}`, text: 'Name' }), nameIn])
        ]);
        const emailBlock = el('div', { class: 'tt-block', hidden: true }, [
            el('div', { class: 'tt-field' }, [el('label', { for: `ttEmail${uid}`, text: 'Their Google (Gmail) address' }), email]),
            el('p', { class: 'tt-hint', text: 'When they sign in to DrillRig with this Gmail, they see your invitation and tap Accept.' })
        ]);
        const switchBtn = el('button', { type: 'button', class: 'tt-link', text: 'Invite by Gmail address instead' });
        switchBtn.addEventListener('click', () => {
            byEmail = !byEmail;
            phoneBlock.hidden = byEmail;
            emailBlock.hidden = !byEmail;
            sendBtn.disabled = !byEmail && blocked;
            setSendLabel();
            switchBtn.textContent = byEmail ? 'Invite by mobile number instead' : 'Invite by Gmail address instead';
        });
        sendBtn.addEventListener('click', () => {
            const v0 = role === 'viewer' ? seeing.value() : null;
            if (v0?.error) { say(v0.error); return undefined; }
            const rigIds = v0 ? v0.rigIds : role !== 'manager' ? [] : checkedIds(rigPick, `ttNewRigs${uid}`);
            if (role === 'manager' && !rigIds.length) { say('Choose their rig'); return undefined; }
            const names = rigNames(team.rigs.filter((r) => rigIds.includes(r.id)).map((r) => r.name), { all: liveRigs.length });
            const where = names ? ` on ${names}` : '';
            if (byEmail) {
                if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.value.trim())) { say('Enter their Gmail address'); email.focus(); return undefined; }
                return run(() => rpc('drillrig_invite', { p_company: company, p_email: email.value, p_role: role, p_rig_ids: rigIds, ...extra() }),
                    `Invitation ready${where}. Ask them to open DrillRig, sign in with ${email.value.trim()} and tap Accept.`);
            }
            const number = dialMobile(mobile.value);
            if (!number) { say(mobileHelp(mobile.value)); phoneIn.focus(); return undefined; }
            if (blocked) return undefined;
            // Open WhatsApp in the tap itself (pop-up blockers), then fill it once the link is ready.
            const win = window.open('about:blank', '_blank');
            return run(async () => {
                let res;
                try {
                    res = await rpc('drillrig_invite_link', { p_company: company, p_phone: number, p_name: nameIn.value, p_role: role, p_rig_ids: rigIds, ...extra() });
                } catch (err) {
                    win?.close();
                    throw err;
                }
                const url = `https://wa.me/${String(res.phone || '').replace(/\D/g, '')}?text=${encodeURIComponent(inviteText(nameIn.value, `${appUrl()}?join=${res.code}`))}`;
                if (win) win.location.href = url; else window.location.href = url;
            }, `Invite sent to ${nameIn.value.trim() || showPhone(number)}${where}. They tap the link, sign in and tap Accept (link works 7 days).`);
        });
        showRole();
        return el('div', { class: 'tt-form' }, [
            el('div', { class: 'tt-form-head' }, [
                el('strong', { text: 'Add person' }),
                el('button', { type: 'button', class: 'tt-icon-btn is-sm', 'aria-label': 'Cancel', onclick: onCancel }, [icon('x')])
            ]),
            phoneBlock, emailBlock,
            roles.length > 1 ? el('span', { class: 'tt-mini', text: 'What will they do?' }) : null,
            roles.length > 1 ? roleCards(`ttRole${uid}`, roles, role, (r) => { role = r; showRole(); }) : el('p', { class: 'tt-hint', text: ROLE_INFO[roles[0]].text }),
            rigBlock,
            permBlock,
            seeing?.el,
            el('div', { class: 'tt-acts is-two' }, [btn('Cancel', { onclick: onCancel }), sendBtn]),
            switchBtn
        ]);
    }

    // Company-wide log of who changed what (migration 0004).
    function activityPage() {
        const list = el('div', { class: 'act-list', text: 'Loading…' });
        const more = btn('Show older', { cls: 'tt-wide' });
        more.hidden = true;
        let shown = [];
        const page = async (before) => {
            const entries = await fetchActivity({ limit: 30, before });
            if (entries === null) { if (!before) list.textContent = 'Could not load the activity. Check the internet and try again.'; return; }
            shown = shown.concat(entries);
            renderActivityList(list, shown, (x) => app.formatINR(x));
            more.hidden = entries.length < 30;
        };
        more.addEventListener('click', () => page(shown[shown.length - 1]?.id));
        page(null);
        return [el('div', { class: 'tt-card' }, [
            el('p', { class: 'tt-hint', text: 'Who created, edited, deleted or took payments on bills, from every phone.' }), list, more
        ])];
    }

    load();
}

function inviteText(name, link) {
    const hi = String(name || '').trim() ? `Hi ${String(name).trim()}, ` : '';
    return `${hi}you are invited to my DrillRig team (borewell billing app).\n\n1. Tap this link: ${link}\n2. Sign in with your Google account.\n3. Tap Accept.\n\nThe link works once, for 7 days.`;
}

/** For a person who is in the team already: where the app is and how to get in (new phone, or they forgot). */
function memberText(m) {
    const hi = String(m.name || '').trim() ? `Hi ${String(m.name).trim()}, ` : '';
    return `${hi}this is our DrillRig app (borewell billing).\n\n1. Open: ${appUrl()}\n2. Sign in with your Google account${m.email ? `: ${m.email}` : ' (the same one as before)'}.\n\nYou are already in our team, nothing more to do.`;
}

function inviteMessage(email) {
    const url = location.origin + location.pathname.replace(/[^/]*$/, '');
    return `You are invited to my DrillRig team. Open ${url}, sign in with Google using ${email} and tap Accept.`;
}
