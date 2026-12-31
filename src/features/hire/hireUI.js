// Rigs I hire (owner, 23 Dec 2026, canvas "DrillRig for agents" 3, 4 and 9): the list with what we have to
// pay, the one form for a rig and its rates, each rig's account, "I paid" and "Send account".
// The rig never sees the party's price: "Send account" has only its own work and money.
import { STORAGE_KEYS, storage } from '../../data/storage.js';
import { getAccess, getCurrentRig, isOwnerOrLocal, lockedText, visibleRigs } from '../../cloud/access.js';
import { el, btn, field, input, seg, openSheet } from '../../ui/sheet.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { slot3d } from '../../ui/icons3d.js';
import { inr, bigBox, totals, ledgerRow, ledgerList, footActs, pickFrom, sharePicture, shareCard, SHARE_LINES, dayMon } from '../../ui/ledger.js';
import { drilledText as depthText } from '../../core/bores.js';
import { PAID_BY, categories, makeEntry } from '../cash/cashMath.js';
import { whoGave, cashHint } from '../cash/whoGave.js';
import { askDeleteEntry } from '../cash/cashUI.js';
import { dialMobile, showMobile, waMobile } from '../../core/phone.js';
import { phoneBox } from '../../ui/phoneBox.js';
import { showsFive } from '../stock/pipe5.js';
import { todayYmd } from '../workers/workersMath.js';
import { shortDate } from '../tools/toolsMath.js';
import { HIRE_CAT, MAX_SLABS, cleanRates, rateError, ratesText, toPay } from './hireMath.js';
import { canHire, hideHireRig, hireNow, removeHireRig, saveHireRig } from './hireStore.js';

const EVENTS = ['drillrig:dealers-changed', 'drillrig:cash-changed'];
const KEYS = [STORAGE_KEYS.dealers, STORAGE_KEYS.history, STORAGE_KEYS.cash];
export const rigPic = (cls = 'lg-ini is-pic') => slot3d(cls, 'rig', 30);
const HOW = { cash: 'Cash', upi: 'UPI', bank: 'Bank' };

/** A popup that draws itself again when a bill, a payment or a rig changes behind it. */
function liveSheet(opts, draw) {
    let queued = false;
    const again = () => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; if (sheet.body.isConnected) draw(); }); };
    const onSaved = (e) => { if (KEYS.includes(e.detail?.key)) again(); };
    const sheet = openSheet({ ...opts, onClose: () => { EVENTS.forEach((e) => window.removeEventListener(e, again)); window.removeEventListener('drillrig:saved', onSaved); } });
    EVENTS.forEach((e) => window.addEventListener(e, again));
    window.addEventListener('drillrig:saved', onSaved);
    return sheet;
}

/** Menu tile and Home: "3 rigs · ₹31,000 to pay". */
export function hireSub(app) {
    const books = hireNow(app).filter((b) => !b.hidden);
    if (!books.length) return 'Add the rigs you call';
    const t = toPay(books);
    return `${books.length} rig${books.length === 1 ? '' : 's'} · ${t.total ? `${inr(t.total)} to pay` : 'all paid'}`;
}
const endOf = (b) => el('span', { class: 'lg-end' }, [el('strong', { class: b.due > 0 ? 'is-owe' : 'is-ok', text: inr(Math.abs(b.due)) }), el('small', { text: b.due > 0 ? 'to pay' : b.due < 0 ? 'advance' : 'all paid' })]);
const subOf = (b) => [b.place, b.rec ? ratesText(b.rec.rates) : ''].filter(Boolean).join(' · ');

