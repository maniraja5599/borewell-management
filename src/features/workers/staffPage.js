// Staff popup (Menu → 👷 Staff, owner pick Q2-A, canvas StaffBits, 16 Dec 2026).
// Today at work x / y and wages to pay, a big "Mark attendance today" button, then rows:
// Attendance, Wages & advances, Workers, then (owner) company cash with each manager + Give cash.
// Everything behind the rows is the same Attendance &
// wages page and Workers page the old Rig work tab opened (one editor per value).
import { can } from '../../cloud/access.js';
import { el, openSheet, btn } from '../../ui/sheet.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { readWorkers, openWorkers } from './workersUI.js';
import { openAttendance, readAttendance } from './attendanceUI.js';
import { readCash, staffCashPart } from '../cash/cashUI.js';
import { daySummary, isActive, payNow } from './attendanceMath.js';
import { todayYmd } from './workersMath.js';
import { inr } from '../cash/cashMath.js';
import { STORAGE_KEYS } from '../../data/storage.js';

/** Saved lists that change the Staff numbers. */
export const STAFF_KEYS = [STORAGE_KEYS.workers, STORAGE_KEYS.attendance, STORAGE_KEYS.cash];

/** Numbers for the tile and the popup: { active, atWork, unmarked, toPay }. */
export function staffToday() {
    const active = readWorkers().filter(isActive);
    const att = readAttendance();
    const day = daySummary(active, att, todayYmd());
    const cash = readCash();
    const toPay = active.reduce((s, w) => s + payNow(w, att, cash).toPay, 0);
    return { active: active.length, atWork: day.present + day.half, unmarked: day.unmarked, toPay };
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
    const events = ['drillrig:attendance-changed', 'drillrig:workers-changed', 'drillrig:cash-changed'];
    const onChange = () => { try { render(); } catch { /* ignore */ } };
    const onSaved = (e) => { if (STAFF_KEYS.includes(e.detail?.key)) onChange(); };
    const sheet = openSheet({
        title: 'Staff', sub: 'Attendance & wages', ic: 'hard-hat',
        onClose: () => { events.forEach((e) => window.removeEventListener(e, onChange)); window.removeEventListener('drillrig:saved', onSaved); open = null; }
    });
    open = sheet;
    events.forEach((e) => window.addEventListener(e, onChange));
    window.addEventListener('drillrig:saved', onSaved);

    const row = (ic, cls, title, sub, onclick) => el('button', { type: 'button', class: 'sf-row', onclick }, [
        el('span', { class: `tt-tile ${cls}` }, [icon(ic)]),
        el('span', { class: 'sf-row-t' }, [el('strong', { text: title }), el('small', { text: sub })]),
        el('span', { class: 'sf-chev', 'aria-hidden': 'true', text: '›' })
    ]);

    function render() {
        const s = staffToday();
        const pct = s.active ? Math.round((s.atWork / s.active) * 100) : 0;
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
                    el('span', { class: 'sf-note', text: s.unmarked && s.active ? `${s.unmarked} not marked today` : 'All marked today' })
                ])
            ]),
            s.active
                ? btn('Mark attendance today', { kind: 'pri', ic: 'check', cls: 'tt-wide sf-mark', onclick: () => openAttendance(app) })
                : btn('Add workers', { kind: 'pri', ic: 'plus', cls: 'tt-wide sf-mark', onclick: () => openWorkers(app) }),
            el('div', { class: 'sf-rows' }, [
                row('calendar-check', 'is-att', 'Attendance', 'Present · half day · absent, by day', () => openAttendance(app)),
                row('indian-rupee', 'is-cash', 'Wages & advances', 'Pay, advance, what is left per person', () => openAttendance(app, { tab: 'wages' })),
                row('hard-hat', 'is-workers', 'Workers', s.active ? `${s.active} · operators, drivers, helpers` : 'Operators, drivers, helpers', () => openWorkers(app))
            ]),
            // company cash with each manager + Give cash (Expenses C, owner 18 Dec 2026)
            staffCashPart(app)
        ].filter(Boolean));
        paintIcons();
    }
    render();
    return sheet;
}
