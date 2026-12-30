// Dealers (owner, 22 Dec 2026, canvas "Rigs, staff and dealers" L3–L5): Stock › Dealers (and Menu once
// there is one). One list for pipes, bits, hammers and other items: Bought · Paid · To pay, search, and
// every shop with what we owe. Tap one = its ledger: To pay with the oldest bill's age, Add purchase,
// Pay dealer, a year's totals, every bill and payment with the balance after it, Call · Details · Share.
// Maths: dealerMath.js. Purchases are added in the one purchase form (stock/stockHub.js, tools/buyBill.js).
import { STORAGE_KEYS, storage } from '../../data/storage.js';
import { isOwnerOrLocal, visibleRigs, getCurrentRig, rigById, lockedText, getAccess } from '../../cloud/access.js';
import { multiRig } from '../team/rigFilter.js';
import { noteError } from '../../cloud/errorLog.js';
import { el, btn, field, input, seg, openSheet } from '../../ui/sheet.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { svg3d } from '../../ui/icons3d.js';
import { inr, bigBox, totals, periodLine, ledgerRow, ledgerList, footActs, pickFrom, sharePicture, shareCard, SHARE_LINES, dayMon } from '../../ui/ledger.js';
import { shortInr } from '../home/homeMath.js';
import { todayYmd } from '../workers/workersMath.js';
import { shortDate } from '../tools/toolsMath.js';
import { PAID_BY, makeEntry } from '../cash/cashMath.js';
import { whoGave, cashHint } from '../cash/whoGave.js';
import { PIPE_CAT, ITEM_CAT, BUNK_CAT, toolCat, withBuyCats } from '../cash/payPart.js';
import { askDeleteEntry } from '../cash/cashUI.js';
import { editFill } from '../stock/dieselPage.js';
import { DEALER_KINDS, billText, dealerLedger, matchDealer, yearTotals } from './dealerMath.js';
import { booksNow, canDealers, dealerMoney, hideDealer, removeDealer, seesAll } from './dealerStore.js';
import { dealerPic, dealerSub, kindsText, openDealerForm } from './dealerPick.js';
import { dialMobile, showMobile } from '../../core/phone.js';

const EVENTS = ['drillrig:dealers-changed', 'drillrig:stock-changed', 'drillrig:tools-changed', 'drillrig:tool-saved', 'drillrig:cash-changed'];
const KEYS = [STORAGE_KEYS.dealers, STORAGE_KEYS.tools, STORAGE_KEYS.stock, STORAGE_KEYS.cash];
const HOW = { cash: 'Cash', upi: 'UPI', bank: 'Bank' };

function liveSheet(opts, draw) {
    let queued = false;
    // One save sends several events (list, money, stock): draw once for all of them.
    const onChange = () => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; if (!sheet.body.isConnected) return; try { draw(); } catch (e) { console.warn('[dealers]', e); noteError(e, 'dealers'); } }); };
    const onSaved = (e) => { if (KEYS.includes(e.detail?.key)) onChange(); };
    const sheet = openSheet({ ...opts, onClose: () => { EVENTS.forEach((e) => window.removeEventListener(e, onChange)); window.removeEventListener('drillrig:saved', onSaved); } });
    EVENTS.forEach((e) => window.addEventListener(e, onChange));
    window.addEventListener('drillrig:saved', onSaved);
    return sheet;
}

/** Menu tile / Stock card: { count, due } — { count: 0 } when there is no dealer yet. */
export function dealersNow(app) {
    if (!canDealers()) return { count: 0, due: 0 };
    const books = booksNow(app);
    return { count: books.filter((b) => !b.hidden).length, due: dealerMoney() ? books.reduce((s, b) => s + b.due, 0) : 0 };
}
export function dealersSub(app, x = dealersNow(app)) {
    if (!x.count) return 'Shops you buy from · bills, to pay';
    return `${x.count} dealer${x.count === 1 ? '' : 's'}${dealerMoney() ? ` · ${x.due ? `${inr(x.due)} to pay` : 'all paid'}` : ''}`;
}

