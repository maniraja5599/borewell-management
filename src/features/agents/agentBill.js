// Agents on bills: the "Booking: Direct / Through agent" card on New Bill, the agent picker, the
// agent row on a saved bill (link / change / remove) and the save hook (HistoryMixin calls
// applyAgentBooking before a bill's payment totals are worked out).
// The booking being typed lives in app.state.agentBooking (saved with the bill being typed):
//   { agentId, agentName, agentPhone, mode, owed, rule, note, noName, prevProfileId, autoDiscount }
import { el, btn, field, input, openSheet, avatar } from '../../ui/sheet.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { STORAGE_KEYS } from '../../data/storage.js';
import { FEATURES } from '../../config/features.js';
import { can, onAccessChange } from '../../cloud/access.js';
import { commissionFor, cleanRule, ruleText, bookingForBill, syncAgentPayment, noNameCustomer, lastBooking, agentOrder, itemKey, AGENT_PAY_ID, MODES } from './agentMath.js';
import { normalizeExtraItems } from '../../core/slabEngine.js';
import { showMobile } from '../../core/phone.js';
import { isAgent } from '../hire/hireStore.js';
import { getAgents, findAgent, agentsAllowed, bindAgentStore } from './agentStore.js';
import { openAgentForm, initAgentsList, openAgentAccount } from './agentsUI.js';

