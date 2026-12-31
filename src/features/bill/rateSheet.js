// The small icon beside Rate on New Bill (owner, 23 Dec 2026: people did not know the rate for each
// 100 ft can be changed). Tap = the rates in use with a worked example; then change them, use
// another card, or make a new one. The card is the same one as on the Rates page.
import { el, btn, input, openSheet } from '../../ui/sheet.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { svg3d } from '../../ui/icons3d.js';
import { STORAGE_KEYS } from '../../data/storage.js';
import { PVC5_RATE, SMALL_DIA } from '../../core/boreSize.js';
import { clampGraceFt } from '../../core/slabEngine.js';
import { hammerExample, hammerSwitchHtml, saveHammerCard } from './hammerLine.js';

const inr = (v) => `₹${Math.round(Number(v) || 0).toLocaleString('en-IN')}`;
const step = (d) => (d > 0 ? `+₹${d}` : d < 0 ? `−₹${-d}` : 'same');
const FEW = 6;

/** Rows from the edit form: first range's end, base rate, what each next range adds. Never below ₹1. */
export function slabsFromForm({ firstEnd, base, spans, ups }) {
    let start = 1;
    let rate = Math.max(1, Math.round(Number(base) || 0));
    return [Math.max(1, Math.round(Number(firstEnd) || 0)), ...spans].map((span, i) => {
        if (i > 0) rate = Math.max(1, rate + (Math.round(Number(ups[i - 1])) || 0));
        const end = start + span - 1;
        const row = { start, end, span, rangeStr: `${String(start).padStart(3, '0')}-${end} ft`, rate };
        start = end + 1;
        return row;
    });
}

