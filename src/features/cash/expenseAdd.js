// "Add expense" (owner picked A, 24 Dec 2026, canvas Quick expenses): type the amount, tap the picture = saved. The
// panel stays open for the next one: a manager writes 5 to 20 a day. Saved lines can be taken back (owner: Undo;
// staff: Change, the server lets only the owner delete). The other way round works too: picture, amount, Save.
//   openExpenseAdd(app, { place, day, start: 'diesel', onSaved(entry) })
// The pictures: what this person uses most (order fixed while the panel is open), Diesel, Staff, More.
//   Diesel → the one diesel form (stock/dieselForm.js). Staff → the one staff money form (staffMoneyPick.js).
//   More → every name, or type a new one (expenseNamePick.js).
// Cash | UPI in one box, the date and the rig each with a picture; the note opens once there is an amount, in the place
// of "Same as before", so the pictures and keys never move under a finger (owner, 29 Dec 2026).
import { can, isOwnerOrLocal, isViewer, lockedText } from '../../cloud/access.js';
import { el, btn, input, openSheet } from '../../ui/sheet.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { keypad, nextDigits, noteBoxIn } from '../../ui/amountPad.js';
import { pickRig } from '../../ui/rigPick.js';
import { rigSlot } from '../../ui/rigArt.js';
import { slot3d } from '../../ui/icons3d.js';
import { todayYmd } from '../workers/workersMath.js';
import { shortDate } from '../tools/toolsMath.js';
import { dieselEditor } from '../stock/dieselForm.js';
import { openStaffMoneyPick } from '../workers/staffMoneyPick.js';
import { entryTitle, inr, makeEntry } from './cashMath.js';
import { sameAsBefore, topNames } from './expenseNames.js';
import { cashChanged, expensePlaces, loadLearned, LOCAL, me, namePic, readCash, readNames, rigIdOf, saveCash, starters, upsertCash } from './expenseStore.js';
import { nameTile, openNamePick } from './expenseNamePick.js';

const TILES = 15; // three rows of five (owner, 25 Dec 2026)
const QUIET = 450; // ms after a save: a double tap on the same picture is one entry
const HOW = [{ key: 'cash', label: 'Cash', ic: 'banknote' }, { key: 'upi', label: 'UPI', ic: 'smartphone' }];
const FIXED = [{ key: 'diesel', label: 'Diesel', ic: 'fuel' }, { key: 'staff', label: 'Staff', ic: 'hand-coins' }, { key: 'more', label: 'More', ic: 'x-more' }];

