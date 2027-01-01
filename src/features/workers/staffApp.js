// "Give the app" (owner, 25 Dec 2026, canvas board 21): a labourer or driver sees their own days and money on their
// own phone, every day. The owner sends a link on WhatsApp: no Gmail, no password. A manager who signs in already
// needs no link: the owner says which staff person they are.
//   openGiveApp     one person: what they see, may they say "I came today", the link, their family's phones, take back
//   appLine         one row on the person's page and under the staff form
//   staffAppCards   what waits, on the Notifications page: "I came today", details (board 24), "something is wrong"
import { webUrl } from '../../platform/iosApp.js';
import { rigById } from '../../cloud/access.js';
import { syncNow } from '../../cloud/sync.js';
import { currentUser } from '../../cloud/access.js';
import { el, btn, openSheet } from '../../ui/sheet.js';
import { lineRow, lineBox, lineBtn, lineSwitch, kvBox } from '../../ui/lineRow.js';
import { pickFrom } from '../../ui/ledger.js';
import { paintIcons } from '../../ui/icon.js';
import { svg3d } from '../../ui/icons3d.js';
import { showMobile, waMobile } from '../../core/phone.js';
import { shortDate } from '../tools/toolsMath.js';
import { STATUSES, isActive } from './attendanceMath.js';
import { inputOf, makeWorker, todayYmd, typeOf, workerLabel } from './workersMath.js';
import { spaced } from './aadhaar.js';
import { workerAvatar } from './workerLook.js';
import { readWorkers, saveWorkers } from './staffForm.js';
import { openStaffDays } from './staffPerson.js';
import { answerMarks, answerNote, appOf, appReady, canGive, newLink, noteNumber, refreshStaffApp, setSees, setSignedIn, signedPeople, staffNotes, stopFamily, takeBack, waitingMarks } from './staffAppStore.js';

const ROLE = { manager: 'Manager', office: 'Office staff' };
const STATUS = Object.fromEntries(STATUSES.map((s) => [s.key, s.label]));
const first = (w) => String(w?.name || 'them').trim().split(/\s+/)[0];
const findW = (id) => readWorkers().find((x) => x?.id === id) || null;
export const appUrl = () => webUrl();

/** "today" · "yesterday" · "12 Dec" */
export function dayWord(iso) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const n = Math.round((Date.parse(todayYmd()) - Date.parse(todayYmd(d))) / 864e5);
    return n <= 0 ? 'today' : n === 1 ? 'yesterday' : shortDate(todayYmd(d));
}
/** How it stands with one person's app: { text, tone }. */
export function appState(info, person = null) {
    if (!info || (!info.user && !info.opened && !info.sent)) return { text: info ? 'Link not opened in 7 days. Send a new one' : 'Not given yet', tone: '' };
    if (info.user) return { text: `In their Menu${person ? ` (${person.name})` : ''}`, tone: 'ok' };
    if (info.opened) return { text: `Last opened ${dayWord(info.seen || info.opened)}`, tone: 'ok' };
    return { text: `Link sent ${dayWord(info.sent)}, not opened yet`, tone: 'wait' };
}

export const linkText = (w, companyName, url) => [
    `Hi ${w.name},`, `You can see your days, salary and money${companyName ? ` at *${companyName}*` : ''} on your phone, every day.`,
    url, 'Open it on your own phone. The link works once, on one phone. No Gmail and no password needed.'
].join('\n\n');

/** The row on a person's page. null when there is nothing to say (not the owner, inactive, older server). */
export function appLine(app, w) {
    if (!canGive() || !isActive(w)) return null;
    const info = appOf(w.id);
    const s = appState(info, signedPeople().find((p) => p.id === info?.user));
    return lineBox([lineRow({ art: 'phone-user', title: info ? `${first(w)} has the app` : `${first(w)} can see this every day`, sub: info ? s.text : 'Days, salary and money on their own phone', end: lineBtn(info ? 'Open' : 'Give the app', () => openGiveApp(app, w.id), info ? '' : 'is-pri') })]);
}