export function openDealers(app, { rigId = null } = {}) {
    if (!canDealers()) { app?.showToast?.(lockedText('Dealers')); return null; }
    let q = '';
    let kind = '';
    let showHidden = false;
    const money = dealerMoney();
    const search = input('dlFind', { type: 'search', placeholder: 'Search dealer or mobile', 'aria-label': 'Search dealer or mobile' });
    const listBox = el('div', { class: 'lg-stack' });
    const topBox = el('div', { class: 'lg-stack' });
    const kindBox = el('div', { class: 'dk-chips', role: 'group', 'aria-label': 'Which dealers' });
    const two = (art, text, main, onclick) => {
        const ic = el('span', { class: 'dk-two-ic', 'aria-hidden': 'true' });
        ic.innerHTML = svg3d(art, 30);
        return el('button', { type: 'button', class: `dk-two-b${main ? ' is-pri' : ''}`, onclick }, [ic, el('span', { text })]);
    };
    let books = [];
    const sheet = liveSheet({ title: 'Dealers', sub: 'Shops you buy from', ic: 'store' }, () => render());

    const row = (b) => [el('button', { type: 'button', class: 'lg-drow', 'data-key': b.key, onclick: () => openDealer(app, b.key, { rigId }) }, [
        dealerPic(b),
        el('span', { class: 'lg-dtx' }, [el('strong', { text: b.name }), el('small', { text: dealerSub(b) })]),
        money ? el('span', { class: 'lg-end' }, [el('strong', { class: b.due ? 'is-owe' : 'is-ok', text: inr(b.due || b.extra) }), el('small', { text: b.due ? 'To pay' : b.extra ? 'Paid extra' : 'All paid' })]) : null
    ])];
    function drawList() {
        const shown = books.filter((b) => !b.hidden);
        const hidden = books.filter((b) => b.hidden && matchDealer(b, q));
        const n = (k) => shown.filter((b) => b.sells.includes(k)).length;
        const kinds = DEALER_KINDS.filter((k) => n(k.key));
        if (kind && !n(kind)) kind = '';
        kindBox.hidden = kinds.length < 2;
        const chip = (k, text) => el('button', { type: 'button', class: k === kind ? 'is-on' : '', 'aria-pressed': String(k === kind), 'data-kind': k, text, onclick: () => { kind = k; drawList(); } });
        kindBox.replaceChildren(chip('', `All ${shown.length}`), ...kinds.map((k) => chip(k.key, `${k.label} ${n(k.key)}`)));
        const hit = shown.filter((b) => (!kind || b.sells.includes(kind)) && matchDealer(b, q));
        const old = hidden.length ? [btn(`${showHidden ? 'Close hidden dealers' : `Hidden dealers · ${hidden.length}`}`, { cls: 'lg-wide dk-hidden', onclick: () => { showHidden = !showHidden; drawList(); } }), showHidden ? ledgerList(hidden, row, {}) : null].filter(Boolean) : [];
        listBox.replaceChildren(!books.length ? el('p', { class: 'tt-empty', text: 'No dealers yet. Add the shops you buy pipes, bits, spares and diesel from. A shop you type in a purchase comes here by itself.' })
            : ledgerList(hit, row, { empty: q || kind ? 'No dealer with this name or number.' : 'No dealer here now.' }), ...old);
        paintIcons();
    }
    function render() {
        const year = todayYmd().slice(0, 4);
        books = booksNow(app, { year });
        const sum = (k) => books.reduce((s, b) => s + b[k], 0);
        const count = books.filter((b) => !b.hidden).length;
        sheet.setSub(count ? `${count} dealer${count === 1 ? '' : 's'} · last used first` : 'Shops you buy from');
        topBox.replaceChildren(...[
            money && books.length ? totals([[`Bought ${year}`, shortInr(sum('bought')), ''], ['Paid', shortInr(sum('paid')), 'ok'], ['To pay', shortInr(sum('due')), sum('due') ? 'owe' : 'ok']]) : null,
            // Both on top, each with its picture (owner, 25 Dec 2026: Add dealer under a long list was not seen).
            el('div', { class: 'dk-two is-change' }, [
                two('shopping-cart', 'Add purchase', true, () => app.openPurchase?.({ rigId, askRig: !rigId })),
                two('store', 'Add dealer', false, () => openDealerForm(app, { onSaved: (d) => { sheet.say(`${d.name} added.`, true); render(); } }))
            ])
        ].filter(Boolean));
        find.hidden = books.length < 7;
        drawList();
    }
    const find = el('div', { class: 'lg-find', hidden: true }, [icon('search'), search]);
    search.addEventListener('input', () => { q = search.value; drawList(); });
    sheet.body.append(topBox, find, kindBox, listBox);
    render();
    return sheet;
}

