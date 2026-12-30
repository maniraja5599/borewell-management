// The popups that write a booking (canvas boards 18B, 18D, 18E): new booking / change it, choose the rig, advance, cancel.
// The customer is chosen as on New Bill: Direct or Through agent, a saved customer from the book or a new name, so the
// bill made from it later has everything (owner, 25 Dec 2026). Only the name is a must.
import { el, input, openSheet, seg } from '../../ui/sheet.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { phoneBox } from '../../ui/phoneBox.js';
import { rigPick } from '../../ui/rigPick.js';
import { pickFrom } from '../../ui/ledger.js';
import { cleanMobile, mobileHelp, showMobile } from '../../core/phone.js';
import { currentUser, isOwnerOrLocal, can, lockedText, subscriptionEnded } from '../../cloud/access.js';
import { matchByName, matchByPhone, placeSuggestions } from '../customers/custSuggest.js';
import { openAgentPicker } from '../agents/agentBill.js';
import { agentsAllowed, getAgents } from '../agents/agentStore.js';
import { isAgent } from '../hire/hireStore.js';
import { givers } from '../cash/whoGave.js';
import { loadTeam } from '../../cloud/teamList.js';
import { paymentEditCheck } from '../payments/paymentEditRules.js';
import { todayYmd } from '../workers/workersMath.js';
import { DIAS, JOBS, PAY_WAYS, addDays, advanceOf, bookingsOf, cancelled, dayText, isKept, isOpen, jobText, makeBooking, nameOf, onThatDay, payText, paysOf, shortDay, titleOf, wayOf, withAdvance, withoutAdvance } from './bookingMath.js';
import { bookRigs, canBook, findBooking, hasBillFor, meNow, putBooking, readBookings } from './bookingStore.js';
import { art, card, chips, dateChip, group, inr, rigName, rigPic, warnLine, wide } from './bookingKit.js';

const NOT_SAVED = 'Could not save. The phone may be full. Try again.';
const field = (id, label, box) => el('div', { class: 'bk-f' }, [el('label', { for: id, text: label }), box]);

/** Amount box: ₹ in front, only digits inside (our number pad types into it). */
function moneyBox(id, value, label, cls = '') {
    const box = input(id, { 'data-money': '1', type: 'number', inputmode: 'numeric', min: '0', max: '99999999', maxlength: '8', placeholder: '0', 'aria-label': label, value: value > 0 ? String(value) : '' });
    return { el: el('label', { class: `bk-money ${cls}` }, [el('span', { text: '₹', 'aria-hidden': 'true' }), box]), input: box, read: () => Number(String(box.value).replace(/\D/g, '').slice(0, 8)) || 0 };
}

/** Amount way + day + who took it, the same in the new booking and in "+ Advance". */
function wayPart(idp, st, redraw, { rigId }) {
    const today = todayYmd();
    const people = givers(rigId || null);
    if (!people.some((p) => p.id === st.by)) st.by = people[0].id;
    return [
        el('div', { class: 'bk-chips' }, [
            ...chips('How was it paid?', PAY_WAYS, st.way, (k) => { st.way = k; redraw(); }).childNodes,
            dateChip(`${idp}Day`, { value: st.day, text: st.day === today ? 'Today' : shortDay(st.day), max: today, label: 'Day of the advance', onPick: (d) => { st.day = d; redraw(); } })
        ]),
        people.length > 1 && st.way === 'cash' ? group('Who took it?', chips('Who took it?', people.map((p) => ({ key: p.id, label: p.me ? 'Me' : p.name })), st.by, (k) => { st.by = k; redraw(); })) : null
    ].filter(Boolean);
}
/** Cash is with the person chosen; UPI and bank money is with nobody, so it is written on the person who enters it. */
const takerOf = (st, rigId) => {
    const p = st.way === 'cash' ? givers(rigId || null).find((x) => x.id === st.by) : null;
    return p && !p.me ? { id: p.id, name: p.name } : currentUser() ? { id: meNow().id, name: meNow().name || '' } : null;
};

