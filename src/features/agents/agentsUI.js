// Agents screens: the list (Customers tab → Agents), an agent's account, the add / edit form and
// "Pay commission" / "Give advance". Plain DOM (ui/sheet.js); styles in styles/agents.css.
import { pageScrollTo } from '../../ui/pageScroll.js';
import { el, btn, field, input, openSheet, label, avatar } from '../../ui/sheet.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { agentLedger, ruleText, cleanRule, agentStatement, gaveSplit, gotSplit, searchBills } from './agentMath.js';
import { getAgents, findAgent, saveAgent, removeAgent, addAgentPayment, removeAgentPayment, agentsAllowed } from './agentStore.js';
import { isOwnerOrLocal, onAccessChange } from '../../cloud/access.js';
import { indianMobile, MOBILE_HELP } from '../../core/phone.js';
import { mountQuickAmounts, mountModeChips } from '../payments/payEntry.js';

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

/* ------------------------------------------------------------------ add / edit an agent */

/** The agent form. onSaved(agent) after a save. */
export function openAgentForm(app, agent = null, onSaved = null, { forBill = false } = {}) {
    const fmt = (n) => app.formatINR(n);
    const a = agent || {};
    const rule = cleanRule(a.rule || { type: 'perft' });
    // Save sits in the head (always above the keyboard); closing after a change asks first.
    const sh = openSheet({ title: agent ? `Edit ${a.name}` : 'New agent', sub: 'Agent / broker who brings you bores', ic: 'handshake', save: { text: agent ? 'Update' : 'Save', onSave: () => save() } });
    sh.scroller.closest('.tt-sheet')?.classList.add('ag-form-sheet');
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
    const extraIn = num('agExtra', rule.extra, 'e.g. 1000');
    const discIn = num('agDisc', a.discount, 'e.g. 1000');
    const noteIn = el('textarea', { id: `agNote${uid}`, class: 'tt-input ag-note', rows: '2', maxlength: '500', placeholder: 'e.g. Takes ₹2,000 extra from customers · we give ₹1,000 discount' });
    noteIn.value = a.note || '';

    const perftBox = el('div', { class: 'ag-rule-grid' }, [
        field(`agDrill${uid}`, 'Drilling ₹/ft', drillIn, 'On total depth'),
        field(`agC7${uid}`, '7" casing ₹/ft', c7In, 'Not on "drilling only"'),
        field(`agC10${uid}`, '10" casing ₹/ft', c10In),
        field(`agExtra${uid}`, 'Extra ₹ per bore', extraIn, 'Added on top of the ₹/ft (optional)')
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
            rule: { type, drill: drillIn.value, casing7: c7In.value, casing10: c10In.value, fixed: fixedIn.value, extra: extraIn.value },
            discount: discIn.value, rateProfileId: cardSel.value
        });
        sh.close();
        app.showToast(agent ? `✅ ${saved.name} updated` : `✅ Agent ${saved.name} added`);
        onSaved?.(saved);
    };

    // Quick form (owner's pick, 7 Dec 2026): name, mobile, place first; the rest opens with "Add".
    const canPick = typeof navigator !== 'undefined' && typeof navigator.contacts?.select === 'function';
    const pickBtn = canPick ? btn('From contacts', { ic: 'contact', cls: 'ag-contacts', onclick: async () => {
        try {
            const [c] = await navigator.contacts.select(['name', 'tel'], { multiple: false });
            if (!c) return;
            const tel = (c.tel || []).map((t) => digits(t).slice(-10)).find((t) => t.length === 10) || '';
            if (tel) { phoneIn.value = fmtPhone(tel); checkPhone(true); }
            const nm = String((c.name || [])[0] || '').trim();
            if (nm && !nameIn.value.trim()) nameIn.value = nm;
            nameIn.dispatchEvent(new Event('input', { bubbles: true }));
            placeIn.focus();
        } catch { /* closed the list */ }
    } }) : null;
    const hasMore = Boolean(agent) && (rule.type !== 'perft' || rule.drill || rule.casing7 || rule.casing10 || a.discount || a.rateProfileId || a.note);
    const more = el('details', { class: 'ag-more', open: hasMore || Boolean(agent) }, [
        el('summary', {}, [el('span', { text: 'Commission, discount, rate card, note' }), el('b', { class: 'ag-more-go', text: 'Add' })]),
        label('Usual commission'),
        el('div', { class: 'tt-card' }, [
            typeSeg, perftBox, fixedBox, noneBox,
            el('p', { class: 'ag-muted', text: 'Only for the agent. Your pipe buying price and stock do not change.' })
        ]),
        label('For his customers (optional)'),
        el('div', { class: 'tt-card' }, [
            field(`agDisc${uid}`, 'Usual discount ₹', discIn, "Filled in the bill's Discount; you can change it"),
            field(`agCard${uid}`, 'Rate card', cardSel, 'New bills for him start on this card')
        ]),
        label('Note'),
        el('div', { class: 'tt-card' }, [noteIn])
    ]);
    sh.body.append(...[
        el('div', { class: 'tt-card' }, [
            field(`agName${uid}`, 'Name', nameIn),
            el('div', { class: 'ag-two' }, [el('div', { class: 'ag-phone-field' }, [field(`agPhone${uid}`, 'Mobile', phoneIn), phoneHint]), field(`agPlace${uid}`, 'Place', placeIn)]),
            pickBtn
        ]),
        agent ? null : el('div', { class: 'ag-actions' }, [btn(forBill ? 'Save & pick agent' : 'Add agent', { kind: 'pri', ic: 'check', onclick: save, cls: 'ag-wide' })]),
        more,
        agent ? el('div', { class: 'ag-actions' }, [btn('Update', { kind: 'pri', ic: 'check', onclick: save, cls: 'ag-wide' })]) : null
    ].filter(Boolean));
    if (!agent) setTimeout(() => nameIn.focus(), 80);
    paintIcons();
    return sh;
}