/** What one ledger line says (page and picture). */
function lineText(l) {
    const after = l.after > 0 ? `To pay ${inr(l.after)}` : l.after < 0 ? `Extra ${inr(-l.after)}` : 'All paid';
    const when = dayMon(l.date) || '—';
    const rigName = (id) => (multiRig() && id ? rigById(id)?.name || '' : '');
    const by = (e) => [HOW[e?.paidBy] || 'Cash', e?.holderName ? `from ${e.holderName}` : ''].filter(Boolean).join(' · ');
    if (l.kind === 'opening') return { when, title: 'Old balance', sub: 'Before the app', amount: inr(l.amount), tone: 'owe', after };
    if (l.kind === 'pay') return { when, title: 'You paid', sub: [by(l.entry), l.entry.dealerNote || ''].filter(Boolean).join(' · '), amount: inr(l.amount), tone: 'ok', after };
    if (l.kind === 'refund') return { when, title: `Refund: ${[l.tool.tool, l.tool.code].filter(Boolean).join(' ')}`, sub: l.effect ? 'Taken off what you owe' : 'Money given back to you', amount: inr(l.amount), tone: 'ok', after: l.effect ? after : '' };
    return { when, title: billText(l.bill), sub: [rigName(l.bill.rigId), l.bill.billNo ? `bill no. ${l.bill.billNo}` : '', l.effect ? 'pay later' : l.paidBy ? `paid · ${by(l.paidBy)}` : 'paid'].filter(Boolean).join(' · '), amount: l.amount ? inr(l.amount) : '—', tone: l.effect ? 'owe' : '', after: l.effect ? after : 'Paid' };
}

const dueBox = (b, led) => bigBox({
    label: led.due ? `To pay ${b.name}` : led.extra ? `Paid extra to ${b.name}` : `${b.name}: all paid`, amount: inr(led.due || led.extra), tone: led.due ? 'owe' : led.extra ? '' : 'ok',
    hint: led.oldest ? `${led.oldest.opening ? 'Old balance' : 'Oldest bill'}${led.oldest.date ? `: ${dayMon(led.oldest.date)}, ${led.oldest.days} day${led.oldest.days === 1 ? '' : 's'}` : ''}` : led.extra ? 'You paid more than the bills added here' : 'Nothing to pay'
});

