// Rig units, phase 1b (12 Dec 2026): vehicle papers — insurance, road tax, FC, PUC, permit and the
// owner's own papers, each with its valid-till date.
//   paperBoxes(v, …)        the date boxes of one vehicle (set-up question and vehicle editor)
//   paperChips(v, …)        green / orange / red chips on the vehicles list
//   openPapers(app, …)      "Papers due": all vehicles, nearest date first, Renewed on each
//   openRenew(app, …)       new valid-till date (+1 year in one tap), amount → Expenses (tick ON)
//   initPapersCard(app)     owner card on Bills from 15 days before a date; Later = 3 days
// No photos of papers (owner: no images). Nothing here is printed on bills. Logic: unitMath.js.
import { STORAGE_KEYS, storage } from '../../data/storage.js';
import { isOwnerOrLocal, can, currentUser, onAccessChange } from '../../cloud/access.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { el, btn, field, input, seg, openSheet, label } from '../../ui/sheet.js';
import { rigPick } from '../../ui/rigPick.js';
import { todayYmd } from '../workers/workersMath.js';
import { paperRow } from '../reminders/cardRows.js';
import { makeEntry, PAID_BY, LOCAL_HOLDER, categories, inr } from '../cash/cashMath.js';
import {
    LOCAL_RIG, PAPER_DAYS, papersOf, makePaper, setPapers, paperState, paperWhen, papersDue, nextTill,
    renewPaper, shortYmd, vehicleTitle, vehiclesOf, remindDate
} from './unitMath.js';

// Set by unitsUI (avoids a circular import).
let deps = { readVehicles: () => [], upsert: () => false, unitRigs: () => [{ id: LOCAL_RIG, name: 'Rig 1' }], canSeeVehicles: () => true };
export function setPaperDeps(d) { deps = { ...deps, ...d }; }
const rigName = (id) => deps.unitRigs().find((r) => r.id === id)?.name || 'Rig 1';

const STATE_CLS = { expired: 'is-bad', soon: 'is-warn', ok: 'is-ok', none: 'is-muted' };

/** Papers people add by hand, besides the five on the list. */
const USUAL_PAPERS = ['National permit', 'Goods permit', 'Green tax', 'Speed governor', 'Driving licence', 'Drilling licence'];

/** A date box. On Android an empty one shows nothing at all, so it says "Tap to pick date" (phone check). */
function dateBox(id, value) {
    const box = input(id, { type: 'date', value: value || '', class: 'tt-input pp-date' });
    const wrap = el('div', { class: 'pp-date-wrap' }, [box, el('span', { class: 'pp-date-ph', 'aria-hidden': 'true', text: 'Tap to pick date' })]);
    const paint = () => wrap.classList.toggle('has-val', !!box.value);
    box.addEventListener('input', paint);
    box.addEventListener('change', paint);
    paint();
    return { box, wrap };
}

/** Status chips of a vehicle's dated papers ("Insurance · 12 Mar", "FC · 9 days left", "PUC · expired"). */
export function paperChips(v, list, today = todayYmd()) {
    const ps = papersOf(v, list).filter((p) => p.till); // only dated ones: "not added" ×5 was noise
    if (!ps.length) return null;
    return el('div', { class: 'pp-chips' }, ps.map((p) => {
        const s = paperState(p.till, today);
        const when = s.state === 'ok' ? shortYmd(p.till) : s.state === 'expired' ? 'expired' : s.state === 'none' ? 'not added' : paperWhen(p.till, today);
        return el('span', { class: `tt-pill pp-chip ${STATE_CLS[s.state]}`, text: `${p.label.replace(' (fitness)', '')} · ${when}` });
    }));
}

/**
 * Date boxes for one vehicle's papers, with "+ Other paper". prefix keeps ids unique.
 * Returns { node, read() → [{ key, label, till }] }.
 */
