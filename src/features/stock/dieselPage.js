// Stock → Diesel card opens this page (owner, 18 Dec 2026 — before it opened Expenses):
//   TANKS NOW   each vehicle's tank, about how much is left (tankRows, dieselUI.js)
//   on top      this month: litres, amount, litres per ft drilled (dieselMonth, stockHubMath.js)
//   All rigs    (owner, 23 Dec 2026) the total, then each rig, most litres first; tap one to open it
//   one rig     the total, then each vehicle's litres and amount
//   FILLS       this month's diesel entries, newest first
//   + Add diesel → the one diesel form (Stock → Add purchase → Diesel). The money still goes to
//   Expenses, as before. Nothing is stored here: it only reads Cash and Vehicles.
import { el, btn, openSheet, rowIcons } from '../../ui/sheet.js';
import { paintIcons } from '../../ui/icon.js';
import { can, getAccess, visibleRigs, isOwnerOrLocal, getRole, currentUser } from '../../cloud/access.js';
import { LOCAL_HOLDER } from '../cash/cashMath.js';
import { STORAGE_KEYS, storage } from '../../data/storage.js';
import { todayYmd } from '../workers/workersMath.js';
import { shortDate } from '../tools/toolsMath.js';
import { billRigId } from '../team/rigFilter.js';
import { rigSlot } from '../../ui/rigArt.js';
import { slot3d } from '../../ui/icons3d.js';
import { typeOf } from '../units/unitMath.js';
import { rigPick } from '../../ui/rigPick.js';
import { readVehicles } from '../units/unitsUI.js';
import { dieselMonth, dieselByRig, dieselByVehicle } from './stockHubMath.js';
import { tankRows } from './dieselUI.js';
import { vehLabel, vehArt, dieselEditor } from './dieselForm.js';

const readCash = () => storage.getList(STORAGE_KEYS.cash) || [];
const inr = (n) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;
const lit = (n) => `${Math.round(Number(n) || 0).toLocaleString('en-IN')} L`;
const saveCash = (app, list) => (app?.saveToStorage ? app.saveToStorage(STORAGE_KEYS.cash, list) : (storage.setList(STORAGE_KEYS.cash, list), true));
/** The same rule as Expenses: the owner / office, or the person who added it (not after it was received). */
const mayEdit = (e) => can('expenses') && (isOwnerOrLocal() || getRole() === 'office' || (!e.receivedAt && e.holderId === (currentUser() || LOCAL_HOLDER).id));

/** ✏️ a fill: the ONE diesel form, filled in (19 Dec 2026). */
export function editFill(app, e) {
    const sh = openSheet({ title: 'Edit diesel', sub: shortDate(e.date), ic: 'fuel' });
    sh.body.replaceChildren(dieselEditor(app, {
        rigId: e.rigId, existing: e, withSource: true,
        say: (t) => sh.say(t),
        onCancel: () => sh.close(),
        onSaved: (x) => { sh.close(); app?.showToast?.(`Diesel saved · ${lit(x.litres)}${x.amount ? ` · ${inr(x.amount)}` : ''}`); }
    }));
    paintIcons();
}

/** This month's diesel entries of a rig (null = all), newest first. */
export function monthFills(cash, { month, rigId = null } = {}) {
    return (Array.isArray(cash) ? cash : [])
        .filter((e) => e && !e.deleted && e.type === 'diesel' && String(e.date || '').startsWith(month) && (!rigId || e.rigId === rigId))
        .sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
}

