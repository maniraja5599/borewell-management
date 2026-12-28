// Company cash, shared parts (the Expenses page: expensesPage.js; Add expense: expenseAdd.js; rules: cashMath.js).
//   myCashLine       the line under Menu > Expenses
//   askDeleteEntry   the one "Delete this entry?" question
//   openGiveCash     the owner gives cash to a person; staffCashPart = "Company cash with staff" on the Staff page
//   openCash         opens the Expenses page
import { isAgent } from '../hire/hireStore.js';
import { can, getRole, visibleRigs } from '../../cloud/access.js';
import { loadTeam } from '../../cloud/teamList.js';
import { el, btn, label, pill } from '../../ui/sheet.js';
import { pickFrom } from '../../ui/ledger.js';
import { openAmountPad } from '../../ui/amountPad.js';
import { LOCAL_HOLDER, makeEntry, cashBook, holders, spendSummary, entryTitle, inr } from './cashMath.js';
import { billsAndAdvances } from '../bookings/bookingStore.js';
import { askDeleteMove } from '../stock/moveStore.js';
import { cashChanged, isReceiver, me, readCash, saveCash } from './expenseStore.js';
import { todayYmd } from '../workers/workersMath.js';

export { me, readCash };
/** Expenses, on one person's lines (who) or straight in Add expense (start: 'expense' | 'diesel'). */
export const openCash = (app, opts = {}) => app.openExpenses?.(opts);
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

/** Menu tile line: owner / office "Spent in Dec ₹X"; staff "Cash with you ₹X". */
export function myCashLine(app) {
    const all = readCash();
    if (isReceiver()) {
        const s = spendSummary(all, { start: `${todayYmd().slice(0, 8)}01`, end: todayYmd() });
        return s.count ? `Spent in ${monthShort()} ${inr(s.total)}` : isAgent(app) ? 'Rig payments, travel, food …' : 'Diesel, wages, food, service …';
    }
    const b = cashBook(all, billsAndAdvances(app), me().id);
    return b.lines.length ? `Cash with you ${inr(b.balance)}${b.pendingCount ? ` · ${inr(b.pending)} waiting` : ''}` : 'Diesel, wages, food, service …';
}
const monthShort = () => new Date().toLocaleString('en-IN', { month: 'short' });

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
        title: `Give cash to ${person.name}`, sub: 'Company cash, from the owner', ic: 'hand-coins', saveText: 'Give',
        onSave: (v) => {
            const from = getRole() === 'office' ? 'office' : 'owner';
            const res = makeEntry({ type: 'in', from, amount: v.amount, date: v.date, note: v.note, rigId: person.rigId || null }, { me: { id: person.id, name: person.name } });
            if (res.error) return res.error;
            if (!saveCash(app, [res.entry, ...readCash()])) return 'Could not save. Try again.';
            cashChanged();
            app?.showToast?.(`${inr(res.entry.amount)} given to ${person.name}`);
            onDone?.();
            return null;
        }
    });
}

/** A manager gives cash back to the owner (Expenses and Home). It leaves their cash when the owner ticks "Received". */
export function openGiveBack(app, { rigId = null, onSaved } = {}) {
    openAmountPad({
        title: 'Give cash back', sub: 'to the owner', ic: 'arrow-up-right', saveText: 'Give',
        onSave: (v) => {
            const res = makeEntry({ type: 'handover', to: 'owner', amount: v.amount, date: v.date, note: v.note, rigId }, { me: me() });
            if (res.error) return res.error;
            if (!saveCash(app, [res.entry, ...readCash()])) return 'Could not save. Try again.';
            app?.showToast?.(`✅ ${inr(res.entry.amount)} given back. It leaves your cash when the owner ticks "Received ✓".`);
            cashChanged();
            onSaved?.();
            return null;
        }
    });
}

/** The "Company cash with staff" part of the Staff page, or null when it does not apply. rigId: only the people of that rig. */
export function staffCashPart(app, { rigId = null } = {}) {
    if (!can('expenses') || !isReceiver() || !visibleRigs().length) return null;
    const myId = me().id;
    const onRig = rigId ? new Set(readCash().filter((e) => e && e.rigId === rigId).map((e) => e.holderId)) : null;
    const hs = holders(readCash(), billsAndAdvances(app), null).filter((h) => h.id !== myId && h.id !== LOCAL_HOLDER.id && (!onRig || onRig.has(h.id)));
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
