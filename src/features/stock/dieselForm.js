// The ONE diesel form (Dec 2026, DieselNB board): Stock → Add purchase → Diesel and
// Expenses & cash → Diesel (new and change) both use it, so diesel is entered one way only.
//   Into which vehicle?  chips of the rig's vehicles (no bikes) + "Other"; tank line under it
//   Litres · Rate · Discount per litre (optional) → "You pay" (only that goes to Expenses, 3-A)
//   More than the tank can take → red box: "Make it N L" / "Change tank size" / "Litres are right"
//   Bunk · Paid by · Date · Note
// withSource: "From a bunk / From a vehicle" (Cash only: diesel taken from a vehicle, no cost).
import { STORAGE_KEYS, storage } from '../../data/storage.js';
import { currentUser, visibleRigs } from '../../cloud/access.js';
import { el, btn, input } from '../../ui/sheet.js';
import { paintIcons } from '../../ui/icon.js';
import { slot3d } from '../../ui/icons3d.js';
import { rigSlot } from '../../ui/rigArt.js';
import { todayYmd } from '../workers/workersMath.js';
import { billRigId, multiRig } from '../team/rigFilter.js';
import { wasOnRig } from '../../cloud/moved.js';
import { makeEntry, PAID_BY, LOCAL_HOLDER } from '../cash/cashMath.js';
import { bunksNow } from '../dealers/dealerStore.js';
import { readVehicles, unitRigs, openVehicleEditor } from '../units/unitsUI.js';
import { typeOf } from '../units/unitMath.js';
import { tankRates } from './dieselRate.js';
import { fillable, tankLevel, tankRoom, boresOf, dieselBill } from './dieselMath.js';

