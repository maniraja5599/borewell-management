// Agents on bills: the "Booking: Direct / Through agent" card on New Bill, the agent picker, the
// agent row on a saved bill (link / change / remove) and the save hook (HistoryMixin calls
// applyAgentBooking before a bill's payment totals are worked out).
// The booking being typed lives in app.state.agentBooking (saved with the bill being typed):
//   { agentId, agentName, agentPhone, mode, rule, note, noName, prevProfileId, autoDiscount }
import { el, btn, field, input, openSheet, avatar } from '../../ui/sheet.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { STORAGE_KEYS } from '../../data/storage.js';
import { FEATURES } from '../../config/features.js';
import { can, onAccessChange } from '../../cloud/access.js';
import { commissionFor, cleanRule, ruleText, bookingForBill, syncAgentPayment, noNameCustomer, AGENT_PAY_ID, MODES } from './agentMath.js';
import { getAgents, findAgent, agentsAllowed } from './agentStore.js';
import { openAgentForm, initAgentsList, openAgentAccount } from './agentsUI.js';

const MODE_INFO = {
    customer: ['Customer pays us', (c, n, fmt) => (c > 0 ? `We give ${n} ${fmt(c)} (or cut from his advance)` : 'No commission on this bill')],
    agentNet: ['Agent pays us · bill − commission', (c, n, fmt, t) => `${n} keeps ${fmt(c)}, gives us ${fmt(Math.max(0, t - c))}`],
    agentFull: ['Agent pays us · full bill', (c, n, fmt, t) => `${n} takes his share from the customer, gives us ${fmt(t)}`]
};

/* ------------------------------------------------------------------ save hook */

/**
 * Put the booking on a bill being saved (new or edited): bill.agent and, for "agent pays bill −
 * commission", the commission payment. Without the agents permission the bill keeps whatever
 * agent it already had (a staff edit never drops it).
 */
export function applyAgentBooking(app, item) {
    if (!FEATURES.agents || !item?.snapshot || !can('agents')) return;
    const agent = bookingForBill(app.state?.agentBooking, item.snapshot);
    if (agent) item.agent = agent;
    else delete item.agent;
    applyAgentPayment(app, item);
}

/** Keep the bill's "Via agent" commission payment in step with item.agent. */
function applyAgentPayment(app, item) {
    const isInvoice = (item.snapshot?.docType || 'QUOTATION') === 'INVOICE';
    if (!Array.isArray(item.payments)) item.payments = [];
    const removed = syncAgentPayment(item.id, isInvoice ? item.agent : null, item.payments, item.billDate || app.toLocalYMD(new Date()));
    for (const id of removed) app.markBillPaymentRemoved(item, id);
    if (item.payments.some((p) => p?.id === `${AGENT_PAY_ID}${item.id}`)) app.unmarkBillPaymentRemoved(item, `${AGENT_PAY_ID}${item.id}`);
}

/* ------------------------------------------------------------------ booking helpers */

const booking = (app) => app.state?.agentBooking || null;
function setBooking(app, b) {
    if (!app.state) return;
    if (b) app.state.agentBooking = b;
    else delete app.state.agentBooking;
    app.persistCurrentSession?.();
}
const liveBill = (app) => app.lastResult || app.state || {};
const isNewBill = (app) => !app.loadedHistoryBillId;

