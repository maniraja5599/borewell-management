// Bookings (owner, 25 Dec 2026, canvas boards 18 to 18I): the page with the list and the calendar, one booking, and the
// "Next bores" card on Home. A booking is a bore that is promised: who, where, which day, which rig, advance.
import { el, seg, input } from '../../ui/sheet.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { rigPick } from '../../ui/rigPick.js';
import { showMobile, waMobile } from '../../core/phone.js';
import { currentUser, isViewer } from '../../cloud/access.js';
import { viewOnlyLine } from '../../ui/viewOnly.js';
import { todayYmd } from '../workers/workersMath.js';
import { advanceOf, cancelled, comingGroups, dayHead, dayText, isBilled, isKept, isOpen, jobText, nameOf, nextBores, payText, paysOf, reopened, shortDay, stepOf, titleOf } from './bookingMath.js';
import { bookRigs, bookingsSub, canBook, findBooking, hasBillFor, meNow, putBooking, readBookings, seesBookings, shownRig } from './bookingStore.js';
import { art, bookRow, callBtn, card, chips, inr, liveSheet, rigName, rigPic, wide } from './bookingKit.js';
import { openAdvance, openBookingForm, openCancel, openDayChange, openRigChoice } from './bookingForms.js';
import { calendarPart } from './bookingCalendar.js';
import { billBooking } from './bookingBill.js';
import { notStarted, startBore, startLine, startsOf } from './boreStart.js';
import { linkRow, mapUrl, refreshRequests, requestsLine, requestsPart } from './bookLink.js';

const STEP = 60; // rows drawn at once

/** The words for the customer. English for everyone (owner's rule). */
export function dayMessage(b, brand = {}) {
    const adv = advanceOf(b);
    const day = b.date ? `${dayText(b.date)} ${b.date.slice(0, 4)}` : '';
    return [
        `Hello ${b.name || b.agent?.name || ''},`.replace(' ,', ','), '',
        day ? `Your bore is booked for ${day}.` : 'Your booking is with us. We will tell you the day.',
        [b.village, b.place].filter(Boolean).length ? `Place: ${[b.village, b.place].filter(Boolean).join(', ')}` : null,
        `Work: ${jobText(b)}, ${b.dia}${b.feet ? `, about ${b.feet.toLocaleString('en-IN')} ft` : ''}`,
        adv > 0 ? `Advance received: ${inr(adv)}` : null, '',
        ['Thank you.', brand.companyName].filter(Boolean).join('\n')
    ].filter((x) => x !== null).join('\n');
}

