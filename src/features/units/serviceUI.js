// Rig units, phase 1c (12 Dec 2026): service by km / hours.
//   serviceBoxes(v, …)       "Remind me?" + each service (every …, last service at) — set-up and editor
//   serviceChips(v, …)       service status chips on the vehicles list
//   openService(app, …)      Service list: Over / Soon / Later / last service not added, "Done" on each
//   openServiceDone(app, …)  reading + date + what was done + amount → Expenses (tick ON, like papers)
//   openReadings(app, …)     one screen: km / hrs of every vehicle of a rig
//   initServiceCards(app)    owner cards on Bills: "N services due", "Update readings" (week / month)
// Owner's choices (12 Dec 2026): soon = last 10% of the interval; lorry 10,000 km, bike 3,000 km,
// deck engine 250 hrs, compressor 500 hrs, compressor engine 250 hrs; readings every month.
// Nothing here is printed on bills. Logic: unitMath.js.
import { STORAGE_KEYS, storage } from '../../data/storage.js';
import { isOwnerOrLocal, can, currentUser, onAccessChange } from '../../cloud/access.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { rigSlot } from '../../ui/rigArt.js';
import { compSlot } from '../../ui/compressorArt.js';
import { el, btn, field, input, seg, openSheet, label } from '../../ui/sheet.js';
import { rigNames, rigPick } from '../../ui/rigPick.js';
import { todayYmd } from '../workers/workersMath.js';
import { readingsRow, serviceRow } from '../reminders/cardRows.js';
import { makeEntry, PAID_BY, LOCAL_HOLDER, categories, inr } from '../cash/cashMath.js';
import {
    readingFar,
    LOCAL_RIG, EVERY_CHOICES, typeOf, servicesOf, serviceKey, serviceState, serviceWhen, servicesDue, serviceDone,
    setReading, readingsDue, lastReadOn, vehicleTitle, unitOf, makeUnit, remindDate,
    readingText, shortYmd, readingRows
} from './unitMath.js';

let deps = { readVehicles: () => [], upsert: () => false, unitRigs: () => [{ id: LOCAL_RIG, name: 'Rig 1' }], canSeeVehicles: () => true };
export function setServiceDeps(d) { deps = { ...deps, ...d }; }
const rigName = (id) => deps.unitRigs().find((r) => r.id === id)?.name || 'Rig 1';
const fmt = (n) => Number(n).toLocaleString('en-IN');
const STATE_CLS = { over: 'is-bad', soon: 'is-warn', ok: 'is-ok', none: 'is-muted' };

/** Radio chips (same look as the rest of the units screens). */
function radios(name, options, value, onChange) {
    return el('div', { class: 'tt-chips un-chips', role: 'radiogroup' }, options.map((o) => {
        const r = el('input', { type: 'radio', name, value: o.key, checked: o.key === value });
        r.addEventListener('change', () => onChange(o.key));
        return el('label', { class: 'tt-chip' }, [r, el('span', { text: o.label })]);
    }));
}
const numBox = (id, value, placeholder) => input(id, { type: 'text', inputmode: 'decimal', value: value === null || value === undefined ? '' : String(value), placeholder, maxlength: '9' });

/** Status chips of the tracked services of a vehicle ("Deck engine · 12 hrs over"). */
export function serviceChips(v) {
    if (!v?.service?.on) return null;
    const items = v.service.items || [];
    if (!items.length) return null;
    return el('div', { class: 'pp-chips' }, items.map((it) => {
        const s = serviceState(v, it);
        return el('span', { class: `tt-pill pp-chip ${STATE_CLS[s.state]}`, text: `${it.label} · ${s.state === 'none' ? 'add last service' : serviceWhen(v, it)}` });
    }));
}

// ---------------------------------------------------------------------------------------------
/**
 * "Remind me?" + the services of one vehicle. Returns { node, read() → { on, items } | null }.
 * read() is null when Yes / No was not picked (the set-up then treats it as skipped).
 */
