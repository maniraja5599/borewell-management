// New Bill step 2 · keypad box for Depth, Rate, casing feet, ① Old bore and Bore bata
// (owner, 21 Dec 2026, canvas "New Bill final" F08 / F09 / F10).
// A finger tap on the number opens a box with a big number, − / + (same steps as the card),
// a 1–9 keypad, "Bill total now" and Done. It writes into the same bill box (#totalDepth, …),
// so there is still one editor per value; a computer keyboard types into the box as before.
//   Rate:   rate-card chips + the slab rows (the old pencil panel, moved in while the box is open)
//   Casing: 1–4 pipe buttons, the bill's rate for this pipe, the stock line
import { el, openSheet } from '../../ui/sheet.js';
import { paintIcons } from '../../ui/icon.js';
import { fastBtn } from '../../ui/fastBtn.js';
import { moneyWords } from '../../ui/moneyBox.js';
import { stockSettings } from '../stock/stockMath.js';
import { hammerFeetFor } from '../../core/slabEngine.js';
import { saveHammerCard } from './hammerLine.js';
import { rodRow } from './rodStep.js';
import { SMALL_DIA, SMALL_START_FT, rateStep, stepDepth } from '../../core/boreSize.js';

const PAD_IDS = ['totalDepth', 'baseDrillingRate', 'pvc5Length', 'pvc7Length', 'pvc10Length', 'oldBoreDepth', 'billBoreBataInput'];
const inr = (n) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;

function padSpec(app, id) {
    const repair = app.state?.drillingType === 'repair';
    const pipeFt = stockSettings(app.brand).pipeFt;
    const casing = (n) => {
        const name = n === 5 ? '5" Casing' : (document.getElementById(n === 7 ? 'labelPvc7Name' : 'labelPvc10Name')?.textContent || `${n}″ casing`).trim();
        return { title: name, unit: 'ft', step: 10, max: 4, zeroEmpty: true, sub: `− / + moves 10 ft · 1 pipe = ${pipeFt} ft`, casing: n, pipeFt };
    };
    switch (id) {
        case 'totalDepth': return { title: repair ? '② Go down to' : 'Drilling depth', unit: 'ft', step: 50, max: 4, zeroEmpty: true, sub: app.state?.boreDia === SMALL_DIA ? `− / + starts at ${SMALL_START_FT} ft, moves 50 ft` : '− / + moves 50 ft', depth: true, rods: true };
        case 'oldBoreDepth': return { title: '① Old bore', unit: 'ft', step: 50, max: 4, zeroEmpty: true, sub: 'Already drilled · billed as flushing', rods: true };
        case 'baseDrillingRate': return { title: 'Drilling rate', pre: '₹', unit: '/ft', step: rateStep(app.state?.boreDia), max: 4, min: 1, sub: `− / + moves ₹${rateStep(app.state?.boreDia)} · all slabs move together`, slabs: true };
        case 'billHammerFt': return { title: 'Hammer feet', unit: 'ft', step: 1, max: 2, zeroEmpty: true, sub: '− / + moves 1 ft · only for this bill', ic: 'hammer', hammer: true };
        case 'pvc5Length': return casing(5);
        case 'pvc7Length': return casing(7);
        case 'pvc10Length': return casing(10);
        case 'billBoreBataInput': return { title: 'Bore bata', pre: '₹', step: 500, max: 6, sub: 'Per bore · − / + moves ₹500' };
        // Step 3 (canvas F12–F14): the "Before you save" rows open the same box.
        case 'discountAmount': return { title: 'Discount', pre: '₹', step: 500, max: 7, zeroEmpty: true, sub: 'Less from the bill total · − / + moves ₹500', ic: 'tag' };
        case 'advancePaidAmount': return { title: 'Advance received', pre: '₹', step: 1000, max: 7, zeroEmpty: true, sub: '', ic: 'hand-coins', advance: true };
        default: return null;
    }
}

