// One staff person's page (owner, 20 Dec 2026, canvas "Staff" boards 3–5): tap a name on Staff.
//   Head: Call · WhatsApp · Edit (Edit = the one staff form).
//   Big box: advance still to work off (orange) / to pay them (green) / all settled.
//   Give advance · Pay wages (the one money form), today's attendance, this month's numbers.
//   Tabs: Account (passbook: every day and every rupee, balance after each line, Share as a picture),
//         Attendance (month calendar, tap a day to change it), Details (everything from the form).
// Numbers: attendanceMath.ledger (the same maths as Attendance & wages).
import { STORAGE_KEYS, storage } from '../../data/storage.js';
import { can, isOwnerOrLocal, currentUser, rigById, getAccess } from '../../cloud/access.js';
import { el, btn, openSheet, seg } from '../../ui/sheet.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { typeOf, workerLabel, wageOn, wageText, todayYmd, EXTRA_FIELDS } from './workersMath.js';
import { workerAvatar } from './workerLook.js';
import { STATUSES, PAY_CYCLES, payCycleOf, isActive, markDay, upsertAll, ledger, fmtDays, addDays } from './attendanceMath.js';
import { readWorkers, openEditStaff, setWorkerActive, deleteWorker } from './workersUI.js';
import { moneyForm } from './moneyForm.js';
import { askDeleteEntry } from '../cash/cashUI.js';
import { LOCAL_HOLDER, inr } from '../cash/cashMath.js';
import { shortDate } from '../tools/toolsMath.js';

const readAttendance = () => storage.getList(STORAGE_KEYS.attendance) || [];
const readCash = () => storage.getList(STORAGE_KEYS.cash) || [];
const save = (app, key, list) => (app?.saveToStorage ? app.saveToStorage(key, list) : (storage.setList(key, list), true));
const showPhone = (p) => (p && p.length === 10 ? `${p.slice(0, 5)} ${p.slice(5)}` : p || '');
const STATUS_LABEL = Object.fromEntries(STATUSES.map((s) => [s.key, s.label]));
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const pad = (n) => String(n).padStart(2, '0');
/** "20 Dec" (the passbook has no room for the year; the month heading and calendar show it). */
const dayMon = (ymd) => `${Number(ymd.slice(8, 10))} ${MONTHS[Number(ymd.slice(5, 7)) - 1].slice(0, 3)}`;

/** "Advance left ₹4,200" / "To pay ₹2,400" / "Settled" for a balance (Staff list and this page). */
export function balanceWords(balance) {
    if (balance < 0) return { cls: 'is-owe', label: 'Advance left', amount: inr(-balance) };
    if (balance > 0) return { cls: 'is-pay', label: 'To pay', amount: inr(balance) };
    return { cls: 'is-ok', label: 'Settled', amount: inr(0) };
}

/** What a passbook line is called. */
export function lineTitle(l) {
    if (l.kind === 'day') return STATUS_LABEL[l.status] || 'Day';
    if (l.kind === 'opening') return 'Advance before joining';
    return l.kind === 'advance' ? 'Advance given' : 'Wages paid';
}
const lineSub = (l) => {
    if (l.kind === 'day') return l.amount ? 'Wage for the day' : 'No wage';
    const e = l.entry;
    return e ? [e.paidBy === 'upi' ? 'UPI' : e.paidBy === 'bank' ? 'Bank' : 'Cash', e.by?.name ? `by ${e.by.name}` : '', e.note || ''].filter(Boolean).join(' · ') : '';
};
const afterText = (n) => (n < 0 ? `Adv ${inr(-n)}` : n > 0 ? `Pay ${inr(n)}` : '₹0');

