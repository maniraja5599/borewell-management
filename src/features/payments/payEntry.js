// One look for every place money is taken (owner, 8 Dec 2026): Record Payment and the agent
// "You got / You gave" forms use these same pieces.
//  - quick amount chips: Full ₹48,500 and the two round amounts just below it
//  - mode tiles with their picture, from the business's list, "+ Other" adds one, long-press a chip to rename / remove
import { paymentModes, addMode, renameMode, removeMode, setModeCash, quickAmounts } from './paymentModes.js';
import { STORAGE_KEYS } from '../../data/storage.js';
import { svg3d } from '../../ui/icons3d.js';

const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const MODE_PIC = { cash: 'coins', upi: 'qr-code', bank: 'landmark', cheque: 'file-check' };
/** The picture of a mode; one the owner added has the coins or, to an account, the wallet. */
export const modePic = (label, cash) => MODE_PIC[String(label).trim().toLowerCase()] || (cash ? 'hand-coins' : 'wallet');
const rupees = (n) => '₹' + Math.round(Number(n) || 0).toLocaleString('en-IN');

/** Quick amount chips. getRoom() = what can still be taken; onPick(amount, key). Returns { refresh }. */
export function mountQuickAmounts(box, { getRoom, onPick }) {
    box.classList.add('pay-quick');
    const refresh = () => {
        const list = quickAmounts(getRoom());
        box.hidden = list[0].off;
        box.replaceChildren(...list.map((q) => {
            const b = mk('button', `pay-q${q.key === 'full' ? ' is-full' : ''}`, q.label);
            b.type = 'button';
            b.dataset.q = q.key; b.dataset.n = q.amount;
            if (q.key === 'full') { b.id = box.dataset.fullId || ''; if (!b.id) b.removeAttribute('id'); b.title = `Fill ${rupees(q.amount)}`; }
            b.disabled = q.off;
            b.addEventListener('click', () => {
                box.querySelectorAll('.pay-q').forEach((x) => x.classList.toggle('on', x === b));
                onPick(q.amount, q.key);
            });
            return b;
        }));
    };
    refresh();
    return { refresh, mark: (n) => box.querySelectorAll('.pay-q').forEach((x) => x.classList.toggle('on', n > 0 && Number(x.dataset.n) === n)), clear: () => box.querySelectorAll('.pay-q').forEach((x) => x.classList.remove('on')) };
}

/**
 * Mode chips. The row keeps the old ids / classes (.rpm-mode-pill[data-mode], .active) so the
 * rest of the app reads the picked mode as before. Returns { get, set, refresh }.
 */
