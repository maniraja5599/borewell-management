// The ONE diesel form (Dec 2026, DieselNB board): Stock → Add purchase → Diesel and
// Expenses & cash → Diesel (new and change) both use it, so diesel is entered one way only.
//   Into which vehicle?  chips of the rig's vehicles (no bikes) + "Other"; tank line under it
//   Litres · Rate · Discount per litre (a button, optional) → the bar at the bottom says what you pay (only that goes to Expenses, 3-A)
//   More than the tank can take → red box: "Make it N L" / "Change tank size" / "Litres are right"
//   Bunk · Paid how · Date · Note: the same order and parts as the other Buy pages (buyForm.js, 1 Jan 2027)
// start: what was typed already (Add expense, More): { total, litres, rate, disc, paidBy, date, note, bunk, vehicleId }.
//   total = the amount typed by hand: it stays, litres and rate follow each other.
// withSource: "From a bunk / From a vehicle" (Cash only: diesel taken from a vehicle, no cost).
import { STORAGE_KEYS, storage } from '../../data/storage.js';
import { currentUser, visibleRigs } from '../../cloud/access.js';
import { el, btn, input } from '../../ui/sheet.js';
import { paintIcons } from '../../ui/icon.js';
import { picks, pic3d } from '../../ui/picks.js';
import { card, lab, two, cell, rupeeBox, dayBill, buyFoot } from './buyForm.js';
import { rigSlot } from '../../ui/rigArt.js';
import { compSlot } from '../../ui/compressorArt.js';
import { todayYmd } from '../workers/workersMath.js';
import { billRigId, multiRig } from '../team/rigFilter.js';
import { wasOnRig } from '../../cloud/moved.js';
import { askTwice, entryTitle, makeEntry, twiceText, PAID_BY, LOCAL_HOLDER } from '../cash/cashMath.js';
import { bunksNow } from '../dealers/dealerStore.js';
import { readVehicles, unitRigs, openVehicleEditor } from '../units/unitsUI.js';
import { typeOf } from '../units/unitMath.js';
import { tankRates } from './dieselRate.js';
import { fillable, tankLevel, tankRoom, boresOf, dieselBill, dieselFollow, rateFar, sameBill } from './dieselMath.js';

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
// Short names (owner, 29 Dec 2026): the rig and what it is, "Rig 1" / "Compressor". The full name of a machine is only
// in Rigs & vehicles. Two of the same kind on one rig: the last 4 of the number (or the name) tells them apart.
const KIND = { rig: 'Lorry', support: 'Support lorry' };
/** "Lorry", "Support lorry", "Compressor", "JCB"; low = in the middle of a sentence. */
export function vehKind(v, list = readVehicles(), low = false) {
    const own = String(v.type || '').startsWith('c_');
    const kind = KIND[v.type] || typeOf(v, list).label;
    const twin = list.some((x) => x && !x.unit && !x.deleted && x.id !== v.id && x.rigId === v.rigId && x.type === v.type);
    const mark = !twin ? '' : v.number ? v.number.replace(/\s+/g, '').slice(-4) : String(v.name || '').slice(0, 14).trim();
    return `${low && !own ? kind.toLowerCase() : kind}${mark ? ` ${mark}` : ''}`;
}
export const vehRig = (v) => unitRigs().find((r) => r.id === v.rigId)?.name || '';
/** In a line of text: "Rig 1 compressor". */
export const vehLabel = (v, list = readVehicles()) => (vehRig(v) ? `${vehRig(v)} ${vehKind(v, list, true)}` : vehKind(v, list));
/** To choose one: picture, rig, what it is. */
export const vehTile = (v, list, on, onclick) => el('button', { type: 'button', class: `sh-chip vh-tile${on ? ' is-dark' : ''}`, 'aria-pressed': String(on), 'data-veh': v.id, onclick }, [
    vehArt(v, 'df-cem'), el('span', {}, [vehRig(v) ? el('b', { text: vehRig(v) }) : null, el('small', { text: vehKind(v, list) })].filter(Boolean))
]);
export const vehEmoji = (v) => (v.type === 'rig' ? '🚚' : v.type === 'support' ? '🚛' : '⛽');
/** The vehicle's mark: compressor, rig and support lorry have their own picture (rig colour, 23 Dec 2026), others an emoji. */
export const vehArt = (v, cls) => ((v?.type === 'rig' || v?.type === 'support') && rigSlot(`${cls} is-art`, v.rigId, 26, v.type)) || (v?.type === 'compressor' && compSlot(`${cls} is-art`, v, 22)) || el('span', { class: cls, 'aria-hidden': 'true', text: v ? vehEmoji(v) : '⛽' });