export function paperBoxes(v, list, prefix = 'pp') {
    let papers = papersOf(v, list).map((p) => ({ key: p.key, label: p.label, till: p.till || '' }));
    const rows = el('div', { class: 'pp-boxes' });
    const boxes = new Map();
    const paint = () => {
        rows.replaceChildren(...papers.map((p, i) => {
            const id = `${prefix}${i}`;
            let d = boxes.get(p.key);
            if (!d) { d = dateBox(id, p.till); boxes.set(p.key, d); }
            d.box.id = id;
            return field(id, `${p.label} · valid till`, d.wrap);
        }));
    };
    const name = input(`${prefix}New`, { type: 'text', placeholder: 'e.g. Goods permit', maxlength: '30' });
    const err = el('p', { class: 'tt-msg', role: 'alert', hidden: true });
    // The usual ones are one tap: no keyboard at all (owner, 25 Dec 2026: the page went up and down with it).
    const usual = el('div', { class: 'tt-chips pp-usual' });
    const paintUsual = () => usual.replaceChildren(...USUAL_PAPERS.filter((n) => !papers.some((p) => p.label.toLowerCase() === n.toLowerCase())).map((n) => el('button', { type: 'button', class: 'tt-chip', text: n, onclick: () => addPaper(n) })));
    function addPaper(text) {
        const r = makePaper(text, papers);
        if (r.error) { err.hidden = false; err.textContent = r.error; return; }
        err.hidden = true;
        if (!papers.some((p) => p.key === r.paper.key)) papers = [...papers, { ...r.paper, till: '' }];
        open(false);
        name.value = '';
        paint();
        const row = boxes.get(r.paper.key)?.wrap;
        requestAnimationFrame(() => row?.scrollIntoView?.({ block: 'center' }));
    }
    const add = el('div', { class: 'un-newtype', hidden: true }, [
        el('span', { class: 'tt-mini', text: 'Tap the paper, or type its name' }),
        usual,
        field(`${prefix}New`, 'Name of the paper', name),
        err,
        el('div', { class: 'tt-acts' }, [
            btn('Cancel', { onclick: () => open(false) }),
            btn('Add paper', { kind: 'pri', ic: 'plus', onclick: () => addPaper(name.value) })
        ])
    ]);
    const more = el('button', { type: 'button', class: 'tt-dashed un-newtype-btn', onclick: () => { open(true); add.scrollIntoView?.({ block: 'nearest' }); } }, [icon('plus'), el('span', { text: 'Other paper' })]);
    function open(on) { add.hidden = !on; more.hidden = on; if (on) paintUsual(); else name.blur(); }
    paint();
    const node = el('div', { class: 'pp-block' }, [
        rows,
        more,
        add
    ]);
    return { node, read: () => papers.map((p) => ({ key: p.key, label: p.label, till: boxes.get(p.key)?.box.value || '' })) };
}

/** Save the boxes of paperBoxes() on a vehicle. Returns the saved vehicle, or { error }. */
export function savePaperBoxes(app, v, dates, { asked = true } = {}) {
    const res = setPapers(v, dates, { asked });
    if (res.error) return res;
    return deps.upsert(app, [res.vehicle]) ? res : { error: 'Could not save. Try again.' };
}