/** Choose an agent for the bill being typed: his commission, rate card and discount. */
function useAgent(app, agent) {
    const prev = booking(app);
    const b = {
        agentId: agent.id,
        agentName: agent.name,
        agentPhone: agent.phone || '',
        mode: prev?.mode && MODES.includes(prev.mode) ? prev.mode : 'customer',
        rule: cleanRule(agent.rule),
        note: prev?.note || '',
        noName: Boolean(prev?.noName),
        prevProfileId: prev?.prevProfileId || null,
        autoDiscount: prev?.autoDiscount || 0
    };
    const said = [];
    if (isNewBill(app)) {
        // His rate card (only on a new bill: a saved bill keeps the prices it was billed at).
        const card = agent.rateProfileId && (app.rateProfiles || []).find((p) => p.id === agent.rateProfileId);
        if (card && card.id !== app.activeRateProfileId) {
            if (!b.prevProfileId) b.prevProfileId = app.activeRateProfileId || null;
            app.applyRateProfileToBill(card.id, false);
            said.push(`"${card.name}" rates`);
        }
        // His usual discount, only into an empty Discount box.
        const disc = document.getElementById('discountAmount');
        if (agent.discount > 0 && disc && !(Number(disc.value) > 0)) {
            disc.value = String(agent.discount);
            disc.dispatchEvent(new Event('input', { bubbles: true }));
            b.autoDiscount = agent.discount;
            said.push(`${app.formatINR(agent.discount)} discount`);
        }
    }
    setBooking(app, b);
    app.calculateAndRender?.();
    renderCard(app);
    app.showToast(`🤝 ${agent.name}${said.length ? ` · ${said.join(' · ')} applied` : ' · agent added to this bill'}`);
}

/** Back to a direct bill: undo his rate card and the discount we filled in. */
function clearAgent(app, { quiet = false } = {}) {
    const b = booking(app);
    if (!b) return;
    if (isNewBill(app)) {
        if (b.prevProfileId && (app.rateProfiles || []).some((p) => p.id === b.prevProfileId)) app.applyRateProfileToBill(b.prevProfileId, false);
        const disc = document.getElementById('discountAmount');
        if (b.autoDiscount && disc && Number(disc.value) === b.autoDiscount) {
            disc.value = '';
            disc.dispatchEvent(new Event('input', { bubbles: true }));
        }
    }
    if (b.noName) clearNoName(app);
    setBooking(app, null);
    app.calculateAndRender?.();
    renderCard(app);
    if (!quiet) app.showToast('Direct bill (no agent)');
}

/** Customer's name not known: the bill is made out to "<agent>'s customer". */
function setNoName(app) {
    const b = booking(app);
    if (!b) return;
    app.selectCustomerIntoBill({ name: noNameCustomer(b.agentName), phone: '' }, document.getElementById('custLocation')?.value || '');
    const keep = document.getElementById('autoSaveCustCheckbox');
    if (keep) keep.checked = false; // never put "X's customer" in the customer book
    setBooking(app, { ...b, noName: true, mode: b.mode === 'customer' ? 'agentNet' : b.mode });
    app.calculateAndRender?.();
    renderCard(app);
}

function clearNoName(app) {
    const b = booking(app);
    const name = document.getElementById('custName');
    if (b && name && name.value === noNameCustomer(b.agentName)) {
        name.value = '';
        const cardBtn = document.getElementById('quickClearCustomerChip');
        cardBtn?.click(); // the customer card's own "Change": shows the customer list again
    }
    if (b) setBooking(app, { ...b, noName: false });
}

/* ------------------------------------------------------------------ agent picker */

export function openAgentPicker(app, onPick, { title = 'Booked by which agent?' } = {}) {
    const fmt = (n) => app.formatINR(n);
    const sh = openSheet({ title, sub: 'Pick the agent / broker, or add a new one', ic: 'handshake' });
    const search = input('agPickSearch', { type: 'search', placeholder: 'Search name, mobile or place', 'aria-label': 'Search agents' });
    const list = el('div', { class: 'ag-pick-list' });
    const paint = () => {
        const q = search.value.trim().toLowerCase();
        const agents = getAgents().filter((a) => !q || [a.name, a.phone, a.place].some((v) => String(v || '').toLowerCase().includes(q)));
        list.replaceChildren(...agents.map((a) => el('button', { type: 'button', class: 'ag-row', onclick: () => { sh.close(); onPick(a); } }, [
            avatar(a.name, 'ag-av'),
            el('span', { class: 'ag-row-main' }, [el('strong', { text: a.name }), el('small', { text: [a.place, ruleText(a.rule, fmt)].filter(Boolean).join(' · ') })]),
            el('span', { class: 'ag-chev', 'aria-hidden': 'true' }, [icon('chevron-right')])
        ])));
        if (!agents.length) list.replaceChildren(el('p', { class: 'ag-muted', text: getAgents().length ? 'No agent matches. Add him below.' : 'No agents yet. Add the first one below.' }));
        paintIcons();
    };
    search.addEventListener('input', paint);
    sh.body.append(...[
        getAgents().length > 5 ? el('div', { class: 'ag-search' }, [icon('search'), search]) : null,
        list,
        el('div', { class: 'ag-actions' }, [btn('Add new agent', { kind: 'pri', ic: 'user-plus', cls: 'ag-wide', onclick: () => { sh.close(); openAgentForm(app, null, (a) => onPick(a), { forBill: true }); } })])
    ].filter(Boolean));
    paint();
    if (getAgents().length > 5) setTimeout(() => search.focus(), 80);
}

