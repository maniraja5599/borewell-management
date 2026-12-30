// Rig units, phase 1e (13 Dec 2026): purchase value + loan EMI reminder. OWNER ONLY.
//   valueBoxes / loanBoxes   set-up questions and the "Value & loan" sheet (one editor for each value)
//   openMoney(app, rigId)    Menu → Rigs & vehicles → "Value & loan": change prices, change / close the loan
//   openEmiPaid(app, rigId)  amount + date → Expenses (tick ON, like papers / service)
//   initEmiCard(app)         Bills card "EMI due in N days" from 3 (or 1) days before, red after the date
// Kept in list 'assets' (sync kind 'asset', server 0031): other roles never receive it.
// Nothing here is printed on bills. Logic: assetMath.js.
import { STORAGE_KEYS, storage } from '../../data/storage.js';
import { isOwnerOrLocal, currentUser, onAccessChange } from '../../cloud/access.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { el, btn, field, input, seg, openSheet, rowIcons } from '../../ui/sheet.js';
import { todayYmd } from '../workers/workersMath.js';
import { emiRow } from '../reminders/cardRows.js';
import { makeEntry, PAID_BY, LOCAL_HOLDER, categories, inr } from '../cash/cashMath.js';
import { LOCAL_RIG, vehicleTitle, vehiclesOf } from './unitMath.js';
import { makeAsset,
    assetOf, setValues, setLoan, emiDue, payEmi, unpayLastEmi, closeLoan, bankNames, shortDay, DAY_CHOICES, BEFORE_CHOICES, EMI_CAT
} from './assetMath.js';

let deps = { readVehicles: () => [], unitRigs: () => [{ id: LOCAL_RIG, name: 'Rig 1' }] };
export function setAssetDeps(d) { deps = { ...deps, ...d }; }
const rigName = (id) => deps.unitRigs().find((r) => r.id === id)?.name || 'Rig 1';
const fmt = (n) => Number(n).toLocaleString('en-IN');
const SNOOZE_KEY = 'borebill_emi_later'; // { <rigId>: 'YYYY-MM-DD' } — hidden until that day

export const readAssets = () => storage.getList(STORAGE_KEYS.assets) || [];
function saveAsset(app, rec) {
    const list = readAssets().filter((a) => a.id !== rec.id);
    list.push(rec);
    const ok = app?.saveToStorage ? app.saveToStorage(STORAGE_KEYS.assets, list) : (storage.setList(STORAGE_KEYS.assets, list), true);
    if (ok) { try { window.dispatchEvent(new CustomEvent('drillrig:assets-changed')); } catch { /* ignore */ } }
    return ok;
}

/** A vehicle moved to another rig: the price typed for it goes with it. */
export function moveValue(app, vehicleId, fromRig, toRig) {
    const from = assetOf(readAssets(), fromRig);
    const v = from?.values?.[vehicleId];
    if (!v || fromRig === toRig) return;
    const rest = { ...from.values };
    delete rest[vehicleId];
    saveAsset(app, { ...makeAsset(fromRig, {}, from), values: rest });
    saveAsset(app, makeAsset(toRig, { values: { [vehicleId]: v } }, assetOf(readAssets(), toRig)));
}

function radios(name, options, value, onChange) {
    return el('div', { class: 'tt-chips un-chips', role: 'radiogroup' }, options.map((o) => {
        const r = el('input', { type: 'radio', name, value: o.key, checked: o.key === value });
        r.addEventListener('change', () => onChange(o.key));
        return el('label', { class: 'tt-chip' }, [r, el('span', { text: o.label })]);
    }));
}
const ownerBadge = () => el('span', { class: 'as-badge' }, [icon('lock'), el('span', { text: 'Only you (owner) see this' })]);
const moneyBox = (id, value, placeholder = 'Optional') => input(id, { type: 'text', 'data-money': '1', inputmode: 'numeric', value: value ? String(value) : '', placeholder: `₹ ${placeholder}`, maxlength: '9' });

