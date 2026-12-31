// Hammer feet on the bill (owner, 31 Dec 2026, canvas "Hammer feet on the bill", pick A).
// The rate card's switch "Add hammer feet to every bill" puts the hammer's length (its grace feet) inside
// the feet of every new bill: 500 ft drilled = 505 ft on the bill. Under Depth one line says so, with
// "Not this bill", and a small pencil: other hammer feet for this bill only (or, in its box, for every
// new bill). The sum: core/slabEngine.js (hammerFeetFor). Diesel, bit life and profit stay on 500 ft.
import { MAX_GRACE_FT, calculateNewBoreSlabs, clampGraceFt, hammerFeetFor, slabRatesFor } from '../../core/slabEngine.js';
import { billFeet, newFeet, savedBores } from '../../core/bores.js';
import { STORAGE_KEYS } from '../../data/storage.js';
import { svg3d } from '../../ui/icons3d.js';
import { paintIcons } from '../../ui/icon.js';

const n = (v) => Math.round(Number(v) || 0).toLocaleString('en-IN');

/** What the line under Depth says. null = no line. */
export function hammerLineText(rates, state, bore, bill = bore) {
    const ft = hammerFeetFor(rates, { hammerEach: state?.hammerEach });
    if (!(hammerFeetFor(rates, {}) > 0) || !bore) return null;
    const bores = savedBores(bill).length;
    if (state?.hammerOff) return newFeet(bill) > 0 ? { off: true, text: `Hammer ${ft} ft is not on this bill` } : null;
    if (!(bill?.hammerFt > 0)) return null;
    if (bores) return { off: false, text: `Hammer ${ft} ft in each bore = ${n(billFeet(bill))} ft on the bill` };
    return { off: false, text: `${n(bore.totalDepth)} + hammer ${ft} = ${n(billFeet(bore))} ft` };
}

/** "Example: 500 ft bore" for a card with the switch on. */
export function hammerExample(rates, depth = 500, s = {}) {
    const on = { ...rates, hammerOnBill: true };
    const ft = hammerFeetFor(on, s);
    const calc = calculateNewBoreSlabs(slabRatesFor(on, s), depth, rates.baseDrillingRate);
    const rate = calc.slabDetails.at(-1)?.rate || 0;
    return { depth, ft, rate, rows: calc.slabDetails, without: calc.totalCost, more: ft * rate, total: calc.totalCost + ft * rate };
}

/** A card with 0 grace feet gets 5 hammer feet when the switch goes on (owner, 31 Dec 2026). */
export const HAMMER_FT = 5;

export const hammerSub = (ft) => `You type 500 ft, the bill counts ${500 + (Number(ft) || HAMMER_FT)} ft`;

/** The switch, the same in the new rate steps, the card editor and the rate sheet. */
export const hammerSwitchHtml = (id, on, ft) => `<button type="button" class="hf-sw" id="${id}" role="switch" aria-checked="${Boolean(on)}">
    <span class="hf-pic" aria-hidden="true">${svg3d('hammer', 30)}</span>
    <span class="hf-t"><b>Add hammer feet to every bill</b><small>${hammerSub(ft)}</small></span><i aria-hidden="true"></i></button>`;

/** On a saved bill, for you (never on the customer's paper): the feet drilled and the hammer feet apart. */
export const savedHammerHtml = (snap) => (snap?.hammerFt > 0 ? `<div class="hf-line is-saved"><span class="hf-pic" aria-hidden="true">${svg3d('hammer', 26)}</span>
    <span class="hf-txt"><b>Drilled ${n(snap.totalDepth)} ft, hammer ${n(snap.hammerFt)} ft</b><small>The bill says ${n(billFeet(snap))} ft. Bit life, diesel and profit count the feet drilled.</small></span></div>` : '');

/** The switch (and the feet) of the card in use, for every new bill. Saved bills keep their own rates. */
export function saveHammerCard(app, on, ft = 0) {
    const card = app.getActiveRateProfile();
    [card.rates, app.rates].forEach((r) => { if (on) { r.hammerOnBill = true; r.slabBufferFt = clampGraceFt(ft || r.slabBufferFt) || HAMMER_FT; } else delete r.hammerOnBill; });
    Object.assign(app.state, { hammerOff: false, hammerEach: 0 });
    app.saveToStorage(STORAGE_KEYS.rateProfiles, app.rateProfiles);
    app.saveToStorage(STORAGE_KEYS.rates, app.rates);
    app.populateRateInputsUI(card);
    app.renderRateProfilesUI();
    app.calculateAndRender();
}