export function openHires(app) {
    if (!canHire()) { app?.showToast?.(lockedText('Rigs I hire')); return null; }
    let showHidden = false;
    let q = '';
    const find = input('hrFind', { type: 'search', placeholder: 'Search rig, mobile or place', 'aria-label': 'Search rigs' });
    find.addEventListener('input', () => { q = find.value.trim().toLowerCase(); paint(); });
    const list = el('div', { class: 'lg-stack' });
    const sheet = liveSheet({ title: 'Rigs I hire', ic: 'rig' }, () => paint());
    function paint() {
        const all = hireNow(app);
        const hidden = all.filter((b) => b.hidden);
        const rows = all.filter((b) => b.hidden === showHidden && (!q || [b.name, b.phone, b.place].some((x) => String(x).toLowerCase().includes(q))));
        const t = toPay(all);
        sheet.setSub(t.total ? `To pay ${inr(t.total)}` : 'What you pay each rig');
        find.hidden = all.length < 7;
        list.replaceChildren(...[
            rows.length ? el('div', { class: 'lg-list' }, rows.map((b) => el('button', { type: 'button', class: 'lg-drow', 'data-id': b.id, onclick: () => openHire(app, b.id) }, [
                rigPic(), el('span', { class: 'lg-dtx' }, [el('strong', { text: b.name }), el('small', { text: subOf(b) })]), endOf(b)
            ]))) : el('p', { class: 'tt-empty', text: q ? 'No rig with this name.' : 'No rig yet. Add the rig you call for your bores.' }),
            el('p', { class: 'hr-free', text: 'Add as many rigs as you hire. No extra charge for them.' }),
            btn('Add a rig', { kind: 'pri', ic: 'plus', cls: 'lg-wide', onclick: () => openHireForm(app) }),
            hidden.length || showHidden ? el('button', { type: 'button', class: 'dk-link', text: showHidden ? 'Back to my rigs' : `Hidden rigs (${hidden.length})`, onclick: () => { showHidden = !showHidden; paint(); } }) : null
        ].filter(Boolean));
        paintIcons();
    }
    sheet.body.append(find, list);
    paint();
    return sheet;
}

/* ------------------------------------------------------------------ rates: the one editor (rig form, one bore) */

export function rateEditor(app, start, idp = 'hr') {
    const r = cleanRates(start);
    let kind = r.kind;
    let slabs = r.slabs.length ? r.slabs.map((s) => ({ ...s })) : [{ span: 300, rate: 0 }, { span: 0, rate: 0 }];
    const n = { casing1: app.getCasing1ShortName?.() || '7"', casing2: app.getCasing2ShortName?.() || '10"', pvc5: '5"' };
    const num = (key, value, ph) => input(`${idp}${key}`, { type: 'number', inputmode: 'decimal', min: '0', step: 'any', value: value ? String(value) : '', placeholder: ph });
    const perFt = num('PerFt', r.perFt, 'e.g. 80');
    const bata = num('Bata', r.bata, 'e.g. 2000');
    const cas = { casing1: num('C1', r.casing1, 'e.g. 350'), casing2: num('C2', r.casing2, 'e.g. 600'), pvc5: num('C5', r.pvc5, 'e.g. 250') };
    const has5 = r.pvc5 > 0 || showsFive(app, storage.getList(STORAGE_KEYS.stock) || []);
    const drill = el('div', { class: 'lg-stack' });
    function paint() {
        if (kind === 'flat') { drill.replaceChildren(field(perFt.id, 'Drilling ₹ per ft', perFt)); return; }
        drill.replaceChildren(el('div', { class: 'hr-slabs' }, [
            el('div', { class: 'hr-slab is-head' }, [el('span'), el('small', { text: 'Feet' }), el('small', { text: '₹ per ft' }), el('span')]),
            ...slabs.map((s, i) => {
                const last = i === slabs.length - 1;
                const name = i === 0 ? 'First' : last ? 'After that' : 'Next';
                const ft = input(`${idp}Ft${i}`, { type: 'number', inputmode: 'numeric', min: '1', step: '1', value: !last && s.span ? String(s.span) : '', placeholder: last ? 'to the end' : 'e.g. 100', disabled: last, 'aria-label': `${name}: feet` });
                const rate = input(`${idp}Rt${i}`, { type: 'number', inputmode: 'decimal', min: '0', step: 'any', value: s.rate ? String(s.rate) : '', placeholder: 'e.g. 90', 'aria-label': `${name}: rupees per ft` });
                ft.addEventListener('input', () => { s.span = Number(ft.value) || 0; });
                rate.addEventListener('input', () => { s.rate = Number(rate.value) || 0; });
                return el('div', { class: 'hr-slab' }, [el('span', { text: name }), ft, rate,
                    slabs.length > 2 && !last ? el('button', { type: 'button', class: 'hr-x', 'aria-label': `Remove slab ${i + 1}`, onclick: () => { slabs = slabs.filter((x) => x !== s); paint(); } }, [icon('x')]) : el('span')]);
            })]),
        slabs.length < MAX_SLABS ? btn('Add slab', { kind: 'soft', ic: 'plus', onclick: () => { slabs.splice(slabs.length - 1, 0, { span: 100, rate: 0 }); paint(); } }) : null);
        paintIcons();
    }
    paint();
    return {
        el: el('div', { class: 'lg-stack' }, [
            seg(`${idp}Kind`, [{ key: 'flat', label: 'Same per ft' }, { key: 'slab', label: 'Slab rates' }], kind, (k) => { kind = k; paint(); }),
            drill,
            el('div', { class: 'tt-fields is-half' }, [
                field(bata.id, 'Bata ₹ per bore', bata), has5 ? field(cas.pvc5.id, `${n.pvc5} casing ₹ per ft`, cas.pvc5) : null,
                field(cas.casing1.id, `${n.casing1} casing ₹ per ft`, cas.casing1), field(cas.casing2.id, `${n.casing2} casing ₹ per ft`, cas.casing2)
            ].filter(Boolean)),
            el('p', { class: 'lg-hint', text: "Casing rates are used only when the pipe is the rig's." })
        ]),
        /** What is typed (not cleaned, so a missing number can be told). */
        get: () => ({ kind, perFt: perFt.value, slabs: slabs.map((s, i) => (i === slabs.length - 1 ? { ...s, span: 0 } : { ...s })), bata: bata.value, casing1: cas.casing1.value, casing2: cas.casing2.value, pvc5: cas.pvc5.value })
    };
}