export function openBookings(app, { view = 'list', day = '' } = {}) {
    if (!seesBookings()) { app.showToast?.('Ask the owner for "Make bills & take payments".'); return null; }
    const today = todayYmd();
    const st = { view, tab: 'coming', rig: '', q: '', max: STEP, mode: 'month', day: day || today, month: (day || today).slice(0, 7) };
    const sheet = liveSheet({ title: 'Bookings', sub: '', ic: 'booking' }, () => draw());
    sheet.body.classList.add('bk');
    sheet.body.closest('.tt-sheet')?.classList.add('is-page');
    const open = (b) => openBooking(app, b.id);
    const book = (x = {}) => openBookingForm(app, { ...x, rigId: x.rigId || st.rig });
    const find = input('bkFind', { type: 'search', placeholder: 'Search name, village or mobile', 'aria-label': 'Search bookings' });
    find.addEventListener('input', () => { st.q = find.value.trim().toLowerCase(); st.max = STEP; drawList(); });
    const listBox = el('div', { class: 'bk-list' });
    const topBox = el('div', { class: 'bk-top' });

    const data = () => {
        const has = hasBillFor(app);
        const all = readBookings().filter((b) => !st.rig || (b.rigId || '') === st.rig);
        return { has, all, coming: all.filter((b) => isOpen(b, has)), billed: all.filter((b) => b.status !== 'cancelled' && isBilled(b, has)), off: all.filter((b) => b.status === 'cancelled') };
    };
    const hit = (b) => !st.q || [b.name, b.village, b.place, b.agent?.name, b.phone].some((v) => String(v || '').toLowerCase().includes(st.q)) || (/^\d{3,}$/.test(st.q.replace(/\s/g, '')) && String(b.phone || '').replace(/\D/g, '').includes(st.q.replace(/\s/g, '')));
    function drawList() {
        const d = data();
        const multi = bookRigs().length > 1;
        const kids = [];
        let left = st.max;
        if (st.tab === 'coming') {
            for (const g of comingGroups(d.coming.filter(hit), today, d.has)) {
                if (!left) break;
                const part = g.list.slice(0, left);
                left -= part.length;
                kids.push(el('div', { class: 'bk-dayhead' }, [el('h3', { text: dayHead(g.day, today) }), el('span', { class: g.late ? 'is-late' : '', text: g.late ? 'This day is over' : g.list.length > 2 ? `${g.list.length} bores` : '' })]),
                    card(part.map((b) => bookRow(app, b, { onOpen: open, multi })), 'is-list'));
            }
        } else {
            const list = (st.tab === 'billed' ? d.billed : d.off).filter(hit).sort((a, b) => String(b.date || b.updatedAt || '').localeCompare(String(a.date || a.updatedAt || '')));
            const part = list.slice(0, left);
            left -= part.length;
            if (part.length) kids.push(card(part.map((b) => bookRow(app, b, { onOpen: open, withDay: true, multi })), 'is-list'));
            if (list.length > part.length) left = 0;
        }
        const shown = (st.tab === 'coming' ? d.coming : st.tab === 'billed' ? d.billed : d.off).filter(hit).length;
        if (!shown) kids.push(empty(d));
        else if (shown > st.max) kids.push(wide(`Show more, ${shown - st.max} left`, () => { st.max += STEP; drawList(); }));
        listBox.replaceChildren(...kids);
        paintIcons();
    }
    function empty(d) {
        if (st.q) return el('p', { class: 'bk-say', text: 'No booking with this name.' });
        if (st.tab !== 'coming' || d.all.length || st.rig) return el('p', { class: 'bk-say', text: st.tab === 'billed' ? 'No bill made from a booking yet.' : st.tab === 'off' ? 'No cancelled booking.' : 'No bore is booked now.' });
        return el('div', { class: 'bk-none' }, [art('booking', 64), el('strong', { text: 'No bookings yet' }), el('p', { text: 'A customer called? Write the name, the day and the advance here. The bill takes everything from it.' }), canBook() ? wide('New booking', () => book(), { cls: 'is-pri' }) : null]);
    }
    function draw() {
        const d = data();
        const rigs = bookRigs();
        if ((st.tab === 'off' && !d.off.length) || (st.tab === 'billed' && !d.billed.length)) st.tab = 'coming';
        const kept = d.off.filter(isKept).length;
        topBox.replaceChildren(...[
            viewOnlyLine(),
            canBook() ? wide('+ New booking', () => book(st.view === 'cal' && st.day >= today ? { date: st.day } : {}), { cls: 'is-pri', id: 'bkNew' }) : null,
            ...(st.view === 'list' ? requestsPart(app) : []),
            seg('bkView', [{ key: 'list', label: 'List' }, { key: 'cal', label: 'Calendar' }], st.view, (k) => { st.view = k; draw(); }),
            rigs.length > 1 && (st.view === 'list' || st.mode === 'month') ? rigPick('bkRigFilter', [{ key: '', label: 'All rigs' }, ...rigs.map((r) => ({ key: r.id, label: r.name }))], st.rig, (k) => { st.rig = k; draw(); }, { list: true }) : null,
            st.view === 'list' && (d.billed.length || d.off.length) ? chips('Which bookings?', [{ key: 'coming', label: `Coming ${d.coming.length}` }, ...(d.billed.length ? [{ key: 'billed', label: `Bill made ${d.billed.length}` }] : []), ...(d.off.length ? [{ key: 'off', label: `Cancelled ${d.off.length}${kept ? `, ${kept} kept` : ''}` }] : [])], st.tab, (k) => { st.tab = k; st.max = STEP; draw(); }) : null,
            st.view === 'list' && d.all.length >= 8 ? find : null,
            st.view === 'list' ? linkRow(app) : null
        ].filter(Boolean));
        sheet.setSub(bookingsSub(app));
        if (st.view === 'list') drawList();
        else { const top = sheet.scroller.scrollTop; listBox.replaceChildren(...calendarPart(app, st, draw, { open, book })); sheet.scroller.scrollTop = top; paintIcons(); }
    }
    sheet.body.replaceChildren(topBox, listBox);
    draw();
    refreshRequests(app, 20000, { always: true });
    return sheet;
}