export function openRateSheet(app) {
    if (document.querySelector('.rs-sheet')) return;
    const saved = Boolean(app.loadedHistoryBillId);
    const card = app.getActiveRateProfile();
    const base = app.state?.baseDrillingRate || app.rates.baseDrillingRate;
    const slabs = app.getEffectiveSlabs(base).map((s) => ({ ...s }));
    const sheet = openSheet({
        title: saved ? 'Rates on this bill' : `Rate card: ${card.name}`,
        sub: saved ? 'The rates this bill was made with' : (card.dia ? `Used for ${card.dia} bores` : 'Used for new bills'),
        ic: 'calculator'
    });
    sheet.body.closest('.tt-sheet')?.classList.add('rs-sheet');
    let all = false;

    const view = () => {
        const rows = all ? slabs : slabs.slice(0, FEW);
        const table = el('table', { class: 'rs-table' }, [
            el('thead', {}, [el('tr', {}, ['Feet', 'Goes up by', 'Rate'].map((t) => el('th', { text: t })))]),
            el('tbody', {}, rows.map((s, i) => el('tr', {}, [
                el('td', { text: `${s.start} to ${s.end} ft` }),
                el('td', { class: i ? 'is-up' : '', text: i ? step(s.rate - slabs[i - 1].rate) : 'Base rate' }),
                el('td', {}, [el('b', { text: inr(s.rate) })])
            ])))
        ]);
        const depth = Number(app.boreResult?.totalDepth) > 0 && app.state.drillingType !== 'repair' ? Number(app.boreResult.totalDepth) : (slabs[1] || slabs[0]).end;
        const ex = app.calculateNewBoreSlabs(depth, base);
        const ham = app.rates.hammerOnBill && !app.state?.hammerOff ? hammerExample({ ...app.rates, baseDrillingRate: base }, depth, saved ? app.state : {}) : null;
        const parts = [
            el('div', { class: 'rs-card' }, [table, slabs.length > FEW ? el('button', { type: 'button', class: 'rs-more', text: all ? 'Show less' : `Show all ${slabs.length} rows`, onclick: () => { all = !all; view(); } }) : null]),
            el('div', { class: 'rs-ex' }, [
                el('b', { text: `Example: ${depth} ft` }),
                ...(ham?.rows || ex.slabDetails).map((d) => el('span', { text: `${d.depth} ft × ${inr(d.rate)} = ${inr(d.cost)}` })),
                ham?.ft > 0 ? el('span', { text: `Hammer ${ham.ft} ft × ${inr(ham.rate)} = ${inr(ham.more)}` }) : null,
                el('b', { text: `Drilling = ${inr(ham?.ft > 0 ? ham.total : ex.totalCost)}` })
            ])
        ];
        if (saved) parts.push(el('p', { class: 'rs-note', text: 'A saved bill keeps its own rates. To change this bill only, tap the number in the Rate box.' }));
        else {
            // The hammer feet on every bill: one tap, and the example above shows the new sum at once.
            const sw = el('div', { class: 'hf-slot rs-hammer' });
            sw.innerHTML = hammerSwitchHtml('rsHammer', app.rates.hammerOnBill === true, app.rates.slabBufferFt);
            sw.firstElementChild.addEventListener('click', () => {
                saveHammerCard(app, app.rates.hammerOnBill !== true);
                view();
                document.getElementById('rsHammer')?.focus({ preventScroll: true });
            });
            parts.push(
                sw,
                btn('Change these rates', { kind: 'pri', ic: 'pencil', cls: 'rs-go', onclick: edit }),
                el('div', { class: 'rs-two' }, [
                    btn('Use another card', { onclick: cards }),
                    btn('New rate card', { onclick: () => { sheet.close(); app.openRateWizard(); } })
                ])
            );
        }
        sheet.body.replaceChildren(...parts);
        paintIcons();
    };

    const cards = () => {
        sheet.setSub('Pick the card for this bill');
        sheet.body.replaceChildren(el('div', { class: 'rs-cards' }, app.rateProfiles.map((p) => {
            const on = p.id === card.id;
            const s = app.normalizeSlabArray(p.rates.slabRates, p.rates.baseDrillingRate);
            return el('button', { type: 'button', class: `rs-pick${on ? ' is-on' : ''}`, onclick: () => { sheet.close(); app.pickRateCard(p.id, true); } }, [
                el('span', {}, [el('b', { text: p.name }), el('small', { text: `${inr(p.rates.baseDrillingRate)}/ft till ${s[0]?.end || 300} ft, then more` })]),
                on ? icon('check') : null
            ]);
        })), btn('Back', { onclick: view }));
        paintIcons();
    };

    const edit = () => {
        sheet.setSub('Change the rates');
        const small = card.dia === SMALL_DIA;
        const form = { firstEnd: slabs[0].end, base: slabs[0].rate, spans: slabs.slice(1).map((s) => s.span), ups: slabs.slice(1).map((s, i) => s.rate - slabs[i].rate) };
        const num = (id, value, on, label, extra = {}) => {
            const i = input(id, { type: 'number', inputmode: 'numeric', class: 'tt-input rs-in', value: String(value), 'aria-label': label, ...extra });
            i.addEventListener('input', () => { on(i.value); sums(); });
            i.addEventListener('focus', () => i.select?.());
            return i;
        };
        let outs = [];
        let bata = app.rates.boreBataRate ?? 2000;
        let p5 = app.rates.pvc5Rate || PVC5_RATE;
        let p7 = app.rates.pvc7Rate;
        let grace = card.rates.slabBufferFt ?? 5;
        const box = el('div', { class: 'rs-card' });
        const calc = () => slabsFromForm(form);
        function sums() { calc().forEach((s, i) => { if (outs[i]) { outs[i].range.textContent = i ? `${s.start} to ${s.end}` : '1 to '; outs[i].rate.textContent = inr(s.rate); } }); }
        function rows() {
            const list = calc();
            outs = [];
            const last = list[list.length - 1];
            box.replaceChildren(
                el('div', { class: 'rs-row is-head' }, ['Feet', 'Goes up by', 'Rate'].map((t) => el('span', { text: t }))),
                ...list.map((s, i) => {
                    const range = el('span', { text: i ? `${s.start} to ${s.end}` : '1 to ' });
                    const rate = el('b', { text: inr(s.rate) });
                    outs.push({ range, rate });
                    return el('div', { class: 'rs-row' }, [
                        i ? range : el('span', { class: 'rs-first' }, [range, num('rsFirst', form.firstEnd, (v) => { form.firstEnd = v; }, 'First rate is till how many feet', { min: '1' })]),
                        el('label', { class: 'rs-box' }, [el('span', { text: i ? '+₹' : '₹' }), i ? num(`rsUp${i}`, form.ups[i - 1], (v) => { form.ups[i - 1] = v; }, `${s.start} ft and deeper goes up by`) : num('rsBase', form.base, (v) => { form.base = v; }, 'Base rate per foot', { min: '1' })]),
                        rate
                    ]);
                }),
                el('div', { class: 'rs-add' }, [
                    btn(`Add ${last.end + 1} to ${last.end + 100} ft`, { kind: 'soft', ic: 'plus', onclick: () => { form.spans.push(100); form.ups.push(Math.max(0, form.ups.at(-1) ?? 10)); rows(); } }),
                    form.spans.length ? el('button', { type: 'button', class: 'rs-del', 'aria-label': `Remove ${last.start} to ${last.end} ft`, title: 'Remove the last row', onclick: () => { form.spans.pop(); form.ups.pop(); rows(); } }, [icon('trash-2')]) : null
                ])
            );
            paintIcons();
        }
        const line = (label, id, value, on) => el('label', { class: 'rs-line', for: id }, [el('b', { text: label }), el('span', { class: 'rs-box' }, [el('span', { text: '₹' }), num(id, value, on, label, { min: '0' })])]);
        const save = () => {
            const first = Math.round(Number(form.firstEnd) || 0);
            if (first < 1 || first > 2000) { sheet.say('Type till how many feet the first rate goes'); return; }
            if (!(Number(form.base) > 0)) { sheet.say('Type the base rate'); return; }
            const out = calc();
            const keep = { pvc10: app.rates.pvc10Rate, p7: app.rates.pvc7Rate, old: app.rates.oldBoreRate };
            card.rates = {
                ...card.rates, baseDrillingRate: out[0].rate, slabRates: out, boreBataRate: Math.max(0, Math.round(Number(bata) || 0)), slabBufferFt: clampGraceFt(grace, 0),
                ...(small ? { pvc5Rate: Math.max(1, Math.round(Number(p5)) || PVC5_RATE), pvc7Rate: Math.max(1, Math.round(Number(p7)) || 400) } : {})
            };
            if (!(card.rates.slabBufferFt > 0)) delete card.rates.hammerOnBill;
            app.saveToStorage(STORAGE_KEYS.rateProfiles, app.rateProfiles);
            app.applyRateProfileToBill(card.id, false);
            // Pipe and flushing prices typed on this bill stay.
            const put = (id, v) => { const e = document.getElementById(id); if (e) e.value = v; };
            put('pvc10RateInput', keep.pvc10);
            put('oldBoreRateInput', keep.old);
            if (!small && app.state.pvc7Mode !== 'drill') put('pvc7RateInput', keep.p7);
            app.calculateAndRender();
            sheet.close();
            app.showToast(`✅ "${card.name}" rates saved`);
        };
        rows();
        sheet.body.replaceChildren(box,
            el('div', { class: 'rs-card' }, [
                line('Bore bata, per bore', 'rsBata', bata, (v) => { bata = v; }),
                small ? line('5" casing, per ft', 'rsP5', p5, (v) => { p5 = v; }) : null,
                small ? line('7" casing, per ft', 'rsP7', p7, (v) => { p7 = v; }) : null
            ]),
            el('div', { class: 'rs-card' }, [
                el('label', { class: 'rs-line', for: 'rsGrace' }, [el('b', { text: 'Grace feet (hammer length)' }), el('span', { class: 'rs-box' }, [num('rsGrace', grace, (v) => { grace = v; }, 'Grace feet (hammer length)', { min: '0', max: '50' }), el('span', { text: 'ft' })])])
            ]),
            btn('Save rates', { kind: 'pri', ic: 'check', cls: 'rs-go', onclick: save }),
            el('p', { class: 'rs-note', text: 'New bills only. Saved bills do not change.' }));
        paintIcons();
    };
    view();
}

export function initRateSheet(app) {
    const b = document.getElementById('rateCardBtn');
    if (!b) return;
    b.querySelector('.nrc-ic').innerHTML = svg3d('calculator', 20);
    b.addEventListener('click', () => openRateSheet(app));
}
