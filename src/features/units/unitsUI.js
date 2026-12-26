// Rig units, phase 1a (11 Dec 2026): vehicles & machines of each rig, and the guided set-up.
//   openVehicles(app, { rigId })   list: All units together, or one rig (chips when there are 2+)
//   openVehicleEditor(app, …)      add / change one vehicle or machine (own types: "+ New type")
//   openUnitSetup(app, rigId, …)   one question per screen with Back / Skip / Next; at the end
//                                  what was skipped + "Remind me to finish"
//   initUnits(app)                 the "Set up / Finish set-up" card on Bills, Menu tile hook
// Owner: everything. Manager: their rigs. Office: with the "stock" tick. Only the owner deletes.
// Nothing here is printed on bills (owner, 11 Dec 2026). Logic: unitMath.js. Styles: units.css.
import { STORAGE_KEYS, storage } from '../../data/storage.js';
import { isOwnerOrLocal, getRole, can, visibleRigs, onAccessChange, hasRigs, rigBillsText, seesLikeOffice } from '../../cloud/access.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { svg3d, has3d, slot3d } from '../../ui/icons3d.js';
import { canAddRig, openAddRig } from '../team/addRig.js';
import { openEditRig, hiddenRigs, openShowRig } from '../team/rigActions.js';
import { hideRig } from '../team/hideRig.js';
import { dayLabel, planDays, rigTill } from '../team/rigPlan.js';
import { billRigId } from '../team/rigFilter.js';
import { el, btn, field, input, openSheet, item, label } from '../../ui/sheet.js';
import { rigPick } from '../../ui/rigPick.js';
import { todayYmd } from '../workers/workersMath.js';
import {
    LOCAL_RIG, EXTRA_KEYS, allTypes, typeOf, makeType, makeVehicle, makeUnit, unitOf, vehiclesOf,
    vehicleTitle, readingText, missingItems, setupSteps, remindDate, cardFor, setPapers, papersDue, paperVehicles, setService, serviceVehicles, servicesDue, compressorLeft
} from './unitMath.js';
import { setPaperDeps, paperChips, paperBoxes, savePaperBoxes, openPapers, initPapersCard } from './papersUI.js';
import { setServiceDeps, serviceChips, serviceBoxes, openService, openReadings, initServiceCards } from './serviceUI.js';
import { setAssetDeps, readAssets, valueBoxes, saveValues, loanBoxes, saveLoan, openMoney, moveValue, initEmiCard } from './assetUI.js';
import { assetOf } from './assetMath.js';
import { RIG_TANK, WARN_PCTS, DEFAULT_WARN, cleanTank } from '../stock/dieselMath.js';
import { movedTank } from './movedSync.js';
import { rigColor, rigSlot } from '../../ui/rigArt.js';
import { isAgent } from '../hire/hireStore.js';
import { COMP_COLOR_LIST, compColor, compSlot } from '../../ui/compressorArt.js';
import { leftGroups, leftLine, whatNext } from './setupNext.js';
import { rowBox, rowEl } from '../reminders/reminderRows.js';

export const readVehicles = () => storage.getList(STORAGE_KEYS.vehicles) || [];
function saveVehicles(app, list) {
    const ok = app?.saveToStorage ? app.saveToStorage(STORAGE_KEYS.vehicles, list) : (storage.setList(STORAGE_KEYS.vehicles, list), true);
    if (ok) { try { window.dispatchEvent(new CustomEvent('drillrig:vehicles-changed')); } catch { /* ignore */ } }
    return ok;
}
/** Put records in (replace by id). */
function withRecords(list, records) {
    const byId = new Map(records.map((r) => [r.id, r]));
    const next = list.map((v) => (byId.has(v.id) ? byId.get(v.id) : v));
    for (const r of records) if (!list.some((v) => v.id === r.id)) next.push(r);
    return next;
}
const upsert = (app, records) => saveVehicles(app, withRecords(readVehicles(), records));

/** Save one vehicle record (e.g. a "Tank now" reading from Stock → Diesel). */
export const putVehicle = (app, v) => upsert(app, [v]);

export const unitRigs = () => (visibleRigs().length ? visibleRigs() : [{ id: LOCAL_RIG, name: 'Rig 1' }]);
const rigName = (rigId) => unitRigs().find((r) => r.id === rigId)?.name || 'Rig 1';
export const canSeeVehicles = () => isOwnerOrLocal() || getRole() === 'manager' || (seesLikeOffice() && can('stock'));
const canDelete = () => isOwnerOrLocal();
/** Remove one vehicle: asks first. The row's 🗑 and "Remove this vehicle" in its form are the same thing. */
function removeVehicle(app, v, onDone) {
    app.confirmDeleteModal({
        title: 'Remove this vehicle?', subtitle: rigName(v.rigId), itemLabel: vehicleTitle(v, readVehicles()),
        message: 'It goes out of this rig with its papers and service reminders. Bills and expenses do not change.', confirmBtnLabel: 'Remove',
        onConfirm: () => { if (saveVehicles(app, withRecords(readVehicles(), compressorLeft(readVehicles(), v)).filter((x) => x.id !== v.id))) onDone?.(); }
    });
}
setPaperDeps({ readVehicles, upsert, unitRigs, canSeeVehicles });
setServiceDeps({ readVehicles, upsert, unitRigs, canSeeVehicles });
setAssetDeps({ readVehicles, unitRigs });

const fmtIn = (n) => (n === null || n === undefined ? '' : String(n));
const meterLabel = (m) => (m === 'km' ? 'Odometer (km)' : 'Hour meter (hrs)');
const meterHint = (m) => (m === 'km' ? 'km it has run till today' : 'hours on the meter today');

/** The same word on every row: a screen reader hears which rig. */
const named = (b, text) => { b.setAttribute('aria-label', text); return b; };

/** Radio / tick chips (tt-chip). options: [{ key, label }]. */
function chips(name, options, { type = 'radio', value = null, values = [], onChange } = {}) {
    return el('div', { class: 'tt-chips un-chips', role: type === 'radio' ? 'radiogroup' : 'group' }, options.map((o) => {
        const inp = el('input', { type, name, value: o.key, checked: type === 'radio' ? o.key === value : values.includes(o.key), disabled: o.disabled });
        inp.addEventListener('change', () => onChange?.(o.key, inp.checked));
        // One picture per thing (owner 20 Dec 2026): the 3D art when the thing has one, else the line icon.
        return el('label', { class: `tt-chip${o.disabled ? ' is-fixed' : ''}` }, [inp, o.ic ? (slot3d('un-chip-art', o.ic, 20) || icon(o.ic)) : null, el('span', { text: o.label })]);
    }));
}

const numInput = (id, value, placeholder) => input(id, { type: 'text', inputmode: 'decimal', value: fmtIn(value), placeholder, maxlength: '9' });
const plateInput = (id, value, placeholder = 'e.g. TN 45 AB 1234') => input(id, { type: 'text', value: value || '', placeholder, maxlength: '20', autocapitalize: 'characters' });