/* ------------------------------------------------------------------ commission + "who pays" editor */

/**
 * The commission box and the three "Who pays us?" choices, shared by New Bill and the saved-bill
 * sheet. get() → current booking; set(patch, redraw) saves it; bill() → the bill's figures.
 * Number boxes update the amounts in place (no redraw under the finger).
 */
function bookingEditor(app, { get, set, bill, total, idp, noNameLock = false, askMode = true }) {
    const fmt = (n) => app.formatINR(n);
    const b = get();
    const rule = cleanRule(b.rule);
    const parts = el('div', { class: 'agb-parts' });
    const totalEl = el('strong');
    const subs = {};
    const paint = () => {
        const cur = get();
        if (!cur) return;
        const r = cleanRule(cur.rule);
        const com = commissionFor(r, bill());
        const c = cur.mode === 'agentFull' ? 0 : com.amount;
        const pvc7Drill = bill()?.pvc7Mode === 'drill' && r.casing7 > 0;
        parts.replaceChildren(...(r.type === 'perft' ? [
            ...com.parts.map((p) => el('div', { class: 'agb-part' }, [el('span', { text: p.key === 'extra' ? p.label : `${p.label} ${fmt(p.rate)} × ${p.ft} ft` }), el('strong', { text: fmt(p.amount) })])),
            pvc7Drill ? el('small', { class: 'ag-muted', text: '7" is "drilling only" on this bill: no 7" commission.' }) : null,
            !com.parts.length ? el('small', { class: 'ag-muted', text: 'Type ₹ per ft above (e.g. 5 for drilling).' }) : null
        ].filter(Boolean) : []));
        totalEl.textContent = fmt(c);
        const t = total();
        for (const m of MODES) if (subs[m]) subs[m].textContent = m === 'customer' && noNameLock && cur.noName ? 'Needs the customer\'s name' : MODE_INFO[m][1](m === 'agentFull' ? 0 : com.amount, cur.agentName, fmt, t);
    };
    const kids = [];
    if (b.mode === 'agentFull') {
        kids.push(el('div', { class: 'agb-box' }, [el('p', { class: 'ag-muted', text: `No commission from us: ${b.agentName} takes his share from the customer.` })]));
    } else {
        const box = el('div', { class: 'agb-box' }, [el('div', { class: 'tt-seg ag-seg3', role: 'radiogroup', 'aria-label': 'Commission' }, [['perft', 'Per ft'], ['fixed', 'Fixed'], ['none', 'None']].map(([k, t]) => {
            const r = el('input', { type: 'radio', name: `${idp}Rule`, value: k, checked: rule.type === k });
            r.addEventListener('change', () => set({ rule: cleanRule({ ...cleanRule(get().rule), type: k }) }, true));
            return el('label', {}, [r, el('span', { text: t })]);
        }))]);
        const numIn = (id, key, ph) => {
            const i = input(`${idp}${id}`, { value: rule[key] ? String(rule[key]) : '', placeholder: ph, inputmode: 'decimal', class: 'tt-input ag-num' });
            i.addEventListener('input', () => { set({ rule: cleanRule({ ...cleanRule(get().rule), [key]: i.value }) }, false); paint(); });
            return i;
        };
        if (rule.type === 'perft') {
            box.append(el('div', { class: 'ag-rule-grid' }, [
                field(`${idp}Drill`, 'Drilling ₹/ft', numIn('Drill', 'drill', 'e.g. 5')),
                field(`${idp}C7`, '7" casing ₹/ft', numIn('C7', 'casing7', 'e.g. 20')),
                field(`${idp}C10`, '10" casing ₹/ft', numIn('C10', 'casing10', 'e.g. 50')),
                field(`${idp}Extra`, 'Extra ₹ (this bore)', numIn('Extra', 'extra', 'e.g. 1000'))
            ]), parts);
        } else if (rule.type === 'fixed') {
            box.append(field(`${idp}Fixed`, '₹ for this bore', numIn('Fixed', 'fixed', 'e.g. 3000')));
        } else {
            box.append(el('p', { class: 'ag-muted', text: 'No commission on this bill.' }));
        }
        box.append(el('div', { class: 'agb-total' }, [el('span', { text: 'Commission' }), totalEl]));
        kids.push(box);
    }
    if (askMode) kids.push(el('div', { class: 'agb-sub', text: 'Who pays us?' }));
    if (askMode) kids.push(el('div', { class: 'agb-modes', role: 'radiogroup', 'aria-label': 'Who pays us?' }, MODES.map((m) => {
        const disabled = noNameLock && m === 'customer' && b.noName;
        const r = el('input', { type: 'radio', name: `${idp}Mode`, value: m, checked: b.mode === m, disabled });
        r.addEventListener('change', () => set({ mode: m }, true));
        subs[m] = el('small');
        return el('label', { class: `agb-mode${disabled ? ' is-off' : ''}` }, [r, el('span', { class: 'agb-mode-txt' }, [el('strong', { text: MODE_INFO[m][0] }), subs[m]])]);
    })));
    const note = el('textarea', { id: `${idp}Note`, class: 'tt-input ag-note', rows: '2', maxlength: '300', placeholder: 'Only for you — e.g. Agent took ₹2,000 extra from customer · gave ₹1,000 discount' });
    note.value = b.note || '';
    note.addEventListener('input', () => set({ note: note.value }, false));
    kids.push(field(`${idp}Note`, 'Agent note', note));
    paint();
    return { kids, paint };
}

