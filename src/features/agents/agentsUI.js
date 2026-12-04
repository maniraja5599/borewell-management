// Agents screens: the list (Customers tab → Agents), an agent's account, the add / edit form and
// "Pay commission" / "Give advance". Plain DOM (ui/sheet.js); styles in styles/agents.css.
import { el, btn, field, input, openSheet, label, avatar } from '../../ui/sheet.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { agentLedger, agentsTotals, ruleText, cleanRule, agentStatement } from './agentMath.js';
import { getAgents, findAgent, saveAgent, removeAgent, addAgentPayment, removeAgentPayment, agentsAllowed } from './agentStore.js';
import { isOwnerOrLocal, onAccessChange } from '../../cloud/access.js';
import { indianMobile, MOBILE_HELP } from '../../core/phone.js';

const today = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const fmtDate = (ymd) => {
    if (!/^\d{4}-\d{2}-\d{2}/.test(ymd || '')) return '';
    return new Date(`${ymd.slice(0, 10)}T00:00:00`).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
};
const digits = (v) => String(v || '').replace(/[^0-9]/g, '');
const fmtPhone = (p) => {
    const d = digits(p).replace(/^91(?=\d{10}$)/, '');
    return d.length === 10 ? `${d.slice(0, 5)} ${d.slice(5)}` : String(p || '');
};
const MODE_TEXT = { customer: 'Customer pays us', agentNet: 'Agent pays · bill − commission', agentFull: 'Agent pays · full bill' };

/* ------------------------------------------------------------------ add / edit an agent */

