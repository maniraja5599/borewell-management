// Expenses (Menu → Expenses; owner picked C on the canvas, 18 Dec 2026): tap a picture, type the
// amount, Save. Owner 20 Dec 2026 (canvas Daily expense A1): ONE PAGE PER DAY (‹ date ›), "Spent today"
// (Diesel · Staff · Other), eight tiles (+ Staff advance, + Spares), the day's lines, Everyone / Me /
// each person chips (a manager's lines show "by Ravi"), and a Day book tab (cash at start + got −
// spent = cash tonight). Staff advance / Wages tiles: pick who → the one money form (staffMoneyPick).
//   Owner / office: "Spent in <month>" (Diesel · Wages · Other), six tiles (Diesel, Wages, Service, Food,
//   Transport, Other), hand-overs waiting for "Received ✓", the entries (tap one to change it) and the
//   categories. Cash given to staff and each person's cash are on the Staff page (staffPage.js).
//   Staff (manager / driver): "Company cash with you", the tiles and "Give cash back to owner".
// A tile opens the amount keypad (ui/amountPad.js): Cash and today are already picked. Diesel opens the
// one diesel form (stock/dieselForm.js). Wages opens Attendance & wages (the one place wages are paid).
// Old entries are not changed. Logic: cashMath.js.
// Who: owner everything; manager their rigs, only their own entries; office with "expenses".
import { STORAGE_KEYS, storage } from '../../data/storage.js';
import { isAgent } from '../hire/hireStore.js';
import { can, isOwnerOrLocal, isViewer, seesLikeOffice, getRole, visibleRigs, getCurrentRig, currentUser, lockedText } from '../../cloud/access.js';
import { loadTeam } from '../../cloud/teamList.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { el, btn, field, input, seg, openSheet, item, label, pill } from '../../ui/sheet.js';
import { needsList, rigPick } from '../../ui/rigPick.js';
import { pickLine, pickFrom } from '../../ui/ledger.js';
import { openAmountPad } from '../../ui/amountPad.js';
import { todayYmd } from '../workers/workersMath.js';
import { shortDate } from '../tools/toolsMath.js';
import {
    PAID_BY, FROM, TO, LOCAL_HOLDER, categories, addCategory, renameCategory, removeCategory, makeEntry, markReceived,
    undoReceived, adoptLocalEntries, cashBook, holders, pendingHandovers, spendSummary, daySpend, dayBook, entryTitle, entryLine, inr
} from './cashMath.js';
import { dieselEditor } from '../stock/dieselForm.js';
import { moveName, askDeleteMove } from '../stock/moveStore.js';
import { openStaffMoneyPick } from '../workers/staffMoneyPick.js';
import { readWorkers } from '../workers/workersUI.js';
import { rigSlot } from '../../ui/rigArt.js';
import { workerAvatar } from '../workers/workerLook.js';
import { openStaffPerson } from '../workers/staffPerson.js';
import { addDays } from '../workers/attendanceMath.js';

export const readCash = () => storage.getList(STORAGE_KEYS.cash) || [];
/** 🗑 on a saved money entry: the one question for it (Expenses rows and a staff person's account). */
export function askDeleteEntry(app, e, onDone) {
    if (e.type === 'move') { askDeleteMove(app, e, onDone); return; }
    app.confirmDeleteModal({
        title: 'Delete this entry?',
        subtitle: 'Only if it was added by mistake',
        itemLabel: `${entryTitle(e)} · ${inr(e.amount)}`,
        message: 'Cash in hand and the expense totals change. This cannot be undone.',
        confirmBtnLabel: 'Delete',
        onConfirm: () => { saveCash(app, readCash().filter((x) => x.id !== e.id)); onDone?.(); }
    });
}

function saveCash(app, list) {
    if (app?.saveToStorage) return app.saveToStorage(STORAGE_KEYS.cash, list);
    storage.setList(STORAGE_KEYS.cash, list);
    return true;
}
export const me = () => currentUser() || LOCAL_HOLDER;
/** Owner / office: tick hand-overs, see everyone's cash. */
const isReceiver = () => isOwnerOrLocal() || seesLikeOffice();
const OFFICE = 'office';
const LOCAL = 'local';
const ICONS = { expense: 'receipt', diesel: 'fuel', in: 'arrow-down-left', handover: 'arrow-up-right', advance: 'hand-coins', wage: 'indian-rupee' };

function periodRange(key, today = todayYmd()) {
    const [y, m] = today.split('-').map(Number);
    const ym = (yy, mm) => `${yy}-${String(mm).padStart(2, '0')}`;
    if (key === 'this') return { start: `${ym(y, m)}-01`, end: today };
    if (key === 'last') {
        const py = m === 1 ? y - 1 : y;
        const pm = m === 1 ? 12 : m - 1;
        return { start: `${ym(py, pm)}-01`, end: `${ym(py, pm)}-${String(new Date(py, pm, 0).getDate()).padStart(2, '0')}` };
    }
    return { start: '', end: '9999-12-31' };
}

