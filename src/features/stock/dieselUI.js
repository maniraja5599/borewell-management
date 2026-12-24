// Diesel in Stock (Dec 2026, DieselNB board section 3; owner answers 1-B, 2, 4-A):
//   tankRows(app, rigId)   one line per vehicle with a tank: about how much is left, bar, per bore / per hour
//   openTank(app, v)       one tank: level, how it is worked out, last 3 months, Tank now (typed by hand,
//                          owner 2-A), Add diesel, Tank settings
//   initDieselCard(app)    Bills card "diesel low" in the Reminders box (→ 🔔 and the phone message)
// Everyone who sees Stock sees the tanks (4-A). Levels are "about": see dieselMath.js.
import { el, btn, input, openSheet } from '../../ui/sheet.js';
import { paintIcons } from '../../ui/icon.js';
import { can, onAccessChange } from '../../cloud/access.js';
import { STORAGE_KEYS, storage } from '../../data/storage.js';
import { todayYmd } from '../workers/workersMath.js';
import { shortDate } from '../tools/toolsMath.js';
import { multiRig } from '../team/rigFilter.js';
import { readVehicles, unitRigs, openVehicleEditor, putVehicle } from '../units/unitsUI.js';
import { tankOf, tankLevel, fillsOf, dieselMonths, notMarked, warnLitres, addRead } from './dieselMath.js';
import { tankRates } from './dieselRate.js';
import { dieselRow } from '../reminders/cardRows.js';
import { rigVehicles, vehicleBores, vehLabel, vehArt, vehicleRig } from './dieselForm.js';

const readCash = () => storage.getList(STORAGE_KEYS.cash) || [];
const lit = (n) => `${Math.round(Number(n) || 0).toLocaleString('en-IN')} L`;
const monthLabel = (m) => new Date(`${m}-01T00:00:00Z`).toLocaleString('en-IN', { month: 'short', timeZone: 'UTC' });

/** Level of one vehicle's tank right now. memo: share one rig's bores and the cash list between
 *  the vehicles of one screen (big bill books: the bills are gone through once per rig, not per tank). */
export function levelOf(app, v, memo = null) {
    if (!memo) return tankLevel(v, { cash: readCash(), bores: vehicleBores(app, v), today: todayYmd(), ...tankRates(v.rigId) });
    memo.cash ??= readCash();
    // No fill and no "Tank now" for this vehicle yet: nothing to count, skip the bills.
    if (!(v.tankReads?.length) && !memo.cash.some((e) => e?.vehicleId === v.id && !e.deleted)) return tankLevel(v, { cash: [], bores: [] });
    memo.bores ??= new Map();
    const key = v.rigLog?.length ? v.id : v.rigId; // one that moved has bores of its own
    if (!memo.bores.has(key)) memo.bores.set(key, vehicleBores(app, v));
    return tankLevel(v, { cash: memo.cash, bores: memo.bores.get(key), today: todayYmd(), ...tankRates(v.rigId) });
}

/** Short use text: "~35 L per hr" / "~45 L per bore" / "" */
function useText(lv) {
    if (lv.rate.perHr) return `~${lv.rate.perHr} L per hr`;
    if (lv.rate.perBore) return `~${Math.round(lv.rate.perBore)} L per bore`;
    return '';
}
function stateText(lv) {
    if (lv.state === 'none') return 'No diesel saved for it yet';
    if (lv.level === null) return lv.lastFill ? `Filled ${lit(lv.lastFill.litres)} on ${shortDate(lv.lastFill.day)} · ${lv.since} bore${lv.since === 1 ? '' : 's'} since` : 'Not known · tap Tank now';
    const left = lv.boresLeft === 0 ? ' · fill now' : lv.boresLeft !== null ? ` · ${lv.boresLeft} bore${lv.boresLeft === 1 ? '' : 's'}` : '';
    return `about ${lit(lv.level)}${left}`;
}

