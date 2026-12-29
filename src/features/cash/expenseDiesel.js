// Diesel inside Add expense (owner, 29 Dec 2026, canvas "Diesel on the same page"): the amount typed before the picture
// was tapped stays. Litres and rupees for one litre stand side by side; change one and the other follows by itself
// (dieselMath.js dieselFollow), a moment after the last key, with the number running to its new value.
//   dieselPart(app, { rigId(), amount(), typed(), setAmount(n), onChange(), onOther(), onMore() })
//   → { el, on, act, open(from), close(), press(key), focus('amt' | 'lit' | 'rate'), later(), settle(), moved(), ready(), inTank(), values() }
// Same keys as the amount: '00' is the point while litres or rate are typed. Discount, pay later, the note and "from a
// vehicle" are in the full form (stock/dieselForm.js), opened by More with everything filled in.
import { visibleRigs } from '../../cloud/access.js';
import { el } from '../../ui/sheet.js';
import { slot3d } from '../../ui/icons3d.js';
import { paintIcons } from '../../ui/icon.js';
import { noteBoxIn } from '../../ui/amountPad.js';
import { todayYmd } from '../workers/workersMath.js';
import { bunksNow } from '../dealers/dealerStore.js';
import { readVehicles } from '../units/unitsUI.js';
import { rigVehicles, vehTile, vehicleBores } from '../stock/dieselForm.js';
import { dieselFollow, rateFar, tankLevel, tankRoom } from '../stock/dieselMath.js';
import { tankRates } from '../stock/dieselRate.js';
import { readCash } from './expenseStore.js';