// ------------------------------------------------------------------ new booking / change it
export function openBookingForm(app, { booking = null, date = '', rigId = '', feet = '', job = 'new', dia = '', customer = null, onSaved = null } = {}) {
    if (!canBook()) { app.showToast?.('Ask the owner for "Make bills & take payments".'); return null; }
    if (!booking && subscriptionEnded()) { app.showToast?.(lockedText('New booking')); return null; } // the server refuses it too
    const rigs = bookRigs();
    const today = todayYmd();
    const st = {
        customerId: booking?.customerId || customer?.id || '', agent: booking?.agent || null, job: booking?.job || job, dia: booking?.dia || dia || app.state?.boreDia || '6.5"',
        date: booking ? booking.date : date, rigId: booking ? booking.rigId || '' : rigId || (rigs.length === 1 ? rigs[0].id : ''), way: 'cash', day: today, by: '', useKept: true
    };
    if (!DIAS.includes(st.dia)) st.dia = '6.5"';
    const sheet = openSheet({ title: booking ? 'Change the booking' : 'New booking', sub: 'Only the name is a must', ic: 'booking', save: { onSave: () => save(), head: false } });
    sheet.body.classList.add('bk');
    // Boxes are made once: a chip tapped later never clears what was typed.
    const nameIn = input('bkName', { maxlength: '80', value: booking?.name || customer?.name || '', placeholder: 'e.g. Gopal', autocapitalize: 'words' });
    const villageIn = input('bkVillage', { maxlength: '80', value: booking?.village || customer?.village || '', placeholder: 'e.g. Tiruppur', autocapitalize: 'words' });
    const phone = phoneBox(app, 'bkPhone', { value: booking?.phone || customer?.phone || '' });
    const feetIn = input('bkFeet', { type: 'number', inputmode: 'numeric', min: '0', max: '5000', value: booking?.feet || feet || '', placeholder: 'ft' });
    const placeIn = input('bkPlace', { maxlength: '160', value: booking?.place || '', placeholder: 'e.g. near the Perumal temple' });
    const adv = booking ? null : moneyBox('bkAdvance', 0, 'Advance');
    const whoBox = el('div', { class: 'bk-who' });
    const hits = el('div', { class: 'bk-hits', hidden: true });
    const places = el('div', { class: 'bk-chips is-places', hidden: true });
    const lower = el('div', { class: 'bk-lower' });

    function useCustomer(c) {
        st.customerId = c.id || '';
        nameIn.value = c.name || '';
        phone.set(c.phone || '');
        if (c.village || c.place) villageIn.value = c.village || c.place;
        hits.hidden = true;
        draw();
        nameIn.dispatchEvent(new Event('change', { bubbles: true }));
    }
    const custSub = (c) => [showMobile(c.phone), c.village].filter(Boolean).join(', ');
    function paintHits(list) {
        hits.hidden = !list.length;
        hits.replaceChildren(...list.map((c) => el('button', { type: 'button', class: 'bk-hit', onclick: () => useCustomer(c) }, [
            el('span', {}, [el('strong', { text: c.name || 'No name' }), el('small', { text: custSub(c) })]), el('b', { text: 'Use' })])));
    }
    const same = (c) => (c.name || '').trim().toLowerCase() === nameIn.value.trim().toLowerCase();
    nameIn.addEventListener('input', () => {
        const c = st.customerId && (app.customers || []).find((x) => x.id === st.customerId);
        if (st.customerId && !(c && same(c))) st.customerId = '';
        paintHits(st.customerId ? [] : matchByName(app.customers, nameIn.value));
        notes();
    });
    phone.onChange(() => {
        const list = st.customerId ? [] : matchByPhone(app.customers, phone.value);
        paintHits(list);
        notes();
    });
    const paintPlaces = () => {
        const list = document.activeElement === villageIn ? placeSuggestions(app.customers, villageIn.value, 4) : [];
        places.hidden = !list.length;
        places.replaceChildren(...list.map((p) => el('button', { type: 'button', class: 'bk-chip', text: p, onpointerdown: (e) => e.preventDefault(), onclick: () => { villageIn.value = p; places.hidden = true; } })));
    };
    villageIn.addEventListener('input', paintPlaces);
    villageIn.addEventListener('focus', paintPlaces);
    villageIn.addEventListener('blur', () => { places.hidden = true; });

    const pickCustomer = () => pickFrom({
        title: 'Choose the customer', ic: 'users', find: 'Search name, mobile or village', value: st.customerId,
        options: [...(app.customers || [])].filter((c) => c && !c.deleted && c.name).sort((a, b) => String(a.name).localeCompare(String(b.name)))
            .map((c) => ({ key: c.id, label: c.name, sub: custSub(c), find: String(c.phone || '').replace(/\D/g, '') })),
        onPick: (id) => { const c = (app.customers || []).find((x) => x.id === id); if (c) useCustomer(c); }
    });
    const pickAgent = () => openAgentPicker(app, (a) => { st.agent = { id: a.id, name: a.name, phone: a.phone || '' }; draw(); });

    // "Who booked this bore?" as on New Bill
    function drawWho() {
        const ask = agentsAllowed() && (!isAgent(app) || st.agent || getAgents().length > 0);
        whoBox.hidden = !ask;
        if (!ask) return;
        whoBox.replaceChildren(...[
            seg('bkWho', [{ key: 'direct', label: 'Direct' }, { key: 'agent', label: 'Through agent' }], st.agent ? 'agent' : 'direct', (k) => { if (k === 'direct') { st.agent = null; draw(); } else { pickAgent(); drawWho(); } }),
            st.agent ? el('div', { class: 'bk-agent' }, [art('handshake', 32), el('span', {}, [el('strong', { text: st.agent.name }), el('small', { text: showMobile(st.agent.phone) || 'Agent' })]), el('button', { type: 'button', class: 'bk-link', text: 'Change', onclick: pickAgent })]) : null
        ].filter(Boolean));
    }
    // What the person should know before saving: this customer's other booking, money kept from a cancelled one, a rig that is not free.
    const noteBox = el('div', { class: 'bk-notes' });
    const kept = () => (booking ? null : mine().find(isKept) || null);
    const mine = () => bookingsOf(readBookings(), { phone: phone.value, customerId: st.customerId, name: nameIn.value, village: villageIn.value }, hasBillFor(app)).filter((b) => b.id !== booking?.id);
    function notes() {
        const other = mine().find((b) => isOpen(b, hasBillFor(app)));
        const k = kept();
        noteBox.replaceChildren(...[
            other ? warnLine(`${nameOf(other)} already has a booking${other.date ? ` on ${dayText(other.date, today)}` : ''}. Save only if this is another bore.`) : null,
            k ? el('button', { type: 'button', class: `bk-kept${st.useKept ? ' is-on' : ''}`, role: 'switch', 'aria-checked': String(st.useKept), onclick: () => { st.useKept = !st.useKept; notes(); } }, [
                art('hand-coins', 32), el('span', {}, [el('strong', { text: `${inr(advanceOf(k))} kept from the last booking` }), el('small', { text: st.useKept ? 'Goes into this booking' : 'Stays kept' })]), el('i', { class: 'bk-tick' }, [icon('check')])]) : null
        ].filter(Boolean));
        paintIcons();
    }
    function drawLower() {
        const day = (d) => { st.date = d; draw(); };
        const own = st.date && st.date !== today && st.date !== addDays(today, 1);
        const busy = onThatDay(readBookings(), st.date, st.rigId, hasBillFor(app), booking?.id);
        lower.replaceChildren(...[
            group('Work', el('div', { class: 'bk-chips' }, [
                ...chips('Work', JOBS, st.job, (k) => { st.job = k; draw(); }).childNodes,
                el('button', { type: 'button', class: 'bk-chip', id: 'bkDia', 'aria-label': `Bore size ${st.dia}`, onclick: () => pickFrom({ title: 'Bore size', ic: 'ruler', value: st.dia, options: DIAS.map((d) => ({ key: d, label: d })), onPick: (d) => { st.dia = d; draw(); } }) }, [el('span', { text: st.dia }), icon('chevron-down')])
            ])),
            group('Which day?', el('div', { class: 'bk-chips' }, [
                ...chips('Which day?', [{ key: today, label: 'Today' }, { key: addDays(today, 1), label: 'Tomorrow' }], st.date, day).childNodes,
                dateChip('bkDate', { value: st.date, text: own ? dayText(st.date, today) : 'Pick day', on: Boolean(own), label: 'Day of the bore', onPick: day }),
                ...chips('Which day?', [{ key: '', label: 'Not fixed' }], st.date, day).childNodes
            ])),
            rigs.length > 1 ? group('Which rig?', rigPick('bkRig', [{ key: '', label: 'Choose later' }, ...rigs.map((r) => ({ key: r.id, label: r.name }))], st.rigId, (k) => { st.rigId = k; draw(); })) : null,
            busy.length ? warnLine(`${rigName(st.rigId)} has ${busy.map(titleOf).slice(0, 2).join(' and ')}${busy.length > 2 ? ` and ${busy.length - 2} more` : ''} that day. You can still save.`) : null,
            adv ? card([el('div', { class: 'bk-adv-top' }, [art('hand-coins', 34), el('label', { for: 'bkAdvance', text: 'Advance' }), adv.el]), ...wayPart('bkAdv', st, () => draw(), { rigId: st.rigId })], 'is-adv') : null
        ].filter(Boolean));
        paintIcons();
    }
    function draw() { drawWho(); drawLower(); notes(); }

    function save() {
        const raw = phone.value;
        const clean = raw ? cleanMobile(raw) : '';
        if (raw && !clean) { sheet.say(mobileHelp(raw)); phone.focus(); return; }
        const exact = st.customerId ? null : (app.customers || []).find((c) => clean ? cleanMobile(c.phone) === clean && same(c) : false);
        const made = makeBooking({
            name: nameIn.value, phone: clean, village: villageIn.value, place: placeIn.value, feet: feetIn.value, job: st.job, dia: st.dia, date: st.date, rigId: st.rigId,
            customerId: st.customerId || exact?.id || '', agent: st.agent,
            loc: customer?.loc || null
        }, { existing: booking ? findBooking(booking.id) || booking : null, by: currentUser() });
        if (made.error) { sheet.say(made.error); nameIn.focus(); return; }
        let b = made.booking;
        const k = st.useKept ? kept() : null;
        if (k) b = { ...b, payments: paysOf(k).map((p) => ({ ...p })) };
        if (adv?.read()) {
            const r = withAdvance(b, { amount: adv.read(), date: st.day, way: st.way, by: takerOf(st, st.rigId) }, { today });
            if (r.error) { sheet.say(r.error); return; }
            b = r.booking;
        }
        if (!putBooking(app, b)) { sheet.say(NOT_SAVED); return; }
        if (k) putBooking(app, { ...k, keptTo: b.id, updatedAt: new Date().toISOString() });
        sheet.close();
        app.showToast?.(booking ? 'Booking changed' : `Booked: ${nameOf(b)}${b.date ? `, ${dayText(b.date, today)}` : ''}`);
        onSaved?.(b);
    }

    const book = (app.customers || []).some((c) => c && !c.deleted && c.name) ? el('button', { type: 'button', class: 'bk-link', id: 'bkFromBook', text: 'From list', onclick: pickCustomer }) : null;
    sheet.body.replaceChildren(...[
        whoBox,
        el('div', { class: 'bk-two' }, [
            el('div', { class: 'bk-f' }, [el('div', { class: 'bk-lab-row' }, [el('label', { for: 'bkName', text: 'Customer' }), book]), nameIn]),
            el('div', { class: 'bk-f' }, [el('div', { class: 'bk-lab-row' }, [el('label', { for: 'bkVillage', text: 'Village' })]), villageIn])
        ]),
        hits, places,
        el('div', { class: 'bk-two is-wide-l' }, [field('bkPhone', 'Mobile', phone.el), field('bkFeet', 'About how many feet', feetIn)]),
        noteBox,
        lower,
        field('bkPlace', 'Landmark (if you want)', placeIn),
        wide(booking ? 'Save changes' : 'Save booking', save, { cls: 'is-pri is-stay', id: 'bkSave' })
    ].filter(Boolean));
    draw();
    return sheet;
}