/** added: right after "Add staff" (the same page says so first). onMore = "Add one more". */
export function openGiveApp(app, workerId, { added = false, onMore = null } = {}) {
    const w0 = findW(workerId);
    if (!w0 || !canGive()) return null;
    const sheet = openSheet({ title: added ? `${w0.name} is added` : `${first(w0)}'s own app`, sub: [typeOf(w0.type).label, w0.rigId ? rigById(w0.rigId)?.name : ''].filter(Boolean).join(' · '), ic: 'phone-user', onClose: () => window.removeEventListener('drillrig:staff-app-changed', draw) });
    window.addEventListener('drillrig:staff-app-changed', draw);
    const sees = { days: true, money: true, mark: false, ...pick(appOf(workerId)) };
    let link = '';
    let busy = false;
    function pick(info) { return info ? { days: info.days !== false, money: info.money !== false, mark: info.mark === true } : {}; }
    const run = async (fn, ok = '') => {
        if (busy) return false;
        busy = true; sheet.body.classList.add('is-busy');
        try { await fn(); if (ok) sheet.say(ok, true); return true; } catch (e) { sheet.say(e.message); return false; } finally { busy = false; sheet.body.classList.remove('is-busy'); draw(); }
    };
    const change = (k) => async (on) => {
        const was = sees[k];
        const next = { ...sees, [k]: on };
        if (!next.days && !next.money) { sheet.say('Days or money: one of them stays on.'); return false; }
        if (k === 'days' && !on) next.mark = false;
        if (k === 'mark' && on) next.days = true;
        Object.assign(sees, next);
        if (!appOf(workerId)) { draw(); return true; }
        const ok = await run(() => setSees(workerId, sees));
        if (!ok) sees[k] = was;
        return ok;
    };

    async function send() {
        const w = findW(workerId);
        if (!w || busy) return;
        const win = window.open('about:blank', '_blank'); // in the tap itself: a phone does not open WhatsApp later
        const ok = await run(async () => {
            const code = await newLink(workerId, sees, syncNow);
            link = `${appUrl()}?staff=${code}`;
            const url = `https://wa.me/${waMobile(w.phone)}?text=${encodeURIComponent(linkText(w, app?.brand?.companyName, link))}`;
            if (win) win.location.href = url; else window.location.href = url;
        }, `The link for ${w.name} is ready${w.phone ? '' : ': choose them in WhatsApp'}. It works once, for 7 days.`);
        if (!ok) win?.close();
    }
    async function copy() {
        try { await navigator.clipboard.writeText(link); sheet.say('Link copied.', true); } catch { sheet.say(link, true); }
    }
    function choosePerson(w) {
        pickFrom({
            title: `Which sign-in is ${first(w)}?`, sub: 'They find "My work" in their Menu', ic: 'users', value: appOf(workerId)?.user || '',
            options: [...signedPeople().map((p) => ({ key: p.id, label: p.name || 'No name', sub: ROLE[p.role] || '' })), { key: '', label: 'Nobody', sub: `${first(w)} does not sign in to DrillRig` }],
            onPick: (id) => { if ((appOf(workerId)?.user || '') !== id) run(() => setSignedIn(workerId, id || null, sees), id ? `${w.name} sees it in Menu, My work. No link needed.` : ''); }
        });
    }

    function draw() {
        const w = findW(workerId);
        if (!w || !sheet.body.isConnected) return;
        const info = appOf(workerId);
        const person = signedPeople().find((p) => p.id === info?.user) || null;
        const s = appState(info, person);
        const given = Boolean(info && (info.user || info.opened || info.sent));
        const same = !person && signedPeople().find((p) => p.name && p.name.trim().toLowerCase() === w.name.trim().toLowerCase());
        sheet.body.replaceChildren(...[
            given ? lineBox([lineRow({ art: 'phone-user', title: s.text, sub: info.user ? 'No link needed, they sign in already' : info.opened ? 'On one phone' : 'The link works once, for 7 days', end: link && !info.user ? lineBtn('Copy link', copy) : null }),
                info.family ? lineRow({ art: 'users', title: `${info.family} family phone${info.family > 1 ? 's' : ''}`, sub: 'They only look, they cannot change anything', end: lineBtn('Stop', () => run(() => stopFamily(workerId), 'The family phones are closed.')) }) : null])
                : el('p', { class: 'ln-p', text: `${first(w)} opens a link on their own phone and sees this every day. No Gmail, no password.` }),
            el('p', { class: 'su-lbl', text: `What can ${first(w)} see?` }),
            lineBox([
                lineRow({ art: 'calendar-check', title: 'Days', sub: 'Present, half day, absent', end: lineSwitch(sees.days, 'Days', change('days')) }),
                lineRow({ art: 'hand-coins', title: 'Money', sub: 'Salary, what was given, balance', end: lineSwitch(sees.money, 'Money', change('money')) })
            ]),
            lineBox([lineRow({ art: 'list-checks', title: `${first(w)} can say "I came today"`, sub: 'Counts only after your OK. Today and yesterday only.', end: lineSwitch(sees.mark, 'Can say I came today', change('mark')) })]),
            lineBox([lineRow({ art: 'key', title: 'Only their own page', sub: 'No bills, no rates, no other staff' }),
                signedPeople().length && !info?.opened ? lineRow({ art: 'users', title: person ? `${person.name} (${ROLE[person.role] || 'Team'})` : 'Uses DrillRig already?', sub: person ? 'Sees it in Menu, My work' : same ? `Is it ${same.name}, ${ROLE[same.role]}? Tap Choose` : 'A manager or office staff: no link needed', end: lineBtn(person ? 'Change' : 'Choose', () => choosePerson(w)) }) : null]),
            info?.user ? null : btn(info?.opened ? 'New phone? Send a new link' : given ? 'Send a new link on WhatsApp' : 'Send the link on WhatsApp', { kind: info?.opened ? '' : 'pri', ic: 'message-circle', cls: 'tt-wide su-big', onclick: send }),
            onMore ? btn('Add one more', { ic: 'user-plus', cls: 'tt-wide', onclick: () => { sheet.close(); onMore(); } }) : null,
            given ? btn('Take the app back', { kind: 'danger', cls: 'tt-wide', onclick: () => app.confirmDeleteModal({
                title: `Take the app back from ${w.name}?`, subtitle: 'You can give it again at any time', itemLabel: workerLabel(w), art: 'phone-user', confirmIcon: 'x', confirmBtnLabel: 'Take it back',
                message: 'Their page closes on every phone, their family\'s too. Attendance and money stay as they are.', onConfirm: () => run(async () => { await takeBack(workerId); link = ''; }, 'Taken back. The page is closed.')
            }) }) : btn(added ? 'Later' : 'Not now', { cls: 'tt-wide', onclick: () => sheet.close() }),
            el('p', { class: 'ln-p', text: `If ${first(w)} becomes inactive, the page closes by itself.` })
        ].filter(Boolean));
        paintIcons();
    }
    draw();
    return sheet;
}