const inr = (n) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;
const rs2 = (n) => `₹${(Number(n) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const lit = (n) => `${Math.round(Number(n) || 0).toLocaleString('en-IN')} L`;
const readCash = () => storage.getList(STORAGE_KEYS.cash) || [];
const save = (app, list) => (app?.saveToStorage ? app.saveToStorage(STORAGE_KEYS.cash, list) : (storage.setList(STORAGE_KEYS.cash, list), true));

/** Which rig's vehicles: the given rig, or the only rig when there is one. */
export const vehicleRig = (rigId) => rigId || (multiRig() ? null : unitRigs()[0]?.id || null);
/** Rig of a money entry: Stock works on "the whole company" (null) when there is one rig, but a
 *  cash entry without a rig is an Office one (managers may not save those): use that one rig. */
export const cashRig = (rigId) => rigId || (visibleRigs().length === 1 ? visibleRigs()[0].id : null);
/** The rig's vehicles that take diesel, rig lorry first. */
export function rigVehicles(rigId) {
    const r = vehicleRig(rigId);
    if (!r) return [];
    const order = ['rig', 'support', 'compressor'];
    const o = (v) => { const i = order.indexOf(v.type); return i < 0 ? 9 : i; };
    return readVehicles().filter((v) => fillable(v) && v.rigId === r).sort((a, b) => o(a) - o(b));
}
/** The bores a vehicle worked on (for how full its tank is): those of its rig; after a move, of the rig it was on that day. */
export const vehicleBores = (app, v) => boresOf(app?.history || [], {
    rigId: multiRig() ? vehicleRig(v.rigId) : null, rigOf: billRigId, on: v.rigLog?.length ? (rig, day) => wasOnRig(v, rig, day) : null
});
export const vehLabel = (v, list = readVehicles()) => `${typeOf(v, list).label.replace(' vehicle', ' lorry')}${v.number ? ` · ${v.number.replace(/\s+/g, '').slice(-4)}` : v.name ? ` · ${v.name}` : ''}`;
export const vehEmoji = (v) => (v.type === 'rig' ? '🚚' : v.type === 'support' ? '🚛' : '⛽');
/** The vehicle's mark: compressor, rig and support lorry have their own picture (rig colour, 23 Dec 2026), others an emoji. */
export const vehArt = (v, cls) => ((v?.type === 'rig' || v?.type === 'support') && rigSlot(`${cls} is-art`, v.rigId, 26, v.type)) || (v?.type === 'compressor' && slot3d(`${cls} is-art`, 'compressor', 22)) || el('span', { class: cls, 'aria-hidden': 'true', text: v ? vehEmoji(v) : '⛽' });

export function dieselEditor(app, { rigId = null, existing = null, withSource = false, vehicleId: startVeh = null, bunk: startBunk = '', onSaved, onCancel, say } = {}) {
    const v = existing || {};
    const vRig = existing ? existing.rigId : rigId;
    // No rig in a company with rigs = an Office entry: it stays Office and goes into no tank.
    const office = !vRig && visibleRigs().length > 0;
    const vehiclesNow = () => (office ? [] : rigVehicles(vRig));
    let vehicles = vehiclesNow();
    const lastVeh = readCash().find((e) => e?.type === 'diesel' && e.vehicleId && vehicles.some((x) => x.id === e.vehicleId))?.vehicleId;
    let vehicleId = existing ? (v.vehicleId || '') : (vehicles.some((x) => x.id === startVeh) ? startVeh : lastVeh || vehicles[0]?.id || '');
    let source = v.source || 'bunk';
    let paidBy = v.payLater ? 'later' : v.paidBy || 'cash';
    const bunksBefore = bunksNow(app); // last used first (Dealers who sell diesel)
    let bunk = v.source === 'vehicle' ? '' : (v.bunk || startBunk || bunksBefore[0] || '');
    let fromVeh = v.source === 'vehicle' ? (v.bunk || '') : ''; // "From a vehicle": which one (no cost)
    let sure = false; // "Litres are right, save anyway"
    const lastRate = readCash().find((e) => e?.type === 'diesel' && Number(e.rate) > 0)?.rate || '';
    const uid = existing ? existing.id.slice(-6) : 'n';
    const litIn = input(`dfLit${uid}`, { type: 'number', inputmode: 'decimal', min: '0', step: '0.5', placeholder: 'e.g. 100', value: v.litres ?? '' });
    const rateIn = input(`dfRate${uid}`, { type: 'number', inputmode: 'decimal', min: '0', step: '0.01', placeholder: 'e.g. 94.50', value: existing ? (v.rate ?? '') : String(lastRate) });
    const discIn = input(`dfDisc${uid}`, { type: 'number', inputmode: 'decimal', min: '0', step: '0.01', placeholder: '0', value: v.disc ?? '' });
    const dateIn = input(`dfDate${uid}`, { type: 'date', value: v.date || todayYmd(), max: todayYmd() });
    const noteIn = input(`dfNote${uid}`, { type: 'text', maxlength: '200', placeholder: 'Optional', value: v.note || '' });
    const bunkIn = input(`dfBunk${uid}`, { type: 'text', maxlength: '60', placeholder: source === 'vehicle' ? 'Which vehicle it came from' : 'Bunk name' });
    bunkIn.oninput = () => { if (source === 'vehicle') fromVeh = bunkIn.value.trim(); else bunk = bunkIn.value.trim(); };

    const root = el('div', { class: 'df' });
    const lab = (t) => el('div', { class: 'sh-lab', text: t });
    const box = (kids) => el('div', { class: 'sh-box' }, kids);
    const chip = (text, on, onclick, extra = {}) => el('button', { type: 'button', class: `sh-chip${on ? ' is-dark' : ''}`, 'aria-pressed': String(on), text, onclick, ...extra });

    // Parts that change while typing (no re-render, so the keyboard stays).
    const tankLine = el('p', { class: 'df-tank' });
    const warnBox = el('div', { class: 'df-warn', role: 'alert', hidden: true });
    const totalBox = el('div', { class: 'sh-total df-total' });
    const saveBtn = btn('Save diesel', { kind: 'pri', ic: 'check', cls: 'sh-add df-save', onclick: doSave });

    const info = () => {
        const veh = vehicles.find((x) => x.id === vehicleId);
        if (!veh) return null;
        return { veh, lv: tankLevel(veh, { cash: readCash(), bores: vehicleBores(app, veh), today: todayYmd(), skipId: existing?.id || null, ...tankRates(veh.rigId) }) };
    };

    function update() {
        const l = Number(litIn.value) || 0;
        const r = source === 'vehicle' ? 0 : Number(rateIn.value) || 0;
        const d = source === 'vehicle' ? 0 : Math.max(0, Number(discIn.value) || 0);
        const b = dieselBill(l, r, d);
        // tank line + warning
        const x = info();
        let blocked = false;
        warnBox.hidden = true;
        if (x && x.lv.tank) {
            const { tank, level } = x.lv;
            const now = level === null ? `Tank ${lit(tank.size)}` : `Tank ${lit(tank.size)} · about ${lit(level)} in it`;
            tankLine.textContent = l > 0 && level !== null ? `${now} → after ${lit(Math.min(tank.size, level + l))}` : now;
            const room = tankRoom(x.lv, l);
            if (room.over) {
                blocked = !sure;
                warnBox.hidden = false;
                warnBox.replaceChildren(
                    el('strong', { text: '⚠ More than the tank can take' }),
                    el('small', { text: `${vehLabel(x.veh)} tank ${lit(tank.size)}${level !== null ? ` · about ${lit(level)} already in it` : ''} → room for ${lit(room.room)}. You typed ${lit(l)}.` }),
                    el('div', { class: 'df-warn-acts' }, [
                        room.room > 0 ? btn(`Make it ${lit(room.room)}`, { kind: 'soft', cls: 'df-fix', onclick: () => { litIn.value = String(room.room); sure = false; update(); } }) : null,
                        btn('Change tank size', { kind: 'soft', cls: 'df-size', onclick: () => openVehicleEditor(app, { rigId: x.veh.rigId, existing: x.veh, onDone: () => paint() }) })
                    ].filter(Boolean)),
                    el('button', { type: 'button', class: `sh-toggle df-sure${sure ? ' is-on' : ''}`, 'aria-pressed': String(sure), onclick: () => { sure = !sure; update(); } }, [
                        el('span', { class: 'sh-sw', 'aria-hidden': 'true' }), el('span', { text: 'Litres are right, save anyway' })
                    ])
                );
            }
        } else if (x) {
            tankLine.replaceChildren(el('span', { text: 'Tank size not set · ' }), el('button', { type: 'button', class: 'df-link', text: 'Set tank size', onclick: () => openVehicleEditor(app, { rigId: x.veh.rigId, existing: x.veh, onDone: () => paint() }) }));
        } else {
            tankLine.textContent = vehicles.length ? 'Not counted in any tank' : '';
        }
        tankLine.hidden = !tankLine.textContent;
        // total
        const kids = [];
        if (r > 0 && l > 0) {
            kids.push(el('div', { class: 'sh-total-r' }, [el('span', { text: `${lit(l)} × ${rs2(r)}` }), el('span', { text: inr(b.gross) })]));
            if (d > 0) kids.push(el('div', { class: 'sh-total-r df-off' }, [el('span', { text: `Discount ${lit(l)} × ${rs2(d)}` }), el('span', { text: `− ${inr(b.off)}` })]));
        }
        kids.push(el('div', { class: 'sh-total-m' }, [el('b', { text: 'You pay' }), el('strong', { text: r > 0 && l > 0 ? inr(b.pay) : source === 'vehicle' ? 'No cost' : '₹0' })]));
        if (d > 0 && r > 0 && l > 0) kids.push(el('small', { class: 'df-per', text: `Works out to ${rs2(b.perL)} per litre · ${paidBy === 'later' ? 'to pay the bunk, in Dealers' : 'this goes to Expenses'}` }));
        totalBox.replaceChildren(...kids);
        saveBtn.disabled = blocked;
        saveBtn.querySelector('span:last-child')?.replaceChildren(document.createTextNode(r > 0 && l > 0 ? `${existing ? 'Save' : 'Save diesel'} · ${inr(b.pay)}` : (existing ? 'Save' : 'Save diesel')));
    }
    litIn.oninput = () => { sure = false; update(); };
    rateIn.oninput = discIn.oninput = update;

    function paint() {
        vehicles = vehiclesNow(); // a tank size changed from the warning shows at once
        const list = readVehicles();
        const isVeh = source === 'vehicle';
        // Bunk: the bunks used before. From a vehicle: the rig's other vehicles (no cost, no rate).
        const bunks = isVeh ? vehicles.filter((x) => x.id !== vehicleId).map((x) => vehLabel(x, list)) : bunksBefore.slice(0, 4);
        const cur = isVeh ? fromVeh : bunk;
        bunkIn.hidden = !cur || bunks.includes(cur);
        if (!bunkIn.hidden) bunkIn.value = cur;
        bunkIn.placeholder = isVeh ? 'Which vehicle it came from' : 'Bunk name';
        root.replaceChildren(...[
            withSource ? el('div', { class: 'sh-chips' }, [
                chip('From a bunk', source === 'bunk', () => { source = 'bunk'; paint(); }),
                chip('From a vehicle', source === 'vehicle', () => { source = 'vehicle'; paint(); })
            ]) : null,
            vehicles.length ? lab('INTO WHICH VEHICLE?') : null,
            vehicles.length ? el('div', { class: 'sh-chips is-wrap df-veh' }, [
                ...vehicles.map((x) => { const c = chip('', vehicleId === x.id, () => { vehicleId = x.id; sure = false; paint(); }, { 'data-veh': x.id }); c.replaceChildren(vehArt(x, 'df-cem'), el('span', { text: vehLabel(x, list) })); return c; }),
                chip('Other', !vehicleId, () => { vehicleId = ''; sure = false; paint(); })
            ]) : null,
            tankLine,
            isVeh ? el('div', {}, [lab('LITRES'), box([litIn, el('small', { class: 'sh-hint', text: 'L' })])])
                : el('div', { class: 'df-two' }, [
                    el('div', {}, [lab('LITRES'), box([litIn, el('small', { class: 'sh-hint', text: 'L' })])]),
                    el('div', {}, [lab('RATE ₹ / LITRE'), box([el('span', { class: 'sh-rs', text: '₹' }), rateIn])])
                ]),
            warnBox,
            source === 'bunk' ? lab('DISCOUNT ₹ / LITRE (OPTIONAL)') : null,
            source === 'bunk' ? box([el('span', { class: 'sh-rs', text: '₹' }), discIn]) : null,
            lab(source === 'vehicle' ? 'FROM WHICH VEHICLE' : 'BUNK'),
            el('div', { class: 'sh-chips is-wrap' }, [
                ...bunks.map((x) => chip(x, x === cur, () => { if (isVeh) fromVeh = x; else bunk = x; paint(); })),
                chip(isVeh ? '+ Other' : '+ New', Boolean(cur) && !bunks.includes(cur), () => { bunkIn.hidden = false; bunkIn.focus(); })
            ]),
            bunkIn,
            isVeh ? null : lab('PAID BY'),
            isVeh ? null : el('div', { class: 'sh-chips is-wrap' }, [...PAID_BY, { key: 'later', label: 'Pay later' }].map((p) => chip(p.label, p.key === paidBy, () => { paidBy = p.key; paint(); }))),
            lab('DATE'), box([dateIn]),
            lab('NOTE'), box([noteIn]),
            totalBox,
            el('div', { class: 'df-acts' }, [onCancel ? btn('Cancel', { onclick: onCancel }) : null, saveBtn].filter(Boolean))
        ].filter(Boolean));
        update();
        paintIcons();
    }

    function doSave() {
        if (saveBtn.disabled) return;
        const res = makeEntry({
            type: 'diesel', litres: litIn.value, rate: source === 'bunk' ? rateIn.value : '', disc: source === 'bunk' ? discIn.value : '', source, bunk: source === 'bunk' ? bunk : fromVeh,
            paidBy, date: dateIn.value, note: noteIn.value, vehicleId: office ? '' : vehicleId, rigId: existing ? existing.rigId : rigId
        }, { existing, me: currentUser() || LOCAL_HOLDER });
        if (res.error) { say?.(res.error); return; }
        const cur = readCash();
        const next = cur.some((x) => x.id === res.entry.id) ? cur.map((x) => (x.id === res.entry.id ? res.entry : x)) : [res.entry, ...cur];
        if (!save(app, next)) return;
        window.dispatchEvent(new CustomEvent('drillrig:stock-changed'));
        window.dispatchEvent(new CustomEvent('drillrig:diesel-changed'));
        onSaved?.(res.entry);
    }

    paint();
    return root;
}
