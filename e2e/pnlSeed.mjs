// A year of a made-up business with two rigs, for the Profit & Loss suite: the bills, the expenses and the stock as an
// owner would enter them. today = 'YYYY-MM-DD'. The numbers are the same every time (own small random maker).
export function pnlSeed(today, R1, R2) {
    let s = 7; const r = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; }; const U = (a, b) => a + (b - a) * r();
    const T = Date.parse(`${today}T00:00:00Z`); const day = (n) => new Date(T - n * 864e5).toISOString().slice(0, 10);
    const names = ['Kumar', 'Selvi', 'Ravi', 'Murugesan', 'Lakshmi', 'Senthil', 'Prakash', 'Meena', 'Anbu', 'Gopal', 'Devi', 'Raju']; const places = ['Mallur', 'Rasipuram', 'Attur', 'Omalur', 'Sankari', 'Edappadi', 'Namakkal', 'Tiruchengode'];
    const bills = []; const cash = []; let n = 0; const at = (d) => ({ createdAt: `${d}T10:00:00Z`, updatedAt: `${d}T10:00:00Z` });
    for (const [rig, pre] of [[R1, 'SM'], [R2, 'SN']]) {
        let tank = 0; let clock = 1000; let feet = 0; let no = 100;
        for (let k = 200; k >= 0; k--) {
            const d = day(k);
            if (r() < 0.55) {
                const ft = Math.round(U(180, 950) / 10) * 10; const hours = Math.round(ft / U(85, 125) * 10) / 10; const pipe = Math.round(U(1, 4)) * 20; const rate = Math.round(U(88, 118));
                const total = Math.round(ft * rate + pipe * 420); const i = Math.floor(r() * names.length);
                bills.push({ id: `${pre}${++no}`, billNo: `${pre}-${no}`, billDate: d, ...at(d), custName: names[i], custLocation: places[Math.floor(r() * places.length)], rigId: rig,
                    ...(r() < 0.2 ? { agent: { id: 'a1', name: 'Babu', commission: 2500 } } : {}), ...(r() < 0.75 ? { work: { compStart: clock, compEnd: Math.round((clock + hours) * 10) / 10 } } : {}),
                    snapshot: { docType: 'INVOICE', grandTotal: total, subtotal: total, totalDepth: ft, pvc7Length: pipe, pvc7Rate: 420, pvc7Cost: pipe * 420 }, payments: r() < 0.9 ? [{ id: `p${pre}${no}`, date: d, amount: total, mode: 'Cash' }] : [] });
                clock = Math.round((clock + hours) * 10) / 10; tank -= hours * 72; feet += ft;
                cash.push({ id: `f${++n}`, type: 'expense', category: 'food', categoryLabel: 'Food', amount: Math.round(U(500, 900)), date: d, rigId: rig, holderId: 'u1', ...at(d) });
                if (tank < 80) { const l = Math.round(U(200, 350) - Math.min(0, tank)); tank += l; cash.push({ id: `d${++n}`, type: 'diesel', litres: l, rate: 93, amount: l * 93, date: d, rigId: rig, holderId: 'u1', ...at(d) }); }
                if (feet > 2500) { feet = 0; cash.push({ id: `b${++n}`, type: 'expense', category: 'bits_hammers', categoryLabel: 'Bits and hammers', amount: 21000, date: d, rigId: rig, holderId: 'u1', ...at(d) }); }
            }
            if (d.endsWith('-05')) cash.push({ id: `e${++n}`, type: 'expense', category: 'loan_emi', categoryLabel: 'Loan EMI', amount: rig === R1 ? 85000 : 60000, date: d, rigId: rig, holderId: 'u1', ...at(d) });
            if (d.endsWith('-12')) cash.push({ id: `s${++n}`, type: 'expense', category: 'service', categoryLabel: 'Service', amount: Math.round(U(6000, 22000)), date: d, rigId: rig, holderId: 'u1', ...at(d) });
        }
    }
    const workers = [['w1', 'Senthil', 'operator', R1, 1200], ['w2', 'Vijay', 'helper', R1, 800], ['w3', 'Karthi', 'operator', R2, 1200], ['w4', 'Mani', 'helper', R2, 800]].map(([id, name, type, rigId, perDay]) => ({ id, name, type, rigId, wages: [{ from: day(230), perDay }], ...at(day(230)) }));
    const attendance = []; const worked = new Set(bills.map((b) => `${b.rigId}|${b.billDate}`));
    for (let k = 200; k >= 0; k--) for (const w of workers) if (worked.has(`${w.rigId}|${day(k)}`) || k % 3) attendance.push({ id: `${w.id}_${day(k)}`, workerId: w.id, rigId: w.rigId, date: day(k), status: 'present', ...at(day(k)) });
    const stock = [{ id: 'st1', type: 'purchase', date: day(210), casing1Ft: 12000, casing1Pipes: 600, cost1: 5600, pipeFt: 20, rigId: R1, ...at(day(210)) }];
    return { bills, cash, workers, attendance, stock };
}