/** Add a rig we hire, or change one. onSaved(rig). */
export function openHireForm(app, { rec = null, onSaved } = {}) {
    const sheet = openSheet({ title: rec ? 'Rig details' : 'Add a rig', sub: 'What you pay this rig', ic: 'rig', save: { onSave: () => save() } });
    const name = input('hrName', { type: 'text', maxlength: '60', value: rec?.name || '', placeholder: 'e.g. Sri Vinayaga Borewells' });
    const phone = phoneBox(app, 'hrPhone', { value: rec?.phone || '', placeholder: '10-digit mobile' });
    const place = input('hrPlace', { type: 'text', maxlength: '120', value: rec?.place || '', placeholder: 'e.g. Namakkal' });
    const old = input('hrOld', { 'data-money': '1', type: 'number', inputmode: 'numeric', min: '0', step: '1', value: rec?.opening?.amount ? String(rec.opening.amount) : '', placeholder: 'What you owed before the app' });
    const ed = rateEditor(app, rec?.rates);
    function save() {
        const r = saveHireRig(app, { name: name.value, phone: phone.value, place: place.value, rates: ed.get(), opening: old.value }, rec);
        if (r.error) { sheet.say(r.error); return; }
        sheet.close();
        app.showToast?.(rec ? `✅ ${r.rig.name} saved` : `✅ ${r.rig.name} added`);
        onSaved?.(r.rig);
    }
    sheet.body.append(
        field('hrName', 'Rig or owner name *', name),
        field('hrPhone', 'Mobile', phone.el), field('hrPlace', 'Place', place),
        el('span', { class: 'lg-lab', text: 'My rate to this rig' }), ed.el,
        field('hrOld', 'Old balance to pay (₹)', old, 'Only if you owe them from before.'),
        rec ? el('p', { class: 'lg-hint', text: 'New rates are for new bills. Saved bills keep their rig cost.' }) : btn('Save the rig', { kind: 'pri', ic: 'check', cls: 'lg-wide', onclick: () => save() })
    );
    paintIcons();
    if (!rec) setTimeout(() => name.focus(), 80);
    return sheet;
}

/** Rates of one bore only: the rig's own rates stay. onSave({ rates, extra, note }). */
export function openBoreRates(app, hire, onSave) {
    const sheet = openSheet({ title: 'Rates for this bore', sub: hire.name, ic: 'hand-coins', save: { onSave: () => save() } });
    const ed = rateEditor(app, hire.rates, 'hb');
    const extra = input('hbExtra', { 'data-money': '1', type: 'number', inputmode: 'numeric', min: '0', step: '1', value: hire.extra ? String(hire.extra) : '', placeholder: 'e.g. 1000' });
    const note = input('hbNote', { type: 'text', maxlength: '200', value: hire.note || '', placeholder: 'e.g. Welding, extra transport' });
    function save() {
        const rates = ed.get();
        const err = rateError(rates);
        if (err) { sheet.say(err); return; }
        sheet.close();
        onSave({ rates: cleanRates(rates), extra: Math.max(0, Math.round(Number(extra.value) || 0)), note: note.value.trim() });
    }
    sheet.body.append(ed.el, el('div', { class: 'tt-fields is-half' }, [field('hbExtra', 'Extra ₹ to the rig', extra), field('hbNote', 'What for', note)]));
    paintIcons();
    return sheet;
}

