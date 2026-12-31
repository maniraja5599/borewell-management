// "New rate" — asks one thing at a time: name, base rate till which depth, drilling rate, depth slabs, bata,
// old-bore flushing, grace (with an example), GST; then a check-everything screen, save, and
// "use this rate on bills now?". Builds the card directly (no half-edited studio state).
import { HAMMER_FT, hammerExample, hammerSwitchHtml } from '../bill/hammerLine.js';
import { svg3d } from '../../ui/icons3d.js';
import { focusSoon } from '../../ui/focusSoon.js';
import { STORAGE_KEYS } from '../../data/storage.js';
import { DEPTH_SLABS_DEFINITION } from '../../config/constants.js';

const STEPS = ['name', 'range', 'base', 'slabs', 'bata', 'flush', 'grace', 'gst', 'review'];

/** Base rate till which depth (owner, 8 Dec 2026). Casing pipe rates are set in Rates › Casing pipes. */
export const FIRST_SLAB_CHOICES = [100, 200, 300, 400, 500];

const pad3 = (n) => String(n).padStart(3, '0');

/** Depth ranges for a ladder whose first slab ends at firstEnd: 1–firstEnd, then every 100 ft to
 *  2000, then 2001–2200 (the same tail as the standard ladder). firstEnd 300 = the standard ranges. */
export function wizardRanges(firstEnd = 300) {
    const f = FIRST_SLAB_CHOICES.includes(Number(firstEnd)) ? Number(firstEnd) : 300;
    const out = [{ start: 1, end: f }];
    for (let st = f + 1; st <= 2000; st += 100) out.push({ start: st, end: st + 99 });
    out.push({ start: 2001, end: 2200 });
    return out.map((r) => ({ ...r, span: r.end - r.start + 1, rangeStr: `${pad3(r.start)}-${r.end} ft` }));
}

/** The standard steps (+10, +20, +30 … then +100), one per slab after the first. */
const STANDARD_STEPS = DEPTH_SLABS_DEFINITION.slice(1).map((s, i) => s.defaultRate - DEPTH_SLABS_DEFINITION[i].defaultRate);

/** "Step rate" (what rig owners call the depth ladder): how much more per ft each 100 ft deeper.
 *  'standard' = the usual steps (+10, +20, +30 … then +100); 'even' = the same step every time;
 *  'custom' = the owner's own steps, e.g. 5, 10, 15, 20, 30, 50 (one per slab after 1–300 ft).
 *  Ranges start with 1–firstEnd (100…500 ft), then every 100 ft to 2,200 ft. */
export function buildWizardSlabs(base, mode = 'standard', step = 10, rises = [], firstEnd = 300) {
    const b = Math.max(1, Math.round(Number(base) || 0));
    const ranges = wizardRanges(firstEnd);
    const steps = mode === 'custom' ? expandSteps(rises, ranges.length - 1)
        : mode === 'even' ? ranges.slice(1).map(() => Math.max(0, Math.round(Number(step) || 0)))
            : expandSteps(STANDARD_STEPS, ranges.length - 1);
    let rate = b;
    return ranges.map((r, i) => {
        if (i > 0) rate += steps[i - 1];
        return { start: r.start, end: r.end, span: r.span, rangeStr: r.rangeStr, rate: Math.max(1, rate) };
    });
}

/** "5, 10, 15 20/30" → [5, 10, 15, 20, 30]. Anything that is not a whole number ≥ 0 is skipped. */
export function parseSteps(text) {
    return String(text ?? '').split(/[^0-9.]+/).filter((t) => t !== '' && t !== '.')
        .map((t) => Math.round(Number(t))).filter((n) => Number.isFinite(n) && n >= 0);
}

/** Fill a step list to n entries; the last step given repeats for the deeper slabs (none given = 0). */
export function expandSteps(list, n) {
    const src = (Array.isArray(list) ? list : []).map((v) => Math.max(0, Math.round(Number(v) || 0)));
    const last = src.length ? src[src.length - 1] : 0;
    return Array.from({ length: n }, (_, i) => (i < src.length ? src[i] : last));
}