export function serviceBoxes(v, list, prefix = 'sv') {
    const t = typeOf(v, list);
    let on = v?.service ? !!v.service.on : null;
    let items = servicesOf(v, list).map((x) => ({ ...x, lastAt: x.last?.at ?? '' }));
    const host = el('div', { class: 'sv-items' });
    const inputs = new Map(); // key → { every(), last }
    let asking = null; // key of the service whose "Remove?" warning is open

    function itemCard(it, i) {
        // Any service can be removed (owner 20 Dec 2026), after a warning.
        if (asking === it.key) {
            return el('div', { class: 'tt-card sv-card sv-ask', role: 'alert' }, [
                el('strong', { text: `Remove ${it.label}?` }),
                el('p', { class: 'tt-mini', text: 'Its reminders stop and its service history on this vehicle is removed. You can add it again later.' }),
                el('div', { class: 'tt-acts' }, [
                    btn('Cancel', { onclick: () => { asking = null; paint(); } }),
                    btn('Remove', { kind: 'danger', ic: 'trash-2', onclick: () => { keepTyped(); items = items.filter((x) => x.key !== it.key); asking = null; paint(); } })
                ])
            ]);
        }
        const choices = EVERY_CHOICES[it.meter];
        let pick = choices.includes(it.every) ? String(it.every) : 'other';
        const other = numBox(`${prefix}O${i}`, pick === 'other' ? it.every : '', `e.g. ${choices[1]}`);
        const otherField = field(`${prefix}O${i}`, `Every how many ${it.meter}?`, other);
        otherField.hidden = pick !== 'other';
        const last = numBox(`${prefix}L${i}`, it.lastAt, it.meter === 'km' ? 'e.g. 60000' : 'e.g. 7000');
        inputs.set(it.key, { every: () => (pick === 'other' ? other.value : pick), last });
        const nowR = v?.[it.meter] ? `Meter now: ${readingText(v[it.meter], it.meter)}` : null;
        return el('div', { class: 'tt-card sv-card' }, [
            el('div', { class: 'sv-head' }, [
                el('strong', { text: `${it.label} (${it.meter})` }),
                el('button', { type: 'button', class: 'sv-x', 'aria-label': `Remove ${it.label}`, onclick: () => { keepTyped(); asking = it.key; paint(); } }, [icon('trash-2')])
            ]),
            el('span', { class: 'tt-mini', text: 'Service every' }),
            radios(`${prefix}E${i}`, [...choices.map((c) => ({ key: String(c), label: `${fmt(c)} ${it.meter}` })), { key: 'other', label: 'Other' }], pick, (k) => {
                pick = k;
                otherField.hidden = k !== 'other';
                if (k === 'other') other.focus();
            }),
            otherField,
            field(`${prefix}L${i}`, `Last service at (${it.meter})`, last, nowR || 'Reading on the meter at the last service')
        ]);
    }

    // + Another service
    const meters = t.meters;
    let newMeter = meters[0] || 'km';
    const newName = input(`${prefix}New`, { type: 'text', placeholder: 'e.g. Hydraulic oil, Belts', maxlength: '40' });
    const newErr = el('p', { class: 'tt-msg', role: 'alert', hidden: true });
    const addBox = el('div', { class: 'un-newtype', hidden: true }, [
        field(`${prefix}New`, 'Name of the service', newName),
        meters.length > 1 ? el('span', { class: 'tt-mini', text: 'By which meter?' }) : null,
        meters.length > 1 ? radios(`${prefix}NewM`, meters.map((m) => ({ key: m, label: m === 'km' ? 'Km' : 'Hours' })), newMeter, (k) => { newMeter = k; }) : null,
        newErr,
        el('div', { class: 'tt-acts' }, [
            btn('Cancel', { onclick: () => { addBox.hidden = true; } }),
            btn('Add service', {
                kind: 'pri', ic: 'plus',
                onclick: () => {
                    const name = newName.value.replace(/\s+/g, ' ').trim();
                    if (!name) { newErr.hidden = false; newErr.textContent = 'Type the name of the service.'; return; }
                    keepTyped();
                    const key = serviceKey(name);
                    if (!items.some((x) => x.key === key)) items = [...items, { key, label: name.slice(0, 40), meter: newMeter, every: EVERY_CHOICES[newMeter][1], lastAt: '' }];
                    newErr.hidden = true;
                    newName.value = '';
                    addBox.hidden = true;
                    paint();
                }
            })
        ].filter(Boolean))
    ].filter(Boolean));
    const addBtn = el('button', { type: 'button', class: 'tt-dashed un-newtype-btn', onclick: () => { addBox.hidden = false; newName.focus(); } }, [icon('plus'), el('span', { text: 'Another service' })]);

    /** Keep what was typed when the list is drawn again. */
    function keepTyped() {
        items = items.map((x) => {
            const i = inputs.get(x.key);
            if (!i) return x;
            const ev = Number(String(i.every()).replace(/,/g, ''));
            return { ...x, every: ev > 0 ? ev : x.every, lastAt: i.last.value };
        });
    }
    function paint() {
        inputs.clear();
        host.hidden = on !== true;
        addBtn.hidden = on !== true;
        if (on !== true) { addBox.hidden = true; host.replaceChildren(); return; }
        host.replaceChildren(...items.map((it, i) => itemCard(it, i)));
        paintIcons();
    }
    const node = el('div', { class: 'sv-block' }, [
        radios(`${prefix}On`, [{ key: 'yes', label: 'Yes, remind me' }, { key: 'no', label: 'No' }], on === null ? null : on ? 'yes' : 'no', (k) => { on = k === 'yes'; paint(); }),
        host, addBtn, addBox
    ]);
    paint();
    return {
        node,
        read: () => {
            if (on === null) return null;
            if (!on) return { on: false, items: [] };
            keepTyped();
            return { on: true, items: items.map((x) => ({ key: x.key, label: x.label, meter: x.meter, every: x.every, lastAt: x.lastAt === '' ? null : x.lastAt })) };
        }
    };
}