/** Opens the keypad box for one bill box. Returns the sheet, or null. */
export function openDrillPad(app, id) {
    const inputEl = document.getElementById(id);
    const spec = padSpec(app, id);
    if (!inputEl || !spec || inputEl.disabled || inputEl.readOnly || app.isSavedBillReadOnly) return null;
    if (document.querySelector('.dp-sheet')) return null;

    let digits = String(inputEl.value || '').replace(/\D/g, '');
    let fresh = true; // the first key replaces the number
    const startValue = inputEl.value;
    // Fast keypad (owner, 21 Dec 2026: "typing is slow"): the big number changes at once; the bill
    // sums (30–50 ms on a phone) run a moment later, once for quick presses.
    let pendingCommit = 0;
    const commit = () => {
        clearTimeout(pendingCommit); pendingCommit = 0;
        if (inputEl.value !== digits) {
            inputEl.value = digits;
            inputEl.dispatchEvent(new Event('input', { bubbles: true }));
            digits = String(inputEl.value || '').replace(/\D/g, ''); // the depth box may cap it
        }
        paint();
    };
    const write = (v) => {
        digits = String(v);
        paintNum();
        clearTimeout(pendingCommit);
        pendingCommit = setTimeout(commit, 90);
    };
    const setNum = (n) => {
        const min = spec.min || 0;
        let v = Math.max(0, Math.round(n));
        if (v < min) v = min;
        write(spec.zeroEmpty && v <= 0 ? '' : String(v));
    };

    const onKey = (e) => {
        if (e.target instanceof HTMLInputElement && e.target !== inputEl) return;
        if (/^\d$/.test(e.key)) { press(e.key); e.preventDefault(); } else if (e.key === 'Backspace') { press('⌫'); e.preventDefault(); } else if (e.key === 'Enter') { sheet.close(); e.preventDefault(); }
    };
    let panelHome = null;
    const panel = spec.slabs ? document.getElementById('smartSlabDropdownPanel') : null;
    const sheet = openSheet({
        title: spec.title, sub: '', ic: spec.ic || (spec.casing ? 'cylinder' : spec.slabs ? 'calculator' : id === 'billBoreBataInput' ? 'coins' : 'ruler'),
        onClose: () => {
            commit(); // a number typed just before Done
            document.removeEventListener('keydown', onKey);
            // A rate can never be empty: back to what it was.
            if (spec.min && !inputEl.value) { inputEl.value = startValue || String(spec.min); inputEl.dispatchEvent(new Event('input', { bubbles: true })); }
            if (id === 'billBoreBataInput' && !inputEl.value) { inputEl.value = '0'; inputEl.dispatchEvent(new Event('input', { bubbles: true })); }
            if (panel && panelHome) { panel.style.display = 'none'; panelHome.parent.insertBefore(panel, panelHome.next); app.renderInlineSmartSlabDropdown?.(); }
            inputEl.dispatchEvent(new Event('change', { bubbles: true }));
        }
    });
    const sheetEl = sheet.body.closest('.tt-sheet');
    sheetEl?.classList.add('is-pad', 'dp-sheet');
    sheetEl?.setAttribute('data-pad', id);
    document.addEventListener('keydown', onKey);

    function press(k) {
        if (k === '⌫') digits = digits.slice(0, -1); // one digit, also as the first key (owner, 25 Dec 2026)
        else {
            const base = fresh ? '' : digits;
            if (!(base === '' && /^0+$/.test(k))) digits = (base + k).slice(0, spec.max);
        }
        fresh = false;
        write(digits);
    }
    const stepBy = (d) => {
        fresh = true;
        const cur = Number(digits) || 0;
        setNum(spec.depth ? stepDepth(cur, d, app.state?.boreDia) : cur + d);
    };

    // ---- parts that stay (built once); paint() only changes their text
    const numEl = el('strong', { class: 'dp-num' });
    const big = el('div', { class: 'dp-big' }, [
        fastBtn(el('button', { type: 'button', class: 'dp-step', 'aria-label': `${spec.title} − ${spec.step}`, text: '−' }), () => stepBy(-spec.step)),
        el('div', { class: 'dp-val', 'aria-live': 'polite' }, [spec.pre ? el('span', { class: 'dp-pre', text: spec.pre }) : null, numEl, spec.unit ? el('span', { class: 'dp-unit', text: spec.unit }) : null].filter(Boolean)),
        fastBtn(el('button', { type: 'button', class: 'dp-step', 'aria-label': `${spec.title} + ${spec.step}`, text: '+' }), () => stepBy(spec.step))
    ]);
    // Discount, advance, bore bata: the amount in words too, "Twenty thousand rupees" (30 Dec 2026). Not for a rate per foot.
    const wordsEl = spec.pre && !spec.unit ? el('small', { class: 'mb-words dp-words', 'aria-live': 'polite' }) : null;
    const parts = [big, wordsEl].filter(Boolean);
    if (spec.sub) parts.push(el('p', { class: 'dp-sub', text: spec.sub }));

    // Depth in rods: − 1 rod, + 1 rod, how many rods it is, and the length of one rod.
    const rods = spec.rods ? rodRow(app, stepBy) : null;
    if (rods) { parts.push(rods.node); sheetEl?.classList.add('has-rods'); }

    // Advance: how it came. Cash counts in the taker's cash in hand; UPI / Bank do not.
    let modeBtns = [];
    const paidByEl = spec.advance ? document.getElementById('advancePaidBy') : null;
    if (paidByEl) {
        modeBtns = [['cash', 'Cash'], ['upi', 'UPI'], ['bank', 'Bank']].map(([k, label]) => el('button', {
            type: 'button', class: 'ap-chip dp-mode', 'data-mode': k, text: label,
            onclick: () => { paidByEl.value = k; paidByEl.dispatchEvent(new Event('change', { bubbles: true })); paint(); }
        }));
        parts.push(el('div', { class: 'dp-pipes dp-modes' }, modeBtns));
    }

    // Hammer feet: this bill only, or one tap for every new bill (the rate card).
    let allBtn = null;
    if (spec.hammer && !app.loadedHistoryBillId) {
        allBtn = el('button', { type: 'button', class: 'dp-all', onclick: () => { commit(); saveHammerCard(app, true, Number(digits)); paint(); app.showToast(`Every new bill now gets ${digits} ft hammer`); } });
        parts.push(allBtn);
    }

    // Casing: 1–4 pipes, this bill's rate for the pipe, the stock line.
    let stockEl = null;
    let deepEl = null; // more casing than the bore is deep
    let pipeBtns = [];
    let rateIn = null;
    if (spec.casing) {
        pipeBtns = [1, 2, 3, 4].map((n) => el('button', {
            type: 'button', class: 'ap-chip dp-pipe', text: `${n} pipe${n === 1 ? '' : 's'}`,
            onclick: () => { fresh = true; setNum(n * spec.pipeFt); }
        }));
        parts.push(el('div', { class: 'dp-pipes' }, pipeBtns));
        const realRate = document.getElementById(`pvc${spec.casing}RateInput`);
        if (realRate) {
            rateIn = el('input', { type: 'number', class: 'dp-rate-in', maxlength: '5', id: 'dpCasingRate', min: '1', inputmode: 'numeric', autocomplete: 'off', 'aria-label': `${spec.title} rate per foot for this bill`, value: realRate.value });
            rateIn.addEventListener('input', () => { realRate.value = rateIn.value; realRate.dispatchEvent(new Event('input', { bubbles: true })); paint(); });
            rateIn.addEventListener('blur', () => { if (!rateIn.value) { rateIn.value = realRate.value; } realRate.dispatchEvent(new Event('focusout', { bubbles: true })); });
            parts.push(el('label', { class: 'dp-rate-row', for: 'dpCasingRate' }, [
                el('span', { class: 'dp-rate-lbl', text: 'Rate' }),
                el('span', { class: 'dp-rate-box' }, [el('span', { text: '₹' }), rateIn, el('small', { text: '/ft' })])
            ]));
        }
        stockEl = el('p', { class: 'dp-stock', hidden: true });
        deepEl = el('p', { class: 'dp-stock is-bad', role: 'status', hidden: true });
        parts.push(stockEl, deepEl);
    }

    // Rate: rate cards and slab rows (the same panel the pencil used to open).
    if (panel) {
        panelHome = { parent: panel.parentElement, next: panel.nextSibling };
        panel.style.display = 'block';
        parts.push(el('div', { class: 'dp-slabs' }, [panel]));
        app.renderInlineSmartSlabDropdown?.();
        // A rate card or a slab rate changed in the panel: show the new rate here too.
        panel.addEventListener('click', () => setTimeout(() => { digits = String(inputEl.value || '').replace(/\D/g, ''); fresh = true; paint(); }, 60));
        panel.addEventListener('input', () => setTimeout(paint, 0));
    }

    const keys = el('div', { class: 'ap-keys dp-keys' }, ['1', '2', '3', '4', '5', '6', '7', '8', '9', '00', '0', '⌫'].map((k) => fastBtn(el('button', {
        type: 'button', class: `ap-key${k === '⌫' ? ' is-back' : ''}`, text: k, 'aria-label': k === '⌫' ? 'Delete one digit' : k
    }), () => press(k))));
    const totalEl = el('strong', { class: 'dp-total' });
    const doneBtn = el('button', { type: 'button', class: 'dp-done', text: 'Done', onclick: () => sheet.close() });
    const foot = el('div', { class: `dp-foot${spec.advance ? ' is-advance' : ''}` }, [
        el('div', { class: 'dp-total-box' }, [el('small', { text: spec.advance ? 'Balance after advance' : 'Bill total now' }), totalEl]),
        doneBtn
    ]);
    sheet.body.replaceChildren(...parts, keys, foot);
    paintIcons();

    function paintNum() {
        numEl.textContent = digits === '' ? '0' : Number(digits).toLocaleString('en-IN');
        numEl.classList.toggle('is-empty', digits === '');
        if (wordsEl) wordsEl.textContent = moneyWords(digits);
        rods?.paint(digits);
        if (spec.advance) doneBtn.textContent = Number(digits || 0) > 0 ? `Add ${inr(Number(digits))} advance` : 'Done';
    }
    function paint() {
        paintNum();
        if (spec.advance) {
            const r = app.lastResult || {};
            const typed = Number(digits || 0);
            totalEl.textContent = inr(Math.max(0, (Number(r.grandTotal) || 0) - typed));
            doneBtn.textContent = typed > 0 ? `Add ${inr(typed)} advance` : 'Done';
            const mode = paidByEl?.value || 'cash';
            modeBtns.forEach((b) => b.classList.toggle('is-on', b.dataset.mode === mode));
        } else totalEl.textContent = inr(app.lastResult?.grandTotal);
        if (allBtn) {
            const card = hammerFeetFor(app.rates, {}); const ft = Number(digits || 0);
            allBtn.disabled = !(ft > 0) || ft === card;
            allBtn.textContent = allBtn.disabled ? `Every new bill gets ${card} ft` : `Use ${ft} ft for every new bill`;
        }
        if (spec.casing) {
            const ft = Number(digits || 0);
            pipeBtns.forEach((b, i) => b.classList.toggle('is-on', ft === (i + 1) * spec.pipeFt));
            const deep = Number(document.getElementById('totalDepth')?.value) || 0;
            deepEl.hidden = !(deep > 0 && ft > deep);
            deepEl.textContent = `More than the depth (${deep.toLocaleString('en-IN')} ft). Is it right?`;
            const line = document.querySelector(`.nb-stock-line[data-casing="${{ 5: 'pvc5', 7: 'casing1', 10: 'casing2' }[spec.casing]}"]`);
            if (stockEl) {
                stockEl.hidden = !line || line.hidden || !line.textContent;
                stockEl.textContent = line?.textContent || '';
                stockEl.className = `dp-stock ${line ? [...line.classList].filter((c) => c.startsWith('is-')).join(' ') : ''}`;
            }
        }
    }
    paint();
    return sheet;
}