/** The steps (rise per slab) of a slab list: [r1−r0, r2−r1, …]. */
export function stepsOf(slabs) {
    return slabs.slice(1).map((s, i) => Math.max(0, s.rate - slabs[i].rate));
}

/** Problems that stop saving (errors) and things worth a second look (warnings). */
export function checkWizardCard(d, existingNames = []) {
    const errors = [];
    const warnings = [];
    const name = String(d.name || '').trim();
    if (!name) errors.push('Give the rate a name.');
    else if (existingNames.some((n) => n.trim().toLowerCase() === name.toLowerCase())) errors.push(`A rate called "${name}" already exists.`);
    if (!(d.base > 0)) errors.push('Drilling rate must be more than ₹0.');
    const slabs = d.slabs || [];
    if (slabs.some((s, i) => i > 0 && s.rate < slabs[i - 1].rate)) errors.push('A deeper slab is cheaper than the one before it.');
    if (!(d.pvc7 > 0) || !(d.pvc10 > 0)) errors.push('Enter both casing pipe rates.');
    if (d.grace < 0 || d.grace > 50) errors.push('Grace must be between 0 and 50 ft.');
    if (d.gst < 0 || d.gst > 28) errors.push('GST must be between 0% and 28%.');
    if (d.pvc10 > 0 && d.pvc7 > 0 && d.pvc10 < d.pvc7) warnings.push('The 10" pipe is cheaper than the 7" pipe — is that right?');
    if (d.base > 0 && (d.base < 40 || d.base > 400)) warnings.push(`₹${d.base}/ft for drilling is unusual — please check.`);
    if (d.flush > d.base) warnings.push('Old bore flushing costs more than new drilling — please check.');
    if (![0, 5, 12, 18, 28].includes(Number(d.gst))) warnings.push(`GST ${d.gst}% is not a usual GST rate.`);
    return { errors, warnings };
}

export class RateWizardMixin {
    openRateWizard() {
        const r = this.getActiveRateProfile()?.rates || this.rates || this.defaultRates;
        this.rw = {
            step: 0,
            name: '',
            firstEnd: 300,
            base: Number(r.baseDrillingRate) || 90,
            slabMode: 'standard',
            slabStep: 10,
            customSteps: [],
            pvc7: Number(r.pvc7Rate) || 400,
            pvc10: Number(r.pvc10Rate) || 700,
            pvc5: Number(r.pvc5Rate) || 0,
            bata: r.boreBataRate ?? 2000,
            flush: Number(r.oldBoreRate) || 40,
            grace: r.slabBufferFt ?? 5,
            hammer: r.hammerOnBill === true,
            gst: r.gstPercentage ?? 18,
            savedId: null
        };
        let ov = document.getElementById('rateWizardOverlay');
        if (!ov) {
            ov = document.createElement('div');
            ov.id = 'rateWizardOverlay';
            ov.className = 'cust-popup-backdrop rw-backdrop';
            ov.innerHTML = `<div class="cust-popup-dialog rw-dialog" role="dialog" aria-modal="true" aria-labelledby="rwTitle">
                <div class="rw-head">
                    <span class="rw-pic" aria-hidden="true">${svg3d('calculator', 36)}</span>
                    <div class="rw-head-txt"><span class="rw-kicker" id="rwKicker"></span><h4 id="rwTitle">New rate</h4></div>
                    <button type="button" class="icon-close-btn" id="rwCloseBtn" aria-label="Close">✕</button>
                </div>
                <div class="rw-progress" aria-hidden="true"><i id="rwProgressBar"></i></div>
                <div class="rw-body" id="rwBody"></div>
                <div class="rw-foot" id="rwFoot"></div>
            </div>`;
            document.body.appendChild(ov);
            ov.addEventListener('click', (e) => { if (e.target === ov) this.closeRateWizard(); });
            ov.querySelector('#rwCloseBtn').addEventListener('click', () => this.closeRateWizard());
        }
        ov.style.display = 'flex';
        this.renderRateWizard();
    }

