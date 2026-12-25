// One staff person's ledger (owner, 22 Dec 2026, canvas "Rigs, staff and dealers" L1): tap a name on Staff.
//   Big box: advance still with them (orange) / to pay them (green) / all settled.
//   Give advance · Pay wages (the one money form, moneyForm.js).
//   A month: Earned · Given · Days, then every line newest first with the balance after it. Days of work of
//   one week are one line; money says how (Cash / UPI / Bank) and who gave it. "Change month" = any month or all.
//   Bottom: Attendance (month calendar, tap a day to change it) · Details (Call, WhatsApp, everything from the
//   form) · Share (the ledger as a picture).
// Numbers: attendanceMath.ledger (the same maths as Attendance & wages).
import { STORAGE_KEYS, storage } from '../../data/storage.js';
import { can, isOwnerOrLocal, currentUser, rigById, getAccess, seesRig } from '../../cloud/access.js';
import { el, btn, openSheet, seg } from '../../ui/sheet.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { dialMobile, showMobile, waMobile } from '../../core/phone.js';
import { bigBox, totals, periodLine, ledgerRow, ledgerList, footActs, pickFrom, sharePicture, shareCard, SHARE_LINES, dayMon, dayRange, monthName } from '../../ui/ledger.js';
import { typeOf, workerLabel, wageOn, wageText, todayYmd, EXTRA_FIELDS } from './workersMath.js';
import { workerAvatar } from './workerLook.js';
import { STATUSES, PAY_CYCLES, payCycleOf, isActive, markDay, upsertAll, ledger, groupDays, halfDays, addDays, rigOnDay } from './attendanceMath.js';
import { readWorkers, openEditStaff, setWorkerActive, deleteWorker } from './workersUI.js';
import { openMoneyForm } from './moneyForm.js';
import { masked } from './aadhaar.js';
import { mayOpenIds } from './idLock.js';
import { openIdSheet, openForPolice } from './idSheet.js';
import { appLine } from './staffApp.js';
import { refreshStaffApp } from './staffAppStore.js';
import { askDeleteEntry } from '../cash/cashUI.js';
import { LOCAL_HOLDER, inr } from '../cash/cashMath.js';
import { shortDate } from '../tools/toolsMath.js';
import { operatorStats } from '../work/workMath.js';
import { openOperator, operatorWords } from '../work/operators.js';
import { lineBox, lineRow } from '../../ui/lineRow.js';

const readAttendance = () => storage.getList(STORAGE_KEYS.attendance) || [];
const readCash = () => storage.getList(STORAGE_KEYS.cash) || [];
const save = (app, key, list) => (app?.saveToStorage ? app.saveToStorage(key, list) : (storage.setList(key, list), true));
const STATUS_LABEL = Object.fromEntries(STATUSES.map((s) => [s.key, s.label]));
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const pad = (n) => String(n).padStart(2, '0');
const HOW = { cash: 'Cash', upi: 'UPI', bank: 'Bank' };

/** "Advance left ₹4,200" / "To pay ₹2,400" / "Settled" for a balance (Staff list and this page). */
export function balanceWords(balance) {
    if (balance < 0) return { cls: 'is-owe', label: 'Advance left', amount: inr(-balance) };
    if (balance > 0) return { cls: 'is-pay', label: 'To pay', amount: inr(balance) };
    return { cls: 'is-ok', label: 'Settled', amount: inr(0) };
}
const afterText = (n) => (n < 0 ? `Advance ${inr(-n)}` : n > 0 ? `To pay ${inr(n)}` : 'Settled');

/** What one ledger line says (page and picture). */
export function staffLine(l) {
    if (l.kind === 'days') {
        const c = l.count;
        const sub = [c.present ? `${c.present} present` : '', c.half ? `${c.half} half` : '', c.absent ? `${c.absent} absent` : '', c.holiday ? `${c.holiday} holiday` : ''].filter(Boolean).join(' · ');
        return { when: dayRange(l.from, l.to), title: l.days ? `Worked ${halfDays(l.days)} day${l.days > 1 ? 's' : ''}` : 'No work', sub, amount: l.amount ? inr(l.amount) : '—', tone: l.amount ? 'ok' : '', after: afterText(l.after) };
    }
    if (l.kind === 'moved') return { when: dayMon(l.date), title: 'Before this rig', sub: l.sign > 0 ? 'Salary not given yet' : 'Advance still with them', amount: inr(l.amount), tone: l.sign > 0 ? 'ok' : 'owe', after: afterText(l.after) };
    const e = l.entry;
    const sub = l.kind === 'opening' ? 'Before joining' : [HOW[e?.paidBy] || 'Cash', e?.holderName ? `from ${e.holderName}` : '', e?.note || ''].filter(Boolean).join(' · ');
    return { when: dayMon(l.date), title: l.kind === 'wage' ? 'Wages paid' : l.kind === 'opening' ? 'Old advance' : 'Advance', sub, amount: inr(l.amount), tone: 'owe', after: afterText(l.after) };
}