// ---------------------------------------------------------------------------------------------
// Service list.
export function openService(app, { rigId = null } = {}) {
    if (!deps.canSeeVehicles()) { app?.showToast?.('Ask the owner for access to vehicles.'); return; }
    const rigs = deps.unitRigs();
    let sel = rigId && rigs.some((r) => r.id === rigId) ? rigId : 'all';
    const sheet = openSheet({ title: 'Service', sub: 'Most urgent first', ic: 'wrench', onClose: () => window.removeEventListener('drillrig:vehicles-changed', render) });

    function row(x, list) {
        const who = [rigs.length > 1 ? rigName(x.rigId) : null, vehicleTitle(x.v, list), x.v.number || null].filter(Boolean).join(' · ');
        const right = x.state === 'none' ? 'add last service' : serviceWhen(x.v, x.item);
        return el('div', { class: `pp-row is-${x.state === 'over' ? 'expired' : x.state}` }, [
            x.v.type === 'compressor' ? compSlot('pp-row-art', x.v, 30) : rigSlot('pp-row-art', x.v.rigId, 30, typeOf(x.v, list).ic), // the vehicle's own picture (compressor, lorry, …)
            el('div', { class: 'pp-row-txt' }, [
                el('strong', { text: x.item.label }),
                el('small', { text: `${who} · every ${fmt(x.item.every)} ${x.item.meter}${x.next ? ` · due at ${fmt(x.next)}` : ''}` })
            ]),
            el('div', { class: 'pp-row-when' }, [el('small', { text: right })]),
            btn('Done', { cls: 'pp-renew', onclick: () => openServiceDone(app, { vehicleId: x.v.id, key: x.item.key }) })
        ]);
    }

    function render() {
        const list = deps.readVehicles();
        const ids = sel === 'all' ? rigs.map((r) => r.id) : [sel];
        const all = servicesDue(list, ids);
        const groups = [
            ['Over', all.filter((x) => x.state === 'over'), 'is-bad'],
            ['Soon', all.filter((x) => x.state === 'soon'), 'is-warn'],
            ['Later', all.filter((x) => x.state === 'ok'), ''],
            ['Last service not added', all.filter((x) => x.state === 'none'), '']
        ].filter((g) => g[1].length);
        const due = all.filter((x) => x.state === 'over' || x.state === 'soon').length;
        sheet.setSub(all.length ? (due ? `${due} due · most urgent first` : 'Nothing due') : 'No service tracked yet');
        sheet.body.replaceChildren(...[
            rigs.length > 1 ? rigPick('svRigSel', [{ key: 'all', label: 'All rigs' }, ...rigs.map((r) => ({ key: r.id, label: r.name }))], sel, (k) => { sel = k; render(); }) : null,
            btn('Update readings', { kind: 'soft', ic: 'gauge', cls: 'pp-open', onclick: () => openReadings(app, { rigId: sel === 'all' ? null : sel }) }),
            ...groups.map(([name, rows, cls]) => el('div', { class: `tt-card pp-group ${cls}` }, [label(name, rows.length), ...rows.map((x) => row(x, list))])),
            !all.length ? el('p', { class: 'tt-empty', text: 'No service tracked yet. Turn it on with Edit on each vehicle, or in Set-up questions.' }) : null,
            el('p', { class: 'tt-note' }, [icon('info'), el('span', { text: 'Soon = in the last 10% before the service (1,000 km of 10,000 km, 25 hrs of 250 hrs). Not printed on bills.' })])
        ].filter(Boolean));
        paintIcons();
    }
    window.addEventListener('drillrig:vehicles-changed', render);
    render();
}