/** Everybody at once: who has it, who not. */
export function openStaffApps(app) {
    const people = readWorkers().filter(isActive);
    pickFrom({
        title: 'Their own app', sub: `${people.filter((w) => appOf(w.id)).length} of ${people.length} have it`, ic: 'phone-user', find: 'Search name or ID', value: null,
        options: people.map((w) => { const i = appOf(w.id); return { key: w.id, label: workerLabel(w), sub: appState(i, signedPeople().find((p) => p.id === i?.user)).text, pic: workerAvatar(w, 'tt-avatar', 30) }; })
            .sort((a, b) => Number(Boolean(appOf(a.key))) - Number(Boolean(appOf(b.key)))),
        onPick: (id) => openGiveApp(app, id)
    });
}

// ── What waits (Notifications page) ──
const MANY = 6;
let showAll = false;
const say = (app, t) => app.showToast?.(t);

async function answer(app, list, yes, card) {
    card?.classList.add('is-busy');
    try {
        const n = await answerMarks(app, list, yes, currentUser());
        say(app, !n ? 'ℹ️ Answered already' : yes ? (n === 1 ? `✅ ${list[0].worker.name}: ${STATUS[list[0].status]}` : `✅ ${n} days marked`) : `${list[0].worker.name} is told it is not right`);
    } catch (e) { card?.classList.remove('is-busy'); say(app, `⚠️ ${e.message}`); }
}
const markWords = (m) => `${STATUS[m.status]}, ${m.day === todayYmd() ? 'today' : shortDate(m.day)}`;

function cameCard(app) {
    const list = waitingMarks();
    if (!list.length) return null;
    const card = el('div', { class: 'ak-card st-came' });
    const shown = showAll ? list : list.slice(0, MANY);
    card.append(
        el('div', { class: 'st-h' }, [el('strong', { text: list.length === 1 ? 'Attendance to check' : `${list.length} say they came` }), list.length > 1 ? lineBtn('All right', () => answer(app, list, true, card), 'is-pri') : null].filter(Boolean)),
        ...shown.map((m) => el('div', { class: 'st-row', 'data-worker': m.worker.id }, [
            workerAvatar(m.worker, 'tt-avatar', 30), el('span', { class: 'su-tx' }, [el('strong', { text: m.worker.name }), el('small', { text: markWords(m) })]),
            lineBtn('Not right', () => answer(app, [m], false, card)), lineBtn('Right', () => answer(app, [m], true, card), 'is-pri')
        ])),
        ...(list.length > shown.length ? [el('button', { type: 'button', class: 'nr-more', text: `Show all (${list.length})`, onclick: () => { showAll = true; card.replaceWith(cameCard(app)); } })] : []));
    return card;
}