/** The agent form. onSaved(agent) after a save. */
export function openAgentForm(app, agent = null, onSaved = null) {
    const fmt = (n) => app.formatINR(n);
    const a = agent || {};
    const rule = cleanRule(a.rule || { type: 'perft' });
    const sh = openSheet({ title: agent ? `Edit ${a.name}` : 'New agent', sub: 'Agent / broker who brings you bores', ic: 'handshake' });
    const uid = Math.random().toString(36).slice(2, 7);
    const nameIn = input(`agName${uid}`, { value: a.name || '', placeholder: 'e.g. Selvaraj', maxlength: 80, enterkeyhint: 'next' });
    const phoneIn = input(`agPhone${uid}`, { type: 'tel', value: a.phone ? fmtPhone(a.phone) : '', placeholder: 'e.g. 94431 50290', inputmode: 'numeric', autocomplete: 'off', maxlength: 16 });
    // Same mobile rule as everywhere: 10 digits starting 6–9 (+91 / 0 in front is fine). Shown as he types.
    const phoneHint = el('small', { class: 'ag-phone-hint', 'aria-live': 'polite' });
    const checkPhone = (final = false) => {
        const raw = phoneIn.value.trim();
        const d = digits(raw);
        const ok = !raw || !!indianMobile(raw);
        // still typing a number that can become right: no red yet (only after leaving the box or Save)
        const typing = !final && ((/^[6-9]/.test(d) && d.length < 10) || (/^0/.test(d) && d.length < 11) || (/^91/.test(d) && d.length < 12));
        const bad = !ok && !typing;
        phoneIn.toggleAttribute('aria-invalid', bad);
        phoneIn.classList.toggle('is-bad', bad);
        phoneHint.textContent = bad ? MOBILE_HELP : (ok && raw ? '✓ Mobile number OK' : '');
        phoneHint.className = `ag-phone-hint${bad ? ' is-bad' : ok && raw ? ' is-ok' : ''}`;
        return ok;
    };
    phoneIn.addEventListener('input', () => checkPhone(false));
    phoneIn.addEventListener('blur', () => checkPhone(true));
    const placeIn = input(`agPlace${uid}`, { value: a.place || '', placeholder: 'e.g. Dharapuram', maxlength: 80 });
    let type = rule.type;
    const num = (id, v, ph) => input(`${id}${uid}`, { value: v ? String(v) : '', placeholder: ph, inputmode: 'decimal', class: 'tt-input ag-num' });
    const drillIn = num('agDrill', rule.drill, 'e.g. 5');
    const c7In = num('agC7', rule.casing7, 'e.g. 20');
    const c10In = num('agC10', rule.casing10, 'e.g. 50');
    const fixedIn = num('agFixed', rule.fixed, 'e.g. 3000');
    const discIn = num('agDisc', a.discount, 'e.g. 1000');
    const noteIn = el('textarea', { id: `agNote${uid}`, class: 'tt-input ag-note', rows: '2', maxlength: '500', placeholder: 'e.g. Takes ₹2,000 extra from customers · we give ₹1,000 discount' });
    noteIn.value = a.note || '';

    const perftBox = el('div', { class: 'ag-rule-grid' }, [
        field(`agDrill${uid}`, 'Drilling ₹/ft', drillIn, 'On total depth'),
        field(`agC7${uid}`, '7" casing ₹/ft', c7In, 'Not on "drilling only"'),
        field(`agC10${uid}`, '10" casing ₹/ft', c10In)
    ]);
    const fixedBox = el('div', {}, [field(`agFixed${uid}`, '₹ for each bore', fixedIn, 'Same amount whatever the depth')]);
    const noneBox = el('p', { class: 'ag-muted', text: 'No commission. You can still put a commission on one bill.' });
    const showType = () => { perftBox.hidden = type !== 'perft'; fixedBox.hidden = type !== 'fixed'; noneBox.hidden = type !== 'none'; };
    const typeSeg = el('div', { class: 'tt-seg ag-seg3', role: 'radiogroup', 'aria-label': 'Usual commission' }, [['perft', 'Per ft'], ['fixed', 'Fixed'], ['none', 'None']].map(([k, t]) => {
        const r = el('input', { type: 'radio', name: `agType${uid}`, value: k, checked: k === type });
        r.addEventListener('change', () => { type = k; showType(); });
        return el('label', {}, [r, el('span', { text: t })]);
    }));
    showType();

    // Rate card for his bores (owner liked this): new bills for him start on it.
    const cards = Array.isArray(app.rateProfiles) ? app.rateProfiles : [];
    const cardSel = el('select', { id: `agCard${uid}`, class: 'tt-input' }, [
        el('option', { value: '', text: 'Same as other bills' }),
        ...cards.map((p) => el('option', { value: p.id, text: p.name || 'Rate card', selected: p.id === a.rateProfileId }))
    ]);

    const save = () => {
        const name = nameIn.value.trim();
        if (!name) { sh.say('Type the agent\'s name.'); nameIn.focus(); return; }
        if (!checkPhone(true)) { sh.say(MOBILE_HELP); phoneIn.focus(); return; }
        const ph = indianMobile(phoneIn.value);
        const dup = getAgents().find((x) => x.id !== a.id && x.name.trim().toLowerCase() === name.toLowerCase());
        if (dup) { sh.say(`"${dup.name}" is already in your agents.`); return; }
        const saved = saveAgent({
            id: a.id, name, phone: ph ? `+91${ph}` : '', place: placeIn.value, note: noteIn.value,
            rule: { type, drill: drillIn.value, casing7: c7In.value, casing10: c10In.value, fixed: fixedIn.value },
            discount: discIn.value, rateProfileId: cardSel.value
        });
        sh.close();
        app.showToast(agent ? `✅ ${saved.name} updated` : `✅ Agent ${saved.name} added`);
        onSaved?.(saved);
    };

    sh.body.append(
        el('div', { class: 'tt-card' }, [
            field(`agName${uid}`, 'Name', nameIn),
            el('div', { class: 'ag-two' }, [el('div', { class: 'ag-phone-field' }, [field(`agPhone${uid}`, 'Mobile', phoneIn), phoneHint]), field(`agPlace${uid}`, 'Place', placeIn)])
        ]),
        label('Usual commission'),
        el('div', { class: 'tt-card' }, [
            typeSeg, perftBox, fixedBox, noneBox,
            el('p', { class: 'ag-muted', text: 'Only for the agent. Your pipe buying price and stock do not change.' })
        ]),
        label('For his customers (optional)'),
        el('div', { class: 'tt-card' }, [
            field(`agDisc${uid}`, 'Usual discount ₹', discIn, 'Filled in the bill\'s Discount; you can change it'),
            field(`agCard${uid}`, 'Rate card', cardSel, 'New bills for him start on this card')
        ]),
        label('Note'),
        el('div', { class: 'tt-card' }, [noteIn]),
        el('div', { class: 'ag-actions' }, [btn(agent ? 'Save' : 'Add agent', { kind: 'pri', ic: 'check', onclick: save, cls: 'ag-wide' })])
    );
    if (!agent) setTimeout(() => nameIn.focus(), 80);
    paintIcons();
    return sh;
}