function balanceBox(w, balance) {
    const day = wageOn(w);
    const n = balance < 0 && day > 0 ? Math.ceil(-balance / day) : 0;
    return bigBox({
        label: balance < 0 ? `Advance still with ${w.name}` : balance > 0 ? `To pay ${w.name}` : 'All settled',
        amount: inr(Math.abs(balance)), tone: balance < 0 ? 'owe' : balance > 0 ? 'ok' : '',
        hint: n ? `About ${n} more day${n === 1 ? '' : 's'} of work clears it` : balance < 0 ? 'Comes off when they work' : balance > 0 ? 'Wages earned and not paid yet' : 'Nothing to give or take'
    });
}

/** Opens again by itself when attendance, staff or money changes. */
function liveSheet(opts, draw) {
    const events = ['drillrig:attendance-changed', 'drillrig:workers-changed', 'drillrig:cash-changed', 'drillrig:staff-app-changed'];
    const onChange = () => { try { draw(); } catch { /* ignore */ } };
    const onSaved = (e) => { if ([STORAGE_KEYS.workers, STORAGE_KEYS.attendance, STORAGE_KEYS.cash].includes(e.detail?.key)) onChange(); };
    const sheet = openSheet({ ...opts, onClose: () => { events.forEach((e) => window.removeEventListener(e, onChange)); window.removeEventListener('drillrig:saved', onSaved); opts.onClose?.(); } });
    events.forEach((e) => window.addEventListener(e, onChange));
    window.addEventListener('drillrig:saved', onSaved);
    return sheet;
}
const headFor = (sheet, w) => {
    const box = sheet.body.closest('.tt-sheet');
    box.querySelector('h2').textContent = workerLabel(w);
    box.querySelector('.tt-head .is-head')?.replaceWith(workerAvatar(w, 'tt-tile is-head', 38));
    sheet.setSub([typeOf(w.type).label, w.rigId ? rigById(w.rigId)?.name : '', wageText(w), !isActive(w) ? 'Inactive' : ''].filter(Boolean).join(' · '));
};
const shut = (sheet) => { if (sheet.body.isConnected) sheet.close(); };
const findW = (id) => readWorkers().find((x) => x.id === id) || null;

