// Shared by bookings.e2e.mjs and bookingbill.e2e.mjs: a few bookings around today, and small helpers.
import { wait } from './harness.mjs';

export async function putList(app, extra = {}) {
    return app(({ rigs, more }) => {
        const a = window.boreBillApp;
        const T = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
        const D = (n) => new Date(Date.parse(`${T}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
        const at = new Date().toISOString();
        const pay = (id, amount, date, mode) => ({ id, amount, date, mode, isAdvance: true, note: 'Advance on booking', createdAt: at });
        const b = (id, o) => ({ id, name: '', phone: '', village: '', place: '', feet: 500, job: 'new', dia: '6.5"', date: T, status: 'open', payments: [], createdAt: at, updatedAt: at, by: { id: 'local', name: 'Me' }, ...o });
        const list = [
            b('b1', { rigId: rigs[0], name: 'Gopal', phone: '+919843012345', village: 'Tiruppur', place: 'near the Perumal temple', customerId: 'c1', payments: [pay('p1', 10000, D(-6), 'UPI'), pay('p2', 5000, D(-3), 'Cash')] }),
            b('b2', { rigId: rigs[1], name: 'Selvam', phone: '+919843055555', village: 'Kangeyam', date: D(1), job: 'rebore' }),
            b('b3', { rigId: rigs[1], agent: { id: 'ag1', name: 'Muthu', phone: '+919500012345' }, village: 'Palladam', date: D(4), feet: 700 }),
            b('b4', { name: 'Rajendran Subramaniam Gounder', village: 'Uthukuli Sengapalli Periyapalayam', date: '', feet: 0 }),
            b('b5', { name: 'Late one', village: 'Erode', date: D(-1) }),
            b('b6', { name: 'Kept', phone: '+919843066666', village: 'Karur', status: 'cancelled', cancel: { at, money: 'keep' }, payments: [pay('p9', 3000, D(-3), 'Cash')] }),
            ...more
        ];
        a.customers = [{ id: 'c1', name: 'Gopal', phone: '+919843012345', village: 'Tiruppur', createdAt: at }, { id: 'c2', name: 'Govindan', phone: '+919843099999', village: 'Avinashi', createdAt: at }];
        a.saveToStorage('borebill_customers', a.customers);
        a.saveToStorage('borebill_agents', [{ id: 'ag1', name: 'Muthu', phone: '+919500012345', place: 'Salem', createdAt: at }]);
        a.saveToStorage('borebill_bookings', list);
        window.dispatchEvent(new CustomEvent('drillrig:bookings-changed'));
        return { T, at };
    }, { rigs: extra.rigs || [], more: extra.more || [] });
}
export function tools({ app, p }) {
    const top = () => app(() => [...document.querySelectorAll('.tt-sheet')].filter((x) => x.getClientRects().length).at(-1)?.innerText.replace(/\s+/g, ' ') || '');
    /** Tap by id / selector or by the words, in the popup on top (else on the page). */
    const tap = async (what) => {
        const ok = await app((what) => {
            const vis = (e) => e.getClientRects().length;
            const box = [...document.querySelectorAll('.tt-sheet')].filter(vis).at(-1) || document;
            const e = /^[#.[]/.test(what) ? [...box.querySelectorAll(what)].filter(vis)[0] || [...document.querySelectorAll(what)].filter(vis).at(-1)
                : [...box.querySelectorAll('button, a, label')].filter(vis).find((x) => x.textContent.replace(/\s+/g, ' ').trim() === what);
            if (!e) return false;
            (e.matches('label') ? e.querySelector('input') || e : e).click();
            return true;
        }, what);
        await wait(280);
        return ok;
    };
    const type = async (id, v) => { await p.$eval(`#${id}`, (e) => { e.focus(); e.value = ''; }); if (v) await p.type(`#${id}`, String(v)); await p.$eval(`#${id}`, (e) => { e.dispatchEvent(new Event('change', { bubbles: true })); e.blur(); }); await wait(60); };
    const list = () => app(() => window.boreBillApp.loadFromStorage('borebill_bookings', []));
    const one = async (id) => (await list()).find((b) => b.id === id);
    const page = (id) => app((id) => document.getElementById(id).innerText.replace(/\s+/g, ' '), id);
    const toast = () => app(() => [...document.querySelectorAll('.toast, .toast-container')].map((x) => x.innerText).join(' '));
    return { top, tap, type, list, one, page, toast };
}