/** Stock home: one line per vehicle with a tank (or with diesel saved to it). */
export function tankRows(app, rigId, { onOpen } = {}) {
    const vs = rigVehicles(rigId).filter((v) => tankOf(v) || fillsOf(readCash(), v.id).length);
    if (!vs.length) return null;
    const list = readVehicles();
    const memo = {};
    return el('div', { class: 'df-tanks' }, vs.map((v) => {
        const lv = levelOf(app, v, memo);
        const pct = lv.pct === null ? 0 : Math.max(0, Math.min(100, lv.pct));
        const tone = lv.state === 'low' ? 'is-bad' : pct < 40 ? 'is-warn' : 'is-ok';
        const sub = [lv.tank ? `Tank ${lit(lv.tank.size)}` : 'Tank size not set', useText(lv) || (lv.state === 'learning' ? 'learning (needs 2 fills or 2 Tank now)' : '')].filter(Boolean).join(' · ');
        return el('button', { type: 'button', class: `df-trow${lv.state === 'low' ? ' is-low' : ''}`, 'data-veh': v.id, onclick: () => (onOpen ? onOpen(v) : openTank(app, v)) }, [
            vehArt(v, 'df-tem'),
            el('span', { class: 'df-ttx' }, [
                el('strong', { text: `${vehLabel(v, list)} · ${stateText(lv)}` }),
                lv.level !== null && lv.tank ? el('span', { class: `df-bar ${tone}` }, [el('i', { style: `width:${pct}%` })]) : null,
                el('small', { text: sub })
            ]),
            lv.state === 'low' ? el('b', { class: 'df-low', text: 'Low' }) : el('span', { class: 'df-chev', 'aria-hidden': 'true', text: '›' })
        ]);
    }));
}

