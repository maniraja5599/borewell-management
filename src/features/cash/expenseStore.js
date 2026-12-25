// The expense names and pictures on this phone (rules: expenseNames.js, expenseArt.js). Shared by Expenses, Add
// expense and Expense names.
//   the company's own list    brand.expenseCategories: only the owner can save it
//   what staff typed          comes with their entries, so everyone on the rig sees it after the next sync
//   pictures from DrillRig    drillrig_expense_pics (SQL 0059): a name many businesses type gets a picture once,
//                             for everyone. Asked once a day; without it (or no signal) a name shows its first letter.
//                             `top` = the names most businesses use: a new business sees those first.
import { STORAGE_KEYS, storage } from '../../data/storage.js';
import { getSupabase } from '../../cloud/auth.js';
import { getAccess, isOwnerOrLocal, seesLikeOffice, visibleRigs, getCurrentRig, currentUser } from '../../cloud/access.js';
import { el } from '../../ui/sheet.js';
import { has3d, svg3d } from '../../ui/icons3d.js';
import { todayYmd } from '../workers/workersMath.js';
import { isAgent } from '../hire/hireStore.js';
import { LOCAL_HOLDER, saveName } from './cashMath.js';
import { AGENT_STARTERS, STARTERS, sameName } from './expenseArt.js';
import { nameList, usualNames } from './expenseNames.js';

export const readCash = () => storage.getList(STORAGE_KEYS.cash) || [];
export function saveCash(app, list) {
    if (app?.saveToStorage) return app.saveToStorage(STORAGE_KEYS.cash, list);
    storage.setList(STORAGE_KEYS.cash, list);
    return true;
}
export const cashChanged = () => window.dispatchEvent(new CustomEvent('drillrig:cash-changed'));
export const me = () => currentUser() || LOCAL_HOLDER;
/** Owner / office: tick hand-overs, see everyone's cash. */
export const isReceiver = () => isOwnerOrLocal() || seesLikeOffice();

/** Add or change one entry. */
export function upsertCash(app, entry) {
    const list = readCash();
    return saveCash(app, list.some((x) => x.id === entry.id) ? list.map((x) => (x.id === entry.id ? entry : x)) : [entry, ...list]);
}

// ---- Places: the rigs this person has; owner / office also "Office" (no rig). No cloud: one place.
export const OFFICE = 'office';
export const LOCAL = 'local';
export const rigIdOf = (p) => (p === OFFICE || p === LOCAL ? null : p);
export function expensePlaces() {
    const rigs = visibleRigs();
    const places = rigs.length ? [...rigs.map((r) => ({ key: r.id, label: r.name })), ...(isReceiver() ? [{ key: OFFICE, label: 'Office' }] : [])] : [{ key: LOCAL, label: '' }];
    const here = getCurrentRig()?.id;
    return { places, start: places.some((p) => p.key === here) ? here : places[0].key };
}

// ---- Pictures from DrillRig
const KEY = 'drillrig_expense_pics';
const DAY = 864e5;
const kept = () => { try { const v = JSON.parse(storage.getRaw(KEY) || 'null'); return v && typeof v === 'object' && v.pics && typeof v.pics === 'object' ? v : null; } catch { return null; } };
export const learned = () => kept()?.pics || {};
let asking = false;
export async function loadLearned() {
    const v = kept();
    if (asking || !getAccess()?.userId || (typeof navigator !== 'undefined' && navigator.onLine === false) || (v && Math.abs(Date.now() - v.at) < DAY)) return;
    asking = true;
    try {
        const sb = await getSupabase();
        const { data, error } = await sb.rpc('drillrig_expense_pics');
        // An older server has no such function: not asked again today.
        const pics = Object.fromEntries(Object.entries((error ? v?.pics : data?.pics) || {}).filter(([, ic]) => has3d(ic)));
        const top = (error ? v?.top : data?.top) || [];
        storage.setRaw(KEY, JSON.stringify({ at: Date.now(), pics, top }));
        if (JSON.stringify([pics, top]) !== JSON.stringify([v?.pics || {}, v?.top || []])) cashChanged();
    } catch { /* no signal: next time */ } finally { asking = false; }
}

// ---- Names
/** Every name this person sees, with its picture. */
export const readNames = (app) => nameList({ saved: app?.brand?.expenseCategories, entries: readCash(), learned: learned(), today: todayYmd(), meId: me().id });
export const starters = (app) => (isAgent(app) ? AGENT_STARTERS : usualNames(kept()?.top, STARTERS));

/**
 * A new name, or a change of one: { name } or { error }. The owner's goes into the company's list; a name made by staff
 * is ready to use and stays with their entry.
 */
export function keepName(app, name) {
    const names = readNames(app);
    // "Gas" typed again after the owner took Gas cylinder away: the same one comes back, not a second one.
    const back = name.key ? null : names.find((n) => n.off && (n.key === sameName(name.label)?.key || n.label.toLowerCase() === String(name.label).trim().toLowerCase()));
    const r = saveName(app?.brand?.expenseCategories, back ? { ...name, key: back.key } : name, names);
    if (r.error) return r;
    if (isOwnerOrLocal() && app?.brand) {
        app.brand.expenseCategories = r.list;
        if (!app.saveToStorage(STORAGE_KEYS.brand, app.brand)) return { error: 'Could not save. Try again.' };
    }
    const now = readNames(app).find((n) => n.key === r.key);
    const x = r.list.find((c) => c.key === r.key);
    return { name: now && !now.off ? now : { key: r.key, label: x.label, pic: x.ic || '', ic: x.ic || '', own: true } };
}

/** The picture of a name, or its first letter in a coloured box. */
export function namePic(n, size = 30, cls = 'ex-pic') {
    const s = el('span', { class: cls, 'aria-hidden': 'true' });
    if (n?.ic && has3d(n.ic)) s.innerHTML = svg3d(n.ic, size); // our own drawing, no typed text
    else { s.classList.add('is-letter'); s.textContent = [...String(n?.label || '?').trim()][0]?.toUpperCase() || '?'; s.style.width = s.style.height = `${size}px`; }
    return s;
}