/* ------------------------------------------------------------------ money to an agent */

function openMoneyForm(app, agentObj, kind, onDone) {
    const fmt = (n) => app.formatINR(n);
    const led = agentLedger(agentObj, app.history || []);
    const isAdv = kind === 'advance';
    const sh = openSheet({
        title: isAdv ? `Advance to ${agentObj.name}` : `Pay ${agentObj.name}`,
        sub: isAdv ? 'Cut from his next commissions' : (led.weOwe > 0 ? `Commission due ${fmt(led.weOwe)}` : 'No commission due now'),
        ic: isAdv ? 'hand-coins' : 'indian-rupee'
    });
    const uid = Math.random().toString(36).slice(2, 7);
    const amt = input(`agAmt${uid}`, { inputmode: 'numeric', placeholder: isAdv ? 'e.g. 5000' : (led.weOwe ? String(led.weOwe) : 'e.g. 3000'), value: !isAdv && led.weOwe ? String(led.weOwe) : '' });
    const date = input(`agDate${uid}`, { type: 'date', value: today() });
    let mode = 'Cash';
    const modes = el('div', { class: 'tt-seg ag-seg3', role: 'radiogroup', 'aria-label': 'Paid by' }, ['Cash', 'UPI', 'Bank'].map((m) => {
        const r = el('input', { type: 'radio', name: `agMode${uid}`, value: m, checked: m === mode });
        r.addEventListener('change', () => { mode = m; });
        return el('label', {}, [r, el('span', { text: m })]);
    }));
    const note = input(`agPayNote${uid}`, { placeholder: isAdv ? 'e.g. Asked for diesel money' : 'e.g. For November bores', maxlength: 200 });
    const save = () => {
        const n = Math.round(Number(digits(amt.value)) || 0);
        if (!n) { sh.say('Type the amount.'); amt.focus(); return; }
        addAgentPayment(agentObj.id, { kind, amount: n, date: date.value || today(), mode, note: note.value });
        sh.close();
        app.showToast(isAdv ? `✅ Advance ${fmt(n)} to ${agentObj.name} — cut from his next commissions` : `✅ Paid ${fmt(n)} to ${agentObj.name}`);
        onDone?.();
    };
    sh.body.append(
        el('div', { class: 'tt-card' }, [
            field(`agAmt${uid}`, 'Amount ₹', amt),
            field(`agDate${uid}`, 'Date', date),
            el('div', { class: 'tt-field' }, [el('span', { class: 'tt-mini', text: 'Paid by' }), modes]),
            field(`agPayNote${uid}`, 'Note (optional)', note)
        ]),
        el('div', { class: 'ag-actions' }, [btn(isAdv ? 'Give advance' : 'Save payment', { kind: 'pri', ic: 'check', onclick: save, cls: 'ag-wide' })])
    );
    setTimeout(() => amt.focus(), 80);
    paintIcons();
}

/* ------------------------------------------------------------------ one agent's account */

