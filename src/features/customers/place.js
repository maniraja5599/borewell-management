// Customer state, district, full address and GSTIN (owner, 21 Dec 2026, canvas "DrillRig – GST bill").
//  - State and District: type 2-3 letters, pick; the district list comes from the state. No pincode
//    lookup, no GPS, no Country (India only). Works without internet.
//  - GSTIN: checked on the phone only (format, check letter, state from the first 2 digits). No
//    paid lookup: name and address are never fetched.
// Pure helpers here; the form is in placeForm.js.
import { INDIA_STATES, OLD_GST_CODES } from '../../data/indiaPlaces.js';

const clean = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();
const low = (v) => clean(v).toLowerCase();

/** Rank of a name for what was typed: 0 starts with it, 1 a word starts with it, 2 inside, -1 no. */
function rankOf(name, q) {
    const n = low(name);
    const at = n.indexOf(q);
    if (at < 0) return -1;
    if (at === 0) return 0;
    return /[\s(.-]/.test(n[at - 1]) ? 1 : 2;
}

function search(names, typed, limit) {
    const q = low(typed);
    if (!q) return [];
    return names.map((name) => ({ name, r: rankOf(name, q) }))
        // inside a word only from 4 letters: "nam" → Namakkal, not Tiruvannamalai; "and" is not a word to match
        .filter((x) => (x.r === 0 || (x.r === 1 && q !== 'and') || (x.r === 2 && q.length >= 4)))
        .sort((a, b) => a.r - b.r || a.name.localeCompare(b.name))
        .slice(0, limit).map((x) => x.name);
}

export const STATE_NAMES = INDIA_STATES.map(([name]) => name);

/** The state's own name as listed ("tamil nadu" → "Tamil Nadu"), or '' when it is not a state. */
export function stateName(v) {
    const q = low(v);
    if (!q) return '';
    return STATE_NAMES.find((n) => n.toLowerCase() === q) || '';
}

/** GST code of a state ("Tamil Nadu" → "33"), '' if unknown. */
export function gstCodeOf(state) {
    const n = stateName(state);
    return n ? INDIA_STATES.find(([name]) => name === n)[1] : '';
}

/** State of a GST code ("33" → "Tamil Nadu"), '' if unknown. */
export function stateOfGstCode(code) {
    const c = String(code || '').padStart(2, '0').slice(0, 2);
    const row = INDIA_STATES.find(([, k]) => k === c);
    return row ? row[0] : (OLD_GST_CODES[c] || '');
}

/** States for what was typed: names first, then a typed GST code ("33"). */
export function searchStates(typed, limit = 5) {
    const q = clean(typed);
    if (/^\d{1,2}$/.test(q)) { const s = stateOfGstCode(q.padStart(2, '0')); return s ? [s] : []; }
    return search(STATE_NAMES, q, limit);
}

/** Districts of a state ('' or unknown state: none). */
export function districtsOf(state) {
    const n = stateName(state);
    return n ? INDIA_STATES.find(([name]) => name === n)[2] : [];
}

/** Districts of the state for what was typed. */
export function searchDistricts(state, typed, limit = 5) {
    return search(districtsOf(state), typed, limit);
}

/** The district's own spelling from the list when it is one, else the typed text (a new district still saves). */
export function districtName(state, v) {
    const q = low(v);
    if (!q) return '';
    return districtsOf(state).find((d) => d.toLowerCase() === q) || clean(v);
}

// ---------- GSTIN ----------

const GST_CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const GSTIN_RE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

/** The GSTIN's last letter, worked out from its first 14 (the GST network's check letter). */
export function gstinCheckChar(first14) {
    let sum = 0;
    for (let i = 0; i < 14; i++) {
        const v = GST_CHARS.indexOf(first14[i]);
        if (v < 0) return '';
        const p = v * (i % 2 === 0 ? 1 : 2);
        sum += Math.floor(p / 36) + (p % 36);
    }
    return GST_CHARS[(36 - (sum % 36)) % 36];
}

/** Upper case, no spaces or dashes. */
export function normalizeGstin(v) {
    return String(v ?? '').toUpperCase().replace(/[^0-9A-Z]/g, '');
}

/**
 * Check a GSTIN on the phone. Never blocks saving: a wrong one only gets a hint.
 * → { value, empty, ok, msg, stateName, stateCode }
 */
export function checkGstin(raw) {
    const value = normalizeGstin(raw);
    if (!value) return { value, empty: true, ok: false, msg: '', stateName: '', stateCode: '' };
    const stateCode = value.slice(0, 2);
    const st = /^\d\d$/.test(stateCode) ? stateOfGstCode(stateCode) : '';
    const out = { value, empty: false, ok: false, stateName: st, stateCode: st ? stateCode : '' };
    if (value.length !== 15) return { ...out, msg: `GSTIN has 15 letters · you typed ${value.length}. Example: 33ABCDE1234F1Z7` };
    if (!st) return { ...out, msg: 'The first 2 numbers are the state code (33 = Tamil Nadu). Please check them.' };
    if (!GSTIN_RE.test(value)) return { ...out, msg: 'This does not look like a GSTIN. Example: 33ABCDE1234F1Z7' };
    if (gstinCheckChar(value.slice(0, 14)) !== value[14]) return { ...out, msg: 'One letter looks wrong. Please check the GSTIN again.' };
    return { ...out, ok: true, msg: `Looks right · ${st} (${stateCode})` };
}

// ---------- On the bill ----------

/** "Namakkal, Tamil Nadu" (either may be empty). */
export function placeLine(district, state) {
    return [clean(district), clean(state)].filter(Boolean).join(', ');
}

/**
 * Site line on the bill: "Pallipalayam, Namakkal Dt, Tamil Nadu". A district equal to the place is not repeated.
 * keepWhole: the district and the state do not break across lines ("Tamil / Nadu") on the bill paper.
 */
export function siteText(place, district, state, { keepWhole = false } = {}) {
    const nb = (t) => (keepWhole ? t.replace(/ /g, '\u00a0') : t);
    const p = clean(place);
    const d = clean(district);
    const parts = [p];
    if (d && low(d) !== low(p)) parts.push(nb(`${d} Dt`));
    if (clean(state)) parts.push(nb(clean(state)));
    return parts.filter(Boolean).join(', ');
}

/** Full address on the bill, with the pincode after it. */
export function addressText(address, pincode) {
    return [clean(address), clean(pincode)].filter(Boolean).join(' · ');
}

/** The customer's place fields copied onto a saved bill (only the ones that are filled). */
export function billPlaceFields(cust) {
    const out = {};
    const addr = addressText(cust?.address, cust?.pincode);
    if (addr) out.custAddress = addr;
    if (clean(cust?.district)) out.custDistrict = clean(cust.district);
    if (clean(cust?.state)) out.custState = clean(cust.state);
    return out;
}

// ---------- Last state and district (next new customer starts with them) ----------

const LAST_KEY = 'drillrig_last_place';

export function loadLastPlace(store = globalThis.localStorage) {
    try {
        const v = JSON.parse(store?.getItem(LAST_KEY) || 'null');
        return v && stateName(v.state) ? { state: stateName(v.state), district: clean(v.district) } : null;
    } catch { return null; }
}

export function saveLastPlace(state, district, store = globalThis.localStorage) {
    const s = stateName(state);
    if (!s) return;
    try { store?.setItem(LAST_KEY, JSON.stringify({ state: s, district: clean(district) })); } catch { /* full or blocked: only a convenience */ }
}