/* ------------------------------------------------------------------ money: "You gave ₹" / "You got ₹" (Option A, 4 Dec 2026) */

// Paid by: the same mode chips as Record Payment (+ Other, long-press to rename / remove).
const modeSeg = (app) => {
    const seg = el('div', { class: 'rpm-mode-row ag-modes', role: 'radiogroup', 'aria-label': 'Paid by' });
    const holder = el('div', {}, [seg]);
    const chips = mountModeChips(seg, app);
    return { seg: holder, get: () => chips.get() };
};
// Full Due · ₹25K · ₹50K · ₹1L above the amount, as in Record Payment.
const quickRow = (amt, getRoom, onPick) => {
    const box = el('div', { role: 'group', 'aria-label': 'Quick amount' });
    const q = mountQuickAmounts(box, { getRoom, onPick: (n) => { amt.value = String(n); amt.dispatchEvent(new Event('input', { bubbles: true })); onPick?.(); } });
    amt.addEventListener('input', () => { if (!box.contains(document.activeElement)) q.clear(); });
    return { el: box, refresh: q.refresh };
};

const billLabel = (b, fmt, due) => {
    const ft = Math.round(Number(b.snapshot?.totalDepth) || 0);
    return {
        title: `#${b.billNo || ''} · ${b.custName || ''}`,
        sub: [b.custLocation || b.snapshot?.custLocation || '', ft ? `${ft} ft` : '', fmtDate(String(b.billDate || b.createdAt || '').slice(0, 10)), due > 0 ? `due ${fmt(due)}` : 'paid'].filter(Boolean).join(' · ')
    };
};

/**
 * "Link a bill": search by name, place, bill number or mobile; or tap one of the suggestions.
 * onChange({ bill, due } | null).
 */
