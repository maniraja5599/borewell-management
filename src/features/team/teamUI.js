// Menu → "Team & Rigs" (owner, or office staff with "team"; cloud migrations 0003 + 0010 + 0011 (+ 0012)).
// Home (owner's pick A, 22 Dec 2026): three big tiles, each its own page —
//   Rigs       one line per rig → the rig's page (its people, vehicles, renew, archive)
//   App users  who can open DrillRig (owners, managers, office staff, invitations) + Add person
//   Rules      what managers and office staff may do (three switches)
// then Offers & referrals, Recent activity, and where workers without the app are (Menu → Staff).
// Plan days, vehicle counts and role help are NOT repeated here: the Menu has them.
// Invited people must Accept (or Reject) in their own app — see invitations.js.
// Every action is an owner-only server function; this file is only the screen.
import { ASK_RULES, askRuleOn } from '../approvals/approvalRules.js';
import { rigPlanStatus } from './rigPlan.js';
import { getSupabase } from '../../cloud/auth.js';
import { getAccess, hasRigs, onAccessChange, can } from '../../cloud/access.js';
import { syncNow } from '../../cloud/sync.js';
import { renewLink } from '../../config/plans.js';
import { fetchActivity, renderActivityList } from '../../cloud/activity.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { slot3d, svg3d } from '../../ui/icons3d.js';
import { ROLE_INFO } from './invitations.js';
import { STORAGE_KEYS } from '../../data/storage.js';
import { FEATURES } from '../../config/features.js';
import { gateOn, skipWho, SKIP_PROBLEMS } from '../work/workGate.js';
import { seg } from '../../ui/sheet.js';
import { paymentEditSettings, PAYMENT_EDIT_HOUR_CHOICES } from '../payments/paymentEditRules.js';
import { rewardsCard } from './rewards.js';
import { openAddRig } from './addRig.js';
import { openStaff } from '../workers/staffPage.js';
import { readVehicles } from '../units/unitsUI.js';
import { vehiclesOf, vehicleTitle } from '../units/unitMath.js';