// ---------------------------------------------------------------------------------------------
// Menu → Rigs & vehicles (owner, 22 Dec 2026: rigs are here, Team is only people). The list, one page (pick A of
// 26 Dec 2026): one card per rig in use with its last day (Edit = name, prefix, hide), "+ Add rig" (its vehicles are
// added inside the rig), then the hidden ones in grey with Show again. Tap a rig = everything of it.
export function openVehicles(app, { rigId = null } = {}) {
    if (!canSeeVehicles()) { app?.showToast?.('Ask the owner for access to vehicles.'); return; }
    let rigs = unitRigs();
    // Owner, 13 Dec 2026: first a clean list (Rig 1, Rig 2 … + Add rig); tap a rig for everything of it.
    let sel = rigId && rigs.some((r) => r.id === rigId) ? rigId : null;
    const fromList = !sel;
    const sheet = openSheet({
        title: 'Rigs & vehicles', sub: '', ic: 'rig',
        onClose: () => { window.removeEventListener('drillrig:vehicles-changed', render); offAccess?.(); },
        onBack: () => { if (sel && fromList) { sel = null; render(); return true; } return false; }
    });

    function vehicleRow(v, list) {
        const t = typeOf(v, list);
        const reads = t.meters.map((m) => readingText(v[m], m)).filter(Boolean).join(' · ');
        const sub = [v.number, reads].filter(Boolean).join(' · ') || 'No details yet';
        const row = item({
            avatar: el('span', { class: 'tt-avatar un-ic', 'aria-hidden': 'true', 'data-art': t.ic, 'data-color': v.type === 'compressor' ? compColor(v) : rigColor(v.rigId) }, [icon(t.ic)]),
            title: vehicleTitle(v, list),
            cls: 'is-wrap2',
            subText: sub,
            pill: t.custom ? el('span', { class: 'tt-pill un-own', text: 'own type' }) : null,
            icons: { what: 'vehicle', onEdit: () => openVehicleEditor(app, { rigId: v.rigId, existing: v }), del: canDelete() },
            bodyKids: () => [
                el('dl', { class: 'un-facts' }, [
                    el('dt', { text: 'Number' }), el('dd', { text: v.number || '—' }),
                    ...t.meters.flatMap((m) => [el('dt', { text: meterLabel(m) }), el('dd', { text: v[m] ? `${readingText(v[m], m)} (on ${v[m].on})` : '—' })])
                ]),
                el('div', { class: 'tt-acts' }, [
                    btn('Edit', { ic: 'pencil', onclick: () => openVehicleEditor(app, { rigId: v.rigId, existing: v }) }),
                    canDelete() ? btn('Remove', { kind: 'danger', ic: 'trash-2', onclick: () => removeVehicle(app, v, () => sheet.say('Removed.', true)) }) : null
                ])
            ]
        });
        for (const c of [paperChips(v, list), serviceChips(v)]) if (c) row.querySelector('.tt-row-main')?.append(c);
        return row;
    }

    function rigBlock(r, list) {
        const mine = vehiclesOf(list, r.id).sort((a, b) => order(a) - order(b));
        const left = missingItems(list, r.id).length;
        return el('div', { class: 'tt-card un-rig' }, [
            el('div', { class: 'un-rig-head' }, [
                rigSlot('tt-tile', r, 30),
                el('div', { class: 'un-rig-txt' }, [el('strong', { text: r.name }), el('small', { text: mine.length === 1 ? '1 vehicle / machine' : `${mine.length} vehicles & machines` })])
            ]),
            el('div', { class: 'tt-list' }, mine.length ? mine.map((v) => vehicleRow(v, list)) : [el('p', { class: 'tt-empty', text: 'Nothing added yet.' })]),
            el('div', { class: 'tt-acts un-rig-acts' }, [
                btn('Add vehicle / machine', { kind: 'soft', ic: 'plus', onclick: () => openVehicleEditor(app, { rigId: r.id }) }),
                isOwnerOrLocal() && left ? btn(`Set-up questions · ${left} left`, { ic: 'list-checks', onclick: () => { sheet.close(); openUnitSetup(app, r.id, { onlyMissing: !!unitOf(list, r.id) || mine.length > 0 }); } }) : null
            ])
        ]);
    }

    function rigCard(r, list) {
        const mine = vehiclesOf(list, r.id).sort((a, b) => order(a) - order(b));
        const plate = mine.find((v) => v.type === 'rig' && v.number)?.number || '';
        const same = (a, b) => String(a).replace(/\s/g, '').toUpperCase() === String(b).replace(/\s/g, '').toUpperCase();
        const left = planDays(r);
        const dated = papersDue(list, [r.id], todayYmd()); const dueN = dated.filter((x) => x.state !== 'ok').length;
        const svcN = servicesDue(list, [r.id]).filter((x) => x.state === 'over' || x.state === 'soon').length;
        const till = hasRigs() ? el('span', { class: `un-badge ${left > 7 ? 'is-ok' : left ? '' : 'is-bad'}`, text: left ? `Till ${dayLabel(rigTill(r))}` : 'Ended' }) : null;
        const badge = !mine.length ? el('span', { class: 'un-badge is-setup', text: 'Set up' })
            : dueN ? el('span', { class: 'un-badge', text: `Papers due ${dueN}` })
            : svcN ? el('span', { class: 'un-badge', text: `Service ${svcN}` }) : null;
        const card = el('button', { type: 'button', class: 'un-rigcard', 'data-rig': r.id, onclick: () => { sel = r.id; render(); sheet.scroller.scrollTo({ top: 0 }); } }, [
            el('span', { class: 'un-rc-ic', 'data-art': 'rig', 'data-color': rigColor(r) }),
            el('span', { class: 'un-rc-txt' }, [
                el('strong', { text: r.name }),
                el('small', { text: [plate && !same(plate, r.name) ? plate : '', r.bill_prefix ? rigBillsText(r, app.brand?.billPrefix) : ''].filter(Boolean).join(' · ') || (plate ? '' : 'No number yet') }),
                el('small', { text: mine.length ? `${mine.length} vehicle${mine.length === 1 ? '' : 's'}${dated.length && !dueN ? ', papers fine' : ''}` : 'No vehicle yet' }),
                till || badge ? el('span', { class: 'un-rc-tags' }, [till, badge]) : null
            ]),
            canAddRig() ? null : el('span', { class: 'un-rc-chev', 'aria-hidden': 'true' }, [icon('chevron-right')])
        ]);
        return el('div', { class: 'un-rigrow' }, [card, canAddRig() ? named(btn('Edit', { cls: 'un-edit', onclick: () => openEditRig(app, r.id) }), `Edit ${r.name}`) : null]);
    }

    /** A hidden rig, on the same page: grey, how many bills it has, since when, Show again. */
    function hiddenCard(r) {
        const n = (app.history || []).filter((b) => b && !b.deleted && billRigId(b) === r.id).length;
        return el('div', { class: 'un-rigrow is-hid', 'data-hidden': r.id }, [
            el('div', { class: 'un-hidrig' }, [el('span', { class: 'un-rc-ic', 'data-art': 'rig', 'data-color': rigColor(r) }),
                el('span', { class: 'un-rc-txt' }, [el('strong', { text: r.name }), el('small', { text: n ? `${n} bill${n === 1 ? '' : 's'}` : 'No bills' }), r.archived_at ? el('small', { text: `Hidden on ${dayLabel(r.archived_at, dayLabel(r.archived_at).slice(-4) !== dayLabel(Date.now()).slice(-4))}` }) : null])]),
            named(btn('Show again', { cls: 'un-show', onclick: () => openShowRig(app, r) }), `Show again, ${r.name}`)
        ]);
    }
    const listHead = (text, n) => el('h3', { class: 'un-lh' }, [el('span', { text }), el('b', { text: String(n) })]);

    const moreRow = (art, name, text, onclick, cls = '') => el('button', { type: 'button', class: `tr-row ${cls}`, onclick }, [
        has3d(art) ? slot3d('tr-ic', art, 34) : el('span', { class: 'un-row-ic' }, [icon(art)]), el('span', { class: 'tr-t' }, [el('strong', { text: name }), text ? el('small', { text }) : null]),
        el('span', { class: 'tt-chev', 'aria-hidden': 'true' }, [icon('chevron-right')])
    ]);

    /** "+ Add rig" (owner, 23 Dec 2026): only a rig is added here; its vehicles are added inside it, so the new rig opens. */
    function openAdd() {
        openAddRig(app, { onDone: (r) => { if (r?.id && unitRigs().some((x) => x.id === r.id)) { sel = r.id; render(); sheet.scroller.scrollTo({ top: 0 }); } } });
    }

    function renderList(list) {
        const count = rigs.reduce((n, r) => n + vehiclesOf(list, r.id).length, 0);
        const gone = canAddRig() ? hiddenRigs() : [];
        sheet.setSub(gone.length ? `${rigs.length} in use, ${gone.length} hidden` : `${rigs.length} rig${rigs.length === 1 ? '' : 's'} · ${count === 1 ? '1 vehicle / machine' : `${count} vehicles & machines`}`);
        sheet.body.replaceChildren(...[
            gone.length ? listHead('In use', rigs.length) : null,
            ...rigs.map((r) => rigCard(r, list)),
            canAddRig() ? el('button', { type: 'button', class: 'un-addrig', onclick: openAdd }, [el('span', { class: 'un-add-ic', 'data-art': 'plus' }), el('span', { text: 'Add rig' })]) : null,
            ...(gone.length ? [listHead('Hidden', gone.length), ...gone.map(hiddenCard)] : []),
            el('p', { class: 'tt-note' }, [icon('info'), el('span', { text: ['Tap a rig to add or see its vehicles, papers and service.', gone.length ? 'Hidden rigs need no plan. Their bills stay in the bill book.' : '', canAddRig() && rigs.length > 1 ? 'To hide one: Edit, then Hide this rig.' : ''].filter(Boolean).join(' ') })])
        ].filter(Boolean));
        paint3d(sheet.body);
        paintIcons();
    }

    function render() {
        rigs = unitRigs();
        const list = readVehicles();
        if (!sel || !rigs.some((r) => r.id === sel)) { sel = null; renderList(list); return; }
        const shown = rigs.filter((r) => r.id === sel);
        const count = vehiclesOf(list, sel).length;
        const what = count === 1 ? '1 vehicle / machine' : `${count} vehicles & machines`;
        sheet.setSub(rigs.length > 1 ? `${rigs.length} rigs · ${what}` : what);
        const dated = papersDue(list, [sel], todayYmd());
        const dueN = dated.filter((x) => x.state !== 'ok').length;
        const svc = servicesDue(list, [sel]);
        const svcDue = svc.filter((x) => x.state === 'over' || x.state === 'soon').length;
        // Papers / Service / Value & loan / Readings: small tiles, two in a row (alignment check, 13 Dec 2026).
        const acts = [
            dated.length ? btn(dueN ? `Papers due · ${dueN}` : 'Papers', { kind: 'soft', ic: 'file-text', cls: 'pp-open', onclick: () => openPapers(app, { rigId: sel }) }) : null,
            svc.length ? btn(svcDue ? `Service · ${svcDue} due` : 'Service', { kind: 'soft', ic: 'wrench', cls: 'pp-open', onclick: () => openService(app, { rigId: sel }) }) : null,
            isOwnerOrLocal() && vehiclesOf(list, sel).length ? btn('Value & loan', { kind: 'soft', ic: 'landmark', cls: 'pp-open', onclick: () => openMoney(app, sel) }) : null,
            serviceVehicles(list, sel).length ? btn('Update readings', { kind: 'soft', ic: 'gauge', cls: 'pp-open', onclick: () => openReadings(app, { rigId: sel }) }) : null
        ].filter(Boolean);
        const r = shown[0];
        sheet.setSub(`${r.name} · ${what}`);
        sheet.body.replaceChildren(...[
            fromList ? el('button', { type: 'button', class: 'tt-backrow un-back', onclick: () => { sel = null; render(); } }, [icon('chevron-left'), el('span', { text: 'All rigs' })]) : null,
            acts.length ? el('div', { class: 'un-acts-grid' }, acts) : null,
            rigBlock(r, list),
            canAddRig() || app.canOpenTeam?.() ? el('div', { class: 'tt-card tr-rows' }, [
                app.canOpenTeam?.() ? moreRow('phone-user', 'Who works on this rig', 'Managers are in Menu › Team', () => { sheet.close(); app.openTeam({ view: 'users' }); }) : null,
                canAddRig() ? moreRow('rig', 'Edit rig', 'Name, colour, bill prefix, plan', () => openEditRig(app, r.id), 'un-editrig') : null,
                canAddRig() && rigs.length > 1 ? moreRow('eye-off', 'Hide this rig', 'Not using it now? Its bills stay.', () => hideRig(app, r), 'un-hiderig') : null
            ]) : null,
            el('p', { class: 'tt-note' }, [icon('info'), el('span', { text: 'One rig with all its vehicles is one unit. None of this is printed on bills.' })])
        ].filter(Boolean));
        paint3d(sheet.body);
        paintIcons();
    }
    window.addEventListener('drillrig:vehicles-changed', render);
    const offAccess = onAccessChange?.(() => render()); // a rig renamed or hidden on another phone
    render();
}