export function openAgentAccount(app, agentId) {
    let sh = null;
    const draw = () => {
        const a = findAgent(agentId);
        if (!a) { sh?.close(); return; }
        const fmt = (n) => app.formatINR(n);
        const led = agentLedger(a, app.history || []);
        if (!sh) sh = openSheet({ title: a.name, sub: '', ic: 'handshake', onClose: () => window.removeEventListener('drillrig:agents-changed', onChange) });
        sh.setSub([a.place, a.phone ? fmtPhone(a.phone) : '', ruleText(a.rule, fmt)].filter(Boolean).join(' · '));
        const kids = [];

        kids.push(el('div', { class: 'ag-top-actions' }, [
            btn('New bill from him', { kind: 'pri', ic: 'file-plus-2', cls: 'ag-wide', onclick: () => { sh.close(); app.startAgentBill?.(a.id); } }),
            a.phone ? el('a', { class: 'tt-btn', href: `tel:${a.phone}`, 'aria-label': `Call ${a.name}` }, [icon('phone'), el('span', { text: 'Call' })]) : null,
            btn('Edit', { ic: 'pencil', onclick: () => openAgentForm(app, a, () => draw()) })
        ]));

        // Commission: what we owe him (or the advance he still has)
        const owe = el('div', { class: `ag-box ${led.advance > 0 ? 'is-adv' : led.weOwe > 0 ? 'is-owe' : 'is-zero'}` }, [
            el('div', { class: 'ag-box-main' }, [
                el('span', { class: 'ag-box-lbl', text: led.advance > 0 ? 'Advance with him' : 'Commission · we owe him' }),
                el('strong', { class: 'ag-box-amt', text: fmt(led.advance > 0 ? led.advance : led.weOwe) }),
                el('small', { class: 'ag-box-sub', text: `Earned ${fmt(led.earned)} − paid ${fmt(led.paid)}${led.advanceGiven ? ` − advance ${fmt(led.advanceGiven)}` : ''}${led.advance > 0 ? '. Cut from his next commissions.' : ''}` })
            ]),
            el('div', { class: 'ag-box-btns' }, [
                btn('Pay commission', { kind: 'pri', onclick: () => openMoneyForm(app, a, 'paid', draw) }),
                btn('Give advance', { onclick: () => openMoneyForm(app, a, 'advance', draw) })
            ])
        ]);
        kids.push(owe);

        // Bills he collects: what he still owes us
        if (led.bills.some((r) => r.mode !== 'customer')) {
            kids.push(el('div', { class: `ag-box ${led.heOwes > 0 ? 'is-due' : 'is-zero'}` }, [
                el('div', { class: 'ag-box-main' }, [
                    el('span', { class: 'ag-box-lbl', text: 'Bills he collects · he owes us' }),
                    el('strong', { class: 'ag-box-amt', text: fmt(led.heOwes) }),
                    el('small', { class: 'ag-box-sub', text: led.collectBills.length ? `${led.collectBills.length} bill${led.collectBills.length === 1 ? '' : 's'} not settled. Tap a bill below to add his payment.` : 'All settled.' })
                ])
            ]));
        }

        if (a.note) kids.push(el('div', { class: 'ag-note-box' }, [icon('sticky-note'), el('span', { text: a.note })]));

        kids.push(label('Account', led.lines.length));
        if (!led.lines.length) {
            kids.push(el('div', { class: 'tt-card ag-empty' }, [el('p', { text: 'No bills yet. Tap "New bill from him", or open a saved bill and tap "Agent" to link it.' })]));
        } else {
            kids.push(el('div', { class: 'tt-card ag-lines' }, led.lines.map((ln) => (ln.kind === 'bill' ? billRow(app, ln, sh, fmt) : moneyRow(app, a, ln, fmt)))));
        }

        if (a.phone || led.lines.length) {
            const text = agentStatement(a, led, fmt, app.brand?.companyName || '');
            const ph = digits(a.phone).slice(-10);
            kids.push(el('div', { class: 'ag-actions' }, [
                el('a', { class: 'tt-btn ag-wide', href: `https://wa.me/${ph ? `91${ph}` : ''}?text=${encodeURIComponent(text)}`, target: '_blank', rel: 'noopener' }, [icon('message-circle'), el('span', { text: 'Send statement on WhatsApp' })])
            ]));
        }
        if (isOwnerOrLocal()) {
            kids.push(el('div', { class: 'ag-actions' }, [btn('Remove agent', { kind: 'danger', ic: 'trash-2', cls: 'ag-wide', onclick: (ev) => {
                const b = ev.currentTarget;
                if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.querySelector('span').textContent = 'Tap again to remove (bills keep his name)'; return; }
                removeAgent(a.id);
                sh.close();
                app.showToast(`${a.name} removed. His bills keep the agent name.`);
            } })]));
        }
        sh.body.replaceChildren(...kids.filter(Boolean));
        paintIcons();
    };
    const onChange = () => draw();
    window.addEventListener('drillrig:agents-changed', onChange);
    draw();
}