/* ------------------------------------------------------------------ New Bill card */

let cardHost = null;

function renderCard(app) {
    if (!cardHost) return;
    const allowed = agentsAllowed();
    cardHost.hidden = !allowed;
    if (!allowed) return;
    const fmt = (n) => app.formatINR(n);
    const b = booking(app);
    const kids = [];
    kids.push(el('div', { class: 'agb-head' }, [
        el('span', { class: 'agb-title' }, [icon('handshake'), el('span', { text: 'Who booked this bore?' })]),
        b ? el('small', { class: 'agb-hint', text: "Commission never prints on the customer's bill" }) : null
    ]));
    kids.push(el('div', { class: 'tt-seg agb-seg', role: 'radiogroup', 'aria-label': 'Booking' }, [['direct', 'Direct', 'user'], ['agent', 'Through agent', 'handshake']].map(([k, t, ic]) => {
        const r = el('input', { type: 'radio', name: 'agbBooking', value: k, checked: (k === 'agent') === Boolean(b) });
        r.addEventListener('change', () => {
            if (k === 'direct') clearAgent(app);
            else openAgentPicker(app, (a) => useAgent(app, a));
            renderCard(app);
        });
        return el('label', {}, [r, el('span', { class: 'agb-opt' }, [icon(ic), el('span', { text: t })])]);
    })));

    if (b) {
        const ag = findAgent(b.agentId);
        kids.push(el('div', { class: 'agb-agent' }, [
            avatar(b.agentName, 'ag-av'),
            el('span', { class: 'ag-row-main' }, [el('strong', { text: b.agentName }), el('small', { text: ag ? [ag.place, ag.phone ? ag.phone.replace(/^\+91/, '') : ''].filter(Boolean).join(' · ') || 'Agent' : 'Agent (removed from list)' })]),
            el('button', { type: 'button', class: 'agb-link', onclick: () => openAgentPicker(app, (a) => useAgent(app, a)) }, [el('span', { text: 'Change' })])
        ]));
        if (ag?.note) kids.push(el('div', { class: 'ag-note-box' }, [icon('sticky-note'), el('span', { text: ag.note })]));

        // Customer not known → bill in the agent's name
        if (b.noName) {
            kids.push(el('div', { class: 'agb-info' }, [
                el('span', { text: `Bill is made out to "${noNameCustomer(b.agentName)}". Its balance is on ${b.agentName}'s account. You can add the customer's name later (Edit bill).` }),
                el('button', { type: 'button', class: 'agb-link', onclick: () => { clearNoName(app); renderCard(app); } }, [el('span', { text: 'I know the customer' })])
            ]));
        } else if (!String(document.getElementById('custName')?.value || '').trim()) {
            kids.push(el('button', { type: 'button', class: 'agb-soft', onclick: () => setNoName(app) }, [icon('user-x'), el('span', { text: 'Customer name not known? Make the bill in the agent\'s name' })]));
        }

        // New Bill does not ask "Who pays us?" (owner, 8 Dec 2026): the customer pays us, or, for a bill in
        // the agent's name, the agent pays the bill less his commission. A saved bill can still change it.
        // A saved bill opened to edit keeps its own choice (and shows it).
        const fresh = isNewBill(app);
        const wantMode = b.noName ? 'agentNet' : 'customer';
        if (fresh && b.mode !== wantMode) setBooking(app, { ...b, mode: wantMode });
        const ed = bookingEditor(app, {
            get: () => booking(app),
            set: (patch, redraw) => { setBooking(app, { ...booking(app), ...patch }); if (redraw) renderCard(app); },
            bill: () => liveBill(app),
            total: () => Math.round(Number(liveBill(app).grandTotal) || 0),
            idp: 'agb',
            noNameLock: true,
            askMode: !fresh
        });
        kids.push(...ed.kids);
        cardHost._paint = ed.paint;
    } else {
        cardHost._paint = null;
    }
    cardHost.replaceChildren(...kids);
    paintIcons();
}