// ---------------------------------------------------------------------------------------------
// Papers due: every dated paper, nearest first.
export function openPapers(app, { rigId = null } = {}) {
    if (!deps.canSeeVehicles()) { app?.showToast?.('Ask the owner for access to vehicles.'); return; }
    const rigs = deps.unitRigs();
    let sel = rigId && rigs.some((r) => r.id === rigId) ? rigId : 'all';
    const sheet = openSheet({ title: 'Papers due', sub: 'Nearest date first', ic: 'file-text', onClose: () => window.removeEventListener('drillrig:vehicles-changed', render) });

    function row(x, list, today) {
        const t = vehicleTitle(x.v, list);
        const who = [rigs.length > 1 ? rigName(x.rigId) : null, x.v.number || t].filter(Boolean).join(' · ');
        return el('div', { class: `pp-row is-${x.state}` }, [
            el('div', { class: 'pp-row-txt' }, [
                el('strong', { text: `${x.paper.label} · ${t}` }),
                el('small', { text: who })
            ]),
            el('div', { class: 'pp-row-when' }, [el('b', { text: shortYmd(x.paper.till, true) }), el('small', { text: x.state === 'ok' ? '' : paperWhen(x.paper.till, today) })]),
            btn('Renewed', { cls: 'pp-renew', onclick: () => openRenew(app, { vehicleId: x.v.id, key: x.paper.key }) })
        ]);
    }

    function render() {
        const list = deps.readVehicles();
        const today = todayYmd();
        const ids = sel === 'all' ? rigs.map((r) => r.id) : [sel];
        const all = papersDue(list, ids, today);
        const groups = [
            ['Expired', all.filter((x) => x.state === 'expired'), 'is-bad'],
            [`Within ${PAPER_DAYS} days`, all.filter((x) => x.state === 'soon'), 'is-warn'],
            ['Later', all.filter((x) => x.state === 'ok'), '']
        ].filter((g) => g[1].length);
        const noDate = ids.reduce((n, id) => n + vehiclesOf(list, id).reduce((m, v) => m + papersOf(v, list).filter((p) => !p.till).length, 0), 0);
        sheet.setSub(all.length ? `${all.length} paper${all.length === 1 ? '' : 's'} · nearest date first` : 'No dates yet');
        sheet.body.replaceChildren(...[
            rigs.length > 1 ? rigPick('ppRigSel', [{ key: 'all', label: 'All rigs' }, ...rigs.map((r) => ({ key: r.id, label: r.name }))], sel, (k) => { sel = k; render(); }) : null,
            ...groups.map(([name, rows, cls]) => el('div', { class: `tt-card pp-group ${cls}` }, [label(name, rows.length), ...rows.map((x) => row(x, list, today))])),
            !all.length ? el('p', { class: 'tt-empty', text: 'No paper dates yet. Add them from Menu → Rigs & vehicles (Edit on each vehicle).' }) : null,
            noDate ? el('p', { class: 'tt-note' }, [icon('info'), el('span', { text: `${noDate} paper${noDate === 1 ? '' : 's'} without a date. Add the dates with Edit on each vehicle.` })]) : null,
            el('p', { class: 'tt-note' }, [icon('bell'), el('span', { text: `The owner gets a card on Bills ${PAPER_DAYS} days before each date. Not printed on bills.` })])
        ].filter(Boolean));
        paintIcons();
    }
    window.addEventListener('drillrig:vehicles-changed', render);
    render();
}

// ---------------------------------------------------------------------------------------------
// Renewed: new date, optional amount → Expenses (tick ON, owner 12 Dec 2026).
const canExpense = () => isOwnerOrLocal() || can('expenses');
const readCash = () => storage.getList(STORAGE_KEYS.cash) || [];
const PAPER_CAT = { key: 'vehicle_papers', label: 'Vehicle papers' };

