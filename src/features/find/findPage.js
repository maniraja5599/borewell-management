// Find (owner, 25 Dec 2026, canvas board 28, choice B). Opened from Ask DrillRig, which sits at the top right of every page.
// Type a name, a number, a village, an amount: the exact match comes first, the letters that match are green, and
// buttons on top keep one kind only (Bills, Customers, Staff…). Only what this person may see is in the list.
// It works from what is on the phone, so it is there without signal too.
import { can, canSeeBills, getAccess, rigById } from '../../cloud/access.js';
import { STORAGE_KEYS, storage } from '../../data/storage.js';
import { FEATURES } from '../../config/features.js';
import { el, input, openSheet } from '../../ui/sheet.js';
import { lineBox, lineRow } from '../../ui/lineRow.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { focusSoon } from '../../ui/focusSoon.js';
import { showMobile } from '../../core/phone.js';
import { depthText } from '../../core/bores.js';
import { KINDS as TOOLS, TOOL_KINDS, isKind, sizeLabel, shortDate, STATUS, toolName } from '../tools/toolsMath.js';
import { openTools } from '../tools/toolsUI.js';
import { readWorkers } from '../workers/staffForm.js';
import { openStaffPerson } from '../workers/staffPerson.js';
import { typeOf as staffType, workerLabel } from '../workers/workersMath.js';
import { workerAvatar } from '../workers/workerLook.js';
import { isActive } from '../workers/attendanceMath.js';
import { canDealers, booksNow } from '../dealers/dealerStore.js';
import { openDealer } from '../dealers/dealersUI.js';
import { dealerPic, kindsText } from '../dealers/dealerPick.js';
import { agentsAllowed, getAgents } from '../agents/agentStore.js';
import { canSeeVehicles, openVehicles, readVehicles, unitRigs } from '../units/unitsUI.js';
import { typeOf as vehicleType, vehicleTitle } from '../units/unitMath.js';
import { isAgent } from '../hire/hireStore.js';
import { entryLine, entryTitle, inr } from '../cash/cashMath.js';
import { isReceiver } from '../cash/expenseStore.js';
import { noteError } from '../../cloud/errorLog.js';
import { hits, ready, search } from './findMath.js';
import { readBookings, seesBookings } from '../bookings/bookingStore.js';
import { advanceOf, dayText, titleOf } from '../bookings/bookingMath.js';
import { openBooking } from '../bookings/bookingUI.js';

const KINDS = [['bill', 'Bills', 'receipt'], ['customer', 'Customers', 'users'], ['booking', 'Bookings', 'booking'], ['staff', 'Staff', 'hard-hat'], ['dealer', 'Dealers', 'store'], ['agent', 'Agents', 'handshake'], ['rig', 'Rigs & vehicles', 'rig'],
    ['bit', 'Bits', 'drill'], ['hammer', 'Hammers', 'hammer'], ['ob', 'OB hammers', 'ob-hammer'], ['expense', 'Expenses', 'wallet'], ['page', 'Pages', 'list-checks']];
const ORDER = KINDS.map((k) => k[0]);
const LABEL = Object.fromEntries(KINDS.map(([k, l]) => [k, l]));
const PIC = Object.fromEntries(KINDS.map(([k, , ic]) => [k, ic]));
const FEW = 4;
const MANY = 40;
const RECENT = 'drillrig_find_recent'; // { user, list: ['bill|id', …] }: opened from here, only on this phone
const list = (k) => (storage.getList(k) || []).filter((x) => x && !x.deleted);
const me = () => getAccess()?.userId || '';
const recentKeys = () => { try { const r = JSON.parse(storage.getRaw(RECENT) || 'null'); return r?.user === me() && Array.isArray(r.list) ? r.list : []; } catch { return []; } };
const noteRecent = (it) => { try { const k = `${it.kind}|${it.id}`; storage.setRaw(RECENT, JSON.stringify({ user: me(), list: [k, ...recentKeys().filter((x) => x !== k)].slice(0, 6) })); } catch { /* ignore */ } };
const join = (...a) => a.filter(Boolean).join(' · ');
const ymd = (v) => (/^\d{4}-\d\d-\d\d/.test(String(v || '')) ? String(v).slice(0, 10) : '');