// ------------------------------------------------------------------ one booking (18C)
export function openBooking(app, id) {
    const first = findBooking(id);
    if (!first) { app.showToast?.('This booking is not on this phone any more.'); return null; }
    const sheet = liveSheet({ title: titleOf(first), sub: '', ic: 'booking' }, () => draw());
    sheet.body.classList.add('bk');
    const title = sheet.body.closest('.tt-sheet')?.querySelector('.tt-head h2');
    const put = (patch, toast) => { const cur = findBooking(id); if (cur && putBooking(app, { ...cur, ...patch, updatedAt: new Date().toISOString() })) app.showToast?.(toast); };
    const row = (pic, strong, small, side) => el('div', { class: 'bk-line' }, [pic, el('span', { class: 'bk-row-tx' }, [el('strong', { text: strong }), small ? el('small', { text: small }) : null]), side || null]);
    const act = (text, onclick, idName) => el('button', { type: 'button', class: 'bk-act', id: idName, text, onclick });
    function draw() {
        const b = findBooking(id);
        if (!b) { sheet.close(); return; }
        const today = todayYmd();
        const has = hasBillFor(app);
        const may = canBook();
        const step = stepOf(b, has);
        const off = b.status === 'cancelled';
        const pays = paysOf(b);
        const got = advanceOf(b);
        if (title) title.textContent = titleOf(b);
        sheet.setSub([b.date ? dayText(b.date, today) : 'No date yet', jobText(b), b.dia, b.feet ? `about ${b.feet.toLocaleString('en-IN')} ft` : ''].filter(Boolean).join(', '));
        const mark = (n, text) => el('span', { class: step >= n ? 'is-on' : '' }, [el('i', {}, [step >= n ? icon('check') : String(n)]), text]);
        const open = !off && step < 3;
        const payLine = pays.length ? pays.slice(-3).map((p) => (pays.length > 1 ? `${inr(p.amount)}, ` : '') + payText(p, meNow().id)).join('\n') : 'Nothing yet';
        sheet.body.replaceChildren(...[
            off ? el('p', { class: 'bk-warn' }, [icon('x'), el('span', { text: `Cancelled${b.cancel?.at ? ` on ${dayText(b.cancel.at.slice(0, 10), today)}` : ''}.${isKept(b) ? ` ${inr(got)} is kept for their next bore.` : b.keptTo || (b.billId && b.cancel?.money === 'keep') ? ' The advance went to their next bore.' : b.cancel?.money === 'back' ? ' The advance was given back.' : ''}` })])
                : el('div', { class: 'bk-steps', role: 'img', 'aria-label': `Step ${step} of 3: ${['Booked', 'Drilling', 'Bill made'][step - 1]}` }, [mark(1, 'Booked'), mark(2, 'Drilling'), mark(3, 'Bill made')]),
            card([
                bookRigs().length > 1 || b.rigId ? row(rigPic(b.rigId || ''), rigName(b.rigId) || (b.rigId ? 'Another rig' : 'Rig'), b.rigId ? (bookRigs().length > 1 ? 'Goes to this bore' : '') : 'Not chosen yet', open && may && bookRigs().length > 1 ? act(b.rigId ? 'Change' : 'Choose rig', () => openRigChoice(app, id), 'bkChooseRig') : null) : null,
                row(art('hand-coins', 38), pays.length ? `Advance ${inr(got)}` : 'Advance', payLine, open && may ? act('+ Advance', () => openAdvance(app, id), 'bkAddAdvance') : null),
                b.agent ? row(art('handshake', 38), b.agent.name, ['Agent', showMobile(b.agent.phone)].filter(Boolean).join(', '), b.phone ? callBtn({ agent: b.agent }) : null) : null,
                b.phone || b.place || b.agent?.phone ? row(art('phone-user', 38), b.phone ? showMobile(b.phone) : b.place || 'No mobile', b.phone ? b.place : '', callBtn(b)) : null,
                b.loc ? row(art('map-pin', 38), 'Place on the map', 'The customer sent it', el('a', { class: 'bk-act is-a', id: 'bkMap', href: mapUrl(b.loc), target: '_blank', rel: 'noopener', text: 'Open' })) : null
            ].filter(Boolean), 'is-list'),
            ...(may && open ? [
                wide('Make the bill', () => billBooking(app, id, () => sheet.close()), { cls: 'is-pri', id: 'bkBill' }),
                wide('Send the day on WhatsApp', null, { id: 'bkWa', href: `https://wa.me/${waMobile(b.phone || b.agent?.phone)}?text=${encodeURIComponent(dayMessage(b, app.brand))}` }),
                el('div', { class: 'bk-two' }, [
                    b.startedAt ? wide('Not started yet', () => notStarted(app, id)) : wide('Drilling started', () => startBore(app, id, { onBill: (x) => { sheet.close(); billBooking(app, x); } }), { id: 'bkStart' }),
                    wide('Change day', () => openDayChange(app, id), { id: 'bkDayBtn' }),
                    wide('Change details', () => openBookingForm(app, { booking: findBooking(id) }), { id: 'bkEdit' }),
                    wide('Cancel booking', () => openCancel(app, id), { cls: 'is-red-t', id: 'bkCancel' })
                ])
            ] : []),
            !off && step === 3 ? wide('Open the bill', () => { sheet.close(); app.openBillDetailModal?.(b.billId); }, { cls: 'is-pri', id: 'bkOpenBill' }) : null,
            may && off ? el('div', { class: 'bk-two' }, [
                b.cancel?.money !== 'back' && !b.keptTo && !b.billId ? wide('Open it again', () => { const cur = findBooking(id); if (cur && putBooking(app, reopened(cur))) app.showToast?.('The booking is open again'); }, { id: 'bkReopen' })
                    : wide('Book them again', () => { sheet.close(); openBookingForm(app, { customer: { id: b.customerId, name: b.name, phone: b.phone, village: b.village }, job: b.job, dia: b.dia, feet: b.feet }); }),
                isKept(b) ? wide('Advance given back', () => giveBack(b), { id: 'bkGiveBack' }) : null
            ].filter(Boolean)) : null,
            b.by?.name ? el('p', { class: 'bk-say', text: `Booked by ${b.by.name}${b.createdAt ? ` on ${dayText(b.createdAt.slice(0, 10), today)}` : ''}` }) : null
        ].filter(Boolean));
        paintIcons();
    }
    function giveBack(b) {
        app.confirmDeleteModal({
            title: `Given back ${inr(advanceOf(b))}?`, subtitle: `To ${nameOf(b)}, today, in cash`, itemLabel: titleOf(b), message: 'It goes out of your cash in hand.', confirmBtnLabel: 'Yes, given back',
            onConfirm: () => { const cur = findBooking(id); if (cur && isKept(cur)) putBooking(app, cancelled(cur, { money: 'back', way: 'cash', by: currentUser(), today: todayYmd() })); }
        });
    }
    draw();
    return sheet;
}