    closeRateWizard() {
        const ov = document.getElementById('rateWizardOverlay');
        if (ov) ov.style.display = 'none';
        this.rw = null;
    }

    rateWizardData() {
        const d = this.rw;
        return { ...d, slabs: buildWizardSlabs(d.base, d.slabMode, d.slabStep, d.customSteps, d.firstEnd) };
    }

    renderRateWizard() {
        const d = this.rw;
        if (!d) return;
        const body = document.getElementById('rwBody');
        const foot = document.getElementById('rwFoot');
        const key = d.done ? 'done' : STEPS[d.step];
        const esc = (s) => this.escapeHtml(String(s ?? ''));
        const total = STEPS.length;
        document.getElementById('rwKicker').textContent = d.done ? 'Saved' : `Step ${d.step + 1} of ${total}`;
        document.getElementById('rwTitle').textContent = d.done ? d.name : (d.name && d.step > 0 ? d.name : 'New rate');
        document.getElementById('rwProgressBar').style.width = `${d.done ? 100 : Math.round(((d.step + 1) / total) * 100)}%`;
        const num = (id, val, unit, hint = '') => `
            <label class="rw-field" for="${id}">
                <span class="rw-input"><span class="rw-pre">₹</span><input type="number" id="${id}" data-money="1" value="${esc(val)}" min="0" step="any" inputmode="decimal"><span class="rw-unit">${unit}</span></span>
                ${hint ? `<small>${hint}</small>` : ''}
            </label>`;
        const q = (icon, title, sub) => `<div class="rw-q"><span class="rw-q-ic" aria-hidden="true">${icon}</span><div><h5>${title}</h5>${sub ? `<p>${sub}</p>` : ''}</div></div>`;
        let html = '';
        if (key === 'name') {
            html = q('🏷️', 'What do you call this rate?', 'A name you will recognise on the bill screen.') + `
                <label class="rw-field" for="rwName"><span class="rw-input is-text"><input type="text" id="rwName" maxlength="40" value="${esc(d.name)}" placeholder="e.g. Hard rock 6.5&quot;" autocomplete="off"></span></label>
                <div class="rw-chips">${['Standard 6.5"', 'Hard rock', '4.5" bore', 'VIP rate'].map((n) => `<button type="button" class="rw-chip" data-name="${esc(n)}">${esc(n)}</button>`).join('')}</div>`;
        } else if (key === 'range') {
            html = q('📏', 'Base rate till which depth?', 'From 1 ft up to this depth, one rate per foot. Deeper than that, each 100 ft costs more.') + `
                <div class="rw-range-tiles" role="radiogroup" aria-label="Base rate till which depth">
                    ${FIRST_SLAB_CHOICES.map((v) => `<button type="button" class="rw-range-tile ${d.firstEnd === v ? 'on' : ''}" role="radio" aria-checked="${d.firstEnd === v}" data-first-end="${v}"><strong>1–${v} ft</strong><small>${v === 300 ? 'Most rigs use this' : `Base rate till ${v} ft`}</small></button>`).join('')}
                </div>`;
        } else if (key === 'base') {
            html = q('⛏️', `Drilling rate for 1–${d.firstEnd} ft`, `Price per foot from 1 to ${d.firstEnd} ft. Deeper slabs come next.`) + num('rwBase', d.base, '/ft', 'Most rigs charge ₹80 – ₹120 per ft here.');
        } else if (key === 'slabs') {
            const slabs = buildWizardSlabs(d.base, d.slabMode, d.slabStep, d.customSteps, d.firstEnd);
            const opt = (id, mode, title, sub) => `<button type="button" class="rw-opt ${d.slabMode === mode ? 'on' : ''}" id="${id}"><strong>${title}</strong><small>${sub}</small></button>`;
            html = q('📶', 'Step rate ladder', `After ${d.firstEnd} ft, every 100 ft deeper costs a little more per ft. How much more each time?`) + `
                <div class="rw-choice rw-choice-3">
                    ${opt('rwLadderStandard', 'standard', 'Standard', '+₹10, +₹20, +₹30 … then +₹100')}
                    ${opt('rwLadderEven', 'even', 'Same step every 100 ft', 'e.g. +₹10 each time')}
                    ${opt('rwLadderCustom', 'custom', 'My own step rates', 'e.g. 5, 10, 15, 20, 30, 50')}
                </div>
                ${d.slabMode === 'even' ? num('rwSlabStep', d.slabStep, 'more each 100 ft') : ''}
                ${d.slabMode === 'custom' ? this.rateWizardCustomStepsHtml(slabs) : `
                <div class="rw-steps-list rw-ladder-preview">${this.rateWizardLadderHtml(slabs)}</div>`}`;
        } else if (key === 'bata') {
            html = q('👷', 'Bore bata (crew charge)', 'A fixed amount added once to every bore. Put 0 if you do not charge it.') + num('rwBata', d.bata, 'per bore');
        } else if (key === 'flush') {
            html = q('💧', 'Old bore flushing (re-bore)', 'When you clean out an old bore, the old depth is charged at this rate.') + num('rwFlush', d.flush, '/ft', `Example: old bore 200 ft × ₹${d.flush} = ₹${(200 * (Number(d.flush) || 0)).toLocaleString('en-IN')}`);
        } else if (key === 'grace') {
            const g = Math.max(0, Math.round(Number(d.grace) || 0));
            const f = d.firstEnd;
            html = q('🎯', 'Grace feet (hammer length)', d.hammer && g > 0 ? 'The hammer length. It goes on every bill, at the rate of the last slab.' : 'Extra feet for the hammer / bit length. These feet are not moved into the next, costlier slab.') + `
                <label class="rw-field" for="rwGrace"><span class="rw-input"><input type="number" id="rwGrace" value="${esc(d.grace)}" min="0" max="50" step="1" inputmode="numeric"><span class="rw-unit">ft</span></span></label>
                ${hammerSwitchHtml('rwHammer', d.hammer, g)}
                ${d.hammer && g > 0 ? this.rateWizardHammerHtml() : `<div class="rw-example">
                    <span class="rw-ex-ic" aria-hidden="true">💡</span>
                    <div><strong>Example with ${g} ft grace</strong>
                    <p>A bore of <b>${f + g} ft</b>: all ${f + g} ft are billed at the 1–${f} ft rate (₹${d.base}/ft).</p>
                    <p>A bore of <b>${f + 1 + g} ft</b>: the extra ${1 + g} ft go into the ${f + 1}–${f + 100} ft rate.</p>
                    <p class="rw-ex-note">Put 0 to bill every foot after ${f} at the next rate.</p></div>
                </div>`}`;
        } else if (key === 'gst') {
            html = q('🧾', 'GST on bills', 'Used only when you switch GST on for a bill.') + `
                <label class="rw-field" for="rwGst"><span class="rw-input"><input type="number" id="rwGst" value="${esc(d.gst)}" min="0" max="28" step="0.5" inputmode="decimal"><span class="rw-unit">%</span></span></label>
                <div class="rw-chips">${[0, 5, 12, 18].map((v) => `<button type="button" class="rw-chip" data-gst="${v}">${v}%</button>`).join('')}</div>`;
        } else if (key === 'review') {
            const all = this.rateWizardData();
            const { errors, warnings } = checkWizardCard(all, this.rateProfiles.map((p) => p.name));
            d.reviewOk = errors.length === 0;
            const at = (k) => STEPS.indexOf(k);
            const row = (lbl, val, step) => `<div class="rw-rv"><span>${lbl}</span><strong>${val}</strong><button type="button" class="rw-edit" data-goto="${step}">Change</button></div>`;
            html = `
                ${errors.length ? `<div class="rw-alert is-err">${errors.map((e) => `<p>✕ ${esc(e)}</p>`).join('')}</div>` : '<div class="rw-alert is-ok"><p>✓ Everything checks out</p></div>'}
                ${warnings.length ? `<div class="rw-alert is-warn">${warnings.map((w) => `<p>⚠ ${esc(w)}</p>`).join('')}</div>` : ''}
                <div class="rw-review">
                    ${row('Name', esc(all.name), at('name'))}
                    ${row('Base rate till', `${d.firstEnd} ft`, at('range'))}
                    ${row(`Drilling (1–${d.firstEnd} ft)`, `₹${all.base}/ft`, at('base'))}
                    ${row('Step rate', `${d.slabMode === 'custom' ? `Own steps (+${stepsOf(all.slabs).slice(0, 4).join(', +')} …)` : d.slabMode === 'even' ? `+₹${d.slabStep} every 100 ft` : 'Standard'} · ₹${all.slabs[1].rate} at ${d.firstEnd + 1} ft · ₹${all.slabs[all.slabs.length - 1].rate} at 2,200 ft`, at('slabs'))}
                    ${row('Bore bata', `₹${Number(all.bata).toLocaleString('en-IN')}`, at('bata'))}
                    ${row('Old bore flushing', `₹${all.flush}/ft`, at('flush'))}
                    ${row('Grace', `${all.grace} ft${d.hammer && all.grace > 0 ? ', added to every bill' : ''}`, at('grace'))}
                    ${row('GST', `${all.gst}%`, at('gst'))}
                </div>`;
        } else if (key === 'done') {
            html = `<div class="rw-done"><span class="rw-done-ic" aria-hidden="true">✅</span>
                <h5>Saved</h5><p>Use <b>${esc(d.name)}</b> on new bills now?</p>
                <p class="rw-ex-note">You can switch rates any time from the bill screen.</p></div>`;
        }
        body.innerHTML = `<div class="rw-step">${html}</div>`;

        // footer
        if (key === 'done') {
            foot.innerHTML = `<button type="button" class="rw-btn" id="rwApplyNo">Not now</button><button type="button" class="rw-btn is-pri" id="rwApplyYes">Yes, use it</button>`;
        } else if (key === 'review') {
            foot.innerHTML = `<button type="button" class="rw-btn" id="rwBack">Back</button><button type="button" class="rw-btn is-pri" id="rwSave" ${d.reviewOk ? '' : 'disabled'}>Save rate</button>`;
        } else {
            foot.innerHTML = `${d.step > 0 ? '<button type="button" class="rw-btn" id="rwBack">Back</button>' : '<span></span>'}<button type="button" class="rw-btn is-pri" id="rwNext">Next</button>`;
        }
        this.wireRateWizard(key);
        const first = body.querySelector('input');
        if (first && key !== 'review') focusSoon(first, 60, { select: true });
    }