export function openRenew(app, { vehicleId, key }) {
    const v0 = deps.readVehicles().find((x) => x.id === vehicleId);
    if (!v0) return;
    const p = papersOf(v0, deps.readVehicles()).find((x) => x.key === key);
    if (!p) return;
    const today = todayYmd();
    const opts = [
        { key: '12', label: `+1 year · ${shortYmd(nextTill(p.till, today, 12), true)}` },
        { key: '6', label: '+6 months' },
        { key: 'pick', label: 'Pick date' }
    ];
    let choice = '12';
    const { box: pick, wrap: pickWrap } = dateBox('ppTill', nextTill(p.till, today, 12));
    const pickField = field('ppTill', 'New valid till date', pickWrap);
    pickField.hidden = true;
    const amount = input('ppAmt', { 'data-money': '1', type: 'text', inputmode: 'decimal', placeholder: 'Optional', maxlength: '9' });
    let paidBy = 'cash';
    const tick = el('input', { type: 'checkbox', id: 'ppExp', checked: true });
    const expBox = canExpense() ? el('div', { class: 'tt-block pp-exp' }, [
        el('label', { class: 'pp-tick', for: 'ppExp' }, [tick, el('span', { text: `Add to Expenses (${rigName(v0.rigId)})` })]),
        el('span', { class: 'tt-mini', text: 'Paid by' }),
        seg('ppPaid', PAID_BY, paidBy, (k) => { paidBy = k; })
    ]) : null;
    const till = () => (choice === 'pick' ? pick.value : nextTill(p.till, today, Number(choice)));

    const sheet = openSheet({ title: `${p.label} renewed`, sub: `${vehicleTitle(v0, deps.readVehicles())}${v0.number ? ` · ${v0.number}` : ''}`, ic: 'file-check' });
    sheet.body.append(...[
        el('p', { class: 'un-qsub', text: p.till ? `Old date: ${shortYmd(p.till, true)} (${paperWhen(p.till, today)})` : 'No old date.' }),
        el('span', { class: 'tt-mini', text: 'New valid till date' }),
        el('div', { class: 'tt-chips un-chips', role: 'radiogroup' }, opts.map((o) => {
            const r = el('input', { type: 'radio', name: 'ppNext', value: o.key, checked: o.key === choice });
            r.addEventListener('change', () => {
                choice = o.key;
                pickField.hidden = choice !== 'pick';
                if (choice === 'pick') pick.focus();
            });
            return el('label', { class: 'tt-chip' }, [r, el('span', { text: o.key === '6' ? `+6 months · ${shortYmd(nextTill(p.till, today, 6), true)}` : o.label })]);
        })),
        pickField,
        field('ppAmt', 'Amount paid (₹)', amount),
        expBox,
        el('div', { class: 'un-foot' }, [
            btn('Cancel', { ic: 'x', onclick: () => sheet.close() }),
            btn('Save', {
                kind: 'pri', ic: 'check',
                onclick: () => {
                    const v = deps.readVehicles().find((x) => x.id === vehicleId);
                    const res = renewPaper(v, key, { till: till(), amount: amount.value, label: p.label });
                    if (res.error) { sheet.say(res.error); return; }
                    let entry = null;
                    const amt = Number(String(amount.value).replace(/[,₹\s]/g, ''));
                    if (amount.value.trim() && !(amt > 0)) { sheet.say('Enter the amount in rupees, or leave it empty.'); return; }
                    if (amt > 0 && expBox && tick.checked) {
                        const e = makeEntry({
                            type: 'expense', category: PAPER_CAT.key, amount: amt, paidBy, date: today,
                            note: `${p.label} · ${vehicleTitle(v, deps.readVehicles())}${v.number ? ` · ${v.number}` : ''}`,
                            rigId: v.rigId === LOCAL_RIG ? null : v.rigId
                        }, { me: currentUser() || LOCAL_HOLDER, cats: [...categories(app?.brand), PAPER_CAT] });
                        if (e.error) { sheet.say(e.error); return; }
                        entry = e.entry;
                    }
                    if (!deps.upsert(app, [res.vehicle])) return;
                    let expOk = true;
                    if (entry) {
                        const list = [entry, ...readCash()];
                        if (app?.saveToStorage) expOk = app.saveToStorage(STORAGE_KEYS.cash, list); else storage.setList(STORAGE_KEYS.cash, list);
                    }
                    sheet.close();
                    app?.showToast?.(`${p.label} valid till ${shortYmd(till(), true)}${!expOk ? ' · ⚠️ the expense was NOT saved (storage full): add it in Expenses' : entry ? ` · ${inr(entry.amount)} added to Expenses` : ''}`);
                }
            })
        ])
    ].filter(Boolean));
    paintIcons();
}

// ---------------------------------------------------------------------------------------------
// Owner card on Bills: papers expired or due within PAPER_DAYS. "Later" hides it for 3 days.
const SNOOZE_KEY = 'borebill_papers_later';
const snoozedTill = () => { try { return localStorage.getItem(SNOOZE_KEY) || ''; } catch { return ''; } };

export function paperCardItems(today = todayYmd()) {
    if (!isOwnerOrLocal()) return [];
    if (snoozedTill() && today < snoozedTill()) return [];
    return papersDue(deps.readVehicles(), deps.unitRigs().map((r) => r.id), today).filter((x) => x.state !== 'ok');
}