export function openDealer(app, key, { rigId = null } = {}) {
    if (!canDealers()) return null;
    let year = todayYmd().slice(0, 4);
    let firstTime = true;
    const money = dealerMoney();
    const full = seesAll();
    const sheet = liveSheet({ title: 'Dealer', ic: 'store' }, () => render());
    // Saving the details of a shop that was only a name gives it a record: follow the name to the new key.
    let name = '';
    const bookNow = () => { const all = booksNow(app); return all.find((b) => b.key === key) || all.find((b) => name && b.name === name) || null; };

    function row(l) {
        const more = l.kind === 'buy' && l.bill.fill && isOwnerOrLocal() ? () => [btn('Change this diesel', { ic: 'pencil', onclick: () => editFill(app, l.bill.fill) })]
            : l.kind === 'buy' && l.bill.items.length ? () => [el('p', { text: l.bill.items.join(', ') }), el('p', { text: 'To change or delete it, open Stock › Bits or Hammers.' })]
            : l.kind === 'pay' && isOwnerOrLocal() ? () => [l.entry.note ? el('p', { text: l.entry.note }) : null, btn('Delete', { kind: 'danger', ic: 'trash-2', onclick: () => askDeleteEntry(app, l.entry, render) })] : null;
        return ledgerRow({ ...(money ? lineText(l) : { ...lineText(l), sub: l.bill ? [multiRig() ? rigById(l.bill.rigId)?.name : '', l.bill.billNo ? `bill no. ${l.bill.billNo}` : ''].filter(Boolean).join(' · ') : '', after: '', tone: '' }), more });
    }

    function render() {
        const b = bookNow();
        if (!b) { if (sheet.body.isConnected) sheet.close(); return; }
        key = b.key;
        name = b.name;
        const led = dealerLedger(b, { full });
        // Nothing this year but older bills: start on all years, never on an empty page.
        if (firstTime && led.lines.length && !led.years.includes(year)) year = '';
        firstTime = false;
        const lines = led.lines.filter((l) => (!year || l.date.startsWith(year)) && (money || l.kind === 'buy'));
        const t = yearTotals(led.lines, year);
        const box = sheet.body.closest('.tt-sheet');
        box.querySelector('h2').textContent = b.name;
        box.querySelector('.tt-head .is-head')?.replaceWith(dealerPic(b, 'lg-ini is-head'));
        sheet.setSub([showMobile(b.phone), b.place].filter(Boolean).join(' · ') || 'No mobile number yet');
        const buy = btn('Add purchase', { kind: money && led.due ? '' : 'pri', onclick: () => app.openPurchase?.({ rigId, askRig: !rigId, dealer: b.name, tab: { pipe: 'pipes', bit: 'bit', hammer: 'hammer', diesel: 'diesel' }[b.most] || (b.most ? 'items' : 'pipes') }) });
        sheet.body.replaceChildren(...[
            kindsText(b) || b.rec?.gst ? el('div', { class: 'dk-tags' }, [...DEALER_KINDS.filter((k) => b.sells.includes(k.key)).map((k) => el('span', { text: k.label })), b.rec?.gst ? el('span', { text: `GST ${b.rec.gst}` }) : null, b.hidden ? el('span', { text: 'Hidden' }) : null]) : null,
            money ? dueBox(b, led) : null,
            money && !full ? el('p', { class: 'lg-hint', text: 'Bills and payments of your rigs only.' }) : null,
            el('div', { class: money && led.due ? 'lg-acts' : 'lg-stack' }, [buy, money && led.due ? btn('Pay dealer', { kind: 'pri', onclick: () => openPayDealer(app, b, { rigId, onSaved: (text) => { sheet.say(text, true); render(); } }) }) : null].filter(Boolean)),
            led.lines.length ? periodLine(year ? (year === todayYmd().slice(0, 4) ? `This year · ${year}` : year) : 'All years', 'Change', led.years.length ? () => pickFrom({
                title: 'Which year?', ic: 'calendar-check', value: year,
                options: [{ key: '', label: 'All years' }, ...led.years.map((y) => { const x = yearTotals(led.lines, y); return { key: y, label: y, sub: money ? `Bought ${inr(x.bought)} · Paid ${inr(x.paid)}` : `${x.count} bill${x.count === 1 ? '' : 's'}` }; })],
                onPick: (k) => { year = k; render(); }
            }) : null) : null,
            money && led.lines.length ? totals([['Bought', inr(t.bought), ''], ['Paid', inr(t.paid), 'ok'], ['Bills', String(t.count), '']]) : null,
            ledgerList(lines, row, { empty: led.lines.length ? 'Nothing in this year. Tap Change to see the others.' : 'No bills yet. Tap Add purchase.' }),
            footActs([
                b.phone ? { text: 'Call', href: `tel:${dialMobile(b.phone) || b.phone}` } : null,
                { text: b.phone ? 'Edit details' : 'Add mobile', onclick: () => details(b) },
                money ? { text: 'Share picture', onclick: () => share(b, led, lines) } : null,
                money && app.openReport ? { text: 'Download', onclick: () => app.openReport('dealers', { dealer: b.key }) } : null
            ]),
            b.hidden || (!led.due && !b.pays.length && !b.bills.length && !b.rec) ? null : el('button', { type: 'button', class: 'dk-link is-change', text: 'Not buying from them now? Hide', onclick: () => hide(b, true) }),
            b.hidden ? btn('Show again', { kind: 'soft', cls: 'lg-wide', onclick: () => hide(b, false) }) : null
        ].filter(Boolean));
        paintIcons();
    }

    function hide(b, on) {
        const r = hideDealer(app, b, on);
        if (r.error) { sheet.say(r.error); return; }
        key = r.dealer.id;
        if (on) { sheet.close(); app?.showToast?.(`${b.name} hidden. Dealers › Hidden dealers brings it back`); return; }
        sheet.say(`${b.name} is back in your dealers.`, true);
        render();
    }

    function details(b) {
        const f = openDealerForm(app, { book: b, onSaved: (d) => { key = d.id; name = d.name; sheet.say('Dealer details saved.', true); render(); } });
        // Only a dealer with no bill and no payment can go: else the money would be left without a name.
        if (b.rec && isOwnerOrLocal() && !b.bills.length && !b.pays.length && !b.refunds.length) {
            f.body.append(btn('Delete', { kind: 'danger', ic: 'trash-2', cls: 'tt-wide', onclick: () => app.confirmDeleteModal({
                title: 'Delete this dealer?', subtitle: 'No bills are saved with this dealer', itemLabel: b.name, message: 'The mobile number, place and old balance go too.', confirmBtnLabel: 'Delete',
                onConfirm: () => { const id = b.rec.id; name = ''; f.close(); sheet.close(); removeDealer(app, id); app?.showToast?.(`${b.name} deleted`); }
            }) }));
            paintIcons();
        }
    }

    function share(b, led, lines) {
        const rows = lines.slice(0, SHARE_LINES).flatMap((l) => ledgerRow(lineText(l)));
        sharePicture(app, sheet, shareCard({
            company: getAccess()?.companyName || app?.brand?.name, name: `${b.name} · ${year || 'All years'} · on ${shortDate(todayYmd())}`, box: dueBox(b, led), rows,
            note: lines.length > SHARE_LINES ? `Last ${SHARE_LINES} lines` : ''
        }), `${b.name.replace(/[^\w]+/g, '-') || 'dealer'}-account.png`, `${b.name} account`);
    }
    render();
    return sheet;
}

