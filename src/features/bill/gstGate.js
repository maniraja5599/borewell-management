// GST on a bill (owner, 21 Dec 2026, canvas "DrillRig – GST bill" boards 1–3):
//  - GST turns on only when the business has its own GSTIN (only GST-registered businesses may
//    charge GST). Without one, "Add your GSTIN first" opens; the GSTIN is saved by the same
//    popup as Menu › Company profile › GST number: one editor per value.
//  - Place of supply = the bore site's state (picked by itself from the customer's state). It can
//    be changed on the bill: same state → CGST + SGST, another state → IGST.
import { el, btn, openSheet } from '../../ui/sheet.js';
import { checkGstin, searchStates, gstCodeOf, stateOfGstCode, STATE_NAMES } from '../customers/place.js';

/** True when the business's own GSTIN is right (format + check letter). */
export const hasBusinessGstin = (app) => checkGstin(app?.brand?.gstNumber || '').ok;

/** "Add your GSTIN first" on a bill, or (edit) the GST number row of Company profile. onDone() runs after a save. */
export function openGstinSheet(app, onDone, { edit = false } = {}) {
    const sh = openSheet({ title: edit ? 'GST number' : 'Add your GSTIN first', sub: edit ? 'Prints on every GST bill' : 'Only GST-registered businesses can add GST to a bill', ic: 'percent' });
    const inp = el('input', { id: 'gstGateInput', class: 'tt-input', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', maxlength: '15', placeholder: 'e.g. 33ABCDE1234F1Z7', 'aria-describedby': 'gstGateHint' });
    inp.value = String(app.brand?.gstNumber || '').toUpperCase();
    const hint = el('small', { id: 'gstGateHint', class: 'gg-hint', 'aria-live': 'polite' });
    const saveBtn = btn(edit ? 'Save' : 'Save & turn GST on', { kind: 'pri', ic: 'check', cls: 'gg-save' });
    const paint = () => {
        const up = inp.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 15);
        if (inp.value !== up) inp.value = up;
        const r = checkGstin(up);
        hint.textContent = r.empty ? '' : r.msg;
        hint.className = `gg-hint${r.empty ? '' : r.ok ? ' is-ok' : ' is-bad'}`;
        saveBtn.disabled = !r.ok;
    };
    inp.addEventListener('input', paint);
    saveBtn.addEventListener('click', () => {
        const r = checkGstin(inp.value);
        if (!r.ok) return;
        app.saveCompany({ gstNumber: r.value });
        sh.close();
        onDone?.();
    });
    sh.body.append(
        el('div', { class: 'tt-field' }, [el('label', { for: 'gstGateInput', text: 'Your GSTIN' }), inp, hint]),
        el('p', { class: 'gg-note', text: edit ? 'Not registered for GST? Leave this empty: your bills stay normal bills.' : 'Saved once in Menu › Company profile. It prints on every GST bill. Not registered? Keep GST off: your bill stays a normal bill.' }),
        el('div', { class: 'gg-btns' }, [edit && app.brand?.gstNumber ? btn('Remove', { kind: 'danger', onclick: () => { app.saveCompany({ gstNumber: '' }); sh.close(); app.showToast?.('GST number removed'); } }) : btn('Not now', { onclick: () => sh.close() }), saveBtn])
    );
    paint();
    setTimeout(() => inp.focus(), 80);
    return sh;
}

/** Place of supply picker: "Bore site state" (automatic) or any state. */
export function openPlaceOfSupplySheet(app) {
    const sh = openSheet({ title: 'Place of supply', sub: 'Where the bore is. Your state → CGST + SGST · another state → IGST', ic: 'map-pin' });
    const autoCode = (() => {
        const c = gstCodeOf(app.findActiveBillCustomer?.()?.state);
        return c || checkGstin(app.brand?.gstNumber || '').stateCode;
    })();
    const pick = (code) => {
        app.state.posCode = code;
        app.isBillSavedAndReadyToShare = false;
        sh.close();
        app.calculateAndRender();
    };
    const cur = app.state?.posCode || '';
    const list = el('div', { class: 'gg-list', role: 'list' });
    const row = (label, code, sub = '') => el('button', { type: 'button', class: `gg-row${code === cur ? ' is-on' : ''}`, onclick: () => pick(code) },
        [el('span', { text: label }), sub ? el('small', { text: sub }) : null]);
    const search = el('input', { id: 'posSearch', class: 'tt-input', type: 'search', autocomplete: 'off', placeholder: 'Type 2–3 letters of the state', 'aria-label': 'Search state' });
    const paint = () => {
        const q = search.value.trim();
        const names = q ? searchStates(q, 8) : STATE_NAMES;
        list.replaceChildren(
            ...(q ? [] : [row(`Bore site state · ${stateOfGstCode(autoCode)} (${autoCode})`, '', 'Picked by itself from the customer')]),
            ...names.map((n) => row(`${n} (${gstCodeOf(n)})`, gstCodeOf(n)))
        );
    };
    search.addEventListener('input', paint);
    sh.body.append(search, list);
    paint();
    return sh;
}

/** Stops GST turning on without the business GSTIN (any way the switch is flipped). */
export function initGstGate(app) {
    if (typeof document === 'undefined' || !app) return;
    document.addEventListener('change', (e) => {
        const t = e.target;
        if (t?.id !== 'gstEnabledToggle' || !t.checked || hasBusinessGstin(app)) return;
        e.stopImmediatePropagation();
        t.checked = false;
        openGstinSheet(app, () => {
            t.checked = true;
            t.dispatchEvent(new Event('change', { bubbles: true }));
            app.paintBeforeSave?.();
        });
    }, true);
}