/** Choose the rig for a bore. onPick(rig record). */
export function pickHire(app, value, onPick) {
    const books = hireNow(app).filter((b) => b.rec && (!b.hidden || b.id === value));
    const add = (sheet) => openHireForm(app, { onSaved: (rig) => { sheet?.close(); onPick(rig); } });
    if (!books.length) return add(null);
    return pickFrom({
        title: 'Which rig?', sub: `${books.length} rig${books.length === 1 ? '' : 's'}`, ic: 'rig', value, find: 'Search rig, mobile or place',
        options: books.map((b) => ({ key: b.id, label: b.name, sub: subOf(b), find: `${b.phone} ${b.place}`, pic: rigPic(), end: b.due > 0 ? endOf(b) : null })),
        onPick: (k) => onPick(books.find((b) => b.id === k).rec),
        extra: (sheet) => btn('Add a rig', { kind: 'soft', ic: 'plus', cls: 'lg-wide', onclick: () => add(sheet) })
    });
}

/* ------------------------------------------------------------------ one rig's account */

const partyOf = (b) => String(b?.custName || '').trim() || 'Party';
function lineText(l) {
    const minus = `− ${inr(Math.abs(l.amount))}`;
    const after = `${l.after < 0 ? 'advance' : 'to pay'} ${inr(Math.abs(l.after))}`;
    if (l.kind === 'opening') return { when: dayMon(l.date), title: 'Old balance', amount: `+ ${inr(l.amount)}`, tone: 'owe', after };
    if (l.kind === 'paid') return { when: dayMon(l.date), title: 'I paid', sub: [HOW[l.entry.paidBy] || '', l.entry.hireNote].filter(Boolean).join(' · '), amount: minus, tone: 'ok', after };
    if (l.kind === 'direct') return { when: dayMon(l.date), title: `${partyOf(l.bill)} paid the rig`, sub: [l.bill.custLocation, `#${l.bill.billNo}`].filter(Boolean).join(' · '), amount: minus, tone: 'ok', after };
    return { when: dayMon(l.date), title: [l.bill.custLocation || partyOf(l.bill), depthText(l.bill.snapshot)].filter(Boolean).join(', '), sub: `${partyOf(l.bill)}'s bill · #${l.bill.billNo}`, amount: `+ ${inr(l.amount)}`, tone: 'owe', after };
}
const dueBox = (b) => bigBox({ label: b.due < 0 ? 'My advance with this rig' : 'I have to pay', amount: inr(Math.abs(b.due)), tone: b.due > 0 ? 'owe' : 'ok', hint: b.due === 0 ? 'All paid' : '' });

/** The account as a WhatsApp message, in English. Only the rig's own work and money: never the party's price. */
export function accountText(b, company, today = todayYmd()) {
    const lines = b.lines.slice(0, 20).reverse().map((l) => {
        const what = l.kind === 'opening' ? 'Old balance' : l.kind === 'paid' ? `Paid by ${HOW[l.entry.paidBy] || 'cash'}` : l.kind === 'direct' ? `${partyOf(l.bill)} paid you` : [l.bill.custLocation, depthText(l.bill.snapshot)].filter(Boolean).join(', ') || 'Bore';
        return `${dayMon(l.date) || '-'}: ${what}: ${l.amount < 0 ? '- ' : ''}${inr(Math.abs(l.amount))}`;
    });
    const older = b.lines.length > 20 ? ['(last 20 entries)'] : [];
    return [`${company || 'Account'}`, `Account of ${b.name}, ${shortDate(today)}`, '', ...older, ...lines, '',
        `Work: ${inr(b.cost)}`, `Paid: ${inr(b.paid)}`, b.due < 0 ? `Advance with you: ${inr(-b.due)}` : `Balance to pay you: ${inr(b.due)}`].join('\n');
}