/** Menu tile line: owner / office "Spent in Dec ₹X"; staff "Cash with you ₹X". */
export function myCashLine(app) {
    const all = readCash();
    if (isReceiver()) {
        const s = spendSummary(all, periodRange('this'));
        return s.count ? `Spent in ${monthShort()} ${inr(s.total)}` : isAgent(app) ? 'Rig payments, travel, food …' : 'Diesel, wages, food, service …';
    }
    const b = cashBook(all, app?.history || [], me().id);
    return b.lines.length ? `Cash with you ${inr(b.balance)}${b.pendingCount ? ` · ${inr(b.pending)} waiting` : ''}` : 'Diesel, wages, food, service …';
}
const monthShort = () => new Date().toLocaleString('en-IN', { month: 'short' });

/** The six pictures (owner, 18 Dec 2026). cat: the expense category a tile saves to. */
const TILES = [
    { key: 'diesel', label: 'Diesel', emoji: '⛽', ic: 'fuel' },
    { key: 'advance', label: 'Staff advance', emoji: '🤝', ic: 'hand-coins' },
    { key: 'wages', label: 'Wages', emoji: '👷', ic: 'hard-hat', cat: { key: 'wages', label: 'Wages' } },
    { key: 'food', label: 'Food', emoji: '🍛', ic: 'utensils', cat: { key: 'food', label: 'Food' } },
    { key: 'service', label: 'Service', emoji: '🔧', ic: 'wrench', cat: { key: 'service', label: 'Service' } },
    { key: 'transport', label: 'Transport', emoji: '🚚', ic: 'truck', cat: { key: 'transport', label: 'Transport' } },
    { key: 'spares', label: 'Spares', emoji: '⚙️', ic: 'cog', cat: { key: 'spares', label: 'Spares' } },
    { key: 'other', label: 'Other', emoji: '➕', ic: 'plus' }
];
const TILE_CATS = new Set(['wages', 'service', 'food', 'transport', 'spares']);
const ALL = 'all';
const dayWords = (d) => {
    const t = todayYmd();
    const [y, m, dd] = d.split('-').map(Number);
    const w = new Date(y, m - 1, dd).toLocaleString('en-IN', { weekday: 'short' });
    const dm = `${dd} ${new Date(y, m - 1, dd).toLocaleString('en-IN', { month: 'short' })}`;
    return d === t ? `Today · ${w} ${dm}` : d === addDays(t, -1) ? `Yesterday · ${dm}` : `${w} ${dm}`;
};
const timeOf = (iso) => { const d = iso ? new Date(iso) : null; return d && !Number.isNaN(d.getTime()) ? d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false }) : ''; };