export function initPapersCard(app) {
    if (typeof document === 'undefined') return;
    const after = document.getElementById('unitSetupCard');
    if (!after) return;
    const card = el('div', { class: 'un-card pp-card', id: 'paperDueCard', hidden: true });
    after.insertAdjacentElement('afterend', card);
    const render = () => {
        const today = todayYmd();
        const items = paperCardItems(today);
        card.hidden = !items.length;
        if (!items.length) { card.replaceChildren(); return; }
        const list = deps.readVehicles();
        const multi = deps.unitRigs().length > 1;
        const lines = items.slice(0, 3).map((x) => `${x.paper.label.replace(' (fitness)', '')} · ${vehicleTitle(x.v, list)}${multi ? ` (${rigName(x.rigId)})` : ''} — ${paperWhen(x.paper.till, today)}`);
        if (items.length > 3) lines.push(`+${items.length - 3} more`);
        // Its row on the Notifications page: a tap opens that one paper; Tomorrow there hides the papers till tomorrow.
        const tomorrow = () => { try { localStorage.setItem(SNOOZE_KEY, remindDate('tomorrow', todayYmd())); } catch { /* ignore */ } render(); };
        card.ntRow = paperRow(items.map((x) => ({ label: x.paper.label, days: x.days, till: x.paper.till, vehicle: vehicleTitle(x.v, list), number: x.v.number, rig: multi ? rigName(x.rigId) : '' })));
        items.forEach((x, i) => { (card.ntRow.list?.[i] || card.ntRow).go = () => openPaperQuick(app, x, { onTomorrow: tomorrow }); });
        card.replaceChildren(
            el('span', { class: 'un-card-ic' }, [icon('file-text')]),
            el('div', { class: 'un-card-txt' }, [
                el('strong', { text: items.length === 1 ? '1 paper needs attention' : `${items.length} papers need attention` }),
                ...lines.map((t) => el('small', { text: t }))
            ]),
            el('div', { class: 'un-card-acts' }, [
                btn('Open papers', { kind: 'pri', onclick: () => openPapers(app) }),
                btn('Later', {
                    onclick: () => {
                        try { localStorage.setItem(SNOOZE_KEY, remindDate('3days', today)); } catch { /* ignore */ }
                        render();
                        app?.showToast?.('OK, we will show it again in 3 days');
                    }
                })
            ])
        );
        paintIcons();
    };
    window.addEventListener('drillrig:vehicles-changed', render);
    onAccessChange?.(() => { try { render(); } catch { /* ignore */ } });
    const orig = app.switchTab?.bind(app);
    if (orig) app.switchTab = (tabId, ...rest) => { const r = orig(tabId, ...rest); if (tabId === 'tab-history') { try { render(); } catch { /* ignore */ } } return r; };
    app.openPapers = (opts) => openPapers(app, opts);
    render();
}

// ---------------------------------------------------------------------------------------------
// Top display slide (owner picked on canvas, 14 Dec 2026): insurance, FC, permit and road tax that
// are expired or due within 30 days. Not hidden by the card's "Later" — only by renewing, or by
// "Tomorrow" in the sheet below (that day only). Text + badge: headerAlerts.js.
export function paperSlideItems(today = todayYmd()) {
    if (!isOwnerOrLocal()) return [];
    try { return papersDue(deps.readVehicles(), deps.unitRigs().map((r) => r.id), today); } catch { return []; }
}
export const paperListForSlide = () => deps.readVehicles();

/** Tap on the slide with one paper: what it is, how late, and Renewed (the same Renew form). */
export function openPaperQuick(app, x, { onTomorrow } = {}) {
    const today = todayYmd();
    const list = deps.readVehicles();
    const v = list.find((y) => y.id === x.v.id) || x.v;
    const p = papersOf(v, list).find((y) => y.key === x.paper.key) || x.paper;
    const s = paperState(p.till, today);
    const multi = deps.unitRigs().length > 1;
    const sheet = openSheet({
        title: p.label,
        sub: [v.number || vehicleTitle(v, list), multi ? rigName(v.rigId) : null].filter(Boolean).join(' · '),
        ic: 'file-text'
    });
    const when = paperWhen(p.till, today);
    sheet.body.append(
        el('div', { class: `pq-status is-${s.state}` }, [
            el('strong', { text: when.charAt(0).toUpperCase() + when.slice(1) }),
            el('small', { text: `${s.state === 'expired' ? 'Was valid till' : 'Valid till'} ${shortYmd(p.till, true)}` })
        ]),
        el('div', { class: 'pq-acts' }, [
            btn('Tomorrow', { ic: 'alarm-clock', onclick: () => { onTomorrow?.(); sheet.close(); app?.showToast?.('OK, we will show it again tomorrow'); } }),
            btn('Papers', { ic: 'file-text', onclick: () => { sheet.close(); openPapers(app, { rigId: v.rigId }); } })
        ]),
        btn('Renewed — new date', { kind: 'pri', ic: 'check', cls: 'pq-renew', onclick: () => { sheet.close(); openRenew(app, { vehicleId: v.id, key: p.key }); } })
    );
    paintIcons();
    return sheet;
}