export function openHire(app, id) {
    if (!canHire()) return null;
    const sheet = liveSheet({ title: 'Rig', ic: 'rig' }, () => render());
    const company = () => getAccess()?.companyName || app?.brand?.companyName || '';
    function row(l) {
        const more = l.kind === 'paid' && isOwnerOrLocal() ? () => [btn('Delete', { kind: 'danger', ic: 'trash-2', onclick: () => askDeleteEntry(app, l.entry, render) })]
            : l.bill ? () => [btn('Open the bill', { ic: 'receipt', onclick: () => { sheet.close(); app.openBillDetailModal?.(l.bill.id); } })] : null;
        return ledgerRow({ ...lineText(l), more });
    }
    function render() {
        const b = hireNow(app).find((x) => x.id === id);
        if (!b) { sheet.close(); return; }
        sheet.body.closest('.tt-sheet').querySelector('h2').textContent = b.name;
        sheet.setSub([showMobile(b.phone), b.place].filter(Boolean).join(' · ') || (b.rec ? ratesText(b.rec.rates) : ''));
        const text = encodeURIComponent(accountText(b, company()));
        sheet.body.replaceChildren(...[
            dueBox(b),
            totals([[`Rig cost${b.bores ? `, ${b.bores} bore${b.bores === 1 ? '' : 's'}` : ''}`, inr(b.cost), ''], ['Paid', inr(b.paid), 'ok']]),
            el('div', { class: 'lg-acts' }, [
                btn('I paid', { kind: 'pri', cls: 'is-change', onclick: () => openPayHire(app, b, { onSaved: (t) => { sheet.say(t, true); render(); } }) }),
                el('a', { class: 'tt-btn', href: `https://wa.me/${waMobile(b.phone)}?text=${text}`, target: '_blank', rel: 'noopener' }, [el('span', { text: 'Send account' })])
            ]),
            el('span', { class: 'lg-lab', text: 'Entries' }),
            ledgerList(b.lines, row, { empty: 'No bore yet. Choose this rig on a new bill.' }),
            footActs([
                b.phone ? { text: 'Call', href: `tel:${dialMobile(b.phone) || b.phone}` } : null,
                b.rec ? { text: 'Edit rig', onclick: () => details(b) } : null,
                b.lines.length ? { text: 'Picture', onclick: () => sharePicture(app, sheet, shareCard({
                    company: company(), name: `${b.name} · on ${shortDate(todayYmd())}`, box: bigBox({ label: b.due < 0 ? 'Advance with you' : 'Balance to pay you', amount: inr(Math.abs(b.due)), tone: b.due > 0 ? 'owe' : 'ok' }),
                    rows: b.lines.slice(0, SHARE_LINES).flatMap((l) => ledgerRow({ ...lineText(l), ...(l.kind === 'paid' ? { title: 'Paid to you' } : l.kind === 'direct' ? { title: `${partyOf(l.bill)} paid you` } : {}) })),
                    note: b.lines.length > SHARE_LINES ? `Last ${SHARE_LINES} lines` : ''
                }), `${b.name.replace(/[^\w]+/g, '-') || 'rig'}-account.png`, `${b.name} account`) } : null,
                b.lines.length && app.openReport ? { text: 'Excel / PDF', onclick: () => app.openReport('hires', { hire: b.id }) } : null
            ]),
            el('p', { class: 'hr-free', text: "Send account shares this list on WhatsApp. The party's price is not in it." }),
            b.hidden && b.rec ? btn('Show again', { kind: 'soft', cls: 'lg-wide', onclick: () => { hideHireRig(app, b.rec, false); render(); } }) : null
        ].filter(Boolean));
        paintIcons();
    }
    function details(b) {
        const f = openHireForm(app, { rec: b.rec, onSaved: () => render() });
        const gone = (how) => { f.close(); sheet.close(); app.showToast?.(`${b.name} ${how}`); };
        // With a bill or a payment the rig can only be hidden: else that money would be left without a name.
        f.body.append(b.bores || b.lines.some((l) => l.kind !== 'opening')
            ? el('button', { type: 'button', class: 'dk-link is-change', text: 'Not calling this rig now? Hide', onclick: () => {
                if (b.due > 0) { f.say('You still have to pay this rig. Pay first, then hide.'); return; }
                hideHireRig(app, b.rec, true);
                gone('hidden. Rigs I hire › Hidden rigs brings it back');
            } })
            : isOwnerOrLocal() ? btn('Delete', { kind: 'danger', ic: 'trash-2', cls: 'tt-wide', onclick: () => app.confirmDeleteModal({
                title: 'Delete this rig?', subtitle: 'No bills are saved with this rig', itemLabel: b.name, message: 'Its mobile number and rates go too.', confirmBtnLabel: 'Delete',
                onConfirm: () => { removeHireRig(app, b.rec.id); gone('deleted'); }
            }) }) : '');
        paintIcons();
    }
    render();
    return sheet;
}