function billPicker(app, { uid, fmt, suggest = [], label: lbl = 'Link a bill (optional)', onChange }) {
    let picked = null;
    const box = el('div', { class: 'ag-pick' });
    const q = input(`agBillQ${uid}`, { type: 'search', placeholder: 'Name, place, bill no. or mobile', 'aria-label': 'Search bills', autocomplete: 'off', enterkeyhint: 'search' });
    const results = el('div', { class: 'ag-pick-list', role: 'listbox', 'aria-label': 'Bills' });
    const chip = el('div', { class: 'ag-pick-chip', hidden: true });
    const row = (r) => {
        const l = billLabel(r.bill, fmt, r.due);
        return el('button', { type: 'button', class: 'ag-pick-row', role: 'option', onclick: () => set(r) }, [
            el('span', { class: 'ag-line-main' }, [el('strong', { text: l.title }), el('small', { text: l.sub })]),
            icon('plus')
        ]);
    };
    const paint = () => {
        const text = q.value.trim();
        const list = text ? searchBills(app.history || [], text) : suggest;
        results.replaceChildren(...(text && !list.length ? [el('p', { class: 'ag-muted', text: `No bill matches "${text}".` })] : list.slice(0, 6).map(row)));
        paintIcons();
    };
    const set = (r) => {
        picked = r;
        const l = r ? billLabel(r.bill, fmt, r.due) : null;
        chip.hidden = !r;
        q.parentElement.hidden = !!r;
        results.hidden = !!r;
        chip.replaceChildren(...(r ? [
            icon('link'),
            el('span', { class: 'ag-line-main' }, [el('strong', { text: l.title }), el('small', { text: l.sub })]),
            el('button', { type: 'button', class: 'ag-undo', 'aria-label': 'Remove the bill link', onclick: () => { set(null); q.focus(); } }, [icon('x')])
        ] : []));
        paintIcons();
        onChange?.(r);
    };
    q.addEventListener('input', paint);
    box.append(el('span', { class: 'tt-mini', text: lbl }), el('div', { class: 'ag-search' }, [icon('search'), q]), results, chip);
    paint();
    return { el: box, get: () => picked, set };
}

function openGaveForm(app, agentObj, onDone) {
    const fmt = (n) => app.formatINR(n);
    const led = agentLedger(agentObj, app.history || []);
    const due = gaveSplit(led, 0).due;
    const sh = openSheet({ title: `You gave ${agentObj.name}`, sub: due > 0 ? `His commission due now: ${fmt(due)}` : 'No commission due now', ic: 'arrow-up' });
    const uid = Math.random().toString(36).slice(2, 7);
    const amt = input(`agAmt${uid}`, { inputmode: 'numeric', placeholder: due > 0 ? `e.g. ${due}` : 'e.g. 5000', value: due > 0 ? String(due) : '' });
    const date = input(`agDate${uid}`, { type: 'date', value: today() });
    const { seg, get: mode } = modeSeg(app);
    const note = input(`agPayNote${uid}`, { placeholder: 'e.g. For November bores · diesel money', maxlength: 200 });
    const split = el('div', { class: 'ag-split', 'aria-live': 'polite' });
    const saveBtn = btn('Save', { kind: 'danger', ic: 'check', cls: 'ag-wide ag-save-gave', onclick: () => save() });
    const paintSplit = () => {
        const s = gaveSplit(led, digits(amt.value));
        const rows = [];
        if (s.amount && s.toCommission) rows.push(['Pays his commission due', fmt(s.toCommission)]);
        if (s.amount && s.extra) rows.push([s.toCommission ? 'Extra = advance (cut from his next commission)' : 'All of it is an advance (cut from his next commission)', fmt(s.extra)]);
        split.hidden = !rows.length;
        split.replaceChildren(...rows.map(([a, b]) => el('div', {}, [el('span', { text: a }), el('strong', { text: b })])));
        saveBtn.querySelector('span').textContent = s.amount ? `Save: you gave ${fmt(s.amount)}` : 'Save';
    };
    amt.addEventListener('input', paintSplit);
    const mine = agentLedger(agentObj, app.history || []).bills.map((r) => ({ bill: r.bill, due: r.due }));
    const picker = billPicker(app, { uid, fmt, suggest: mine, label: 'For a bill? (optional)' });
    const save = () => {
        const s = gaveSplit(led, digits(amt.value));
        if (!s.amount) { sh.say('Type the amount.'); amt.focus(); return; }
        const link = picker.get();
        addAgentPayment(agentObj.id, {
            kind: s.toCommission ? 'paid' : 'advance', amount: s.amount, date: date.value || today(), mode: mode(), note: note.value,
            ...(link ? { billId: link.bill.id, billNo: link.bill.billNo } : {})
        });
        sh.close();
        app.showToast(`✅ You gave ${agentObj.name} ${fmt(s.amount)}${s.extra ? ` (${fmt(s.extra)} advance)` : ''}`);
        onDone?.();
    };
    sh.body.append(
        el('div', { class: 'tt-card' }, [field(`agAmt${uid}`, 'Amount ₹', amt), quickRow(amt, () => due).el, split]),
        el('div', { class: 'tt-card' }, [
            el('div', { class: 'tt-field' }, [el('span', { class: 'tt-mini', text: 'Paid by' }), seg]),
            field(`agDate${uid}`, 'Date', date),
            picker.el,
            field(`agPayNote${uid}`, 'Note (optional)', note)
        ]),
        el('div', { class: 'ag-actions' }, [saveBtn])
    );
    paintSplit();
    setTimeout(() => amt.focus(), 80);
    paintIcons();
}