// ---------------------------------------------------------------------------------------------
// Service done: reading, date, what was done, amount → Expenses (tick ON).
const canExpense = () => isOwnerOrLocal() || can('expenses');
const readCash = () => storage.getList(STORAGE_KEYS.cash) || [];
const SERVICE_CAT = { key: 'vehicle_service', label: 'Vehicle service' };
const DONE_KM = ['Engine oil', 'Oil filter', 'Fuel filter', 'Air filter', 'Greasing'];
const DONE_COMP = ['Air end oil', 'Oil filter', 'Air filter', 'Separator'];

export function openServiceDone(app, { vehicleId, key }) {
    const v0 = deps.readVehicles().find((x) => x.id === vehicleId);
    const it = v0?.service?.items?.find((x) => x.key === key);
    if (!it) return;
    const today = todayYmd();
    const cur = v0[it.meter];
    const at = numBox('svAt', cur?.now ?? '', it.meter === 'km' ? 'e.g. 70000' : 'e.g. 1450');
    const day = input('svOn', { type: 'date', value: today, max: today, class: 'tt-input pp-date' });
    const done = new Set();
    const opts = v0.type === 'compressor' ? DONE_COMP : DONE_KM;
    const doneChips = el('div', { class: 'tt-chips un-chips', role: 'group' }, opts.map((o) => {
        const c = el('input', { type: 'checkbox', name: 'svDone', value: o });
        c.addEventListener('change', () => { if (c.checked) done.add(o); else done.delete(o); });
        return el('label', { class: 'tt-chip' }, [c, el('span', { text: o })]);
    }));
    const note = input('svNote', { type: 'text', maxlength: '120', placeholder: 'Optional (mechanic, parts …)' });
    const amount = input('svAmt', { 'data-money': '1', type: 'text', inputmode: 'decimal', placeholder: 'Optional', maxlength: '9' });
    let paidBy = 'cash';
    const tick = el('input', { type: 'checkbox', id: 'svExp', checked: true });
    const expBox = canExpense() ? el('div', { class: 'tt-block pp-exp' }, [
        el('label', { class: 'pp-tick', for: 'svExp' }, [tick, el('span', { text: `Add to Expenses (${rigName(v0.rigId)})` })]),
        el('span', { class: 'tt-mini', text: 'Paid by' }),
        seg('svPaid', PAID_BY, paidBy, (k) => { paidBy = k; })
    ]) : null;
    const nextLine = el('p', { class: 'sv-next' });
    const paintNext = () => {
        const n = Number(String(at.value).replace(/,/g, ''));
        nextLine.textContent = n > 0 ? `Next ${it.label.toLowerCase()} at ${fmt(n + it.every)} ${it.meter} (${fmt(n)} + ${fmt(it.every)})` : '';
    };
    at.addEventListener('input', paintNext);

    let sureOf = null; // a reading far above the meter that was said once
    const sheet = openSheet({ title: 'Service done', sub: `${vehicleTitle(v0, deps.readVehicles())} · ${it.label}`, ic: 'wrench' });
    sheet.body.append(...[
        el('p', { class: 'un-qsub', text: it.last ? `Last: ${fmt(it.last.at)} ${it.meter} on ${shortYmd(it.last.on, true)} · every ${fmt(it.every)} ${it.meter}` : `Every ${fmt(it.every)} ${it.meter}` }),
        el('div', { class: 'tt-fields is-half' }, [field('svAt', `Reading at service (${it.meter})`, at), field('svOn', 'Date', day)]),
        el('span', { class: 'tt-mini', text: 'What was done (optional)' }),
        doneChips,
        field('svNote', 'Note', note),
        field('svAmt', 'Amount paid (₹)', amount),
        expBox,
        nextLine,
        el('div', { class: 'un-foot' }, [
            btn('Cancel', { ic: 'x', onclick: () => sheet.close() }),
            btn('Save', {
                kind: 'pri', ic: 'check',
                onclick: () => {
                    const v = deps.readVehicles().find((x) => x.id === vehicleId);
                    const amt = Number(String(amount.value).replace(/[,₹\s]/g, ''));
                    if (amount.value.trim() && !(amt > 0)) { sheet.say('Enter the amount in rupees, or leave it empty.'); return; }
                    // The meter goes up to this reading: one digit too many would stay for good.
                    if (sureOf !== at.value && readingFar(v, it.meter, at.value)) { sureOf = at.value; sheet.say(`${at.value} ${it.meter} is far more than the meter now (${fmt(v[it.meter].now)}). Check it, or tap Save again to keep it.`); at.focus(); return; }
                    const res = serviceDone(v, key, { at: at.value, on: day.value, amount: amount.value, done: [...done], note: note.value });
                    if (res.error) { sheet.say(res.error); return; }
                    let entry = null;
                    if (amt > 0 && expBox && tick.checked) {
                        const e = makeEntry({
                            type: 'expense', category: SERVICE_CAT.key, amount: amt, paidBy, date: day.value || today,
                            note: `${it.label} · ${vehicleTitle(v, deps.readVehicles())}${v.number ? ` · ${v.number}` : ''}${done.size ? ` · ${[...done].join(', ')}` : ''}`,
                            rigId: v.rigId === LOCAL_RIG ? null : v.rigId
                        }, { me: currentUser() || LOCAL_HOLDER, cats: [...categories(app?.brand), SERVICE_CAT] });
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
                    app?.showToast?.(`Saved. Next at ${fmt(res.next)} ${it.meter}${!expOk ? ' · ⚠️ the expense was NOT saved (storage full): add it in Expenses' : entry ? ` · ${inr(entry.amount)} added to Expenses` : ''}`);
                }
            })
        ])
    ].filter(Boolean));
    paintNext();
    paintIcons();
}

// ---------------------------------------------------------------------------------------------
// Update readings: every meter of a rig on one screen. Several rigs: "Which rig?" on top; what was typed
// for one rig stays while another one is open, and Save keeps all of it.
export function openReadings(app, { rigId } = {}) {
    const list0 = deps.readVehicles();
    const today = todayYmd();
    const all = deps.unitRigs();
    const rigs = all.filter((r) => readingRows(list0, r.id).length); // rigs with a meter to read
    const due = new Set(rigs.filter((r) => readingsDue(list0, r.id, today)).map((r) => r.id));
    let rid = (rigId && all.find((r) => r.id === rigId)?.id) || [...due][0] || (rigs[0] || all[0]).id;
    const typed = new Map(); // "vehicle|km" → what is in its box, for every rig opened here
    const warned = new Set(); // boxes that said "less than last time" once
    const key = (r) => `${r.v.id}|${r.m}`;
    const sheet = openSheet({ title: 'Update readings', sub: '', ic: 'gauge' });

    function save() {
        const byId = new Map(deps.readVehicles().map((v) => [v.id, v]));
        const changed = new Map();
        const seen = new Set();
        for (const g of rigs) {
            for (const r of readingRows(list0, g.id)) { // a compressor's hours come from work details: not asked
                const text = (typed.get(key(r)) || '').trim();
                const v = changed.get(r.v.id) || byId.get(r.v.id);
                if (!text || !v) continue;
                const res = setReading(v, r.m, text, { force: warned.has(key(r)) });
                if (res.error) {
                    warned.add(key(r));
                    if (rid !== g.id) { rid = g.id; render(); }
                    sheet.say(`${vehicleTitle(v, deps.readVehicles())} ${r.m}: ${text} is ${res.error === 'lower' ? 'less' : 'far more'} than last time (${fmt(res.last)}). Check it, or tap Save again to keep it.`);
                    sheet.body.querySelector(`[data-read="${key(r)}"]`)?.focus();
                    return;
                }
                seen.add(g.id);
                if (res.vehicle !== v) changed.set(r.v.id, res.vehicle);
            }
        }
        if (!seen.size) seen.add(rid);
        const recs = [...changed.values()];
        for (const id of seen) { const u = unitOf(deps.readVehicles(), id); if (u?.readLater) recs.push(makeUnit(id, { readLater: null }, u)); }
        if (recs.length && !deps.upsert(app, recs)) return;
        sheet.close();
        app?.showToast?.(changed.size ? `Readings saved (${changed.size} vehicle${changed.size === 1 ? '' : 's'})` : 'Nothing changed');
    }

    function render() {
        sheet.setSub(all.length > 1 ? `${rigName(rid)} · km and hour meters today` : 'Km and hour meters today');
        const rows = readingRows(list0, rid);
        const pick = rigs.length > 1 ? rigPick('rdRig', rigs.map((r) => ({ key: r.id, label: r.name, ...(due.has(r.id) ? { sub: 'Reading due' } : {}) })), rid, (k) => { rid = k; sheet.say(''); render(); }) : null;
        if (!rows.length) {
            sheet.body.replaceChildren(...[pick, el('p', { class: 'tt-empty', text: 'No vehicle with a meter yet. Add them in Menu → Rigs & vehicles.' })].filter(Boolean));
            paintIcons();
            return;
        }
        sheet.body.replaceChildren(...[
            pick,
            ...rows.map((r, i) => {
                const last = r.v[r.m];
                const box = numBox(`rd${i}`, typed.get(key(r)) || '', last ? String(last.now) : (r.m === 'km' ? 'km now' : 'hrs now'));
                box.dataset.read = key(r);
                box.addEventListener('input', () => typed.set(key(r), box.value));
                return field(`rd${i}`, `${vehicleTitle(r.v, list0)} · ${r.m}`, box, last ? `Last: ${readingText(last, r.m)} on ${shortYmd(last.on, true)}` : 'No reading yet');
            }),
            el('p', { class: 'tt-note' }, [icon('info'), el('span', { text: 'Leave a box empty if you do not know.' })]),
            el('div', { class: 'un-foot' }, [
                btn('Later', { ic: 'clock', onclick: () => { readLater(app, [rid, ...due]); sheet.close(); } }),
                btn('Save readings', { kind: 'pri', ic: 'check', onclick: save })
            ])
        ].filter(Boolean));
        paintIcons();
    }
    render();
}

/** "Later": ask again tomorrow, for every rig that is due (12 rigs = one tap, not twelve). */
function readLater(app, rigIds) {
    const list = deps.readVehicles();
    const till = remindDate('tomorrow', todayYmd());
    deps.upsert(app, [...new Set(rigIds)].map((id) => makeUnit(id, { readLater: till }, unitOf(list, id))));
    app?.showToast?.('OK, we will ask again tomorrow');
}

// ---------------------------------------------------------------------------------------------
// Bills cards (owner): services due, and the reading reminder.
const SNOOZE_KEY = 'borebill_service_later';
const snoozedTill = () => { try { return localStorage.getItem(SNOOZE_KEY) || ''; } catch { return ''; } };

export function serviceCardItems(today = todayYmd()) {
    if (!isOwnerOrLocal()) return [];
    if (snoozedTill() && today < snoozedTill()) return [];
    return servicesDue(deps.readVehicles(), deps.unitRigs().map((r) => r.id)).filter((x) => x.state === 'over' || x.state === 'soon');
}
export function readingsCardRigs(today = todayYmd()) {
    if (!isOwnerOrLocal()) return [];
    const list = deps.readVehicles();
    return deps.unitRigs().filter((r) => readingsDue(list, r.id, today));
}

export function initServiceCards(app) {
    if (typeof document === 'undefined') return;
    const after = document.getElementById('paperDueCard') || document.getElementById('unitSetupCard');
    if (!after) return;
    const card = el('div', { class: 'un-card pp-card', id: 'serviceDueCard', hidden: true });
    const rcard = el('div', { class: 'un-card', id: 'readingsCard', hidden: true });
    after.insertAdjacentElement('afterend', card);
    card.insertAdjacentElement('afterend', rcard);
    const render = () => {
        const today = todayYmd();
        const list = deps.readVehicles();
        const multi = deps.unitRigs().length > 1;
        const items = serviceCardItems(today);
        card.hidden = !items.length;
        if (items.length) {
            const lines = items.slice(0, 3).map((x) => `${x.item.label} · ${vehicleTitle(x.v, list)}${multi ? ` (${rigName(x.rigId)})` : ''} — ${serviceWhen(x.v, x.item)}`);
            if (items.length > 3) lines.push(`+${items.length - 3} more`);
            card.ntRow = serviceRow(items.map((x) => ({ label: x.item.label, left: x.left ?? 0, meter: x.item.meter, vehicle: vehicleTitle(x.v, list), rig: multi ? rigName(x.rigId) : '', compressor: x.v.type === 'compressor' })));
            // A compressor comes in its own colour, as everywhere else.
            items.forEach((x, i) => { if (x.v.type === 'compressor') (card.ntRow.list?.[i] || card.ntRow).pic = compSlot('nr-pic', x.v, 36); });
            card.replaceChildren(
                // All due ones on the compressor: its picture; else the service spanner.
                items.every((x) => x.v.type === 'compressor') ? compSlot('un-card-ic', items[0].v, 30) : el('span', { class: 'un-card-ic' }, [icon('wrench')]),
                el('div', { class: 'un-card-txt' }, [el('strong', { text: items.length === 1 ? '1 service due' : `${items.length} services due` }), ...lines.map((t) => el('small', { text: t }))]),
                el('div', { class: 'un-card-acts' }, [
                    btn('Open service', { kind: 'pri', onclick: () => openService(app) }),
                    btn('Later', { onclick: () => { try { localStorage.setItem(SNOOZE_KEY, remindDate('3days', today)); } catch { /* ignore */ } render(); app?.showToast?.('OK, we will show it again in 3 days'); } })
                ])
            );
        } else card.replaceChildren();
        const rigs = readingsCardRigs(today);
        rcard.hidden = !rigs.length;
        if (rigs.length) {
            const r = rigs[0];
            const many = rigs.length > 1;
            const last = lastReadOn(list, r.id);
            const how = unitOf(list, r.id)?.answers?.readings === 'week' ? 'Weekly' : 'Monthly';
            const what = many ? `${rigNames(rigs.map((x) => x.name))}: km / hrs reading is due.` : `${how} km / hrs reading is due${last ? ` (last ${shortYmd(last, true)})` : ''}.`;
            rcard.ntRow = readingsRow({ rigs: rigs.map((x) => x.name), how, last: many ? '' : last });
            rcard.replaceChildren(
                el('span', { class: 'un-card-ic' }, [icon('gauge')]),
                el('div', { class: 'un-card-txt' }, [
                    el('strong', { text: `Update readings · ${many ? `${rigs.length} rigs` : r.name}` }),
                    el('small', { text: `${what} Service reminders need it.` })
                ]),
                el('div', { class: 'un-card-acts' }, [
                    btn('Update now', { kind: 'pri', onclick: () => openReadings(app, { rigId: r.id }) }),
                    btn('Later', { onclick: () => readLater(app, rigs.map((x) => x.id)) })
                ])
            );
        } else rcard.replaceChildren();
        paintIcons();
    };
    window.addEventListener('drillrig:vehicles-changed', render);
    onAccessChange?.(() => { try { render(); } catch { /* ignore */ } });
    const orig = app.switchTab?.bind(app);
    if (orig) app.switchTab = (tabId, ...rest) => { const r = orig(tabId, ...rest); if (tabId === 'tab-history') { try { render(); } catch { /* ignore */ } } return r; };
    app.openService = (opts) => openService(app, opts);
    render();
}