/** One tank: level, how it is worked out, months, Add diesel, Tank settings. */
export function openTank(app, v0, { onAdd } = {}) {
    const sheet = openSheet({ title: 'Diesel', ic: 'fuel', onClose: () => window.removeEventListener('drillrig:stock-changed', render) });
    let asking = false; // the "Tank now" box is open
    const nowIn = input('dfNow', { type: 'number', inputmode: 'decimal', min: '0', step: '1', placeholder: 'e.g. 250' });
    function saveNow(v) {
        const r = addRead(v, nowIn.value, { day: todayYmd() });
        if (r.error) { sheet.say(r.error); return; }
        if (!putVehicle(app, r.vehicle)) return;
        asking = false;
        nowIn.value = '';
        sheet.say('');
        app?.showToast?.(`${vehLabel(v)}: ${lit(r.vehicle.tankReads[r.vehicle.tankReads.length - 1].litres)} in the tank now`);
        window.dispatchEvent(new CustomEvent('drillrig:stock-changed'));
    }
    function render() {
        const v = readVehicles().find((x) => x.id === v0.id) || v0;
        const lv = levelOf(app, v);
        const feeds = lv.tank?.feeds || (v.type === 'support' || v.type === 'compressor' ? 'compressor' : 'self');
        sheet.setSub(`${vehLabel(v)}${multiRig() ? ` · ${unitRigs().find((r) => r.id === v.rigId)?.name || ''}` : ''}`);
        const fills = fillsOf(readCash(), v.id);
        const months = dieselMonths(fills, vehicleBores(app, v), { today: todayYmd(), months: 3, feeds });
        const pct = lv.pct === null ? 0 : Math.max(0, Math.min(100, lv.pct));
        const how = lv.rate.perHr
            ? `Uses about ${lv.rate.perHr} L per hour of the compressor (hour meter in work details) · about ${Math.round(lv.rate.perHr * (lv.rate.avgHrs || 0))} L per bore`
            : lv.rate.perBore ? `Uses about ${Math.round(lv.rate.perBore)} L per bore${feeds === 'compressor' ? ' (add the hour meter in work details to count per hour)' : ''}`
                : 'Learning: after 2 fills (or 2 Tank now) with bores in between it knows how much a bore takes.';
        const old = notMarked(readCash(), multiRig() ? vehicleRig(v.rigId) : null, new Set(readVehicles().filter((x) => !x.deleted).map((x) => x.id))).length;
        sheet.body.replaceChildren(...[
            el('div', { class: 'tt-card df-big' }, [
                vehArt(v, 'df-tem'),
                el('div', {}, [
                    el('strong', { text: lv.level === null ? (lv.state === 'none' ? 'No diesel yet' : 'Not known yet') : `about ${lit(lv.level)}` }),
                    el('small', { text: [lv.tank ? `of ${lit(lv.tank.size)}` : 'Tank size not set', lv.boresLeft === 0 ? 'fill now' : lv.boresLeft !== null ? `${lv.boresLeft} bore${lv.boresLeft === 1 ? '' : 's'} left` : ''].filter(Boolean).join(' · ') })
                ]),
                lv.state === 'low' ? el('b', { class: 'df-low', text: 'Low' }) : null
            ]),
            lv.level !== null && lv.tank ? el('span', { class: `df-bar is-big ${lv.state === 'low' ? 'is-bad' : pct < 40 ? 'is-warn' : 'is-ok'}` }, [el('i', { style: `width:${pct}%` })]) : null,
            el('p', { class: 'df-how', text: how }),
            lv.lastFill ? el('p', { class: 'df-how', text: `Last fill ${lit(lv.lastFill.litres)} on ${shortDate(lv.lastFill.day)}${lv.lastRead && lv.lastRead.at > lv.lastFill.at ? '' : ` · ${lv.since} bore${lv.since === 1 ? '' : 's'} since`}` }) : null,
            lv.lastRead && (!lv.lastFill || lv.lastRead.at > lv.lastFill.at) ? el('p', { class: 'df-how', text: `${lv.lastRead.moved ? `About ${lit(lv.lastRead.litres)} when it came to this rig on ${shortDate(lv.lastRead.day)}` : `You set ${lit(lv.lastRead.litres)} on ${shortDate(lv.lastRead.day)} (Tank now)`} · ${lv.since} bore${lv.since === 1 ? '' : 's'} since` }) : null,
            asking ? el('div', { class: 'df-now' }, [
                el('div', { class: 'sh-lab', text: 'HOW MUCH IS IN THE TANK NOW?' }),
                el('div', { class: 'sh-box' }, [nowIn, el('small', { class: 'sh-hint', text: lv.tank ? `L of ${lit(lv.tank.size)}` : 'L' })]),
                el('small', { class: 'df-per', text: 'Look at the tank or the gauge. The count goes on from this.' }),
                el('div', { class: 'df-acts' }, [
                    btn('Cancel', { onclick: () => { asking = false; sheet.say(''); render(); } }),
                    btn('Save', { kind: 'pri', ic: 'check', cls: 'df-now-save', onclick: () => saveNow(v) })
                ])
            ]) : null,
            lv.tank ? el('p', { class: 'df-how', text: `Low alert below ${lit(warnLitres(lv.tank))}${lv.tank.warn.by === 'pct' ? ` (${lv.tank.warn.v}%)` : ''}: Reminders on Bills and the phone message.` }) : null,
            el('div', { class: 'sh-lab', text: 'LAST 3 MONTHS' }),
            el('table', { class: 'df-tbl' }, [
                el('thead', {}, [el('tr', {}, ['Month', 'Bores', 'Diesel', 'Per bore', ...(feeds === 'compressor' ? ['Per hr'] : [])].map((t) => el('th', { text: t })))]),
                el('tbody', {}, months.map((m) => el('tr', {}, [
                    monthLabel(m.month), String(m.bores), m.litres ? lit(m.litres) : '—', m.perBore ? lit(m.perBore) : '—',
                    ...(feeds === 'compressor' ? [m.perHr ? `${m.perHr} L` : '—'] : [])
                ].map((t) => el('td', { text: t })))))
            ]),
            old ? el('p', { class: 'sh-note', text: `${old} older diesel entr${old === 1 ? 'y has' : 'ies have'} no vehicle ("Not marked"): still in Expenses and Money, not in any tank.` }) : null,
            el('div', { class: 'df-acts' }, [
                btn('Tank now', { kind: 'soft', ic: 'gauge', onclick: () => { asking = true; render(); nowIn.focus(); } }),
                btn('Tank settings', { kind: 'soft', ic: 'settings', onclick: () => openVehicleEditor(app, { rigId: v.rigId, existing: v, onDone: render }) }),
                can('expenses') ? btn('Add diesel', { kind: 'pri', ic: 'plus', onclick: () => { sheet.close(); onAdd ? onAdd(v) : app.openPurchase?.({ rigId: multiRig() ? v.rigId : null, tab: 'diesel', vehicleId: v.id }); } }) : null
            ].filter(Boolean))
        ].filter(Boolean));
        paintIcons();
    }
    window.addEventListener('drillrig:stock-changed', render);
    render();
}