let openSheetRef = null;
export function openStaffPerson(app, workerId) {
    if (!can('workers')) return null;
    if (openSheetRef?.body.isConnected) openSheetRef.close();
    let month = todayYmd().slice(0, 7); // '' = everything
    const sheet = liveSheet({ title: 'Staff', ic: 'hard-hat', onClose: () => { openSheetRef = null; } }, () => render());
    openSheetRef = sheet;

    const give = (w, type, balance) => openMoneyForm(app, w, type, {
        sub: `${w.name} · ${balance < 0 ? `advance now ${inr(-balance)}` : balance > 0 ? `to pay ${inr(balance)}` : 'all settled'}`,
        suggested: type === 'wage' && balance > 0 ? balance : '',
        onSaved: (entry, text) => { if (month && entry.date.slice(0, 7) !== month) month = entry.date.slice(0, 7); sheet.say(text, true); render(); }
    });

    function row(l) {
        const t = staffLine(l);
        // Owner: tap a money line → what it is and Delete (a day of work is changed in Attendance).
        const more = isOwnerOrLocal() && l.entry ? () => [btn('Delete', { kind: 'danger', ic: 'trash-2', onclick: () => askDeleteEntry(app, l.entry, render) })] : null;
        return ledgerRow({ ...t, more, cls: `is-${l.kind}` });
    }

    function changeMonth(all) {
        const by = new Map();
        for (const l of all.lines) {
            const m = l.date.slice(0, 7);
            const x = by.get(m) || { earned: 0, given: 0 };
            if (l.kind === 'day') x.earned += l.amount; else if (l.kind !== 'moved') x.given += l.amount;
            by.set(m, x);
        }
        const nowM = todayYmd().slice(0, 7);
        if (!by.has(nowM)) by.set(nowM, { earned: 0, given: 0 });
        pickFrom({
            title: 'Which month?', ic: 'calendar-check', value: month,
            options: [{ key: '', label: 'All months', sub: `${all.lines.length} entr${all.lines.length === 1 ? 'y' : 'ies'}` },
                ...[...by.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([m, x]) => ({ key: m, label: monthName(m), sub: `Earned ${inr(x.earned)} · Given ${inr(x.given)}` }))],
            onPick: (k) => { month = k; render(); }
        });
    }

    function render() {
        const w = findW(workerId);
        if (!w) { shut(sheet); return; }
        const att = readAttendance();
        const cash = readCash();
        const all = ledger(w, att, cash);
        const inM = (l) => !month || l.date.startsWith(month);
        const mine = all.lines.filter(inM);
        const t = { earned: 0, given: 0, days: 0 };
        for (const l of mine) { if (l.kind === 'day') { t.earned += l.amount; if (l.status !== 'holiday') t.days += l.status === 'half' ? 0.5 : l.status === 'present' ? 1 : 0; } else if (l.kind !== 'moved') t.given += l.amount; }
        headFor(sheet, w);
        const lines = groupDays(mine);
        sheet.body.replaceChildren(...[
            balanceBox(w, all.balance),
            can('expenses') ? el('div', { class: 'lg-acts' }, [
                btn('Give advance', { cls: 'is-give', onclick: () => give(w, 'advance', all.balance) }),
                btn('Pay wages', { kind: 'pri', onclick: () => give(w, 'wage', all.balance) })
            ]) : null,
            appLine(app, w),
            periodLine(month ? monthName(month) : 'All months', 'Change month', () => changeMonth(all)),
            totals([['Earned', inr(t.earned), 'ok'], ['Given', inr(t.given), 'owe'], ['Days', halfDays(t.days)]]),
            drilled(w),
            ledgerList(lines, row, { empty: all.lines.length ? 'Nothing in this month. Tap Change month to see the others.' : 'Nothing yet. Mark attendance or give an advance and it shows here.' }),
            footActs([
                { text: 'Attendance', onclick: () => openStaffDays(app, workerId) },
                { text: 'Details', onclick: () => openStaffDetails(app, workerId, { onGone: () => shut(sheet) }) },
                { text: 'Share', onclick: () => share(w, all.balance, lines) }
            ])
        ].filter(Boolean));
        paintIcons();
    }

    /** What they drilled as the operator, for the month on the page (owner, 25 Dec 2026). */
    function drilled(w) {
        const every = operatorStats(app.history || []).get(w.id);
        if (!every && (w.type || 'operator') !== 'operator') return null;
        const s = month ? operatorStats(app.history || [], { month }).get(w.id) : every;
        return lineBox([lineRow({ art: 'trending-up', title: 'Drilled', sub: operatorWords(s, month ? (month === todayYmd().slice(0, 7) ? 'this month' : `in ${monthName(month)}`) : 'in all'), cls: 'sp-drilled', onclick: every ? () => openOperator(app, w.id, { month }) : null })]);
    }

    function share(w, balance, lines) {
        const rows = lines.slice(0, SHARE_LINES).flatMap((l) => ledgerRow(staffLine(l)));
        sharePicture(app, sheet, shareCard({
            company: getAccess()?.companyName || app?.brand?.name, name: `${workerLabel(w)} · ${month ? monthName(month) : 'All months'} · on ${shortDate(todayYmd())}`,
            box: balanceBox(w, balance), rows, note: lines.length > SHARE_LINES ? `Last ${SHARE_LINES} lines` : ''
        }), `${w.name.replace(/[^\w]+/g, '-') || 'staff'}-account.png`, `${w.name} account`);
    }

    render();
    refreshStaffApp(60e3);
    return sheet;
}