const WAIT = 450; // ms after the last key: "3" on the way to "32" changes nothing yet
const lit = (n) => `${Math.round(Number(n) || 0).toLocaleString('en-IN')} L`;
const calm = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The number runs from the old one to the new one, and its box lights up. */
export function runNumber(b, box, from, to, text) {
    const me = (b.run = (b.run || 0) + 1);
    if (calm() || from === to) { b.textContent = text(to); return; }
    box.classList.remove('is-hit');
    void box.offsetWidth; // starts the light again
    box.classList.add('is-hit');
    setTimeout(() => { if (b.run === me) box.classList.remove('is-hit'); }, 1500);
    const t0 = performance.now();
    const step = (t) => {
        if (b.run !== me) return;
        const q = Math.min(1, Math.max(0, (t - t0) / WAIT));
        b.textContent = text(q < 1 ? from + (to - from) * (1 - (1 - q) ** 3) : to);
        if (q < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
}

export function dieselPart(app, { rigId, amount, typed, setAmount, onChange, onOther, onMore }) {
    const f = { lit: '', rate: '' };
    let kept = 'rate';
    let fresh = false; // the first key writes a new number
    let timer = 0;
    let vehicles = [];
    let vehicleId = '';
    let bunk = '';
    let bunkNew = false;
    let last = 0; // ₹ for one litre last time, after discount
    let info = null; // the tank of the vehicle that is picked
    const num = (k) => Number(f[k]) || 0;
    const TEXT = { lit: (n) => String(Math.round(n * 100) / 100), rate: (n) => `₹${n.toFixed(2)}` };

    const box = (k, name) => {
        const b = el('b');
        const e = el('button', { type: 'button', class: 'ex-f', 'data-f': k, onclick: () => me.focus(k) }, [el('small', { text: name }), b, el('span', { class: 'ex-up', 'aria-hidden': 'true', text: 'changed' })]);
        return { e, b };
    };
    const boxes = { lit: box('lit', 'Litres'), rate: box('rate', '₹ for 1 litre') };
    const vehBox = el('div', { class: 'ex-veh df-veh' });
    const tip = el('p', { class: 'ex-tip', role: 'status' });
    const bunkIn = noteBoxIn('exBunk', { maxlength: '60', placeholder: 'Bunk name', 'aria-label': 'Bunk name', oninput: () => { bunk = bunkIn.value.trim(); } });
    const bunkBox = el('div', { class: 'ex-bunks' });
    const root = el('div', { class: 'ex-dz' }, [
        el('div', { class: 'ex-pick' }, [slot3d('ex-pic', 'fuel', 28), el('b', { text: 'Diesel' }), el('button', { type: 'button', class: 'ex-other', text: 'Other picture', onclick: () => onOther() })]),
        vehBox,
        el('div', { class: 'ex-two' }, [boxes.lit.e, boxes.rate.e]),
        tip,
        el('div', { class: 'ex-bunk' }, [bunkBox, el('button', { type: 'button', class: 'ex-ch ex-dmore', text: 'More', onclick: () => onMore() })])
    ]);

    function readTank() {
        const v = vehicles.find((x) => x.id === vehicleId);
        info = v ? tankLevel(v, { cash: readCash(), bores: vehicleBores(app, v), today: todayYmd(), ...tankRates(v.rigId) }) : null;
    }
    function drawVehicles() {
        const list = readVehicles();
        vehBox.hidden = !vehicles.length;
        vehBox.replaceChildren(...vehicles.map((v) => vehTile(v, list, v.id === vehicleId, () => { vehicleId = v.id === vehicleId ? '' : v.id; readTank(); drawVehicles(); paint(); })));
    }
    function drawBunks() {
        const known = bunksNow(app).slice(0, 6);
        const free = bunkNew || (bunk && !known.includes(bunk));
        if (free) bunkIn.value = bunkNew ? '' : bunk;
        const chip = (text, on, onclick) => el('button', { type: 'button', class: `ex-ch${on ? ' is-on' : ''}`, 'aria-pressed': String(on), text, onclick });
        bunkBox.replaceChildren(...(free || !known.length
            ? [bunkIn, known.length ? chip('List', false, () => { bunkNew = false; bunk = known[0]; drawBunks(); }) : null]
            : [el('span', { text: 'Bunk' }), ...known.map((n) => chip(n, n === bunk, () => { bunk = n === bunk ? '' : n; drawBunks(); })), chip('New', false, () => { bunkNew = true; bunk = ''; drawBunks(); bunkNew = false; bunkIn.focus(); })]
        ).filter(Boolean));
    }
    function pickVehicles(want) {
        vehicles = !rigId() && visibleRigs().length ? [] : rigVehicles(rigId()); // Office: no tank
        const before = readCash().find((e) => e?.type === 'diesel' && !e.deleted && vehicles.some((x) => x.id === e.vehicleId))?.vehicleId;
        vehicleId = vehicles.some((x) => x.id === want) ? want : before || vehicles[0]?.id || '';
        readTank();
        drawVehicles();
    }
    function put(k) { const { b } = boxes[k]; b.run = (b.run || 0) + 1; b.textContent = `${k === 'rate' ? '₹' : ''}${f[k] || '0'}`; }
    function paint() {
        for (const k of ['lit', 'rate']) { boxes[k].e.classList.toggle('is-act', me.act === k); boxes[k].e.classList.toggle('is-empty', !num(k)); boxes[k].e.setAttribute('aria-pressed', String(me.act === k)); }
        const far = timer ? 0 : rateFar(num('rate'), last);
        const room = info?.tank && num('lit') ? tankRoom(info, num('lit')) : null;
        tip.classList.toggle('is-bad', Boolean((far && num('lit')) || room?.over));
        tip.textContent = far && num('lit') ? `₹${Math.abs(far).toFixed(2)} ${far > 0 ? 'more' : 'less'} for a litre than last time. Are the litres right?`
            : room?.over ? `More than the tank can take: ${lit(info.tank.size)}${info.level === null ? '' : `, about ${lit(info.level)} in it`}.`
                : !num('lit') && !num('rate') ? 'Type the litres, or the price of one litre.'
                    : info?.tank ? (info.level === null ? `Tank ${lit(info.tank.size)}` : num('lit') ? `Tank: about ${lit(info.level)} now, ${lit(Math.min(info.tank.size, info.level + num('lit')))} of ${lit(info.tank.size)} after this` : `Tank: about ${lit(info.level)} of ${lit(info.tank.size)}`)
                        : info ? 'Set the tank size in More, then you see the litres left.' : '';
    }
    /** The one that was not typed changes. The box under the finger never does. */
    function follow() {
        clearTimeout(timer);
        timer = 0;
        const x = dieselFollow({ amount: amount(), typed: typed(), litres: f.lit, rate: f.rate, kept });
        if (x && x.key !== me.act) {
            if (x.key === 'amt') setAmount(x.value);
            else {
                const from = num(x.key);
                f[x.key] = x.key === 'rate' ? x.value.toFixed(2) : String(x.value);
                if (from !== x.value) runNumber(boxes[x.key].b, boxes[x.key].e, from, x.value, TEXT[x.key]);
            }
        }
        paint();
        onChange();
    }

    const me = {
        el: root,
        on: false,
        act: 'amt',
        /** from = { litres, rate, bunk, vehicleId } typed before (none: the rate of last time). */
        open(from = {}) {
            const before = readCash().find((e) => e?.type === 'diesel' && !e.deleted && Number(e.rate) > 0);
            last = before ? Math.round((before.rate - (Number(before.disc) || 0)) * 100) / 100 : 0;
            f.lit = '';
            f.rate = last ? last.toFixed(2) : '';
            kept = 'rate';
            bunk = bunksNow(app)[0] || '';
            bunkNew = false;
            me.on = true;
            me.act = 'amt';
            pickVehicles(from.vehicleId);
            drawBunks();
            put('lit');
            put('rate');
            follow();
            me.focus(amount() ? 'lit' : 'amt');
            paintIcons();
        },
        close() { clearTimeout(timer); timer = 0; me.on = false; me.act = 'amt'; },
        focus(k) { if (!me.on) return; if (timer) follow(); me.act = k; fresh = true; paint(); onChange(); },
        press(k) {
            const key = k === '00' ? '.' : k;
            let s = fresh ? '' : f[me.act];
            if (key === '⌫') s = s.slice(0, -1);
            else if (key === '.') { if (s.includes('.')) return; s = `${s || '0'}.`; } else s = s === '0' ? key : s + key;
            if (/\.\d{3}/.test(s) || s.split('.')[0].length > (me.act === 'lit' ? 4 : 3)) return;
            fresh = false;
            f[me.act] = s;
            kept = me.act;
            put(me.act);
            me.later();
        },
        /** A key was pressed: the others follow when the typing stops. */
        later() { clearTimeout(timer); timer = setTimeout(follow, WAIT); paint(); onChange(); },
        settle() { if (timer) follow(); },
        /** Another rig was picked: its vehicles. */
        moved() { if (me.on) { pickVehicles(''); paint(); } },
        ready: () => num('lit') > 0 && num('rate') > 0,
        /** After it is saved: "Tank about 272 L now" ('' = no tank size, or not known yet). */
        inTank(id = vehicleId) {
            vehicleId = id || '';
            readTank();
            return info?.tank && info.level !== null ? `Tank about ${lit(info.level)} now` : '';
        },
        values: () => ({ litres: f.lit, rate: f.rate, bunk, vehicleId, source: 'bunk' })
    };
    return me;
}