function openGotForm(app, agentObj, onDone) {
    const fmt = (n) => app.formatINR(n);
    const led = agentLedger(agentObj, app.history || []);
    const sh = openSheet({ title: `You got from ${agentObj.name}`, sub: 'What is this money for?', ic: 'arrow-down' });
    const uid = Math.random().toString(36).slice(2, 7);
    const hasCollect = led.collectBills.length > 0;
    let forWhat = hasCollect ? 'collect' : led.advance > 0 ? 'back' : 'bill';
    let pick = null;
    const amt = input(`agAmt${uid}`, { inputmode: 'numeric', placeholder: 'e.g. 10000' });
    const date = input(`agDate${uid}`, { type: 'date', value: today() });
    const { seg, get: mode } = modeSeg(app);
    const note = input(`agPayNote${uid}`, { placeholder: 'e.g. Cash at site', maxlength: 200 });
    const split = el('div', { class: 'ag-split', 'aria-live': 'polite' });
    const saveBtn = btn('Save', { kind: 'pri', ic: 'check', cls: 'ag-wide ag-save-got', onclick: () => save() });
    const picker = billPicker(app, { uid, fmt, suggest: led.bills.filter((r) => r.due > 0).map((r) => ({ bill: r.bill, due: r.due })), label: 'Which bill?', onChange: (r) => { pick = r; if (r && !digits(amt.value)) amt.value = String(r.due || ''); quick?.refresh(); paintSplit(); } });
    const pickerWrap = el('div', { class: 'ag-pick-wrap' }, [picker.el]);
    const quick = quickRow(amt, () => (forWhat === 'collect' ? led.heOwes : forWhat === 'back' ? led.advance : (pick?.due || 0)));
    const choice = (k, title, sub) => {
        const r = el('input', { type: 'radio', name: `agFor${uid}`, value: k, checked: k === forWhat });
        r.addEventListener('change', () => { forWhat = k; prefill(); quick.refresh(); paintSplit(); });
        return el('label', { class: 'ag-for' }, [r, el('span', { class: 'ag-line-main' }, [el('strong', { text: title }), el('small', { text: sub })])]);
    };
    const choices = el('div', { class: 'ag-fors', role: 'radiogroup', 'aria-label': 'What is this money for?' }, [
        hasCollect ? choice('collect', `Bills he collects · ${fmt(led.heOwes)} due`, `${led.collectBills.length} bill${led.collectBills.length === 1 ? '' : 's'}: fills the oldest first`) : null,
        choice('bill', 'A bill', 'Search by name, place, bill no. or mobile'),
        choice('back', 'Advance back / other', led.advance > 0 ? `Extra advance with him: ${fmt(led.advance)}` : 'Kept on his account')
    ].filter(Boolean));
    const prefill = () => {
        pickerWrap.hidden = forWhat !== 'bill';
        if (forWhat === 'collect') amt.value = String(led.heOwes || '');
        else if (forWhat === 'back') amt.value = led.advance > 0 ? String(led.advance) : '';
        else amt.value = pick ? String(pick.due || '') : '';
    };
    const plan = () => {
        const n = Math.round(Number(digits(amt.value)) || 0);
        if (forWhat === 'back') return { n, parts: [], back: n, overBill: 0 };
        if (forWhat === 'bill') return { n, ...gotSplit(led, n, pick || { bill: null, due: 0 }) };
        return { n, ...gotSplit(led, n) };
    };
    const paintSplit = () => {
        const p = plan();
        const rows = p.parts.map((x) => [`On bill #${x.bill.billNo || ''} · ${x.bill.custName || ''}`, fmt(x.amount)]);
        if (p.back) rows.push([forWhat === 'back' ? 'Kept on his account (he gave back)' : 'Extra: kept on his account (he gave back)', fmt(p.back)]);
        split.hidden = !rows.length && !p.overBill;
        split.replaceChildren(
            ...rows.map(([a, b]) => el('div', {}, [el('span', { text: a }), el('strong', { text: b })])),
            ...(p.overBill ? [el('p', { class: 'ag-split-warn', text: `That bill's balance is ${fmt(pick?.due || 0)}. Type that much or less.` })] : [])
        );
        saveBtn.querySelector('span').textContent = p.n ? `Save: you got ${fmt(p.n)}` : 'Save';
    };
    amt.addEventListener('input', paintSplit);
    const save = () => {
        const p = plan();
        if (!p.n) { sh.say('Type the amount.'); amt.focus(); return; }
        if (forWhat === 'bill' && !pick) { sh.say('Pick the bill: search by name, place, bill no. or mobile.'); picker.el.querySelector('input')?.focus(); return; }
        if (p.overBill) { sh.say(`That bill's balance is only ${fmt(pick.due)}.`); amt.focus(); return; }
        const d = date.value || today();
        const extra = note.value.trim();
        for (const x of p.parts) {
            const ok = app.addPaymentToBill?.(x.bill.id, { amount: x.amount, date: d, mode: mode(), note: `From agent ${agentObj.name}${extra ? ` · ${extra}` : ''}` });
            if (!ok) { sh.say(`Could not add the payment to bill #${x.bill.billNo || ''}. Open the bill and try there.`); return; }
        }
        if (p.back) addAgentPayment(agentObj.id, { back: true, amount: p.back, date: d, mode: mode(), note: extra, ...(pick ? { billId: pick.bill.id, billNo: pick.bill.billNo } : {}) });
        else window.dispatchEvent(new CustomEvent('drillrig:agents-changed'));
        sh.close();
        app.showToast(`✅ You got ${fmt(p.n)} from ${agentObj.name}${p.parts.length ? ` · on ${p.parts.length} bill${p.parts.length === 1 ? '' : 's'}` : ''}`);
        onDone?.();
    };
    sh.body.append(
        el('div', { class: 'tt-card' }, [choices, pickerWrap]),
        el('div', { class: 'tt-card' }, [field(`agAmt${uid}`, 'Amount ₹', amt), quick.el, split]),
        el('div', { class: 'tt-card' }, [
            el('div', { class: 'tt-field' }, [el('span', { class: 'tt-mini', text: 'Paid by' }), seg]),
            field(`agDate${uid}`, 'Date', date),
            field(`agPayNote${uid}`, 'Note (optional)', note)
        ]),
        el('div', { class: 'ag-actions' }, [saveBtn])
    );
    prefill();
    paintSplit();
    paintIcons();
}

