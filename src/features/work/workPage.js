// Work details of a saved Final Bill — owner and managers (managers change saved ones only when the
// owner allows it), never on the customer's bill (owner pick A, 15 Dec 2026). One page: hour meter start / close (→ hours and feet per hour of NEW drilling),
// operator, bit and hammer from Stock → Bits & hammers (the ones used last on this rig are
// ticked) with the bit's size in mm (starts at its last size, new bit 165 mm, − / + 0.5 mm; warns
// below the owner's limit, default 160 mm), "+ Bit changed" / "+ Hammer changed" at a depth, a note.
// Opens from the "Bill saved" screen, the saved bill's pop-up and the Bills reminder card.
// "+ New bit" / "+ New hammer" chips open the purchase bill at its Add popup; the new tool is
// picked here when the bill is saved (owner pick Q1-B, 16 Dec 2026).
// Saved on the bill as bill.work (workMath.cleanWork) — the same data the old form saved, so old
// fields (9″ OB hammer, water, bit mm) are kept when present.
import { STORAGE_KEYS } from '../../data/storage.js';
import { isOwnerOrLocal, getRole, can } from '../../cloud/access.js';
import { billRigId, multiRig } from '../team/rigFilter.js';
import { el, openSheet, btn } from '../../ui/sheet.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { readWorkers } from '../workers/workersUI.js';
import { makeWorker } from '../workers/workersMath.js';
import { readTools } from '../tools/toolsUI.js';
import { openBuyBill } from '../tools/buyBill.js';
import { toolFeet } from '../tools/toolLife.js';
import { toolLimits, NEW_BIT_MM } from '../tools/toolsMath.js';
import { cleanWork, checkWork, boreSpeed, closingBefore, lastWorkBefore, cachedToolUsage, lastMm, halfMm } from './workMath.js';
import { readVehicles, putVehicle, unitRigs, canSeeVehicles } from '../units/unitsUI.js';
import { compressorFromWork, compressorStatus, rigCompressor, meterStartFrom } from '../units/unitMath.js';

const LOCAL_RIG = 'local';
const isFinal = (b) => (b?.snapshot?.docType || 'QUOTATION') === 'INVOICE';
const n1 = (v) => (Math.round(Number(v) * 10) / 10).toLocaleString('en-IN');

/** Who may see / fill work details: the owner (or a phone without sign-in) and managers (owner, 15 Dec 2026). */
/**
 * The close reading moves the rig's compressor hour meter up (owner, 18 Dec 2026); a rig without a
 * compressor gets one (500 / 250 hrs service on). Only people who may change vehicles (owner,
 * manager, office with Stock). Returns its status line for the toast, or null.
 */
function compressorMeter(app, bill, work) {
    if (!work || work.compEnd === null || work.compEnd === undefined || !canSeeVehicles()) return null;
    const rigs = unitRigs();
    const want = billRigId(bill);
    const rigId = rigs.some((r) => r.id === want) ? want : rigs[0].id;
    const res = compressorFromWork(readVehicles(), rigId, work.compEnd);
    if (!res.vehicle) return null;
    if (res.changed && !putVehicle(app, res.vehicle)) return null;
    return compressorStatus(res.vehicle);
}

export const canWork = () => isOwnerOrLocal() || ['manager', 'driver'].includes(getRole());
/** May this person change the work details already saved on a bill? Owner: yes. Manager: only when
 *  the owner switched on "Managers can edit work details" (Team & Rigs). Adding new ones: always. */
export const canEditWork = (app, bill) => isOwnerOrLocal() || (canWork() && (!bill?.work || app?.brand?.workEditManagers === true));
/** Does this bill take work details? */
export const takesWork = (bill) => !!bill && !bill.deleted && isFinal(bill);

/** Short chip name: bit = its ID; hammer = size + brand (+ number). */
function chipName(t) {
    if (t.tool === 'bit') return String(t.code || '').trim() || `${t.size || '6.5'}″ bit`;
    return [`${t.size || '6.5'}″`, String(t.brand || '').trim() || 'Hammer', t.code ? `No. ${t.code}` : ''].filter(Boolean).join(' ');
}