/** Everything this person may find: { kind: () => [items] }. One kind that fails never takes the others along. */
function sources(app) {
    const agent = isAgent(app);
    const out = {};
    if (canSeeBills()) out.bill = () => (app.history || []).filter((b) => b && !b.deleted).map((b) => {
        const s = b.snapshot || {};
        const name = b.custName && b.custName !== 'Walk-in Customer' ? b.custName : 'Direct bill';
        const day = ymd(app.getHistoryItemDateStr(b));
        const quote = (s.docType || 'QUOTATION') !== 'INVOICE';
        return { kind: 'bill', id: b.id, title: `#${b.billNo} · ${name}`, sub: join(day && shortDate(day), s.totalDepth ? depthText(s) : '', b.custLocation, quote ? 'Quotation' : ''), end: inr(s.grandTotal), day: `${day}${b.createdAt || ''}`,
            words: [name, b.custLocation], nos: [b.billNo], phones: [b.custPhone], sums: [s.grandTotal], open: () => app.openBillDetailModal(b.id) };
    });
    if (canSeeBills()) out.customer = () => (app.customers || []).filter((c) => c && !c.deleted).map((c) => ({
        kind: 'customer', id: c.id, title: join(c.name || 'No name', c.village), sub: () => { const a = app.getCustomerAggregates(c); return join(a.billsCount ? `${a.billsCount} bill${a.billsCount === 1 ? '' : 's'}` : 'No bill yet', a.totalPending > 0 ? `to collect ${inr(a.totalPending)}` : '', showMobile(c.phone)); },
        day: c.createdAt || '', words: [c.name, c.village, c.address, c.gstin], phones: [c.phone, c.phone2, c.altPhone], open: () => app.openCustomerDetailModal(c.id) }));
    if (seesBookings()) out.booking = () => readBookings().map((b) => ({
        kind: 'booking', id: b.id, title: titleOf(b), sub: join(b.date ? dayText(b.date) : 'No date yet', rigById(b.rigId)?.name, b.status === 'cancelled' ? 'Cancelled' : b.billId ? 'Bill made' : ''), end: advanceOf(b) > 0 ? inr(advanceOf(b)) : '', day: b.date || '',
        words: [b.name, b.village, b.place, b.agent?.name], phones: [b.phone], open: () => openBooking(app, b.id) }));
    if (can('workers')) out.staff = () => readWorkers().filter((w) => w && !w.deleted).map((w) => ({
        kind: 'staff', id: w.id, title: w.name || 'No name', art: () => workerAvatar(w, 'tt-avatar', 36), sub: join(staffType(w.type).label, rigById(w.rigId)?.name, showMobile(w.phone), isActive(w) ? '' : 'Not working now'),
        day: isActive(w) ? '1' : '0', words: [workerLabel(w), w.address], nos: [w.code], phones: [w.phone, w.emergencyPhone], open: () => openStaffPerson(app, w.id) }));
    if (canDealers()) out.dealer = () => booksNow(app).map((b) => ({
        kind: 'dealer', id: b.key, title: join(b.name, b.place), art: () => dealerPic(b), sub: join(kindsText(b), showMobile(b.phone), b.hidden ? 'Hidden' : ''), end: b.due > 0 ? inr(b.due) : '', day: b.used, words: [b.name, b.place], phones: [b.phone], open: () => openDealer(app, b.key) }));
    if (agentsAllowed() && app.openAgentAccount && (!agent || getAgents().length)) out.agent = () => getAgents().map((a) => ({
        kind: 'agent', id: a.id, title: join(a.name, a.place), sub: showMobile(a.phone), day: a.createdAt || '', words: [a.name, a.place], phones: [a.phone], open: () => app.openAgentAccount(a.id) }));
    if (canSeeVehicles() && !agent) out.rig = () => {
        const all = readVehicles();
        const mine = new Set(unitRigs().map((r) => r.id));
        return [...unitRigs().map((r) => ({ kind: 'rig', id: r.id, title: r.name, sub: 'Rig', day: '2', words: [], open: () => openVehicles(app, { rigId: r.id }) })),
            ...all.filter((v) => v && !v.unit && !v.deleted && mine.has(v.rigId)).map((v) => ({ kind: 'rig', id: v.id, title: join(vehicleTitle(v, all), v.number), sub: rigById(v.rigId)?.name || '', day: '1', words: [v.name, vehicleType(v, all).label], nos: [v.number], open: () => openVehicles(app, { rigId: v.rigId }) }))];
    };
    if (FEATURES.pipeStock && can('stock') && !agent) for (const kind of TOOL_KINDS) out[kind] = () => list(STORAGE_KEYS.tools).filter((t) => isKind(t, kind)).map((t) => ({
        kind, id: t.id, title: toolName(t), sub: join(kind === 'bit' ? `${sizeLabel(t.size)} bit` : '', kind === 'bit' ? t.brand : '', rigById(t.rigId)?.name, STATUS[t.status || 'active']), day: t.purchasedOn || '', words: [t.brand, t.from, TOOLS[kind].one], nos: [t.code], sums: [t.price],
        open: () => openTools(app, { kind, rigId: t.rigId, show: t.id }) }));
    if (can('expenses')) out.expense = () => list(STORAGE_KEYS.cash).filter((e) => isReceiver() || e.holderId === me()).map((e) => ({
        kind: 'expense', id: e.id, title: entryTitle(e), sub: join(e.date && shortDate(e.date), entryLine(e), isReceiver() ? e.holderName : ''), end: inr(e.amount), day: `${e.date || ''}${e.createdAt || ''}`, words: [e.note, e.bunk, e.dealer, e.workerName, e.toName, e.fromName, e.holderName], sums: [e.amount],
        open: () => app.openExpenses({ day: e.date }) }));
    out.page = () => [...(canSeeBills() ? [['Bills', 'receipt', () => app.switchTab('tab-history')]] : []), ...(can('bills') ? [['New Bill', 'file-text', () => app.switchTab('tab-bill')]] : []),
        ...(app.menuPages?.() || []).map((p) => [p.title, p.ic, p.open])].map(([title, ic, open]) => ({ kind: 'page', id: title, title, sub: 'Open the page', art: ic, day: '', words: [], open }));
    return out;
}