// 3D art in place of line icons: [data-art] slots, and the Papers / Service / … tiles.
function paint3d(root) {
    root.querySelectorAll('[data-art]').forEach((s) => { if (has3d(s.dataset.art)) { s.innerHTML = svg3d(s.dataset.art, s.classList.contains('un-ic') ? 30 : 36, s.dataset.color); s.classList.add('is-3d'); } });
    const head = root.closest('.tt-sheet')?.querySelector('.tt-head .tt-tile.is-head');
    [head, ...root.querySelectorAll('.un-rig-head .tt-tile')].forEach((t) => { if (t && !t.classList.contains('is-3d')) { t.innerHTML = svg3d('rig', 30); t.classList.add('is-3d'); } });
    const tileArt = { 'file-text': 'file-text', wrench: 'wrench', landmark: 'landmark', gauge: 'gauge', plus: 'plus' };
    root.querySelectorAll('.pp-open, .un-rig-acts .tt-btn').forEach((b) => {
        const ic = b.querySelector('[data-lucide], svg.lucide, i');
        const name = ic?.getAttribute('data-lucide') || [...(ic?.classList || [])].find((c) => c.startsWith('lucide-'))?.slice(7);
        if (ic && tileArt[name] && has3d(name)) { const sp = document.createElement('span'); sp.className = 'un-tile3d is-3d'; sp.innerHTML = svg3d(name, 24); ic.replaceWith(sp); }
    });
}

const ORDER = ['rig', 'support', 'bike', 'compressor', 'generator'];
const order = (v) => { const i = ORDER.indexOf(v.type); return i < 0 ? 99 : i; };