/** Numbers only (depth / casing typed): cheaper than a full redraw while typing. */
function refreshCardNumbers(app) {
    if (!cardHost || cardHost.hidden || !booking(app)) return;
    cardHost._paint?.();
}

/* ------------------------------------------------------------------ saved bill: agent row */

function savedBillAgentRow(app, item) {
    const fmt = (n) => app.formatINR(n);
    const a = item.agent;
    const isInvoice = (item.snapshot?.docType || 'QUOTATION') === 'INVOICE';
    const sub = a
        ? [a.mode === 'customer' ? `Commission ${fmt(a.commission)} · customer pays us` : a.mode === 'agentNet' ? `He keeps ${fmt(a.commission)} · pays us the rest` : 'He pays us the full bill', a.note].filter(Boolean).join(' · ')
        : (isInvoice ? 'Direct bill. Tap to link an agent.' : 'Tap to link an agent.');
    return el('button', { type: 'button', class: 'sbv-work ag-sbv', id: 'bdmAgentRow', onclick: () => openLinkSheet(app, item.id) }, [
        el('span', { class: 'sbv-work-ico', 'aria-hidden': 'true' }, [icon('handshake')]),
        el('span', { class: 'sbv-work-txt' }, [el('strong', { text: a ? `Agent · ${a.name}` : 'Agent' }), el('small', { text: sub })]),
        el('span', { class: 'sbv-work-go', text: a ? 'Change' : 'Link' })
    ]);
}