/** Attendance of one person: today, and the month calendar (tap a day to change it). day: this one is picked first. */
export function openStaffDays(app, workerId, { day = '' } = {}) {
    let pickDay = /^\d{4}-\d\d-\d\d$/.test(day || '') && day <= todayYmd() ? day : null;
    let month = (pickDay || todayYmd()).slice(0, 7);
    const sheet = liveSheet({ title: 'Attendance', ic: 'calendar-check' }, () => render());
    const me = () => currentUser() || LOCAL_HOLDER;

    function setMark(w, date, status) {
        const r = markDay(w, date, status, { by: me() });
        if (r.error) { sheet.say(r.error); return; }
        save(app, STORAGE_KEYS.attendance, upsertAll(readAttendance(), [r.record]));
        render();
    }

    function todayPart(w) {
        if (!isActive(w)) return null;
        const t = todayYmd();
        const st = readAttendance().find((a) => a && !a.deleted && a.workerId === w.id && a.date === t)?.status || '';
        return el('div', { class: 'tt-card sp-today' }, [
            el('span', { class: 'tt-mini', text: `Today · ${shortDate(t)}` }),
            seg(`spToday${String(w.id || '').slice(-6)}`, STATUSES.map((s) => ({ key: s.key, label: s.key === 'half' ? 'Half' : s.label })), st === 'none' ? '' : st, (v) => setMark(w, t, v))
        ]);
    }

    function attendanceTab(w, att) {
        const [y, m] = month.split('-').map(Number);
        const days = new Date(y, m, 0).getDate();
        const lead = (new Date(y, m - 1, 1).getDay() + 6) % 7;
        const t = todayYmd();
        const marks = new Map(att.filter((a) => a && !a.deleted && a.workerId === w.id && String(a.date || '').startsWith(month) && a.status !== 'none').map((a) => [a.date, a.status]));
        const count = { present: 0, half: 0, absent: 0, holiday: 0 };
        marks.forEach((s) => { if (s in count) count[s] += 1; });
        const cells = [];
        let away = false; // some days of this month were on a rig this phone cannot see
        for (let i = 0; i < lead; i++) cells.push(el('span', { class: 'sp-cal-x', 'aria-hidden': 'true' }));
        for (let d = 1; d <= days; d++) {
            const ymd = `${month}-${pad(d)}`;
            const st = marks.get(ymd) || '';
            const other = !seesRig(rigOnDay(w, ymd)); // on another rig that day: marked there
            if (other && ymd <= t) away = true;
            cells.push(el('button', {
                type: 'button', class: `sp-cal-d${st ? ` is-${st}` : ''}${pickDay === ymd ? ' is-pick' : ''}`, disabled: ymd > t || other,
                'aria-label': `${d} ${MONTHS[m - 1]}: ${st ? STATUS_LABEL[st] : other ? 'on another rig' : 'not marked'}`, text: String(d),
                onclick: () => { pickDay = pickDay === ymd ? null : ymd; render(); }
            }));
        }
        const prev = `${addDays(`${month}-01`, -1).slice(0, 7)}`;
        const next = `${addDays(`${month}-${pad(days)}`, 1).slice(0, 7)}`;
        return [
            el('div', { class: 'tt-card sp-cal' }, [
                el('div', { class: 'sp-cal-top' }, [
                    el('button', { type: 'button', class: 'tt-icon-btn', 'aria-label': 'Month before', onclick: () => { month = prev; pickDay = null; render(); } }, [icon('chevron-left')]),
                    el('strong', { text: `${MONTHS[m - 1]} ${y}` }),
                    el('button', { type: 'button', class: 'tt-icon-btn', 'aria-label': 'Next month', disabled: next > t.slice(0, 7), onclick: () => { month = next; pickDay = null; render(); } }, [icon('chevron-right')])
                ]),
                el('div', { class: 'sp-cal-g' }, [...['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((x) => el('span', { class: 'sp-cal-w', text: x })), ...cells]),
                el('p', { class: 'sp-cal-key' }, [
                    el('span', { class: 'is-present', text: `Present ${count.present}` }), el('span', { class: 'is-half', text: `Half ${count.half}` }),
                    el('span', { class: 'is-absent', text: `Absent ${count.absent}` }), el('span', { class: 'is-holiday', text: `Holiday ${count.holiday}` })
                ]),
                pickDay ? el('div', { class: 'sp-cal-pick' }, [
                    el('span', { class: 'tt-mini', text: shortDate(pickDay) }),
                    seg(`spDay${String(w.id || '').slice(-6)}`, [...STATUSES.map((s) => ({ key: s.key, label: s.key === 'half' ? 'Half' : s.label })), { key: 'none', label: 'Clear' }], marks.get(pickDay) || '', (v) => setMark(w, pickDay, v))
                ]) : el('p', { class: 'ca-note', text: `Tap a day to change it.${away ? ' Days on another rig are marked there.' : ''}` })
            ])
        ];
    }

    function render() {
        const w = findW(workerId);
        if (!w) { shut(sheet); return; }
        sheet.setSub(workerLabel(w));
        sheet.body.replaceChildren(...[todayPart(w), ...attendanceTab(w, readAttendance())].filter(Boolean));
        paintIcons();
    }
    render();
    return sheet;
}

/** Everything about one person: Call, WhatsApp, Edit, their details, Make inactive, Delete. */
export function openStaffDetails(app, workerId, { onGone } = {}) {
    let canOpen = false; // the full Aadhaar number: the owner, or the one person they allow
    const sheet = liveSheet({ title: 'Details', ic: 'hard-hat' }, () => render());

    function head(w) {
        const call = w.phone ? el('a', { class: 'sp-act', href: `tel:${dialMobile(w.phone) || w.phone}` }, [icon('phone'), el('span', { text: 'Call' })]) : null;
        const wa = w.phone ? el('a', { class: 'sp-act', href: `https://wa.me/${waMobile(w.phone)}`, target: '_blank', rel: 'noopener' }, [icon('message-circle'), el('span', { text: 'WhatsApp' })]) : null;
        const edit = el('button', { type: 'button', class: 'sp-act is-change', onclick: () => openEditStaff(app, w, { onDone: render }) }, [icon('pencil'), el('span', { text: 'Edit' })]);
        return el('div', { class: 'sp-acts' }, [call, wa, edit].filter(Boolean));
    }

    function detailsTab(w) {
        const rig = w.rigId ? rigById(w.rigId)?.name || 'Old rig' : 'Office';
        const kv = (k, v) => (v ? el('div', { class: 'sp-kv' }, [el('span', { text: k }), el('strong', { text: v })]) : null);
        const wages = (w.wages || []).map((x) => `${Number(x.perMonth) ? `₹${Number(x.perMonth).toLocaleString('en-IN')}/month` : `₹${Number(x.perDay || 0).toLocaleString('en-IN')}/day`} from ${shortDate(x.from)}`).reverse().join(' · ');
        const rows = [
            kv('Mobile', showMobile(w.phone)), kv('Work', typeOf(w.type).label), kv('Rig', rig), kv('Address', w.address),
            kv('Reference', [w.refName, showMobile(w.refPhone)].filter(Boolean).join(' · ')),
            masked(w) ? el('div', { class: 'sp-kv' }, [el('span', { text: 'Aadhaar' }), canOpen ? el('button', { type: 'button', class: 'sp-id', text: masked(w), onclick: () => openIdSheet(app, w.id) }) : el('strong', { text: masked(w) })]) : null, kv('Driving licence', w.licence),
            ...EXTRA_FIELDS.map((f) => kv(f.label, f.type === 'date' && w[f.key] ? shortDate(w[f.key]) : f.type === 'mobile' ? showMobile(w[f.key]) : w[f.key])),
            ...(w.own || []).map((o) => kv(o.label, o.value)),
            kv('Joined on', w.joinedOn ? shortDate(w.joinedOn) : ''),
            kv('Advance before joining', w.opening?.amount ? inr(w.opening.amount) : ''),
            kv('Wages paid', PAY_CYCLES.find((c) => c.key === payCycleOf(w))?.label),
            kv('Pay history', wages)
        ].filter(Boolean);
        const left = !isActive(w);
        return [
            el('div', { class: 'tt-card sp-kvs' }, rows),
            btn('For police or hospital', { ic: 'shield', cls: 'tt-wide sp-police', onclick: () => openForPolice(app, w.id) }),
            el('div', { class: 'tt-acts' }, [
                btn(left ? 'Make active' : 'Make inactive', {
                    ic: left ? 'user-check' : 'user-x',
                    onclick: () => { setWorkerActive(app, w, left); sheet.say(left ? `${w.name} is active again.` : `${w.name} is inactive: not on the attendance list. Their record and wages stay.`, true); render(); }
                })
            ]),
            isOwnerOrLocal() ? btn('Delete', { kind: 'danger', ic: 'trash-2', cls: 'tt-wide', onclick: () => deleteWorker(app, w, { onDone: () => { shut(sheet); onGone?.(); } }) }) : null
        ];
    }

    function render() {
        const w = findW(workerId);
        if (!w) { shut(sheet); onGone?.(); return; }
        headFor(sheet, w);
        sheet.body.replaceChildren(...[head(w), appLine(app, w), ...detailsTab(w)].filter(Boolean));
        paintIcons();
    }
    render();
    { const w = findW(workerId); if (w && masked(w)) mayOpenIds(w.id).then((yes) => { if (yes && sheet.body.isConnected) { canOpen = true; render(); } }); }
    return sheet;
}