export function openDieselPage(app, { rigId: startRig = null } = {}) {
    const ALL = 'all';
    // with 2 or more rigs, no rig given = All rigs
    let rigId = startRig || (visibleRigs().length > 1 ? ALL : null);
    const month = todayYmd().slice(0, 7);
    const monthName = new Date().toLocaleString('en-IN', { month: 'long' });
    const events = ['drillrig:stock-changed', 'drillrig:cash-changed', 'drillrig:vehicles-changed', 'drillrig:diesel-changed'];
    const sheet = openSheet({ title: 'Diesel', sub: monthName, ic: 'fuel', onClose: () => events.forEach((ev) => window.removeEventListener(ev, render)) });

    function render() {
        const rigs = visibleRigs();
        if (rigId === ALL && rigs.length < 2) rigId = rigs[0]?.id || null;
        if (rigs.length > 1) sheet.setSub([rigId === ALL ? 'All rigs' : rigs.find((r) => r.id === rigId)?.name, monthName].filter(Boolean).join(' · '));
        const cash = readCash();
        const all = rigId === ALL;
        const d = dieselMonth(cash, app.history || [], { month, rigId: all ? null : rigId, rigOf: billRigId });
        const fills = all ? [] : monthFills(cash, { month, rigId });
        const vehicles = readVehicles();
        const tanks = all ? null : tankRows(app, rigId);
        const stat = (label, value) => el('div', { class: 'dp-stat' }, [el('small', { text: label }), el('strong', { text: value })]);
        // One line: picture, name, litres, amount, and a bar beside the biggest one.
        const barRow = (tag, art, name, sub, x, max, attrs = {}) => el(tag, { class: 'dp-bar', ...attrs }, [
            el('span', { class: 'dp-bar-top' }, [art,
                el('span', { class: 'dp-tx' }, [el('strong', { text: name }), sub ? el('small', { text: sub }) : null]),
                el('span', { class: 'dp-amt' }, [el('b', { text: lit(x.litres) }), el('small', { text: inr(x.amount) })])]),
            el('i', { class: 'dp-track' }, [el('b', { style: `width:${max > 0 ? Math.max(x.litres > 0 ? 3 : 0, Math.round((x.litres / max) * 100)) : 0}%` })])
        ]);
        const rigRows = () => {
            // hidden rigs too, when they had diesel this month: the rows add up to the total
            const known = getAccess()?.rigs || [];
            const rows = dieselByRig(cash, app.history || [], { month, rigIds: known.map((r) => r.id), rigOf: billRigId });
            const max = Math.max(0, ...rows.map((x) => x.litres));
            return rows.map((x) => {
                const r = known.find((k) => k.id === x.id);
                const sub = [x.feet ? `${Math.round(x.feet).toLocaleString('en-IN')} ft` : '', x.perFt !== null ? `${x.perFt} L per ft` : ''].filter(Boolean).join(' · ') || (r ? 'No bore this month' : 'Not on a rig');
                const open = r && !r.archived;
                return barRow(open ? 'button' : 'div', r ? rigSlot('dp-em is-art', r, 30) : slot3d('dp-em is-art', 'fuel', 26), r ? `${r.name}${r.archived ? ' (hidden)' : ''}` : 'Office', sub, x, max,
                    open ? { type: 'button', 'data-rig': r.id, onclick: () => { rigId = r.id; render(); sheet.scroller.scrollTop = 0; } } : {});
            });
        };
        const vehicleRows = () => {
            const rows = dieselByVehicle(fills, vehicles.map((v) => v.id));
            const max = Math.max(0, ...rows.map((x) => x.litres));
            return rows.map((x) => {
                const v = vehicles.find((k) => k.id === x.vehicleId);
                return barRow('div', vehArt(v, 'dp-em'), v ? typeOf(v, vehicles).label.replace(' vehicle', ' lorry') : 'Not marked', v ? v.number || v.name || '' : 'No vehicle was chosen for it', x, max);
            });
        };
        const lab = (t) => el('div', { class: 'sh-lab', text: t });
        const none = () => el('p', { class: 'sh-note', text: `No diesel saved in ${monthName} yet.` });
        const vRows = vehicleRows();
        const rRows = all ? rigRows() : [];
        sheet.body.replaceChildren(...[
            rigs.length > 1 ? rigPick('dpRig', [{ key: ALL, label: 'All rigs' }, ...rigs.map((r) => ({ key: r.id, label: r.name }))], rigId, (k) => { rigId = k; render(); }, { title: 'Diesel of which rig?' }) : null,
            el('div', { class: 'dp-stats' }, [
                stat('Litres', lit(d.litres)),
                stat('Amount', inr(d.amount)),
                stat('Per ft', d.perFt !== null ? `${d.perFt} L` : '—')
            ]),
            ...(all ? [lab('EACH RIG, MOST FIRST'), ...(rRows.length ? rRows : [none()]), rRows.length ? el('p', { class: 'sh-note is-mid', text: 'Tap a rig to see its vehicles, tanks and fills.' }) : null] : [
                vRows.length ? lab('EACH VEHICLE') : null, ...vRows,
                lab('TANKS NOW'),
                tanks || el('p', { class: 'sh-note', text: 'No tank yet. Set the tank size of a vehicle in Rigs & vehicles to see about how much is left.' })
            ]),
            all ? null : el('div', { class: 'sh-lab', text: `FILLS${fills.length ? ` · ${fills.length}` : ''}` }),
            all ? null : fills.length ? el('div', { class: 'dp-fills' }, fills.slice(0, 40).map((e) => {
                const v = vehicles.find((x) => x.id === e.vehicleId);
                return el('div', { class: 'dp-fill' }, [
                    vehArt(v, 'dp-em'),
                    el('span', { class: 'dp-tx' }, [
                        el('strong', { text: `${shortDate(e.date)} · ${v ? vehLabel(v, vehicles) : 'Not marked'}` }),
                        e.bunk || e.note ? el('small', { text: e.bunk || e.note }) : null
                    ]),
                    el('span', { class: 'dp-amt' }, [el('b', { text: lit(e.litres) }), el('small', { text: e.amount ? inr(e.amount) : e.payLater ? `${inr(e.dueAmount)} · pay later` : 'no cost' })]),
                    rowIcons({
                        what: 'diesel fill',
                        onEdit: mayEdit(e) ? () => editFill(app, e) : null,
                        onDelete: isOwnerOrLocal() ? () => app.confirmDeleteModal?.({
                            title: 'Delete this diesel fill?', subtitle: 'Only if it was added by mistake',
                            itemLabel: `${shortDate(e.date)} · ${lit(e.litres)}${e.amount ? ` · ${inr(e.amount)}` : ''}`,
                            message: 'It also comes off Expenses and the tank. This cannot be undone.', confirmBtnLabel: 'Delete',
                            onConfirm: () => {
                                saveCash(app, readCash().filter((x) => x.id !== e.id));
                                window.dispatchEvent(new CustomEvent('drillrig:diesel-changed'));
                            }
                        }) : null
                    })
                ].filter(Boolean));
            })) : none(),
            can('expenses')
                ? btn('Add diesel', { kind: 'pri', ic: 'plus', cls: 'sh-add', onclick: () => { sheet.close(); app.openPurchase?.({ rigId: all ? null : rigId, askRig: all, tab: 'diesel' }); } })
                : el('p', { class: 'sh-note', text: 'Diesel is entered in Expenses. Ask the owner to give you the Expenses tick.' }),
            el('p', { class: 'sh-note', text: 'The money also goes to Expenses. Pay later: it goes to Dealers, and to Expenses when you pay the bunk.' })
        ].filter(Boolean));
        paintIcons();
    }
    events.forEach((ev) => window.addEventListener(ev, render));
    render();
}
