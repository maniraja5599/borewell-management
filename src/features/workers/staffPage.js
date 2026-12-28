// Staff popup (Menu → 👷 Staff). Owner 20 Dec 2026 (canvas "Staff" board 1):
// at work today and wages to pay, "+ Add staff" and "Mark today" on top, then every person with
// today's mark and their money (orange = advance left, green = to pay). Tap a name → their page
// (staffPerson.js). Inactive people fold at the bottom, then (owner) company cash with each manager.
// More rigs (23 Dec 2026): "All" shows the people rig by rig, the numbers on top are of the rig picked,
// "Mark today" opens that rig, and a long list has a search box.
// Add staff = the one staff form; Mark today = the Attendance & wages page (one editor per value).
import { can, visibleRigs, isOwnerOrLocal, seesLikeOffice } from '../../cloud/access.js';
import { el, openSheet, btn, input, label } from '../../ui/sheet.js';
import { rigPick } from '../../ui/rigPick.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { readWorkers, openAddStaff, groupByRig, fixSameCodes } from './workersUI.js';
import { openAttendance, readAttendance } from './attendanceUI.js';
import { attendRemindRow } from './attendRemindUI.js';
import { readCash, staffCashPart } from '../cash/cashUI.js';
import { daySummary, isActive, marksOn, ledger, byWorker, STATUSES } from './attendanceMath.js';
import { todayYmd, workerLabel, wageText } from './workersMath.js';
import { workerAvatar, workerPill } from './workerLook.js';
import { openStaffPerson, balanceWords } from './staffPerson.js';
import { appOf, canGive, refreshStaffApp } from './staffAppStore.js';
import { openStaffApps, staffAppCards } from './staffApp.js';
import { lineBox, lineBtn, lineRow } from '../../ui/lineRow.js';
import { inr } from '../cash/cashMath.js';
import { STORAGE_KEYS } from '../../data/storage.js';

/** Saved lists that change the Staff numbers. */
export const STAFF_KEYS = [STORAGE_KEYS.workers, STORAGE_KEYS.attendance, STORAGE_KEYS.cash];

const SEARCH_FROM = 9; // a list this long gets a search box

/** Numbers for the tile and the popup: { active, atWork, unmarked, toPay, toPayN (how many people) }. here(worker): only these people. */
export function staffToday(here = () => true) {
    const active = readWorkers().filter((w) => isActive(w) && here(w));
    const att = readAttendance();
    const day = daySummary(active, att, todayYmd());
    const cash = readCash();
    const mine = byWorker(att, cash);
    const owed = active.map((w) => Math.max(0, ledger(w, ...mine(w.id)).balance)).filter(Boolean);
    return { active: active.length, atWork: day.present + day.half, unmarked: day.unmarked, toPay: owed.reduce((s, x) => s + x, 0), toPayN: owed.length };
}

/** Menu tile line: "5/7 today · ₹14,200 to pay". */
export function staffTileSub() {
    const s = staffToday();
    if (!s.active) return 'Attendance & wages · add workers';
    const today = s.unmarked === s.active ? 'Today not marked' : `${s.atWork}/${s.active} today`;
    return `${today}${s.toPay ? ` · ${inr(s.toPay)} to pay` : ''}`;
}