// ------------------------------------------------------------------ which rig goes (18D)
export function openRigChoice(app, id, { onDone } = {}) {
    const b = findBooking(id);
    if (!b) return;
    const has = hasBillFor(app);
    const list = readBookings();
    const rows = bookRigs().map((r) => ({ r, busy: onThatDay(list, b.date, r.id, has, b.id) })).sort((x, y) => (x.busy.length > 0) - (y.busy.length > 0));
    let on = b.rigId || (rows.find((x) => !x.busy.length)?.r.id ?? rows[0]?.r.id ?? '');
    const sheet = openSheet({ title: 'Which rig goes?', sub: [titleOf(b), b.date ? dayText(b.date, todayYmd()) : 'No date yet'].join(', '), ic: 'rig' });
    sheet.body.classList.add('bk');
    const save = (rigId) => {
        const cur = findBooking(id);
        if (!cur) { sheet.close(); return; }
        const next = { ...cur, updatedAt: new Date().toISOString() };
        if (rigId) next.rigId = rigId; else delete next.rigId;
        if (!putBooking(app, next)) { sheet.say(NOT_SAVED); return; }
        sheet.close();
        app.showToast?.(rigId ? `${rigName(rigId)} goes to ${nameOf(cur)}` : 'Rig: choose later');
        onDone?.();
    };
    const draw = () => {
        sheet.body.replaceChildren(...[
            card(rows.map(({ r, busy }) => el('button', { type: 'button', role: 'radio', 'aria-checked': String(r.id === on), 'data-id': r.id, class: `bk-pick${r.id === on ? ' is-on' : ''}`, onclick: () => { on = r.id; draw(); } }, [
                rigPic(r.id, 42),
                el('span', { class: 'bk-row-tx' }, [el('strong', { text: r.name }), el('small', { class: busy.length ? 'is-busy' : 'is-free', text: !b.date ? 'Day not fixed' : busy.length ? `Has ${busy.map(titleOf).join(' and ')}` : 'Free that day' })]),
                el('i', { class: 'bk-tick' }, [icon('check')])
            ])), 'is-list'),
            wide(`${rigName(on)} goes`, () => save(on), { cls: 'is-pri is-stay', id: 'bkRigGo' }),
            b.rigId ? wide('Choose later', () => save(''), {}) : null
        ].filter(Boolean));
        paintIcons();
    };
    draw();
}