function noteCard(app, n) {
    const pic = el('span', { class: 'ak-ic', 'aria-hidden': 'true' });
    pic.innerHTML = svg3d(n.kind === 'details' ? 'file-check' : 'headphones', 36);
    const card = el('div', { class: 'ak-card' }, [
        el('div', { class: 'ak-row' }, [pic, el('div', { class: 'ak-tx' }, [
            el('span', { class: 'ak-who' }, [el('strong', { text: n.kind === 'details' ? `${n.worker.name} sent the details` : `${n.worker.name}: something is wrong` }), el('small', { text: dayWord(n.at) })]),
            el('span', { class: 'ak-line', text: n.kind === 'details' ? 'Check once, then it is saved' : `"${n.data?.text || ''}"${n.data?.day ? ` (${shortDate(n.data.day)})` : ''}` })
        ])]),
        n.kind === 'details' ? el('div', { class: 'ak-acts is-one' }, [btn('Check', { kind: 'pri', onclick: () => openCheck(app, n) })])
            : el('div', { class: 'ak-acts' }, [
                btn('Done', { onclick: async () => { card.classList.add('is-busy'); try { await answerNote(n.id, true); } catch (e) { card.classList.remove('is-busy'); say(app, `⚠️ ${e.message}`); } } }),
                btn('Attendance', { kind: 'pri', onclick: () => openStaffDays(app, n.worker.id, { day: n.data?.day }) })])
    ]);
    return card;
}

/** [] when nothing waits. */
export function staffAppCards(app) {
    if (!appReady()) return [];
    const cards = [cameCard(app), ...staffNotes().map((n) => noteCard(app, n))].filter(Boolean);
    return cards.length ? [el('div', { class: 'nt-lbl', text: 'From your staff' }), ...cards] : [];
}

/** Board 24: what they typed, next to what is there now; nothing is saved before the OK. */
export function openCheck(app, n) {
    const w = n.worker;
    const d = n.data || {};
    const sheet = openSheet({ title: `${w.name} sent the details`, sub: 'Nothing is saved before your OK', ic: 'file-check' });
    const was = (now, old) => (old && String(old) !== String(now) ? el('span', { class: 'su-tx' }, [el('strong', { text: now }), el('small', { text: `Now: ${old}` })]) : now);
    const no = el('strong', { text: n.last4 ? `XXXX XXXX ${n.last4}` : '' });
    const show = lineBtn('Show', async () => { show.disabled = true; try { no.textContent = spaced(await noteNumber(n.id)); show.remove(); setTimeout(() => { no.textContent = `XXXX XXXX ${n.last4}`; }, 60000); } catch (e) { show.disabled = false; sheet.say(e.message); } }, 'is-pri');
    const save = async () => {
        const res = makeWorker({ ...inputOf(w), ...d }, { existing: findW(w.id) || w, workers: readWorkers() });
        if (res.error) { sheet.say(`${res.error} Ask ${first(w)} again.`); return; }
        yes.disabled = true;
        try {
            const last = await answerNote(n.id, true);
            if (last) res.worker.aadhaarLast4 = last;
            saveWorkers(app, readWorkers().map((x) => (x.id === w.id ? res.worker : x)));
            window.dispatchEvent(new CustomEvent('drillrig:workers-changed'));
            sheet.close(); say(app, `✅ ${res.worker.name}: details saved`);
        } catch (e) { yes.disabled = false; sheet.say(e.message); }
    };
    const again = async () => { try { await answerNote(n.id, false); sheet.close(); say(app, `${w.name} is asked to check it again`); } catch (e) { sheet.say(e.message); } };
    const yes = btn('Right, save it', { kind: 'pri', ic: 'check', cls: 'tt-wide su-big', onclick: save });
    sheet.body.replaceChildren(
        kvBox([
            ['Full name', was(d.name, w.name)], ['Home address', d.address && was(d.address, w.address)], ['Date of birth', d.dob && was(shortDate(d.dob), w.dob && shortDate(w.dob))],
            ['Mobile', d.phone && was(showMobile(d.phone), showMobile(w.phone))], ['Family person to call', d.emergency && was(d.emergency, w.emergency)], ['Their mobile', d.emergencyPhone && was(showMobile(d.emergencyPhone), showMobile(w.emergencyPhone))],
            ['Joined on', d.joinedOn && was(shortDate(d.joinedOn), w.joinedOn && shortDate(w.joinedOn))], ['Aadhaar', n.last4 ? no : '', show]
        ]),
        el('p', { class: 'ln-p', text: 'Hold the Aadhaar card and compare. Staff can never change days or salary.' }),
        yes, btn('Not right, ask again', { cls: 'tt-wide', onclick: again }));
    paintIcons();
    return sheet;
}

export { refreshStaffApp };