// "Who pays us?" (owner's pick A, 8 Dec 2026): Customer / Agent; under Agent, Full bill (we give his
// commission separately) or Bill − commission (he keeps it). New bills start on Agent · Full bill,
// or on what this agent had on his last bill.
const AGENT_WAYS = {
    agentFull: [(t, fmt) => `Full bill ${fmt(t)}`, (c, n, fmt) => (c > 0 ? `We give his commission ${fmt(c)} separately (You gave ₹)` : 'No commission on this bill')],
    agentNet: [(t, fmt, c) => `Bill − commission ${fmt(Math.max(0, t - c))}`, (c, n, fmt) => `${n} keeps ${fmt(c)}, gives us the rest`]
};
const DEFAULT_MODE = { mode: 'agentFull', owed: true };
/** An older "full bill" bill: his share came from the customer, no commission from us. */
const oldFull = (b) => b?.mode === 'agentFull' && b.owed !== true;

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
function useAgent(app, agent, { quiet = false } = {}) {
    const prev = booking(app);
    const b = {
        agentId: agent.id,
        agentName: agent.name,
        agentPhone: agent.phone || '',
        mode: prev?.mode && MODES.includes(prev.mode) ? prev.mode : DEFAULT_MODE.mode,
        owed: prev ? prev.owed === true : DEFAULT_MODE.owed,
        // Same agent picked again: keep this bill's commission (it went to his card's, often none).
        rule: prev && String(prev.agentId) === String(agent.id) ? cleanRule(prev.rule) : cleanRule(agent.rule),
        note: prev?.note || '',
        noName: Boolean(prev?.noName),
        prevProfileId: prev?.prevProfileId || null,
        autoDiscount: prev?.autoDiscount || 0
    };
    const said = [];
    if (isNewBill(app)) {
        // His last bill's choice and commission come back (per ft + extra, or fixed); else Agent · Full bill.
        const last = lastBooking(agent.id, app.history || []);
        // v2.51.0 (owner, 11 Dec 2026): agents found the choices confusing, so a new agent booking is
        // always "Agent pays us the full bill, we give his commission separately". Only his commission comes back.
        // v2.52 (owner): commission starts on None; his last rates wait under Per ft.
        b.rule = cleanRule({ ...(last ? last.rule : cleanRule(agent.rule)), type: 'none' });
        b.mode = DEFAULT_MODE.mode; b.owed = DEFAULT_MODE.owed;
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
    // No customer yet: the bill goes in the agent's name (a customer can be added any time).
    if (isNewBill(app) && !String(document.getElementById('custName')?.value || '').trim()) setNoName(app);
    app.calculateAndRender?.();
    renderCard(app);
    if (!quiet) app.showToast(`🤝 ${agent.name}${said.length ? ` · ${said.join(' · ')} applied` : ' · agent added to this bill'}`);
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
    app.syncCardToSize?.(); // the size may have changed while his card was on
    app.calculateAndRender?.();
    renderCard(app);
    if (!quiet) app.showToast('Direct bill (no agent)');
}

/** Customer's name not known: the bill is made out to "<agent>'s customer". */
function setNoName(app) {
    const b = booking(app);
    if (!b) return;
    // The site: what is typed, else the agent's place (can be changed; not needed to save).
    const place = document.getElementById('custLocation')?.value || findAgent(b.agentId)?.place || '';
    app.selectCustomerIntoBill({ name: noNameCustomer(b.agentName), phone: '' }, place);
    const keep = document.getElementById('autoSaveCustCheckbox');
    if (keep) keep.checked = false; // never put "X's customer" in the customer book
    setBooking(app, { ...b, noName: true, ...(b.mode === 'customer' ? DEFAULT_MODE : {}) });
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

let openPicker = null;
export function openAgentPicker(app, onPick, { title = 'Booked by which agent?' } = {}) {
    const fmt = (n) => app.formatINR(n);
    // Only one picker at a time: a second tap used to stack another one, left open after a pick.
    openPicker?.close();
    const sh = openSheet({ title, sub: 'Pick the agent / broker, or add a new one', ic: 'handshake', onClose: () => { if (openPicker === sh) openPicker = null; } });
    openPicker = sh;
    let picked = false;
    const pick = (a) => { if (picked) return; picked = true; sh.close(); onPick(a); };
    const search = input('agPickSearch', { type: 'search', placeholder: 'Search name, mobile or place', 'aria-label': 'Search agents' });
    const list = el('div', { class: 'ag-pick-list' });
    const paint = () => {
        const q = search.value.trim().toLowerCase();
        const hit = (a) => !q || [a.name, a.phone, a.place].some((v) => String(v || '').toLowerCase().includes(q));
        // Recent agents first, then the ones with most bills (owner, 11 Dec 2026).
        const { recent, rest } = agentOrder(getAgents(), app.history || []);
        const row = (a) => el('button', { type: 'button', class: 'ag-row', onclick: () => pick(a) }, [
            avatar(a.name, 'ag-av'),
            el('span', { class: 'ag-row-main' }, [el('strong', { text: a.name }), el('small', { text: [a.place, a.phone, ruleText(a.rule, fmt)].filter(Boolean).join(' · ') })]),
            el('span', { class: 'ag-chev', 'aria-hidden': 'true' }, [icon('chevron-right')])
        ]);
        const r1 = recent.filter(hit);
        const r2 = rest.filter(hit);
        const agents = [...r1, ...r2];
        const head = (t) => el('div', { class: 'agb-sub ag-pick-head', text: t });
        list.replaceChildren(...(r1.length && r2.length && !q
            ? [head('Recent'), ...r1.map(row), head('All agents'), ...r2.map(row)]
            : agents.map(row)));
        if (!agents.length) list.replaceChildren(el('p', { class: 'ag-muted', text: getAgents().length ? 'No agent matches. Add him below.' : 'No agents yet. Add the first one below.' }));
        paintIcons();
    };
    search.addEventListener('input', paint);
    sh.body.append(...[
        getAgents().length > 3 ? el('div', { class: 'ag-search' }, [icon('search'), search]) : null,
        list,
        el('div', { class: 'ag-actions' }, [btn('Add new agent', { kind: 'pri', ic: 'user-plus', cls: 'ag-wide', onclick: () => { picked = true; sh.close(); openAgentForm(app, null, (a) => onPick(a), { forBill: true }); } })])
    ].filter(Boolean));
    paint();
    if (getAgents().length > 8) setTimeout(() => search.focus(), 80);
}

/* ------------------------------------------------------------------ commission + "who pays" editor */

/**
 * The commission box and the three "Who pays us?" choices, shared by New Bill and the saved-bill
 * sheet. get() → current booking; set(patch, redraw) saves it; bill() → the bill's figures.
 * Number boxes update the amounts in place (no redraw under the finger).
 */
function bookingEditor(app, { get, set, bill, total, idp, noNameLock = false, askMode = true, split = false, pending = null }) {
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
        const c = oldFull(cur) ? 0 : com.amount;
        const pvc7Drill = bill()?.pvc7Mode === 'drill' && r.casing7 > 0;
        parts.replaceChildren(...(r.type === 'perft' ? [
            ...com.parts.filter((p) => p.amount > 0 || p.key === 'drill').map((p) => el('div', { class: 'agb-part' }, [el('span', { text: p.key === 'extra' ? p.label : p.item ? (p.ft > 0 ? `${p.label} ${fmt(p.rate)} × ${p.ft} ${p.unit}` : p.label) : `${p.label} ${fmt(p.rate)} × ${p.ft} ft` }), el('strong', { text: fmt(p.amount) })])),
            pvc7Drill ? el('small', { class: 'ag-muted', text: '7" is "drilling only" on this bill: no 7" commission.' }) : null,
            !com.parts.length ? el('small', { class: 'ag-muted', text: 'Type ₹ per ft above (e.g. 5 for drilling).' }) : null
        ].filter(Boolean) : []));
        totalEl.textContent = fmt(c);
        const t = total();
        if (subs.customerSub) subs.customerSub.textContent = cur.mode === 'customer' ? (c > 0 ? `We give ${cur.agentName} ${fmt(c)} (or cut from his advance)` : 'No commission on this bill') : '';
        for (const m of Object.keys(AGENT_WAYS)) {
            if (subs[m]) subs[m].textContent = AGENT_WAYS[m][0](t, fmt, com.amount);
            if (subs[`${m}Sub`]) subs[`${m}Sub`].textContent = AGENT_WAYS[m][1](m === 'agentFull' && oldFull(cur) ? 0 : com.amount, cur.agentName, fmt);
        }
        if (pending?.() && subs.agentFullSub) subs.agentFullSub.textContent = 'Commission shows after you type depth / pipes';
    };
    const kids = [];
    // Who pays us? first: Customer / Agent, then (Agent) Full bill or Bill − commission.
    if (askMode && b.mode === 'agentFull' && b.owed === true) {
        // The only way now (v2.51.0): he pays us the full bill, we give his commission separately.
        subs.agentFull = el('strong');
        subs.agentFullSub = el('small');
        kids.push(el('div', { class: 'agb-sub', text: `${b.agentName} pays us` }));
        kids.push(el('div', { class: 'agb-mode-txt agb-only' }, [subs.agentFull, subs.agentFullSub]));
        if (!split) kids.push(el('div', { class: 'agb-sub', text: 'Commission' }));
    } else if (askMode) {
        // An older saved bill (Customer pays / Bill − commission / old full bill) keeps its choices.
        const custLocked = noNameLock && b.noName;
        kids.push(el('div', { class: 'agb-sub', text: 'Who pays us?' }));
        kids.push(el('div', { class: 'tt-seg agb-who', role: 'radiogroup', 'aria-label': 'Who pays us?' }, [['customer', 'Customer'], ['agent', 'Agent']].map(([k, t]) => {
            const r = el('input', { type: 'radio', name: `${idp}Who`, value: k, checked: (k === 'customer') === (b.mode === 'customer'), disabled: k === 'customer' && custLocked });
            r.addEventListener('change', () => set(k === 'customer' ? { mode: 'customer', owed: false } : { ...DEFAULT_MODE }, true));
            return el('label', { class: k === 'customer' && custLocked ? 'is-off' : '' }, [r, el('span', { text: t })]);
        })));
        if (b.mode === 'customer') {
            subs.customerSub = el('small', { class: 'ag-muted agb-who-sub' });
            kids.push(subs.customerSub);
        } else {
            kids.push(el('div', { class: 'agb-sub', text: `${b.agentName} pays` }));
            kids.push(el('div', { class: 'agb-modes', role: 'radiogroup', 'aria-label': 'Agent pays' }, Object.keys(AGENT_WAYS).map((m) => {
                const r = el('input', { type: 'radio', name: `${idp}Mode`, value: m, checked: b.mode === m });
                r.addEventListener('change', () => set(m === 'agentFull' ? { mode: m, owed: true } : { mode: m, owed: false }, true));
                subs[m] = el('strong');
                subs[`${m}Sub`] = el('small');
                return el('label', { class: 'agb-mode' }, [r, el('span', { class: 'agb-mode-txt' }, [subs[m], subs[`${m}Sub`]])]);
            })));
        }
        if (custLocked && b.mode !== 'customer') kids.push(el('small', { class: 'ag-muted', text: 'Customer pays: add the customer\'s name first.' }));
        kids.push(el('div', { class: 'agb-sub', text: 'Commission' }));
    }
    if (oldFull(b)) {
        kids.push(el('div', { class: 'agb-box' }, [el('p', { class: 'ag-muted', text: `Older bill: no commission from us (${b.agentName} took his share from the customer). Pick Full bill again to add his commission.` })]));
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
            ]));
            // Other items on this bill: his ₹ for each (per ft / nos when it has a qty, else once).
            const its = normalizeExtraItems(bill()?.extraItems);
            if (its.length) {
                box.append(el('div', { class: 'agb-sub', text: 'Other items' }));
                box.append(el('div', { class: 'ag-rule-grid' }, its.map((it, n) => {
                    const k = itemKey(it.name);
                    const i = input(`${idp}It${n}`, { value: cleanRule(get().rule).items?.[k] ? String(cleanRule(get().rule).items[k]) : '', placeholder: 'e.g. 100', inputmode: 'decimal', class: 'tt-input ag-num' });
                    i.addEventListener('input', () => { const cur = cleanRule(get().rule); set({ rule: cleanRule({ ...cur, items: { ...(cur.items || {}), [k]: i.value } }) }, false); paint(); });
                    return field(`${idp}It${n}`, it.qty > 0 ? `${it.name} ₹/${it.unit}` : `${it.name} ₹`, i);
                })));
            }
            box.append(parts);
        } else if (rule.type === 'fixed') {
            box.append(field(`${idp}Fixed`, '₹ for this bore', numIn('Fixed', 'fixed', 'e.g. 3000')));
        } else {
            box.append(el('p', { class: 'ag-muted', text: 'No commission on this bill.' }));
        }
        box.append(el('div', { class: 'agb-total' }, [el('span', { text: 'Commission' }), totalEl]));
        kids.push(box);
    }
    const note = el('textarea', { id: `${idp}Note`, class: 'tt-input ag-note', rows: '2', maxlength: '300', placeholder: 'Only for you — e.g. Agent took ₹2,000 extra from customer · gave ₹1,000 discount' });
    note.value = b.note || '';
    note.addEventListener('input', () => set({ note: note.value }, false));
    if (split) {
        // New Bill: the commission is its own card under Other items (v2.52); its box starts at the
        // first kid after the "pays us" line.
        const at = kids.findIndex((k) => k.classList?.contains('agb-box'));
        const comm = at >= 0 ? kids.splice(at) : [];
        comm.push(field(`${idp}Note`, 'Agent note', note));
        paint();
        return { kids, comm, paint };
    }
    kids.push(field(`${idp}Note`, 'Agent note', note));
    paint();
    return { kids, paint };
}