export function mountModeChips(row, app, { initial = 'Cash', onPick } = {}) {
    let picked = initial;
    let editing = null; // label being edited, or '+' for a new one
    let pressTimer = null;
    let longPressed = false;
    row.classList.add('pay-modes');
    const panel = mk('div', 'pay-mode-edit');
    panel.hidden = true;
    row.after(panel);

    const list = () => paymentModes(app.brand);
    const save = (next) => {
        app.brand.paymentModes = next;
        app.saveToStorage(STORAGE_KEYS.brand, app.brand);
        window.dispatchEvent(new CustomEvent('drillrig:payment-modes-changed'));
    };
    const say = (m) => app.showToast?.(m);
    const select = (label) => { picked = label; draw(); onPick?.(label); };

    function cashToggle(cash, onSet) {
        const seg = mk('div', 'pay-cash-seg');
        [['Cash in hand', true], ['To account', false]].forEach(([t, v]) => {
            const b = mk('button', v === cash ? 'on' : '', t);
            b.type = 'button';
            b.addEventListener('click', () => { onSet(v); seg.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); });
            seg.append(b);
        });
        return seg;
    }

    function drawPanel() {
        panel.hidden = !editing;
        if (!editing) { panel.replaceChildren(); return; }
        const isNew = editing === '+';
        const cur = list().find((m) => m.label === editing);
        let cash = isNew ? false : !!cur?.cash;
        const name = mk('input', 'pay-mode-name');
        name.type = 'text';
        name.maxLength = 24;
        name.placeholder = isNew ? 'New mode, e.g. GPay Ravi' : '';
        name.value = isNew ? '' : editing;
        name.setAttribute('aria-label', isNew ? 'New payment mode name' : `Rename ${editing}`);
        const ok = mk('button', 'pay-mode-ok', isNew ? 'Add' : 'Save');
        ok.type = 'button';
        const close = mk('button', 'pay-mode-x', '✕');
        close.type = 'button';
        close.setAttribute('aria-label', 'Close');
        close.addEventListener('click', () => { editing = null; drawPanel(); });
        const kids = [mk('div', 'pay-mode-line'), cashToggle(cash, (v) => { cash = v; })];
        kids[0].append(name, ok, close);
        if (!isNew) {
            const del = mk('button', 'pay-mode-del', `Remove ${editing}`);
            del.type = 'button';
            del.addEventListener('click', () => {
                const r = removeMode(list(), editing);
                if (r.error) { say(`⚠️ ${r.error}`); return; }
                save(r.list);
                const was = picked === editing;
                if (was) picked = 'Cash';
                say(`${editing} removed. Old payments keep it.`);
                editing = null;
                draw();
                if (was) onPick?.(picked); // Save says the mode
            });
            kids.push(del);
        }
        const submit = () => {
            if (isNew) {
                const r = addMode(list(), name.value, cash);
                if (r.error) { say(`⚠️ ${r.error}`); name.focus(); return; }
                save(r.list);
                editing = null;
                select(r.label);
                return;
            }
            let next = list();
            let label = editing;
            if (name.value.trim() && name.value.trim() !== editing) {
                const r = renameMode(next, editing, name.value);
                if (r.error) { say(`⚠️ ${r.error}`); name.focus(); return; }
                next = r.list; label = r.label;
            }
            next = setModeCash(next, label, cash).list;
            save(next);
            const was = picked === editing;
            if (was) picked = label;
            editing = null;
            draw();
            if (was) onPick?.(picked);
        };
        ok.addEventListener('click', submit);
        name.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); submit(); } });
        panel.replaceChildren(...kids);
        if (isNew) setTimeout(() => name.focus(), 30);
    }

    function draw() {
        const modes = list();
        // A saved payment with a mode no longer in the list still shows it, picked, while editing it.
        const extra = picked && !modes.some((m) => m.label === picked) && !['Advance', 'Discount'].includes(picked) ? [{ label: picked, gone: true }] : [];
        row.replaceChildren(...[...modes, ...extra].map((m) => {
            const b = mk('button', `rpm-mode-pill${m.label === picked ? ' active' : ''}`);
            const pic = mk('span', 'pay-mode-pic'); pic.setAttribute('aria-hidden', 'true'); pic.innerHTML = svg3d(modePic(m.label, m.cash), 30);
            b.append(pic, mk('span', 'pay-mode-t', m.label));
            b.type = 'button';
            b.dataset.mode = m.label;
            b.setAttribute('role', 'radio');
            b.setAttribute('aria-checked', m.label === picked ? 'true' : 'false');
            if (m.label !== 'Cash' && !m.gone) {
                b.title = 'Press and hold to rename or remove';
                const start = () => { longPressed = false; clearTimeout(pressTimer); pressTimer = setTimeout(() => { longPressed = true; editing = m.label; drawPanel(); navigator.vibrate?.(15); }, 500); };
                const stop = () => clearTimeout(pressTimer);
                b.addEventListener('pointerdown', start);
                ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => b.addEventListener(ev, stop));
                b.addEventListener('contextmenu', (e) => { e.preventDefault(); editing = m.label; drawPanel(); });
            }
            b.addEventListener('click', () => { if (longPressed) { longPressed = false; return; } select(m.label); });
            return b;
        }), (() => {
            const add = mk('button', 'rpm-mode-pill pay-mode-add', 'Other');
            add.type = 'button'; add.title = 'Add another way to pay';
            add.addEventListener('click', () => { editing = editing === '+' ? null : '+'; drawPanel(); });
            return add;
        })());
        drawPanel();
    }
    draw();
    const onChanged = () => draw();
    window.addEventListener('drillrig:payment-modes-changed', onChanged);
    return {
        get: () => picked,
        set: (label) => { picked = label || 'Cash'; editing = null; draw(); },
        refresh: draw,
        destroy: () => { window.removeEventListener('drillrig:payment-modes-changed', onChanged); panel.remove(); }
    };
}
