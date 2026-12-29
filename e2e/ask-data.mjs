// A small real-looking business for ask.e2e.mjs and the pictures: 2 rigs, 22 bills, bookings, cash, staff, bits, pipes, diesel.
import { wait } from './harness.mjs';
import { buildDemo } from './demoData.mjs';
import { accessOf, dayBefore as D, lists, RIGS } from './tenrigs-data.mjs';

export async function askCompany({ p, app, freshCompany }, { role = 'owner', perms = {} } = {}) {
    await freshCompany();
    const seed = await app(() => { const a = window.boreBillApp; const std = a.rateProfiles.find((x) => x.isDefault) || a.rateProfiles[0]; return { std, hard: a.rateProfiles.find((x) => x.id !== std.id) || std }; });
    const demo = buildDemo({ ...seed, phone: (r) => `+91${r}` });
    const rigs = RIGS.slice(0, 2).map((r, i) => ({ ...r, name: `Rig ${i + 1}` }));
    demo.history.forEach((b, i) => { b.rigId = rigs[i % 3 ? 0 : 1].id; if (b.snapshot && i % 2) b.work = { v: 1, operatorId: i % 4 === 1 ? 'w0' : 'w4', compStart: 4000 + i * 10, compEnd: 4006 + i * 10, bits: [{ toolId: i % 3 ? 't0' : 't1', mm: 165 - Math.floor(i / 4) / 2, atFt: null }], note: '' }; });
    const all = lists(); const at = `${D(0)}T05:00:00Z`; const by = { id: 'u-own', name: 'Mani' };
    const two = (l) => l.filter((x) => x.rigId === rigs[0].id || x.rigId === rigs[1].id);
    const book = (id, name, village, day, r, feet, adv) => ({ id, name, phone: '', village, place: '', feet, job: 'new', dia: '6.5"', date: D(-day), rigId: rigs[r].id, status: 'open', payments: adv ? [{ id: `p${id}`, amount: adv, date: D(0), mode: 'UPI', isAdvance: true, note: 'Advance on booking', createdAt: at }] : [], createdAt: at, updatedAt: at, by });
    const cash = (id, x) => ({ id, holderId: 'u-own', holderName: 'Mani', rigId: rigs[0].id, paidBy: 'cash', by, createdAt: at, updatedAt: at, date: D(1), ...x });
    const data = {
        borebill_customers: demo.customers, borebill_history: demo.history, drillrig_access_v1: accessOf(role, rigs, { perms }),
        borebill_bookings: [book('b1', 'Ravi', 'Paramathi', 0, 0, 500, 5000), book('b2', 'Kumar', 'Mohanur', 1, 1, 300, 0), book('b3', 'Selvi', 'Namakkal', 1, 0, 600, 10000), book('b4', 'Anbu', 'Erode', 3, 1, 500, 0)],
        borebill_workers: two(all.workers), borebill_attendance: [...two(all.attendance), { id: `att_w0_${D(0)}`, workerId: 'w0', workerName: 'x', date: D(0), status: 'present', wage: 800, rigId: rigs[0].id }],
        borebill_vehicles: two(all.vehicles), borebill_tools: two(all.tools), borebill_stock: two(all.stock),
        borebill_cash: [cash('c1', { type: 'in', from: 'other', fromName: 'Bank', amount: 64500, date: D(4) }), cash('c2', { type: 'expense', category: 'food', categoryLabel: 'Food', amount: 1850 }), cash('c3', { type: 'expense', category: 'spares', categoryLabel: 'Spares', amount: 8000, date: D(2) }),
            cash('d1', { type: 'diesel', litres: 300, rate: 92, amount: 27600, paidBy: 'upi', vehicleId: 'vr0', bunk: 'IOC', date: D(6) }), cash('d2', { type: 'diesel', litres: 250, rate: 92, amount: 23000, paidBy: 'upi', vehicleId: 'vr1', bunk: 'IOC', rigId: rigs[1].id, date: D(5) }), ...two(all.cash)]
    };
    await app((data) => { for (const [k, v] of Object.entries(data)) localStorage.setItem(k, JSON.stringify(v)); const b = JSON.parse(localStorage.getItem('borebill_brand')); localStorage.setItem('borebill_brand', JSON.stringify({ ...b, nextBillSeq: 200, nextQuoteSeq: 200 })); }, data);
    await p.reload({ waitUntil: 'networkidle0' }); await wait(900);
    return { rigs, demo, D, data };
}