// ---------------------------------------------------------------------------------------------
/** Price of each vehicle of a rig. read() → { vehicleId: typed } */
export function valueBoxes(rigId, prefix = 'as') {
    const list = deps.readVehicles();
    const asset = assetOf(readAssets(), rigId);
    const vs = vehiclesOf(list, rigId);
    const boxes = vs.map((v, i) => [v.id, moneyBox(`${prefix}V${i}`, asset?.values?.[v.id]?.price)]);
    const node = el('div', { class: 'as-block' }, vs.length
        ? boxes.map(([id, b], i) => field(`${prefix}V${i}`, `${vehicleTitle(vs[i], list)}${vs[i].number ? ` · ${vs[i].number}` : ''}`, b))
        : [el('p', { class: 'un-qsub', text: 'Add the vehicles first (Menu → Rigs & vehicles).' })]);
    return { node, read: () => Object.fromEntries(boxes.map(([id, b]) => [id, b.value])) };
}
export function saveValues(app, rigId, typed) {
    const r = setValues(assetOf(readAssets(), rigId), rigId, typed);
    if (r.error) return r;
    return saveAsset(app, r.asset) ? r : { error: 'Could not save. Try again.' };
}

/** Loan: Yes / No, amount, day, bank, remind before. read() → input for setLoan, or null if not answered. */
export function loanBoxes(rigId, prefix = 'as') {
    const loan0 = assetOf(readAssets(), rigId)?.loan;
    const live = loan0 && !loan0.closedOn ? loan0 : null;
    let on = live ? true : assetOf(readAssets(), rigId)?.answers?.loan === 'no' ? false : null;
    let day = live?.day || 5;
    let bank = live?.bank || '';
    let before = live?.before || 3;
    const amount = moneyBox(`${prefix}Amt`, live?.amount, 'every month');
    const other = input(`${prefix}Day`, { type: 'text', inputmode: 'numeric', maxlength: '2', placeholder: '1 to 31', value: DAY_CHOICES.includes(day) ? '' : String(day) });
    const otherField = field(`${prefix}Day`, 'Which day? (1 to 31)', other);
    otherField.hidden = DAY_CHOICES.includes(day);
    const banks = bankNames(readAssets());
    if (bank && !banks.includes(bank)) banks.push(bank);
    const newBank = input(`${prefix}Bank`, { type: 'text', maxlength: '30', placeholder: 'Bank / finance name' });
    const newBankField = field(`${prefix}Bank`, 'New bank / finance', newBank);
    newBankField.hidden = true;
    const box = el('div', { class: 'as-loan' }, [
        field(`${prefix}Amt`, 'EMI amount (₹)', amount),
        el('span', { class: 'tt-mini', text: 'EMI date (day of month)' }),
        radios(`${prefix}DayC`, [...DAY_CHOICES.map((d) => ({ key: String(d), label: String(d) })), { key: 'other', label: 'Other' }], DAY_CHOICES.includes(day) ? String(day) : 'other', (k) => {
            otherField.hidden = k !== 'other';
            if (k === 'other') other.focus(); else day = Number(k);
        }),
        otherField,
        el('span', { class: 'tt-mini', text: 'Bank / finance' }),
        radios(`${prefix}BankC`, [...banks.map((b) => ({ key: b, label: b })), { key: '__new', label: '+ New' }], bank || null, (k) => {
            newBankField.hidden = k !== '__new';
            if (k === '__new') newBank.focus(); else bank = k;
        }),
        newBankField,
        el('span', { class: 'tt-mini', text: 'Remind me' }),
        radios(`${prefix}Before`, BEFORE_CHOICES.map((d) => ({ key: String(d), label: d === 1 ? '1 day before' : `${d} days before` })), String(before), (k) => { before = Number(k); })
    ]);
    box.hidden = on !== true;
    const node = el('div', { class: 'as-block' }, [
        radios(`${prefix}LoanOn`, [{ key: 'yes', label: 'Yes, remind me' }, { key: 'no', label: 'No loan' }], on === null ? null : on ? 'yes' : 'no', (k) => { on = k === 'yes'; box.hidden = !on; }),
        box
    ]);
    return {
        node,
        read: () => {
            if (on === null) return null;
            const d = otherField.hidden ? day : Number(other.value);
            const b = newBankField.hidden ? bank : newBank.value;
            return { on, amount: amount.value, day: d, bank: b, before };
        }
    };
}
export function saveLoan(app, rigId, typed) {
    const r = setLoan(assetOf(readAssets(), rigId), rigId, typed, todayYmd());
    if (r.error) return r;
    return saveAsset(app, r.asset) ? r : { error: 'Could not save. Try again.' };
}

