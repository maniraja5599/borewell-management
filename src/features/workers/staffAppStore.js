// "My work" for staff, the owner's side (owner, 25 Dec 2026, canvas boards 21 to 24; server: SQL 0061).
// Who has the app, what staff sent (details, "something is wrong"), and "I came today" waiting for a yes.
// Kept small: the 🔔 button reads it. An older server: nothing of this shows.
import { getAccess, getRole, can } from '../../cloud/access.js';
import { plainRpc } from '../../cloud/plainRpc.js';
import { STORAGE_KEYS, storage } from '../../data/storage.js';
import { isActive, markDay, upsertAll } from './attendanceMath.js';

const empty = () => ({ of: '', apps: new Map(), people: [], notes: [], marks: [], mine: false });
let state = empty();
let at = 0;
let running = null;
let missing = false;

const who = () => { const a = getAccess(); return a?.companyId && a.userId ? `${a.companyId}|${a.userId}` : ''; };
const ready = () => Boolean(state.of) && state.of === who();
export const company = () => getAccess()?.companyId;
const tell = () => { try { window.dispatchEvent(new CustomEvent('drillrig:staff-app-changed')); } catch { /* ignore */ } };

/** The server knows "My work" and answered on this phone. */
export const appReady = ready;
/** Only the owner gives the app. */
export const canGive = () => ready() && getRole() === 'owner';
export const appOf = (workerId) => (ready() ? state.apps.get(workerId) || null : null);
export const signedPeople = () => (ready() ? state.people : []);
/** This signed-in person (a manager, office staff) has a page of their own: Menu > My work. */
export const hasMyWork = () => ready() && state.mine;

const readWorkers = () => storage.getList(STORAGE_KEYS.workers) || [];
const readAttendance = () => storage.getList(STORAGE_KEYS.attendance) || [];
const workerById = (id) => readWorkers().find((w) => w?.id === id) || null;

/** Details and "something is wrong" that wait for the owner: [{ id, kind, data, last4, at, worker: record }]. */
export const staffNotes = () => (ready() && getRole() === 'owner' ? state.notes.map((n) => ({ ...n, worker: workerById(n.worker) })).filter((n) => n.worker) : []);

/** "I came today" that waits: [{ worker: record, day, status, at }], not the days somebody marked on this phone. */
export function waitingMarks() {
    if (!ready() || !state.marks.length || !can('workers')) return [];
    const marked = new Set(readAttendance().filter((a) => a && !a.deleted && a.status && a.status !== 'none').map((a) => `${a.workerId}|${a.date}`));
    const by = new Map(readWorkers().map((w) => [w?.id, w]));
    return state.marks.filter((m) => !marked.has(`${m.worker}|${m.day}`) && isActive(by.get(m.worker))).map((m) => ({ ...m, worker: by.get(m.worker) }));
}
/** For the number on 🔔: one for each thing sent, one for all "I came" together. */
export const staffWaiting = () => [...staffNotes().map((n) => `staff|${n.id}`), ...(waitingMarks().length ? [`came|${waitingMarks().map((m) => m.day).sort().pop()}`] : [])];

/** Load when older than `maxAge` ms. Quiet: no signal keeps what is there. */
export async function refreshStaffApp(maxAge = 0) {
    const me = who();
    if (!me || missing || (typeof navigator !== 'undefined' && navigator.onLine === false)) return;
    if (running) { await running; return; }
    if (state.of === me && maxAge && Date.now() - at < maxAge) return;
    at = Date.now();
    running = (async () => {
        try {
            const owner = getRole() === 'owner';
            const [m, a] = await Promise.all([plainRpc('drillrig_staff_marks', { p_company: company() }), owner ? plainRpc('drillrig_staff_apps', { p_company: company() }) : null]);
            if (who() !== me) return;
            state = { of: me, marks: m?.marks || [], mine: m?.mine === true, apps: new Map((a?.apps || []).map((x) => [x.worker, x])), people: a?.people || [], notes: a?.notes || [] };
            tell();
        } catch (e) { if (e.why === 'missing') missing = true; } finally { running = null; }
    })();
    await running;
}