const ROLE_LABEL = { owner: 'Owner', manager: 'Manager', office: 'Office staff', driver: 'Manager' };
/** What the owner can tick for office staff (server: drillrig.clean_perms, migration 0014). */
const PERM_INFO = [
    ['bills', 'Make bills & take payments', 'All rigs'],
    ['reports', 'See bills & reports', 'Bill book, dashboard'],
    ['workers', 'Workers & attendance', 'Operators, helpers, drivers'],
    ['stock', 'Stock & purchases', 'Bits, hammers, casing pipes'],
    ['expenses', 'Expenses & cash', 'Expenses, diesel, cash; tick hand-overs received'],
    ['agents', 'Agents & commission', 'Agents list, commission, money given to agents'],
    ['team', 'Add managers', 'Invite managers and change their rigs'],
    ['pnl', 'Profit & loss', 'Coming soon']
];
const DEFAULT_OFFICE_PERMS = { reports: true, workers: true, stock: true };
const showPhone = (p) => {
    const d = String(p || '').replace(/[^0-9+]/g, '');
    const m = d.match(/^\+91(\d{5})(\d{5})$/);
    return m ? `+91 ${m[1]} ${m[2]}` : d;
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

function rigStatus(rig) {
    const st = rigPlanStatus(rig);
    return { text: st.line, short: st.pill, cls: st.cls };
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
const permsOf = (root, name) => Object.fromEntries(checkedIds(root, name).map((k) => [k, true]));

/** Rig chips (tick the rigs this person works on). */
function rigChips(rigs, selected, name) {
    return el('div', { class: 'tt-chips', role: 'group', 'aria-label': 'Rigs' }, rigs.filter((r) => !r.archived).map((r) =>
        el('label', { class: 'tt-chip' }, [
            el('input', { type: 'checkbox', name, value: r.id, checked: selected.includes(r.id) }),
            icon('check', 'tt-chip-tick'),
            el('span', { text: r.name })
        ])));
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
            el('span', { class: 'tt-tile' }, [icon(c.icon)]),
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
        const rigs = a.rigs.filter((r) => !r.archived);
        const ended = rigs.filter((r) => !r.active).length;
        card.replaceChildren(
            slot3d('tt-tile', 'users', 34),
            el('span', { class: 'tt-entry-txt' }, [
                el('strong', { text: 'Team & Rigs' }),
                el('small', { text: `${rigs.map((r) => r.name).join(', ') || 'Rig 1'}${ended ? ` · ${ended} need renewal` : ' · app users, rules'}` })
            ]),
            el('span', { class: 'tt-chev', 'aria-hidden': 'true' }, [icon('chevron-right')])
        );
        paintIcons();
    };
    onAccessChange(renderCard);
    // The signed-in/out card toggles without an access change.
    new MutationObserver(renderCard).observe(document.getElementById('accSignedIn') || account, { attributes: true, attributeFilter: ['hidden'] });
    renderCard();
}

function openSheet(app) {
    const a = getAccess();
    if (!a) return;
    const company = a.companyId;
    const body = el('div', { class: 'tt-content' }, [el('p', { class: 'tt-loading', text: 'Loading team…' })]);
    const msg = el('div', { class: 'tt-msg', role: 'alert', hidden: true });
    const sub = el('p', { text: 'Rigs, app users and rules' });
    const title = el('h2', { id: 'tmTitle', text: 'Team & Rigs' });
    const headTile = el('span', { class: 'tt-tile is-head' });
    const close = () => { overlay.remove(); document.removeEventListener('keydown', onKey); };
    // Escape / phone back: one page back (rig → rigs → home), then close.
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

    // The pages: home → rigs → rig, home → users / rules / offers / activity / archived.
    let view = 'home';
    let rigOpen = null;
    const go = (next, rigId = null) => { view = next; rigOpen = rigId; say(''); render(); };
    function goBack() { go(view === 'rig' || view === 'archived' ? 'rigs' : 'home'); }
    const HEAD = {
        home: ['Team & Rigs', 'users'], rigs: ['Rigs', 'truck'], rig: ['Rig', 'truck'], archived: ['Archived rigs', 'truck'], users: ['App users', 'phone-user'],
        rules: ['Rules', 'key'], offers: ['Offers & referrals', 'gift'], activity: ['Recent activity', 'clock']
    };

    function render() {
        if (!team) return;
        const active = team.rigs.filter((r) => !r.archived);
        const archived = team.rigs.filter((r) => r.archived);
        const activeIds = new Set(active.map((r) => r.id));
        const isOwner = (team.my_role || 'owner') === 'owner';
        const onRig = (role) => role !== 'owner' && role !== 'office';
        const hasRig = (x) => (x.rig_ids || []).some((id) => activeIds.has(id));
        const noRig = team.members.filter((m) => onRig(m.role) && !hasRig(m));
        const noRigInvites = team.invites.filter((iv) => onRig(iv.role) && !hasRig(iv));
        const openInvites = team.invites.filter((iv) => !iv.declined && !iv.expired).length;
        const n = team.members.length;
        const people = `${n === 1 && !openInvites ? 'Only you' : `${n} ${n === 1 ? 'person' : 'people'}`}${openInvites ? ` · ${openInvites} invited` : ''}`;
        const rigCount = `${active.length} rig${active.length === 1 ? '' : 's'}`;
        const rig = view === 'rig' ? active.find((r) => r.id === rigOpen) : null;
        if (view === 'rig' && !rig) view = 'rigs';
        if (view === 'archived' && !archived.length) view = 'rigs';
        const [name, art] = HEAD[view];
        title.textContent = rig ? rig.name : name;
        headTile.innerHTML = svg3d(art, 30);
        headTile.classList.add('is-3d');
        sub.textContent = {
            home: `${rigCount} · ${people[0].toLowerCase()}${people.slice(1)}`, rigs: rigCount, rig: rig ? `Bills ${rig.bill_prefix}-1, ${rig.bill_prefix}-2 …` : '',
            archived: 'Their bills stay in the bill book', users: `${people} · who can use the app`, rules: 'What managers and office staff can do',
            offers: 'Codes and free days', activity: 'Who did what, from every phone'
        }[view];
        const pages = {
            home: () => homePage({ active, isOwner, people, waiting: noRig.length + noRigInvites.length }),
            rigs: () => [
                el('div', { class: 'tt-card tt-lines' }, [...active.map((r) => rigRow(r)), isOwner ? addRigLine() : null]),
                isOwner && archived.length ? el('div', { class: 'tt-card tr-rows' }, [moreRow('truck', `Archived rigs (${archived.length})`, 'Bills stay in the bill book', () => go('archived'))]) : null
            ],
            rig: () => rigPage(rig),
            archived: () => [el('div', { class: 'tt-card' }, archived.map(archivedRow))],
            users: () => usersPage({ hasRig, onRig, noRig, noRigInvites, isOwner }),
            rules: () => [paymentEditCard(app), FEATURES.workDetails ? workGateCard(app) : null, FEATURES.workDetails ? workEditCard(app) : null, ...askRulesCards(app)],
            offers: () => [rewardsCard({ company, app, onChanged: () => { syncNow(); load(); } })],
            activity: () => activityPage()
        };
        const back = view === 'home' ? null : el('button', { type: 'button', class: 'tt-backrow', onclick: goBack }, [icon('chevron-left'), el('span', { text: view === 'rig' || view === 'archived' ? 'All rigs' : 'Team & Rigs' })]);
        body.replaceChildren(...[back, ...pages[view]()].filter(Boolean));
        body.dataset.view = view;
        scroller.scrollTo?.({ top: 0 });
        paintIcons();
    }

    const chev = () => el('span', { class: 'tt-chev', 'aria-hidden': 'true' }, [icon('chevron-right')]);
    const bigTile = (key, art, name, lines, onclick) => el('button', { type: 'button', class: 'tr-tile', 'data-go': key, onclick }, [
        slot3d('tr-ic', art, 54), el('span', { class: 'tr-t' }, [el('strong', { text: name }), ...lines.filter(Boolean)]), chev()
    ]);
    const moreRow = (art, name, text, onclick) => el('button', { type: 'button', class: 'tr-row', onclick }, [
        slot3d('tr-ic', art, 36), el('span', { class: 'tr-t' }, [el('strong', { text: name }), el('small', { text })]), chev()
    ]);

    function homePage({ active, isOwner, people, waiting }) {
        const ended = active.filter((r) => rigStatus(r).cls !== 'ok').length;
        const small = (text, cls = '') => el('small', { class: cls, text });
        return [
            bigTile('rigs', 'truck', 'Rigs', [small(active.map((r) => r.name).join(' · ')), ended ? small(`${ended} need${ended === 1 ? 's' : ''} renewal soon`, 'is-warn') : null], () => go('rigs')),
            bigTile('users', 'phone-user', 'App users', [small(`${people} · who can use the app`), waiting ? small(`${waiting} not on a rig yet`, 'is-warn') : null], () => go('users')),
            isOwner ? bigTile('rules', 'key', 'Rules', [small('What managers and office staff can do')], () => go('rules')) : null,
            el('div', { class: 'tt-card tr-rows' }, [
                isOwner ? moreRow('gift', 'Offers & referrals', 'Codes and free days', () => go('offers')) : null,
                moreRow('clock', 'Recent activity', 'Who did what', () => go('activity'))
            ]),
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
            firstTime ? el('div', { class: 'tt-card tt-first' }, [
                el('strong', { text: 'Add your manager' }),
                el('span', { text: 'Their bills come under your rig, on your phone too. 1 minute: mobile number → WhatsApp → they tap Accept.' })
            ]) : null,
            addPersonBlock(isOwner ? ['manager', 'office', 'owner'] : ['manager'])
        ];
    }

    function label(text, count = null) {
        return el('div', { class: 'tt-label' }, [el('span', { text }), count ? el('span', { class: 'tt-count', text: count }) : null]);
    }

    /** A row that opens (people, invites). */
    function item({ avatar, title, subText, pill, bodyKids, cls = '' }) {
        const main = el('span', { class: 'tt-row-main' }, [
            el('strong', { text: title }),
            subText ? el('small', { text: subText }) : null
        ]);
        if (!bodyKids) {
            return el('div', { class: `tt-item ${cls}` }, [el('div', { class: 'tt-row is-static' }, [avatar, main, pill])]);
        }
        const bodyEl = el('div', { class: 'tt-item-body', hidden: true }, bodyKids);
        const row = el('button', { type: 'button', class: 'tt-row', 'aria-expanded': 'false' }, [
            avatar, main, pill, el('span', { class: 'tt-chev', 'aria-hidden': 'true' }, [icon('chevron-right')])
        ]);
        const wrap = el('div', { class: `tt-item ${cls}` }, [row, bodyEl]);
        row.addEventListener('click', () => {
            const open = bodyEl.hidden;
            bodyEl.hidden = !open;
            wrap.classList.toggle('is-open', open);
            row.setAttribute('aria-expanded', String(open));
        });
        return wrap;
    }

    const avatarOf = (name, cls = '') => el('span', { class: `tt-avatar ${cls}`, 'aria-hidden': 'true', text: initial(name) });
    const pillOf = (text, cls) => el('span', { class: `tt-pill ${cls}`, text });

    // ----- Rigs box: one line per rig (who runs it, bill numbers); tap = the rig page -----
    function rigRow(r) {
        const st = rigStatus(r);
        const people = team.members.filter((m) => m.role !== 'owner' && m.role !== 'office' && (m.rig_ids || []).includes(r.id));
        const waiting = team.invites.filter((iv) => iv.role !== 'owner' && iv.role !== 'office' && !iv.declined && (iv.rig_ids || []).includes(r.id));
        const who = people.length ? people.map((m) => m.name || m.email).slice(0, 2).join(', ') + (people.length > 2 ? ` +${people.length - 2}` : '')
            : waiting.length ? `${waiting[0].name || 'Invite'} (invited)` : '';
        const bills = `bills ${r.bill_prefix}-1, ${r.bill_prefix}-2 …`;
        return el('button', { type: 'button', class: 'tt-rigline', onclick: () => go('rig', r.id) }, [
            slot3d('tr-ic', 'truck', 36),
            el('span', { class: 'tt-rig-txt' }, [el('strong', { text: r.name }), el('small', { text: who ? `${who} · ${bills}` : bills[0].toUpperCase() + bills.slice(1) })]),
            // Plan days live in the Menu plan chip; here only when it needs action.
            st.cls === 'ok' ? null : pillOf(st.short, `is-${st.cls}`),
            el('span', { class: 'tt-chev', 'aria-hidden': 'true' }, [icon('chevron-right')])
        ]);
    }

    // ----- a rig page: name (✎), its people, add a person to it, vehicles link, renew / archive -----
    function rigPage(r) {
        const st = rigStatus(r);
        const people = team.members.filter((m) => m.role !== 'owner' && m.role !== 'office' && (m.rig_ids || []).includes(r.id));
        const invites = team.invites.filter((iv) => iv.role !== 'owner' && iv.role !== 'office' && (iv.rig_ids || []).includes(r.id));
        const isOwner = (team.my_role || 'owner') === 'owner';
        const firstRig = isOwner && r.is_default && /^rig\s*1$/i.test(String(r.name).trim());
        const editor = rigEditor(r);
        const editBtn = el('button', {
            type: 'button', class: 'tt-icon-btn', 'aria-label': `Edit ${r.name}`, title: 'Edit rig',
            onclick: () => { editor.hidden = !editor.hidden; editBtn.classList.toggle('is-on', !editor.hidden); }
        }, [icon('pencil')]);
        const activeCount = team.rigs.filter((x) => !x.archived).length;
        const line = (ic, text, attrs, cls = '') => el(attrs.href ? 'a' : 'button', { type: attrs.href ? null : 'button', class: `tt-rigline is-plain ${cls}`, ...attrs, ...(attrs.href ? { target: '_blank', rel: 'noopener' } : {}) }, [
            icon(ic), el('span', { class: 'tt-rig-txt' }, [el('strong', { text })]), el('span', { class: 'tt-chev', 'aria-hidden': 'true' }, [icon('chevron-right')])
        ]);
        return [
            el('div', { class: 'tt-card tt-rig' }, [
                el('div', { class: 'tt-rig-head' }, [
                    slot3d('tr-ic', 'truck', 40),
                    el('div', { class: 'tt-rig-txt' }, [el('strong', { text: r.name }), el('small', { text: `Bills ${r.bill_prefix}-1, ${r.bill_prefix}-2 …` })]),
                    isOwner ? editBtn : null
                ]),
                st.cls === 'ok' ? null : el('div', { class: 'tt-rig-meta' }, [pillOf(st.text, `is-${st.cls}`)]),
                firstRig ? el('p', { class: 'tt-note is-tip' }, [icon('lightbulb'), el('span', { text: 'We made this rig when you signed up. Tap the pencil to change the name to your lorry number.' })]) : null,
                editor
            ]),
            label('People on this rig', String(people.length + invites.length)),
            el('div', { class: 'tt-card' }, [
                el('div', { class: 'tt-list' }, [
                    ...people.map((m) => personItem(m, { hideRigs: true })),
                    ...invites.map((iv) => inviteItem(iv)),
                    people.length || invites.length ? null : el('p', { class: 'tt-empty', text: 'No manager yet. Only you bill on this rig.' })
                ])
            ]),
            addPersonBlock(['manager'], r),
            vehiclesLine(r),
            isOwner ? el('div', { class: 'tt-card tt-lines' }, [
                line('refresh-cw', 'Renew this rig', { href: renewLink({ companyName: getAccess()?.companyName, rigName: r.name, rigId: r.id }) }),
                activeCount > 1 ? line('archive', 'Archive rig', { onclick: () => archiveRig(r) }, 'is-danger') : null
            ]) : null
        ];
    }

    function archiveRig(r) {
        app.confirmDeleteModal({
            title: 'Archive this rig?',
            subtitle: 'No new bills on it',
            itemLabel: r.name,
            message: 'Its bills stay in the bill book. People on this rig cannot make new bills on it. You can restore it later.',
            confirmBtnLabel: 'Archive',
            onConfirm: () => run(() => rpc('drillrig_archive_rig', { p_company: company, p_rig: r.id, p_archived: true }), 'Rig archived. Its bills stay in the bill book.')
        });
    }

    /** "+ Add person" button that opens the one add-person form in place. */
    function addPersonBlock(roles, rig = null) {
        const panel = el('div', { class: 'tt-add-panel', hidden: true });
        const open = el('button', {
            type: 'button', class: rig ? 'tt-dashed tt-addperson' : 'tt-btn is-pri tt-addperson is-big',
            onclick: () => {
                panel.replaceChildren(addPersonForm({ rig, roles, onCancel: () => { panel.hidden = true; open.hidden = false; } }));
                panel.hidden = false;
                open.hidden = true;
                paintIcons();
                panel.querySelector('input')?.focus();
            }
        }, [icon('user-plus'), el('span', { text: rig ? 'Add person to this rig' : 'Add person' })]);
        return el('div', {}, [open, panel]);
    }

    // Vehicles & machines of this rig (rig units, 11 Dec 2026): one line, tap = the list.
    function vehiclesLine(r) {
        if (!app.openVehicles) return null;
        const list = readVehicles();
        const mine = vehiclesOf(list, r.id);
        const text = mine.length ? mine.slice(0, 3).map((v) => v.number || vehicleTitle(v, list)).join(' · ') + (mine.length > 3 ? ` +${mine.length - 3}` : '') : 'Add rig, support vehicle, bike, compressor';
        // A link to the Menu → Vehicles screen (filtered to this rig), not a second copy of it.
        return el('button', { type: 'button', class: 'un-rig-line', onclick: () => app.openVehicles({ rigId: r.id }) }, [
            slot3d('tr-ic', 'truck', 28), el('span', {}, ['Vehicles of this rig ', el('small', { text })]), icon('chevron-right')
        ]);
    }

    function rigEditor(r) {
        const uid = r.id.slice(0, 6);
        const nameIn = el('input', { type: 'text', id: `ttRn${uid}`, value: r.name, maxlength: '60', class: 'tt-input' });
        const prefixIn = el('input', {
            type: 'text', id: `ttRp${uid}`, value: r.bill_prefix, maxlength: '6', class: 'tt-input tt-prefix',
            disabled: r.is_default, title: r.is_default ? 'The first rig uses the prefix from Settings → Company' : null
        });
        return el('div', { class: 'tt-editor', hidden: true }, [
            el('div', { class: 'tt-fields' }, [
                el('div', { class: 'tt-field' }, [el('label', { for: `ttRn${uid}`, text: 'Rig name / lorry number' }), nameIn]),
                el('div', { class: 'tt-field is-short' }, [el('label', { for: `ttRp${uid}`, text: 'Bill prefix' }), prefixIn])
            ]),
            r.is_default ? el('p', { class: 'tt-hint', text: 'This rig uses the bill prefix from Settings → Company profile.' }) : null,
            el('div', { class: 'tt-acts' }, [
                btn('Save', { kind: 'pri', ic: 'check', onclick: () => run(() => rpc('drillrig_save_rig', { p_company: company, p_rig: r.id, p_name: nameIn.value, p_prefix: prefixIn.value }), 'Rig saved') })
            ])
        ]);
    }

    // One "Add rig" form for Team & Rigs and Vehicles (addRig.js); a line at the end of the Rigs box.
    function addRigLine() {
        return el('button', { type: 'button', class: 'tt-rigline is-add', onclick: () => openAddRig(app, { onDone: () => load() }) }, [icon('plus'), el('span', { text: 'Add rig' })]);
    }

    // ----- a person (member) -----
    function personItem(m, { hideRigs = false } = {}) {
        const name = `${m.name || m.email || 'Staff'}${m.is_me ? ' (you)' : ''}`;
        const contact = m.phone ? showPhone(m.phone) : m.email || '';
        const rigNames = !hideRigs && (m.role === 'manager' || m.role === 'driver') ? team.rigs.filter((r) => !r.archived && (m.rig_ids || []).includes(r.id)).map((r) => r.name).join(', ') : '';
        const subText = [m.is_creator ? 'Started the company' : '', rigNames, contact].filter(Boolean).join(' · ');
        const pill = pillOf(ROLE_LABEL[m.role] || m.role, `is-${m.role}`);
        // You cannot change yourself here, and nobody else can change the person who started the company.
        if (m.is_me || m.is_creator) return item({ avatar: avatarOf(m.name || m.email), title: name, subText, pill });

        const i = m.user_id;
        const isOwner = (team.my_role || 'owner') === 'owner';
        let role = m.role === 'driver' ? 'manager' : m.role;
        const help = el('p', { class: 'tt-hint', text: ROLE_INFO[role]?.text || '' });
        const chips = rigChips(team.rigs, m.rig_ids || [], `ttRigs${i}`);
        const rigsBlock = el('div', { class: 'tt-block' }, [el('span', { class: 'tt-mini', text: 'Works on' }), chips]);
        const perms = permChecks(m.perms || {}, `ttPerms${i}`);
        const permsBlock = el('div', { class: 'tt-block' }, [el('span', { class: 'tt-mini', text: 'What can they do?' }), perms]);
        const showFor = (r) => { rigsBlock.hidden = r !== 'manager'; permsBlock.hidden = r !== 'office'; };
        // Office staff (with "team") change managers' rigs only; the owner chooses roles.
        const seg = isOwner ? el('div', { class: 'tt-seg', role: 'radiogroup', 'aria-label': 'Role' }, ['manager', 'office', 'owner'].map((r) => {
            const input = el('input', { type: 'radio', name: `ttRole${i}`, value: r, checked: r === role });
            input.addEventListener('change', () => { role = r; help.textContent = ROLE_INFO[r]?.text || ''; showFor(r); });
            return el('label', {}, [input, el('span', { text: ROLE_LABEL[r] })]);
        })) : null;
        showFor(role);
        return item({
            avatar: avatarOf(m.name || m.email), title: name, subText, pill,
            bodyKids: [
                el('div', { class: 'tt-block' }, [el('span', { class: 'tt-mini', text: 'Role' }), seg, help]),
                rigsBlock,
                permsBlock,
                el('div', { class: 'tt-acts' }, [
                    btn('Save', {
                        kind: 'pri', ic: 'check',
                        onclick: () => {
                            const rigIds = role === 'manager' ? checkedIds(chips, `ttRigs${i}`) : [];
                            if (role === 'manager' && !rigIds.length) { say('Choose at least one rig'); return; }
                            const args = { p_company: company, p_user: m.user_id, p_role: role, p_rig_ids: rigIds, p_active: true };
                            if (role === 'office') args.p_perms = permsOf(perms, `ttPerms${i}`);
                            run(() => rpc('drillrig_set_member', args),
                                `${m.name || 'Updated'}: saved. Their phone changes on its next sync.`);
                        }
                    }),
                    m.phone ? el('a', { class: 'tt-btn', href: `tel:${m.phone}` }, [icon('phone'), el('span', { text: 'Call' })]) : null,
                    btn('Remove', {
                        kind: 'danger', ic: 'user-minus',
                        onclick: () => app.confirmDeleteModal({
                            title: 'Remove from team?',
                            subtitle: 'They lose access on their next sync',
                            itemLabel: m.name || m.email,
                            message: 'The bills they made stay in your bill book. You can invite them again later.',
                            confirmBtnLabel: 'Remove',
                            onConfirm: () => run(() => rpc('drillrig_set_member', {
                                p_company: company, p_user: m.user_id, p_role: m.role, p_rig_ids: [], p_active: false
                            }), 'Removed from the team')
                        })
                    })
                ])
            ]
        });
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
        const waTo = iv.phone ? iv.phone.replace(/\D/g, '') : '';
        const text = iv.code ? inviteText(iv.name, link) : inviteMessage(iv.email);
        return item({
            cls: `is-invite ${state.cls}`,
            avatar: el('span', { class: `tt-avatar ${state.cls}`, 'aria-hidden': 'true' }, [icon(state.ic)]),
            title: who,
            subText: [ROLE_LABEL[iv.role] || iv.role, contact].filter(Boolean).join(' · '),
            pill: pillOf(state.pill, state.cls),
            bodyKids: [
                el('p', { class: 'tt-hint', text: state.text }),
                el('div', { class: 'tt-acts' }, [
                    open ? btn(waTo ? 'Send again' : 'Share link', { kind: 'soft', ic: 'message-circle', href: `https://wa.me/${waTo}?text=${encodeURIComponent(text)}` }) : null,
                    btn(open ? 'Cancel invite' : 'Remove', {
                        kind: 'danger', ic: open ? 'x' : 'trash-2',
                        onclick: () => run(() => rpc('drillrig_revoke_invite', { p_company: company, p_invite: iv.id }), open ? 'Invite cancelled' : null)
                    })
                ])
            ]
        });
    }

    // ----- add a person: mobile (shows who it is) + name, or Gmail; role -----
    function addPersonForm({ rig, roles, onCancel }) {
        let role = roles[0];
        let byEmail = false;
        let blocked = false;
        const uid = Math.random().toString(36).slice(2, 7);
        const nameIn = el('input', { type: 'text', id: `ttName${uid}`, placeholder: 'e.g. Murugan', maxlength: '80', autocomplete: 'off', class: 'tt-input' });
        const phoneIn = el('input', { type: 'tel', id: `ttPhone${uid}`, placeholder: '98427 12345', maxlength: '14', inputmode: 'numeric', autocomplete: 'off', class: 'tt-input' });
        const email = el('input', { type: 'email', id: `ttEmail${uid}`, placeholder: 'their.name@gmail.com', autocomplete: 'off', class: 'tt-input', inputmode: 'email' });
        const found = el('div', { class: 'tt-found', hidden: true, 'aria-live': 'polite' });
        const sendBtn = btn('Send on WhatsApp', { kind: 'pri', ic: 'send' });
        const perms = roles.includes('office') ? permChecks(DEFAULT_OFFICE_PERMS, `ttNewPerms${uid}`) : null;
        const liveRigs = team.rigs.filter((r) => !r.archived);
        // No rig given (main page): managers pick their rig(s) here; one rig = ticked already.
        const rigPick = !rig && roles.includes('manager') ? rigChips(team.rigs, liveRigs.length === 1 ? [liveRigs[0].id] : [], `ttNewRigs${uid}`) : null;
        const rigBlock = rigPick ? el('div', { class: 'tt-block' }, [el('span', { class: 'tt-mini', text: 'Which rig?' }), rigPick]) : null;
        const permBlock = perms ? el('div', { class: 'tt-block' }, [el('span', { class: 'tt-mini', text: 'What can they do?' }), perms]) : null;
        const showRole = () => { if (rigBlock) rigBlock.hidden = role !== 'manager'; if (permBlock) permBlock.hidden = role !== 'office'; };
        const extra = () => (role === 'office' && perms ? { p_perms: permsOf(perms, `ttNewPerms${uid}`) } : {});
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
            const digits = phoneIn.value.replace(/\D/g, '');
            const ten = digits.length === 10 || (digits.length === 12 && digits.startsWith('91'));
            blocked = false;
            sendBtn.disabled = false;
            if (!ten) { lookupFor = ''; showFound(null); return; }
            if (lookupFor === digits) return;
            lookupFor = digits;
            let r;
            try {
                r = await rpc('drillrig_phone_lookup', { p_company: company, p_phone: phoneIn.value });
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
            el('div', { class: 'tt-field' }, [el('label', { for: `ttPhone${uid}`, text: 'Mobile number (WhatsApp)' }), phoneIn]),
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
            const rigIds = role !== 'manager' ? [] : rig ? [rig.id] : checkedIds(rigPick, `ttNewRigs${uid}`);
            if (role === 'manager' && !rigIds.length) { say('Choose their rig'); return undefined; }
            const names = team.rigs.filter((r) => rigIds.includes(r.id)).map((r) => r.name).join(', ');
            const where = names ? ` on ${names}` : '';
            if (byEmail) {
                if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.value.trim())) { say('Enter their Gmail address'); email.focus(); return undefined; }
                return run(() => rpc('drillrig_invite', { p_company: company, p_email: email.value, p_role: role, p_rig_ids: rigIds, ...extra() }),
                    `Invitation ready${where}. Ask them to open DrillRig, sign in with ${email.value.trim()} and tap Accept.`);
            }
            const v = app.validateMobileNumber ? app.validateMobileNumber(phoneIn.value) : { valid: /^\d{10}$/.test(phoneIn.value.replace(/\D/g, '')), fullPhone: phoneIn.value };
            if (!v.valid) { say('Enter a valid 10-digit mobile number'); phoneIn.focus(); return undefined; }
            if (blocked) return undefined;
            // Open WhatsApp in the tap itself (pop-up blockers), then fill it once the link is ready.
            const win = window.open('about:blank', '_blank');
            return run(async () => {
                let res;
                try {
                    res = await rpc('drillrig_invite_link', { p_company: company, p_phone: v.fullPhone || phoneIn.value, p_name: nameIn.value, p_role: role, p_rig_ids: rigIds, ...extra() });
                } catch (err) {
                    win?.close();
                    throw err;
                }
                const url = `https://wa.me/${String(res.phone || '').replace(/\D/g, '')}?text=${encodeURIComponent(inviteText(nameIn.value, `${appUrl()}?join=${res.code}`))}`;
                if (win) win.location.href = url; else window.location.href = url;
            }, `Invite sent to ${nameIn.value.trim() || showPhone(v.fullPhone)}${where}. They tap the link, sign in and tap Accept (link works 7 days).`);
        });
        showRole();
        return el('div', { class: 'tt-form' }, [
            el('div', { class: 'tt-form-head' }, [
                el('strong', { text: rig ? `Add a manager to ${rig.name}` : 'Add person' }),
                el('button', { type: 'button', class: 'tt-icon-btn is-sm', 'aria-label': 'Cancel', onclick: onCancel }, [icon('x')])
            ]),
            phoneBlock, emailBlock,
            roles.length > 1 ? el('span', { class: 'tt-mini', text: 'What will they do?' }) : null,
            roles.length > 1 ? roleCards(`ttRole${uid}`, roles, role, (r) => { role = r; showRole(); }) : el('p', { class: 'tt-hint', text: ROLE_INFO[roles[0]].text }),
            rigBlock,
            permBlock,
            el('div', { class: 'tt-acts is-two' }, [btn('Cancel', { onclick: onCancel }), sendBtn]),
            switchBtn
        ]);
    }

    const archivedRow = (r) => el('div', { class: 'tt-arch' }, [
        el('div', { class: 'tt-rig-txt' }, [el('strong', { text: r.name }), el('small', { text: `Bills ${r.bill_prefix} · bills stay in the bill book` })]),
        btn('Restore', { ic: 'rotate-ccw', onclick: () => run(() => rpc('drillrig_archive_rig', { p_company: company, p_rig: r.id, p_archived: false }), 'Rig restored') })
    ]);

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

function inviteMessage(email) {
    const url = location.origin + location.pathname.replace(/[^/]*$/, '');
    return `You are invited to my DrillRig team. Open ${url}, sign in with Google using ${email} and tap Accept.`;
}
