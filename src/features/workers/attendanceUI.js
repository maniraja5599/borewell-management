// "Attendance & wages" sheet (Menu → Staff → Mark today).
//   Day    pick a date, mark each ACTIVE worker present / half day / absent / holiday (one tap saves),
//          "All present", "Holiday for all", the day's wages.
//   Wages  each worker's balance (we owe them / they owe us), this pay period, advances and wage
//          payments. Money given here is a cash entry, so it leaves the payer's cash in hand.
// Who: owner everything; office staff with "workers" (money needs "expenses" too); managers the
// workers of their rigs. Office staff (no rig) are marked only by the owner / office (server 0017).
// Logic: attendanceMath.js.
import { STORAGE_KEYS, storage } from '../../data/storage.js';
import { can, isOwnerOrLocal, seesLikeOffice, visibleRigs, getCurrentRig, currentUser, lockedText, seesRig } from '../../cloud/access.js';
import { paintIcons } from '../../ui/icon.js';
import { el, btn, input, seg, openSheet, item, label, pill } from '../../ui/sheet.js';
import { rigPick } from '../../ui/rigPick.js';
import { readWorkers, groupByRig } from './workersUI.js';
import { wageOn, wageText, todayYmd, workerLabel, typeOf } from './workersMath.js';
import { workerAvatar } from './workerLook.js';
import { shortDate } from '../tools/toolsMath.js';
import {
    STATUSES, PAY_CYCLES, payCycleOf, isActive, markDay, markAll, upsertAll, marksOn, daySummary, ledger, payNow, addDays, fmtDays,
    byWorker, rigOnDay
} from './attendanceMath.js';
import { LOCAL_HOLDER, inr } from '../cash/cashMath.js';
import { moneyForm } from './moneyForm.js';
import { answerMarks, refreshStaffApp, waitingMarks } from './staffAppStore.js';

export const readAttendance = () => storage.getList(STORAGE_KEYS.attendance) || [];
const readCash = () => storage.getList(STORAGE_KEYS.cash) || [];
const save = (app, key, list) => (app?.saveToStorage ? app.saveToStorage(key, list) : (storage.setList(key, list), true));
const me = () => currentUser() || LOCAL_HOLDER;
const OFFICE = 'office';
const LOCAL = 'local';
const ALL = 'all';
const STATUS_LABEL = Object.fromEntries(STATUSES.map((s) => [s.key, s.label]));

/** Today's marks of these people, in one line. */
function attendanceLine(active) {
    if (!active.length) return 'Present / absent, advances, wages';
    const s = daySummary(active, readAttendance(), todayYmd());
    return s.unmarked === active.length ? `Today not marked · ${active.length} working` : `Today ${s.present + s.half} at work · ${s.unmarked} not marked`;
}