function billRow(app, ln, sh, fmt) {
    const b = ln.bill;
    const ft = Math.round(Number(b.snapshot?.totalDepth) || 0);
    const sub = [fmtDate(ln.date), ft ? `${ft} ft` : '', MODE_TEXT[ln.mode]].filter(Boolean).join(' · ');
    let right;
    if (ln.mode === 'customer') right = [el('strong', { class: 'is-owe', text: `+ ${fmt(ln.commission)}` }), el('small', { text: 'commission' })];
    else right = [el('strong', { class: ln.due > 0 ? 'is-due' : 'is-ok', text: ln.due > 0 ? `owes ${fmt(ln.due)}` : 'settled' }), el('small', { text: ln.mode === 'agentNet' ? `kept ${fmt(ln.commission)}` : 'full bill' })];
    return el('button', { type: 'button', class: 'ag-line', onclick: () => { sh.close(); app.openBillDetailModal?.(b.id); } }, [
        el('span', { class: 'ag-line-main' }, [el('strong', { text: `#${b.billNo || ''} · ${b.custName || ''}` }), el('small', { text: sub })]),
        el('span', { class: 'ag-line-amt' }, right)
    ]);
}

function moneyRow(app, a, ln, fmt) {
    const e = ln.entry;
    const row = el('div', { class: 'ag-line is-money' });
    const undo = isOwnerOrLocal() ? el('button', { type: 'button', class: 'ag-undo', 'aria-label': 'Remove this entry' }, [icon('x')]) : null;
    undo?.addEventListener('click', () => {
        if (undo.dataset.sure === '1') { removeAgentPayment(a.id, e.id); app.showToast('Entry removed'); return; }
        undo.dataset.sure = '1';
        undo.classList.add('is-sure');
        undo.replaceChildren(el('span', { text: 'Remove?' }));
    });
    row.append(
        el('span', { class: 'ag-line-main' }, [
            el('strong', { text: ln.kind === 'advance' ? 'Advance given' : 'Commission paid' }),
            el('small', { text: [fmtDate(ln.date), e.mode, e.note, e.by?.name ? `by ${e.by.name}` : ''].filter(Boolean).join(' · ') })
        ]),
        el('span', { class: 'ag-line-amt' }, [el('strong', { class: ln.kind === 'advance' ? 'is-adv' : 'is-paid', text: `− ${fmt(-ln.amount)}` }), undo])
    );
    return row;
}

/* ------------------------------------------------------------------ the list (Customers tab) */

let listHost = null;
let switchHost = null;

/** Customers tab: "Customers | Agents" switch on top, the agents list in its own panel. */
export function initAgentsList(app) {
    const tab = document.getElementById('tab-customers');
    if (!tab || switchHost) return;
    switchHost = el('div', { class: 'ag-switch', role: 'tablist', 'aria-label': 'Customers or agents' });
    listHost = el('div', { class: 'ag-panel', hidden: true });
    tab.prepend(switchHost);
    tab.append(listHost);
    const draw = () => {
        const allowed = agentsAllowed();
        switchHost.hidden = !allowed;
        if (!allowed) { showAgents(false); return; }
        const n = getAgents().length;
        const custCount = (app.customers || []).length;
        const on = tab.classList.contains('show-agents');
        // Build the two buttons once; later draws only update the counts, so the switch never flashes/re-animates.
        if (!switchHost.firstChild) {
            switchHost.append(
                el('button', { type: 'button', role: 'tab', class: `ag-sw${on ? '' : ' is-on'}`, 'aria-selected': String(!on), onclick: () => showAgents(false) }, [icon('users'), el('span', { class: 'ag-sw-txt' })]),
                el('button', { type: 'button', role: 'tab', class: `ag-sw${on ? ' is-on' : ''}`, 'aria-selected': String(on), id: 'agentsTabBtn', onclick: () => showAgents(true) }, [icon('handshake'), el('span', { class: 'ag-sw-txt' })])
            );
            paintIcons();
        }
        const [custTxt, agTxt] = switchHost.querySelectorAll('.ag-sw-txt');
        const ct = `Customers · ${custCount}`, at = `Agents · ${n}`;
        if (custTxt.textContent !== ct) custTxt.textContent = ct;
        if (agTxt.textContent !== at) agTxt.textContent = at;
        if (on) drawList(app);
    };
    const showAgents = (on) => {
        tab.classList.toggle('show-agents', on);
        listHost.hidden = !on;
        if (on) drawList(app);
        switchHost.querySelectorAll('.ag-sw').forEach((b, i) => { const sel = on ? i === 1 : i === 0; b.classList.toggle('is-on', sel); b.setAttribute('aria-selected', String(sel)); });
        if (on) window.scrollTo({ top: 0 });
    };
    app.openAgentsList = () => { app.switchTab('tab-customers'); draw(); showAgents(true); };
    window.addEventListener('drillrig:agents-changed', draw);
    onAccessChange(() => draw());
    const origRender = app.renderCustomerDirectory?.bind(app);
    if (origRender) app.renderCustomerDirectory = (...args) => { const r = origRender(...args); try { draw(); } catch { /* never break the list */ } return r; };
    draw();
}