let open = null;
export function openStaff(app) {
    if (!can('workers')) return null;
    if (open?.body.isConnected) return open;
    let place = 'all';
    let query = '';
    fixSameCodes(app);
    const events = ['drillrig:attendance-changed', 'drillrig:workers-changed', 'drillrig:cash-changed', 'drillrig:staff-app-changed', 'drillrig:attend-reminder'];
    const onChange = () => { try { render(); } catch { /* ignore */ } };
    const onSaved = (e) => { if (STAFF_KEYS.includes(e.detail?.key)) onChange(); };
    const sheet = openSheet({
        title: 'Staff', sub: 'Tap a name to open', ic: 'hard-hat',
        onClose: () => { events.forEach((e) => window.removeEventListener(e, onChange)); window.removeEventListener('drillrig:saved', onSaved); open = null; }
    });
    open = sheet;
    events.forEach((e) => window.addEventListener(e, onChange));
    window.addEventListener('drillrig:saved', onSaved);
    const STATUS_LABEL = Object.fromEntries(STATUSES.map((x) => [x.key, x.label]));

    function person(w, marks, balance) {
        const st = marks.get(w.id);
        const b = balanceWords(balance);
        const sub = [isActive(w) ? (st ? STATUS_LABEL[st] : 'Not marked') : 'Inactive', wageText(w)].filter(Boolean).join(' · ');
        return el('button', { type: 'button', class: 'sf-person', onclick: () => openStaffPerson(app, w.id) }, [
            workerAvatar(w, `sf-av${isActive(w) ? '' : ' is-off'}`),
            el('span', { class: 'sf-row-t' }, [
                el('strong', { text: workerLabel(w) }),
                el('small', {}, [isActive(w) ? el('span', { class: `sf-dot is-${st || 'none'}`, 'aria-hidden': 'true' }) : null, el('span', { text: sub }), workerPill(w.type)])
            ]),
            el('span', { class: `sf-money ${b.cls}` }, [el('small', { text: b.label }), el('strong', { text: b.amount })])
        ]);
    }

    // One box for the whole time the popup is open: typing redraws only the list, never the box.
    const find = input('sfFind', { type: 'search', placeholder: 'Search name, ID or mobile', 'aria-label': 'Search staff' });
    const people = el('div', { class: 'sf-list' });
    let drawPeople = () => {};
    find.addEventListener('input', () => { query = find.value.trim().toLowerCase(); drawPeople(); });

    function render() {
        const all = readWorkers();
        const att = readAttendance();
        const cash = readCash();
        const mine = byWorker(att, cash);
        const bal = new Map(all.map((w) => [w.id, ledger(w, ...mine(w.id)).balance]));
        const marks = marksOn(att, todayYmd());
        const rigs = visibleRigs();
        const officeToo = isOwnerOrLocal() || seesLikeOffice();
        const places = rigs.length ? [{ key: 'all', label: `All ${all.filter(isActive).length}` }, ...rigs.map((r) => ({ key: r.id, label: r.name })), ...(officeToo && all.some((w) => !w.rigId) ? [{ key: 'office', label: 'Office' }] : [])] : [];
        if (!places.some((p) => p.key === place)) place = 'all';
        const here = (w) => place === 'all' || (place === 'office' ? !w.rigId : w.rigId === place);
        const s = staffToday(here);
        const active = all.filter((w) => isActive(w) && here(w));
        const left = all.filter((w) => !isActive(w) && here(w));
        const pct = s.active ? Math.round((s.atWork / s.active) * 100) : 0;
        const advOut = active.reduce((sum, w) => sum + Math.max(0, -bal.get(w.id)), 0);
        const long = active.length >= SEARCH_FROM;
        if (!long) { query = ''; find.value = ''; }
        const row = (w) => person(w, marks, bal.get(w.id));
        drawPeople = () => {
            const hit = query ? active.filter((w) => `${w.name} ${w.code || ''} ${w.phone || ''}`.toLowerCase().includes(query)) : active;
            // With more rigs "All" is shown rig by rig: two people called Ravi are never mixed up.
            const groups = place === 'all' && rigs.length > 1 ? groupByRig(hit) : [['', hit]];
            people.replaceChildren(...(hit.length
                ? groups.flatMap(([name, list]) => [name ? label(name, list.length) : null, el('div', { class: 'sf-people' }, list.map(row))]).filter(Boolean)
                : [el('p', { class: 'tt-empty', text: query ? 'Nobody with this name.' : all.length ? 'Nobody here.' : 'No staff yet. Tap Add staff: only the name is a must.' })]));
            paintIcons();
        };
        sheet.setSub(all.length ? `${s.active} working · tap a name to open` : 'Add your operators, drivers and helpers');
        sheet.body.replaceChildren(...[
            el('section', { class: 'sf-today', 'aria-label': 'Today' }, [
                el('div', { class: 'sf-stat' }, [
                    el('small', { text: 'At work today' }),
                    el('strong', {}, [String(s.atWork), el('span', { text: ` / ${s.active}` })]),
                    el('span', { class: 'sf-bar', 'aria-hidden': 'true' }, [el('span', { style: `width:${pct}%` })])
                ]),
                el('div', { class: 'sf-stat' }, [
                    el('small', { text: 'Wages to pay' }),
                    el('strong', { text: inr(s.toPay) }),
                    el('span', { class: 'sf-note', text: advOut ? `${inr(advOut)} advance with staff` : !s.active ? 'No staff here' : s.unmarked ? `${s.unmarked} not marked today` : 'All marked today' })
                ])
            ]),
            el('div', { class: 'sf-top-acts' }, [
                btn('Add staff', { kind: 'pri', ic: 'user-plus', onclick: () => openAddStaff(app, { give: true, rigId: place !== 'all' && place !== 'office' ? place : null }) }),
                s.active ? btn('Mark today', { kind: 'soft', ic: 'check', onclick: () => openAttendance(app, { place }) }) : null
            ].filter(Boolean)),
            s.active ? lineBox([attendRemindRow(app)], 'sf-remind') : null, // beside Mark today: a long list would hide it
            ...staffAppCards(app),
            places.length > 2 ? rigPick('sfPlace', places, place, (v) => { place = v; render(); }, { title: 'Show staff of' }) : null,
            long ? find : null,
            people,
            canGive() && all.some(isActive) ? lineBox([lineRow({ art: 'phone-user', title: 'Their own app', sub: `${all.filter((w) => isActive(w) && appOf(w.id)).length} of ${all.filter(isActive).length} see their days and salary`, end: lineBtn('Open', () => openStaffApps(app)) })], 'sf-apps') : null,
            left.length ? el('details', { class: 'tt-fold tt-card sf-left' }, [
                el('summary', {}, [el('span', { class: 'tt-tile is-grey' }, [icon('user-x')]), el('span', { class: 'tt-fold-title', text: `Inactive (${left.length})` }), el('span', { class: 'tt-chev', 'aria-hidden': 'true' }, [icon('chevron-right')])]),
                el('div', { class: 'tt-fold-body sf-people' }, left.map((w) => person(w, marks, bal.get(w.id))))
            ]) : null,
            // company cash with each manager + Give cash (Expenses C, owner 18 Dec 2026)
            place === 'office' ? null : staffCashPart(app, { rigId: place === 'all' ? null : place })
        ].filter(Boolean));
        drawPeople();
    }
    render();
    refreshStaffApp(60e3);
    return sheet;
}