/** Link / change / remove the agent of a saved bill. Amounts, rates and payments stay as they are. */
export function openLinkSheet(app, billId) {
    const item = (app.history || []).find((h) => h.id === billId);
    if (!item) return;
    const fmt = (n) => app.formatINR(n);
    const start = item.agent ? { agentId: item.agent.id, agentName: item.agent.name, agentPhone: item.agent.phone, mode: item.agent.mode, rule: item.agent.rule, note: item.agent.note || '', noName: Boolean(item.agent.noName) } : null;
    let b = start ? { ...start } : null;
    const sh = openSheet({ title: item.agent ? 'Agent of this bill' : 'Link this bill to an agent', sub: `#${item.billNo} · ${item.custName || ''}`, ic: 'handshake' });
    const total = Math.round(Number(item.snapshot?.grandTotal) || 0);
    const draw = () => {
        const kids = [];
        if (!b) {
            kids.push(el('p', { class: 'ag-muted', text: 'Pick the agent who brought this bore. The bill amount, rates and payments stay exactly the same.' }));
            kids.push(el('div', { class: 'ag-actions' }, [btn('Choose agent', { kind: 'pri', ic: 'handshake', cls: 'ag-wide', onclick: () => openAgentPicker(app, (a) => { b = { agentId: a.id, agentName: a.name, agentPhone: a.phone || '', mode: 'customer', rule: cleanRule(a.rule), note: '' }; draw(); }) })]));
        } else {
            const rule = cleanRule(b.rule);
            kids.push(el('div', { class: 'agb-agent' }, [
                avatar(b.agentName, 'ag-av'),
                el('span', { class: 'ag-row-main' }, [el('strong', { text: b.agentName }), el('small', { text: ruleText(rule, fmt) })]),
                el('button', { type: 'button', class: 'agb-link', onclick: () => openAgentPicker(app, (a) => { b = { ...b, agentId: a.id, agentName: a.name, agentPhone: a.phone || '', rule: cleanRule(a.rule) }; draw(); }) }, [el('span', { text: 'Change' })])
            ]));
            const ed = bookingEditor(app, {
                get: () => b,
                set: (patch, redraw) => { b = { ...b, ...patch }; if (redraw) draw(); },
                bill: () => item.snapshot,
                total: () => total,
                idp: 'agl'
            });
            kids.push(...ed.kids);
            kids.push(el('p', { class: 'ag-muted', text: 'Bill amount, rates and payments already taken stay exactly the same.' }));
            kids.push(el('div', { class: 'ag-actions' }, [
                btn(start ? 'Save' : 'Link agent', { kind: 'pri', ic: 'check', cls: 'ag-wide', onclick: () => { saveLink(app, item.id, b); sh.close(); } }),
                start ? btn('Remove agent', { kind: 'danger', onclick: () => { saveLink(app, item.id, null); sh.close(); } }) : null
            ]));
        }
        sh.body.replaceChildren(...kids);
        paintIcons();
    };
    draw();
}

function saveLink(app, billId, b) {
    const idx = (app.history || []).findIndex((h) => h.id === billId);
    if (idx < 0) return;
    const old = app.history[idx];
    const item = { ...old, payments: Array.isArray(old.payments) ? old.payments.map((p) => ({ ...p })) : [], updatedAt: new Date().toISOString() };
    if (Array.isArray(old.removedPaymentIds)) item.removedPaymentIds = [...old.removedPaymentIds];
    const agent = bookingForBill(b, item.snapshot);
    if (agent) item.agent = agent;
    else delete item.agent;
    item.snapshot = { ...item.snapshot };
    applyAgentPayment(app, item);
    app.syncBillPaymentSnapshot(item);
    app.history[idx] = item;
    app.saveToStorage(STORAGE_KEYS.history, app.history, []);
    if (app.loadedHistoryBillId === billId) setBooking(app, bookingFromBill(item));
    app.renderHistoryList?.();
    app.renderCustomerDirectory?.();
    try { window.dispatchEvent(new CustomEvent('drillrig:agents-changed')); } catch { /* ignore */ }
    if (app.activeDetailBillId === billId) app.openBillDetailModal(billId);
    app.showToast(agent ? `🤝 Bill #${item.billNo} linked to ${agent.name}` : `Agent removed from bill #${item.billNo}`);
}