export function initHammerLine(app) {
    const grid = document.querySelector('#progDrillingSection .nb-simple-grid');
    if (!app || !grid || document.getElementById('hammerLine')) return;
    const row = document.createElement('div');
    row.className = 'hf-line';
    row.id = 'hammerLine';
    row.hidden = true;
    row.innerHTML = `<span class="hf-pic" aria-hidden="true">${svg3d('hammer', 26)}</span><span class="hf-txt" aria-live="polite"></span><button type="button" class="hf-pen" id="hammerLinePen" aria-label="Change the hammer feet"><i data-lucide="pencil" class="icon-xs"></i></button><input type="hidden" id="billHammerFt"><button type="button" class="hf-btn" id="hammerLineBtn"></button>`;
    const rate = document.getElementById('baseDrillingRate')?.closest('.nb-stepper-card');
    if (rate?.parentElement === grid) rate.after(row); else grid.prepend(row);
    const text = row.querySelector('.hf-txt');
    const btn = row.querySelector('.hf-btn');
    const pen = row.querySelector('.hf-pen');
    const box = row.querySelector('#billHammerFt');
    paintIcons();
    const paint = () => {
        const x = app.isSavedBillReadOnly ? null : hammerLineText(app.rates, app.state, app.boreResult || app.lastResult, app.lastResult);
        row.hidden = !x;
        if (!x) return;
        row.classList.toggle('is-off', x.off);
        text.textContent = x.text;
        pen.hidden = x.off;
        if (!document.querySelector('.dp-sheet[data-pad="billHammerFt"]')) box.value = String(hammerFeetFor(app.rates, app.state) || '');
        btn.textContent = x.off ? 'Add it' : 'Not this bill';
    };
    // The pencil: the same number box as every other number of the bill (drillPad.js). 0 = not this bill.
    [pen, text].forEach((e) => e.addEventListener('click', () => { if (!row.classList.contains('is-off')) app.openDrillPad?.('billHammerFt'); }));
    box.addEventListener('input', () => {
        const ft = Math.min(MAX_GRACE_FT, parseInt(box.value, 10) || 0);
        if (box.value !== '') box.value = String(ft);
        Object.assign(app.state, ft > 0 ? { hammerOff: false, hammerEach: ft === hammerFeetFor(app.rates, {}) ? 0 : ft } : { hammerOff: true, hammerEach: 0 });
        app.isBillSavedAndReadyToShare = false;
        app.calculateAndRender();
    });
    btn.addEventListener('click', () => {
        app.state.hammerOff = !app.state.hammerOff;
        app.isBillSavedAndReadyToShare = false;
        app.calculateAndRender();
    });
    const orig = app.calculateAndRender.bind(app);
    app.calculateAndRender = (...args) => { const out = orig(...args); try { paint(); } catch (e) { console.warn('[hammer]', e); } return out; };

    // The card editor on the Rates page: its switch is read by saveOrUpdateRateProfile.
    const slot = document.getElementById('masterHammerSlot');
    const grace = document.getElementById('masterSlabBuffer');
    if (slot && grace) {
        slot.innerHTML = hammerSwitchHtml('masterHammer', app.rates?.hammerOnBill === true, grace.value);
        const sw = slot.firstElementChild;
        sw.addEventListener('click', () => {
            const on = sw.getAttribute('aria-checked') !== 'true';
            sw.setAttribute('aria-checked', String(on));
            if (on && !(Number(grace.value) > 0)) grace.value = HAMMER_FT;
        });
        grace.addEventListener('input', () => {
            if (grace.value !== '' && !(Number(grace.value) > 0)) sw.setAttribute('aria-checked', 'false'); // 0 ft = no hammer feet
            sw.querySelector('small').textContent = hammerSub(grace.value);
        });
    }
    paint();
}
