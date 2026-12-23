// "Make your first bill" checklist on the New Bill screen.
// Many new sign-ups never made a bill (admin console, Nov 2026), so until the first bill is
// saved, the New Bill screen shows the few steps that get there, each one tappable:
//   business name -> check your rates -> add a customer -> save the first bill.
// It goes away for good after the first bill (or "Hide").
// While it shows, the bill form itself guides too: the next thing to fill pulses, with a numbered
// tip above it (① customer → ② village / site → ③ depth → ④ Preview → ⑤ Save) — billCoachStep()
// decides which. (Preview only appears once customer, site and depth are all there.)
import { storage } from '../../data/storage.js';
import { getRole } from '../../cloud/access.js';
import { isPlaceholderCompany, maybeAskProfile } from '../account/profilePrompt.js';
import { openSampleBill, showWelcome, shouldWelcome, WELCOME_KEY } from './sampleBill.js';

const HIDE_KEY = 'drillrig_first_bill_guide_hidden';
const RATES_SEEN_KEY = 'drillrig_first_bill_rates_seen';

const get = (k) => { try { return storage.getRaw(k); } catch { return null; } };
const set = (k) => { try { storage.setRaw(k, '1'); } catch { /* ignore */ } };

/** The checklist for this app state (pure: used by the card and the tests). */
export function guideSteps({ companyName, role, ratesSeen, customers, bills }) {
    const owner = !role || role === 'owner';
    const steps = [];
    if (owner) {
        steps.push({ id: 'name', title: 'Add your business name', sub: 'Printed at the top of every bill', done: !isPlaceholderCompany(companyName) });
        steps.push({ id: 'rates', title: 'Check your drilling rates', sub: 'Set your per-foot slabs and pipe rates', done: !!ratesSeen });
    }
    steps.push({ id: 'customer', title: 'Add a customer', sub: 'Name, mobile and village', done: customers > 0 });
    steps.push({ id: 'bill', title: 'Save your first bill', sub: 'Enter depth & pipes, then Save and send on WhatsApp', done: bills > 0 });
    return steps;
}

export function shouldShowGuide({ hidden, bills }) {
    return !hidden && bills === 0;
}

/** The next thing to do on the bill form (pure: used by the coach and the tests). */
export function billCoachStep({ custName, custLocation, totalDepth, previewOpen }) {
    if (!String(custName || '').trim()) return { n: 1, id: 'customer', text: 'Pick or add the customer' };
    if (!String(custLocation || '').trim()) return { n: 2, id: 'site', text: 'Type the village / site of this bore' };
    if (!(Number(totalDepth) > 0)) return { n: 3, id: 'depth', text: 'Enter the drilling depth (and pipe feet)' };
    if (!previewOpen) return { n: 4, id: 'preview', text: 'Tap Preview to check the bill' };
    return { n: 5, id: 'save', text: 'Tap Save, then send it on WhatsApp' };
}
const COACH_TARGET = {
    customer: () => document.querySelector('#wizStepPanel1 .wiz-search-input-wrap') || document.getElementById('quickCustSearchInput'),
    site: () => document.getElementById('serviceSiteInputWrap') || document.getElementById('custLocation'),
    // The Total Depth tile (the old .drilling-depth-row went with the New Bill redesign; the tip
    // then landed INSIDE the − / + stepper and squeezed it, 7 Dec 2026).
    depth: () => document.getElementById('totalDepth')?.closest('.nb-stepper-card, .drilling-depth-row') || document.getElementById('totalDepth'),
    preview: () => document.getElementById('openBillPreviewBtn'),
    save: () => document.getElementById('saveBillHistoryBtn')
};

function el(tag, attrs = {}, children = []) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
        if (v === undefined || v === null || v === false) continue;
        if (k === 'text') node.textContent = v;
        else if (k === 'class') node.className = v;
        else node.setAttribute(k, v === true ? '' : v);
    }
    for (const c of [].concat(children)) if (c) node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    return node;
}