function drawList(app) {
    if (!listHost) return;
    const fmt = (n) => app.formatINR(n);
    const agents = getAgents();
    const bills = app.history || [];
    const tot = agentsTotals(agents, bills);
    const search = input('agSearch', { type: 'search', placeholder: 'Search agent name, mobile, place', 'aria-label': 'Search agents' });
    const listBox = el('div', { class: 'ag-list' });
    const paint = () => {
        const q = search.value.trim().toLowerCase();
        const rows = agents
            .map((a) => ({ a, l: agentLedger(a, bills) }))
            .filter(({ a }) => !q || [a.name, a.phone, a.place].some((v) => String(v || '').toLowerCase().includes(q)))
            .sort((x, y) => (y.l.weOwe + y.l.heOwes) - (x.l.weOwe + x.l.heOwes) || x.a.name.localeCompare(y.a.name));
        if (!agents.length) {
            listBox.replaceChildren(el('div', { class: 'tt-card ag-empty' }, [
                el('strong', { text: 'No agents yet' }),
                el('p', { text: 'Add the brokers who bring you bores. Then on New Bill choose "Through agent", and the app works out his commission and keeps his account.' }),
                btn('Add first agent', { kind: 'pri', ic: 'user-plus', onclick: () => openAgentForm(app, null, () => drawList(app)) })
            ]));
            paintIcons();
            return;
        }
        if (!rows.length) { listBox.replaceChildren(el('p', { class: 'ag-muted', text: 'No agent matches.' })); return; }
        listBox.replaceChildren(...rows.map(({ a, l }) => {
            const right = [];
            if (l.weOwe > 0) right.push(el('strong', { class: 'is-owe', text: `We owe ${fmt(l.weOwe)}` }));
            if (l.advance > 0) right.push(el('strong', { class: 'is-adv', text: `Advance ${fmt(l.advance)}` }));
            if (l.heOwes > 0) right.push(el('small', { class: 'is-due', text: `He owes ${fmt(l.heOwes)}` }));
            if (!right.length) right.push(el('small', { class: 'is-ok', text: 'Settled' }));
            return el('button', { type: 'button', class: 'ag-row', onclick: () => openAgentAccount(app, a.id) }, [
                avatar(a.name, 'ag-av'),
                el('span', { class: 'ag-row-main' }, [
                    el('strong', { text: a.name }),
                    el('small', { text: [a.place, `${l.bills.length} bore${l.bills.length === 1 ? '' : 's'}`, ruleText(a.rule, fmt)].filter(Boolean).join(' · ') })
                ]),
                el('span', { class: 'ag-row-right' }, right)
            ]);
        }));
        paintIcons();
    };
    search.addEventListener('input', paint);
    listHost.replaceChildren(
        el('div', { class: 'ui-card ag-head' }, [
            el('div', { class: 'ag-head-row' }, [
                el('div', {}, [el('h2', { class: 'page-title', text: 'Agents' }), el('p', { class: 'page-sub', text: 'Brokers who bring bores · commission & advances' })]),
                btn('Add agent', { kind: 'pri', ic: 'user-plus', onclick: () => openAgentForm(app, null, () => drawList(app)) })
            ]),
            el('div', { class: 'ag-kpis' }, [
                el('div', { class: 'ag-kpi is-owe' }, [el('span', { text: 'Commission we owe' }), el('strong', { text: fmt(tot.weOwe) })]),
                el('div', { class: 'ag-kpi is-due' }, [el('span', { text: 'Agents owe us' }), el('strong', { text: fmt(tot.heOwes) })])
            ]),
            tot.advance > 0 ? el('p', { class: 'ag-muted', text: `Advance with agents: ${fmt(tot.advance)} (cut from their next commissions)` }) : null,
            agents.length > 4 ? el('div', { class: 'ag-search' }, [icon('search'), search]) : null
        ]),
        listBox
    );
    paint();
}