// ------------------------------------------------------------------ advance (18E)
const mayChange = (app, p) => paymentEditCheck(p, { owner: isOwnerOrLocal(), bills: can('bills') }, app?.brand).ok;

export function openAdvance(app, id) {
    const today = todayYmd();
    const b0 = findBooking(id);
    if (!b0) return;
    let editing = '';
    const st = { way: 'cash', day: today, by: '' };
    const sheet = openSheet({ title: 'Advance', sub: titleOf(b0), ic: 'hand-coins', save: { onSave: () => save(), head: false } });
    sheet.body.classList.add('bk');
    let amt = moneyBox('bkAmt', 0, 'New advance', 'is-big');
    const total = el('strong');
    const sum = () => { const b = findBooking(id); const was = editing ? Number(paysOf(b).find((p) => p.id === editing)?.amount) || 0 : 0; total.textContent = inr(advanceOf(b) - was + amt.read()); };
    const edit = (p) => {
        editing = p.id;
        Object.assign(st, { way: wayOf(p), day: String(p.date).slice(0, 10), by: p.by?.id || '' });
        amt = moneyBox('bkAmt', Number(p.amount) || 0, 'Advance', 'is-big');
        amt.input.addEventListener('input', sum);
        draw();
    };
    function save() {
        const b = findBooking(id);
        if (!b) { sheet.close(); return; }
        const old = editing ? paysOf(b).find((p) => p.id === editing) : null;
        const by = old && old.by && (st.way !== 'cash' || st.by === old.by.id) ? old.by : takerOf(st, b.rigId);
        const r = withAdvance(b, { amount: amt.read(), date: st.day, way: st.way, by }, { payId: editing, today });
        if (r.error) { sheet.say(r.error); amt.input.focus(); return; }
        if (!putBooking(app, r.booking)) { sheet.say(NOT_SAVED); return; }
        sheet.close();
        app.showToast?.(`Advance saved: ${inr(advanceOf(r.booking))} in all`);
    }
    const remove = (p) => app.confirmDeleteModal({
        title: 'Delete this advance?', subtitle: 'Only if it was added by mistake', itemLabel: `${inr(p.amount)}, ${payText(p, meNow().id)}`, message: 'Cash in hand and the amount received change.', confirmBtnLabel: 'Delete',
        onConfirm: () => { const b = findBooking(id); if (b) putBooking(app, withoutAdvance(b, p.id)); sheet.close(); }
    });
    function draw() {
        const b = findBooking(id);
        const list = paysOf(b);
        sheet.body.replaceChildren(...[
            list.length ? card(list.map((p) => el('div', { class: `bk-line${p.id === editing ? ' is-on' : ''}` }, [
                el('span', { class: 'bk-row-tx' }, [el('strong', { text: inr(p.amount) }), el('small', { text: payText(p, meNow().id) })]),
                mayChange(app, p) && !p.refund ? el('button', { type: 'button', class: 'bk-ic', 'aria-label': `Change the advance of ${inr(p.amount)}`, onclick: () => edit(p) }, [icon('pencil')]) : null
            ])), 'is-list') : null,
            group(editing ? 'Change this advance' : 'New advance', amt.el),
            ...wayPart('bkAmt', st, draw, { rigId: b.rigId }),
            editing ? el('button', { type: 'button', class: 'bk-link is-red', text: 'Delete this advance', onclick: () => remove(list.find((p) => p.id === editing)) }) : null,
            el('div', { class: 'bk-sum' }, [el('span', { text: 'Advance in all' }), total]),
            wide('Save advance', save, { cls: 'is-pri is-stay', id: 'bkAdvSave' })
        ].filter(Boolean));
        sum();
        paintIcons();
    }
    amt.input.addEventListener('input', sum);
    draw();
    // Names of the team when there is internet; what is typed stays.
    if (isOwnerOrLocal()) loadTeam().then(() => { if (sheet.body.isConnected) draw(); }).catch(() => { /* the names we have */ });
}

