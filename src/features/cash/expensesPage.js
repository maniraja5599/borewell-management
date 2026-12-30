// Expenses, the page in the bottom bar (owner picked A, 24 Dec 2026, canvas Quick expenses; before that a popup in Menu).
// ONE PAGE PER DAY (owner, 20 Dec 2026): ‹ date ›, what was spent (Diesel · Staff · Other), the day's lines with their
// pictures, and one big "Add expense" that is always on the screen (expenseAdd.js).
//   Owner / office: the month so far, Everyone / Me / each person, hand-overs waiting for "Received ✓", expense names.
//   Staff (manager): "Cash with you" and "Give cash back to owner". A manager's lines show "by Ravi" to the owner.
//   Day | Month | Year (30 Dec 2026): the month or the year on the same page, expensePeriod.js + spendPeriods.js.
//   Day book: cash at start + got − spent = cash tonight. Not the same as the cash counted? The owner taps Adjust cash (cashAdjust.js).
// Diesel, advance and wages keep their one form each. Old entries are not changed. Rules: cashMath.js.
// Who: owner everything; manager their rigs, only their own entries; office with "expenses"; view only sees.
import { can, isOwnerOrLocal, isViewer, getRole, visibleRigs, lockedText, onAccessChange } from '../../cloud/access.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { el, btn, field, input, seg, openSheet, item, label, pill } from '../../ui/sheet.js';
import { needsList, rigPick } from '../../ui/rigPick.js';
import { pickLine } from '../../ui/ledger.js';
import { rigSlot } from '../../ui/rigArt.js';
import { viewOnlyLine } from '../../ui/viewOnly.js';
import { todayYmd } from '../workers/workersMath.js';
import { addDays } from '../workers/attendanceMath.js';
import { readWorkers } from '../workers/workersUI.js';
import { workerAvatar } from '../workers/workerLook.js';
import { openStaffPerson } from '../workers/staffPerson.js';
import { shortDate } from '../tools/toolsMath.js';
import { dieselEditor } from '../stock/dieselForm.js';
import { moveName } from '../stock/moveStore.js';
import { STORAGE_KEYS } from '../../data/storage.js';
import {
    PAID_BY, FROM, TO, makeEntry, markReceived, undoReceived, adoptLocalEntries, cashBook, holders, pendingHandovers,
    spendSummary, daySpend, dayBook, entryTitle, entryLine, inr
} from './cashMath.js';
import { billsAndAdvances } from '../bookings/bookingStore.js';
import { artOf } from './expenseArt.js';
import { cashChanged, expensePlaces, isReceiver, learned, loadLearned, LOCAL, me, namePic, OFFICE, readCash, readNames, rigIdOf, saveCash, upsertCash } from './expenseStore.js';
import { askDeleteEntry, openGiveBack } from './cashUI.js';
import { openExpenseAdd } from './expenseAdd.js';
import { adjustCash } from './cashAdjust.js';
import { openNamePick, openNames } from './expenseNamePick.js';
import { VIEWS, bigSum, periodBar, periodBody } from './expensePeriod.js';
import { keyOf, spendOf } from './spendPeriods.js';

const TAB = 'tab-expenses';
const ALL = 'all';
const PICS = { diesel: 'fuel', in: 'arrow-down', handover: 'arrow-up', advance: 'hand-coins', wage: 'hand-coins' };
const FIRST_ROWS = 60; // a day never has more; a month typed on one day opens as fast
const dayWords = (d) => {
    const t = todayYmd();
    const [y, m, dd] = d.split('-').map(Number);
    const at = new Date(y, m - 1, dd);
    const dm = `${dd} ${at.toLocaleString('en-IN', { month: 'short' })}`;
    return d === t ? `Today · ${at.toLocaleString('en-IN', { weekday: 'short' })} ${dm}` : d === addDays(t, -1) ? `Yesterday · ${dm}` : `${at.toLocaleString('en-IN', { weekday: 'short' })} ${dm}`;
};
/** "4:10 PM", only when it was written on that day. */
const timeOf = (e) => {
    const d = e?.createdAt ? new Date(e.createdAt) : null;
    if (!d || Number.isNaN(d.getTime()) || todayYmd(d) !== e.date) return '';
    return `${d.getHours() % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')} ${d.getHours() < 12 ? 'AM' : 'PM'}`;
};