/* ------------------------------------------------------------------ New Bill card */

let cardHost = null;

function renderCard(app) {
    if (!cardHost) return;
    // An agent's own app: the bores are his, so "who booked this bore?" is asked only if he added brokers.
    const allowed = agentsAllowed() && (!isAgent(app) || Boolean(booking(app)) || getAgents().length > 0);
    cardHost.hidden = !allowed;
    if (!allowed) return;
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
            el('span', { class: 'ag-row-main' }, [el('strong', { text: b.agentName }), el('small', { text: ag ? [ag.place, showMobile(ag.phone)].filter(Boolean).join(' · ') || 'Agent' : 'Agent (removed from list)' })]),
            el('button', { type: 'button', class: 'agb-link', onclick: () => openAgentPicker(app, (a) => useAgent(app, a)) }, [el('span', { text: 'Change' })])
        ]));
        if (ag?.note) kids.push(el('div', { class: 'ag-note-box' }, [icon('sticky-note'), el('span', { text: ag.note })]));

        // Customer not known → bill in the agent's name
        if (b.noName) {
            kids.push(el('div', { class: 'agb-info' }, [
                // No "I know the customer" button (owner, 11 Dec 2026): picking a customer below, now
                // or later with Edit bill, puts the bill in the customer's name.
                el('span', { text: `Bill is made out to "${noNameCustomer(b.agentName)}". Its balance is on ${b.agentName}'s account. Know the customer? Pick him in the Customer box below, now or later with Edit bill.` })
            ]));
        } else if (!String(document.getElementById('custName')?.value || '').trim()) {
            kids.push(el('button', { type: 'button', class: 'agb-soft', onclick: () => setNoName(app) }, [icon('user-x'), el('span', { text: 'Customer name not known? Make the bill in the agent\'s name' })]));
        }

        const ed = bookingEditor(app, {
            get: () => booking(app),
            set: (patch, redraw) => { setBooking(app, { ...booking(app), ...patch }); if (redraw) renderCard(app); },
            bill: () => liveBill(app),
            total: () => Math.round(Number(liveBill(app).grandTotal) || 0),
            idp: 'agb',
            noNameLock: true,
            split: true,
            pending: () => !billTyped(app)
        });
        kids.push(...ed.kids);
        cardHost._paint = ed.paint;
        // Commission card: only once depth / pipes / items are typed (owner, 11 Dec 2026).
        const typed = billTyped(app);
        if (commHost) {
            commHost.hidden = !typed || !ed.comm.length;
            commHost.replaceChildren(...(typed ? [
                el('div', { class: 'agb-head' }, [el('span', { class: 'agb-title' }, [icon('indian-rupee'), el('span', { text: 'Agent commission' })]), el('small', { class: 'agb-hint', text: "Not on customer's bill" })]),
                ...ed.comm
            ] : []));
        }
        cardHost._sig = commSig(app);
    } else {
        cardHost._paint = null;
        cardHost._sig = '';
        if (commHost) { commHost.hidden = true; commHost.replaceChildren(); }
    }
    cardHost.replaceChildren(...kids);
    paintIcons();
}