export function dieselEditor(app, { rigId = null, existing = null, withSource = false, vehicleId: startVeh = null, bunk: startBunk = '', start = null, under = null, onSaved, onCancel, say } = {}) {
    const old = existing?.type === 'diesel' ? existing : null; // a spare or tea changed into diesel: a new form, the same entry
    const v = old || start || {};
    const vRig = old ? old.rigId : rigId;
    // No rig in a company with rigs = an Office entry: it stays Office and goes into no tank.
    const office = !vRig && visibleRigs().length > 0;
    const vehiclesNow = () => (office ? [] : rigVehicles(vRig));
    let vehicles = vehiclesNow();
    const lastVeh = readCash().find((e) => e?.type === 'diesel' && e.vehicleId && vehicles.some((x) => x.id === e.vehicleId))?.vehicleId;
    const wantVeh = start?.vehicleId || startVeh;
    let vehicleId = old || start?.vehicleId === '' ? (v.vehicleId || '') : (vehicles.some((x) => x.id === wantVeh) ? wantVeh : lastVeh || vehicles[0]?.id || '');
    const total = Number(start?.total) || 0; // typed by hand
    let kept = 'rate'; // with a total: litres or rate, what was typed last
    let source = v.source || 'bunk';
    let paidBy = v.payLater ? 'later' : v.paidBy || 'cash';
    const bunksBefore = bunksNow(app); // last used first (Dealers who sell diesel)
    let bunk = v.source === 'vehicle' ? '' : (v.bunk || startBunk || bunksBefore[0] || '');
    let fromVeh = v.source === 'vehicle' ? (v.bunk || '') : ''; // "From a vehicle": which one (no cost)
    let sure = false; // "Litres are right, save anyway"
    const lastRate = readCash().find((e) => e?.type === 'diesel' && Number(e.rate) > 0)?.rate || '';
    const twice = askTwice();
    const uid = existing ? existing.id.slice(-6) : 'n';
    const litIn = input(`dfLit${uid}`, { type: 'number', inputmode: 'decimal', min: '0', step: '0.5', placeholder: 'e.g. 100', value: v.litres ?? '' });
    const rateIn = input(`dfRate${uid}`, { type: 'number', inputmode: 'decimal', min: '0', step: '0.01', placeholder: 'e.g. 94.50', value: old ? (v.rate ?? '') : String(start?.rate || lastRate) });
    const discIn = input(`dfDisc${uid}`, { type: 'number', inputmode: 'decimal', min: '0', step: '0.01', placeholder: '0', value: v.disc ?? '' });
    let discOn = Number(v.disc) > 0;
    const discBtn = el('button', { type: 'button', class: 'by-chip df-disc', onclick: () => { discOn = !discOn; if (!discOn) discIn.value = ''; paint(); if (discOn) discIn.focus(); } }, [pic3d('percent', 22), el('b', { text: 'Discount' })]);
    const day = dayBill({ id: 'df', dateId: `dfDate${uid}`, textId: `dfNote${uid}`, date: v.date, billNo: v.note, noteText: 'Note', max: '200', placeholder: 'Note', extra: [discBtn] });
    const dateIn = day.dateIn;
    const noteIn = day.textIn;
    const bunkIn = input(`dfBunk${uid}`, { type: 'text', maxlength: '60', placeholder: source === 'vehicle' ? 'Which vehicle it came from' : 'Bunk name' });
    bunkIn.oninput = () => { if (source === 'vehicle') fromVeh = bunkIn.value.trim(); else bunk = bunkIn.value.trim(); };

    const root = el('div', { class: 'df by-form' });
    const chip = (text, on, onclick, extra = {}) => el('button', { type: 'button', class: `sh-chip${on ? ' is-dark' : ''}`, 'aria-pressed': String(on), text, onclick, ...extra });

    // Parts that change while typing (no re-render, so the keyboard stays).
    const tankLine = el('p', { class: 'df-tank' });
    const warnBox = el('div', { class: 'df-warn', role: 'alert', hidden: true });
    const totalBox = el('div', { class: 'df-total' });
    const foot = buyFoot({ cls: 'df-save', onSave: doSave });
    const saveBtn = foot.save;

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
        if (total && r > 0 && l > 0) b.pay = total;
        else b.pay = sameBill(old, l, r, d) ?? b.pay;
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
                        room.room > 0 ? btn(`Make it ${lit(room.room)}`, { kind: 'soft', cls: 'df-fix', onclick: () => { litIn.value = String(room.room); sure = false; kept = 'lit'; follow(); update(); } }) : null,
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
        // the sum, only when there is more to say than the bar at the bottom does
        const kids = [];
        if (d > 0 && r > 0 && l > 0) {
            kids.push(el('div', { class: 'sh-total-r' }, [el('span', { text: `${lit(l)} × ${rs2(r)}` }), el('span', { text: inr(b.gross) })]),
                el('div', { class: 'sh-total-r df-off' }, [el('span', { text: `Discount ${lit(l)} × ${rs2(d)}` }), el('span', { text: `− ${inr(b.off)}` })]),
                el('small', { class: 'df-per', text: `Works out to ${rs2(b.perL)} per litre` }));
        }
        // ₹950 for ₹95: said here as on the Add expense page.
        const far = !old && l > 0 ? rateFar(r, Number(lastRate)) : 0;
        if (far) kids.push(el('small', { class: 'df-per df-far', text: `${rs2(Math.abs(far))} ${far > 0 ? 'more' : 'less'} for a litre than last time. Is it right?` }));
        totalBox.hidden = !kids.length;
        totalBox.replaceChildren(...kids);
        saveBtn.disabled = blocked;
        const how = source === 'vehicle' ? '' : paidBy === 'later' ? 'pay later' : { cash: 'cash', upi: 'UPI', bank: 'bank' }[paidBy];
        foot.set([l > 0 ? lit(l) : 'Diesel', how].filter(Boolean).join(', '), source === 'vehicle' ? 'No cost' : r > 0 && l > 0 ? b.pay : 0);
    }
    // The amount was typed in Add expense: it stays, the other box follows.
    function follow() {
        const x = total && source === 'bunk' ? dieselFollow({ amount: total, typed: true, litres: litIn.value, rate: rateIn.value, disc: discIn.value, kept }) : null;
        if (x) (x.key === 'rate' ? rateIn : litIn).value = String(x.value);
    }
    litIn.oninput = () => { sure = false; kept = 'lit'; follow(); update(); };
    rateIn.oninput = () => { sure = false; kept = 'rate'; follow(); update(); };
    discIn.oninput = () => { follow(); update(); };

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
        discBtn.classList.toggle('is-on', discOn);
        discBtn.hidden = isVeh;
        const litBox = el('div', { class: 'by-rs' }, [litIn, el('span', { text: 'L' })]);
        root.replaceChildren(...[
            withSource ? picks('source', [{ key: 'bunk', label: 'From a bunk' }, { key: 'vehicle', label: 'From a vehicle' }], source, (k) => { source = k; paint(); }, { cols: 2, label: 'Where from?' }).el : null,
            card([
                vehicles.length ? el('div', {}, [lab('Into which vehicle?'), el('div', { class: 'sh-chips is-wrap df-veh' }, [
                    ...vehicles.map((x) => vehTile(x, list, vehicleId === x.id, () => { vehicleId = x.id; sure = false; paint(); })),
                    chip('Other', !vehicleId, () => { vehicleId = ''; sure = false; paint(); })
                ])]) : null,
                tankLine,
                total && !isVeh ? el('p', { class: 'df-fixed', text: `The amount stays ${inr(total)}. Litres and rate follow each other.` }) : null,
                isVeh ? cell('Litres', litBox, litIn.id) : two(cell('Litres', litBox, litIn.id), cell('Rate for a litre', rupeeBox(rateIn), rateIn.id)),
                !isVeh && discOn ? cell('Discount on a litre', rupeeBox(discIn), discIn.id) : null,
                totalBox, warnBox
            ]),
            card([
                el('div', {}, [lab(isVeh ? 'From which vehicle' : 'Bunk'), picks('bunk', [...bunks.map((x) => ({ key: x, label: x })), { key: '+', label: isVeh ? '+ Other' : '+ New', more: () => { if (isVeh) fromVeh = ''; else bunk = ''; paint(); bunkIn.value = ''; bunkIn.hidden = false; bunkIn.focus(); } }], cur, (x) => { if (isVeh) fromVeh = x; else bunk = x; paint(); }).el, bunkIn]),
                isVeh ? null : el('div', {}, [lab('Paid?'), picks('how', [...PAID_BY.map((x) => ({ ...x, pic: { cash: 'coins', upi: 'qr-code', bank: 'landmark' }[x.key] })), { key: 'later', label: 'Pay later', pic: 'clock' }], paidBy, (k) => { paidBy = k; update(); }, { cols: 4 }).el])
            ]),
            day.el, under,
            onCancel ? el('button', { type: 'button', class: 'by-other', text: 'Cancel', onclick: onCancel }) : null,
            foot.el
        ].filter(Boolean));
        update();
        paintIcons();
    }

    function doSave() {
        if (saveBtn.disabled) return;
        const res = makeEntry({
            type: 'diesel', litres: litIn.value, rate: source === 'bunk' ? rateIn.value : '', disc: source === 'bunk' ? discIn.value : '', total: total && source === 'bunk' ? total : null, source, bunk: source === 'bunk' ? bunk : fromVeh,
            paidBy, date: dateIn.value, note: noteIn.value, vehicleId: office ? '' : vehicleId, rigId: old ? old.rigId : rigId
        }, { existing, me: currentUser() || LOCAL_HOLDER });
        if (res.error) { say?.(res.error); return; }
        const cur = readCash();
        const hit = twice(cur, res.entry);
        if (hit) { say?.(twiceText(hit, entryTitle(hit), currentUser() || LOCAL_HOLDER)); return; }
        const next = cur.some((x) => x.id === res.entry.id) ? cur.map((x) => (x.id === res.entry.id ? res.entry : x)) : [res.entry, ...cur];
        if (!save(app, next)) return;
        window.dispatchEvent(new CustomEvent('drillrig:stock-changed'));
        window.dispatchEvent(new CustomEvent('drillrig:diesel-changed'));
        onSaved?.(res.entry);
    }

    paint();
    /** What is typed now: another rig or another tab builds the form again with it. */
    root.typed = () => ({ ...(total ? { total } : {}), litres: litIn.value, rate: rateIn.value, disc: discIn.value, paidBy, payLater: paidBy === 'later', date: dateIn.value, note: noteIn.value, source, bunk: source === 'bunk' ? bunk : fromVeh, vehicleId });
    return root;
}