/** Finger tap on a bill number opens its keypad box; the casing rate chips open it too. */
export function initDrillPad(app) {
    if (!app || document.body.dataset.drillPad) return;
    document.body.dataset.drillPad = '1';
    app.openDrillPad = (id) => openDrillPad(app, id);
    // A finger phone never gets the phone keyboard on these boxes (owner, 21 Dec 2026: "sometimes the
    // keyboard opens"): inputmode none, and any tap the quick check missed (a slow or wobbly tap) still
    // opens the keypad box. A computer keyboard types as before.
    const finger = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
    // no blue selection / caret on these boxes on a finger phone (the app moves focus to Depth after a customer)
    if (finger) document.documentElement.classList.add('dp-finger');
    for (const id of PAD_IDS) {
        const inp = document.getElementById(id);
        if (!inp) continue;
        if (finger) { inp.inputMode = 'none'; inp.setAttribute('virtualkeyboardpolicy', 'manual'); } // Chrome on Android listens only to the second one

        inp.addEventListener('click', () => {
            if (!finger || inp.disabled || inp.readOnly || app.isSavedBillReadOnly || document.querySelector('.dp-sheet')) return;
            inp.blur();
            openDrillPad(app, id);
        });
        // The whole soft green field is the number (23 Dec 2026), not only the digits in its middle.
        inp.closest('.nb-stepper-control')?.addEventListener('click', (e) => {
            if (e.target === inp || e.target.closest('button') || inp.disabled || inp.readOnly) return;
            if (finger) openDrillPad(app, id); else { inp.focus(); inp.select?.(); }
        });
        let start = null;
        inp.addEventListener('touchstart', (e) => { const t = e.touches[0]; start = t ? { x: t.clientX, y: t.clientY, at: Date.now() } : null; }, { passive: true });
        inp.addEventListener('touchend', (e) => {
            const t = e.changedTouches[0];
            const s = start;
            start = null;
            if (!s || !t || Math.abs(t.clientX - s.x) > 14 || Math.abs(t.clientY - s.y) > 14 || Date.now() - s.at > 900) return; // a scroll, not a tap
            if (inp.disabled || inp.readOnly || app.isSavedBillReadOnly) return;
            e.preventDefault(); // no phone keyboard: the keypad box instead
            inp.blur();
            openDrillPad(app, id);
        });
    }
    document.querySelectorAll('[data-pad-for]').forEach((b) => b.addEventListener('click', () => openDrillPad(app, b.dataset.padFor)));
    // "Change slab rates" under the slab lines (built later, so one listener on the page). Mouse users need it.
    document.addEventListener('click', (e) => { const b = e.target.closest?.('[data-pad-open]'); if (b) openDrillPad(app, b.dataset.padOpen); });

    // Each card box is as wide as its number, so "500 ft" and "₹90 /ft" sit in the middle (measured in fitOne).
    const boxes = ['totalDepth', 'baseDrillingRate', 'pvc5Length', 'pvc7Length', 'pvc10Length', 'oldBoreDepth'].map((id) => document.getElementById(id)).filter(Boolean);
    // Measured, not guessed: a phone's font can be wider than the test browser's (owner, 21 Dec 2026:
    // "numbers hide"). If the number still does not fit, "ft" / "/ft" goes first, then the font gets smaller.
    const ctx = document.createElement('canvas').getContext('2d');
    const fitOne = (b) => {
        const ctrl = b.parentElement;
        if (!ctrl || !ctx) return;
        b.style.removeProperty('font-size');
        ctrl.removeAttribute('data-long');
        const measure = () => {
            ctx.font = getComputedStyle(b).font;
            const w = Math.ceil(ctx.measureText(String(b.value || b.placeholder || '0')).width) + 3;
            b.style.setProperty('width', `${w}px`, 'important');
        };
        measure();
        if (!ctrl.offsetParent) return; // hidden card: checked again when it shows (next calculate)
        const over = () => ctrl.scrollWidth > ctrl.clientWidth + 1;
        if (over()) ctrl.setAttribute('data-long', '');
        for (let px = 16; over() && px >= 13; px -= 1) { b.style.setProperty('font-size', `${px}px`, 'important'); measure(); }
    };
    const fit = () => boxes.forEach((b) => { try { fitOne(b); } catch { /* look only */ } });
    boxes.forEach((b) => ['input', 'change', 'blur'].forEach((ev) => b.addEventListener(ev, () => setTimeout(fit, 0)))); // focus look differs: measure again after
    const orig = app.calculateAndRender?.bind(app);
    if (orig) app.calculateAndRender = (...args) => { const out = orig(...args); try { fit(); } catch { /* look only */ } return out; };
    fit();
    document.fonts?.ready?.then(fit);
    document.fonts?.addEventListener?.('loadingdone', fit); // Inter arrived after the first measure
    window.addEventListener('resize', fit);
}