// ---------------------------------------------------------------------------------------------
// Add / change one vehicle or machine.
// Opened inside a rig. Changing one: "Which rig is it with?" moves it.
export function openVehicleEditor(app, { rigId: firstRig, existing = null, presetType = null, onDone = null } = {}) {
    let rigId = firstRig;
    const fromRig = firstRig;
    const uid = existing ? existing.id.slice(-6) : 'new';
    let types = allTypes(readVehicles());
    // A rig has one rig lorry (owner, 22 Dec 2026), so "Rig vehicle" is offered only until it is added.
    // Two rig lorries saved long ago stay as they are and can still be changed.
    const hasLorry = () => vehiclesOf(readVehicles(), rigId).some((v) => v.type === 'rig' && v.id !== existing?.id);
    // The rig lorry first (owner, 23 Dec 2026); once it is there, the support vehicle.
    let type = existing?.type || presetType || (hasLorry() ? 'support' : 'rig');
    let newType = null; // a type made here, not saved on any vehicle yet
    const number = plateInput(`unNo${uid}`, existing?.number);
    const name = input(`unName${uid}`, { type: 'text', value: existing?.name || '', placeholder: 'Optional (e.g. Eicher, ELGi 1100)', maxlength: '40' });
    const km = numInput(`unKm${uid}`, existing?.km?.now, 'e.g. 62300');
    const hrs = numInput(`unHrs${uid}`, existing?.hrs?.now, 'e.g. 4820');
    const kmField = field(`unKm${uid}`, meterLabel('km'), km, meterHint('km'));
    const hrsField = field(`unHrs${uid}`, meterLabel('hrs'), hrs, meterHint('hrs'));
    const noField = field(`unNo${uid}`, 'Vehicle number (optional)', number);
    const typeBox = el('div', { class: 'tt-block' });
    // Compressor colour (owner, 23 Dec 2026): the same picker as the lorry colour of a rig.
    let color = compColor(existing);
    const colorBox = el('div', { class: 'tt-block', hidden: true }, [
        el('span', { class: 'tt-mini', id: `unColL${uid}`, text: 'Compressor colour' }),
        el('div', { class: 'er-colors', role: 'radiogroup', 'aria-labelledby': `unColL${uid}` }, COMP_COLOR_LIST.map(([key, text]) => {
            const inp = el('input', { type: 'radio', name: `unCol${uid}`, value: key, checked: key === color });
            inp.addEventListener('change', () => { color = key; });
            return el('label', { class: 'er-color' }, [inp, slot3d('er-color-art', 'compressor', 58, key), el('span', { text })]);
        }))
    ]);
    const paperBox = el('div', { class: 'tt-block pp-edit' });
    const serviceBox = el('div', { class: 'tt-block pp-edit' });
    let service = null;
    let serviceType = null;
    function paintService() {
        const t = cur();
        if (serviceType === t.key) return;
        serviceType = t.key;
        if (!t.meters.length) { service = null; serviceBox.replaceChildren(); return; }
        const fake = { ...(existing || {}), type: t.key, typeName: t.custom ? t.label : undefined, meters: t.custom ? t.meters : undefined };
        if (existing && existing.type !== t.key) delete fake.service;
        service = serviceBoxes(fake, [...readVehicles(), { ...fake, id: 'tmp', rigId }], `svE${uid}`);
        serviceBox.replaceChildren(el('span', { class: 'tt-mini', text: 'Service reminder' }), service.node);
        paintIcons();
    }
    let papers = null; // paperBoxes() of the current type
    let paperType = null;
    function paintPapers() {
        const t = cur();
        if (paperType === t.key) return;
        paperType = t.key;
        const fake = { ...(existing || {}), type: t.key, typeName: t.custom ? t.label : undefined, meters: t.custom ? t.meters : undefined };
        // the list also holds this one, so an own type made just now is known
        papers = paperBoxes(fake, [...readVehicles(), { ...fake, id: 'tmp', rigId }], `ppE${uid}`);
        paperBox.replaceChildren(el('span', { class: 'tt-mini', text: 'Papers (valid till) · optional' }), papers.node);
        paintIcons();
    }
    // Diesel tank (Dec 2026): size, warn below (10 / 20 / 30 % or litres), what it runs.
    const tankBox = el('div', { class: 'tt-block un-tank' });
    const t0 = existing?.tank || null;
    let warnBy = t0?.warn?.by === 'l' ? 'l' : 'pct';
    let warnPct = t0?.warn?.by === 'pct' && WARN_PCTS.includes(t0.warn.v) ? t0.warn.v : DEFAULT_WARN.v;
    let feeds = t0?.feeds || null;
    const tankSize = numInput(`unTank${uid}`, t0?.size ?? (existing?.type === 'rig' || (!existing && type === 'rig') ? RIG_TANK : null), 'e.g. 3000');
    const warnL = numInput(`unTankL${uid}`, t0?.warn?.by === 'l' ? t0.warn.v : null, 'e.g. 500');
    let tankType = null;
    function paintTank() {
        const t = cur();
        if (tankType === t.key) return;
        tankType = t.key;
        tankBox.hidden = t.key === 'bike';
        if (t.key === 'bike') return;
        if (t.key === 'rig' && !tankSize.value) tankSize.value = String(RIG_TANK);
        // Switched away from Rig lorry before saving: the 400 L start was only for the rig lorry.
        else if (t.key !== 'rig' && !t0 && tankSize.value === String(RIG_TANK)) tankSize.value = '';
        if (!t0?.feeds) feeds = t.key === 'support' || t.key === 'compressor' ? 'compressor' : 'self';
        const warnRow = () => {
            const opts = [...WARN_PCTS.map((p) => ({ key: String(p), label: `${p}%` })), { key: 'l', label: 'Litres' }];
            return chips(`unTankW${uid}`, opts, { value: warnBy === 'l' ? 'l' : String(warnPct), onChange: (k) => {
                if (k === 'l') warnBy = 'l'; else { warnBy = 'pct'; warnPct = Number(k); }
                lField.hidden = warnBy !== 'l';
                if (warnBy === 'l') warnL.focus();
            } });
        };
        const lField = field(`unTankL${uid}`, 'Warn below (litres)', warnL);
        lField.hidden = warnBy !== 'l';
        tankBox.replaceChildren(...[
            el('span', { class: 'tt-mini', text: '⛽ Diesel tank' }),
            field(`unTank${uid}`, 'Tank size (litres)', tankSize, t.key === 'rig' ? 'Rig lorry: 400 L unless you change it' : 'Leave empty if you do not fill diesel in it'),
            el('span', { class: 'tt-mini', text: 'Warn when diesel is below' }),
            warnRow(),
            lField,
            t.key === 'rig' || t.key === 'compressor' ? null : el('span', { class: 'tt-mini', text: 'Diesel in this tank is used by' }),
            t.key === 'rig' || t.key === 'compressor' ? null : chips(`unTankF${uid}`, [{ key: 'self', label: 'This lorry' }, { key: 'compressor', label: 'Compressor' }], { value: feeds, onChange: (k) => { feeds = k; } })
        ].filter(Boolean));
    }
    const newBox = el('div', { class: 'un-newtype', hidden: true });
    const cur = () => (newType && newType.key === type ? newType : types.find((t) => t.key === type) || typeOf({ type }, readVehicles()));

    function paintFields() {
        const t = cur();
        colorBox.hidden = t.key !== 'compressor';
        kmField.hidden = !t.meters.includes('km');
        hrsField.hidden = !t.meters.includes('hrs');
        noField.querySelector('label').textContent = t.plate ? 'Vehicle number (optional)' : 'Number / serial (optional)';
        number.placeholder = t.plate ? 'e.g. TN 45 AB 1234' : 'If it has one';
        paintPapers();
        paintService();
        paintTank();
    }
    function paintTypes() {
        const opts = [...types.filter((t) => t.key !== 'rig' || type === 'rig' || (!existing && !hasLorry())), ...(newType && !types.some((t) => t.key === newType.key) ? [newType] : [])]
            .map((t) => ({ key: t.key, label: t.label, ic: t.ic, disabled: !!existing && t.key !== type && (existing.type === 'rig') }))
            .concat(existing ? [] : [{ key: '+', label: 'New type', ic: 'plus', add: true }]);
        typeBox.replaceChildren(...[
            el('span', { class: 'tt-mini', text: 'What is it?' }),
            el('div', { class: 'un-types', role: 'radiogroup', 'aria-label': 'What is it?' }, opts.map((o) => {
                const art = slot3d('un-type-art', o.ic, 46) || el('span', { class: 'un-type-art' }, [icon(o.ic)]);
                if (o.add) return el('button', { type: 'button', class: 'un-type un-newtype-btn', onclick: () => { newBox.hidden = false; newName.focus(); newBox.scrollIntoView({ block: 'nearest' }); } }, [art, el('span', { text: o.label })]);
                const inp = el('input', { type: 'radio', name: `unType${uid}`, value: o.key, checked: o.key === type, disabled: o.disabled });
                inp.addEventListener('change', () => { type = o.key; paintFields(); });
                return el('label', { class: `un-type${o.disabled ? ' is-fixed' : ''}` }, [inp, art, el('span', { text: o.label })]);
            }))
        ]);
        paintIcons();
    }
    const newName = input(`unNewType${uid}`, { type: 'text', placeholder: 'e.g. Water tanker, Tractor', maxlength: '30' });
    let newMeters = 'none';
    const newErr = el('p', { class: 'tt-msg', role: 'alert', hidden: true });
    newBox.append(
        field(`unNewType${uid}`, 'Name of the new type', newName),
        el('span', { class: 'tt-mini', text: 'Which meter does it have?' }),
        chips(`unNewM${uid}`, [{ key: 'km', label: 'Km' }, { key: 'hrs', label: 'Hours' }, { key: 'both', label: 'Both' }, { key: 'none', label: 'None' }], { value: 'none', onChange: (k) => { newMeters = k; } }),
        newErr,
        el('div', { class: 'tt-acts' }, [
            btn('Cancel', { onclick: () => { newBox.hidden = true; } }),
            btn('Add type', {
                kind: 'pri', ic: 'plus',
                onclick: () => {
                    const r = makeType(newName.value, newMeters);
                    const dup = r.type && types.find((t) => t.label.toLowerCase() === r.type.label.toLowerCase());
                    if (r.error) { newErr.hidden = false; newErr.textContent = r.error; return; }
                    newErr.hidden = true;
                    if (dup) type = dup.key; else { newType = r.type; type = r.type.key; }
                    newBox.hidden = true;
                    newName.value = '';
                    paintTypes();
                    paintFields();
                }
            })
        ])
    );

    const sheet = openSheet({
        title: existing ? 'Edit vehicle' : 'Add vehicle / machine',
        sub: rigName(rigId),
        ic: 'support',
        save: {
            text: existing ? 'Save' : 'Add',
            onSave: () => {
                if (type === 'rig' && existing?.type !== 'rig' && hasLorry()) { sheet.say('This rig already has its rig lorry. Add the other one with Add rig.'); return; }
                const t = cur();
                const res = makeVehicle({
                    rigId, type, typeName: t.custom ? t.label : undefined, meters: t.custom ? t.meters : undefined,
                    name: name.value, number: number.value, color,
                    km: t.meters.includes('km') ? km.value : undefined, hrs: t.meters.includes('hrs') ? hrs.value : undefined
                }, { existing, list: readVehicles() });
                if (res.error) { sheet.say(res.error); return; }
                let veh = res.vehicle;
                const dates = papers ? papers.read() : [];
                if (dates.length) {
                    const pr = setPapers(veh, dates, { asked: !!veh.papersAsked || dates.some((d) => d.till) });
                    if (pr.error) { sheet.say(pr.error); return; }
                    veh = pr.vehicle;
                }
                const sv = service ? service.read() : null;
                if (sv) {
                    const sr = setService(veh, sv);
                    if (sr.error) { sheet.say(sr.error); return; }
                    veh = sr.vehicle;
                }
                if (t.key !== 'bike') {
                    const tk = cleanTank({ size: tankSize.value, warnBy, warnV: warnBy === 'l' ? warnL.value : warnPct, feeds }, { type: t.key });
                    if (tk.error) { sheet.say(tk.error); return; }
                    veh = { ...veh };
                    if (tk.tank) veh.tank = tk.tank; else delete veh.tank;
                }
                const moved = Boolean(existing) && veh.rigId !== fromRig;
                if (moved) veh = movedTank(app, existing, veh);
                if (!upsert(app, [veh, ...(moved ? compressorLeft(readVehicles(), existing) : [])])) return;
                if (moved) moveValue(app, veh.id, fromRig, veh.rigId);
                window.dispatchEvent(new CustomEvent('drillrig:stock-changed'));
                app?.showToast?.(`${vehicleTitle(veh, readVehicles())} ${moved ? `is with ${rigName(veh.rigId)} now` : existing ? 'saved' : 'added'}`);
                sheet.close();
                onDone?.(veh);
            }
        }
    });
    const nameField = field(`unName${uid}`, 'Name / model', name);
    // The rig lorry is the rig: it does not move to another one.
    const rigChoice = unitRigs().length > 1 && existing && existing.type !== 'rig' ? el('div', { class: 'tt-block un-whichrig' }, [
        el('span', { class: 'tt-mini', text: 'Which rig is it with?' }),
        rigPick(`unRig${uid}`, unitRigs().map((r) => ({ key: r.id, label: r.name })), rigId, (k) => { rigId = k; sheet.setSub(rigName(k)); })
    ]) : null;
    const removeBox = el('div', {}, [existing && canDelete() ? btn('Remove this vehicle', { kind: 'danger', ic: 'trash-2', cls: 'tt-wide un-remove', onclick: () => removeVehicle(app, existing, () => { sheet.close(); app?.showToast?.('Removed.'); }) }) : null]);
    sheet.body.append(...[rigChoice, typeBox, newBox, colorBox, nameField, noField, kmField, hrsField,
        // The must-fill boxes first; these three can wait (owner, 23 Dec 2026: the popup was too long).
        el('details', { class: 'un-more', open: !!existing }, [el('summary', {}, [el('span', { text: 'More details (optional)' }), el('small', { text: 'Diesel tank, papers, service' }), icon('chevron-down')]), tankBox, paperBox, serviceBox]),
        removeBox].filter(Boolean));
    paintTypes();
    paintFields();
}