export function initExpenses(app) {
    const panel = document.getElementById(TAB);
    if (!panel || !app) return;
    const page = el('div', { class: 'ex-page' });
    panel.append(page);
    const st = { place: null, day: todayYmd(), who: null, rows: FIRST_ROWS, seen: todayYmd(), view: 'day', key: '', all: false, pick: '', allThings: false };
    let book = null; // the open Day book popup draws itself again

    const active = () => panel.classList.contains('active');
    const where = () => { const { places, start } = expensePlaces(); if (!places.some((p) => p.key === st.place)) st.place = start; return places; };
    const placeName = (rigId) => { const rigs = visibleRigs(); return rigId ? (rigs.find((r) => r.id === rigId)?.name || 'Rig') : (rigs.length ? 'Office' : ''); };
    const say = (t) => app.showToast?.(t);
    // Server rule (0016): managers change only their own entries; office staff (with "expenses") any.
    // A manager's hand-over is fixed once saved (the owner / office may tick it at any moment).
    const mayEdit = (e) => !e.fix && !isViewer() && (isReceiver() || (!e.receivedAt && e.type !== 'handover' && e.holderId === me().id));
    const inPlace = (e) => ((st.all && st.view !== 'day') || st.place === LOCAL ? true : st.place === OFFICE ? !e.rigId : e.rigId === st.place);
    const holderId = () => (st.who === ALL ? null : st.who);
    const put = (entry, text) => { if (!upsertCash(app, entry)) return false; if (text) say(text); cashChanged(); return true; };

    // ------------------------------------------------------------------ change one entry
    function editForm(e) {
        // Diesel has ONE form for the whole app (stock/dieselForm.js: vehicle, discount, tank check).
        if (e.type === 'diesel') {
            return el('div', { class: 'tt-form' }, [dieselEditor(app, { rigId: e.rigId, existing: e, withSource: true, say, onCancel: null, onSaved: (x) => { say(`✅ ${entryTitle(x)}${x.amount ? ` · ${inr(x.amount)}` : ''} saved.`); render(); cashChanged(); } })]);
        }
        const uid = e.id.slice(-6);
        let cat = { key: e.category, label: e.categoryLabel, pic: e.ic || '', own: Boolean(e.ic) };
        let paidBy = e.paidBy || 'cash';
        let from = e.from || 'owner';
        let to = e.to || 'owner';
        const amount = input(`caAmt${uid}`, { 'data-money': '1', type: 'number', inputmode: 'numeric', min: '1', step: '1', placeholder: 'e.g. 500', value: e.amount ?? '' });
        const date = input(`caDate${uid}`, { type: 'date', value: e.date || todayYmd(), max: todayYmd() });
        const note = input(`caNote${uid}`, { type: 'text', maxlength: '200', placeholder: 'Optional', value: e.note || '' });
        const err = el('p', { class: 'tt-msg', role: 'alert', hidden: true });
        const block = (t, kid) => el('div', { class: 'tt-block' }, [el('span', { class: 'tt-mini', text: t }), kid]);
        const money = el('div', { class: 'tt-fields is-half' }, [field(amount.id, 'Amount (₹)', amount), field(date.id, 'Date', date)]);
        let name = null;
        const kids = [];
        if (e.type === 'expense') {
            const line = el('button', { type: 'button', class: 'rp-line ex-what', onclick: () => openNamePick(app, { onPick: (n) => { cat = n; paintCat(); } }) });
            const paintCat = () => { line.replaceChildren(namePic({ ...cat, ic: cat.ic || artOf({ key: cat.key, label: cat.label, ic: cat.pic }, learned()) }, 26), el('strong', { text: cat.label || 'Expense' }), el('small', { text: 'Change' }), icon('chevron-down')); paintIcons(); };
            paintCat();
            kids.push(block('What for', line), money, block('Paid by', seg(`caPaid${uid}`, PAID_BY, paidBy, (k) => { paidBy = k; })));
        } else if (e.type === 'in') {
            name = input(`caName${uid}`, { type: 'text', maxlength: '80', placeholder: 'Optional', value: e.fromName || '' });
            kids.push(block('Who gave it', seg(`caFrom${uid}`, FROM, from, (k) => { from = k; })), field(name.id, 'Name', name), money);
        } else {
            name = input(`caName${uid}`, { type: 'text', maxlength: '80', placeholder: 'Optional', value: e.toName || '' });
            kids.push(block('Given to', seg(`caTo${uid}`, TO, to, (k) => { to = k; })), field(name.id, 'Name', name), money);
        }
        kids.push(field(note.id, 'Note', note), err);
        const save = () => {
            const res = makeEntry({
                type: e.type, date: date.value, note: note.value, amount: amount.value, category: cat.key, paidBy,
                from, fromName: e.type === 'in' ? name.value : '', to, toName: e.type === 'handover' ? name.value : '', rigId: e.rigId
            }, { existing: e, me: me(), cats: cat.key ? [cat] : [] });
            if (res.error) { err.hidden = false; err.textContent = res.error; return; }
            if (!upsertCash(app, res.entry)) return;
            say(`✅ ${entryTitle(res.entry)}${res.entry.amount ? ` · ${inr(res.entry.amount)}` : ''} saved.`);
            render();
            cashChanged();
        };
        return el('div', { class: 'tt-form' }, [...kids, el('div', { class: 'tt-acts is-two' }, [btn('Save', { kind: 'pri', ic: 'check', onclick: save })])]);
    }

    // ------------------------------------------------------------------ add
    // On the Month and Year side a new entry is for today, and the page goes to the month it went into.
    const add = (start = null) => openExpenseAdd(app, { place: st.place, day: st.view === 'day' ? st.day : todayYmd(), start, onSaved: (e, place) => { st.day = e.date; st.place = place; if (st.view !== 'day') st.key = keyOf(st.view, e.date); render(); } });
    /** Day | Month | Year. key = '2026-12' or '2026'; left out = the one of the day on the page. */
    const show = (view, key = '') => { st.view = view; st.key = view === 'day' ? '' : key || keyOf(view, st.day); st.pick = ''; st.allThings = false; render(); };
    const showDay = (day) => { st.day = day; st.rows = FIRST_ROWS; show('day'); window.scrollTo(0, 0); };
    const giveBack = () => openGiveBack(app, { rigId: rigIdOf(st.place), onSaved: render });

    // ------------------------------------------------------------------ parts
    function dateBar(id, again) {
        const t = todayYmd();
        const move = (d) => { if (d && d <= t) { st.day = d; st.rows = FIRST_ROWS; again(); } };
        const box = input(id, { type: 'date', value: st.day, max: t, 'aria-label': 'Pick a day' });
        box.addEventListener('change', () => move(box.value));
        return el('div', { class: 'ex-date' }, [
            el('button', { type: 'button', class: 'tt-icon-btn', 'aria-label': 'Day before', onclick: () => move(addDays(st.day, -1)) }, [icon('chevron-left')]),
            el('label', { class: 'ex-date-l' }, [el('span', { text: dayWords(st.day) }), box]),
            el('button', { type: 'button', class: 'tt-icon-btn', 'aria-label': 'Next day', disabled: st.day >= t, onclick: () => move(addDays(st.day, 1)) }, [icon('chevron-right')])
        ]);
    }

    /** Everyone / Me / each person who has cash lines (owner / office only). */
    function whoChips(all, id, again) {
        if (!isReceiver()) return null;
        const hs = holders(all.filter(inPlace), billsAndAdvances(app), me()).filter((h) => h.id);
        if (hs.length < 2 && st.who === ALL) return null;
        const mine = isViewer() ? [] : hs.filter((h) => h.id === me().id);
        const others = hs.filter((h) => h.id !== me().id);
        const opts = [{ key: ALL, label: 'Everyone' }, ...mine.map((h) => ({ key: h.id, label: 'Me' })), ...others.map((h) => ({ key: h.id, label: h.name }))];
        if (!opts.some((o) => o.key === st.who)) st.who = ALL;
        const show = (v) => { st.who = v; again(); };
        if (!needsList(opts)) return seg(id, opts, st.who, show);
        const cash = new Map(hs.map((h) => [h.id, `Cash in hand ${inr(h.balance)}`]));
        return pickLine(`${id}Pick`, { text: opts.find((o) => o.key === st.who).label, title: 'Whose entries?', ic: 'users', value: st.who, find: 'Search name', options: opts.map((o) => ({ ...o, sub: cash.get(o.key) || '' })), onPick: show });
    }

    /** "Came from Rig 1" / "Went to Rig 2" when it is one rig this month, else "Stock from / to other rigs". */
    function moveWords(all) {
        const ms = all.filter((e) => e.type === 'move' && inPlace(e) && e.date >= `${st.day.slice(0, 8)}01` && e.date <= st.day);
        const names = new Set(ms.map(moveName));
        if (names.size === 1) return [...names][0].replace(/^From/, 'Came from').replace(/^To/, 'Went to');
        return ms.every((e) => e.amount > 0) ? 'Came from other rigs' : ms.every((e) => e.amount < 0) ? 'Went to other rigs' : 'From and to other rigs';
    }

    function hero(all) {
        const list = all.filter(inPlace);
        const ds = daySpend(list, { day: st.day, holderId: holderId() });
        const month = spendSummary(list, { start: `${st.day.slice(0, 8)}01`, end: st.day, holderId: holderId() });
        const b = isReceiver() ? null : cashBook(all, billsAndAdvances(app), me().id);
        const right = b ? ['Cash with you', b.balance] : [`${new Date(`${st.day}T00:00:00`).toLocaleString('en-IN', { month: 'long' })} so far`, month.total];
        const mini = (t, v) => el('div', {}, [el('small', { text: t }), el('strong', { text: inr(v) })]);
        return [
            el('div', { class: 'ex-hero' }, [
                el('div', {}, [el('small', { text: st.day === todayYmd() ? 'Spent today' : `Spent on ${shortDate(st.day)}` }), bigSum(ds.total), el('span', { text: `${ds.count} ${ds.count === 1 ? 'entry' : 'entries'}` })]),
                el('button', { type: 'button', class: 'ex-book', onclick: openBook }, [el('small', { text: right[0] }), el('strong', { class: `ex-big${b ? ' ca-bal' : ''}${right[1] < 0 ? ' is-neg' : ''}`, text: inr(right[1]) }), el('span', { text: 'Day book ›' })])
            ]),
            ds.total ? el('div', { class: 'ex-mini' }, [mini('Diesel', ds.diesel), mini('Staff', ds.staff), mini('Other', ds.other)]) : null,
            ds.moved ? el('p', { class: 'ex-month', text: `${ds.moved > 0 ? 'Stock from other rigs' : 'Stock to other rigs'} ${inr(ds.moved)} is in it, not cash` }) : null,
            month.moved ? el('div', { class: 'ex-parts' }, [['Paid in cash or UPI', month.total - month.moved], [moveWords(all), month.moved]].map(([t, v]) => el('div', {}, [el('span', { text: t }), el('b', { text: inr(v) })]))) : null,
            b && b.lines.length ? el('p', { class: 'ex-line', text: [`Got ${inr(b.received)} from owner`, b.collected ? `from customers ${inr(b.collected)}` : '', `spent ${inr(b.spent)}`, `gave back ${inr(b.handedOver)}`, b.fixed ? `put right ${b.fixed > 0 ? '+' : ''}${inr(b.fixed)}` : ''].filter(Boolean).join(' · ') }) : null,
            b?.pendingCount ? el('p', { class: 'wk-warn' }, [icon('clock'), el('span', { text: `${inr(b.pending)} given back, waiting for the owner's "Received ✓". Still counted with you.` })]) : null,
            b && b.balance < 0 ? el('p', { class: 'wk-warn' }, [icon('triangle-alert'), el('span', { text: 'Spent more than you had. Ask the owner to add the cash given to you.' })]) : null
        ];
    }

    function openBook() {
        const sheet = openSheet({ title: 'Day book', sub: 'Cash of one person for one day', ic: 'book-open', onClose: () => { book = null; render(); } });
        const draw = () => {
            const all = readCash().filter((e) => e && !e.deleted);
            const holder = st.who === ALL ? me().id : st.who;
            const d = dayBook(all, billsAndAdvances(app), holder, st.day);
            const name = holder === me().id ? 'You' : (holders(all, billsAndAdvances(app), null).find((h) => h.id === holder)?.name || 'They');
            const line = (t, sub, v, cls = '') => el('div', { class: `ex-bk-r ${cls}` }, [el('span', {}, [el('strong', { text: t }), sub ? el('small', { text: sub }) : null]), el('b', { text: v })]);
            const rows = d.lines.map((l) => {
                const e = l.entry;
                const t = l.kind === 'collection' ? `${l.bill.bookingId ? (l.amount < 0 ? 'Advance given back' : 'Booking advance') : 'Bill payment'} · ${l.bill.custName || l.bill.billNo}` : entryTitle(e);
                const sub = [timeOf(e), l.kind === 'collection' ? l.bill.billNo : entryLine(e)].filter(Boolean).join(' · ');
                const v = l.amount > 0 ? `+ ${inr(l.amount)}` : l.amount < 0 ? `− ${inr(-l.amount)}` : (e?.type === 'handover' ? 'waiting' : 'not cash');
                return line(t, sub, v, l.amount > 0 ? 'is-in' : l.amount < 0 ? 'is-out' : 'is-zero');
            });
            sheet.body.replaceChildren(...[
                dateBar('caBookDay', draw),
                whoChips(all, 'caBookWho', draw),
                el('div', { class: 'tt-card ex-bk' }, [
                    line('Cash at start', 'Left from the days before', inr(d.start)),
                    line('+ Got', 'Bill payments in cash, cash given', `+ ${inr(d.got)}`, 'is-in'),
                    line('− Spent', 'Paid in cash, cash given back', `− ${inr(d.spent)}`, 'is-out'),
                    d.fixed ? line('Adjusted', 'Counted and put right', `${d.fixed > 0 ? '+' : '−'} ${inr(Math.abs(d.fixed))}`, d.fixed > 0 ? 'is-in' : 'is-out') : null,
                    line(st.day === todayYmd() ? 'Cash in hand tonight' : 'Cash at the end of the day', `${name}: count the cash, does it match?`, inr(d.end), 'is-end')
                ]),
                isOwnerOrLocal() && st.day === todayYmd() ? btn('Adjust cash', { kind: 'soft', ic: 'pencil', cls: 'ex-bk-adj', onclick: () => adjustCash(app, { id: holder, name: name === 'You' ? me().name : name }, { rigId: rigIdOf(st.place) }) }) : null,
                label('All of the day', d.lines.length || null),
                d.lines.length ? el('div', { class: 'tt-card ex-bk' }, rows) : el('p', { class: 'tt-empty', text: 'No cash in or out on this day.' }),
                st.who === ALL && isReceiver() ? el('p', { class: 'ca-note', text: 'This is your own cash. Tap a name above to see theirs.' }) : null
            ].filter(Boolean));
            paintIcons();
        };
        book = draw;
        draw();
    }

    function waiting(all) {
        const p = isReceiver() ? pendingHandovers(all) : [];
        if (!p.length) return [];
        return [label('Waiting for "Received ✓"', p.length), el('div', { class: 'tt-card' }, [el('div', { class: 'tt-list' }, p.map((e) => item({
            avatar: namePic({ ic: 'arrow-up' }, 30),
            title: `${inr(e.amount)} to ${e.to === 'office' ? 'office' : 'owner'}`,
            subText: [`from ${e.holderName || 'someone'}`, shortDate(e.date), placeName(e.rigId), e.toName, e.note].filter(Boolean).join(' · '),
            pill: isViewer() ? null : btn('Received ✓', { kind: 'pri', onclick: () => put(markReceived(e, me()), `✅ ${inr(e.amount)} from ${e.holderName || 'them'} received.`) })
        })))])];
    }

    /** Stock from / to another rig: its value, no cash. Deleting it puts both rigs back. */
    function moveRow(e) {
        return item({
            avatar: rigSlot('tt-avatar is-tool ca-mv', e.rigId, 26, 'support'), title: moveName(e), subText: [e.note, 'not cash'].filter(Boolean).join(' · '),
            pill: pill(inr(e.amount), 'is-muted'),
            icons: { what: 'entry', edit: false, del: isOwnerOrLocal() },
            bodyKids: () => [
                el('p', { class: 'ca-note', text: 'Stock moved between rigs. The value counts on the rig that got it and comes off the rig that gave it.' }),
                isOwnerOrLocal() ? el('div', { class: 'tt-acts' }, [btn('Delete', { kind: 'danger', ic: 'trash-2', onclick: () => askDeleteEntry(app, e, cashChanged) })]) : null
            ]
        });
    }

    function row(e, art) {
        if (e.type === 'move') return moveRow(e);
        const toStaff = e.type === 'advance' || e.type === 'wage';
        const worker = toStaff && e.workerId ? readWorkers().find((w) => w.id === e.workerId) : null;
        const amt = e.type === 'diesel' && !e.amount ? `${e.litres} L` : `${e.type === 'in' ? '+' : '−'}${inr(e.amount)}`;
        return item({
            // Advance and wages: the person's own picture and colour (22 Dec 2026).
            avatar: e.fix ? namePic({ ic: 'wallet' }, 30) : worker ? workerAvatar(worker, 'tt-avatar', 30) : namePic(e.type === 'expense' ? { label: e.categoryLabel, ic: art(e) } : { ic: PICS[e.type] }, 30),
            title: entryTitle(e),
            subText: e.fix ? [e.holderId !== me().id && e.holderName ? `with ${e.holderName}` : '', entryLine(e)].filter(Boolean).join(' · ') : [timeOf(e), e.holderId !== me().id && e.holderName ? `by ${e.holderName}` : '', toStaff && e.workerName ? `${e.workerName.split(' · ')[0]}'s account` : '',
                e.type === 'diesel' && e.vehicleId && e.litres ? `tank +${Number(e.litres).toLocaleString('en-IN')} L` : '', entryLine(e)].filter(Boolean).join(' · '),
            pill: pill(amt, e.type === 'in' ? 'is-ok' : e.type === 'handover' && !e.receivedAt ? 'is-warn' : 'is-muted'),
            icons: { what: 'entry', edit: !toStaff && mayEdit(e) && !e.receivedAt, del: isOwnerOrLocal() },
            bodyKids: () => [
                e.fix ? el('p', { class: 'ca-note', text: 'The owner counted the cash and put it right. It is not an expense. Wrong? The owner can delete it.' }) : toStaff ? el('div', {}, [
                    el('p', { class: 'ca-note', text: `It is in ${e.workerName ? e.workerName.split(' · ')[0] : 'their'}'s account too. The owner can delete it here if it was a mistake.` }),
                    e.workerId && can('workers') ? btn('Open account', { ic: 'hard-hat', onclick: () => openStaffPerson(app, e.workerId) }) : null
                ])
                    : mayEdit(e) && !e.receivedAt ? editForm(e) : el('p', { class: 'ca-note', text: e.receivedAt
                    ? (isReceiver() ? 'Received. Tap "Not received" to change it.' : 'Received — only the owner or office can change it.')
                    : e.type === 'handover' && e.holderId === me().id ? 'A hand-over cannot be changed once saved. Ask the owner if it is wrong.'
                        : 'Only the person who added it (or the owner) can change it.' }),
                el('div', { class: 'tt-acts' }, [
                    e.type === 'handover' && !e.fix && isReceiver() ? btn(e.receivedAt ? 'Not received' : 'Received ✓', {
                        kind: e.receivedAt ? '' : 'pri', ic: e.receivedAt ? 'rotate-ccw' : null, onclick: () => put(e.receivedAt ? undoReceived(e) : markReceived(e, me()))
                    }) : null,
                    isOwnerOrLocal() ? btn('Delete', { kind: 'danger', ic: 'trash-2', onclick: () => askDeleteEntry(app, e, cashChanged) }) : null
                ])
            ]
        });
    }

    function render() {
        if (!active()) return;
        if (!can('expenses')) { page.replaceChildren(el('p', { class: 'tt-empty', text: lockedText('Expenses') })); return; }
        const places = where();
        if (!st.who || !isReceiver()) st.who = isReceiver() ? ALL : me().id;
        const all = readCash().filter((e) => e && !e.deleted);
        const mineOrWho = (e) => st.who === ALL || e.holderId === st.who;
        const today = all.filter((e) => inPlace(e) && mineOrWho(e) && e.date === st.day)
            .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
        const names = new Map(readNames(app).map((n) => [n.key, n.ic]));
        const got = learned();
        const art = (e) => names.get(e.category) || artOf({ key: e.category, label: e.categoryLabel, ic: e.ic }, got);
        const rest = today.length - st.rows;
        const period = st.view !== 'day';
        const options = period && places.length > 1 ? [{ key: ALL, label: 'All rigs', sub: 'Everything together' }, ...places] : places;
        const addBar = isViewer() ? null : el('div', { class: 'ex-addbar' }, [btn('Add expense', { kind: 'pri', ic: 'plus', cls: 'ex-add', onclick: () => add() })]);
        const top = [
            viewOnlyLine(),
            places.length > 1 ? rigPick('caPlace', options, period && st.all ? ALL : st.place, (v) => { if (v === ALL) st.all = true; else { st.all = false; st.place = v; } st.pick = ''; render(); }, { list: true, title: 'Expenses of which rig?' }) : null,
            seg('caView', VIEWS, st.view, (v) => show(v))
        ];
        const noStaff = isViewer() && !can('workers') ? el('p', { class: 'ca-note', text: 'Staff salary and advances are not shown to you.' }) : null;
        if (period) {
            const who = whoChips(all, 'caWho', render); // first: it may put "Everyone" back
            const list = all.filter(inPlace);
            const data = spendOf(list, { view: st.view, key: st.key, today: todayYmd(), holderId: holderId() });
            const go = (key) => { st.key = key; st.pick = ''; st.allThings = false; render(); };
            page.replaceChildren(...[
                ...top,
                periodBar({ view: st.view, key: st.key, today: todayYmd(), first: data.first, go, openYear: (y) => show('year', y) }),
                who, noStaff,
                ...periodBody({ list, data, view: st.view, key: st.key, holderId: holderId(), art, place: (e) => (st.all ? placeName(e.rigId) : ''), st, again: render, onDay: showDay, onMonth: (m) => { show('month', m); window.scrollTo(0, 0); } }),
                addBar
            ].filter(Boolean));
            paintIcons();
            return;
        }
        const kids = [
            ...top,
            dateBar('caDay', render),
            whoChips(all, 'caWho', render),
            noStaff,
            ...hero(all),
            ...waiting(all),
            label(st.day === todayYmd() ? 'Today' : shortDate(st.day), today.length || null),
            today.length ? el('div', { class: 'tt-card' }, [el('div', { class: 'tt-list' }, today.slice(0, st.rows).map((e) => row(e, art)))]) : el('p', { class: 'tt-empty', text: isViewer() ? 'Nothing on this day.' : 'Nothing on this day. Tap Add expense.' }),
            rest > 0 ? el('button', { type: 'button', class: 'lg-next', text: `Show more · ${rest} left`, onclick: () => { st.rows += FIRST_ROWS; render(); } }) : null,
            !isReceiver() ? btn('Give cash back to owner', { ic: 'arrow-up-right', cls: 'ex-wide ex-back', onclick: giveBack }) : null,
            isOwnerOrLocal() ? el('button', { type: 'button', class: 'rp-line ex-namesline', onclick: () => openNames(app, render) }, [namePic({ ic: 'x-more' }, 26), el('strong', { text: 'Expense names' }), icon('chevron-right')]) : null,
            addBar
        ];
        page.replaceChildren(...kids.filter(Boolean));
        paintIcons();
    }
    /** A sync while someone types in an open line must not take the words away. */
    const again = () => { if (page.contains(document.activeElement) && document.activeElement.matches('.tt-form input, .tt-form select, .df input')) return; render(); book?.(); };

    /** view 'month' / 'year' with key '2026-12' / '2026' (Ask DrillRig): that side of the page, all rigs together unless rigId is given. */
    /** rigId: the place to open at (null = office); left out = the rig in use. A person is only in the list of a rig they have lines in. */
    app.openExpenses = ({ start = null, who = null, day = '', rigId, view = 'day', key = '' } = {}) => {
        if (!can('expenses')) { app.showToast?.(lockedText('Expenses')); return; }
        // The owner's entries made before this phone knew who is signed in become theirs. Not for staff:
        // "Me" entries on a staff phone may be from whoever used the phone before.
        const adopted = getRole() === 'owner' ? adoptLocalEntries(readCash(), me()) : null;
        if (adopted) saveCash(app, adopted);
        st.seen = todayYmd();
        st.day = day && day <= st.seen ? day : st.seen;
        st.who = who && isReceiver() ? who : null;
        st.place = rigId === undefined ? null : rigId || OFFICE; // where() goes back to the rig in use when there is no such place
        st.rows = FIRST_ROWS;
        st.view = view === 'month' || view === 'year' ? view : 'day';
        st.key = st.view === 'day' ? '' : key && key <= keyOf(st.view, st.seen) ? key : keyOf(st.view, st.seen);
        st.all = st.view !== 'day' && rigId === undefined;
        st.pick = '';
        st.allThings = false;
        app.switchTab(TAB);
        if (start && !isViewer()) add(start);
    };
    const orig = app.switchTab.bind(app);
    app.switchTab = (tabId, ...rest) => {
        const r = orig(tabId, ...rest);
        if (tabId === TAB) {
            if (st.seen !== todayYmd()) { st.day = st.seen = todayYmd(); st.view = 'day'; } // opened again the next morning
            render();
            loadLearned();
        }
        return r;
    };
    window.addEventListener('drillrig:cash-changed', again);
    window.addEventListener('drillrig:saved', (e) => { if ([STORAGE_KEYS.cash, STORAGE_KEYS.history, STORAGE_KEYS.workers].includes(e.detail?.key)) again(); });
    onAccessChange(() => { if (!active()) return; if (can('expenses')) again(); else app.switchTab('tab-brand', false, false); });
}