// ------------------------------------------------------------------ change the day
export function openDayChange(app, id) {
    const b = findBooking(id);
    if (!b) return;
    const today = todayYmd();
    let day = b.date;
    const sheet = openSheet({ title: 'Which day?', sub: titleOf(b), ic: 'booking' });
    sheet.body.classList.add('bk');
    const draw = () => {
        const own = day && day !== today && day !== addDays(today, 1);
        const busy = onThatDay(readBookings(), day, b.rigId, hasBillFor(app), b.id);
        const pick = (d) => { day = d; draw(); };
        sheet.body.replaceChildren(...[
            el('div', { class: 'bk-chips' }, [
                ...chips('Which day?', [{ key: today, label: 'Today' }, { key: addDays(today, 1), label: 'Tomorrow' }], day, pick).childNodes,
                dateChip('bkNewDay', { value: day, text: own ? dayText(day, today) : 'Pick day', on: Boolean(own), label: 'Day of the bore', onPick: pick }),
                ...chips('Which day?', [{ key: '', label: 'Not fixed' }], day, pick).childNodes
            ]),
            busy.length ? warnLine(`${rigName(b.rigId)} has ${busy.map(titleOf).join(' and ')} that day. You can still save.`) : null,
            wide('Save the day', () => {
                const cur = findBooking(id);
                if (cur && !putBooking(app, { ...cur, date: day, updatedAt: new Date().toISOString() })) { sheet.say(NOT_SAVED); return; }
                sheet.close();
                app.showToast?.(day ? `${nameOf(b)}: ${dayText(day, today)}` : `${nameOf(b)}: day not fixed`);
            }, { cls: 'is-pri is-stay', id: 'bkDaySave' })
        ].filter(Boolean));
        paintIcons();
    };
    draw();
}