/* ------------------------------------------------------------------ one agent's account */

/** The balance in one line: who has to give whom (net > 0 = he gives you). */
export function netText(name, net, fmt) {
    if (net > 0) return { cls: 'is-get', lbl: `${name} has to give you`, amt: fmt(net), short: 'gives you' };
    if (net < 0) return { cls: 'is-give', lbl: `You have to give ${name}`, amt: fmt(-net), short: 'you give' };
    return { cls: 'is-zero', lbl: 'All settled', amt: fmt(0), short: 'settled' };
}

/** His account as lines, newest first: + = he has to give you more, − = less. */
function accountLines(led) {
    const out = [];
    for (const r of led.bills) {
        const b = r.bill;
        const day = String(b.billDate || b.createdAt || '').slice(0, 10);
        if (r.mode === 'customer') { out.push({ date: day, kind: 'comm', r }); continue; }
        const kept = r.mode === 'agentNet' ? r.commission : 0;
        out.push({ date: day, kind: 'collect', r, amount: Math.max(0, Math.round(Number(b.snapshot?.grandTotal) || 0) - kept) });
        // Agent pays the full bill, we give his commission separately (v2.47): both lines.
        if (r.mode === 'agentFull' && r.commission > 0) out.push({ date: day, kind: 'comm', r });
        for (const p of Array.isArray(b.payments) ? b.payments : []) {
            if (p?.agentCommission) continue;
            const a = Math.round(Number(p?.amount) || 0);
            if (a > 0) out.push({ date: String(p.date || day).slice(0, 10), kind: 'billpay', r, p, amount: a });
        }
    }
    for (const ln of led.lines) if (ln.kind !== 'bill') out.push({ date: ln.date, kind: ln.kind, ln });
    return out.sort((a, b) => b.date.localeCompare(a.date));
}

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

        // 1. One balance, in words, with why
        const nt = netText(a.name, led.net, fmt);
        const why = [];
        if (led.heOwes > 0) why.push([`Bills he collects, not settled (${led.collectBills.length})`, fmt(led.heOwes)]);
        if (led.advance > 0) why.push(['Advance more than his commission', fmt(led.advance)]);
        if (led.weOwe > 0) why.push(['His commission not given yet', `− ${fmt(led.weOwe)}`]);
        const gaveAll = led.given + led.back;
        kids.push(el('div', { class: `ag-bal ${nt.cls}` }, [
            el('span', { class: 'ag-bal-lbl', text: nt.lbl }),
            el('strong', { class: 'ag-bal-amt', text: nt.amt }),
            why.length ? el('div', { class: 'ag-bal-why' }, why.map(([x, y]) => el('div', {}, [el('span', { text: x }), el('strong', { text: y })]))) : null,
            el('small', { class: 'ag-bal-foot', text: `His commission so far ${fmt(led.earned)} · you gave him ${fmt(gaveAll)}${led.back ? ` · he gave back ${fmt(led.back)}` : ''}` })
        ]));

        // 2. Two buttons: money out, money in
        kids.push(el('div', { class: 'ag-money-btns' }, [
            btn('You gave ₹', { kind: 'danger', ic: 'arrow-up', cls: 'ag-gave', onclick: () => openGaveForm(app, a, draw) }),
            btn('You got ₹', { kind: 'pri', ic: 'arrow-down', cls: 'ag-got', onclick: () => openGotForm(app, a, draw) })
        ]));
        kids.push(el('div', { class: 'ag-top-actions' }, [
            btn('New bill from him', { ic: 'file-plus-2', cls: 'ag-wide', onclick: () => { sh.close(); app.startAgentBill?.(a.id); } }),
            a.phone ? el('a', { class: 'tt-btn', href: `tel:${a.phone}`, 'aria-label': `Call ${a.name}` }, [icon('phone'), el('span', { text: 'Call' })]) : null,
            btn('Edit', { ic: 'pencil', onclick: () => openAgentForm(app, a, () => draw()) })
        ]));

        if (a.note) kids.push(el('div', { class: 'ag-note-box' }, [icon('sticky-note'), el('span', { text: a.note })]));

        // 3. His account: newest first
        const lines = accountLines(led);
        kids.push(label('His account', lines.length));
        if (!lines.length) {
            kids.push(el('div', { class: 'tt-card ag-empty' }, [el('p', { text: 'Nothing yet. Tap "New bill from him", or open a saved bill and tap "Agent" to link it.' })]));
        } else {
            kids.push(el('div', { class: 'tt-card ag-lines' }, lines.map((x) => lineRow(app, a, x, sh, fmt))));
            kids.push(el('p', { class: 'ag-muted', text: 'Red + = he has to give you more. Green − = less. Tap a bill to open it.' }));
        }

        if (a.phone || lines.length) {
            const text = agentStatement(a, led, fmt, app.brand?.companyName || '');
            const ph = digits(a.phone).slice(-10);
            kids.push(el('div', { class: 'ag-actions' }, [
                el('a', { class: 'tt-btn ag-wide', href: `https://wa.me/${ph ? `91${ph}` : ''}?text=${encodeURIComponent(text)}`, target: '_blank', rel: 'noopener' }, [icon('message-circle'), el('span', { text: 'Send statement on WhatsApp' })])
            ]));
        }
        if (isOwnerOrLocal()) {
            kids.push(el('div', { class: 'ag-actions' }, [btn('Remove agent', { kind: 'danger', ic: 'trash-2', cls: 'ag-wide ag-remove', onclick: (ev) => {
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

function lineRow(app, a, x, sh, fmt) {
    const amtEl = (sign, n, cls, word) => el('span', { class: 'ag-line-amt' }, [el('strong', { class: cls, text: `${sign} ${fmt(n)}` }), el('small', { text: word })]);
    if (x.kind === 'comm' || x.kind === 'collect' || x.kind === 'billpay') {
        const b = x.r.bill;
        const ft = Math.round(Number(b.snapshot?.totalDepth) || 0);
        let title, sub, right;
        if (x.kind === 'comm') {
            title = `Bill #${b.billNo || ''} · ${b.custName || ''}`;
            sub = [fmtDate(x.date), ft ? `${ft} ft` : '', x.r.mode === 'agentFull' ? 'we give separately' : 'customer pays you'].filter(Boolean).join(' · ');
            right = x.r.commission > 0 ? amtEl('−', x.r.commission, 'is-paid', 'his commission') : el('span', { class: 'ag-line-amt' }, [el('small', { text: 'no commission' })]);
        } else if (x.kind === 'collect') {
            title = `Bill #${b.billNo || ''} · ${b.custName || ''}`;
            sub = [fmtDate(x.date), ft ? `${ft} ft` : '', x.r.mode === 'agentNet' ? `he keeps ${fmt(x.r.commission)}` : 'he pays full bill', x.r.due > 0 ? `due ${fmt(x.r.due)}` : 'settled'].filter(Boolean).join(' · ');
            right = amtEl('+', x.amount, 'is-due', 'he must bring');
        } else {
            title = `He paid for #${b.billNo || ''}`;
            sub = [fmtDate(x.date), x.p.mode, x.p.note].filter(Boolean).join(' · ');
            right = amtEl('−', x.amount, 'is-paid', 'he paid you');
        }
        return el('button', { type: 'button', class: 'ag-line', onclick: () => { sh.close(); app.openBillDetailModal?.(b.id); } }, [
            el('span', { class: 'ag-line-main' }, [el('strong', { text: title }), el('small', { text: sub })]), right
        ]);
    }
    const ln = x.ln;
    const e = ln.entry;
    const row = el('div', { class: 'ag-line is-money' });
    const undo = isOwnerOrLocal() ? el('button', { type: 'button', class: 'ag-undo', 'aria-label': 'Delete this entry' }, [icon('trash-2')]) : null;
    undo?.addEventListener('click', () => {
        if (undo.dataset.sure === '1') { removeAgentPayment(a.id, e.id); app.showToast('Entry removed'); return; }
        undo.dataset.sure = '1';
        undo.classList.add('is-sure');
        undo.replaceChildren(el('span', { text: 'Remove?' }));
    });
    const back = ln.kind === 'back';
    const title = back ? 'He gave back' : ln.kind === 'advance' ? 'You gave (advance)' : 'You gave';
    const sub = [fmtDate(ln.date), e.billNo ? `bill #${e.billNo}` : '', e.mode, e.note, e.by?.name ? `by ${e.by.name}` : ''].filter(Boolean).join(' · ');
    row.append(
        el('span', { class: 'ag-line-main' }, [el('strong', { text: title }), el('small', { text: sub })]),
        el('span', { class: 'ag-line-amt' }, [
            el('strong', { class: back ? 'is-paid' : 'is-due', text: `${back ? '−' : '+'} ${fmt(Math.abs(ln.amount))}` }),
            el('small', { text: back ? 'he gave you' : 'you gave him' }),
            undo
        ])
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
        if (on) pageScrollTo({ top: 0 });
    };
    app.openAgentsList = () => { app.switchTab('tab-customers'); draw(); showAgents(true); };
    // Opening Customers from the bottom bar, the Agents tab at the top was easy to miss:
    // give its button one short nudge each time the tab is entered (not on every list draw).
    const nudgeAgents = () => {
        const b = document.getElementById('agentsTabBtn');
        if (!b || switchHost.hidden || tab.classList.contains('show-agents')) return;
        b.classList.remove('ag-nudge');
        void b.offsetWidth; // restart the animation
        b.classList.add('ag-nudge');
    };
    const origSwitchTab = app.switchTab?.bind(app);
    if (origSwitchTab) app.switchTab = (tabId, ...rest) => {
        const wasOn = tab.classList.contains('active');
        const r = origSwitchTab(tabId, ...rest);
        if (tabId === 'tab-customers' && !wasOn) setTimeout(nudgeAgents, 250);
        return r;
    };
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
    const all = agents.map((a) => ({ a, l: agentLedger(a, bills) }));
    const tot = all.reduce((t, { l }) => { if (l.net > 0) t.get += l.net; else t.give -= l.net; return t; }, { get: 0, give: 0 });
    const search = input('agSearch', { type: 'search', placeholder: 'Search agent name, mobile, place', 'aria-label': 'Search agents' });
    const listBox = el('div', { class: 'ag-list' });
    const paint = () => {
        const q = search.value.trim().toLowerCase();
        const rows = all
            .filter(({ a }) => !q || [a.name, a.phone, a.place].some((v) => String(v || '').toLowerCase().includes(q)))
            .sort((x, y) => Math.abs(y.l.net) - Math.abs(x.l.net) || x.a.name.localeCompare(y.a.name));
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
            // One number per agent (Option A): red = he has to give you, green = you have to give him.
            const nt = netText(a.name, l.net, fmt);
            const right = l.net ? [el('strong', { class: nt.cls, text: nt.amt }), el('small', { class: nt.cls, text: nt.short })] : [el('small', { class: 'is-ok', text: 'Settled' })];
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
                el('div', {}, [el('h2', { class: 'page-title', text: 'Agents' }), el('p', { class: 'page-sub', text: 'Brokers who bring you bores' })]),
                btn('Add agent', { kind: 'pri', ic: 'user-plus', onclick: () => openAgentForm(app, null, () => drawList(app)) })
            ]),
            el('div', { class: 'ag-kpis' }, [
                el('div', { class: 'ag-kpi is-due' }, [el('span', { text: 'Agents have to give you' }), el('strong', { text: fmt(tot.get) })]),
                el('div', { class: 'ag-kpi is-owe' }, [el('span', { text: 'You have to give agents' }), el('strong', { text: fmt(tot.give) })])
            ]),
            agents.length > 4 ? el('div', { class: 'ag-search' }, [icon('search'), search]) : null
        ]),
        listBox
    );
    paint();
}

