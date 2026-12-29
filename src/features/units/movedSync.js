// The totals that travel with someone or something that goes to another rig (cloud/moved.js says why).
//   movedStaff(was, w, rows)   the staff form gave them another rig: log, totals, today's attendance goes along
//   toolAway(tool, bills)      feet, bores, feet after the last service and size on the rigs before
//   movedTank(app, was, v)     a vehicle's tank goes along with about how full it is
//   freshStaff / freshTools    the lists with those totals right again, or null when nothing changed
//   initMoved(app)             keeps them right: after every save on this phone; on the owner's phone also after a
//                              download (the old rig's phone may send its last rows later) and when the app opens
import { STORAGE_KEYS, storage } from '../../data/storage.js';
import { can, getAccess, getRole, isViewer, seesRig } from '../../cloud/access.js';
import { isReloading } from '../../cloud/sync.js';
import { rigKey, withAway, wasOnRig } from '../../cloud/moved.js';
import { attId, awayStaff, byWorker, staffMoved } from '../workers/attendanceMath.js';
import { todayYmd } from '../workers/workersMath.js';
import { toolFeet } from '../tools/toolLife.js';
import { feetSinceService } from '../tools/toolCare.js';
import { toolUsage } from '../work/workMath.js';
import { billDay } from '../stock/stockMath.js';
import { billRigId } from '../team/rigFilter.js';
import { levelOf } from '../stock/dieselUI.js';

const read = (key) => storage.getList(STORAGE_KEYS[key]) || [];
const save = (app, key, list) => (app?.saveToStorage ? app.saveToStorage(STORAGE_KEYS[key], list) : (storage.setList(STORAGE_KEYS[key], list), true));

/** { worker, attendance }: attendance = the list with today's mark on the new rig, or null when nothing there changes. */
export function movedStaff(was, w, { attendance = [], cash = [], now = new Date(), sees = seesRig } = {}) {
    if (!was || rigKey(was.rigId) === rigKey(w.rigId)) return { worker: w, attendance: null };
    let worker = staffMoved(was, w, now);
    const id = attId(w.id, todayYmd(now));
    const mark = attendance.find((a) => a && a.id === id && !a.deleted && rigKey(a.rigId) !== rigKey(w.rigId));
    const list = mark ? attendance.map((a) => (a === mark ? { ...a, rigId: w.rigId || null, updatedAt: now.toISOString() } : a)) : null;
    worker = withAway(worker, awayStaff(worker, ...byWorker(list || attendance, cash)(w.id)), sees);
    return { worker, attendance: list };
}

/** [[rig, { ft, bores, since, mm, day }]] for the rigs a bit or hammer was on before, from the bills on this phone. */
export function toolAway(tool, bills, sees = seesRig) {
    const rigs = [...new Set((tool?.rigLog || []).map((m) => m.rigId))].filter((r) => r && r !== tool.rigId && sees(r));
    const bare = { ...tool, away: null, feetFix: [] }; // feet put right by hand stay on the tool itself
    return rigs.map((rig) => {
        const there = (bills || []).filter((b) => b && billRigId(b) === rig);
        const sameRig = (b, t) => wasOnRig(t, rig, billDay(b));
        const f = toolFeet([bare], there, { sameRig })[tool.id];
        const last = toolUsage(there)[tool.id]?.mm.at(-1);
        if (!f.bores && !last) return [rig, null];
        return [rig, { ft: f.feet, bores: f.bores, since: feetSinceService(bare, there, { sameRig }), ...(last ? { mm: last.mm, day: last.day } : {}) }];
    });
}

/** The vehicle after its move, its tank with about how full it was on that day (nothing when that is not known). */
export function movedTank(app, was, v, now = new Date()) {
    const lv = levelOf(app, was);
    if (lv.level === null || lv.state === 'none') return v;
    const at = now.toISOString();
    return { ...v, tankReads: [...(Array.isArray(v.tankReads) ? v.tankReads : []), { day: todayYmd(now), at, litres: lv.level, moved: true }].slice(-10) };
}

export function freshStaff(workers, attendance, cash, sees = seesRig) {
    const rig = new Map((workers || []).filter((w) => w?.id).map((w) => [w.id, rigKey(w.rigId)]));
    const rows = new Map(); // worker → their rows on other rigs (one walk through the lists)
    const add = (x, i) => {
        const here = x && !x.deleted ? rig.get(x.workerId) : undefined;
        if (here === undefined || here === rigKey(x.rigId) || !sees(x.rigId || null)) return;
        if (!rows.has(x.workerId)) rows.set(x.workerId, [[], []]);
        rows.get(x.workerId)[i].push(x);
    };
    for (const a of attendance || []) add(a, 0);
    for (const e of cash || []) if (e?.type === 'advance' || e?.type === 'wage') add(e, 1);
    const out = (workers || []).map((w) => (w?.id && (w.away || rows.has(w.id)) ? withAway(w, awayStaff(w, ...(rows.get(w.id) || [])), sees) : w));
    return out.some((w, i) => w !== workers[i]) ? out : null;
}

export function freshTools(tools, bills, sees = seesRig) {
    const out = (tools || []).map((t) => (t?.id && (t.away || t.rigLog?.length) ? withAway(t, toolAway(t, bills, sees), sees) : t));
    return out.some((t, i) => t !== tools[i]) ? out : null;
}

/** Everything right again on this phone. Only by a phone that has the rows and may save the record. */
export function refreshMoved(app) {
    const role = getRole();
    if (isViewer()) return; // sees the totals as they were saved
    if (!getAccess()?.rigs?.length || isReloading()) return;
    const office = role === 'office';
    if (can('workers') && (!office || can('expenses') || can('pnl'))) {
        const list = freshStaff(read('workers'), read('attendance'), read('cash'));
        if (list) save(app, 'workers', list);
    }
    if (can('stock') && (!office || can('bills') || can('reports') || can('pnl'))) {
        const list = freshTools(read('tools'), app?.history || []);
        if (list) save(app, 'tools', list);
    }
}

export function initMoved(app) {
    let timer = 0;
    const soon = (ms) => { clearTimeout(timer); timer = setTimeout(() => { try { refreshMoved(app); } catch (e) { console.warn('[moved]', e); } }, ms); };
    const keys = ['workers', 'attendance', 'cash', 'tools', 'history'].map((k) => STORAGE_KEYS[k]);
    window.addEventListener('drillrig:saved', (e) => { if (keys.includes(e.detail?.key)) soon(1500); });
    const owner = () => { if (getRole() === 'owner') soon(3000); };
    for (const n of ['workers', 'attendance', 'cash', 'tools']) window.addEventListener(`drillrig:${n}-changed`, owner);
    setTimeout(owner, 5000);
}