    /** Read the current step's input; returns an error message or ''. */
    readRateWizardStep(key) {
        const d = this.rw;
        const v = (id) => document.getElementById(id)?.value;
        const n = (id) => Number(v(id));
        if (key === 'name') {
            d.name = String(v('rwName') || '').trim();
            if (!d.name) return 'Type a name for this rate';
            if (this.rateProfiles.some((p) => p.name.trim().toLowerCase() === d.name.toLowerCase())) return `"${d.name}" already exists — use another name`;
        } else if (key === 'base') {
            if (!(n('rwBase') > 0)) return 'Enter the drilling rate per ft';
            d.base = Math.round(n('rwBase'));
        } else if (key === 'slabs') {
            if (d.slabMode === 'even') {
                if (!(n('rwSlabStep') >= 0) || v('rwSlabStep') === '') return 'Enter how much more each 100 ft costs';
                d.slabStep = Math.round(n('rwSlabStep'));
            }
            if (d.slabMode === 'custom') {
                const rows = [...document.querySelectorAll('#rwBody .rw-step-in')];
                if (rows.some((r) => r.value === '' || Number(r.value) < 0)) return 'Fill every step (0 if the rate stays the same)';
                d.customSteps = rows.map((r) => Math.round(Number(r.value)));
            }
        } else if (key === 'bata') {
            if (v('rwBata') === '' || n('rwBata') < 0) return 'Enter the bata (0 if none)';
            d.bata = Math.round(n('rwBata'));
        } else if (key === 'flush') {
            if (v('rwFlush') === '' || n('rwFlush') < 0) return 'Enter the flushing rate (0 if none)';
            d.flush = Math.round(n('rwFlush'));
        } else if (key === 'grace') {
            if (v('rwGrace') === '' || n('rwGrace') < 0 || n('rwGrace') > 50) return 'Grace must be 0 to 50 ft';
            d.grace = Math.round(n('rwGrace'));
        } else if (key === 'gst') {
            if (v('rwGst') === '' || n('rwGst') < 0 || n('rwGst') > 28) return 'GST must be 0% to 28%';
            d.gst = n('rwGst');
        }
        return '';
    }