/** "Kumar · 6.5 hrs · 100 ft/hr · KB-1023" for rows and the saved bill. */
export function workLine(work, snap, workers = readWorkers(), tools = readTools()) {
    if (!work) return '';
    const parts = [];
    const op = workers.find((w) => w.id === work.operatorId);
    if (op) parts.push(op.name);
    const sp = boreSpeed(work, snap);
    if (sp.hours !== null) parts.push(`${n1(sp.hours)} hrs`, `${sp.perHr} ft/hr`);
    const bits = (work.bits || []).filter((b) => b?.toolId);
    const bit = bits[0] && tools.find((t) => t.id === bits[0].toolId);
    if (bit) parts.push(chipName(bit) + (bits.length > 1 ? ` +${bits.length - 1}` : ''));
    return parts.join(' · ') || 'Filled';
}

export function openWorkPage(app, billId, { onSaved } = {}) {
    if (!canWork()) return null;
    const bill0 = (app.history || []).find((b) => b.id === billId);
    if (!takesWork(bill0)) return null;
    const snap = bill0.snapshot || {};
    const rigOf = (b) => (multiRig() ? billRigId(b) : null);
    const rig = rigOf(bill0);
    const onRig = (x) => !multiRig() || !x.rigId || x.rigId === LOCAL_RIG || x.rigId === rig;

    const old = bill0.work || null;
    const prev = lastWorkBefore(app.history, bill0, { rigOf });
    const tools = () => readTools().filter((t) => t && (t.status || 'active') === 'active' && onRig(t));
    const keepActive = (id, kind) => (id && tools().some((t) => t.id === id && t.tool === kind) ? id : '');
    const firstOf = (kind) => (tools().filter((t) => t.tool === kind && (kind === 'bit' || (t.size || '6.5') === '6.5'))[0]?.id || '');
    const lastBit = prev ? [...(prev.bits || [])].reverse().find((b) => b?.toolId)?.toolId : '';
    const lastHammer = prev ? (prev.hammer2Id || prev.hammerId) : '';

    // First bore with work details on this rig: Start comes from the compressor in Vehicles.
    const fromVehicles = () => {
        if (!canSeeVehicles()) return null;
        if ((app.history || []).some((b) => b && !b.deleted && b.work && b.work.compEnd !== null && b.work.compEnd !== undefined && b.work.compEnd !== '' && rigOf(b) === rig)) return null;
        const rigs = unitRigs();
        if (!rigs.length) return null;
        const want = billRigId(bill0);
        const rid = rigs.some((r) => r.id === want) ? want : rigs[0].id;
        return meterStartFrom(rigCompressor(readVehicles(), rid), String(bill0.billDate || bill0.createdAt || '').slice(0, 10));
    };
    const lastClose = old ? null : closingBefore(app.history, bill0, { rigOf });
    const vehStart = old || lastClose !== null ? null : fromVehicles();
    // What the page holds (strings, like the inputs).
    const d = old ? {
        compStart: old.compStart ?? '', compEnd: old.compEnd ?? '',
        operatorId: old.operatorId || '',
        hammerId: old.hammerId || '', hammerChangeFt: old.hammerChangeFt ?? '', hammer2Id: old.hammer2Id || '',
        bits: (old.bits || []).length ? old.bits.map((b) => ({ ...b })) : [{ toolId: '' }],
        note: old.note || ''
    } : {
        compStart: lastClose ?? vehStart ?? '', compEnd: '',
        operatorId: prev?.operatorId || '',
        hammerId: keepActive(lastHammer, 'hammer') || firstOf('hammer'), hammerChangeFt: '', hammer2Id: '',
        bits: [{ toolId: keepActive(lastBit, 'bit') || firstOf('bit') }],
        note: ''
    };
    const startWasAuto = !old && d.compStart !== '';
    // Start is locked for managers once it has a value: the last close on this rig, or what is saved
    // (owner pick 2-A, 16 Dec 2026). Only the owner changes it. First bore on a rig: anyone types it.
    const startLocked = !isOwnerOrLocal() && (old ? (old.compStart !== null && old.compStart !== undefined && old.compStart !== '') : startWasAuto);
    let showHm2 = !!(d.hammer2Id || d.hammerChangeFt !== '');

    const ro = !canEditWork(app, bill0);
    const limits = toolLimits(app.brand);
    const usage = cachedToolUsage(app.history, app._bigListVersion || 0);
    const toolById = (id) => readTools().find((t) => t.id === id);
    /** A bit's size to start from: what this bill had, else its last measured size, else new size / 165. */
    const startMm = (id) => {
        const t = toolById(id);
        return t ? (lastMm(t, usage) ?? limits.newBitMm ?? NEW_BIT_MM['6.5']) : '';
    };
    /** The bit's size at its point before this bill (owner 19 Dec 2026: show the change, ask nothing). */
    const prevPoint = (id) => {
        const t = toolById(id);
        if (!t) return null;
        const day = String(bill0?.billDate || bill0?.createdAt || '').slice(0, 10) || '9999-12-31';
        const m = (usage[id]?.mm || []).filter((x) => x.billNo !== bill0?.billNo && x.day <= day);
        const last = m[m.length - 1];
        return last ? { mm: last.mm, billNo: last.billNo } : (Number(t.newMm) > 0 ? { mm: Number(t.newMm), billNo: null } : null);
    };
    for (const b of d.bits) if (b.toolId && (b.mm === null || b.mm === undefined || b.mm === '')) b.mm = startMm(b.toolId);

    const sheet = openSheet({
        title: 'Work details',
        sub: `#${bill0.billNo || ''} · ${bill0.custName || 'Customer'} · ${Number(snap.totalDepth) || 0} ft`,
        ic: 'clipboard-list', // Work details = Work log's picture; hard-hat is for people
        save: ro ? null : { text: 'Save', head: false, onSave: () => save() } // one Save: the big one at the bottom (owner pick B)
    });

    const numIn = (value, attrs) => el('input', { type: 'number', inputmode: 'decimal', class: 'tt-input wkp-num', value: value ?? '', ...attrs });
    const lbl = (text, extra) => el('div', { class: 'wkp-lbl' }, [el('span', { text }), extra || null]);
    let uid = 0;

    /** One radio chip group. options: [{ value, label, sub }] */
    function chips(options, value, onPick, { addLabel, onAdd } = {}) {
        const name = `wkp${Date.now().toString(36)}${uid++}`;
        const wrap = el('div', { class: 'wkp-chips', role: 'radiogroup' }, options.map((o) => {
            const r = el('input', { type: 'radio', name, value: o.value, checked: o.value === value });
            r.addEventListener('change', () => onPick(o.value));
            return el('label', { class: 'wkp-chip' }, [r, el('span', { class: 'wkp-chip-in' }, [el('strong', { text: o.label }), o.sub ? el('small', { text: o.sub }) : null])]);
        }));
        if (onAdd) wrap.appendChild(el('button', { type: 'button', class: 'wkp-chip is-add', onclick: onAdd }, [icon('plus'), el('span', { text: addLabel || 'Add' })]));
        return wrap;
    }

    // "+ New bit" / "+ New hammer": buy it now (purchase bill on top), then it is picked here.
    const canBuy = !ro && can('stock');
    function buyChip(kind, pick) {
        if (!canBuy) return {};
        return {
            addLabel: kind === 'bit' ? 'New bit' : 'New hammer',
            onAdd: () => openBuyBill(app, {
                rigId: billRigId(bill0) || null, start: kind,
                onSaved: (res) => {
                    const t = (res?.tools || []).find((x) => x.tool === kind);
                    if (t) pick(t.id);
                    render();
                    sheet.body.dispatchEvent(new Event('change', { bubbles: true })); // "changes not saved"
                }
            })
        };
    }

    function render() {
        const feet = toolFeet(readTools(), app.history, { sameRig: (b, t) => t.rigId === LOCAL_RIG || !multiRig() || billRigId(b) === t.rigId });
        const used = (id) => `${(feet[id]?.feet || 0).toLocaleString('en-IN')} ft used`;
        const bitSub = (t) => { const m = lastMm(t, usage); return `${m ?? NEW_BIT_MM['6.5']} mm · ${(feet[t.id]?.feet || 0).toLocaleString('en-IN')} ft`; };
        const list = tools();
        const bitOpts = list.filter((t) => t.tool === 'bit').map((t) => ({ value: t.id, label: chipName(t), sub: bitSub(t) }));
        const hammerOpts = list.filter((t) => t.tool === 'hammer').sort((a, b) => ((a.size || '6.5') === '6.5' ? 0 : 1) - ((b.size || '6.5') === '6.5' ? 0 : 1))
            .map((t) => ({ value: t.id, label: chipName(t), sub: used(t.id) }));
        // A tool picked before that is finished now still shows (ticked) so nothing is lost.
        const keepPicked = (opts, id) => (id && !opts.some((o) => o.value === id)
            ? [...opts, { value: id, label: chipName(readTools().find((t) => t.id === id) || { tool: 'bit', code: 'Old' }), sub: 'finished' }] : opts);

        // Only workers added as Operator in Staff (owner, 16 Dec 2026).
        const workers = readWorkers().filter((w) => w && w.status !== 'left' && (w.type || 'operator') === 'operator' && onRig(w))
            .sort((a, b) => String(a.name).localeCompare(String(b.name)));
        let opOpts = workers.map((w) => ({ value: w.id, label: w.name }));
        if (d.operatorId && !opOpts.some((o) => o.value === d.operatorId)) {
            const w = readWorkers().find((x) => x.id === d.operatorId);
            opOpts = [...opOpts, { value: d.operatorId, label: w?.name || 'Old operator' }];
        }

        // ---- hour meter
        const cs = numIn(d.compStart, { step: '0.1', placeholder: 'Start', 'aria-label': 'Compressor hour meter start' });
        const ce = numIn(d.compEnd, { step: '0.1', placeholder: 'Close', 'aria-label': 'Compressor hour meter close' });
        if (startLocked) { cs.readOnly = true; cs.classList.add('is-locked'); cs.setAttribute('aria-readonly', 'true'); }
        const result = el('div', { class: 'wkp-result', 'aria-live': 'polite' });
        const paintResult = () => {
            const sp = boreSpeed({ compStart: d.compStart === '' ? null : d.compStart, compEnd: d.compEnd === '' ? null : d.compEnd }, snap);
            const a = Number(d.compStart); const b = Number(d.compEnd);
            result.className = 'wkp-result';
            if (d.compStart !== '' && d.compEnd !== '' && b < a) {
                result.classList.add('is-bad');
                result.textContent = 'Close is less than start — check the reading';
            } else if (sp.hours === null) {
                result.classList.add('is-muted');
                result.textContent = sp.newFt > 0 ? `${sp.newFt.toLocaleString('en-IN')} ft new drilling · type the close reading` : 'No new drilling on this bill · note the hours only';
            } else {
                if (sp.hours > 24) result.classList.add('is-warn');
                const speed = sp.newFt > 0 ? `${sp.perHr.toLocaleString('en-IN')} ft/hr` : '0 ft/hr (no new drilling)';
                result.replaceChildren(
                    el('strong', { text: `${n1(sp.hours)} hrs · ${speed}` }),
                    el('small', { text: sp.hours > 24 ? 'More than 24 hrs for one bore — check the reading' : (sp.newFt > 0 ? `${sp.newFt.toLocaleString('en-IN')} ft ${snap.drillingType === 'repair' ? 'new drilling below the old bore' : 'drilled'} ÷ ${n1(sp.hours)} hrs` : 'Re-bore without new drilling') })
                );
            }
        };
        cs.addEventListener('input', () => { d.compStart = cs.value; paintResult(); });
        ce.addEventListener('input', () => { d.compEnd = ce.value; paintResult(); });
        paintResult();

        // ---- operator (+ add a name right here)
        const opWrap = el('div', {});
        const drawOps = () => opWrap.replaceChildren(chips(opOpts, d.operatorId, (v) => { d.operatorId = v; }, {
            addLabel: 'Add operator', onAdd: () => {
                const inp = el('input', { type: 'text', class: 'tt-input', maxlength: '80', placeholder: 'Operator name', 'aria-label': 'New operator name' });
                const add = () => {
                    const all = readWorkers();
                    const r = makeWorker({ name: inp.value, type: 'operator', rigId: billRigId(bill0) || null /* the bill's rig even with one rig: a manager's worker needs a rig to sync */ }, { workers: all });
                    if (r.error) { sheet.say(r.error); return; }
                    app.saveToStorage(STORAGE_KEYS.workers, [...all, r.worker]);
                    d.operatorId = r.worker.id;
                    sheet.say('');
                    render();
                };
                inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } });
                opWrap.replaceChildren(el('div', { class: 'wkp-addrow' }, [inp, btn('Add', { kind: 'pri', onclick: add })]));
                setTimeout(() => inp.focus(), 30);
            }
        }));
        drawOps();

        /** Bit size at this point: − / + 0.5 mm. The app shows the change from the point before (no questions). */
        function mmStepper(b) {
            const val = numIn(b.mm, { step: '0.5', 'aria-label': 'Bit size in mm' });
            val.classList.add('wkp-mm');
            const warn = el('p', { class: 'wkp-mmwarn', hidden: true });
            const prev = prevPoint(b.toolId);
            const change = el('p', { class: 'wkp-mmchg' });
            const paint = () => {
                const m = halfMm(b.mm);
                // Owner 19 Dec 2026: warn AT the owner's size too (160 is not the end; a light warning only).
                const low = m !== null && m <= limits.bitWarnMm;
                warn.hidden = !low;
                warn.textContent = low ? `Bit is ${m} mm: at your warning size (${limits.bitWarnMm} mm). You can keep using it.` : '';
                val.classList.toggle('is-low', low);
                const c = m !== null && prev ? Math.round((m - prev.mm) * 2) / 2 : null;
                change.hidden = !prev;
                change.textContent = prev ? `${prev.billNo ? `Last point (#${prev.billNo})` : 'New'}: ${prev.mm} mm${c === null ? '' : c === 0 ? ' · same size' : ` · change ${c > 0 ? '+' : '−'}${Math.abs(c)} mm`}` : '';
            };
            const step = (dx) => {
                const base = halfMm(b.mm) ?? limits.newBitMm ?? NEW_BIT_MM['6.5'];
                b.mm = halfMm(base + dx);
                val.value = String(b.mm);
                paint();
                val.dispatchEvent(new Event('change', { bubbles: true })); // "changes not saved"
            };
            val.addEventListener('input', () => { b.mm = val.value; paint(); });
            val.addEventListener('blur', () => { if (val.value !== '') { b.mm = halfMm(val.value); val.value = String(b.mm); paint(); } });
            const minus = el('button', { type: 'button', class: 'wkp-step', 'aria-label': 'Minus 0.5 mm', onclick: () => step(-0.5) }, [icon('minus')]);
            const plus = el('button', { type: 'button', class: 'wkp-step', 'aria-label': 'Plus 0.5 mm', onclick: () => step(0.5) }, [icon('plus')]);
            if (ro) { val.disabled = true; minus.disabled = true; plus.disabled = true; }
            paint();
            return el('div', {}, [
                el('div', { class: 'wkp-mmrow' }, [el('span', { class: 'wkp-mmlbl', text: 'Size at this point' }), el('div', { class: 'wkp-mmbox' }, [minus, val, el('span', { text: 'mm' }), plus])]),
                change,
                warn
            ]);
        }

        // ---- bits
        const bitBlocks = d.bits.map((b, i) => {
            const at = i ? numIn(b.atFt, { step: '1', placeholder: 'ft', 'aria-label': 'Bit changed at feet' }) : null;
            at?.addEventListener('input', () => { b.atFt = at.value; });
            const mmBox = el('div', {});
            const drawMm = () => mmBox.replaceChildren(...(b.toolId ? [mmStepper(b)] : []));
            drawMm();
            return el('div', { class: `wkp-sub${i ? ' is-change' : ''}` }, [
                i ? el('div', { class: 'wkp-at' }, [el('span', { text: 'Changed at' }), at, el('span', { text: 'ft' }),
                    ro ? null : el('button', { type: 'button', class: 'wkp-link is-danger', text: 'Remove', onclick: () => { d.bits.splice(i, 1); render(); } })]) : null,
                bitOpts.length || b.toolId || canBuy ? chips(keepPicked(bitOpts, b.toolId), b.toolId, (v) => { b.toolId = v; b.mm = startMm(v); drawMm(); paintIcons(); },
                    buyChip('bit', (id) => { b.toolId = id; b.mm = startMm(id); })) : el('p', { class: 'wkp-empty', text: 'No bits in Stock for this rig yet.' }),
                mmBox
            ]);
        });

        // Hammer past its feet (owner 19 Dec 2026: 10,000 ft): a light warning, it can still be used.
        const hmWarn = el('p', { class: 'wkp-mmwarn', hidden: true });
        function paintHmWarn() {
            const t = toolById(d.hammerId);
            const max = t ? (limits.hammerWarnFt[t.size || '6.5'] || limits.hammerWarnFt['6.5']) : 0;
            const ran = t ? (feet[t.id]?.feet || 0) : 0;
            hmWarn.hidden = !(t && max > 0 && ran >= max);
            hmWarn.textContent = hmWarn.hidden ? '' : `This hammer has run ${ran.toLocaleString('en-IN')} ft: past ${max.toLocaleString('en-IN')} ft. You can keep using it.`;
        }
        paintHmWarn();
        // ---- hammer
        let hm2 = null;
        if (showHm2) {
            const at = numIn(d.hammerChangeFt, { step: '1', placeholder: 'ft', 'aria-label': 'Hammer changed at feet' });
            at.addEventListener('input', () => { d.hammerChangeFt = at.value; });
            hm2 = el('div', { class: 'wkp-sub is-change' }, [
                el('div', { class: 'wkp-at' }, [el('span', { text: 'Changed at' }), at, el('span', { text: 'ft' }),
                    el('button', { type: 'button', class: 'wkp-link is-danger', text: 'Remove', onclick: () => { d.hammer2Id = ''; d.hammerChangeFt = ''; showHm2 = false; render(); } })]),
                chips(keepPicked(hammerOpts, d.hammer2Id), d.hammer2Id, (v) => { d.hammer2Id = v; }, buyChip('hammer', (id) => { d.hammer2Id = id; }))
            ]);
        }

        const note = el('input', { type: 'text', class: 'tt-input', maxlength: '200', value: d.note, placeholder: 'Optional (hard rock at 300 ft, …)', 'aria-label': 'Note' });
        note.addEventListener('input', () => { d.note = note.value; });

        const noTools = !list.length;
        sheet.body.replaceChildren(...[
            el('section', { class: 'wkp-card' }, [
                lbl('Compressor hour meter'),
                el('div', { class: 'wkp-two' }, [
                    el('label', { class: `wkp-field${startLocked ? ' is-locked' : ''}` }, [el('small', { text: 'Start' }), startLocked ? el('span', { class: 'wkp-lockwrap' }, [icon('lock'), cs]) : cs]),
                    el('label', { class: 'wkp-field' }, [el('small', { text: 'Close' }), ce])
                ]),
                startLocked ? el('p', { class: 'wkp-hint', text: startWasAuto ? (vehStart !== null ? 'Start = compressor hours in Vehicles. Only the owner can change it.' : 'Start = last close on this rig. Only the owner can change it.') : 'Only the owner can change Start.' })
                    : startWasAuto ? el('p', { class: 'wkp-hint', text: 'Start = last close on this rig. Change it if needed.' }) : null,
                result
            ]),
            el('section', { class: 'wkp-card' }, [lbl('Operator'), opWrap,
                opOpts.length ? null : el('p', { class: 'wkp-hint', text: 'Only workers added as Operator in Staff show here.' })]),
            el('section', { class: 'wkp-card' }, [
                lbl('Bit', el('small', { text: 'from Stock' })),
                ...bitBlocks,
                ro ? null : el('button', { type: 'button', class: 'wkp-link', text: '+ Bit changed in this bore', onclick: () => { d.bits.push({ toolId: '' }); render(); } })
            ]),
            el('section', { class: 'wkp-card' }, [
                lbl('Hammer', el('small', { text: 'from Stock' })),
                hammerOpts.length || d.hammerId || canBuy ? chips(keepPicked(hammerOpts, d.hammerId), d.hammerId, (v) => { d.hammerId = v; paintHmWarn(); }, buyChip('hammer', (id) => { d.hammerId = id; paintHmWarn(); })) : el('p', { class: 'wkp-empty', text: 'No hammers in Stock for this rig yet.' }),
                hmWarn,
                hm2 || (ro ? null : el('button', { type: 'button', class: 'wkp-link', text: '+ Hammer changed in this bore', onclick: () => { showHm2 = true; render(); } }))
            ]),
            noTools && !canBuy ? el('button', { type: 'button', class: 'wkp-link', text: 'Add bits & hammers in Stock ›', onclick: () => app.openStock?.() }) : null,
            el('section', { class: 'wkp-card' }, [lbl('Note'), note]),
            ro ? el('p', { class: 'wkp-ro' }, [icon('eye'), el('span', { text: 'View only. The owner can let managers edit saved work details (Team & Rigs).' })]) : null,
            el('p', { class: 'wkp-lock' }, [icon('lock'), el('span', { text: 'Not on the customer’s bill.' })]),
            ro ? btn('Close', { cls: 'tt-wide', onclick: () => sheet.close() }) : btn('Save work details', { kind: 'pri', ic: 'check', cls: 'tt-wide', onclick: () => save() })
        ].filter(Boolean));
        if (ro) {
            for (const x of sheet.body.querySelectorAll('input, button.wkp-chip, .wkp-addrow button')) x.disabled = true;
        }
        paintIcons();
    }

    function save() {
        const idx = (app.history || []).findIndex((b) => b.id === billId);
        if (idx < 0) { sheet.close(); return; }
        const bill = app.history[idx];
        const s = bill.snapshot || {};
        if (startLocked) d.compStart = old ? old.compStart : (lastClose ?? vehStart ?? ''); // never changed by a manager
        if (d.compStart !== '' && d.compEnd !== '' && Number(d.compEnd) < Number(d.compStart)) { sheet.say('Compressor hour meter close is less than the start.'); return; }
        const repair = s.drillingType === 'repair';
        const work = cleanWork({
            ...(old || {}),
            operatorId: d.operatorId,
            compStart: d.compStart, compEnd: d.compEnd,
            hammerId: d.hammerId,
            hammer2Id: d.hammer2Id,
            hammerChangeFt: d.hammer2Id ? d.hammerChangeFt : '',
            bits: d.bits.filter((x, i) => i === 0 || x.toolId),
            obFeet: repair ? null : (old?.obFeet ?? null),
            note: d.note
        });
        if (d.bits.some((x) => x.toolId && (x.mm === '' || x.mm === null || x.mm === undefined))) { sheet.say('Enter the bit size (mm).'); return; }
        const problem = checkWork(work, { totalDepth: Number(s.totalDepth) || 0 });
        if (problem) { sheet.say(problem); return; }
        const rec = { ...bill };
        if (work) rec.work = work; else delete rec.work;
        rec.updatedAt = new Date().toISOString();
        app.history[idx] = rec;
        app.saveToStorage(STORAGE_KEYS.history, app.history, []);
        sheet.close();
        const comp = compressorMeter(app, rec, work);
        const low = (work?.bits || []).filter((x) => x.toolId && x.mm !== null && x.mm <= limits.bitWarnMm);
        if (low.length) {
            const t = toolById(low[low.length - 1].toolId);
            app.showToast?.(`⚠️ Bit ${t ? chipName(t) : ''} is ${low[low.length - 1].mm} mm: at your warning size (${limits.bitWarnMm} mm). You can keep using it.`);
        } else if (comp) app.showToast?.(`${comp.warn ? '⚠️' : '✅'} Work details saved · ${comp.text}`);
        else app.showToast?.(work ? '✅ Work details saved' : 'Work details cleared');
        onSaved?.(rec);
        app.onWorkSaved?.(rec);
    }

    render();
    return sheet;
}
