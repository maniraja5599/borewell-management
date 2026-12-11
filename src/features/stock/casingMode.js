// 7″ casing on a bill: "With pipe" (rate card's 7″ rate, pipe comes out of stock) or "Drilling only"
// (the casing hole is drilled but no pipe stays in the bore — e.g. pulled out of a dry bore — at the
// company's drilling-only rate, default ₹200/ft, named e.g. "Re-cutting charge"). The choice is on
// the 7″ casing card of the bill, and a saved bill can be switched from its pop-up ("Pipe pulled
// out?"): the bill opens for editing with the new rate, the user checks it and saves. Stock follows
// by itself (stockMath only counts pipe bills). Calculation: core/slabEngine.js (state.pvc7Mode).
import { stockSettings } from './stockMath.js';

export function initCasingMode(app) {
    const settings = () => stockSettings(app.brand);
    const short = () => app.getCasing1ShortName?.() || '7"';

    app.casing7DrillRate = () => settings().drillRate;
    /** The 7″ line's name on the bill, receipt, PDF and WhatsApp text. */
    app.casing7LineName = (res, pipeName) => (res?.pvc7Mode === 'drill'
        ? `${res.pvc7DrillName || settings().drillName} (${short()}, no pipe)`
        : pipeName);

    /** Switch the bill being edited. */
    app.setPvc7Mode = (mode) => {
        if (app.isSavedBillReadOnly) return false;
        const drill = mode === 'drill';
        const input = document.getElementById('pvc7RateInput');
        app.state.pvc7Mode = drill ? 'drill' : 'pipe';
        if (drill) {
            app.state.pvc7DrillRate = Number(app.state.pvc7DrillRate) > 0 ? app.state.pvc7DrillRate : settings().drillRate;
            app.state.pvc7DrillName = settings().drillName;
            if (input) input.value = app.state.pvc7DrillRate;
        } else {
            app.state.pvc7DrillRate = 0;
            delete app.state.pvc7DrillName;
            if (input) input.value = app.rates.pvc7Rate || 400;
        }
        app.calculateAndRender?.();
        sync();
        return true;
    };

    // ---- the switch on the 7″ casing card
    // The 7″ casing card: the 2×2 stepper grid's card since 30 Nov 2026 (.nb-stepper-card); the
    // switch sits under its − / + box. The older .simple-pvc-card layout still works.
    const card = document.getElementById('pvc7Length')?.closest('.nb-stepper-card, .simple-pvc-card');
    const seg = document.createElement('div');
    seg.className = 'spvc-mode';
    seg.setAttribute('role', 'radiogroup');
    seg.setAttribute('aria-label', '7 inch casing');
    const btn = (mode) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.dataset.mode = mode;
        b.setAttribute('role', 'radio');
        b.addEventListener('click', () => app.setPvc7Mode(mode));
        return b;
    };
    const pipeBtn = btn('pipe');
    const drillBtn = btn('drill');
    seg.append(pipeBtn, drillBtn);
    if (card) card.querySelector('.nb-stepper-control, .spvc-top')?.insertAdjacentElement('afterend', seg);

    function sync() {
        const drill = app.state?.pvc7Mode === 'drill';
        pipeBtn.textContent = 'With pipe';
        drillBtn.textContent = 'Drilling only';
        pipeBtn.title = `Pipe left in the bore (comes out of stock)`;
        drillBtn.title = `${settings().drillName}: no pipe, ₹${settings().drillRate}/ft`;
        for (const [b, on] of [[pipeBtn, !drill], [drillBtn, drill]]) {
            b.classList.toggle('is-on', on);
            b.setAttribute('aria-checked', String(on));
            b.disabled = Boolean(app.isSavedBillReadOnly);
        }
        card?.classList.toggle('is-drill', drill);
        const label = document.getElementById('labelPvc7Name');
        if (label) {
            // Remember the normal name (the app may rename it, e.g. from the casing settings).
            const drillText = `${short()} drilling only`;
            if (label.textContent !== drillText) label.dataset.pipeName = label.textContent;
            label.textContent = drill ? drillText : (label.dataset.pipeName || `${short()} Casing`);
        }
    }
    const origCalc = app.calculateAndRender?.bind(app);
    if (origCalc) app.calculateAndRender = (...args) => { const r = origCalc(...args); try { sync(); } catch { /* ignore */ } return r; };

    // The saved-bill "Pipe pulled out?" note was removed (owner, 11 Dec 2026): it showed on the
    // bill view. Drilling only stays on the bill form (Edit bill).
    sync();
}
