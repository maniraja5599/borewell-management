// One big business for the tenrigs-*.e2e.mjs suites: 12 rigs, 48 staff, 12 managers, a lorry, a
// compressor and a support lorry on each rig, 2 bits and a hammer on each, 96 bills. (owner, 23 Dec 2026:
// "10 or more rig unit irunthalum correct ah manage panikura mari pathuko")
export const NAMES = ['Rig 1', 'Rig 2', 'TN 45 AB 1234', 'TN 34 BC 5678 Ashok Leyland', 'Rig 5', 'Rig 6', 'KA 01 MN 9087', 'Rig 8', 'Rig 9', 'Rig 10', 'TN 28 CD 4455', 'Rig 12'];
export const rid = (i) => `00000000-0000-4000-8000-0000000000${10 + i}`;
export const RIGS = NAMES.map((name, i) => ({ id: rid(i), name, bill_prefix: i ? `R${i + 1}` : 'SM', is_default: !i, active: true, archived: false, trial_ends_at: '2027-03-31T18:29:59Z', color: i ? 'blue' : 'green' }));
export const FIRST = ['Venkatasubramanian', 'Ravi', 'Selvam', 'Priya', 'Manikandan R', 'Arun', 'Kumar', 'Murugan', 'Senthil', 'Karthi', 'Bala', 'Ramesh'];
/** The day k days before today, yyyy-mm-dd. */
export const dayBefore = (k) => { const d = new Date(Date.now() - k * 864e5); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

export const accessOf = (role, rigs, more = {}) => ({ userId: 'u-own', userName: 'Mani', companyId: 'c1', companyName: 'Sri Murugan Borewells', role, perms: {}, accessRev: '1', rigs, companies: [], invites: [], currentRigId: rigs[0].id, updatedAt: Date.now(), ...more });

export function team(rigs = RIGS) {
    return {
        my_role: 'owner', rigs,
        members: [
            { user_id: 'u-own', name: 'Mani', role: 'owner', rig_ids: [], is_me: true, is_creator: true },
            ...RIGS.map((r, i) => ({ user_id: `u-m${i}`, name: FIRST[i], phone: `+9198400${12345 + i}`, role: 'manager', rig_ids: i === 0 ? RIGS.map((x) => x.id) : i === 1 ? RIGS.slice(0, 6).map((x) => x.id) : [r.id] }))
        ],
        invites: []
    };
}

/** Every list of the business, as the phone keeps them. Worker w<i> is on rig floor(i / 4). */
export function lists() {
    const D = dayBefore;
    const types = ['operator', 'driver', 'helper', 'helper'];
    const codes = { operator: 'OP', driver: 'DR', helper: 'HP' };
    const seq = {};
    const workers = Array.from({ length: 48 }, (_, i) => {
        const type = types[i % 4];
        seq[type] = (seq[type] || 0) + 1;
        return { id: `w${i}`, name: FIRST[(i * 5 + (i % 7)) % 12], phone: `98427${10000 + i}`, code: `${codes[type]}-${String(seq[type]).padStart(3, '0')}`, type, status: 'active', rigId: rid(Math.floor(i / 4)), wages: [{ from: '2026-01-01', perDay: 800 }], createdAt: `2026-11-${String(1 + (i % 28)).padStart(2, '0')}T00:00:00Z` };
    });
    // Six days of work each, till the day before yesterday; today is not marked for anybody.
    const attendance = workers.flatMap((w) => Array.from({ length: 6 }, (_, k) => ({ id: `att_${w.id}_${D(k + 2)}`, workerId: w.id, workerName: w.name, date: D(k + 2), status: 'present', wage: 800, rigId: w.rigId })));
    const by = { id: 'u-own', name: 'Mani' };
    const cash = RIGS.flatMap((r, i) => [
        { id: `in${i}`, type: 'in', from: 'owner', amount: 30000, date: D(9), rigId: r.id, holderId: `u-m${i}`, holderName: FIRST[i], by, createdAt: `${D(9)}T05:00:00Z` },
        { id: `ex${i}`, type: 'expense', category: 'food', amount: 1000 + i * 100, date: D(3), rigId: r.id, holderId: `u-m${i}`, holderName: FIRST[i], by: { id: `u-m${i}`, name: FIRST[i] }, paidBy: 'cash', note: 'Hotel', createdAt: `${D(3)}T05:00:00Z` }
    ]);
    const bills = Array.from({ length: 96 }, (_, i) => ({
        id: `b${i}`, billNo: `${i % 12 ? `R${(i % 12) + 1}` : 'SM'}-${101 + i}`, billDate: D(i % 40), createdAt: `${D(i % 40)}T10:00:00Z`, custName: ['Lakshmi Narayanan Poultry Farm', 'Ravi', 'Kannan', 'Selvi Textiles'][i % 4],
        custPhone: `+91 98427 1234${i % 10}`, custLocation: 'Namakkal', rigId: rid(i % 12), payments: [{ id: `p${i}`, date: D(i % 40), amount: 20000, mode: 'Cash' }],
        snapshot: { docType: 'INVOICE', drillingType: 'new', totalDepth: 900 + i * 10, grandTotal: 118500, balancePayable: 98500, advancePaidAmount: 20000, pvc7Length: 60 }
    }));
    const vehicles = RIGS.flatMap((r, i) => [
        { id: `vr${i}`, type: 'rig', rigId: r.id, number: `TN 45 AB 12${10 + i}`, make: 'Ashok Leyland', km: { now: 50000 + i, on: D(20) }, createdAt: '2026-10-01T00:00:00Z' },
        { id: `vc${i}`, type: 'compressor', rigId: r.id, name: 'ATLAS COPCO XRV1200', hrs: { now: 4000 + i * 10, on: D(20) }, createdAt: '2026-10-01T00:00:00Z' },
        { id: `vs${i}`, type: 'support', rigId: r.id, number: `TN 28 X 99${10 + i}`, km: { now: 20000 + i, on: D(20) }, createdAt: '2026-10-01T00:00:00Z' }
    ]);
    const tools = RIGS.flatMap((r, i) => [
        { id: `t${i}`, tool: 'bit', size: '6.5', code: `KB-1023${i}`, brand: 'Kingdream', from: 'Sri Balaji Drilling Tools', status: 'active', purchasedOn: D(45), rigId: r.id, price: 9200, newMm: 165 },
        { id: `tb${i}`, tool: 'bit', size: '6.5', code: `MB-77${i}`, brand: 'Mission', from: 'KRS Tools', status: 'active', purchasedOn: D(45), rigId: r.id, price: 9900, newMm: 165 },
        { id: `hh${i}`, tool: 'hammer', size: '6.5', brand: 'Mission', code: `7${i}`, status: 'active', purchasedOn: D(60), rigId: r.id, price: 138000 }
    ]);
    const stock = RIGS.map((r, i) => ({ id: `s${i}`, type: 'opening', date: D(50), casing1Pipes: i % 2 ? 60 : 26, casing2Pipes: 40, casing1Ft: i % 2 ? 1200 : 520, casing2Ft: 800, pipeFt: 20, rigId: r.id, createdAt: `${D(50)}T00:00:00Z` }));
    return { workers, attendance, cash, bills, vehicles, tools, stock };
}

const KEYS = { workers: 'borebill_workers', attendance: 'borebill_attendance', cash: 'borebill_cash', bills: 'borebill_history', vehicles: 'borebill_vehicles', tools: 'borebill_tools', stock: 'borebill_stock' };
/** Put the lists and the access on the phone and open the app again. */
export async function seed(p, app, data, access, wait) {
    await app((data, KEYS, access) => {
        localStorage.setItem('drillrig_access_v1', JSON.stringify(access));
        const a = window.boreBillApp;
        for (const [k, list] of Object.entries(data)) a.saveToStorage(KEYS[k], list);
        a.history = a.loadFromStorage('borebill_history', []);
    }, data, KEYS, access);
    await wait(500);
    // On a busy computer the lists take longer to reach the disk: a reload before that keeps old rows.
    for (let i = 0; i < 100 && await app(() => window.drillrigStorageStatus().pending > 0); i++) await wait(100);
    await wait(300);
    await p.reload({ waitUntil: 'networkidle0' });
    await wait(900);
}
/** The lists on the phone now. */
export const readLists = (app) => app((KEYS) => Object.fromEntries(Object.entries(KEYS).map(([k, key]) => [k, window.boreBillApp.loadFromStorage(key, [])])), KEYS);

/** What a manager's phone gets from the server: only the records of their rig (drillrig.can_see). */
export const managerLists = (all, rigId) => Object.fromEntries(Object.entries(all).map(([k, list]) => [k, list.filter((x) => x && x.rigId === rigId)]));

/** Short ways to look at and tap the popup on top, for the tenrigs suites. */
export function tools({ p, OUT, app, check, popupProblems }, wait) {
    const TOP = `[...document.querySelectorAll('.tt-sheet')].pop()`;
    const top = (fn, ...a) => app((TOP, src, a) => (0, eval)(`(${src})`)((0, eval)(TOP), ...a), TOP, fn.toString(), a);
    const tap = async (re, sel = 'button, label, summary') => {
        const ok = await top((s, src, sel) => { const b = [...s.querySelectorAll(sel)].filter((x) => x.getClientRects().length).find((x) => new RegExp(src).test(x.innerText.replace(/\s+/g, ' ').trim())); b?.click(); return !!b; }, re.source, sel);
        await wait(350); return ok;
    };
    const typeIn = async (sel, v) => { await top((s, sel, v) => { const i = s.querySelector(sel); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); }, sel, v); await wait(120); };
    /** Tap "Rig 1 ▾", choose another in the list. Returns [name, line under it] of every row that was in the list. */
    async function pickRig(sel, name) {
        await app((sel) => { const b = [...document.querySelectorAll(sel)].filter((x) => x.getClientRects().length).pop(); b.click(); }, sel); await wait(300);
        const rows = await top((s) => [...s.querySelectorAll('.tt-pick')].map((x) => [x.querySelector('strong').textContent, x.querySelector('small')?.textContent || '']));
        await top((s, name) => [...s.querySelectorAll('.tt-pick')].find((x) => x.querySelector('strong').textContent === name)?.click(), name); await wait(350);
        return rows;
    }
    const shot = (n) => p.screenshot({ path: `${OUT}/${n}.png` });
    const fits = async (what) => { const l = await popupProblems(what); check(`${what}: nothing covered, cut or sticking out at 360`, l.length === 0, l); };
    return { top, tap, typeIn, pickRig, shot, fits };
}
