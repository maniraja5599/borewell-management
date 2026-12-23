// New Bill: "Which rig?" at the top of the form (owner pick W1, 15 Dec 2026).
// Companies with 2+ rigs only. A new bill opens with one big card per rig (the last bill's rig
// already ticked). Tap a card, or start filling the bill, and the cards fold into a small bar:
// rig picture, rig name · "stock from this rig" · Change. Change opens the cards again.
// A saved bill keeps its rig: the bar shows it with a lock, no Change.
// The rig itself is stored by access.js (setCurrentRig); a new bill is saved on it (HistoryMixin).
import { visibleRigs, getCurrentRig, setCurrentRig, rigById, onAccessChange } from '../../cloud/access.js';
import { billRigId } from './rigFilter.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { rigPick } from '../../ui/rigPick.js';
import { rigSlot } from '../../ui/rigArt.js';

function el(tag, attrs = {}, children = []) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
        if (k === 'text') node.textContent = v;
        else if (k === 'class') node.className = v;
        else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
        else node.setAttribute(k, v);
    }
    for (const c of [].concat(children)) if (c) node.appendChild(c);
    return node;
}

/** Is the box needed at all? (2+ rigs that are not archived) */
export const rigBoxNeeded = () => visibleRigs().length >= 2;

/**
 * @param app      the bill app
 * @param opts.sub (rig) => small line under a rig's name on its card (stock, bill numbers…)
 * @param opts.statusOf (rig) => '' or a short warning ("Subscription ended")
 */
export function initRigPickBox(app, { sub = () => '', statusOf = () => '' } = {}) {
    const form = document.getElementById('billEditorFormsContainer');
    if (!form) return null;
    const box = el('section', { class: 'nbrig', id: 'nbRigBox', 'aria-label': 'Which rig is this bill for?', hidden: '' });
    form.insertAdjacentElement('afterbegin', box);

    let open = true;
    const savedBill = () => (app.loadedHistoryBillId ? (app.history || []).find((b) => b.id === app.loadedHistoryBillId) : null);

    const pick = (id) => {
        const changed = id !== getCurrentRig()?.id;
        open = false;
        if (changed) setCurrentRig(id); // emits → render(); rigBar.js moves the bill number to this rig
        else render();
        app.refreshBillStockLines?.();
    };

    function cards(current) {
        const rigs = visibleRigs();
        // 5+ rigs: ten big cards would push the bill off the screen → one line, tap for the list.
        if (rigs.length > 4) {
            const line = rigPick('nbRig', rigs.map((r) => ({ key: r.id, label: r.name, sub: statusOf(r) || sub(r) })), current?.id, pick, { title: 'Which rig?' });
            const more = statusOf(current) || sub(current);
            return el('div', { class: 'nbrig-one' }, [line, more ? el('small', { text: more }) : null]);
        }
        return el('div', { class: 'nbrig-cards', role: 'radiogroup', 'aria-label': 'Which rig?' }, rigs.map((r) => {
            const on = r.id === current?.id;
            const warn = statusOf(r);
            return el('button', {
                type: 'button',
                class: `nbrig-card${on ? ' is-on' : ''}${warn ? ' is-warn' : ''}`,
                role: 'radio',
                'aria-checked': String(on),
                'data-rig': r.id,
                onclick: () => pick(r.id)
            }, [
                rigSlot('nbrig-tile', r, 30),
                el('span', { class: 'nbrig-main' }, [
                    el('strong', { text: r.name }),
                    el('small', { text: warn || sub(r) || ' ' })
                ]),
                el('span', { class: 'nbrig-tick', 'aria-hidden': 'true' }, [icon('check')])
            ]);
        }));
    }

    function bar(rig, { locked = false } = {}) {
        return el('div', { class: `nbrig-bar${locked ? ' is-locked' : ''}` }, [
            locked ? el('span', { class: 'nbrig-tile is-small', 'aria-hidden': 'true' }, [icon('lock')]) : rigSlot('nbrig-tile is-small', rig, 26),
            el('span', { class: 'nbrig-main' }, [
                el('strong', { text: rig?.name || 'Rig' }),
                el('small', { text: locked ? 'Saved bill · rig cannot change' : (statusOf(rig) || app.rigCardLine?.() || 'Stock comes from this rig') })
            ]),
            locked ? null : el('button', {
                type: 'button', class: 'nbrig-change', 'aria-label': `Rig: ${rig?.name || ''}. Change rig`,
                onclick: () => { open = true; render(); box.querySelector('.nbrig-card.is-on, .nbrig-card')?.focus({ focusVisible: false }); }
            }, [el('span', { text: 'Change' })])
        ]);
    }

    function render() {
        if (!rigBoxNeeded()) { box.hidden = true; box.replaceChildren(); return; }
        box.hidden = false;
        const saved = savedBill();
        if (saved) {
            box.className = 'nbrig is-closed';
            box.replaceChildren(bar(rigById(billRigId(saved)), { locked: true }));
        } else if (open) {
            const current = getCurrentRig();
            box.className = 'nbrig is-open';
            box.replaceChildren(
                el('div', { class: 'nbrig-head' }, [
                    el('strong', { text: 'Which rig?' }),
                    el('small', { text: 'Pipe stock and bill number come from this rig' })
                ]),
                cards(current)
            );
        } else {
            box.className = 'nbrig is-closed';
            box.replaceChildren(bar(getCurrentRig()));
        }
        paintIcons();
    }

    // Filling the bill folds the cards away (the ticked rig is kept).
    const fold = (e) => {
        if (!open || box.contains(e.target) || savedBill() || !rigBoxNeeded()) return;
        open = false;
        render();
    };
    form.addEventListener('input', fold);

    // A fresh bill asks again.
    const origNew = app.startNewBill?.bind(app);
    if (origNew) {
        app.startNewBill = (...args) => {
            const r = origNew(...args);
            open = true;
            try { render(); } catch { /* never break the bill */ }
            return r;
        };
    }
    // Opening a saved bill for editing / saving a new one: show its locked rig.
    const origCalc = app.calculateAndRender?.bind(app);
    let lastSaved = app.loadedHistoryBillId || null;
    if (origCalc) {
        app.calculateAndRender = (...args) => {
            const r = origCalc(...args);
            const now = app.loadedHistoryBillId || null;
            if (now !== lastSaved) {
                lastSaved = now;
                if (!now) open = true;
                try { render(); } catch { /* never break the bill */ }
            }
            return r;
        };
    }

    onAccessChange(render);
    app.renderRigBox = () => { try { render(); } catch { /* ignore */ } };
    render();
    return { render, isOpen: () => open };
}
