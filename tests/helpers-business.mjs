// A made-up borewell business with a hidden truth and human entry habits, for learn.test.js and pnlMath.test.js.
export const rng = (s) => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
/** habit: { rec: part of the entries written, hours: part of the bores with compressor hours, typo, lit, gap: [from, to], none, daily } */
export function business(seed, habit = {}, days = 200) {
    const r = rng(seed); const U = (a, b) => a + (b - a) * r(); const N = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(6.2831853 * r()); const yes = (p) => r() < p;
    const LH = U(52, 88); const FH = U(80, 145); const slow = U(0, 0.4); const lorry = U(8, 35); const price = U(88, 98); const daily = habit.daily ?? yes(0.6);
    const wage = U(3000, 6500); const salary = U(60000, 140000); const food = U(300, 1200); const wear = U(9, 20); const perDay = U(0.3, 0.7); const base = U(300, 700);
    const bores = []; const spend = []; let tank = 0; let bit = 0;
    const put = (e) => { if (habit.none || !yes(habit.rec ?? 1) || (habit.gap && e.t >= habit.gap[0] && e.t < habit.gap[1])) return; if (yes(habit.typo || 0)) e = { ...e, amount: e.amount * 10, ...(e.litres ? { litres: e.litres * 10 } : {}) }; spend.push({ id: `e${spend.length}`, ...e }); };
    for (let t = 0; t < days; t++) {
        if (!yes(perDay)) continue;
        const ft = Math.max(80, Math.round((base + 170 * N()) / 10) * 10); const k = ft / 1000;
        const hrs = (ft / FH) * (1 + slow * k) * (1 + 0.1 * N()); const litres = Math.max(15, hrs * LH * (1 + 0.05 * N()) + lorry * U(0.5, 1.7)); const staff = daily ? wage * (1 + 0.1 * N()) : 0;
        const b = { id: `b${t}`, t, rig: 'r', ft, T: { diesel: litres * price, staff, food, tools: wear * ft } };
        if (yes(habit.hours ?? 0.7)) b.hrs = Math.round(hrs * 10) / 10;
        bores.push(b);
        tank -= litres;
        if (tank < 80) { const l = Math.round(U(150, 380) + Math.max(0, -tank)); tank += l; put({ t, g: 'diesel', amount: Math.round(l * price), ...(yes(habit.lit ?? 0.7) ? { litres: l } : {}) }); }
        if (daily) put({ t, g: 'staff', amount: Math.round(staff) });
        put({ t, g: 'food', amount: Math.round(food * (1 + 0.2 * N())) });
        bit += wear * ft; if (bit > 18000) { bit -= 18000; put({ t, g: 'tools', amount: 18000 }); }
    }
    if (!daily) for (let t = 29; t < days; t += 30) put({ t, g: 'staff', amount: Math.round(salary) });
    for (const b of bores) b.T.staff += daily ? 0 : salary / 30 / perDay;
    return { bores, spend, days, LH, price };
}