export function initFirstBillGuide(app) {
    if (!app || typeof document === 'undefined') return;
    const panel = document.getElementById('wizStepPanel1');
    if (!panel) return;

    let card = null;
    let timer = null;

    const state = () => ({
        companyName: app.brand?.companyName,
        role: getRole?.() || null,
        ratesSeen: get(RATES_SEEN_KEY),
        customers: (app.customers || []).length,
        bills: (app.history || []).length
    });

    const act = (id) => {
        if (id === 'name') {
            // The welcome popup when it can open; otherwise Settings > Company profile.
            Promise.resolve(maybeAskProfile(app, { force: true })).catch(() => false).then((shown) => {
                if (shown) return;
                app.switchTab('tab-brand');
                app.switchSettingsView?.('set-view-company');
                setTimeout(() => app.openCompanyPart?.('name'), 300);
            });
        } else if (id === 'rates') {
            set(RATES_SEEN_KEY);
            app.switchTab('tab-rates');
        } else if (id === 'customer') {
            document.getElementById('headerAddCustPopupBtn')?.click();
        } else if (id === 'bill') {
            const step = billCoachStep(coachState());
            const target = COACH_TARGET[step.id]?.();
            target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            if (step.id === 'customer') document.getElementById('quickCustSearchInput')?.focus();
            if (step.id === 'site') setTimeout(() => document.getElementById('custLocation')?.focus(), 350);
            if (step.id === 'depth') setTimeout(() => document.getElementById('totalDepth')?.focus(), 350);
        }
    };

    // ---- the coach on the bill form
    const coachState = () => ({
        custName: app.state?.custName || document.getElementById('custName')?.value,
        custLocation: app.state?.custLocation || document.getElementById('custLocation')?.value,
        totalDepth: app.state?.totalDepth,
        previewOpen: !!app.isBillPreviewOpen
    });
    let coachTip = null;
    let coachOn = null;
    let coachN = 0; // the step the tip is about
    const clearCoach = () => {
        coachTip?.remove();
        coachTip = null;
        coachOn?.classList.remove('fbg-coach');
        coachOn = null;
    };
    // "Sample rate" line under Base Drilling Rate (Dec 2026): a new user's first bill used ₹90/ft
    // and ₹2,000 bata they never typed. Shown until they open their rates, change the rate,
    // or save a bill; one tap opens the rate keypad box with the slab rates.
    let rateHint = null;
    const syncRateHint = () => {
        const s = state();
        const want = !!card && !s.ratesSeen && shouldShowGuide({ hidden: get(HIDE_KEY), bills: s.bills });
        const rateCard = document.getElementById('baseDrillingRate')?.closest('.nb-stepper-card');
        if (!want || !rateCard) { rateHint?.remove(); rateHint = null; return; }
        if (rateHint && rateCard.contains(rateHint)) return;
        rateHint = el('button', { type: 'button', class: 'fbg-rate-hint', text: 'Sample rate · tap to set yours' });
        rateHint.addEventListener('click', () => {
            set(RATES_SEEN_KEY);
            if (app.openDrillPad) app.openDrillPad('baseDrillingRate'); // rate keypad box with the slab rates (21 Dec 2026)
            else document.getElementById('smartSlabDropdownBtn')?.click();
            syncRateHint();
        });
        rateCard.appendChild(rateHint);
    };
    document.getElementById('baseDrillingRate')?.addEventListener('input', () => { set(RATES_SEEN_KEY); syncRateHint(); });
    document.getElementById('smartSlabDropdownBtn')?.addEventListener('click', () => { set(RATES_SEEN_KEY); setTimeout(syncRateHint, 0); });

    const coach = () => {
        syncRateHint();
        const s = state();
        const onBill = document.getElementById('tab-bill')?.classList.contains('active');
        if (!card || !onBill || !shouldShowGuide({ hidden: get(HIDE_KEY), bills: s.bills })) { clearCoach(); return; }
        // Not while typing: the tip above a box vanished on the first digit and the page jumped (8 Dec 2026).
        // It moves on when the keyboard closes (focusout below).
        const typing = document.activeElement?.matches?.('#tab-bill input, #tab-bill textarea');
        // A customer is picked, not typed, so that tip always moves on (it stayed on "Pick or add the
        // customer" when the cursor was still in the search box, 24 Dec 2026).
        if (typing && coachTip && coachN !== 1) return;
        const step = billCoachStep(coachState());
        const target = COACH_TARGET[step.id]?.();
        if (!target || target.offsetParent === null) { clearCoach(); return; }
        if (coachOn === target && coachTip?.dataset.step === String(step.n)) return;
        clearCoach();
        coachOn = target;
        coachN = step.n;
        target.classList.add('fbg-coach');
        coachTip = el('div', { class: 'fbg-tip', role: 'status', 'data-step': String(step.n) }, [
            // An arrow, not the number: steps that fill themselves (site from the village) were skipped,
            // so new users saw 1, 3, 5 next to the checklist's own 1, 2, 3, 4 (Dec 2026).
            el('span', { class: 'fbg-tip-n', 'aria-hidden': 'true', text: '→' }),
            el('span', { text: step.text })
        ]);
        // Above the whole row (the customer search shares its row with "Add Customer": a tip inside it
        // squeezed the search box).
        const anchor = target.closest('.wiz-search-add-row, .nb-simple-grid, .drilling-depth-row, .proceed-preview-bar, .pre-save-confirm-box') || target;
        anchor.insertAdjacentElement('beforebegin', coachTip);
        const nextLine = card?.querySelector('.fbg-step.is-next small');
        if (nextLine && steps().find((x) => !x.done)?.id === 'bill') nextLine.textContent = `Next: ${step.text.charAt(0).toLowerCase()}${step.text.slice(1)}`;
    };
    const steps = () => guideSteps(state());

    // B. the two welcome screens, once per phone, when nothing else is open on New Bill.
    const welcome = (s) => {
        const onBill = document.getElementById('tab-bill')?.classList.contains('active');
        const busy = !onBill || !!window.__drillrigSetupBusy || !!document.querySelector('#appSplashScreen:not(.fade-out)') || document.documentElement.classList.contains('signin-gate-open')
            || [...document.querySelectorAll('.sw-overlay, .signin-gate, [role="dialog"][aria-modal="true"]')]
                .some((d) => d.getClientRects().length > 0 && getComputedStyle(d).visibility !== 'hidden'); // only popups actually on screen
        if (shouldWelcome({ done: get(WELCOME_KEY), bills: s.bills, placeholderName: (!s.role || s.role === 'owner') && isPlaceholderCompany(s.companyName), busy })) {
            showWelcome(app);
        }
    };

    const remove = () => {
        if (timer) { clearInterval(timer); timer = null; }
        clearCoach();
        card?.remove();
        card = null;
        syncRateHint();
    };

    const render = () => {
        const s = state();
        if (!shouldShowGuide({ hidden: get(HIDE_KEY), bills: s.bills })) {
            if (card && s.bills > 0) app.showToast?.('🎉 First bill saved! Send it to the customer on WhatsApp.');
            remove();
            return;
        }
        const steps = guideSteps(s);
        const done = steps.filter((x) => x.done).length;
        const next = steps.find((x) => !x.done);

        const list = el('ol', { class: 'fbg-steps' }, steps.map((st, i) => {
            const row = el('li', { class: `fbg-step${st.done ? ' is-done' : ''}${st === next ? ' is-next' : ''}` }, [
                el('span', { class: 'fbg-dot', 'aria-hidden': 'true', // The next step gets an arrow, like the tips: its own "1" sat right above the
                // form's "1 Select or add customer" (two 1s on one screen, Dec 2026).
                text: st.done ? '✓' : st === next ? '→' : String(i + 1) }),
                el('span', { class: 'fbg-text' }, [el('strong', { text: st.title }), el('small', { text: st.sub })]),
                st.done ? null : el('span', { class: 'fbg-go', 'aria-hidden': 'true', text: '›' })
            ]);
            if (!st.done) {
                row.setAttribute('role', 'button');
                row.setAttribute('tabindex', '0');
                row.setAttribute('aria-label', `${st.title}: ${st.sub}`);
                row.addEventListener('click', () => act(st.id));
                row.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); act(st.id); } });
            }
            return row;
        }));
        // A. one tap: what the customer gets (a sample with these rates; nothing saved)
        const sample = el('button', { type: 'button', class: 'fbg-sample', 'aria-label': 'See a sample bill' }, [
            el('span', { class: 'fbg-sample-ic', 'aria-hidden': 'true', text: '🧾' }),
            el('span', { class: 'fbg-text' }, [el('strong', { text: 'See a sample bill' }), el('small', { text: 'What your customer gets on WhatsApp · 1 tap' })]),
            el('span', { class: 'fbg-sample-go', 'aria-hidden': 'true', text: 'Show' })
        ]);
        sample.addEventListener('click', () => openSampleBill(app));
        // (The "Final Bill or Quotation?" question that sat here went, Dec 2026: the toggle at the top
        // of New Bill already asks it, so new users saw it twice.)
        const hide = el('button', { type: 'button', class: 'fbg-hide', text: 'Hide' });
        hide.addEventListener('click', () => { set(HIDE_KEY); remove(); });

        const fresh = el('section', { class: 'ui-card fbg-card', id: 'firstBillGuide', 'aria-label': 'Make your first bill' }, [
            el('div', { class: 'fbg-head' }, [
                el('div', {}, [
                    el('h3', { class: 'fbg-title', text: 'Make your first bill' }),
                    el('p', { class: 'fbg-sub', text: `${done} of ${steps.length} done · takes about 2 minutes` })
                ]),
                hide
            ]),
            el('div', { class: 'fbg-bar', 'aria-hidden': 'true' }, [el('span', { style: `width:${Math.round((done / steps.length) * 100)}%` })]),
            sample,
            list
        ].filter(Boolean));
        if (card) card.replaceWith(fresh); else panel.prepend(fresh);
        card = fresh;
        if (coachTip) coachTip.dataset.step = ''; // card redrawn: write the "Next:" line again
        coach();
        welcome(s);
        // Customers and bills can also arrive from the cloud or a popup: re-check while shown.
        if (!timer) timer = setInterval(render, 4000);
    };

    // Re-check after the things that change a step.
    const wrap = (name, after) => {
        const orig = app[name];
        if (typeof orig !== 'function') return;
        app[name] = function wrapped(...args) {
            const out = orig.apply(this, args);
            try { after(args); } catch { /* ignore */ }
            Promise.resolve(out).finally(() => setTimeout(render, 50));
            return out;
        };
    };
    wrap('switchTab', ([tabId]) => { if (tabId === 'tab-rates') set(RATES_SEEN_KEY); });
    wrap('saveCurrentBillToHistory', () => {});
    wrap('upsertCustomerRecord', () => {});
    // The form changes with every key: move the coach along (cheap; no redraw of the card).
    const origCalc = app.calculateAndRender;
    if (typeof origCalc === 'function') {
        app.calculateAndRender = function coached(...args) {
            const out = origCalc.apply(this, args);
            try { coach(); } catch { /* ignore */ }
            return out;
        };
    }
    // The preview popup shows a moment after calculateAndRender (billPreviewPopup.js): it calls this
    // when it opens or closes, so step 5 "Tap Save" appears at once.
    app.refreshFirstBillCoach = () => { try { coach(); } catch { /* ignore */ } };
    document.addEventListener('focusout', () => setTimeout(() => {
        if (!document.activeElement?.matches?.('#tab-bill input, #tab-bill textarea')) { try { coach(); } catch { /* ignore */ } }
    }, 200));
    document.querySelectorAll('.b-nav-item[data-tab="tab-rates"]').forEach((b) => b.addEventListener('click', () => set(RATES_SEEN_KEY)));
    document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });

    render();
}