const green = (t, q) => hits(t, q).map((x) => (x.hit ? el('mark', { text: x.t }) : x.t));
/** The things to look in, read once, and a line for each. The Find page and the box of Ask DrillRig use the same. leave() runs before the thing opens. */
export function finder(app, leave = () => {}) {
    const src = sources(app);
    const kinds = KINDS.filter(([k]) => src[k]);
    const made = new Map();
    const itemsOf = (k) => { if (!made.has(k)) { let l = []; try { l = src[k]().map(ready); } catch (e) { noteError(e, `find ${k}`); } made.set(k, l); } return made.get(k); };
    const all = () => kinds.flatMap(([k]) => itemsOf(k));
    function row(it, q) {
        const sub = typeof it.sub === 'function' ? it.sub() : it.sub;
        const art = typeof it.art === 'function' ? it.art() : it.art || PIC[it.kind];
        const r = lineRow({ art, title: el('strong', {}, green(it.title, q)), sub: sub ? el('small', {}, green(sub, q)) : '', end: it.end ? el('b', { class: 'fd-end', text: it.end }) : null, cls: 'fd-row', onclick: () => { noteRecent(it); leave(); it.open(); } });
        r.dataset.kind = it.kind;
        return r;
    }
    return { src, kinds, itemsOf, all, row, find: (q) => search(all(), q, ORDER) };
}

