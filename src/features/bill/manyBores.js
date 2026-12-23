// Several bores on one bill (owner's pick A, 23 Dec 2026, canvas "4.75 inch rates and many bores").
// The Drilling & Casing boxes edit the OPEN bore; the others are closed rows above and below it.
// One bore = the card as before, with "Add another bore" under it. Sums: core/bores.js, slabEngine.js.
import { btn, el, openSheet } from '../../ui/sheet.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { boreAmounts } from '../../core/slabEngine.js';
import { MAX_BORES, boreHasWork, cleanBore, typedBores } from '../../core/bores.js';

const n = (v) => Math.round(Number(v) || 0).toLocaleString('en-IN');

export function initManyBores(app) {
    const card = document.getElementById('progDrillingSection');
    const head = card?.querySelector('.nb-simple-head');
    if (!card || !head || card.querySelector('.nb-bore-open')) return;
    const title = head.querySelector('.step-t');
    const amount = document.getElementById('liveInlineDrillingCostBadge');
    const oneTitle = title.textContent;

    // Everything under the title is the open bore; closed rows go before and after it.
    const open = el('div', { class: 'nb-bore-open' });
    while (head.nextSibling) open.append(head.nextSibling);
    const openNo = el('span', { class: 'nb-bore-n' });
    const openName = el('b', { class: 'nb-bore-t' });
    const del = el('button', { type: 'button', class: 'nb-bore-del', onclick: () => removeBore() }, [icon('trash-2')]);
    const openHead = el('div', { class: 'nb-bore-head', hidden: true }, [openNo, openName, del]);
    open.prepend(openHead);
    const before = el('div', { class: 'nb-bore-list' });
    const after = el('div', { class: 'nb-bore-list' });
    const tag = el('span', { class: 'nb-bore-tag', hidden: true });
    head.append(tag);
    const add = el('button', { type: 'button', class: 'nb-bore-add', id: 'addBoreBtn', onclick: () => addBore() }, [icon('plus'), el('span', { text: 'Add another bore' })]);
    const note = el('p', { class: 'nb-bore-note', hidden: true, text: 'A new bore copies the size, rate and bata. Type only the depth.' });
    card.append(before, open, after, add, note);

    const openNow = () => cleanBore({ ...app.state, bata: app.rates.boreBataRate });
    const show = (i) => {
        app.state.openBore = i;
        app.fillBoreBoxes(app.state.bores[i]);
        app.isBillSavedAndReadyToShare = false;
        app.calculateAndRender();
        requestAnimationFrame(() => open.scrollIntoView({ block: 'center', behavior: 'smooth' }));
    };

    function addBore() {
        if (app.isSavedBillReadOnly) return;
        app.persistCurrentSession();
        const list = typedBores(app.state);
        const now = openNow();
        if (!boreHasWork(now) || (list.length && !list.every(boreHasWork))) {
            const at = list.length ? list.findIndex((b) => !boreHasWork(b)) : 0;
            if (list.length && at !== app.state.openBore) show(at);
            app.showToast(list.length ? `⚠️ Type the depth of bore ${at + 1} first` : '⚠️ Type the depth of this bore first');
            return;
        }
        if (list.length >= MAX_BORES) { app.showToast(`⚠️ One bill takes up to ${MAX_BORES} bores`); return; }
        app.state.bores = [...(list.length ? list : [now]), cleanBore({ baseDrillingRate: now.baseDrillingRate, bata: now.bata })];
        show(app.state.bores.length - 1);
        if (matchMedia('(pointer: coarse)').matches) app.openDrillPad?.(app.state.drillingType === 'repair' ? 'oldBoreDepth' : 'totalDepth');
        else document.getElementById('totalDepth')?.focus({ preventScroll: true });
    }

    function removeBore() {
        const list = typedBores(app.state);
        if (!list.length || app.isSavedBillReadOnly) return;
        const at = app.state.openBore || 0;
        const gone = list[at];
        const doIt = () => {
            list.splice(at, 1);
            if (list.length > 1) { app.state.bores = list; show(Math.min(at, list.length - 1)); } else {
                app.clearBores();
                app.fillBoreBoxes(list[0]);
                app.isBillSavedAndReadyToShare = false;
                app.calculateAndRender();
            }
        };
        if (!boreHasWork(gone)) { doIt(); return; }
        const sheet = openSheet({ title: `Remove bore ${at + 1}?`, ic: 'trash-2' });
        sheet.body.replaceChildren(
            el('p', { class: 'gg-note', text: `${n(gone.totalDepth)} ft and its amount go off this bill. The other bores stay.` }),
            el('div', { class: 'gg-btns' }, [btn('Keep it', { onclick: () => sheet.close() }), btn('Remove', { kind: 'danger', ic: 'trash-2', onclick: () => { sheet.close(); doIt(); } })])
        );
    }

    const closedRow = (b, i) => {
        const casing = b.pvc5Length + b.pvc7Length + b.pvc10Length;
        const sub = [app.state.boreDia, casing > 0 ? `casing ${n(casing)} ft` : '', `bata ₹${n(b.bata)}`].filter(Boolean).join(' · ');
        return el('button', { type: 'button', class: 'nb-bore-row', 'data-bore': i + 1, 'aria-label': `Open bore ${i + 1}`, onclick: () => { app.persistCurrentSession(); show(i); } }, [
            el('span', { class: 'nb-bore-n', text: String(i + 1) }),
            el('span', { class: 'nb-bore-mid' }, [el('b', { text: b.totalDepth > 0 ? `Bore ${i + 1} · ${n(b.totalDepth)} ft` : `Bore ${i + 1} · no depth yet` }), el('small', { text: sub })]),
            el('strong', { text: app.formatINR(boreAmounts(app.rates, app.state, b).total) }),
            icon('chevron-down', 'icon-xs')
        ]);
    };

    function paint() {
        const list = typedBores(app.state);
        const many = list.length > 0;
        const at = many ? Math.min(app.state.openBore || 0, list.length - 1) : 0;
        card.classList.toggle('is-many', many);
        title.textContent = many ? 'Bores' : oneTitle;
        amount.hidden = many;
        tag.hidden = !many;
        openHead.hidden = !many;
        note.hidden = !many;
        add.hidden = Boolean(app.isSavedBillReadOnly);
        if (!many) { before.replaceChildren(); after.replaceChildren(); return; }
        const live = list.filter(boreHasWork);
        tag.textContent = `${live.length} bore${live.length === 1 ? '' : 's'} · ${n(live.reduce((t, b) => t + b.totalDepth, 0))} ft`;
        openNo.textContent = String(at + 1);
        openName.textContent = `Bore ${at + 1} · ${app.formatINR(boreAmounts(app.rates, app.state, list[at]).total)}`;
        del.setAttribute('aria-label', `Remove bore ${at + 1}`);
        before.replaceChildren(...list.slice(0, at).map((b, i) => closedRow(b, i)));
        after.replaceChildren(...list.slice(at + 1).map((b, i) => closedRow(b, at + 1 + i)));
        paintIcons();
    }
    const orig = app.calculateAndRender.bind(app);
    app.calculateAndRender = (...a) => { const out = orig(...a); try { paint(); } catch (e) { console.warn('[bores]', e); } return out; };
    paint();
    paintIcons();
}