// ---------------------------------------------------------------------------------------------
// Menu → Rigs & vehicles → "Value & loan" (one rig).
export function openMoney(app, rigId) {
    if (!isOwnerOrLocal()) return;
    const sheet = openSheet({ title: 'Value & loan', sub: `${rigName(rigId)} · only you see this`, ic: 'landmark', onClose: () => window.removeEventListener('drillrig:assets-changed', paint) });
    function paint() {
        const vals = valueBoxes(rigId, 'mo');
        const loan = loanBoxes(rigId, 'mo');
        const a = assetOf(readAssets(), rigId);
        const live = a?.loan?.on && !a.loan.closedOn ? a.loan : null;
        const last = live?.paid?.[0];
        sheet.body.replaceChildren(...[
            ownerBadge(),
            el('h3', { class: 'un-q', text: 'What did you pay for each vehicle?' }),
            vals.node,
            el('h3', { class: 'un-q', text: 'Loan EMI reminder' }),
            live ? el('p', { class: 'un-qsub', text: `${live.bank || 'Loan'} · ₹${fmt(live.amount)} on the ${live.day}` }) : null,
            live && last ? el('div', { class: 'as-lastpaid' }, [
                el('span', { text: `Last EMI paid ${shortDay(last.on)} · ₹${fmt(last.amount)}` }),
                rowIcons({ what: 'EMI paid', onDelete: () => app?.confirmDeleteModal?.({
                    title: 'Take back this EMI paid?', subtitle: 'Only if it was marked by mistake',
                    itemLabel: `${shortDay(last.on)} · ₹${fmt(last.amount)}`,
                    message: 'The month shows as due again. Its expense stays in Expenses: delete it there if needed.', confirmBtnLabel: 'Take back',
                    onConfirm: () => {
                        const r = unpayLastEmi(assetOf(readAssets(), rigId), rigId);
                        if (r.error) { sheet.say(r.error); return; }
                        if (saveAsset(app, r.asset)) app?.showToast?.('EMI paid taken back');
                    }
                }) })
            ]) : null,
            loan.node,
            live ? btn('Loan closed (stop reminders)', { cls: 'as-close', ic: 'circle-check', onclick: () => {
                if (!saveAsset(app, closeLoan(a, rigId, todayYmd()).asset)) return;
                app?.showToast?.('Loan closed. No more EMI reminders.');
                paint();
            } }) : null,
            el('div', { class: 'un-foot' }, [
                btn('Cancel', { ic: 'x', onclick: () => sheet.close() }),
                btn('Save', {
                    kind: 'pri', ic: 'check',
                    onclick: () => {
                        const v = saveValues(app, rigId, vals.read());
                        if (v.error) { sheet.say(v.error); return; }
                        const typed = loan.read();
                        if (typed) { const l = saveLoan(app, rigId, typed); if (l.error) { sheet.say(l.error); return; } }
                        sheet.close();
                        app?.showToast?.('Saved');
                    }
                })
            ])
        ].filter(Boolean));
        paintIcons();
    }
    window.addEventListener('drillrig:assets-changed', paint);
    paint();
}

// ---------------------------------------------------------------------------------------------
const readCash = () => storage.getList(STORAGE_KEYS.cash) || [];
export function openEmiPaid(app, rigId) {
    if (!isOwnerOrLocal()) return;
    const a = assetOf(readAssets(), rigId);
    const due = emiDue(a, '9999-12-31') || null; // the first unpaid month, whatever the date
    if (!due) return;
    const today = todayYmd();
    const amount = moneyBox('emiAmt', due.amount, 'amount');
    const day = input('emiOn', { type: 'date', value: today, max: today, class: 'tt-input pp-date' });
    let paidBy = 'bank';
    const tick = el('input', { type: 'checkbox', id: 'emiExp', checked: true });
    const sheet = openSheet({ title: 'EMI paid', sub: `${due.bank || 'Loan'} · ${rigName(rigId)} · due ${shortDay(due.date)}`, ic: 'landmark' });
    sheet.body.append(
        el('div', { class: 'tt-fields is-half' }, [field('emiAmt', 'Amount (₹)', amount), field('emiOn', 'Paid on', day)]),
        el('div', { class: 'tt-block pp-exp' }, [
            el('label', { class: 'pp-tick', for: 'emiExp' }, [tick, el('span', { text: `Add to Expenses (${rigName(rigId)})` })]),
            el('span', { class: 'tt-mini', text: 'Paid by' }),
            seg('emiPaid', PAID_BY, paidBy, (k) => { paidBy = k; })
        ]),
        el('div', { class: 'un-foot' }, [
            btn('Cancel', { ic: 'x', onclick: () => sheet.close() }),
            btn('Save', {
                kind: 'pri', ic: 'check',
                onclick: () => {
                    const r = payEmi(assetOf(readAssets(), rigId), rigId, { month: due.month, on: day.value, amount: amount.value });
                    if (r.error) { sheet.say(r.error); return; }
                    let entry = null;
                    if (tick.checked) {
                        const e = makeEntry({
                            type: 'expense', category: EMI_CAT.key, amount: r.asset.loan.paid[0].amount, paidBy, date: day.value,
                            note: `EMI ${due.bank ? `· ${due.bank} ` : ''}· ${rigName(rigId)}`, rigId: rigId === LOCAL_RIG ? null : rigId
                        }, { me: currentUser() || LOCAL_HOLDER, cats: [...categories(app?.brand), EMI_CAT] });
                        if (e.error) { sheet.say(e.error); return; }
                        entry = e.entry;
                    }
                    if (!saveAsset(app, r.asset)) return;
                    let expOk = true;
                    if (entry) {
                        const list = [entry, ...readCash()];
                        if (app?.saveToStorage) expOk = app.saveToStorage(STORAGE_KEYS.cash, list); else storage.setList(STORAGE_KEYS.cash, list);
                    }
                    sheet.close();
                    app?.showToast?.(`EMI saved${!expOk ? ' · ⚠️ the expense was NOT saved (storage full): add it in Expenses' : entry ? ` · ${inr(entry.amount)} added to Expenses` : ''}`);
                }
            })
        ])
    );
    paintIcons();
}

