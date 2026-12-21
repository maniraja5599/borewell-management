// Add / edit customer popup: State + District, "+ Add full address", "+ GST number" (owner, 21 Dec 2026,
// canvas "DrillRig – GST bill" boards 4-6). All optional; nothing here stops Save.
//  - State / District: type 2-3 letters, tap a suggestion. The district list comes from the state.
//  - A new customer starts with the last saved state and district ("Same as last customer · Change").
//  - GST number is checked on the phone (place.js checkGstin); a right one fills an empty state.
import {
    searchStates, searchDistricts, stateName, districtName, checkGstin, normalizeGstin,
    placeLine, loadLastPlace, saveLastPlace
} from './place.js';

const $ = (id) => document.getElementById(id);
const clean = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();

export function initPlaceForm(app) {
    const stateIn = $('crmCustState');
    const distIn = $('crmCustDistrict');
    const sugs = $('pfSugs');
    if (!stateIn || !distIn || !sugs) return;

    const summary = $('pfSummary');
    const grid = $('pfGrid');
    const addrBtn = $('pfAddAddrBtn');
    const addrBox = $('pfAddrBox');
    const addrIn = $('crmCustAddress');
    const pinIn = $('crmCustPincode');
    const gstBtn = $('pfAddGstBtn');
    const gstBox = $('pfGstBox');
    const gstIn = $('crmCustGst');
    const gstHint = $('pfGstHint');

    // ---------- State / District ----------
    let sugFor = null; // 'state' | 'district'
    const hideSugs = () => { sugs.hidden = true; sugs.replaceChildren(); sugFor = null; };
    const paintDistrictLock = () => {
        const ok = !!stateName(stateIn.value);
        distIn.placeholder = ok ? 'Type 2–3 letters' : 'Pick state first';
    };
    const showSummary = (on, sub = 'Same as last customer') => {
        const line = placeLine(distIn.value, stateIn.value);
        const show = on && !!line;
        summary.hidden = !show;
        grid.hidden = show;
        if (show) { $('pfSumText').textContent = line; $('pfSumSub').textContent = sub; hideSugs(); }
    };
    const pick = (kind, value) => {
        if (kind === 'state') {
            const changed = stateName(stateIn.value) !== value;
            stateIn.value = value;
            if (changed) distIn.value = '';
            paintDistrictLock();
            hideSugs();
            distIn.focus();
        } else {
            distIn.value = value;
            hideSugs();
            distIn.blur();
        }
    };
    const paintSugs = (kind) => {
        const typed = kind === 'state' ? stateIn.value : distIn.value;
        const list = kind === 'state' ? searchStates(typed) : searchDistricts(stateIn.value, typed);
        const exact = list.length === 1 && list[0].toLowerCase() === clean(typed).toLowerCase();
        if (!list.length || exact) { hideSugs(); return; }
        sugFor = kind;
        sugs.replaceChildren(...list.map((name) => {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'pf-sug';
            b.textContent = name;
            b.dataset.value = name;
            // keep the box focused while the finger is down, so the tap lands on the button
            b.addEventListener('pointerdown', (e) => e.preventDefault());
            b.addEventListener('click', () => pick(kind, name));
            return b;
        }));
        sugs.dataset.kind = kind;
        sugs.hidden = false;
    };
    stateIn.addEventListener('input', () => { paintSugs('state'); paintDistrictLock(); });
    distIn.addEventListener('input', () => paintSugs('district'));
    stateIn.addEventListener('focus', () => { if (clean(stateIn.value)) paintSugs('state'); });
    distIn.addEventListener('focus', () => { if (clean(distIn.value)) paintSugs('district'); });
    const enterPicks = (kind) => (e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        const first = sugFor === kind ? sugs.querySelector('.pf-sug') : null;
        if (first) first.click();
        else if (kind === 'state') distIn.focus();
        else distIn.blur();
    };
    stateIn.addEventListener('keydown', enterPicks('state'));
    distIn.addEventListener('keydown', enterPicks('district'));
    stateIn.addEventListener('blur', () => {
        const n = stateName(stateIn.value);
        if (n) stateIn.value = n;
        paintDistrictLock();
        setTimeout(() => { if (sugFor === 'state' && document.activeElement !== stateIn) hideSugs(); }, 150);
    });
    distIn.addEventListener('blur', () => {
        if (clean(distIn.value)) distIn.value = districtName(stateIn.value, distIn.value);
        setTimeout(() => { if (sugFor === 'district' && document.activeElement !== distIn) hideSugs(); }, 150);
    });
    $('pfChangeBtn')?.addEventListener('click', () => { showSummary(false); stateIn.focus(); stateIn.select?.(); });

    // ---------- Full address ----------
    const openBox = (btn, box, on) => { btn.hidden = on; box.hidden = !on; };
    addrBtn?.addEventListener('click', () => { openBox(addrBtn, addrBox, true); addrIn?.focus(); });
    $('pfAddrX')?.addEventListener('click', () => { addrIn.value = ''; pinIn.value = ''; openBox(addrBtn, addrBox, false); });
    pinIn?.addEventListener('input', () => { const d = pinIn.value.replace(/\D/g, '').slice(0, 6); if (pinIn.value !== d) pinIn.value = d; });

    // ---------- GST number ----------
    const paintGst = () => {
        const r = checkGstin(gstIn.value);
        gstHint.hidden = r.empty;
        gstHint.textContent = r.msg;
        gstHint.classList.toggle('is-ok', r.ok);
        gstIn.classList.toggle('pf-bad', !r.empty && !r.ok && r.value.length >= 15);
        gstIn.classList.toggle('pf-ok', r.ok);
        return r;
    };
    let gstTouched = false; // the box was opened or cleared: its value (even empty) is what to save
    gstBtn?.addEventListener('click', () => { gstTouched = true; openBox(gstBtn, gstBox, true); gstIn?.focus(); });
    $('pfGstX')?.addEventListener('click', () => { gstTouched = true; gstIn.value = ''; paintGst(); openBox(gstBtn, gstBox, false); });
    gstIn?.addEventListener('input', () => {
        const v = normalizeGstin(gstIn.value).slice(0, 15);
        if (gstIn.value !== v) gstIn.value = v;
        const r = paintGst();
        // A right GSTIN tells the state: fill it when the state is still empty.
        if (r.ok && !clean(stateIn.value)) { stateIn.value = r.stateName; paintDistrictLock(); showSummary(false); }
    });

    // ---------- Open: fill from the customer (edit) or from the last customer (new) ----------
    const fill = (cust) => {
        hideSugs();
        const last = cust ? null : loadLastPlace();
        stateIn.value = cust ? clean(cust.state) : (last?.state || '');
        distIn.value = cust ? clean(cust.district) : (last?.district || '');
        paintDistrictLock();
        showSummary(!!placeLine(distIn.value, stateIn.value), cust ? 'Saved for this customer' : 'Same as last customer');
        addrIn.value = cust ? clean(cust.address) : '';
        pinIn.value = cust ? clean(cust.pincode) : '';
        openBox(addrBtn, addrBox, !!(addrIn.value || pinIn.value));
        gstIn.value = cust ? normalizeGstin(cust.gstNumber) : '';
        paintGst();
        openBox(gstBtn, gstBox, !!gstIn.value);
        gstTouched = !!gstIn.value;
    };
    const origOpen = app.openCustomerPopupModal?.bind(app);
    if (origOpen) {
        app.openCustomerPopupModal = function (opts = {}) {
            fill(opts?.editCust || null);
            return origOpen(opts);
        };
    }

    /** Copy the form onto the saved customer. Returns true when something changed. */
    app.applyCustomerPlaceForm = function (rec) {
        if (!rec) return false;
        const st = stateName(stateIn.value) || clean(stateIn.value);
        const next = {
            state: st,
            district: clean(distIn.value) ? districtName(st, distIn.value) : '',
            address: clean(addrIn.value),
            pincode: clean(pinIn.value).replace(/\D/g, '').slice(0, 6),
            gstNumber: normalizeGstin(gstIn.value)
        };
        let changed = false;
        for (const [k, v] of Object.entries(next)) {
            const had = clean(rec[k]);
            if (k === 'gstNumber' && !gstTouched) continue; // box never opened: keep a GSTIN saved from a bill
            if (v && v !== had) { rec[k] = v; changed = true; } else if (!v && had) { delete rec[k]; changed = true; }
        }
        if (changed) rec.updatedAt = new Date().toISOString();
        if (stateName(st)) saveLastPlace(st, next.district);
        return changed;
    };
}