// ------------------------------------------------------------------ cancel
export function openCancel(app, id) {
    const b = findBooking(id);
    if (!b) return;
    const left = advanceOf(b);
    const st = { money: '', way: 'cash' };
    const sheet = openSheet({ title: 'Cancel this booking?', sub: [titleOf(b), jobText(b)].join(', '), ic: 'booking' });
    sheet.body.classList.add('bk');
    const done = () => {
        if (left > 0 && !st.money) { sheet.say('Choose what happened to the advance.'); return; }
        const cur = findBooking(id);
        if (cur && !putBooking(app, cancelled(cur, { money: st.money, way: st.way, by: currentUser(), today: todayYmd() }))) { sheet.say(NOT_SAVED); return; }
        sheet.close();
        app.showToast?.('Booking cancelled. It stays in the Cancelled list.');
    };
    const draw = () => {
        const one = (key, title, text) => el('button', { type: 'button', role: 'radio', 'aria-checked': String(st.money === key), 'data-key': key, class: `bk-pick${st.money === key ? ' is-on' : ''}`, onclick: () => { st.money = key; draw(); } }, [
            el('span', { class: 'bk-row-tx' }, [el('strong', { text: title }), el('small', { text })]), el('i', { class: 'bk-tick' }, [icon('check')])]);
        sheet.body.replaceChildren(...[
            left > 0 ? group(`Advance ${inr(left)}: what happened?`, card([
                one('back', 'Given back today', 'Goes out of cash in hand or bank'),
                one('keep', 'Keep it for their next bore', 'The app asks when they book or get a bill')
            ], 'is-list')) : el('p', { class: 'bk-say', text: 'No advance was taken. The booking goes to the Cancelled list and can be opened again.' }),
            left > 0 && st.money === 'back' ? group('Given back by', chips('Given back by', PAY_WAYS, st.way, (k) => { st.way = k; draw(); })) : null,
            wide('Cancel booking', done, { cls: 'is-red is-stay', id: 'bkCancelGo' }),
            wide('No, keep the booking', () => sheet.close())
        ].filter(Boolean));
        paintIcons();
    };
    draw();
}
