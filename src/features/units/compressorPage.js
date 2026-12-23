// Compressor page (owner 20 Dec 2026, canvas "Work details" C1): the rig's compressor with its own
// picture, hour meter now, this month's hours, hours per bore, diesel per hour (62 L/hr until the
// owner changes it, right here), and each service with a bar. "Mark serviced" opens the ONE
// service-done form (serviceUI.openServiceDone); "Edit services" opens the ONE vehicle form, where
// items are added or removed (with a warning). Opens from Work details (step 1 "Details ›" and the
// Saved screen). Nothing here is on a bill.
import { el, btn, input, openSheet, label } from '../../ui/sheet.js';
import { paintIcons } from '../../ui/icon.js';
import { slot3d } from '../../ui/icons3d.js';
import { compSlot } from '../../ui/compressorArt.js';
import { billRigId, multiRig } from '../team/rigFilter.js';
import { wasOnRig } from '../../cloud/moved.js';
import { boreSpeed } from '../work/workMath.js';
import { isHired } from '../../core/hired.js';
import { readVehicles, putVehicle, unitRigs, canSeeVehicles, openVehicleEditor } from './unitsUI.js';
import { openServiceDone } from './serviceUI.js';
import { rigDiesel, dieselFor } from '../stock/dieselRate.js';
import { rigCompressor, serviceState, serviceWhen } from './unitMath.js';
import { todayYmd } from '../workers/workersMath.js';

const fmt = (n) => Number(n).toLocaleString('en-IN', { maximumFractionDigits: 1 });

/** The rig whose compressor a bill uses: its own rig when it has one, else the first. */
export function compressorRigOf(bill) {
    const rigs = unitRigs();
    const want = billRigId(bill);
    return rigs.some((r) => r.id === want) ? want : rigs[0].id;
}

/** Services that need care now: [{ item, state: 'over' | 'soon', text }], most urgent first. */
export function compressorAlerts(v) {
    if (!v?.service?.on) return [];
    const rank = { over: 0, soon: 1 };
    return (v.service.items || [])
        .map((item) => ({ item, ...serviceState(v, item) }))
        .filter((x) => x.state === 'over' || x.state === 'soon')
        .sort((a, b) => rank[a.state] - rank[b.state] || (a.left / a.item.every) - (b.left / b.item.every))
        .map((x) => ({ item: x.item, state: x.state, text: x.state === 'over' ? `${x.item.label} ${serviceWhen(v, x.item)}` : `${x.item.label} ${serviceWhen(v, x.item)}` }));
}

/** Hours of a rig's compressor from work details: { month, bores, perBore } for the month 'YYYY-MM'. One that moved: the rig it was on that day. */
export function compressorHours(bills, v, month) {
    let hrs = 0;
    let bores = 0;
    for (const b of bills || []) {
        if (!b || b.deleted || !b.work || isHired(b)) continue;
        const day = String(b.billDate || b.createdAt || '').slice(0, 10);
        if (!day.startsWith(month)) continue;
        if (v.rigLog?.length ? !wasOnRig(v, billRigId(b), day) : multiRig() && billRigId(b) !== v.rigId) continue;
        const h = boreSpeed(b.work, b.snapshot || {}).hours;
        if (h === null || !(h > 0)) continue;
        hrs += h;
        bores += 1;
    }
    hrs = Math.round(hrs * 10) / 10;
    return { month: hrs, bores, perBore: bores ? Math.round((hrs / bores) * 10) / 10 : null };
}