// ---------------------------------------------------------------------------------------------
function snoozed() { try { return JSON.parse(localStorage.getItem(SNOOZE_KEY) || '{}') || {}; } catch { return {}; } }
/** EMIs to show today, one per rig. */
export function emiCardItems(today) {
    if (!isOwnerOrLocal()) return [];
    const s = snoozed();
    return deps.unitRigs().map((r) => ({ rigId: r.id, due: emiDue(assetOf(readAssets(), r.id), today) }))
        .filter((x) => x.due && !(s[x.rigId] && today < s[x.rigId]));
}

export function initEmiCard(app) {
    if (typeof document === 'undefined') return;
    const after = document.getElementById('readingsCard') || document.getElementById('serviceDueCard') || document.getElementById('unitSetupCard');
    if (!after) return;
    const card = el('div', { class: 'un-card pp-card', id: 'emiCard', hidden: true });
    after.insertAdjacentElement('afterend', card);
    const render = () => {
        const today = todayYmd();
        const items = emiCardItems(today);
        card.hidden = !items.length;
        card.classList.toggle('is-over', items.some((x) => x.due.over));
        if (!items.length) { card.replaceChildren(); return; }
        const x = items[0];
        const d = x.due;
        const multi = deps.unitRigs().length > 1;
        const head = d.over ? `EMI overdue · ${-d.days} day${d.days === -1 ? '' : 's'}` : d.days === 0 ? 'EMI due today' : `EMI due in ${d.days} day${d.days === 1 ? '' : 's'}`;
        card.ntRow = emiRow({ amount: d.amount, date: d.date, bank: d.bank, days: d.days, rig: multi ? rigName(x.rigId) : '', more: items.length - 1 });
        card.replaceChildren(
            el('span', { class: 'un-card-ic' }, [icon('landmark')]),
            el('div', { class: 'un-card-txt' }, [
                el('strong', { text: head }),
                el('small', { text: `${d.bank || 'Loan'}${multi ? ` · ${rigName(x.rigId)}` : ''} — ₹${fmt(d.amount)} on ${shortDay(d.date)}` }),
                items.length > 1 ? el('small', { text: `+${items.length - 1} more` }) : null
            ].filter(Boolean)),
            el('div', { class: 'un-card-acts' }, [
                btn('Paid', { kind: 'pri', onclick: () => openEmiPaid(app, x.rigId) }),
                btn('Later', {
                    onclick: () => {
                        const s = snoozed();
                        const t = new Date(`${today}T00:00:00`); t.setDate(t.getDate() + 1);
                        s[x.rigId] = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
                        try { localStorage.setItem(SNOOZE_KEY, JSON.stringify(s)); } catch { /* ignore */ }
                        render();
                        app?.showToast?.('OK, we will show it again tomorrow');
                    }
                })
            ])
        );
        paintIcons();
    };
    window.addEventListener('drillrig:assets-changed', render);
    onAccessChange?.(() => { try { render(); } catch { /* ignore */ } });
    const orig = app.switchTab?.bind(app);
    if (orig) app.switchTab = (tabId, ...rest) => { const r = orig(tabId, ...rest); if (tabId === 'tab-history') { try { render(); } catch { /* ignore */ } } return r; };
    render();
}