    wireRateWizard(key) {
        const d = this.rw;
        const go = (step) => { d.step = Math.max(0, Math.min(STEPS.length - 1, step)); this.renderRateWizard(); };
        const next = () => {
            const err = this.readRateWizardStep(key);
            if (err) { this.showToast(`⚠️ ${err}`); return; }
            go(d.step + 1);
        };
        document.getElementById('rwNext')?.addEventListener('click', next);
        document.getElementById('rwBack')?.addEventListener('click', () => { this.readRateWizardStep(key); go(d.step - 1); });
        document.querySelectorAll('#rwBody input').forEach((inp) => inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); next(); } }));
        document.querySelectorAll('#rwBody .rw-chip[data-name]').forEach((b) => b.addEventListener('click', () => { document.getElementById('rwName').value = b.dataset.name; }));
        document.querySelectorAll('#rwBody .rw-chip[data-gst]').forEach((b) => b.addEventListener('click', () => { document.getElementById('rwGst').value = b.dataset.gst; }));
        document.querySelectorAll('#rwBody .rw-range-tile').forEach((b) => b.addEventListener('click', () => {
            d.firstEnd = Number(b.dataset.firstEnd) || 300;
            d.customSteps = []; // the slab count changes with the range
            go(d.step + 1);
        }));
        document.getElementById('rwLadderStandard')?.addEventListener('click', () => { d.slabMode = 'standard'; this.renderRateWizard(); });
        document.getElementById('rwLadderEven')?.addEventListener('click', () => { d.slabMode = 'even'; this.renderRateWizard(); });
        document.getElementById('rwLadderCustom')?.addEventListener('click', () => {
            if (d.slabMode === 'custom') return;
            // start from what is on screen now, so switching keeps the current numbers
            if (!d.customSteps.length) d.customSteps = stepsOf(buildWizardSlabs(d.base, d.slabMode, d.slabStep, [], d.firstEnd));
            d.slabMode = 'custom';
            this.renderRateWizard();
        });
        // "Type your steps": fills the rows; the last number repeats for the deeper slabs
        document.getElementById('rwStepsQuick')?.addEventListener('input', (e) => {
            const typed = parseSteps(e.target.value);
            if (!typed.length) return;
            d.customSteps = expandSteps(typed, wizardRanges(d.firstEnd).length - 1);
            document.querySelectorAll('#rwBody .rw-step-in').forEach((inp, i) => { inp.value = d.customSteps[i]; });
            this.refreshRateWizardStepRows();
        });
        document.querySelectorAll('#rwBody .rw-step-in').forEach((inp, i) => inp.addEventListener('input', () => {
            const steps = expandSteps(d.customSteps, wizardRanges(d.firstEnd).length - 1);
            steps[i] = Math.max(0, Math.round(Number(inp.value) || 0));
            d.customSteps = steps;
            this.refreshRateWizardStepRows();
        }));
        document.querySelectorAll('#rwBody .rw-step-preset').forEach((b) => b.addEventListener('click', () => {
            const box = document.getElementById('rwStepsQuick');
            if (box) { box.value = b.dataset.steps; box.dispatchEvent(new Event('input')); }
        }));
        document.getElementById('rwSlabStep')?.addEventListener('input', (e) => {
            d.slabStep = Math.max(0, Math.round(Number(e.target.value) || 0));
            const slabs = buildWizardSlabs(d.base, d.slabMode, d.slabStep, [], d.firstEnd);
            const prev = document.querySelector('#rwBody .rw-ladder-preview');
            if (prev) prev.innerHTML = this.rateWizardLadderHtml(slabs);
        });
        document.getElementById('rwHammer')?.addEventListener('click', () => {
            const g = document.getElementById('rwGrace');
            if (g && g.value !== '') d.grace = Math.max(0, Math.min(50, Math.round(Number(g.value) || 0)));
            d.hammer = !d.hammer;
            if (d.hammer && !(Number(d.grace) > 0)) d.grace = HAMMER_FT;
            this.renderRateWizard();
        });
        document.getElementById('rwGrace')?.addEventListener('change', (e) => { d.grace = Math.max(0, Math.min(50, Math.round(Number(e.target.value) || 0))); if (!d.grace) d.hammer = false; this.renderRateWizard(); });
        document.querySelectorAll('#rwBody .rw-edit').forEach((b) => b.addEventListener('click', () => go(Number(b.dataset.goto))));
        document.getElementById('rwSave')?.addEventListener('click', () => this.saveRateWizard());
        document.getElementById('rwApplyYes')?.addEventListener('click', () => {
            const id = d.savedId;
            this.closeRateWizard();
            this.pickRateCard(id, true);
        });
        document.getElementById('rwApplyNo')?.addEventListener('click', () => {
            const nm = d.name;
            this.closeRateWizard();
            this.showToast(`💾 "${nm}" saved — pick it on the bill screen when you need it`);
        });
    }

    /** The ladder as a table: depth, step (+₹ per ft over the slab before), rate. */
    rateWizardLadderHtml(slabs) {
        const esc = (x) => this.escapeHtml(String(x ?? ''));
        const steps = stepsOf(slabs);
        const show = slabs.slice(0, 8);
        const last = slabs[slabs.length - 1];
        return `<div class="rw-sr rw-sr-head"><span>Depth</span><span>Step</span><span>Rate</span></div>
            ${show.map((s, i) => `<div class="rw-sr ${i === 0 ? 'is-first' : ''}"><span>${esc(s.rangeStr)}</span><span class="rw-sr-step">${i === 0 ? 'base' : `+₹${steps[i - 1]}`}</span><strong>₹${s.rate}/ft</strong></div>`).join('')}
            ${slabs.length > show.length ? `<div class="rw-sr rw-sr-more"><span>… to ${last.end.toLocaleString('en-IN')} ft</span><span></span><strong>₹${last.rate.toLocaleString('en-IN')}/ft</strong></div>` : ''}`;
    }

    /** "My own step rates": a quick box to type the steps, then one row per 100 ft (editable). */
    rateWizardCustomStepsHtml(slabs) {
        const esc = (x) => this.escapeHtml(String(x ?? ''));
        const steps = stepsOf(slabs);
        const presets = ['5, 10, 15, 20, 30, 50', '10', '10, 20, 30, 50, 100', '20, 50, 100'];
        return `
            <div class="rw-steps-quick">
                <label for="rwStepsQuick">Type your steps <small>(₹ more per ft for each 100 ft)</small></label>
                <input type="text" id="rwStepsQuick" maxlength="60" autocomplete="off" placeholder="e.g. 5, 10, 15, 20, 30, 50" value="${esc(steps.slice(0, 6).join(', '))}">
                <div class="rw-chips">${presets.map((p) => `<button type="button" class="rw-chip rw-step-preset" data-steps="${esc(p)}">${esc(p)}</button>`).join('')}</div>
                <p class="rw-ex-note">The last step you type repeats for the deeper slabs. You can change any row below.</p>
            </div>
            <div class="rw-steps-list" role="table" aria-label="Step rate per 100 ft">
                <div class="rw-sr rw-sr-head" role="row"><span>Depth</span><span>Step</span><span>Rate</span></div>
                <div class="rw-sr is-first" role="row"><span>${esc(slabs[0].rangeStr)}</span><span class="rw-sr-step">start</span><strong data-rate-row="0">₹${slabs[0].rate}/ft</strong></div>
                ${slabs.slice(1).map((s, i) => `
                <div class="rw-sr" role="row">
                    <span>${esc(s.rangeStr)}</span>
                    <label class="rw-sr-step"><span aria-hidden="true">+₹</span><input type="number" maxlength="4" class="rw-step-in" min="0" step="1" inputmode="numeric" value="${steps[i]}" aria-label="Step for ${esc(s.rangeStr)}"></label>
                    <strong data-rate-row="${i + 1}">₹${s.rate}/ft</strong>
                </div>`).join('')}
            </div>`;
    }

    /** Update the ₹/ft column after a step changes (no re-render, so the keyboard stays open). */
    refreshRateWizardStepRows() {
        const d = this.rw;
        if (!d) return;
        const slabs = buildWizardSlabs(d.base, 'custom', d.slabStep, d.customSteps, d.firstEnd);
        slabs.forEach((sl, i) => { const el = document.querySelector(`#rwBody [data-rate-row="${i}"]`); if (el) el.textContent = `₹${sl.rate}/ft`; });
    }

    /** "Example: 500 ft bore" while the hammer feet go on every bill. */
    rateWizardHammerHtml() {
        const all = this.rateWizardData();
        const x = hammerExample({ baseDrillingRate: all.base, slabRates: all.slabs, slabBufferFt: all.grace });
        const line = (k, v, cls = '') => `<div class="${cls}"><span>${k}</span><strong>${v}</strong></div>`;
        return `<div class="rw-preview hf-ex"><h6>Example: ${x.depth} ft bore</h6>
            ${line(`Without hammer, ${x.depth} ft`, this.formatINR(x.without))}
            ${line(`Hammer ${x.ft} ft at the last slab, ₹${x.rate}`, `+ ${this.formatINR(x.more)}`)}
            ${line(`Drilling on the bill, ${x.depth + x.ft} ft`, this.formatINR(x.total), 'is-total')}</div>
            <p class="rw-ex-note hf-note">On every new bill made with this rate. Bills you saved before stay as they are.</p>`;
    }

    saveRateWizard() {
        const all = this.rateWizardData();
        const { errors } = checkWizardCard(all, this.rateProfiles.map((p) => p.name));
        if (errors.length) { this.renderRateWizard(); return; }
        const profile = {
            id: 'rp_' + Date.now(),
            name: all.name,
            isDefault: this.rateProfiles.length === 0,
            rates: {
                baseDrillingRate: all.base,
                oldBoreRate: all.flush,
                slabBufferFt: all.grace,
                ...(this.rw.hammer && all.grace > 0 ? { hammerOnBill: true } : {}),
                pvc7Rate: all.pvc7,
                pvc10Rate: all.pvc10,
                ...(all.pvc5 > 0 ? { pvc5Rate: all.pvc5 } : {}),
                boreBataRate: all.bata,
                gstPercentage: all.gst,
                slabRates: this.normalizeSlabArray(all.slabs, all.base)
            }
        };
        this.rateProfiles.push(profile);
        this.saveToStorage(STORAGE_KEYS.rateProfiles, this.rateProfiles);
        this.renderRateProfilesUI();
        this.rw.savedId = profile.id;
        this.rw.done = true;
        this.renderRateWizard();
    }
}