/** app: the running app. text: something to look for at once. */
export function openFind(app, { text = '' } = {}) {
    const { src, kinds, itemsOf, all, row, find } = finder(app, () => sheet.close());
    let only = '';
    let rows = MANY;
    let timer = 0;
    const sheet = openSheet({ title: 'Find', sub: 'Name, number, place or amount', ic: 'search' });
    const box = input('findText', { type: 'search', placeholder: 'Bill, customer, staff, dealer…', 'aria-label': 'Find', enterkeyhint: 'search', autocapitalize: 'off', spellcheck: 'false', maxlength: '60', value: text });
    const wipe = el('button', { type: 'button', class: 'fd-x', 'aria-label': 'Clear', onclick: () => { box.value = ''; rows = MANY; draw(); box.focus(); } }, [icon('x')]);
    const chips = el('div', { class: 'fd-chips', role: 'group', 'aria-label': 'What to look in' });
    const out = el('div', { class: 'fd-out', 'aria-live': 'polite' });
    sheet.body.closest('.tt-sheet')?.classList.add('fd-sheet');
    sheet.body.replaceChildren(el('div', { class: 'fd-top' }, [el('div', { class: 'fd-box' }, [icon('search'), box, wipe]), chips]), out);

    const head = (k, n) => el('div', { class: 'fd-h' }, [el('strong', { text: LABEL[k] }), n > FEW && !only ? el('button', { type: 'button', text: `All ${n}`, onclick: () => pick(k) }) : null]);
    function pick(k) { only = only === k ? '' : k; rows = MANY; draw(); sheet.scroller.scrollTop = 0; }

    function draw() {
        const q = box.value.trim();
        wipe.hidden = !box.value;
        const found = q ? find(q) : [];
        const count = new Map(found.map((g) => [g.kind, g.n]));
        chips.replaceChildren(...[['', 'All'], ...kinds].map(([k, label]) => {
            const n = q ? (k ? count.get(k) || 0 : found.reduce((s, g) => s + g.n, 0)) : 0;
            return el('button', { type: 'button', class: `fd-chip${only === k ? ' is-on' : ''}${q && !n ? ' is-none' : ''}`, 'aria-pressed': String(only === k), 'data-kind': k || 'all', onclick: () => (k ? pick(k) : pick(only)) }, [label, q && n ? el('b', { text: String(n) }) : null]);
        }));
        const on = chips.querySelector('.is-on'); // the button in use is always on screen
        if (on) chips.scrollLeft = Math.max(0, Math.min(chips.scrollLeft, on.offsetLeft - chips.offsetLeft - 14), on.offsetLeft - chips.offsetLeft + on.offsetWidth + 14 - chips.clientWidth);
        const more = (n) => (n > rows ? el('button', { type: 'button', class: 'lg-next', text: `Show more · ${n - rows} left`, onclick: () => { rows += MANY; draw(); } }) : null);
        let kids;
        if (only) {
            const items = q ? found.find((g) => g.kind === only)?.items || [] : [...itemsOf(only)].sort((a, b) => String(b.day || '').localeCompare(String(a.day || '')));
            const others = q && !items.length ? found.filter((g) => g.kind !== only) : [];
            kids = items.length ? [lineBox(items.slice(0, rows).map((i) => row(i, q))), more(items.length)]
                : [el('p', { class: 'tt-empty', text: q ? `Nothing for "${q}" in ${LABEL[only]}.` : `Nothing in ${LABEL[only]} yet.` }), others.length ? el('button', { type: 'button', class: 'tt-btn tt-wide', text: `See all ${others.reduce((s, g) => s + g.n, 0)} in the others`, onclick: () => pick(only) }) : null];
        } else if (q) {
            kids = found.length ? found.flatMap((g) => [head(g.kind, g.n), lineBox(g.items.slice(0, FEW).map((i) => row(i, q)))])
                : [el('p', { class: 'tt-empty', text: `Nothing for "${q}". Try fewer letters, or only the number.` })];
        } else {
            const by = new Map(all().map((i) => [`${i.kind}|${i.id}`, i]));
            const last = recentKeys().map((k) => by.get(k)).filter(Boolean);
            const bills = last.length ? [] : (src.bill ? [...itemsOf('bill')].sort((a, b) => String(b.day).localeCompare(String(a.day))).slice(0, 5) : []);
            kids = last.length ? [el('div', { class: 'fd-h' }, [el('strong', { text: 'Opened last' })]), lineBox(last.map((i) => row(i, '')))]
                : bills.length ? [head('bill', 0), lineBox(bills.map((i) => row(i, '')))] : [el('p', { class: 'tt-empty', text: 'Type a name, a mobile number, a bill number, a village or an amount.' })];
        }
        out.replaceChildren(...kids.filter(Boolean));
        paintIcons();
    }
    box.addEventListener('input', () => { rows = MANY; clearTimeout(timer); timer = setTimeout(draw, 60); });
    box.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); clearTimeout(timer); draw(); const r = out.querySelectorAll('.fd-row'); if (r.length === 1) r[0].click(); else box.blur(); } }); // Enter on a phone: the keyboard goes, the list shows
    draw();
    box.focus(); // in the tap itself: an iPhone opens its keyboard only then
    focusSoon(box, 90);
    return sheet;
}

/** The button at the top right is Chittu now (ask/askPage.js); Find opens from there, with F and with /. */
export function initFind(app) { app.openFind = (o) => openFind(app, o); }