export function openExpenseAdd(app, { place: startPlace = null, day = null, start = null, onSaved } = {}) {
    if (!can('expenses') || isViewer()) { app?.showToast?.(lockedText('Expenses')); return null; }
    const { places, start: here } = expensePlaces();
    let place = places.some((p) => p.key === startPlace) ? startPlace : here;
    const today = todayYmd();
    let digits = '';
    let paidBy = 'cash';
    let pick = null; // a picture tapped before the amount
    let last = null; // the entry saved a moment ago
    let fixing = null; // staff: the entry being changed
    let quietTill = 0;
    let names = readNames(app);
    const staffOk = can('workers');
    const fixed = FIXED.filter((f) => f.key !== 'staff' || staffOk);
    const top = topNames(names, TILES - fixed.length, starters(app));
    const same = sameAsBefore(readCash(), names, { meId: me().id, today });
    const amount = () => Number(digits || 0);

    const onKey = (e) => {
        if ([...document.querySelectorAll('.tt-sheet')].pop() !== sheetEl || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || '')) return;
        if (/^\d$/.test(e.key)) { press(e.key); e.preventDefault(); } else if (e.key === 'Backspace') { press('⌫'); e.preventDefault(); } else if (e.key === 'Enter' && pick && amount()) { save(pick); e.preventDefault(); }
    };
    const sheet = openSheet({ title: 'Add expense', sub: '', ic: 'wallet', onClose: () => document.removeEventListener('keydown', onKey) });
    const sheetEl = sheet.body.closest('.tt-sheet');
    sheetEl.classList.add('is-exadd');
    document.addEventListener('keydown', onKey);

    // Built once; a key press changes only the number and the words beside it.
    const lineEl = el('div', { class: 'ex-line-top', role: 'status' });
    const hint = el('small');
    const amt = el('strong');
    const dateIn = input('exDate', { type: 'date', value: day && day <= today ? day : today, max: today, 'aria-label': 'Date' });
    const dateText = el('span');
    const dateChip = el('label', { class: 'ap-chip ap-date' }, [slot3d('ex-pic', 'calendar', 24), dateText, dateIn]);
    const how = HOW.map((h) => el('button', { type: 'button', 'data-how': h.key, onclick: () => { paidBy = h.key; paint(); } }, [slot3d('ex-pic', h.ic, 24), el('span', { text: h.label })]));
    const howBox = el('div', { class: 'ex-how', role: 'group', 'aria-label': 'Paid by' }, how);
    const noteIn = noteBoxIn('exNote', { placeholder: 'Note, only if you want: hose clamp', 'aria-label': 'Note' });
    const noteBox = el('div', { class: 'ex-note' }, [noteIn]);
    const placeText = el('span');
    const placeArt = () => (rigIdOf(place) ? rigSlot('ex-place-pic', place, 24) : slot3d('ex-pic', 'building-2', 24)); // Office is not a rig
    const placeChip = places.length > 1 ? el('button', { type: 'button', class: 'ap-chip ex-place', onclick: () => pickRig('Which rig?', places, place, (k) => {
        place = k;
        placeChip.firstElementChild.replaceWith(placeArt());
        paint();
        paintIcons();
    }) }, [placeArt(), placeText]) : null;
    const sameEl = same.length ? el('div', { class: 'ex-same' }, [el('small', { text: 'Same as before, one tap' }), el('div', {}, same.map((x) => el('button', { type: 'button', 'data-same': x.key, onclick: () => save(x, { amount: x.amount, paidBy: x.paidBy }) }, [namePic(x, 22), el('span', { text: `${x.label} ${inr(x.amount)}` })])))]) : null;
    const tiles = [...top.map((n) => nameTile(n, () => tap(n))), ...fixed.map((f) => nameTile(f, () => ({ diesel: openDiesel, staff: () => openStaff(), more: openMore })[f.key]()))];
    const go = btn('Done', { kind: 'pri', cls: 'ex-done', onclick: () => finish() });

    function paint() {
        const n = amount();
        amt.textContent = inr(n);
        amt.className = `ex-amt${n ? '' : ' is-empty'}`;
        hint.textContent = pick ? `${pick.label}: type the amount` : n ? 'Now tap what it was for' : last ? 'Next amount' : 'Type the amount';
        how.forEach((b) => { const on = b.dataset.how === paidBy; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', String(on)); });
        dateText.textContent = `${dateIn.value === today ? 'Today' : shortDate(dateIn.value || today)} ▾`;
        dateChip.classList.toggle('is-other', dateIn.value !== today); // yesterday's list: seen at once
        placeText.textContent = `${places.find((p) => p.key === place)?.label} ▾`;
        noteBox.classList.toggle('is-away', !n);
        sameEl?.classList.toggle('is-away', Boolean(n || pick || fixing)); // keeps its room: the keys never jump under a finger
        tiles.forEach((b) => { const on = b.dataset.name === pick?.key; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', String(on)); });
        go.lastElementChild.textContent = pick ? `Save ${inr(n)}` : 'Done';
        go.disabled = Boolean(pick) && !n;
        sheet.setSub(places.length > 1 ? 'Amount, then the picture' : `${dateIn.value === today ? 'Today' : shortDate(dateIn.value || today)}. Amount, then the picture`);
    }
    function paintLast() {
        lineEl.classList.toggle('is-saved', Boolean(last));
        lineEl.replaceChildren(...(last ? [
            icon('circle-check'), el('span', { text: `${entryTitle(last)} ${inr(last.amount)} saved` }),
            ...(last.type !== 'expense' ? [] : [el('button', { type: 'button', text: isOwnerOrLocal() ? 'Undo' : 'Change', onclick: () => (isOwnerOrLocal() ? undo() : change()) })])
        ] : [el('span', { text: 'Type the amount and tap the picture. Saved.' })]));
        paintIcons();
    }

    function press(k) { digits = nextDigits(digits, k); sheet.say(''); paint(); }
    function clear() { digits = ''; pick = null; fixing = null; paidBy = 'cash'; noteIn.value = ''; }
    function savedNow(e) {
        last = e;
        clear();
        quietTill = Date.now() + QUIET;
        paint();
        paintLast();
        cashChanged();
        onSaved?.(e, place);
    }
    function save(n, x = {}) {
        if (Date.now() < quietTill) return;
        const cat = names.find((c) => c.key === n.key) || n;
        const res = makeEntry({ type: 'expense', category: cat.key, amount: x.amount || amount(), paidBy: x.paidBy || paidBy, date: dateIn.value || today, note: noteIn.value, rigId: rigIdOf(place) }, { existing: fixing, me: me(), cats: [cat] });
        if (res.error) { sheet.say(res.error); return; }
        if (!upsertCash(app, res.entry)) { sheet.say('Could not save. Try again.'); return; }
        savedNow(res.entry);
    }
    function tap(n) {
        if (Date.now() < quietTill) return;
        sheet.say('');
        if (amount()) { save(n); return; }
        pick = pick?.key === n.key ? null : n;
        paint();
    }
    function undo() {
        const gone = last;
        if (!saveCash(app, readCash().filter((e) => e.id !== gone.id))) return;
        last = null;
        paint();
        paintLast();
        cashChanged();
        app?.showToast?.(`${entryTitle(gone)} ${inr(gone.amount)} taken back`);
    }
    /** Staff: the saved line comes back into the panel; the next picture (or Save) writes over it. */
    function change() {
        fixing = last;
        digits = String(last.amount);
        paidBy = last.paidBy;
        noteIn.value = last.note || '';
        pick = names.find((n) => n.key === last.category) || { key: last.category, label: last.categoryLabel, pic: last.ic || '', own: true };
        last = null;
        paint();
        lineEl.classList.remove('is-saved');
        lineEl.replaceChildren(el('span', { text: 'Change it: another amount or another picture.' }));
    }
    function finish() {
        if (pick) { save(pick); return; }
        if (amount()) { sheet.say(`Tap what the ${inr(amount())} was for, or press ⌫ to clear it.`); return; }
        sheet.close();
    }

    function openDiesel() {
        const d = openSheet({ title: 'Diesel', sub: places.find((p) => p.key === place)?.label || '', ic: 'fuel' });
        d.body.replaceChildren(dieselEditor(app, { rigId: rigIdOf(place), withSource: true, say: (t) => d.say(t), onCancel: () => d.close(), onSaved: (e) => { d.close(); savedNow(e); } }));
        paintIcons();
    }
    function openStaff(who = null) {
        openStaffMoneyPick(app, 'advance', { place: place === LOCAL ? null : place, both: true, amount: amount() || '', worker: who?.worker?.id || null, onSaved: (e) => savedNow(e) });
    }
    function openMore() {
        openNamePick(app, {
            onPerson: openStaff,
            onPick: (n) => { names = readNames(app); quietTill = 0; if (amount()) save(n); else { pick = n; paint(); } }
        });
    }

    dateIn.addEventListener('change', () => { if (!dateIn.value || dateIn.value > today) dateIn.value = today; paint(); });
    sheet.body.append(...[
        lineEl,
        el('div', { class: 'ex-top' }, [el('div', { class: 'ap-row' }, [howBox, dateChip, placeChip].filter(Boolean)), el('span', {}, [hint, amt])]),
        el('div', { class: 'ex-swap' }, [sameEl, noteBox].filter(Boolean)),
        el('div', { class: 'ex-grid' }, tiles),
        keypad(press)
    ].filter(Boolean));
    sheet.scroller.after(el('div', { class: 'ex-foot' }, [go])); // Done / Save is always on the screen
    paint();
    paintLast();
    loadLearned();
    if (start === 'diesel') openDiesel();
    return sheet;
}