// ------------------------------------------------------------------ Home card (18; today and tomorrow only: owner, 28 Dec 2026)
/** Bores of days gone by not billed yet, today's and tomorrow's, and new requests. Null when there is none of them: Home stays short. */
export function nextBoresCard(app) {
    if (!seesBookings()) return null;
    const today = todayYmd();
    const { groups, total } = nextBores(readBookings(), today, hasBillFor(app), 5);
    const asked = requestsLine(app, (a) => openBookings(a));
    if (!groups.length && !asked) return null;
    const multi = bookRigs().length > 1;
    const row = (b, g) => {
        const adv = advanceOf(b);
        const job = jobText(b);
        const sub = [multi || b.rigId ? rigName(b.rigId) || 'No rig yet' : '', `${multi || b.rigId ? job : job[0].toUpperCase() + job.slice(1)}${b.feet ? ` ${b.feet.toLocaleString('en-IN')} ft` : ''}`, adv > 0 ? `advance ${inr(adv)}` : ''].filter(Boolean).join(', ');
        // A leaf of the calendar in front: Today, the weekday, or Late.
        const word = g.late ? 'Late' : g.day === today ? 'Today' : new Date(`${g.day}T12:00:00`).toLocaleDateString('en-IN', { weekday: 'short' });
        return el('button', { type: 'button', class: `bk-hrow${g.late ? ' is-late' : g.day === today ? ' is-today' : ''}`, 'data-id': b.id, onclick: () => openBooking(app, b.id) }, [
            el('span', { class: 'hm-leaf', role: 'img', 'aria-label': g.late ? `Late, ${shortDay(g.day)}` : g.day === today ? 'Today' : 'Tomorrow' }, [el('i', { text: word }), el('b', { text: String(Number(g.day.slice(8))) })]),
            el('span', { class: 'bk-row-tx' }, [el('strong', { text: titleOf(b) }), el('small', { text: sub })]), rigPic(shownRig(b), 34)]);
    };
    const starts = startsOf(groups, today);
    if (asked) paintIcons(); // Home itself has no line icons, so nobody else draws the arrow
    const shown = groups.reduce((t, g) => t + g.list.length, 0);
    return el('section', { class: 'hm-card bk bk-home', 'aria-label': 'Next bores' }, [
        el('div', { class: 'hm-hd' }, [el('h3', { text: 'Next bores' }), total > shown ? el('button', { type: 'button', class: 'hm-hd-go', id: 'homeBookAll', text: `See all ${total} ›`, onclick: () => openBookings(app) }) : null]),
        asked, ...groups.flatMap((g) => g.list.flatMap((b) => [row(b, g), starts.has(b.id) ? startLine(app, b, { onBill: (id) => billBooking(app, id) }) : null]))
    ].filter(Boolean));
}