/** Tanks below their warn level, lowest first: [{ v, lv, rigName }]. */
export function lowTanks(app) {
    const out = [];
    const rigs = unitRigs();
    const memo = {};
    for (const v of readVehicles()) {
        if (!tankOf(v) || !rigs.some((r) => r.id === v.rigId)) continue;
        const lv = levelOf(app, v, memo);
        if (lv.state === 'low') out.push({ v, lv, rigName: rigs.find((r) => r.id === v.rigId)?.name || '' });
    }
    return out.sort((a, b) => (a.lv.pct ?? 0) - (b.lv.pct ?? 0));
}

export function initDieselCard(app) {
    if (typeof document === 'undefined' || !app) return;
    const anchor = document.getElementById('toolLifeCard') || document.getElementById('stockLowCard') || document.getElementById('unitSetupCard');
    if (!anchor) return;
    const cardEl = el('button', { type: 'button', class: 'sh-billcard', id: 'dieselLowCard', hidden: true });
    anchor.insertAdjacentElement('afterend', cardEl);
    const render = () => {
        cardEl.hidden = true;
        if (!can('stock')) return;
        const low = lowTanks(app);
        if (!low.length) return;
        const w = low[0];
        const left = w.lv.boresLeft === 0 ? ' · fill now' : w.lv.boresLeft !== null ? ` (${w.lv.boresLeft} bore${w.lv.boresLeft === 1 ? '' : 's'})` : '';
        const more = low.length > 1 ? ` · +${low.length - 1} more` : '';
        cardEl.ntRow = dieselRow({ vehicle: vehLabel(w.v), litres: w.lv.level, fillNow: w.lv.boresLeft === 0, rig: multiRig() ? w.rigName : '', others: low.length - 1 });
        cardEl.replaceChildren(
            el('span', { 'aria-hidden': 'true', text: '⛽' }),
            el('span', { class: 'sh-bc-tx', text: `${w.rigName && multiRig() ? `${w.rigName} · ` : ''}${vehLabel(w.v)} diesel low: about ${lit(w.lv.level)}${left}${more}` }),
            el('span', { class: 'sh-bc-go', text: 'Stock ›' })
        );
        cardEl.onclick = () => openTank(app, w.v);
        cardEl.hidden = false;
    };
    const orig = app.switchTab.bind(app);
    app.switchTab = (tabId, ...rest) => { const res = orig(tabId, ...rest); if (tabId === 'tab-history') { try { render(); } catch { /* ignore */ } } return res; };
    for (const ev of ['drillrig:stock-changed', 'drillrig:diesel-changed', 'drillrig:vehicles-changed', 'drillrig:cash-changed']) window.addEventListener(ev, () => { try { render(); } catch { /* ignore */ } });
    onAccessChange(() => { try { render(); } catch { /* ignore */ } });
    try { render(); } catch { /* ignore */ }
}
