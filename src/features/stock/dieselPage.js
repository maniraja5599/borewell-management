// Stock → Diesel card opens this page (owner, 18 Dec 2026 — before it opened Expenses):
//   TANKS NOW   each vehicle's tank, about how much is left (tankRows, dieselUI.js)
//   THIS MONTH  bought (L), spent (₹), litres per ft drilled (dieselMonth, stockHubMath.js)
//   FILLS       this month's diesel entries, newest first
//   + Add diesel → the one diesel form (Stock → Add purchase → Diesel). The money still goes to
//   Expenses, as before. Nothing is stored here: it only reads Cash and Vehicles.
import { el, btn, openSheet } from '../../ui/sheet.js';
import { paintIcons } from '../../ui/icon.js';
import { can, visibleRigs } from '../../cloud/access.js';
import { STORAGE_KEYS, storage } from '../../data/storage.js';
import { todayYmd } from '../workers/workersMath.js';
import { shortDate } from '../tools/toolsMath.js';
import { billRigId, multiRig } from '../team/rigFilter.js';
import { readVehicles } from '../units/unitsUI.js';
import { dieselMonth } from './stockHubMath.js';
import { tankRows } from './dieselUI.js';
import { vehLabel, vehEmoji } from './dieselForm.js';

const readCash = () => storage.getList(STORAGE_KEYS.cash) || [];
const inr = (n) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;
const lit = (n) => `${Math.round(Number(n) || 0).toLocaleString('en-IN')} L`;

/** This month's diesel entries of a rig (null = all), newest first. */
export function monthFills(cash, { month, rigId = null } = {}) {
    return (Array.isArray(cash) ? cash : [])
        .filter((e) => e && !e.deleted && e.type === 'diesel' && String(e.date || '').startsWith(month) && (!rigId || e.rigId === rigId))
        .sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
}

export function openDieselPage(app, { rigId = null } = {}) {
    const month = todayYmd().slice(0, 7);
    const monthName = new Date().toLocaleString('en-IN', { month: 'long' });
    const rigName = multiRig() ? visibleRigs().find((r) => r.id === rigId)?.name || '' : '';
    const events = ['drillrig:stock-changed', 'drillrig:cash-changed', 'drillrig:vehicles-changed', 'drillrig:diesel-changed'];
    const sheet = openSheet({ title: 'Diesel', sub: [rigName, monthName].filter(Boolean).join(' · '), ic: 'fuel', onClose: () => events.forEach((ev) => window.removeEventListener(ev, render)) });

    function render() {
        const cash = readCash();
        const d = dieselMonth(cash, app.history || [], { month, rigId, rigOf: billRigId });
        const fills = monthFills(cash, { month, rigId });
        const vehicles = readVehicles();
        const tanks = tankRows(app, rigId);
        const stat = (label, value) => el('div', { class: 'dp-stat' }, [el('small', { text: label }), el('strong', { text: value })]);
        sheet.body.replaceChildren(...[
            el('div', { class: 'sh-lab', text: 'TANKS NOW' }),
            tanks || el('p', { class: 'sh-note', text: 'No tank yet. Set the tank size of a vehicle in Rigs & vehicles to see about how much is left.' }),
            el('div', { class: 'sh-lab', text: 'THIS MONTH' }),
            el('div', { class: 'dp-stats' }, [
                stat('Bought', lit(d.litres)),
                stat('Spent', inr(d.amount)),
                stat('Per ft drilled', d.perFt !== null ? `${d.perFt} L` : '—')
            ]),
            el('div', { class: 'sh-lab', text: `FILLS${fills.length ? ` · ${fills.length}` : ''}` }),
            fills.length ? el('div', { class: 'dp-fills' }, fills.slice(0, 40).map((e) => {
                const v = vehicles.find((x) => x.id === e.vehicleId);
                return el('div', { class: 'dp-fill' }, [
                    el('span', { class: 'dp-em', 'aria-hidden': 'true', text: v ? vehEmoji(v) : '⛽' }),
                    el('span', { class: 'dp-tx' }, [
                        el('strong', { text: `${shortDate(e.date)} · ${v ? vehLabel(v, vehicles) : 'Not marked'}` }),
                        e.bunk || e.note ? el('small', { text: e.bunk || e.note }) : null
                    ]),
                    el('span', { class: 'dp-amt' }, [el('b', { text: lit(e.litres) }), el('small', { text: e.amount ? inr(e.amount) : 'no cost' })])
                ]);
            })) : el('p', { class: 'sh-note', text: `No diesel saved in ${monthName} yet.` }),
            can('expenses')
                ? btn('Add diesel', { kind: 'pri', ic: 'plus', cls: 'sh-add', onclick: () => { sheet.close(); app.openPurchase?.({ rigId, tab: 'diesel' }); } })
                : el('p', { class: 'sh-note', text: 'Diesel is entered in Expenses. Ask the owner to give you the Expenses tick.' }),
            el('p', { class: 'sh-note', text: 'The money also goes to Expenses, as now.' })
        ].filter(Boolean));
        paintIcons();
    }
    events.forEach((ev) => window.addEventListener(ev, render));
    render();
}