/** Numbers only (depth / casing typed): cheaper than a full redraw while typing. A full redraw only
 * when the commission card appears / goes, or the bill's other items change. */
function refreshCardNumbers(app) {
    if (!cardHost || cardHost.hidden || !booking(app)) return;
    if (commSig(app) !== cardHost._sig) { renderCard(app); return; }
    cardHost._paint?.();
}

let commHost = null;
/** Depth, a casing pipe or another item typed on the bill. */
function billTyped(app) {
    const b = liveBill(app);
    return Number(b.totalDepth) > 0 || Number(b.pvc7Length) > 0 || Number(b.pvc10Length) > 0 || normalizeExtraItems(b.extraItems).length > 0;
}
const commSig = (app) => `${billTyped(app)}|${normalizeExtraItems(liveBill(app).extraItems).map((it) => `${itemKey(it.name)}:${it.qty > 0}`).join(',')}`;

/* ------------------------------------------------------------------ saved bill: agent row */

function savedBillAgentRow(app, item) {
    const fmt = (n) => app.formatINR(n);
    const a = item.agent;
    const isInvoice = (item.snapshot?.docType || 'QUOTATION') === 'INVOICE';
    const sub = a
        ? [a.mode === 'customer' ? `Commission ${fmt(a.commission)} · customer pays us` : a.mode === 'agentNet' ? `He keeps ${fmt(a.commission)} · pays us the rest` : a.commission > 0 ? `He pays us the full bill · we give ${fmt(a.commission)}` : 'He pays us the full bill', a.note].filter(Boolean).join(' · ')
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
    const start = item.agent ? { agentId: item.agent.id, agentName: item.agent.name, agentPhone: item.agent.phone, mode: item.agent.mode, owed: item.agent.owed === true, rule: item.agent.rule, note: item.agent.note || '', noName: Boolean(item.agent.noName) } : null;
    let b = start ? { ...start } : null;
    const sh = openSheet({ title: item.agent ? 'Agent of this bill' : 'Link this bill to an agent', sub: `#${item.billNo} · ${item.custName || ''}`, ic: 'handshake' });
    const total = Math.round(Number(item.snapshot?.grandTotal) || 0);
    const draw = () => {
        const kids = [];
        if (!b) {
            kids.push(el('p', { class: 'ag-muted', text: 'Pick the agent who brought this bore. The bill amount, rates and payments stay exactly the same.' }));
            kids.push(el('div', { class: 'ag-actions' }, [btn('Choose agent', { kind: 'pri', ic: 'handshake', cls: 'ag-wide', onclick: () => openAgentPicker(app, (a) => { const last = lastBooking(a.id, app.history || []); b = { agentId: a.id, agentName: a.name, agentPhone: a.phone || '', ...DEFAULT_MODE, rule: last ? last.rule : cleanRule(a.rule), note: '' }; draw(); }) })]));
        } else {
            const rule = cleanRule(b.rule);
            kids.push(el('div', { class: 'agb-agent' }, [
                avatar(b.agentName, 'ag-av'),
                el('span', { class: 'ag-row-main' }, [el('strong', { text: b.agentName }), el('small', { text: ruleText(rule, fmt) })]),
                el('button', { type: 'button', class: 'agb-link', onclick: () => openAgentPicker(app, (a) => {
                    // Same agent picked again: keep this bill's commission. Another agent: his last bill's commission, else his card.
                    const same = String(a.id) === String(b.agentId);
                    const last = same ? null : lastBooking(a.id, app.history || []);
                    b = { ...b, agentId: a.id, agentName: a.name, agentPhone: a.phone || '', rule: same ? b.rule : (last ? last.rule : cleanRule(a.rule)) };
                    draw();
                }) }, [el('span', { text: 'Change' })])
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
    agentId: item.agent.id, agentName: item.agent.name, agentPhone: item.agent.phone || '', mode: item.agent.mode, owed: item.agent.owed === true,
    rule: cleanRule(item.agent.rule), note: item.agent.note || '', noName: Boolean(item.agent.noName)
} : null);

/* ------------------------------------------------------------------ start */

export function initAgents(app) {
    if (!FEATURES.agents) return;
    bindAgentStore(app);
    // New Bill: the booking card BEFORE the customer card: Direct or agent is chosen first
    // (owner's pick "A", 7 Dec 2026).
    const custCard = document.getElementById('customerCard');
    if (custCard && !cardHost) {
        cardHost = el('div', { class: 'ui-card agb-card', id: 'agentBookingCard' });
        custCard.before(cardHost);
    }
    const casing = document.getElementById('progCasingSection');
    if (casing && !commHost) {
        commHost = el('div', { class: 'ui-card agb-card agb-comm-card', id: 'agentCommissionCard', hidden: true });
        casing.after(commHost);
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
        if (isAgent(app) && !getAgents().length) return;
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
    app.useBillAgent = (agent, o) => useAgent(app, agent, o); // a booking made through an agent (bookings/bookingBill.js)
    app.openAgentAccount = (id) => openAgentAccount(app, id);

    initAgentsList(app);
    onAccessChange(() => renderCard(app));
    window.addEventListener('drillrig:agents-changed', () => renderCard(app));
    window.addEventListener('drillrig:work-as', () => renderCard(app));
    renderCard(app);
}