const bookingFromBill = (item) => (item?.agent ? {
    agentId: item.agent.id, agentName: item.agent.name, agentPhone: item.agent.phone || '', mode: item.agent.mode,
    rule: cleanRule(item.agent.rule), note: item.agent.note || '', noName: Boolean(item.agent.noName)
} : null);

/* ------------------------------------------------------------------ start */

export function initAgents(app) {
    if (!FEATURES.agents) return;
    // New Bill: the booking card BEFORE the customer card: Direct or agent is chosen first
    // (owner's pick "A", 7 Dec 2026).
    const custCard = document.getElementById('customerCard');
    if (custCard && !cardHost) {
        cardHost = el('div', { class: 'ui-card agb-card', id: 'agentBookingCard' });
        custCard.before(cardHost);
    }

    // A booking that points at a removed or unknown state is dropped quietly.
    const wrap = (name, after, before) => {
        const orig = app[name]?.bind(app);
        if (!orig) return;
        app[name] = (...args) => {
            try { before?.(...args); } catch (e) { console.warn('[agents]', e); }
            const r = orig(...args);
            try { after?.(r, ...args); } catch (e) { console.warn('[agents]', e); }
            return r;
        };
    };
    // A fresh bill: put back the rate card the agent's card replaced, then forget the booking.
    wrap('exitSavedBillMode', (r, resetInputs = true) => {
        if (resetInputs !== false) { if (app.state) delete app.state.agentBooking; renderCard(app); }
    }, (resetInputs = true) => {
        const b = booking(app);
        if (resetInputs !== false && b?.prevProfileId && !app.loadedHistoryBillId && (app.rateProfiles || []).some((p) => p.id === b.prevProfileId)) {
            app.activeRateProfileId = b.prevProfileId;
        }
    });
    // A saved bill opened on the form: its own agent (or none).
    wrap('loadBillFromHistory', (r, id) => {
        const item = (app.history || []).find((h) => h.id === id);
        if (app.state) {
            const b = bookingFromBill(item);
            if (b) app.state.agentBooking = b; else delete app.state.agentBooking;
        }
        renderCard(app);
    });
    // A real customer picked: the bill is no longer "in the agent's name".
    wrap('selectCustomerIntoBill', (r, cust) => {
        const b = booking(app);
        if (b?.noName && cust?.name && cust.name !== noNameCustomer(b.agentName)) setBooking(app, { ...b, noName: false });
        renderCard(app);
    });
    wrap('calculateAndRender', () => refreshCardNumbers(app));
    // Saved bill pop-up: an "Agent" row under the status card.
    wrap('openBillDetailModal', (r, billId) => {
        if (!agentsAllowed()) return;
        const item = (app.history || []).find((h) => h.id === billId);
        const status = document.querySelector('#bdmBodyContent .sbv-status');
        if (!item || !status) return;
        document.getElementById('bdmAgentRow')?.remove();
        status.after(savedBillAgentRow(app, item));
        paintIcons();
    });

    /** Agent page → "New bill from him": a clean bill with him chosen; then pick the customer. */
    app.startAgentBill = (agentId) => {
        const a = findAgent(agentId);
        if (!a) return;
        app.startNewBill({ fresh: true, quiet: true });
        useAgent(app, a);
        document.getElementById('quickCustSearchInput')?.focus();
    };
    app.openAgentAccount = (id) => openAgentAccount(app, id);

    initAgentsList(app);
    onAccessChange(() => renderCard(app));
    window.addEventListener('drillrig:agents-changed', () => renderCard(app));
    renderCard(app);
}