/** Pay what we owe: amount (the whole due filled in), who gave it, how, date. Never more than the due. */
export function openPayDealer(app, book, { rigId = null, onSaved } = {}) {
    const led = dealerLedger(book, { full: seesAll() });
    // The payment goes to a rig, never "no rig" (= Office: the server refuses that from a manager, and
    // rig profit would miss it): the rig of this dealer's newest Pay-later bill, else the rig in use.
    const rigs = visibleRigs();
    const lastLater = book.bills.filter((b) => b.later).sort((a, b) => b.date.localeCompare(a.date));
    const last = lastLater.find((b) => rigs.some((r) => r.id === b.rigId));
    const rig = last?.rigId || (rigs.some((r) => r.id === rigId) ? rigId : null) || getCurrentRig()?.id || rigs[0]?.id || null;
    const what = lastLater[0] || book.bills[0];
    const cat = what?.fill ? BUNK_CAT : what?.n.bit || what?.n.hammer || what?.n.ob ? toolCat({ bit: what.n.bit, hammer: what.n.hammer || what.n.ob }) : what?.n.pipe ? PIPE_CAT : ITEM_CAT;
    let paidBy = 'cash';
    let done = false;
    const sheet = openSheet({ title: 'Pay dealer', sub: `${book.name} · to pay ${inr(led.due)}`, ic: 'indian-rupee', save: { head: false, onSave: () => save() } });
    const amount = input('dlPayAmt', { 'data-money': '1', type: 'number', inputmode: 'numeric', min: '1', step: '1', value: String(led.due), 'aria-label': 'Amount paid in rupees' });
    const date = input('dlPayDate', { type: 'date', value: todayYmd(), max: todayYmd() });
    const note = input('dlPayNote', { type: 'text', maxlength: '120', placeholder: 'Optional' });
    const hint = el('p', { class: 'lg-hint' });
    const memo = new Map();
    const who = whoGave({ rig: () => rig, onChange: () => paint() });
    const go = btn('Save payment', { kind: 'pri', ic: 'check', cls: 'lg-wide', onclick: () => save() });
    function paint() {
        const n = Math.round(Number(amount.value) || 0);
        const left = led.due - n;
        go.querySelector('span').textContent = n > 0 ? `Save ${inr(n)} payment` : 'Save payment';
        hint.textContent = `${left > 0 ? `${inr(left)} left to pay. ` : left === 0 ? 'Then all paid. ' : ''}${cashHint(app, { amount: n, paidBy, who: who.who(), memo })}`;
    }
    function save() {
        if (done) return;
        const n = Number(amount.value);
        if (n > led.due) { sheet.say(`That is more than you owe (${inr(led.due)}).`); return; }
        const text = note.value.replace(/\s+/g, ' ').trim();
        const r = makeEntry({ type: 'expense', category: cat.key, amount: amount.value, paidBy, date: date.value, note: `Due paid · ${book.name}${text ? ` · ${text}` : ''}`, rigId: rig }, { me: who.who(), cats: withBuyCats(app?.brand) });
        if (r.error) { sheet.say(r.error); return; }
        const entry = { ...r.entry, dealer: book.name, dealerPay: true, ...(text ? { dealerNote: text } : {}) };
        const list = [entry, ...(storage.getList(STORAGE_KEYS.cash) || [])];
        if (!(app?.saveToStorage ? app.saveToStorage(STORAGE_KEYS.cash, list) : (storage.setList(STORAGE_KEYS.cash, list), true))) return;
        done = true;
        sheet.close();
        window.dispatchEvent(new CustomEvent('drillrig:cash-changed'));
        onSaved?.(`${inr(entry.amount)} paid to ${book.name}. In Expenses.`);
    }
    amount.addEventListener('input', paint);
    sheet.body.append(
        el('div', {}, [el('label', { class: 'lg-lab', for: 'dlPayAmt', text: 'Amount' }), el('div', { class: 'lg-amtbox' }, [el('span', { 'aria-hidden': 'true', text: '₹' }), amount])]),
        who.el,
        el('div', {}, [el('span', { class: 'lg-lab', text: 'How?' }), seg('dlPayHow', PAID_BY, paidBy, (k) => { paidBy = k; paint(); })]),
        el('div', { class: 'tt-fields is-half' }, [field('dlPayDate', 'Date', date), field('dlPayNote', 'Note', note)]),
        hint, go
    );
    paint();
    paintIcons();
    return sheet;
}