export function openCompressor(app, { rigId = null } = {}) {
    if (!canSeeVehicles()) { app?.showToast?.('Ask the owner for access to vehicles.'); return null; }
    const rid = rigId || unitRigs()[0].id;
    const sheet = openSheet({ title: 'Compressor', sub: unitRigs().find((r) => r.id === rid)?.name || 'Rig 1', ic: 'compressor', onClose: () => window.removeEventListener('drillrig:vehicles-changed', render) });
    let editDiesel = false;

    function render() {
        const v = rigCompressor(readVehicles(), rid);
        if (!v) {
            sheet.body.replaceChildren(
                el('div', { class: 'cp-top' }, [slot3d('cp-art', 'compressor', 96), el('p', { class: 'cp-sub', text: 'No compressor on this rig yet. It is added by itself when the first close reading is saved in Work details.' })])
            );
            return;
        }
        const now = v.hrs?.now;
        const hrs = compressorHours(app.history || [], v, todayYmd().slice(0, 7));
        const diesel = rigDiesel(app, rid);
        const dph = diesel.perHr;
        const used = dieselFor(hrs.month, diesel);
        const dieselBox = editDiesel
            ? el('span', { class: 'cp-st cp-dedit' }, [
                input('cpDph', { type: 'text', inputmode: 'decimal', value: String(dph), maxlength: '5', 'aria-label': 'Diesel litres per hour' }),
                btn('Save', {
                    kind: 'pri',
                    onclick: () => {
                        const n = Number(String(document.getElementById('cpDph')?.value || '').replace(/,/g, ''));
                        if (!(n > 0 && n < 1000)) { sheet.say('Type litres per hour, for example 62.'); return; }
                        if (putVehicle(app, { ...v, dieselPerHr: Math.round(n * 10) / 10, updatedAt: new Date().toISOString() })) { editDiesel = false; sheet.say(''); app?.showToast?.(`✅ Diesel ${fmt(n)} L/hr`); render(); }
                    }
                })
            ])
            : el('button', { type: 'button', class: 'cp-st is-tap', 'aria-label': 'Change diesel per hour', onclick: () => { editDiesel = true; render(); setTimeout(() => document.getElementById('cpDph')?.select(), 30); } }, [
                el('b', { text: `${fmt(dph)} L` }), el('small', { text: 'diesel per hr ✎' })
            ]);
        const items = v.service?.on ? (v.service.items || []) : [];
        const rows = items.map((it) => {
            const s = serviceState(v, it);
            const used = it.last && now !== undefined && now !== null ? Math.max(0, now - it.last.at) : null;
            const pct = used === null ? 0 : Math.min(100, Math.round((used / it.every) * 100));
            const when = s.state === 'none' ? 'add last service' : s.state === 'over' ? `${serviceWhen(v, it)}` : s.state === 'soon' ? serviceWhen(v, it) : serviceWhen(v, it);
            return el('button', { type: 'button', class: `cp-svc is-${s.state}`, onclick: () => (s.state === 'none' ? openVehicleEditor(app, { rigId: rid, existing: v }) : openServiceDone(app, { vehicleId: v.id, key: it.key })) }, [
                el('span', { class: 'cp-svc-l' }, [el('strong', { text: it.label }), el('span', { class: 'cp-when', text: s.state === 'over' ? `Due · ${when}` : when })]),
                el('span', { class: 'cp-trk' }, [el('i', { style: `width:${pct}%` })]),
                el('small', { text: it.last ? `Done at ${fmt(it.last.at)} hrs · every ${fmt(it.every)} hrs` : `Every ${fmt(it.every)} hrs` })
            ]);
        });
        const urgent = compressorAlerts(v)[0];
        sheet.body.replaceChildren(...[
            el('div', { class: 'cp-top' }, [
                compSlot('cp-art', v, 96),
                el('strong', { class: 'cp-hrs', text: now !== undefined && now !== null ? `${fmt(now)} hrs` : 'No reading yet' }),
                el('p', { class: 'cp-sub', text: v.hrs?.on ? `Hour meter · last reading ${v.hrs.on.split('-').reverse().slice(0, 2).join('/')}` : 'Hour meter' })
            ]),
            el('div', { class: 'cp-stats' }, [
                el('span', { class: 'cp-st' }, [el('b', { text: fmt(hrs.month) }), el('small', { text: 'hrs this month' })]),
                el('span', { class: 'cp-st' }, [el('b', { text: hrs.perBore === null ? '—' : fmt(hrs.perBore) }), el('small', { text: 'hrs per bore' })]),
                dieselBox
            ]),
            hrs.month > 0 ? el('p', { class: 'cp-sub cp-dline', text: `≈ ${fmt(used.litres)} L diesel this month${used.amount ? ` · ≈ ₹${fmt(used.amount)}` : ''} (${fmt(hrs.month)} hrs × ${fmt(dph)} L)` }) : null,
            diesel.from === 'you' ? null : el('p', { class: 'cp-sub cp-dline', text: diesel.from === 'fills' ? 'Diesel per hr is worked out from your diesel fills. Tap it to set your own.' : 'Diesel per hr is a usual number. Tap it to set your own.' }),
            label('Service', items.length || null),
            items.length ? el('div', { class: 'cp-svcs' }, rows) : el('p', { class: 'tt-empty', text: 'Service reminders are off for this compressor.' }),
            el('div', { class: 'tt-acts cp-acts' }, [
                btn('Edit services', { ic: 'pencil', onclick: () => openVehicleEditor(app, { rigId: rid, existing: v }) }),
                urgent ? btn('Mark serviced', { kind: 'pri', ic: 'check', onclick: () => openServiceDone(app, { vehicleId: v.id, key: urgent.item.key }) }) : null
            ].filter(Boolean))
        ].filter(Boolean));
        paintIcons();
    }
    window.addEventListener('drillrig:vehicles-changed', render);
    render();
    return sheet;
}