/** A vehicle's own picture: the lorries in the rig's colour, the compressor in its colour, else the picture of its type. */
function vehiclePic(cls, v, size, list = readVehicles()) {
    if (v.type === 'rig' || v.type === 'support') return rigSlot(cls, v.rigId, size, v.type);
    return v.type === 'compressor' ? compSlot(cls, v, size) : slot3d(cls, typeOf(v, list).ic, size) || slot3d(cls, 'support', size);
}

/** One vehicle with what is still to add, as a row. */
const leftRow = (g) => ({ art: g.art, pic: g.v ? vehiclePic('nr-pic', g.v, 36) : null, title: g.title, sub: g.what.join(', ') });

// ---------------------------------------------------------------------------------------------
// Guided set-up: one question per screen. Each answer is saved when Next is tapped, so Back,
// Skip or closing half-way never loses anything.
export function openUnitSetup(app, rigId, { onlyMissing = false, only = null } = {}) {
    if (!isOwnerOrLocal()) return;
    const list0 = readVehicles();
    if (!unitOf(list0, rigId)) upsert(app, [makeUnit(rigId, { startedAt: new Date().toISOString() })]);
    let steps = setupSteps(readVehicles(), rigId, { onlyMissing });
    if (!steps.length) steps = setupSteps(readVehicles(), rigId);
    if (only?.length) steps = [...only]; // one vehicle of the "still to add" list
    let idx = 0;
    const back = []; // indexes we came from
    let atEnd = false;
    let fromEnd = false; // a question opened from the list on the last page: Back goes there
    const sheet = openSheet({
        title: `Set up ${rigName(rigId)}`, sub: 'Not printed on bills', ic: 'rig',
        // Phone back button = the Back button here; on the first question it closes.
        onBack: () => { if (!back.length && (atEnd || !fromEnd)) return false; goBack(); return true; }
    });

    // The same height for every question: Next stays under the finger (owner, 25 Dec 2026).
    sheet.body.closest('.tt-sheet')?.classList.add('is-setup');
    // A finger phone: the keyboard opens only on a tap in a box, not by itself on every question.
    const mouse = typeof matchMedia === 'function' && matchMedia('(pointer: fine)').matches;

    // Keyboard: "next" goes to the next box; on the last box it works as Next, so the keyboard
    // never has to be closed to reach the button under it (phone check, 12 Dec 2026).
    const textBoxes = () => [...sheet.body.querySelectorAll('input:not([type=radio]):not([type=checkbox])')].filter((x) => x.offsetParent !== null && !x.closest('.un-newtype'));
    sheet.body.addEventListener('focusin', (e) => { if (e.target.matches?.('input')) e.target.setAttribute('enterkeyhint', 'next'); });
    sheet.body.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' || !e.target.matches?.('input')) return;
        e.preventDefault();
        const own = e.target.closest('.un-newtype');
        if (own) { own.querySelector('.is-pri')?.click(); return; }
        const boxes = textBoxes();
        const after = boxes[boxes.indexOf(e.target) + 1];
        if (after) after.focus();
        else sheet.body.querySelector('.un-foot .is-pri')?.click();
    });
    const list = () => readVehicles();
    const unit = () => unitOf(list(), rigId);
    const setAnswers = (answers) => upsert(app, [makeUnit(rigId, { answers }, unit())]);
    const mine = () => vehiclesOf(list(), rigId);

    /** pic: a vehicle, or the name of a picture. */
    function frame(q, sub, kids, { onNext, pic = null }) {
        const prog = el('div', { class: 'un-prog' }, [
            el('div', { class: 'un-prog-row' }, [
                el('span', { text: `Question ${idx + 1} of ${steps.length}` }),
                el('button', { type: 'button', class: 'un-skip', onclick: () => go(idx + 1) }, [el('span', { text: 'Skip' }), icon('chevron-right')])
            ]),
            el('div', { class: 'un-bar' }, [el('i', { style: `width:${Math.round(((idx + 1) / steps.length) * 100)}%` })])
        ]);
        const foot = el('div', { class: 'un-foot' }, [
            btn(back.length || fromEnd ? 'Back' : 'Close', { ic: back.length || fromEnd ? 'chevron-left' : 'x', onclick: goBack }),
            btn('Next', { kind: 'pri', ic: 'chevron-right', onclick: () => { if (onNext() !== false) go(idx + 1); } })
        ]);
        const art = pic && (typeof pic === 'string' ? (pic === 'rig' || pic === 'support' ? rigSlot('un-q-pic', rigId, 52, pic) : slot3d('un-q-pic', pic, 52)) : vehiclePic('un-q-pic', pic, 52));
        art?.setAttribute('aria-hidden', 'true');
        sheet.body.replaceChildren(...[prog, el('div', { class: 'un-q-row' }, [art, el('h3', { class: 'un-q', text: q })]), sub ? el('p', { class: 'un-qsub', text: sub }) : null, ...kids, foot].filter(Boolean));
        sheet.scroller?.scrollTo?.({ top: 0 });
        paintIcons();
        if (mouse) setTimeout(() => sheet.body.querySelector('input:not([type=radio]):not([type=checkbox])')?.focus?.(), 60);
    }

    function go(next) {
        back.push(idx);
        if (only) { if (next >= steps.length) { showEnd(); return; } idx = next; renderStep(); return; }
        // Vehicles added during the set-up get their papers question at the end.
        for (const v of paperVehicles(list(), rigId)) {
            const st = `papers:${v.id}`;
            if (!steps.includes(st) && !v.papersAsked) steps = [...steps.filter((x) => x !== 'readings'), st, ...(steps.includes('readings') ? ['readings'] : [])];
        }
        for (const v of serviceVehicles(list(), rigId)) {
            const st = `service:${v.id}`;
            if (!steps.includes(st) && !v.serviceAsked) steps = [...steps.filter((x) => x !== 'readings'), st, ...(steps.includes('readings') ? ['readings'] : [])];
        }
        if (!steps.includes('readings') && serviceVehicles(list(), rigId).length && !unit()?.answers?.readings) steps = [...steps, 'readings'];
        // 1e (owner only): purchase value and loan, asked once at the very end.
        const money = assetOf(readAssets(), rigId)?.answers || {};
        if (isOwnerOrLocal() && vehiclesOf(list(), rigId).length) {
            if (!steps.includes('value') && !money.value) steps = [...steps, 'value'];
            if (!steps.includes('loan') && !money.loan) steps = [...steps, 'loan'];
        }
        // Questions not reached yet keep one order: vehicles, all papers, all service, readings, value, loan.
        const kind = (s) => (String(s).startsWith('papers:') ? 1 : String(s).startsWith('service:') ? 2 : s === 'readings' ? 3 : s === 'value' ? 4 : s === 'loan' ? 5 : 0);
        steps = [...steps.slice(0, next + 1), ...steps.slice(next + 1).map((s, i) => [s, i]).sort((a, b) => kind(a[0]) - kind(b[0]) || a[1] - b[1]).map((x) => x[0])];
        if (next >= steps.length) { showEnd(); return; }
        idx = next;
        renderStep();
    }
    function goBack() {
        if (!back.length) { if (fromEnd && !atEnd) showEnd(); else sheet.close(); return; }
        atEnd = false;
        idx = back.pop();
        renderStep();
    }

    // --- question: the rig vehicle (number, odometer, hour meter)
    function stepRig() {
        const rig = mine().find((v) => v.type === 'rig');
        const no = plateInput('unsRigNo', rig?.number);
        const km = numInput('unsRigKm', rig?.km?.now, 'e.g. 62300');
        const hrs = numInput('unsRigHrs', rig?.hrs?.now, 'e.g. 7140');
        frame('Rig vehicle', 'Odometer (km) for the lorry, hour meter (hrs) for the drilling engine. Fill what you know.', [
            field('unsRigNo', 'Rig vehicle number', no),
            field('unsRigKm', meterLabel('km'), km, meterHint('km')),
            field('unsRigHrs', meterLabel('hrs'), hrs, 'Deck engine hours today')
        ], {
            pic: 'rig',
            onNext: () => {
                if (!rig && !no.value.trim() && !km.value.trim() && !hrs.value.trim()) return true; // nothing typed = skip
                const res = makeVehicle({ rigId, type: 'rig', number: no.value, km: km.value, hrs: hrs.value }, { existing: rig, list: list() });
                if (res.error) { sheet.say(res.error); return false; }
                return upsert(app, [res.vehicle]);
            }
        });
    }

    // --- question: support vehicle(s)
    function stepSupport() {
        const have = mine().filter((v) => v.type === 'support');
        const ans = unit()?.answers?.support;
        let pick = ans === 'no' ? 'no' : have.length >= 2 ? '2' : have.length === 1 || ans === 'yes' ? '1' : null;
        const blocks = el('div', { class: 'un-blocks' });
        const rows = [];
        const paint = () => {
            const n = pick === '1' ? 1 : pick === '2' ? 2 : 0;
            while (rows.length < n) {
                const i = rows.length;
                const v = have[i];
                rows.push({ v, no: plateInput(`unsSupNo${i}`, v?.number), km: numInput(`unsSupKm${i}`, v?.km?.now, 'e.g. 114800') });
            }
            blocks.replaceChildren(...rows.slice(0, n).map((r, i) => el('div', { class: 'tt-card un-mini' }, [
                el('strong', { text: n > 1 ? `Support vehicle ${i + 1}` : 'Support vehicle' }),
                field(`unsSupNo${i}`, 'Number (optional)', r.no),
                field(`unsSupKm${i}`, meterLabel('km'), r.km, meterHint('km'))
            ])));
        };
        frame('Does the rig have a support vehicle?', 'The lorry / tanker that goes with the rig.', [
            chips('unsSup', [{ key: 'no', label: 'No' }, { key: '1', label: 'Yes, 1' }, { key: '2', label: 'Yes, 2' }], { value: pick, onChange: (k) => { pick = k; paint(); } }),
            blocks
        ], {
            pic: 'support',
            onNext: () => {
                if (!pick) return true; // not answered = skip
                if (pick === 'no') return setAnswers({ support: 'no' });
                const n = pick === '2' ? 2 : 1;
                const recs = [];
                for (const r of rows.slice(0, n)) {
                    const res = makeVehicle({ rigId, type: 'support', number: r.no.value, km: r.km.value }, { existing: r.v, list: list() });
                    if (res.error) { sheet.say(res.error); return false; }
                    recs.push(res.vehicle);
                }
                return upsert(app, [...recs, makeUnit(rigId, { answers: { support: 'yes' } }, unit())]);
            }
        });
        paint();
    }

    // --- question: anything else (bike, compressor, generator, own types)
    function stepExtras() {
        const have = new Set(mine().map((v) => v.type));
        let types = allTypes(list()).filter((t) => EXTRA_KEYS.includes(t.key) || t.custom);
        const picked = new Set();
        const box = el('div');
        const paint = () => {
            box.replaceChildren(chips('unsExtra', types.map((t) => ({ key: t.key, label: t.label, ic: t.ic, disabled: have.has(t.key) })), {
                type: 'checkbox', values: [...have, ...picked], onChange: (k, on) => { if (on) picked.add(k); else picked.delete(k); }
            }));
            paintIcons();
        };
        const newName = input('unsNewType', { type: 'text', placeholder: 'e.g. Water tanker, Tractor', maxlength: '30' });
        let newMeters = 'none';
        const err = el('p', { class: 'tt-msg', role: 'alert', hidden: true });
        const newBox = el('div', { class: 'un-newtype', hidden: true }, [
            field('unsNewType', 'Name of the new type', newName),
            el('span', { class: 'tt-mini', text: 'Which meter does it have?' }),
            chips('unsNewM', [{ key: 'km', label: 'Km' }, { key: 'hrs', label: 'Hours' }, { key: 'both', label: 'Both' }, { key: 'none', label: 'None' }], { value: 'none', onChange: (k) => { newMeters = k; } }),
            err,
            el('div', { class: 'tt-acts' }, [
                btn('Cancel', { onclick: () => { newBox.hidden = true; } }),
                btn('Add type', {
                    kind: 'pri', ic: 'plus',
                    onclick: () => {
                        const r = makeType(newName.value, newMeters);
                        if (r.error) { err.hidden = false; err.textContent = r.error; return; }
                        const dup = types.find((t) => t.label.toLowerCase() === r.type.label.toLowerCase());
                        if (!dup) types = [...types, r.type];
                        picked.add(dup ? dup.key : r.type.key);
                        newBox.hidden = true;
                        newName.value = '';
                        err.hidden = true;
                        paint();
                    }
                })
            ])
        ]);
        frame('Anything else with this rig?', 'Tick all that go with this rig. Nothing else? Just tap Next.', [
            box,
            el('button', { type: 'button', class: 'tt-dashed un-newtype-btn', onclick: () => { newBox.hidden = false; newName.focus(); } }, [icon('plus'), el('span', { text: 'New type' })]),
            newBox
        ], {
            pic: 'bike',
            onNext: () => {
                const recs = [];
                for (const key of picked) {
                    if (have.has(key)) continue;
                    const t = types.find((x) => x.key === key);
                    const res = makeVehicle({ rigId, type: key, typeName: t?.custom ? t.label : undefined, meters: t?.custom ? t.meters : undefined }, { list: list() });
                    if (!res.error) recs.push(res.vehicle);
                }
                if (!upsert(app, [...recs, makeUnit(rigId, { answers: { extras: 'done' } }, unit())])) return false;
                // The new ones get their own question right after this one.
                const ids = recs.map((r) => r.id);
                steps = [...steps.slice(0, idx + 1), ...ids, ...steps.slice(idx + 1).filter((s) => !ids.includes(s))];
                return true;
            }
        });
        paint();
    }

    // --- question: one extra vehicle / machine (number + its meter)
    function stepVehicle(id) {
        const v = mine().find((x) => x.id === id);
        if (!v) { go(idx + 1); return; }
        const t = typeOf(v, list());
        const no = plateInput('unsVNo', v.number, t.plate ? 'e.g. TN 45 EF 9012' : 'If it has one');
        const ins = {};
        for (const m of t.meters) ins[m] = numInput(`unsV${m}`, v[m]?.now, m === 'km' ? 'e.g. 18450' : 'e.g. 4820');
        frame(t.label, t.meters.length ? 'Number and today\'s meter reading. Both optional.' : 'Number, if it has one. Optional.', [
            field('unsVNo', t.plate ? 'Vehicle number (optional)' : 'Number / serial (optional)', no),
            ...t.meters.map((m) => field(`unsV${m}`, meterLabel(m), ins[m], meterHint(m)))
        ], {
            pic: v,
            onNext: () => {
                const res = makeVehicle({ type: v.type, number: no.value, km: ins.km?.value, hrs: ins.hrs?.value }, { existing: v, list: list() });
                if (res.error) { sheet.say(res.error); return false; }
                return upsert(app, [res.vehicle]);
            }
        });
    }

    // --- question: papers of one vehicle (valid-till dates; phase 1b)
    function stepPapers(id) {
        const v = mine().find((x) => x.id === id);
        if (!v) { go(idx + 1); return; }
        const boxes = paperBoxes(v, list(), 'unsP');
        frame(`Papers · ${vehicleTitle(v, list())}${v.number ? ` · ${v.number}` : ''}`, 'Valid till date of each paper. Fill what you know, skip the rest. We remind you 15 days before.', [boxes.node], {
            pic: v,
            onNext: () => {
                const r = savePaperBoxes(app, v, boxes.read());
                if (r.error) { sheet.say(r.error); return false; }
                return true;
            }
        });
    }

    // --- question: service of one vehicle (phase 1c)
    function stepService(id) {
        const v = mine().find((x) => x.id === id);
        if (!v) { go(idx + 1); return; }
        const boxes = serviceBoxes(v, list(), 'unsS');
        const t = typeOf(v, list());
        frame(`Service · ${vehicleTitle(v, list())}`, t.meters.length > 1 ? 'Remind you when a service is near? It has 2 meters, so 2 services.' : 'Remind you when a service is near? Use what your mechanic says.', [boxes.node], {
            pic: v,
            onNext: () => {
                const r = boxes.read();
                if (!r) return true; // Yes / No not picked = skip
                const res = setService(mine().find((x) => x.id === id), r);
                if (res.error) { sheet.say(res.error); return false; }
                return upsert(app, [res.vehicle]);
            }
        });
    }

    // --- question: how often to ask the meter readings (phase 1c; owner: month by default)
    function stepReadings() {
        let how = unit()?.answers?.readings || 'month';
        const names = serviceVehicles(list(), rigId).map((v) => [v, `${vehicleTitle(v, list())} · ${typeOf(v, list()).meters.join(' + ')}`]);
        frame('How often should we ask for meter readings?', 'One small screen asks km / hrs of all vehicles together. Service reminders need these.', [
            chips('unsRead', [{ key: 'week', label: 'Every week' }, { key: 'month', label: 'Every month' }, { key: 'off', label: 'Don\'t ask' }], { value: how, onChange: (k) => { how = k; } }),
            el('div', { class: 'tt-card un-mini' }, names.map(([v, n]) => el('span', { class: 'un-qsub un-pic-line' }, [vehiclePic('un-line-pic', v, 26), el('span', { text: n })]))),
            el('p', { class: 'un-qsub', text: 'Busy at a site? "Later" on the card asks again next day. Update any time from Menu → Rigs & vehicles.' })
        ], { pic: 'gauge', onNext: () => setAnswers({ readings: how }) });
    }

    // --- 1e questions (owner only): what was paid for each vehicle; loan EMI reminder
    function stepValue() {
        const b = valueBoxes(rigId, 'unsM');
        frame('What did you pay for each vehicle?', 'Optional. Only you (owner) see this. Used later for net profit and "rig paid back".', [b.node], {
            pic: 'indian-rupee',
            onNext: () => { const r = saveValues(app, rigId, b.read()); if (r.error) { sheet.say(r.error); return false; } return true; }
        });
    }
    function stepLoan() {
        const b = loanBoxes(rigId, 'unsL');
        frame('Is there a loan on this rig?', 'Only a reminder before the EMI date. No interest or months asked. Only you see this.', [b.node], {
            pic: 'landmark',
            onNext: () => {
                const typed = b.read();
                if (!typed) return true; // not answered = skip
                const r = saveLoan(app, rigId, typed);
                if (r.error) { sheet.say(r.error); return false; }
                return true;
            }
        });
    }

    function renderStep() {
        sheet.say('');
        const s = steps[idx];
        if (s === 'rig') stepRig();
        else if (s === 'support') stepSupport();
        else if (s === 'extras') stepExtras();
        else if (String(s).startsWith('papers:')) stepPapers(s.slice(7));
        else if (String(s).startsWith('service:')) stepService(s.slice(8));
        else if (s === 'readings') stepReadings();
        else if (s === 'value') stepValue();
        else if (s === 'loan') stepLoan();
        else stepVehicle(s);
    }

    // --- the end (owner, 25 Dec 2026): what happens from now on, when and how; then what is still to add
    function showEnd() {
        atEnd = true;
        sheet.say('');
        const left = missingItems(list(), rigId);
        const groups = leftGroups(list(), rigId);
        let remind = '3days';
        const jump = (g) => { only = steps = [...g.steps]; back.length = 0; idx = 0; atEnd = false; fromEnd = true; renderStep(); };
        const done = () => {
            const today = todayYmd();
            const patch = left.length ? { remindAt: remindDate(remind, today), remindOff: remind === 'off' } : { remindAt: null, remindOff: false };
            upsert(app, [makeUnit(rigId, patch, unit())]);
            sheet.close();
            app?.showToast?.(left.length ? (remind === 'off' ? 'Saved. Finish it any time from Menu → Rigs & vehicles.' : 'Saved. We will remind you to finish.') : `${rigName(rigId)} is all set`);
        };
        const next = whatNext(list(), assetOf(readAssets(), rigId), rigId, todayYmd());
        const phone = el('div', { class: 'un-phone' });
        const paintPhone = () => { const r = app?.phoneAlertRow?.(paintPhone); phone.replaceChildren(...(r ? [r] : [])); paintIcons(); };
        const foot = el('div', { class: 'un-foot' }, [
            btn(back.length ? 'Back' : 'Close', { ic: back.length ? 'chevron-left' : 'x', onclick: () => goBack() }),
            btn('Done', { kind: 'pri', ic: 'check', onclick: done })
        ]);
        sheet.body.replaceChildren(...[
            el('div', { class: 'un-q-row' }, [rigSlot('un-q-pic', rigId, 52), el('h3', { class: 'un-q', text: left.length ? `${rigName(rigId)} is ready` : `${rigName(rigId)} is all set` })]),
            el('p', { class: 'un-qsub', text: 'Bills work as before. Change this any time: Menu, Rigs & vehicles.' }),
            label('What happens now'),
            next.length ? rowBox(next.map((r) => rowEl(r.v ? { ...r, pic: r.v.type === 'compressor' ? vehiclePic('nr-pic', r.v, 36) : null } : r)), 'un-next')
                : el('p', { class: 'tt-empty', text: 'No reminder yet. Add a paper date or a service below, and we remind you in time.' }),
            next.length ? rowBox([rowEl({ art: 'bell', title: 'You see it on the bell', sub: 'On top of the app and on Home, on the day it starts. One tap when it is done.' })], 'un-how') : null,
            next.length ? phone : null,
            groups.length ? label('Still to add', groups.length) : null,
            groups.length ? rowBox(groups.map((g) => rowEl({ ...leftRow(g), chip: 'Add', tone: 'green' }, () => jump(g))), 'un-left') : null,
            left.length ? el('span', { class: 'tt-mini', text: 'Remind me to finish' }) : null,
            left.length ? chips('unsRemind', [{ key: 'tomorrow', label: 'Tomorrow' }, { key: '3days', label: 'In 3 days' }, { key: 'week', label: 'Next week' }, { key: 'off', label: 'Don\'t remind' }], { value: remind, onChange: (k) => { remind = k; } }) : null,
            foot
        ].filter(Boolean));
        sheet.scroller?.scrollTo?.({ top: 0 });
        paintPhone();
        paintIcons();
    }

    if (!steps.length) showEnd(); else renderStep();
    return { close: () => sheet.close(), isAtEnd: () => atEnd };
}