export function openCash(app, { start = null, who: startWho = null } = {}) {
    if (!can('expenses')) { app?.showToast?.(lockedText('Expenses')); return; }
    const rigs = visibleRigs();
    // Places: the rigs this person has; owner / office also "Office" (no rig). No cloud: one place.
    const places = rigs.length
        ? [...rigs.map((r) => ({ key: r.id, label: r.name })), ...(isReceiver() ? [{ key: OFFICE, label: 'Office' }] : [])]
        : [{ key: LOCAL, label: '' }];
    let place = places.some((p) => p.key === getCurrentRig()?.id) ? getCurrentRig().id : places[0].key;
    let day = todayYmd();
    let view = 'spent'; // 'spent' | 'book'
    let who = isReceiver() ? (startWho || ALL) : me().id; // whose lines: everyone, or one person's

    const rigIdOf = (p) => (p === OFFICE || p === LOCAL ? null : p);
    const placeName = (rigId) => (rigId ? (rigs.find((r) => r.id === rigId)?.name || 'Rig') : (rigs.length ? 'Office' : ''));
    const onChange = () => render();
    const sheet = openSheet({ title: 'Expenses', sub: '', ic: 'wallet', onClose: () => window.removeEventListener('drillrig:cash-changed', onChange) });

    function upsert(entry) {
        const list = readCash();
        const next = list.some((x) => x.id === entry.id) ? list.map((x) => (x.id === entry.id ? entry : x)) : [entry, ...list];
        return saveCash(app, next);
    }
    // Server rule (0016): managers change only their own entries; office staff (with "expenses") any.
    // A manager's hand-over is fixed once saved (the owner / office may tick it at any moment).
    const mayEdit = (e) => !isViewer() && (isReceiver() || (!e.receivedAt && e.type !== 'handover' && e.holderId === me().id));

    // ------------------------------------------------------------------ forms
    function entryForm(type, existing, onDone) {
        // Diesel has ONE form for the whole app (stock/dieselForm.js: vehicle, discount, tank check).
        if (type === 'diesel') {
            return el('div', { class: 'tt-form' }, [dieselEditor(app, {
                rigId: existing ? existing.rigId : rigIdOf(place), existing, withSource: true,
                say: (t) => sheet.say(t),
                onCancel: null,
                onSaved: (e) => {
                    onDone?.();
                    sheet.say(`${entryTitle(e)}${e.amount ? ` · ${inr(e.amount)}` : ''} ${existing ? 'saved' : 'added'}.`, true);
                    render();
                }
            })]);
        }
        const uid = existing ? existing.id.slice(-6) : `n${type}`;
        const cats = categories(app.brand);
        const v = existing || {};
        let category = v.category || cats[0]?.key;
        let paidBy = v.paidBy || 'cash';
        let from = v.from || 'owner';
        let to = v.to || 'owner';
        const amount = input(`caAmt${uid}`, { type: 'number', inputmode: 'numeric', min: '1', step: '1', placeholder: 'e.g. 500', value: v.amount ?? '' });
        const date = input(`caDate${uid}`, { type: 'date', value: v.date || todayYmd(), max: todayYmd() });
        const note = input(`caNote${uid}`, { type: 'text', maxlength: '200', placeholder: 'Optional', value: v.note || '' });
        const err = el('p', { class: 'tt-msg', role: 'alert', hidden: true });
        const kids = [];
        let name;
        if (type === 'expense') {
            kids.push(el('div', { class: 'tt-block' }, [el('span', { class: 'tt-mini', text: 'What for' }), seg(`caCat${uid}`, cats, category, (k) => { category = k; })]));
            kids.push(el('div', { class: 'tt-fields is-half' }, [field(amount.id, 'Amount (₹)', amount), field(date.id, 'Date', date)]));
            kids.push(el('div', { class: 'tt-block' }, [el('span', { class: 'tt-mini', text: 'Paid by' }), seg(`caPaid${uid}`, PAID_BY, paidBy, (k) => { paidBy = k; })]));
        } else if (type === 'in') {
            name = input(`caName${uid}`, { type: 'text', maxlength: '80', placeholder: 'Optional', value: v.fromName || '' });
            kids.push(el('div', { class: 'tt-block' }, [el('span', { class: 'tt-mini', text: 'Who gave it' }), seg(`caFrom${uid}`, FROM, from, (k) => { from = k; })]));
            kids.push(field(name.id, 'Name', name));
            kids.push(el('div', { class: 'tt-fields is-half' }, [field(amount.id, 'Amount (₹)', amount), field(date.id, 'Date', date)]));
        } else {
            name = input(`caName${uid}`, { type: 'text', maxlength: '80', placeholder: 'Optional', value: v.toName || '' });
            kids.push(el('p', { class: 'ca-note', text: 'It leaves your cash in hand when the owner / office ticks "Received ✓".' }));
            kids.push(el('div', { class: 'tt-block' }, [el('span', { class: 'tt-mini', text: 'Given to' }), seg(`caTo${uid}`, TO, to, (k) => { to = k; })]));
            kids.push(field(name.id, 'Name', name));
            kids.push(el('div', { class: 'tt-fields is-half' }, [field(amount.id, 'Amount (₹)', amount), field(date.id, 'Date', date)]));
        }
        kids.push(field(note.id, 'Note', note), err);
        const save = btn(existing ? 'Save' : 'Add', {
            kind: 'pri', ic: 'check',
            onclick: () => {
                const res = makeEntry({
                    type, date: date.value, note: note.value, amount: amount.value, category, paidBy,
                    from, fromName: type === 'in' ? name.value : '', to, toName: type === 'handover' ? name.value : '',
                    rigId: existing ? existing.rigId : rigIdOf(place)
                }, { existing, me: me(), cats });
                if (res.error) { err.hidden = false; err.textContent = res.error; return; }
                if (!upsert(res.entry)) return;
                onDone?.();
                sheet.say(`${entryTitle(res.entry)}${res.entry.amount ? ` · ${inr(res.entry.amount)}` : ''} ${existing ? 'saved' : 'added'}.`, true);
                render();
            }
        });
        return el('div', { class: 'tt-form' }, [...kids, el('div', { class: 'tt-acts is-two' }, [
            save
        ])]);
    }

    // ------------------------------------------------------------------ add (tiles)
    const cashChanged = () => window.dispatchEvent(new CustomEvent('drillrig:cash-changed'));
    /** One expense from the keypad. Returns an error text, or nothing when saved. */
    function saveExpense(v, cats) {
        const res = makeEntry({ type: 'expense', category: v.category, amount: v.amount, paidBy: v.paidBy, date: v.date, note: v.note, rigId: rigIdOf(place) }, { me: me(), cats });
        if (res.error) return res.error;
        if (!upsert(res.entry)) return 'Could not save. Try again.';
        day = res.entry.date;
        sheet.say(`${entryTitle(res.entry)} · ${inr(res.entry.amount)} added.`, true);
        render();
        cashChanged();
        return null;
    }
    function openTile(t) {
        const where = placeName(rigIdOf(place));
        if (t.key === 'diesel') {
            const d = openSheet({ title: 'Diesel', sub: where, ic: 'fuel' });
            d.body.replaceChildren(dieselEditor(app, {
                rigId: rigIdOf(place), withSource: true,
                say: (x) => d.say(x),
                onCancel: () => d.close(),
                onSaved: (e) => { d.close(); day = e.date || day; sheet.say(`${entryTitle(e)}${e.amount ? ` · ${inr(e.amount)}` : ''} added.`, true); render(); cashChanged(); }
            }));
            paintIcons();
            return;
        }
        // Staff advance / Wages: pick who → the one money form; it lands in that person's account too.
        if ((t.key === 'advance' || t.key === 'wages') && can('workers')) {
            openStaffMoneyPick(app, t.key === 'advance' ? 'advance' : 'wage', {
                place: place === LOCAL ? null : place,
                onSaved: (e, text) => { day = e.date; sheet.say(text, true); render(); }
            });
            return;
        }
        if (t.key === 'advance') { app?.showToast?.(lockedText('Staff')); return; }
        const own = categories(app.brand);
        if (t.key === 'other') {
            // Other: the company's other categories (Spares, Bike, … and Other)
            const cats = own.filter((c) => !TILE_CATS.has(c.key));
            openAmountPad({ title: 'Other', sub: `${where ? `${where} · ` : ''}pick what it was for`, ic: 'receipt', cats, cat: 'other', onSave: (v) => saveExpense(v, own) });
            return;
        }
        const cat = own.find((c) => c.key === t.cat.key) || t.cat;
        openAmountPad({ title: cat.label, sub: `${where ? `${where} · ` : ''}paid in cash`, ic: t.ic, cat: cat.key, onSave: (v) => saveExpense(v, [...own, t.cat]) });
    }
    function giveBack() {
        openAmountPad({
            title: 'Give cash back', sub: 'to the owner', ic: 'arrow-up-right', paid: false, saveText: 'Give',
            onSave: (v) => {
                const res = makeEntry({ type: 'handover', to: 'owner', amount: v.amount, date: v.date, note: v.note, rigId: rigIdOf(place) }, { me: me() });
                if (res.error) return res.error;
                if (!upsert(res.entry)) return 'Could not save. Try again.';
                sheet.say(`${inr(res.entry.amount)} given back. It leaves your cash when the owner ticks "Received ✓".`, true);
                render();
                cashChanged();
                return null;
            }
        });
    }

    // ------------------------------------------------------------------ parts
    /** Whose lines are shown: everyone, or one person (owner / office tap a chip). */
    const mineOrWho = (e) => (who === ALL ? true : e.holderId === who);
    const inPlace = (e) => (place === LOCAL ? true : place === OFFICE ? !e.rigId : e.rigId === place);

    /** "Came from Rig 1" / "Went to Rig 2" when it is one rig this month, else "Stock from / to other rigs". */
    function moveWords(all) {
        const ms = all.filter((e) => e.type === 'move' && inPlace(e) && e.date >= `${day.slice(0, 8)}01` && e.date <= day);
        const names = new Set(ms.map(moveName));
        if (names.size === 1) return [...names][0].replace(/^From/, 'Came from').replace(/^To/, 'Went to');
        return ms.every((e) => e.amount > 0) ? 'Came from other rigs' : ms.every((e) => e.amount < 0) ? 'Went to other rigs' : 'From and to other rigs';
    }

    function hero(all) {
        const ds = daySpend(all.filter(inPlace), { day, holderId: who === ALL ? null : who });
        const month = spendSummary(all.filter(inPlace), { start: `${day.slice(0, 8)}01`, end: day, holderId: who === ALL ? null : who });
        const mini = (t, v) => el('div', {}, [el('small', { text: t }), el('strong', { text: inr(v) })]);
        const spent = el('div', { class: 'tt-card ex-hero' }, [
            el('small', { text: day === todayYmd() ? 'Spent today' : `Spent on ${shortDate(day)}` }),
            el('strong', { class: 'ex-big', text: inr(ds.total) }),
            el('div', { class: 'ex-mini' }, [mini('Diesel', ds.diesel), mini('Staff', ds.staff), mini('Other', ds.other)]),
            ds.moved ? el('p', { class: 'ex-month', text: `${ds.moved > 0 ? 'Stock from other rigs' : 'Stock to other rigs'} ${inr(ds.moved)} is in it, not cash` }) : null,
            el('p', { class: 'ex-month', text: `${new Date(`${day}T00:00:00`).toLocaleString('en-IN', { month: 'long' })} so far ${inr(month.total)}` }),
            month.moved ? el('div', { class: 'ex-parts' }, [['Paid in cash or UPI', month.total - month.moved], [moveWords(all), month.moved]].map(([t, v]) => el('div', {}, [el('span', { text: t }), el('b', { text: inr(v) })]))) : null
        ]);
        if (isReceiver()) return [spent];
        const b = cashBook(all, app.history || [], me().id);
        return [el('div', { class: 'tt-card ex-hero is-staff' }, [
            el('small', { text: 'Company cash with you' }),
            el('strong', { class: `ex-big ca-bal${b.balance < 0 ? ' is-neg' : ''}`, text: inr(b.balance) }),
            el('p', { class: 'ex-line', text: [`Got ${inr(b.received)} from owner`, b.collected ? `from customers ${inr(b.collected)}` : '', `spent ${inr(b.spent)}`, `gave back ${inr(b.handedOver)}`].filter(Boolean).join(' · ') }),
            b.pendingCount ? el('p', { class: 'wk-warn' }, [icon('clock'), el('span', { text: `${inr(b.pending)} given back, waiting for the owner's "Received ✓". Still counted with you.` })]) : null,
            b.balance < 0 ? el('p', { class: 'wk-warn' }, [icon('triangle-alert'), el('span', { text: 'Spent more than you had. Ask the owner to add the cash given to you.' })]) : null
        ]), spent];
    }

    function dateBar() {
        const t = todayYmd();
        const box = input('caDay', { type: 'date', value: day, max: t, 'aria-label': 'Pick a day' });
        box.addEventListener('change', () => { if (box.value && box.value <= t) { day = box.value; render(); } });
        return el('div', { class: 'ex-date' }, [
            el('button', { type: 'button', class: 'tt-icon-btn', 'aria-label': 'Day before', onclick: () => { day = addDays(day, -1); render(); } }, [icon('chevron-left')]),
            el('label', { class: 'ex-date-l' }, [el('span', { text: dayWords(day) }), box]),
            el('button', { type: 'button', class: 'tt-icon-btn', 'aria-label': 'Next day', disabled: day >= t, onclick: () => { if (day < t) { day = addDays(day, 1); render(); } } }, [icon('chevron-right')])
        ]);
    }

    /** Everyone / Me / each person who has cash lines (owner / office only). */
    function whoChips(all) {
        if (!isReceiver()) return null;
        const hs = holders(all.filter(inPlace), app.history || [], me()).filter((h) => h.id);
        if (hs.length < 2 && who === ALL) return null;
        const mine = isViewer() ? [] : hs.filter((h) => h.id === me().id);
        const others = hs.filter((h) => h.id !== me().id);
        const opts = [{ key: ALL, label: 'Everyone' }, ...mine.map((h) => ({ key: h.id, label: 'Me' })), ...others.map((h) => ({ key: h.id, label: h.name }))];
        if (!opts.some((o) => o.key === who)) who = ALL;
        const show = (v) => { who = v; render(); };
        if (!needsList(opts)) return seg('caWho', opts, who, show);
        const cash = new Map(hs.map((h) => [h.id, `Cash in hand ${inr(h.balance)}`]));
        return pickLine('caWhoPick', { text: opts.find((o) => o.key === who).label, title: 'Whose entries?', ic: 'users', value: who, find: 'Search name', options: opts.map((o) => ({ ...o, sub: cash.get(o.key) || '' })), onPick: show });
    }

    function bookView(all) {
        const holder = who === ALL ? me().id : who;
        const d = dayBook(all, app.history || [], holder, day);
        const name = holder === me().id ? 'You' : (holders(all, app.history || [], null).find((h) => h.id === holder)?.name || 'They');
        const line = (t, sub, v, cls = '') => el('div', { class: `ex-bk-r ${cls}` }, [el('span', {}, [el('strong', { text: t }), sub ? el('small', { text: sub }) : null]), el('b', { text: v })]);
        const rows = d.lines.map((l) => {
            const e = l.entry;
            const t = l.kind === 'collection' ? `Bill payment · ${l.bill.custName || l.bill.billNo}` : entryTitle(e);
            const sub = [timeOf(e?.createdAt), l.kind === 'collection' ? l.bill.billNo : entryLine(e)].filter(Boolean).join(' · ');
            const v = l.amount > 0 ? `+ ${inr(l.amount)}` : l.amount < 0 ? `− ${inr(-l.amount)}` : (e?.type === 'handover' ? 'waiting' : 'not cash');
            return line(t, sub, v, l.amount > 0 ? 'is-in' : l.amount < 0 ? 'is-out' : 'is-zero');
        });
        return [
            el('div', { class: 'tt-card ex-bk' }, [
                line('Cash at start', 'Left from the days before', inr(d.start)),
                line('+ Got', 'Bill payments in cash, cash given', `+ ${inr(d.got)}`, 'is-in'),
                line('− Spent', 'Paid in cash, cash given back', `− ${inr(d.spent)}`, 'is-out'),
                line(day === todayYmd() ? 'Cash in hand tonight' : 'Cash at the end of the day', `${name}: count the cash, does it match?`, inr(d.end), 'is-end')
            ]),
            label('All of the day', d.lines.length || null),
            d.lines.length ? el('div', { class: 'tt-card ex-bk' }, rows) : el('p', { class: 'tt-empty', text: 'No cash in or out on this day.' }),
            who === ALL && isReceiver() ? el('p', { class: 'ca-note', text: 'This is your own cash. Tap a name above to see theirs.' }) : null
        ];
    }

    function tiles() {
        if (isViewer()) return [];
        return [
            el('div', { class: 'sh-lab', text: 'ADD · TAP ONE' }),
            el('div', { class: 'ex-tiles' }, TILES.map((t) => el('button', { type: 'button', class: 'ex-tile', 'data-tile': t.key, onclick: () => openTile(t) }, [
                el('span', { class: 'ex-em', 'aria-hidden': 'true', text: t.emoji }), el('span', { text: t.label })
            ])))
        ];
    }

    function waiting(list) {
        const p = pendingHandovers(list);
        if (!p.length) return [];
        return [label('Waiting for "Received ✓"', p.length), el('div', { class: 'tt-card' }, [el('div', { class: 'tt-list' }, p.map((e) => item({
            avatar: el('span', { class: 'tt-avatar is-tool ca-av is-handover', 'aria-hidden': 'true' }, [icon('arrow-up-right')]),
            title: `${inr(e.amount)} to ${e.to === 'office' ? 'office' : 'owner'}`,
            subText: [`from ${e.holderName || 'someone'}`, shortDate(e.date), placeName(e.rigId), e.toName, e.note].filter(Boolean).join(' · '),
            pill: isViewer() ? null : btn('Received ✓', {
                kind: 'pri',
                onclick: () => { upsert(markReceived(e, me())); sheet.say(`${inr(e.amount)} from ${e.holderName || 'them'} received.`, true); render(); }
            })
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
                isOwnerOrLocal() ? el('div', { class: 'tt-acts' }, [btn('Delete', { kind: 'danger', ic: 'trash-2', onclick: () => askDeleteEntry(app, e, render) })]) : null
            ]
        });
    }

    function row(e) {
        if (e.type === 'move') return moveRow(e);
        const mine = e.holderId === me().id;
        const worker = (e.type === 'advance' || e.type === 'wage') && e.workerId ? readWorkers().find((w) => w.id === e.workerId) : null;
        const amt = e.type === 'diesel' && !e.amount ? `${e.litres} L` : `${e.type === 'in' ? '+' : '−'}${inr(e.amount)}`;
        return item({
            // Advance and wages: the person's own picture and colour (22 Dec 2026).
            avatar: worker ? workerAvatar(worker, 'tt-avatar', 30) : el('span', { class: `tt-avatar is-tool ca-av is-${e.type}`, 'aria-hidden': 'true' }, [icon(ICONS[e.type] || 'receipt')]),
            title: entryTitle(e),
            subText: [!mine && e.holderName ? `by ${e.holderName}` : '', (e.type === 'advance' || e.type === 'wage') && e.workerName ? `${e.workerName.split(' · ')[0]}'s account` : '',
                e.type === 'diesel' && e.vehicleId && e.litres ? `tank +${Number(e.litres).toLocaleString('en-IN')} L` : '', entryLine(e)].filter(Boolean).join(' · '),
            pill: pill(amt, e.type === 'in' ? 'is-ok' : e.type === 'handover' && !e.receivedAt ? 'is-warn' : 'is-muted'),
            icons: { what: 'entry', edit: e.type !== 'advance' && e.type !== 'wage' && mayEdit(e) && !e.receivedAt, del: isOwnerOrLocal() },
            bodyKids: () => [
                e.type === 'advance' || e.type === 'wage' ? el('div', {}, [
                    el('p', { class: 'ca-note', text: `It is in ${e.workerName ? e.workerName.split(' · ')[0] : 'their'}'s account too. The owner can delete it here if it was a mistake.` }),
                    e.workerId && can('workers') ? btn('Open account', { ic: 'hard-hat', onclick: () => openStaffPerson(app, e.workerId) }) : null
                ])
                    : mayEdit(e) && !e.receivedAt ? entryForm(e.type, e, null) : el('p', { class: 'ca-note', text: e.receivedAt
                    ? (isReceiver() ? 'Received. Tap "Not received" to change it.' : 'Received — only the owner or office can change it.')
                    : e.type === 'handover' && e.holderId === me().id ? 'A hand-over cannot be changed once saved. Ask the owner if it is wrong.'
                        : 'Only the person who added it (or the owner) can change it.' }),
                el('div', { class: 'tt-acts' }, [
                    e.type === 'handover' && isReceiver() ? btn(e.receivedAt ? 'Not received' : 'Received ✓', {
                        kind: e.receivedAt ? '' : 'pri', ic: e.receivedAt ? 'rotate-ccw' : null,
                        onclick: () => { upsert(e.receivedAt ? undoReceived(e) : markReceived(e, me())); render(); }
                    }) : null,
                    isOwnerOrLocal() ? btn('Delete', {
                        kind: 'danger', ic: 'trash-2',
                        onclick: () => askDeleteEntry(app, e, render)
                    }) : null
                ])
            ]
        });
    }

    function categoriesFold() {
        let list = categories(app.brand);
        const body = el('div', { class: 'tt-fold-body' });
        const saveCats = (next) => {
            app.brand.expenseCategories = next;
            app.saveToStorage(STORAGE_KEYS.brand, app.brand);
            list = next;
            draw();
        };
        const err = el('p', { class: 'tt-msg', role: 'alert', hidden: true });
        const fail = (m) => { err.hidden = !m; err.textContent = m || ''; };
        function draw() {
            const add = input('caCatNew', { type: 'text', maxlength: '40', placeholder: 'e.g. Staff salary, Tea' });
            body.replaceChildren(
                el('div', { class: 'ca-cats' }, list.map((c) => {
                    const box = input(`caCat_${c.key}`, { type: 'text', maxlength: '40', value: c.label, 'aria-label': `Category ${c.label}` });
                    box.addEventListener('change', () => { const r = renameCategory(list, c.key, box.value); if (r.error) { fail(r.error); box.value = c.label; } else { fail(''); saveCats(r.list); } });
                    return el('div', { class: 'ca-cat' }, [box, c.key === 'other' ? null : el('button', {
                        type: 'button', class: 'tt-icon-btn', 'aria-label': `Remove ${c.label}`,
                        onclick: () => { const r = removeCategory(list, c.key); if (r.error) fail(r.error); else { fail(''); saveCats(r.list); } }
                    }, [icon('x')])]);
                })),
                el('div', { class: 'ca-cat' }, [add, btn('Add', { kind: 'soft', ic: 'plus', onclick: () => { const r = addCategory(list, add.value); if (r.error) fail(r.error); else { fail(''); saveCats(r.list); } } })]),
                err,
                el('small', { class: 'tt-hint', text: 'Diesel has its own button. Old entries keep their category name.' })
            );
            paintIcons();
        }
        draw();
        return el('details', { class: 'tt-fold tt-card' }, [
            el('summary', {}, [el('span', { class: 'tt-tile is-grey' }, [icon('tags')]), el('span', { class: 'tt-fold-title', text: 'Expense categories' }), el('span', { class: 'tt-chev', 'aria-hidden': 'true' }, [icon('chevron-right')])]),
            body
        ]);
    }

    function render() {
        const all = readCash().filter((e) => e && !e.deleted);
        const today = all.filter((e) => inPlace(e) && mineOrWho(e) && e.date === day)
            .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
        const where = placeName(rigIdOf(place));
        sheet.setSub(isReceiver() ? (where || (isViewer() ? 'What was spent' : 'Tap what you spent on')) : `${me().name || 'You'}${where ? ` · ${where}` : ''}`);
        sheet.body.replaceChildren(...[
            places.length > 1 ? rigPick('caPlace', places, place, (v) => { place = v; render(); }) : null,
            dateBar(),
            seg('caView', [{ key: 'spent', label: 'Spent' }, { key: 'book', label: 'Day book' }], view, (v) => { view = v; render(); }),
            whoChips(all),
            isViewer() && !can('workers') ? el('p', { class: 'ca-note', text: 'Staff salary and advances are not shown to you.' }) : null,
            ...(view === 'book' ? bookView(all) : [
                ...hero(all),
                ...tiles(),
                !isReceiver() ? btn('Give cash back to owner', { kind: 'soft', ic: 'arrow-up-right', cls: 'tt-wide ex-back', onclick: giveBack }) : null,
                ...(isReceiver() ? waiting(all) : []),
                label(day === todayYmd() ? 'Today' : shortDate(day), today.length || null),
                today.length ? el('div', { class: 'tt-card' }, [el('div', { class: 'tt-list' }, today.map(row))]) : el('p', { class: 'tt-empty', text: isViewer() ? 'Nothing on this day.' : 'Nothing on this day. Tap a picture above.' }),
                isOwnerOrLocal() ? categoriesFold() : null
            ])
        ].filter(Boolean));
        paintIcons();
    }

    // The owner's entries made before this phone knew who is signed in become theirs. Not for staff:
    // "Me" entries on a staff phone may be from whoever used the phone before.
    const adopted = getRole() === 'owner' ? adoptLocalEntries(readCash(), me()) : null;
    if (adopted) saveCash(app, adopted);
    window.addEventListener('drillrig:cash-changed', onChange);
    render();
    // "+ Expense" / "+ Diesel" shortcuts open their picture straight away
    if (start === 'diesel') openTile(TILES[0]);
    else if (start === 'expense') openTile(TILES[TILES.length - 1]);
}

// ---------------------------------------------------------------------- Staff page: cash with each person
// Owner picked C (18 Dec 2026): the owner gives cash from Staff and sees each person's cash there.
// "Give cash" = a 'cash received from owner' entry in that person's name, on their rig (managers only
// see entries of their own rigs). Who: owner / office with "expenses", signed in with rigs.

/** Team members who can hold company cash: [{ id, name, rigId }] (managers / office; needs the cloud). */
async function cashTeam() {
    const rigIds = new Set(visibleRigs().map((r) => r.id));
    return (await loadTeam({ fresh: true })).filter((m) => !m.me && m.role !== 'owner').map((m) => ({ id: m.id, name: m.name, rigId: m.rigIds.find((r) => rigIds.has(r)) || null }));
}

/** Give cash to one person: keypad → entry. */
export function openGiveCash(app, person, { onDone } = {}) {
    openAmountPad({
        title: `Give cash to ${person.name}`, sub: 'Company cash, from the owner', ic: 'hand-coins', paid: false, saveText: 'Give',
        onSave: (v) => {
            const from = getRole() === 'office' ? 'office' : 'owner';
            const res = makeEntry({ type: 'in', from, amount: v.amount, date: v.date, note: v.note, rigId: person.rigId || null }, { me: { id: person.id, name: person.name } });
            if (res.error) return res.error;
            if (!saveCash(app, [res.entry, ...readCash()])) return 'Could not save. Try again.';
            window.dispatchEvent(new CustomEvent('drillrig:cash-changed'));
            app?.showToast?.(`${inr(res.entry.amount)} given to ${person.name}`);
            onDone?.();
            return null;
        }
    });
}

/** The "Company cash with staff" part of the Staff page, or null when it does not apply. rigId: only the people of that rig. */
export function staffCashPart(app, { rigId = null } = {}) {
    if (!can('expenses') || !isReceiver() || !visibleRigs().length) return null;
    const myId = me().id;
    const onRig = rigId ? new Set(readCash().filter((e) => e && e.rigId === rigId).map((e) => e.holderId)) : null;
    const hs = holders(readCash(), app.history || [], null).filter((h) => h.id !== myId && h.id !== LOCAL_HOLDER.id && (!onRig || onRig.has(h.id)));
    const rigName = (id) => visibleRigs().find((r) => r.id === id)?.name || '';
    const letter = (name) => el('span', { class: 'tt-avatar', 'aria-hidden': 'true', text: (name || '?').charAt(0).toUpperCase() });
    const lastRig = (id) => readCash().find((e) => e && e.holderId === id && e.rigId)?.rigId || null;
    const wrap = el('div', { class: 'sf-cash' });
    const give = btn('Give cash', { kind: 'soft', ic: 'hand-coins', cls: 'tt-wide sf-give', onclick: async () => {
        give.disabled = true;
        const team = await cashTeam();
        give.disabled = false;
        const people = new Map();
        for (const m of team) people.set(m.id, m);
        for (const h of hs) if (!people.has(h.id)) people.set(h.id, { id: h.id, name: h.name, rigId: lastRig(h.id) });
        const list = [...people.values()].filter((p) => p.rigId);
        if (!list.length) { app?.showToast?.('Add a manager in Menu → Team first.'); return; }
        if (list.length === 1) { openGiveCash(app, list[0]); return; }
        // the same list as every other "choose one": a search box when there are many
        pickFrom({ title: 'Give cash to', ic: 'hand-coins', find: 'Search name or rig', options: list.map((p) => ({ key: p.id, label: p.name, sub: rigName(p.rigId), pic: letter(p.name) })), onPick: (id) => openGiveCash(app, people.get(id)) });
    } });
    wrap.replaceChildren(...[
        label('Company cash with staff', hs.length || null),
        hs.length ? el('div', { class: 'tt-card' }, hs.map((h) => el('div', { class: 'sf-cash-row' }, [
            letter(h.name),
            el('span', { class: 'sf-row-t' }, [el('strong', { text: h.name }), el('small', { text: h.pendingCount ? `${inr(h.pending)} given back, tick it in Expenses` : (visibleRigs().length > 1 && rigName(lastRig(h.id))) || 'Cash with them now' })]),
            pill(inr(h.balance), h.balance < 0 ? 'is-warn' : 'is-ok'),
            btn('Give', { kind: 'soft', cls: 'sf-give-one', onclick: () => openGiveCash(app, { id: h.id, name: h.name, rigId: lastRig(h.id) }) })
        ]))) : el('p', { class: 'sh-note', text: 'No cash with anyone yet. Give cash to a manager for diesel, food and other spends.' }),
        give
    ]);
    return wrap;
}