/** Money given to a hired rig. More than the balance is fine: it stays as an advance. */
export function openPayHire(app, b, { onSaved } = {}) {
    const rig = getCurrentRig()?.id || visibleRigs()[0]?.id || null; // the server wants a rig on every entry of a manager
    let paidBy = 'cash';
    let done = false;
    const sheet = openSheet({ title: 'I paid', sub: `${b.name} · ${b.due > 0 ? `to pay ${inr(b.due)}` : b.due < 0 ? `advance ${inr(-b.due)}` : 'all paid'}`, ic: 'indian-rupee', save: { head: false, onSave: () => save() } });
    const amount = input('hpAmt', { 'data-money': '1', type: 'number', inputmode: 'numeric', min: '1', step: '1', value: b.due > 0 ? String(b.due) : '', placeholder: '0', 'aria-label': 'Amount paid in rupees' });
    const date = input('hpDate', { type: 'date', value: todayYmd(), max: todayYmd() });
    const note = input('hpNote', { type: 'text', maxlength: '120', placeholder: 'Optional' });
    const hint = el('p', { class: 'lg-hint' });
    const memo = new Map();
    const who = whoGave({ rig: () => rig, onChange: () => paint() });
    const go = btn('Save payment', { kind: 'pri', ic: 'check', cls: 'lg-wide', onclick: () => save() });
    function paint() {
        const n = Math.round(Number(amount.value) || 0);
        const left = b.due - n;
        go.querySelector('span').textContent = n > 0 ? `Save ${inr(n)} payment` : 'Save payment';
        hint.textContent = `${n <= 0 ? '' : left > 0 ? `${inr(left)} left to pay. ` : left === 0 ? 'Then all paid. ' : `${inr(-left)} stays as your advance with the rig. `}${cashHint(app, { amount: n, paidBy, who: who.who(), memo })}`;
    }
    function save() {
        if (done) return;
        const text = note.value.replace(/\s+/g, ' ').trim();
        const r = makeEntry({ type: 'expense', category: HIRE_CAT.key, amount: amount.value, paidBy, date: date.value, note: `${b.name}${text ? ` · ${text}` : ''}`, rigId: rig }, { me: who.who(), cats: [...categories(app?.brand), HIRE_CAT] });
        if (r.error) { sheet.say(r.error); return; }
        const entry = { ...r.entry, hirePay: true, hireId: b.id, hireName: b.name, ...(text ? { hireNote: text } : {}) };
        const list = [entry, ...(storage.getList(STORAGE_KEYS.cash) || [])];
        if (!(app?.saveToStorage ? app.saveToStorage(STORAGE_KEYS.cash, list) : (storage.setList(STORAGE_KEYS.cash, list), true))) return;
        done = true;
        sheet.close();
        window.dispatchEvent(new CustomEvent('drillrig:cash-changed'));
        onSaved?.(`${inr(entry.amount)} paid to ${b.name}. In Expenses.`);
    }
    amount.addEventListener('input', paint);
    sheet.body.append(
        el('div', {}, [el('label', { class: 'lg-lab', for: 'hpAmt', text: 'Amount' }), el('div', { class: 'lg-amtbox' }, [el('span', { 'aria-hidden': 'true', text: '₹' }), amount])]),
        who.el,
        el('div', {}, [el('span', { class: 'lg-lab', text: 'How?' }), seg('hpHow', PAID_BY, paidBy, (k) => { paidBy = k; paint(); })]),
        el('div', { class: 'tt-fields is-half' }, [field('hpDate', 'Date', date), field('hpNote', 'Note', note)]),
        hint, go
    );
    paint();
    paintIcons();
    return sheet;
}