const ask = (name, args) => plainRpc(name, { p_company: company(), ...args });
const put = (workerId, patch) => { state.apps.set(workerId, { worker: workerId, days: true, money: true, mark: false, family: 0, ...state.apps.get(workerId), ...patch }); tell(); };

/** A new link for one person: → the code. `sync` sends this phone's changes first when the person is not in the cloud yet. */
export async function newLink(workerId, { days, money, mark }, sync) {
    let res;
    for (let i = 0; ; i++) {
        try { res = await ask('drillrig_staff_link', { p_worker: workerId, p_days: days, p_money: money, p_mark: mark }); break; } catch (e) {
            if (i >= 5 || e.why !== 'said' || !/not in the cloud/.test(e.message)) throw e;
            await sync?.(); await new Promise((r) => setTimeout(r, 1200));
        }
    }
    put(workerId, { days, money, mark, sent: new Date().toISOString() });
    return res.code;
}
export async function setSees(workerId, { days, money, mark }) {
    await ask('drillrig_staff_set', { p_worker: workerId, p_days: days, p_money: money, p_open: true, p_mark: mark });
    put(workerId, { days, money, mark });
}
export async function takeBack(workerId) {
    await ask('drillrig_staff_set', { p_worker: workerId, p_days: null, p_money: null, p_open: false, p_mark: null });
    state.apps.delete(workerId); tell();
}
export async function stopFamily(workerId) { await ask('drillrig_staff_phone_off', { p_worker: workerId }); put(workerId, { family: 0 }); }
/** This staff person signs in already (userId), or not any more (null). */
export async function setSignedIn(workerId, userId, { days, money, mark }) {
    await ask('drillrig_staff_user', { p_worker: workerId, p_user: userId, p_days: days, p_money: money, p_mark: mark });
    if (userId) for (const x of state.apps.values()) if (x.user === userId) x.user = null;
    put(workerId, { user: userId, ...(userId ? { days, money, mark } : {}) });
}

export const noteNumber = async (id) => (await ask('drillrig_staff_note_id', { p_id: id })).number;
/** Yes or no to what somebody sent. → the last 4 digits of the Aadhaar number that was kept, or null. */
export async function answerNote(id, yes) {
    const res = await ask('drillrig_staff_note_done', { p_id: id, p_yes: yes });
    state.notes = state.notes.filter((n) => n.id !== id); tell();
    return res.last4 || null;
}

/** Yes: these days go into the attendance like any mark. No: they are told. Returns how many were answered. */
export async function answerMarks(app, list, yes, by) {
    const res = await ask('drillrig_staff_marks_done', { p_list: list.map((m) => ({ worker: m.worker.id, day: m.day, status: m.status })), p_yes: yes });
    const done = res.done || [];
    if (yes && done.length) {
        const recs = done.map((d) => { const w = workerById(d.worker); return w ? markDay(w, d.day, d.status, { by }).record : null; }).filter(Boolean);
        app.saveToStorage(STORAGE_KEYS.attendance, upsertAll(readAttendance(), recs));
        window.dispatchEvent(new CustomEvent('drillrig:attendance-changed'));
    }
    const key = (m) => `${m.worker?.id || m.worker}|${m.day}`;
    const gone = new Set(done.map(key));
    state.marks = state.marks.filter((m) => !gone.has(key(m)));
    tell();
    if (done.length < list.length) refreshStaffApp(); // somebody else answered, or it was changed: ask again
    return done.length;
}

export function initStaffAppStore() {
    const soon = () => { if (document.visibilityState === 'visible') refreshStaffApp(10 * 60e3); };
    setTimeout(soon, 4000);
    document.addEventListener('visibilitychange', soon);
    window.addEventListener('online', soon);
}
