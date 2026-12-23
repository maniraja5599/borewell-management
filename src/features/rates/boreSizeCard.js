// Bore size on New Bill (owner, 23 Dec 2026): 4.75" brings its own rate card (core/boreSize.js) and
// shows 5" and 7" casing; any other size goes back to the card that was in use before.
// A saved bill keeps the prices it was made with: there the size is only a name.
import { DEPTH_SLABS_DEFINITION } from '../../config/constants.js';
import { STORAGE_KEYS } from '../../data/storage.js';
import { SMALL_DIA, firstSmallCard, isTenInch, ownsFiveInch, rateStep } from '../../core/boreSize.js';

export function initBoreSize(app) {
    const $ = (id) => document.getElementById(id);
    const byId = (id) => (id ? (app.rateProfiles || []).find((p) => p.id === id) : null);

    /** The company's 4.75" card; made on the first tap. null: it bills 4.75" with its own card already. */
    function smallCardOf() {
        const have = (app.rateProfiles || []).find((p) => p?.dia === SMALL_DIA);
        if (have) return have;
        const card = firstSmallCard({ rates: app.getDefaultRateProfile()?.rates, bills: app.history || [], sample: DEPTH_SLABS_DEFINITION });
        if (!card) return null;
        app.rateProfiles.push(card);
        app.saveToStorage(STORAGE_KEYS.rateProfiles, app.rateProfiles);
        return card;
    }

    /** New bill only: the rate card follows the bore size. An agent's own card stays. */
    app.syncCardToSize = () => {
        if (app.loadedHistoryBillId || app.state?.agentBooking?.prevProfileId) return;
        const active = app.getActiveRateProfile();
        const small = app.state?.boreDia === SMALL_DIA;
        if (small && active?.dia !== SMALL_DIA) {
            const card = smallCardOf();
            if (!card) return;
            app.state.sizePrevProfileId = active?.id || null;
            app.applyRateProfileToBill(card.id, false);
        } else if (!small && active?.dia) {
            const prev = byId(app.state.sizePrevProfileId);
            const back = prev && !prev.dia ? prev : (app.rateProfiles || []).find((p) => p.isDefault && !p.dia) || (app.rateProfiles || []).find((p) => !p.dia);
            if (back) app.applyRateProfileToBill(back.id, false);
        }
    };

    app.setBoreSize = (dia) => {
        app.state.boreDia = dia;
        document.querySelectorAll('#boreDiaPills .dia-pill').forEach((p) => p.classList.toggle('active', p.dataset.dia === dia));
        app.syncCardToSize();
        app.calculateAndRender();
    };

    function paint() {
        const small = app.state?.boreDia === SMALL_DIA;
        const c1 = app.getCasing1Name();
        const c2 = app.getCasing2Name();
        const ft = (id) => Number($(id)?.value) > 0;
        const five = $('pvc5Card');
        if (five) five.hidden = !(ft('pvc5Length') || (small && !ownsFiveInch(c1, c2)));
        // A small bore takes no 10" pipe. A box with feet in it is never hidden.
        const ten = $('pvc10Length')?.closest('.nb-stepper-card');
        if (ten) ten.hidden = small && isTenInch(c2) && !ft('pvc10Length');
        const tag = $('hintPvc5Rate');
        if (tag) tag.textContent = `₹${$('pvc5RateInput')?.value || 300}`;
        const note = $('diaRateNote');
        if (note) {
            note.hidden = !(small && !app.loadedHistoryBillId && app.getActiveRateProfile()?.dia === SMALL_DIA);
            note.textContent = note.hidden ? '' : 'Your 4.75" rates are filled in.';
        }
        const st = rateStep(app.state?.boreDia);
        document.querySelectorAll('.step-btn[data-target="baseDrillingRate"]').forEach((b) => { b.title = `${b.classList.contains('plus') ? '+' : '−'} ₹${st}`; });
    }
    const orig = app.calculateAndRender.bind(app);
    app.calculateAndRender = (...a) => { const out = orig(...a); try { paint(); } catch (e) { console.warn('[boreSize]', e); } return out; };
    // A draft with 4.75" chosen before this card existed (or on an older version) takes it when the app opens,
    // but only while no feet are typed: a bill half done keeps its rate.
    const s = app.state || {};
    const typed = [s.totalDepth, s.oldBoreDepth, s.pvc5Length, s.pvc7Length, s.pvc10Length].some((v) => Number(v) > 0) || (Array.isArray(s.bores) && s.bores.length);
    if (s.boreDia === SMALL_DIA && !typed) app.syncCardToSize();
    paint();
}