let openSheetRef = null;
export function openStaffPerson(app, workerId) {
    if (!can('workers')) return null;
    if (openSheetRef?.body.isConnected) openSheetRef.close();
    let tab = 'account';
    let money = null; // 'advance' | 'wage' while its form is open
    let month = todayYmd().slice(0, 7);
    let pickDay = null;
    const events = ['drillrig:attendance-changed', 'drillrig:workers-changed', 'drillrig:cash-changed'];
    const onChange = () => { try { render(); } catch { /* ignore */ } };
    const onSaved = (e) => { if ([STORAGE_KEYS.workers, STORAGE_KEYS.attendance, STORAGE_KEYS.cash].includes(e.detail?.key)) onChange(); };
    const sheet = openSheet({
        title: 'Staff', ic: 'hard-hat',
        onClose: () => { events.forEach((e) => window.removeEventListener(e, onChange)); window.removeEventListener('drillrig:saved', onSaved); openSheetRef = null; }
    });
    openSheetRef = sheet;
    events.forEach((e) => window.addEventListener(e, onChange));
    window.addEventListener('drillrig:saved', onSaved);
    const me = () => currentUser() || LOCAL_HOLDER;

    function setMark(w, date, status) {
        const r = markDay(w, date, status, { by: me() });
        if (r.error) { sheet.say(r.error); return; }
        save(app, STORAGE_KEYS.attendance, upsertAll(readAttendance(), [r.record]));
        render();
    }

    function head(w) {
        const call = w.phone ? el('a', { class: 'sp-act', href: `tel:+91${w.phone}` }, [icon('phone'), el('span', { text: 'Call' })]) : null;
        const wa = w.phone ? el('a', { class: 'sp-act', href: `https://wa.me/91${w.phone}`, target: '_blank', rel: 'noopener' }, [icon('message-circle'), el('span', { text: 'WhatsApp' })]) : null;
        const edit = el('button', { type: 'button', class: 'sp-act', onclick: () => openEditStaff(app, w, { onDone: render }) }, [icon('pencil'), el('span', { text: 'Edit' })]);
        return el('div', { class: 'sp-acts' }, [call, wa, edit].filter(Boolean));
    }

    function balanceBox(w, all) {
        const b = balanceWords(all.balance);
        const day = wageOn(w);
        const hint = all.balance < 0 && day > 0 ? `About ${Math.ceil(-all.balance / day)} more day${Math.ceil(-all.balance / day) === 1 ? '' : 's'} of work clears it`
            : all.balance > 0 ? 'Wages earned and not paid yet' : 'Nothing to give or take';
        return el('div', { class: `sp-bal ${b.cls}` }, [
            el('small', { text: all.balance < 0 ? 'Advance still to work off' : all.balance > 0 ? `To pay ${w.name}` : 'All settled' }),
            el('strong', { text: b.amount }),
            el('span', { text: hint })
        ]);
    }

    function moneyPart(w, all) {
        if (!can('expenses')) return null;
        if (money) {
            return moneyForm(app, w, money, {
                suggested: money === 'wage' && all.balance > 0 ? all.balance : '',
                onCancel: () => { money = null; render(); },
                onSaved: (entry, text) => { money = null; sheet.say(text, true); render(); }
            });
        }
        return el('div', { class: 'tt-acts is-two' }, [
            btn('Give advance', { ic: 'hand-coins', cls: 'sp-adv', onclick: () => { money = 'advance'; render(); } }),
            btn('Pay wages', { kind: 'pri', ic: 'indian-rupee', onclick: () => { money = 'wage'; render(); } })
        ]);
    }

    function todayPart(w) {
        if (!isActive(w)) return null;
        const t = todayYmd();
        const st = readAttendance().find((a) => a && !a.deleted && a.workerId === w.id && a.date === t)?.status || '';
        return el('div', { class: 'tt-card sp-today' }, [
            el('span', { class: 'tt-mini', text: `Today · ${shortDate(t)}` }),
            seg(`spToday${w.id.slice(-6)}`, STATUSES.map((s) => ({ key: s.key, label: s.key === 'half' ? 'Half' : s.label })), st === 'none' ? '' : st, (v) => setMark(w, t, v))
        ]);
    }

    function monthStats(w, att, cash) {
        const t = todayYmd();
        const m = ledger(w, att, cash, { from: `${t.slice(0, 8)}01`, until: t });
        const box = (k, v, cls = '') => el('div', { class: 'sp-st' }, [el('small', { text: k }), el('strong', { class: cls, text: v })]);
        return el('div', {}, [
            el('span', { class: 'sf-sec', text: MONTHS[Number(t.slice(5, 7)) - 1] }),
            el('div', { class: 'sp-stats' }, [
                box('Days', fmtDays(m.days)),
                box('Earned', inr(m.earned)),
                box('Advance', inr(m.advances), 'is-owe'),
                box('Paid', inr(m.paid))
            ])
        ]);
    }

    function accountRows(all, max = 200) {
        // Owner: tap an advance / wages line → 🗑 under it (22 Dec 2026; a day is changed in Attendance).
        const owner = isOwnerOrLocal();
        return all.lines.slice(0, max).flatMap((l) => {
            const line = plainLine(l);
            if (!owner || !l.entry) return [line];
            const acts = el('div', { class: 'sp-line-acts', hidden: true }, [btn('Delete', { kind: 'danger', ic: 'trash-2', onclick: () => askDeleteEntry(app, l.entry, render) })]);
            const flip = () => { acts.hidden = !acts.hidden; line.setAttribute('aria-expanded', String(!acts.hidden)); };
            line.classList.add('is-tap');
            line.setAttribute('role', 'button');
            line.setAttribute('tabindex', '0');
            line.setAttribute('aria-expanded', 'false');
            line.addEventListener('click', flip);
            line.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flip(); } });
            return [line, acts];
        });
    }

    function plainLine(l) {
        return el('div', { class: `sp-line is-${l.kind}` }, [
            el('span', { class: 'sp-d', text: dayMon(l.date) }),
            el('span', { class: 'sp-w' }, [el('strong', { text: lineTitle(l) }), lineSub(l) ? el('small', { text: lineSub(l) }) : null]),
            el('span', { class: 'sp-a', text: l.amount ? inr(l.amount) : '—' }),
            el('span', { class: `sp-after ${l.after < 0 ? 'is-owe' : l.after > 0 ? 'is-pay' : ''}`, text: afterText(l.after) })
        ]);
    }

    function accountTab(w, all) {
        if (!all.lines.length) return [el('p', { class: 'tt-empty', text: 'Nothing yet. Mark attendance or give an advance and it shows here.' })];
        return [
            el('div', { class: 'tt-card sp-book' }, [
                el('div', { class: 'sp-line is-head' }, [el('span', { text: 'Date' }), el('span', { text: 'What' }), el('span', { class: 'sp-a', text: 'Amount' }), el('span', { class: 'sp-after', text: 'Balance' })]),
                ...accountRows(all)
            ]),
            el('p', { class: 'ca-note', text: 'Advance given → advance goes up. Each day of work → the day’s wage comes off the advance. When the advance is 0, wages add up to pay.' }),
            isOwnerOrLocal() && all.lines.some((l) => l.entry) ? el('p', { class: 'ca-note', text: 'Added by mistake? Tap the advance or wages line, then Delete.' }) : null,
            btn('Share as picture', { ic: 'share-2', cls: 'tt-wide', onclick: () => shareAccount(app, w, all, sheet) })
        ];
    }

    function attendanceTab(w, att) {
        const [y, m] = month.split('-').map(Number);
        const days = new Date(y, m, 0).getDate();
        const lead = (new Date(y, m - 1, 1).getDay() + 6) % 7;
        const t = todayYmd();
        const marks = new Map(att.filter((a) => a && !a.deleted && a.workerId === w.id && a.date.startsWith(month) && a.status !== 'none').map((a) => [a.date, a.status]));
        const count = { present: 0, half: 0, absent: 0, holiday: 0 };
        marks.forEach((s) => { if (s in count) count[s] += 1; });
        const cells = [];
        for (let i = 0; i < lead; i++) cells.push(el('span', { class: 'sp-cal-x', 'aria-hidden': 'true' }));
        for (let d = 1; d <= days; d++) {
            const ymd = `${month}-${pad(d)}`;
            const st = marks.get(ymd) || '';
            cells.push(el('button', {
                type: 'button', class: `sp-cal-d${st ? ` is-${st}` : ''}${pickDay === ymd ? ' is-pick' : ''}`, disabled: ymd > t,
                'aria-label': `${d} ${MONTHS[m - 1]}: ${st ? STATUS_LABEL[st] : 'not marked'}`, text: String(d),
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
                    seg(`spDay${w.id.slice(-6)}`, [...STATUSES.map((s) => ({ key: s.key, label: s.key === 'half' ? 'Half' : s.label })), { key: 'none', label: 'Clear' }], marks.get(pickDay) || '', (v) => setMark(w, pickDay, v))
                ]) : el('p', { class: 'ca-note', text: 'Tap a day to change it.' })
            ])
        ];
    }

    function detailsTab(w) {
        const rig = w.rigId ? rigById(w.rigId)?.name || 'Old rig' : 'Office / no rig';
        const kv = (k, v) => (v ? el('div', { class: 'sp-kv' }, [el('span', { text: k }), el('strong', { text: v })]) : null);
        const wages = (w.wages || []).map((x) => `${Number(x.perMonth) ? `₹${Number(x.perMonth).toLocaleString('en-IN')}/month` : `₹${Number(x.perDay || 0).toLocaleString('en-IN')}/day`} from ${shortDate(x.from)}`).reverse().join(' · ');
        const rows = [
            kv('Mobile', showPhone(w.phone)), kv('Work', typeOf(w.type).label), kv('Rig', rig), kv('Address', w.address),
            kv('Reference', [w.refName, showPhone(w.refPhone)].filter(Boolean).join(' · ')),
            kv('Aadhaar', w.aadhaar), kv('Driving licence', w.licence),
            ...EXTRA_FIELDS.map((f) => kv(f.label, f.type === 'date' && w[f.key] ? shortDate(w[f.key]) : w[f.key])),
            ...(w.own || []).map((o) => kv(o.label, o.value)),
            kv('Joined on', w.joinedOn ? shortDate(w.joinedOn) : ''),
            kv('Advance before joining', w.opening?.amount ? inr(w.opening.amount) : ''),
            kv('Wages paid', PAY_CYCLES.find((c) => c.key === payCycleOf(w))?.label),
            kv('Pay history', wages)
        ].filter(Boolean);
        const left = !isActive(w);
        return [
            el('div', { class: 'tt-card sp-kvs' }, rows),
            el('div', { class: 'tt-acts is-two' }, [
                btn('Edit details', { ic: 'pencil', onclick: () => openEditStaff(app, w, { onDone: render }) }),
                btn(left ? 'Make active' : 'Make inactive', {
                    ic: left ? 'user-check' : 'user-x',
                    onclick: () => { setWorkerActive(app, w, left); sheet.say(left ? `${w.name} is active again.` : `${w.name} is inactive: not on the attendance list. Their record and wages stay.`, true); render(); }
                })
            ]),
            isOwnerOrLocal() ? btn('Delete', { kind: 'danger', ic: 'trash-2', cls: 'tt-wide', onclick: () => deleteWorker(app, w, { onDone: () => sheet.close() }) }) : null
        ];
    }

    function render() {
        const w = readWorkers().find((x) => x.id === workerId);
        if (!w) { sheet.close(); return; }
        const att = readAttendance();
        const cash = readCash();
        const all = ledger(w, att, cash);
        sheet.body.closest('.tt-sheet').querySelector('h2').textContent = workerLabel(w);
        sheet.body.closest('.tt-sheet').querySelector('.tt-head .is-head')?.replaceWith(workerAvatar(w, 'tt-tile is-head', 38));
        sheet.setSub([typeOf(w.type).label, w.rigId ? rigById(w.rigId)?.name : '', wageText(w), !isActive(w) ? 'Inactive' : ''].filter(Boolean).join(' · '));
        sheet.body.replaceChildren(...[
            head(w),
            balanceBox(w, all),
            moneyPart(w, all),
            todayPart(w),
            monthStats(w, att, cash),
            seg('spTab', [{ key: 'account', label: 'Account' }, { key: 'attendance', label: 'Attendance' }, { key: 'details', label: 'Details' }], tab, (v) => { tab = v; render(); }),
            ...(tab === 'account' ? accountTab(w, all) : tab === 'attendance' ? attendanceTab(w, att) : detailsTab(w))
        ].filter(Boolean));
        paintIcons();
    }
    render();
    return sheet;
}