/** place: 'all', 'office' or a rig id = opens there; none = the rig in use. */
export function openAttendance(app, { tab: startTab = 'day', place: startPlace = null } = {}) {
    if (!can('workers')) { app?.showToast?.(lockedText('Attendance')); return; }
    const rigs = visibleRigs();
    const officeToo = isOwnerOrLocal() || seesLikeOffice();
    const places = rigs.length
        ? [...(rigs.length > 1 ? [{ key: ALL, label: 'All rigs' }] : []), ...rigs.map((r) => ({ key: r.id, label: r.name })), ...(officeToo ? [{ key: OFFICE, label: 'Office' }] : [])]
        : [{ key: LOCAL, label: '' }];
    let tab = startTab === 'wages' ? 'wages' : 'day';
    let date = todayYmd();
    // Day: the rig they were on that day; a day on a rig this phone cannot see is not listed (cloud/moved.js).
    const rigOf = (w) => (tab === 'day' ? rigOnDay(w, date) : w.rigId || null);
    const inKey = (key) => (w) => (key === LOCAL ? true : key === ALL ? seesRig(rigOf(w)) : key === OFFICE ? !rigOf(w) : rigOf(w) === key);
    const has = (key) => Boolean(key) && places.some((p) => p.key === key);
    let place = has(startPlace) ? startPlace : has(getCurrentRig()?.id) ? getCurrentRig().id : places.find((p) => p.key !== ALL).key;
    // Nobody working here (e.g. all workers are in the Office): open where the workers are, so
    // "Mark attendance today" in Menu → Staff never lands on an empty list (phone test, 16 Dec 2026).
    const hasWorkers = (key) => readWorkers().some((w) => w && isActive(w) && inKey(key)(w));
    if (!hasWorkers(place)) place = places.find((p) => p.key !== ALL && hasWorkers(p.key))?.key || place;
    let open = null; // worker id with an open money form: `${id}:advance` | `${id}:wage`
    let expanded = null; // worker row kept open across redraws
    let restoring = false;

    const onChange = () => render();
    const events = ['drillrig:attendance-changed', 'drillrig:workers-changed', 'drillrig:cash-changed', 'drillrig:staff-app-changed'];
    const sheet = openSheet({ title: 'Attendance & wages', sub: '', ic: 'calendar-check', onClose: () => events.forEach((e) => window.removeEventListener(e, onChange)) });

    const workersHere = () => readWorkers().filter((w) => w && inKey(place)(w));
    /** The rigs with "3 of 4 marked" under each name: which rig is still to do. */
    function placesNow() {
        const active = readWorkers().filter((w) => w && isActive(w));
        const marks = marksOn(readAttendance(), date);
        return places.map((p) => {
            const here = active.filter(inKey(p.key));
            const n = here.filter((w) => marks.has(w.id)).length;
            return { ...p, sub: !here.length ? 'No staff' : tab === 'wages' ? `${here.length} staff` : n === here.length ? `All ${n} marked` : `${n} of ${here.length} marked` };
        });
    }
    /** One group per rig on "All rigs", one group without a name on a single rig. */
    const byRig = (people) => (place === ALL ? groupByRig(people, rigOf) : [['', people]]);

    function setMarks(records) {
        if (!records.length) return;
        save(app, STORAGE_KEYS.attendance, upsertAll(readAttendance(), records));
        render();
    }

    // ------------------------------------------------------------------ Day
    function dayView() {
        const today = todayYmd();
        const active = workersHere().filter(isActive);
        const att = readAttendance();
        const marks = marksOn(att, date);
        const s = daySummary(active, att, date);
        // "I came today" from their own phone (25 Dec 2026): shown by the name, counts after one tap here.
        const said = new Map(waitingMarks().filter((m) => m.day === date && active.some((w) => w.id === m.worker.id)).map((m) => [m.worker.id, m]));
        const dateBox = input('atDate', { type: 'date', value: date, max: today });
        dateBox.addEventListener('change', () => { if (dateBox.value && dateBox.value <= today) { date = dateBox.value; render(); } });
        const row = (w) => {
            const wage = wageOn(w, date);
            return el('div', { class: 'at-row' }, [
                el('div', { class: 'at-who' }, [
                    workerAvatar(w, 'tt-avatar', 30),
                    el('span', { class: 'at-name' }, [
                        el('strong', { text: workerLabel(w) }),
                        said.has(w.id) ? el('small', { class: 'st-says', text: `Says: ${STATUS_LABEL[said.get(w.id).status]}` }) : null,
                        el('small', { text: [typeOf(w.type).label, wageText(w, date) || (wage ? `₹${wage.toLocaleString('en-IN')}/day` : 'no wage set')].join(' · ') })
                    ])
                ]),
                seg(`at_${w.id}`, STATUSES.map((x) => ({ key: x.key, label: x.key === 'half' ? 'Half' : x.label })), marks.get(w.id) || '', (v) => {
                    const r = markDay(w, date, v, { by: me() });
                    if (r.error) { sheet.say(r.error); return; }
                    setMarks([r.record]);
                })
            ]);
        };
        const prev = btn('', { ic: 'chevron-left', cls: 'at-step', onclick: () => { date = addDays(date, -1); render(); } });
        const next = btn('', { ic: 'chevron-right', cls: 'at-step', disabled: date >= today, onclick: () => { if (date < today) { date = addDays(date, 1); render(); } } });
        prev.setAttribute('aria-label', 'Day before');
        next.setAttribute('aria-label', 'Next day');
        return [
            el('div', { class: 'at-date' }, [prev, dateBox, next]),
            el('div', { class: 'tt-card at-sum' }, [
                el('div', { class: 'tt-stats' }, [
                    el('div', {}, [el('small', { text: date === today ? 'Today' : shortDate(date) }), el('strong', { text: `${s.present + s.half} at work` })]),
                    el('div', {}, [el('small', { text: 'Wages for the day' }), el('strong', { text: inr(s.wages) })])
                ]),
                el('p', { class: 'ca-note', text: `${s.present} present · ${s.half} half day · ${s.absent} absent${s.holiday ? ` · ${s.holiday} holiday` : ''}${s.unmarked ? ` · ${s.unmarked} not marked` : ''}` })
            ]),
            said.size ? btn(`OK, ${said.size} who said ${said.size === 1 ? 'it' : 'they came'}`, { kind: 'pri', ic: 'check-check', cls: 'tt-wide', onclick: async (e) => {
                e.currentTarget.disabled = true;
                try { const k = await answerMarks(app, [...said.values()], true, me()); sheet.say(`${k} marked as they said.`, true); } catch (err) { sheet.say(err.message); }
                render();
            } }) : null,
            active.length ? el('div', { class: 'at-acts' }, [
                btn('All present', { kind: 'soft', ic: 'check-check', onclick: () => {
                    // Only the ones not marked yet: a tap never undoes someone's absent / half day.
                    const r = markAll(active.filter((w) => !marks.has(w.id)), date, 'present', { by: me() });
                    if (r.error) sheet.say(r.error); else { setMarks(r.records); sheet.say(r.records.length ? `${r.records.length} marked present.` : 'Everyone is already marked.', true); }
                } }),
                btn('Holiday for all', { kind: 'soft', ic: 'sun', onclick: () => {
                    const r = markAll(active, date, 'holiday', { by: me() });
                    if (r.error) sheet.say(r.error); else { setMarks(r.records); sheet.say(`Holiday for everyone on ${shortDate(date)}. No wages that day.`, true); }
                } })
            ]) : null,
            ...(active.length ? byRig(active).flatMap(([name, people]) => [name ? label(name, people.length) : null, el('div', { class: 'tt-card' }, [el('div', { class: 'at-list' }, people.map(row))])]).filter(Boolean)
                : [el('p', { class: 'tt-empty', text: 'No active workers here. Add them in Menu › Staff (or make them active).' })])
        ];
    }

    // ------------------------------------------------------------------ Wages
    let form = null; // { of, el }: the money form on the screen; what is typed stays when the list is drawn again
    function moneyFormFor(w, type, suggested) {
        const of = `${w.id}:${type}`;
        form = { of, el: moneyForm(app, w, type, {
            suggested, start: form?.of === of ? form.el.typed() : {},
            onCancel: () => { open = null; form = null; render(); },
            onSaved: (entry, text) => { open = null; form = null; sheet.say(text, true); render(); }
        }) };
        return form.el;
    }

    function wageRow(w, att, cash) {
        const row = wageItem(w, att, cash);
        row.dataset.wid = w.id;
        row.querySelector('.tt-row')?.addEventListener('click', () => { if (!restoring) expanded = expanded === w.id ? null : w.id; });
        return row;
    }

    function wageItem(w, att, cash) {
        const p = payNow(w, att, cash);
        const cycle = payCycleOf(w);
        const pillEl = p.toPay ? pill(`Pay ${inr(p.toPay)}`, 'is-warn') : p.owesUs ? pill(`Owes ${inr(p.owesUs)}`, 'is-office') : pill('Settled', 'is-ok');
        return item({
            avatar: workerAvatar(w, `tt-avatar${isActive(w) ? '' : ' is-muted'}`, 30),
            title: workerLabel(w),
            subText: `${p.range.label}: ${fmtDays(p.period.days)} day${p.period.days === 1 ? '' : 's'} · ${inr(p.period.earned)} · ${PAY_CYCLES.find((c) => c.key === cycle).label} pay`,
            pill: pillEl,
            bodyKids: () => {
                const all = ledger(w, att, cash);
                const money = can('expenses');
                return [
                    el('div', { class: 'tt-stats' }, [
                        el('div', {}, [el('small', { text: 'Days worked' }), el('strong', { text: fmtDays(all.days) })]),
                        el('div', {}, [el('small', { text: 'Wages earned' }), el('strong', { text: inr(all.earned) })]),
                        el('div', {}, [el('small', { text: 'Advances' }), el('strong', { text: inr(all.advances) })]),
                        el('div', {}, [el('small', { text: 'Wages paid' }), el('strong', { text: inr(all.paid) })])
                    ]),
                    el('p', { class: `at-bal${all.balance < 0 ? ' is-neg' : all.balance === 0 ? ' is-ok' : ''}`, text: all.balance > 0 ? `You owe ${w.name} ${inr(all.balance)}` : all.balance < 0 ? `${w.name} owes you ${inr(-all.balance)} (advance)` : 'All settled' }),
                    el('div', { class: 'tt-block' }, [el('span', { class: 'tt-mini', text: 'Pay' }), seg(`atCycle${String(w.id || '').slice(-6)}`, PAY_CYCLES, cycle, (v) => {
                        save(app, STORAGE_KEYS.workers, readWorkers().map((x) => (x.id === w.id ? { ...x, payCycle: v, updatedAt: new Date().toISOString() } : x)));
                        render();
                    })]),
                    money && open === `${w.id}:advance` ? moneyFormFor(w, 'advance') : null,
                    money && open === `${w.id}:wage` ? moneyFormFor(w, 'wage', p.toPay) : null,
                    money && !open?.startsWith(w.id) ? el('div', { class: 'tt-acts is-two' }, [
                        btn('Give advance', { ic: 'hand-coins', onclick: () => { open = `${w.id}:advance`; render(); } }),
                        btn('Pay wages', { kind: 'pri', ic: 'indian-rupee', onclick: () => { open = `${w.id}:wage`; render(); } })
                    ]) : null,
                    all.lines.length ? el('ol', { class: 'tl-mm at-lines' }, all.lines.slice(0, 30).map((l) => el('li', {}, [
                        el('span', { text: `${shortDate(l.date)} · ${l.kind === 'day' ? STATUS_LABEL[l.status] : l.kind === 'advance' ? 'Advance' : l.kind === 'opening' ? 'Advance before joining' : l.kind === 'moved' ? 'Before this rig' : 'Wages paid'}` }),
                        el('strong', { text: l.kind === 'day' ? (l.amount ? `+${inr(l.amount)}` : '—') : `${l.sign > 0 ? '+' : '−'}${inr(l.amount)}` })
                    ]))) : el('p', { class: 'ca-note', text: 'No days or payments yet.' })
                ];
            }
        });
    }

    function wagesView() {
        const mine = byWorker(readAttendance(), readCash()); // split once: 100 people do not walk every day 100 times
        const bal = (w) => ledger(w, ...mine(w.id)).balance;
        const here = workersHere();
        const active = here.filter(isActive);
        // Inactive workers stay listed while money is still open with them.
        const inactive = here.filter((w) => !isActive(w) && bal(w) !== 0);
        const owed = active.concat(inactive).reduce((s, w) => s + Math.max(0, bal(w)), 0);
        return [
            el('div', { class: 'tt-card' }, [el('div', { class: 'tt-stats' }, [
                el('div', {}, [el('small', { text: 'Wages to pay' }), el('strong', { text: inr(owed) })]),
                el('div', {}, [el('small', { text: 'Workers' }), el('strong', { text: `${active.length} active` })])
            ])]),
            ...(active.length ? byRig(active).flatMap(([name, people]) => [name ? label(name, people.length) : null, el('div', { class: 'tt-card' }, [el('div', { class: 'tt-list' }, people.map((w) => wageRow(w, ...mine(w.id))))])])
                : [el('p', { class: 'tt-empty', text: 'No active workers here.' })]),
            inactive.length ? label('Inactive, money still open', inactive.length) : null,
            inactive.length ? el('div', { class: 'tt-card' }, [el('div', { class: 'tt-list' }, inactive.map((w) => wageRow(w, ...mine(w.id))))]) : null
        ];
    }

    function render() {
        const name = places.find((p) => p.key === place)?.label;
        sheet.setSub(`${name ? `${name} · ` : ''}${attendanceLine(workersHere().filter(isActive))}`);
        sheet.body.replaceChildren(...[
            places.length > 1 ? rigPick('atPlace', placesNow(), place, (v) => { place = v; open = null; render(); }) : null,
            seg('atTab', [{ key: 'day', label: 'Day' }, { key: 'wages', label: 'Wages' }], tab, (v) => { tab = v; render(); }),
            ...(tab === 'day' ? dayView() : wagesView())
        ].filter(Boolean));
        // Keep the worker you were working on open after a redraw (a save redraws the list).
        if (tab === 'wages' && expanded) {
            restoring = true;
            sheet.body.querySelector(`.tt-item[data-wid="${CSS.escape(expanded)}"] .tt-row`)?.click();
            restoring = false;
        }
        paintIcons();
    }

    events.forEach((e) => window.addEventListener(e, onChange));
    render();
    refreshStaffApp(60e3);
}