// ---------------------------------------------------------------------------------------------
// "Set up / Finish set-up" card at the top of Bills (owner only). Never a popup over the bill.
function billsCount(app) {
    return (app?.history || []).filter((b) => !b?.isSample).length;
}

export function unitCardState(app, today = todayYmd()) {
    if (!isOwnerOrLocal() || isAgent(app)) return null;
    const list = readVehicles();
    const rigs = unitRigs();
    const items = rigs.map((r) => ({ rig: r, card: cardFor(list, r.id, { today, bills: billsCount(app) }) })).filter((x) => x.card);
    if (!items.length) return null;
    const started = items.some((x) => x.card.started);
    return { items, started };
}

export function initUnits(app) {
    if (typeof document === 'undefined') return;
    const host = document.querySelector('#tab-history .ui-card .page-head-row');
    if (!host) return;
    const card = el('div', { class: 'un-card', id: 'unitSetupCard', hidden: true });
    host.insertAdjacentElement('afterend', card);

    const render = () => {
        const st = unitCardState(app);
        card.hidden = !st;
        if (!st) { card.replaceChildren(); return; }
        const first = st.items[0];
        const multi = unitRigs().length > 1;
        const onlyPapers = st.started && st.items.every((x) => x.card.left.every((m) => String(m.step).startsWith('papers:')));
        const title = onlyPapers ? 'New · Paper due dates'
            : !st.started ? 'New · Add your rig\'s vehicles'
            : multi && st.items.length > 1 ? `Finish set-up · ${st.items.length} rigs left`
                : multi ? `Finish ${first.rig.name} set-up · ${first.card.left.length} left` : `Finish rig set-up · ${first.card.left.length} left`;
        // The row on the Notifications page: what is missing, vehicle by vehicle, and why (owner, 25 Dec 2026).
        const why = 'Add these, then we remind you before a paper ends or a service is due.';
        const all = readVehicles();
        const groups = leftGroups(all, first.rig.id);
        card.ntRow = !st.started ? { title: 'Add your rig\'s vehicles', sub: 'Then we remind you of papers, service and EMI', art: 'rig', chip: '1 minute' }
            : st.items.length > 1 ? { title: `${st.items.length} rigs: details to add`, sub: st.items.slice(0, 2).map((x) => `${x.rig.name}: ${x.card.left.length}`).join(', ') + (st.items.length > 2 ? `, +${st.items.length - 2} more` : ''), art: 'rig', chip: 'To add', why,
                list: st.items.map((x) => ({ title: x.rig.name, sub: leftLine(leftGroups(all, x.rig.id)), art: 'rig', pic: rigSlot('nr-pic', x.rig, 36), chip: `${x.card.left.length} left`, go: () => openUnitSetup(app, x.rig.id, { onlyMissing: true }) })) }
                : { title: multi ? `${first.rig.name}: details to add` : 'Rig details to add', sub: leftLine(groups), art: 'rig', chip: `${first.card.left.length} left`, why,
                    list: groups.map((g) => ({ ...leftRow(g), chip: 'Add', tone: 'green', go: () => openUnitSetup(app, first.rig.id, { only: g.steps }) })) };
        const sub = onlyPapers ? 'Insurance, road tax, FC, PUC, permit. We remind you 15 days before. Not printed on bills.'
            : !st.started ? 'Rig number, support vehicle, bike, compressor and meters. About 1 minute. Not printed on bills.'
            : (multi ? st.items.slice(0, 2) : st.items).map((x) => (multi ? `${x.rig.name}: ${x.card.left.length} left`
                : x.card.left.slice(0, 3).map((m) => m.text).join(' · ') + (x.card.left.length > 3 ? ` · +${x.card.left.length - 3} more` : ''))).join(' · ') + (multi && st.items.length > 2 ? ` · +${st.items.length - 2} more rigs` : '');
        card.replaceChildren(
            el('span', { class: 'un-card-ic' }, [icon(st.started ? 'list-checks' : 'rig')]),
            el('div', { class: 'un-card-txt' }, [el('strong', { text: title }), el('small', { text: sub })]),
            el('div', { class: 'un-card-acts' }, [
                btn(st.started ? 'Continue' : 'Start', { kind: 'pri', onclick: () => openUnitSetup(app, first.rig.id, { onlyMissing: first.card.started }) }),
                btn('Later', {
                    onclick: () => {
                        const later = remindDate('3days', todayYmd());
                        upsert(app, st.items.map((x) => makeUnit(x.rig.id, { remindAt: later }, unitOf(readVehicles(), x.rig.id))));
                        app?.showToast?.('OK, we will ask again in 3 days');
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
    app.openVehicles = (opts) => openVehicles(app, opts);
    render();
    initPapersCard(app);
    initServiceCards(app);
    initEmiCard(app);
}