/** The account as a picture (WhatsApp it to the person): last 40 lines and the balance. */
async function shareAccount(app, w, all, sheet) {
    if (typeof html2canvas === 'undefined') { sheet.say('Picture maker not loaded yet. Check the internet and try again.'); return; }
    const b = balanceWords(all.balance);
    const card = el('div', { class: 'sp-share' }, [
        el('div', { class: 'sp-share-h' }, [el('strong', { text: getAccess()?.companyName || 'Account' }), el('span', { text: `${workerLabel(w)} · ${shortDate(todayYmd())}` })]),
        el('div', { class: `sp-bal ${b.cls}` }, [el('small', { text: all.balance < 0 ? 'Advance still to work off' : all.balance > 0 ? `To pay ${w.name}` : 'All settled' }), el('strong', { text: b.amount })]),
        el('div', { class: 'sp-book' }, [
            el('div', { class: 'sp-line is-head' }, [el('span', { text: 'Date' }), el('span', { text: 'What' }), el('span', { class: 'sp-a', text: 'Amount' }), el('span', { class: 'sp-after', text: 'Balance' })]),
            ...accountRowsPlain(all.lines.slice(0, 40))
        ])
    ]);
    const host = el('div', { class: 'sp-share-host' }, [card]);
    document.body.appendChild(host);
    try {
        // eslint-disable-next-line no-undef
        const canvas = await html2canvas(card, { scale: 2, backgroundColor: '#ffffff', logging: false });
        const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
        const name = `${w.name.replace(/[^\w]+/g, '-')}-account.png`;
        const file = blob ? new File([blob], name, { type: 'image/png' }) : null;
        if (file && navigator.canShare?.({ files: [file] })) {
            try { await navigator.share({ files: [file], title: `${w.name} account` }); } catch { /* closed */ }
        } else if (blob) {
            const a = el('a', { href: URL.createObjectURL(blob), download: name });
            document.body.appendChild(a); a.click(); a.remove();
            app?.showToast?.('Picture saved');
        }
    } catch {
        sheet.say('Could not make the picture. Try again.');
    } finally { host.remove(); }
}

function accountRowsPlain(lines) {
    return lines.map((l) => el('div', { class: `sp-line is-${l.kind}` }, [
        el('span', { class: 'sp-d', text: dayMon(l.date) }),
        el('span', { class: 'sp-w' }, [el('strong', { text: lineTitle(l) })]),
        el('span', { class: 'sp-a', text: l.amount ? inr(l.amount) : '—' }),
        el('span', { class: `sp-after ${l.after < 0 ? 'is-owe' : l.after > 0 ? 'is-pay' : ''}`, text: afterText(l.after) })
    ]));
}
