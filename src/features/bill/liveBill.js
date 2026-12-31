// See the bill while making it (owner's pick "A + B", 7 Dec 2026).
//  A · the fixed top bar grows a second line: customer · Advance · Due, and small chips
//      Drill / Casing / Others. Tap still opens the preview (previewTag.js).
//  B · "Bill so far" bar above the bottom menu: total and due; ▴ See bill opens every line
//      and Preview & Save. Hidden while the keyboard is open, in a saved bill's view and
//      on the other tabs. Everything comes from app.lastResult (same numbers as the bill).

import { bataNote, billFeet, savedBores } from '../../core/bores.js';

const r = (n) => Math.round(Number(n) || 0);

/** The bill's lines in print order: [{ label, amount, kind }] (kind: 'minus' / 'plus' / ''). */
export function billLines(res) {
    if (!res) return [];
    const out = [];
    const add = (label, amount, kind = '', sub = '') => { if (r(amount) > 0) out.push({ label, amount: r(amount), kind, ...(sub ? { sub } : {}) }); };
    // Small working line under a row (owner, 7 Dec 2026): slab feet × rate, pipe feet × rate.
    const slabs = (res.slabDetails || []).filter((x) => r(x.depth) > 0);
    const slabSub = slabs.map((x) => `${x.slabIndex === -1 ? 'flush ' : ''}${r(x.depth)}×₹${r(x.rate)}`).join(' + ');
    if (r(res.oldBoreCost) > 0) add(`Old bore flush ${r(res.oldBoreDepth)} ft`, res.oldBoreCost);
    add(`Drilling ${r(billFeet(res))} ft`, res.drillingCost, '', slabSub);
    // Slab table rows (owner, 7 Dec 2026: same as under Drilling & Casing).
    const dr = out.find((x) => x.label.startsWith('Drilling '));
    if (dr && slabs.length) dr.slabs = slabs.map((x) => ({
        range: x.slabIndex === -1 ? 'Flushing' : String(x.range || '').replace(/\s*\(Flush\)/i, '').replace(/\s*ft$/i, '').replace(/^0+(?=\d)/, ''),
        feet: r(x.depth), rate: r(x.rate), cost: r(x.cost ?? x.depth * x.rate)
    }));
    add(`7" ${res.pvc7Mode === 'drill' ? 'drilling' : 'casing'} ${r(res.pvc7Length)} ft`, res.pvc7Cost, '', `${r(res.pvc7Length)}×₹${r(res.pvc7Rate)}`);
    add(`10" casing ${r(res.pvc10Length)} ft`, res.pvc10Cost, '', `${r(res.pvc10Length)}×₹${r(res.pvc10Rate)}`);
    (res.extraItems || []).forEach((it) => add(it.qty > 0 ? `${it.name} ${it.qty} ${it.unit}` : it.name, it.amount));
    add(`Bore bata${bataNote(res) ? ` ${bataNote(res)}` : ''}`, res.boreBataCost);
    add('Collar cap', res.collarCapCost);
    add('Transport / survey', res.transportSurveyCost);
    add(String(res.customExtraLabel || '').trim() || 'Extra', res.customExtraAmount);
    add('Discount', res.discountAmount, 'minus');
    add(`GST ${r(res.gstPercentage)}%`, res.gstEnabled ? res.gstAmount : 0, 'plus');
    add('Payment discount', res.paymentDiscount, 'minus');
    return out;
}

/** Chips for the top bar: feet, not money (owner, 7 Dec 2026: only the total is an amount). */
export function billChips(res) {
    if (!res) return [];
    const n = savedBores(res).length;
    return [
        [n ? `${n} bores` : 'Drill', r(billFeet(res))],
        ['5"', r(res.pvc5Length)],
        [res.pvc7Mode === 'drill' ? '7" drill' : '7"', r(res.pvc7Length)],
        ['10"', r(res.pvc10Length)],
        ['Old bore', r(res.oldBoreDepth)]
    ].filter(([, v]) => v > 0).map(([k, v]) => `${k} ${v} ft`);
}

function h(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
}

export function initLiveBill(app) {
    const bar = document.getElementById('stickyLiveBar');
    const inner = bar?.querySelector('.live-bar-inner');
    const tab = document.getElementById('tab-bill');
    if (!app || !bar || !inner || !tab || document.getElementById('billSoFar')) return;
    const fmt = (n) => app.formatINR(n);

    // ---- A: second line + chips in the top bar
    const top = h('div', 'lb-more');
    const who = h('span', 'lb-who');
    const chips = h('div', 'lb-chips');
    top.append(h('div', 'lb-row'));
    top.firstChild.append(chips, who);
    inner.appendChild(top);

    // ---- Bore bata in sight on New Bill (it was only inside the rates panel). Same value as that box.
    // New look 21 Dec 2026 (canvas F06): "Bore bata · Per bore · ₹500 steps" with − / +; a finger
    // tap on the amount opens the keypad box (drillPad.js).
    const realBata = document.getElementById('billBoreBataInput');
    const bataRow = h('div', 'nb-bata-row');
    const bataLbl = h('label', 'nb-bata-lbl');
    bataLbl.htmlFor = 'nbBataQuick';
    bataLbl.append(h('strong', '', 'Bore bata'), h('small', '', 'Per bore'));
    const bataBox = h('span', 'nb-bata-box');
    const bataIn = h('input');
    // Text box so the amount reads "2,000" (owner 21 Dec 2026); only digits go into the bill.
    const finger = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
    Object.assign(bataIn, { id: 'nbBataQuick', type: 'text', maxLength: 9, inputMode: finger ? 'none' : 'numeric', autocomplete: 'off' });
    const bataShow = (v) => { const n = String(v || '').replace(/\D/g, ''); return n ? Number(n).toLocaleString('en-IN') : ''; };
    bataIn.setAttribute('aria-label', 'Bore bata amount for this bill');
    bataBox.append(h('span', 'nb-bata-rs', '₹'), bataIn);
    const bataStep = (d, text) => {
        const b = h('button', 'nb-bata-step', text);
        b.type = 'button';
        b.setAttribute('aria-label', `Bore bata ${d > 0 ? '+' : '−'} ₹500`);
        b.addEventListener('click', () => {
            if (!realBata) return;
            realBata.value = String(Math.max(0, (Number(realBata.value) || 0) + d));
            realBata.dispatchEvent(new Event('input', { bubbles: true }));
        });
        return b;
    };
    const bataMinus = bataStep(-500, '−');
    const bataPlus = bataStep(500, '+');
    bataRow.append(bataLbl, bataMinus, bataBox, bataPlus);
    const slab = document.getElementById('liveSlabAccordion');
    if (realBata && slab) {
        slab.after(bataRow);
        bataIn.addEventListener('input', () => {
            realBata.value = bataIn.value.replace(/\D/g, '');
            realBata.dispatchEvent(new Event('input', { bubbles: true }));
        });
        bataIn.addEventListener('change', () => realBata.dispatchEvent(new Event('change', { bubbles: true })));
        let tap = null;
        bataIn.addEventListener('touchstart', (e) => { const t = e.touches[0]; tap = t ? { x: t.clientX, y: t.clientY } : null; }, { passive: true });
        bataIn.addEventListener('touchend', (e) => {
            const t = e.changedTouches[0];
            if (!tap || !t || Math.abs(t.clientX - tap.x) > 14 || Math.abs(t.clientY - tap.y) > 14 || !app.openDrillPad) return;
            e.preventDefault();
            bataIn.blur();
            app.openDrillPad('billBoreBataInput');
        });
        // a slow / wobbly finger tap still opens the keypad, never the phone keyboard
        bataIn.addEventListener('click', () => {
            if (!finger || !app.openDrillPad || document.querySelector('.dp-sheet')) return;
            bataIn.blur();
            app.openDrillPad('billBoreBataInput');
        });
        bataIn.addEventListener('blur', () => { bataIn.value = bataShow(realBata.value); });
    }
    function paintBata() {
        if (!realBata || document.activeElement === bataIn) return;
        const shown = bataShow(realBata.value);
        if (bataIn.value !== shown) bataIn.value = shown;
        bataRow.hidden = app.isSavedBillReadOnly === true;
    }

    // ---- B: "Bill so far" above the bottom menu
    const sofar = h('div', 'bill-so-far');
    sofar.id = 'billSoFar';
    sofar.setAttribute('role', 'region');
    sofar.setAttribute('aria-label', 'Bill so far');
    const head = h('button', 'bsf-head');
    head.type = 'button';
    head.setAttribute('aria-expanded', 'false');
    const headL = h('span', 'bsf-left');
    const lbl = h('span', 'bsf-lbl', 'Bill so far');
    const amt = h('strong', 'bsf-total');
    const due = h('span', 'bsf-due');
    headL.append(lbl, h('span', 'bsf-amts'));
    headL.lastChild.append(amt, due);
    // A round arrow instead of "See bill" text: up = open, it turns over when open.
    const go = h('span', 'bsf-go');
    go.setAttribute('aria-hidden', 'true');
    go.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="m6 15 6-6 6 6"/></svg>';
    head.setAttribute('aria-label', 'Bill so far: show all lines');
    head.append(headL, go);
    const list = h('div', 'bsf-lines');
    list.setAttribute('aria-hidden', 'true');
    const grip = h('span', 'bsf-grip');
    sofar.append(grip, head, list);
    document.body.appendChild(sofar);

    // Open / close slowly; the lines can also be pulled up and pushed down with a finger.
    let open = false;
    const fullH = () => list.scrollHeight;
    const setOpen = (v) => {
        open = v;
        if (v) paint();
        sofar.classList.add('is-anim');
        list.style.maxHeight = v ? `${Math.min(fullH(), maxLines())}px` : '0px';
        sofar.classList.toggle('is-open', v);
        head.setAttribute('aria-expanded', String(v));
        head.setAttribute('aria-label', v ? 'Bill so far: hide lines' : 'Bill so far: show all lines');
        list.setAttribute('aria-hidden', String(!v));
    };
    const maxLines = () => Math.max(160, Math.min(window.innerHeight * 0.5, 380));
    let drag = null;
    let moved = false;
    let lastUp = 0;
    const onDown = (e) => {
        if (e.button !== undefined && e.button !== 0) return;
        if (!open) paint(); // lines ready to be pulled into view
        drag = { y: e.clientY, start: open ? list.getBoundingClientRect().height : 0 };
        moved = false;
        sofar.classList.remove('is-anim');
        sofar.classList.add('is-drag');
    };
    const onMove = (e) => {
        if (!drag) return;
        const dy = drag.y - e.clientY; // up = positive
        if (Math.abs(dy) > 6) moved = true;
        if (!moved) return;
        e.preventDefault();
        const hgt = Math.max(0, Math.min(Math.min(fullH(), maxLines()), drag.start + dy));
        list.style.maxHeight = `${hgt}px`;
    };
    const onUp = (e) => {
        if (!drag) return;
        const dy = drag.y - (e.clientY ?? drag.y);
        const was = open;
        drag = null;
        lastUp = Date.now();
        sofar.classList.remove('is-drag');
        if (!moved) { setOpen(!was); return; } // a tap
        if (dy > 40) setOpen(true);
        else if (dy < -40) setOpen(false);
        else setOpen(was);
    };
    for (const t of [grip, head]) {
        t.addEventListener('pointerdown', onDown);
        t.style.touchAction = 'none';
    }
    window.addEventListener('pointermove', onMove, { passive: false });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    // A finger tap was handled on pointerup; a click with no finger before it (keyboard) toggles here.
    head.addEventListener('click', (e) => { e.preventDefault(); if (Date.now() - lastUp > 400) setOpen(!open); });

    const visibleNow = () => {
        const res = app.lastResult;
        return Boolean(res && r(res.grandTotal) > 0
            && tab.classList.contains('active')
            && !app.isSavedBillReadOnly
            && !document.body.classList.contains('keyboard-open'));
    };

    const paint = () => {
        const res = app.lastResult;
        const has = Boolean(res && r(res.grandTotal) > 0);
        bar.classList.toggle('lb-on', has);
        if (has) {
            who.textContent = String(app.state?.custName || '').trim();
            chips.replaceChildren(...billChips(res).map((t) => h('span', 'lb-chip', t)));
        }
        const show = visibleNow();
        sofar.hidden = !show;
        document.body.classList.toggle('has-bill-so-far', show);
        if (!show) { if (open) setOpen(false); paintBata(); return; }
        // Sit right on top of the bottom menu, whatever its height on this phone.
        // Above the menu AND its round New Bill button, which sticks up out of the menu.
        const nav = document.querySelector('.bottom-nav');
        let barTop = window.innerHeight;
        let peak = window.innerHeight;
        if (nav && getComputedStyle(nav).display !== 'none') {
            barTop = nav.getBoundingClientRect().top;
            for (const e of nav.querySelectorAll('*')) {
                const b = e.getBoundingClientRect();
                if (b.height > 0 && b.width > 0) peak = Math.min(peak, b.top);
            }
        }
        // The white bar runs down to the menu; its text stays above the round button.
        sofar.style.bottom = `${Math.max(0, Math.round(window.innerHeight - barTop))}px`;
        sofar.style.paddingBottom = `${Math.max(8, Math.round(barTop - Math.min(peak, barTop)) + 6)}px`;
        document.documentElement.style.setProperty('--bsf-h', `${Math.round(sofar.getBoundingClientRect().height || 56)}px`);
        // One amount, the net after discount and advance, like Preview & Save (owner, 21 Dec 2026).
        // The lines under ▴ still show Total, Advance and Balance.
        amt.textContent = fmt(Math.max(0, r(res.balancePayable)));
        due.textContent = '';
        if (true) {
            const rows = billLines(res).map((l) => {
                const row = h('div', `bsf-line${l.kind ? ` is-${l.kind}` : ''}`);
                const lab = h('span', 'bsf-l', l.label);
                if (l.slabs) {
                    const wrap = h('div', 'bsf-slabs');
                    const head = h('div', 'bsf-slab is-head');
                    ['Drilling', 'Feet', 'Rate', 'Amount'].forEach((t) => head.append(h('span', '', t)));
                    wrap.append(head);
                    l.slabs.forEach((x) => {
                        const sr = h('div', 'bsf-slab');
                        sr.append(h('span', '', x.range), h('span', '', String(x.feet)), h('span', '', `₹${x.rate}`), h('span', '', fmt(x.cost)));
                        wrap.append(sr);
                    });
                    const tot = h('div', 'bsf-line is-sum');
                    tot.append(h('span', 'bsf-l', `Total drilling ${r(billFeet(res))} ft`), h('b', 'bsf-a', fmt(l.amount)));
                    wrap.append(tot);
                    return wrap;
                }
                if (l.sub) lab.append(h('small', 'bsf-sub', l.sub));
                row.append(lab, h('b', 'bsf-a', `${l.kind === 'minus' ? '− ' : ''}${fmt(l.amount)}`));
                return row;
            });
            const total = h('div', 'bsf-line is-total');
            total.append(h('span', 'bsf-l', 'Total'), h('b', 'bsf-a', fmt(res.grandTotal)));
            rows.push(total);
            if (r(res.advancePaidAmount) > 0) {
                const a = h('div', 'bsf-line is-minus');
                a.append(h('span', 'bsf-l', 'Advance'), h('b', 'bsf-a', `− ${fmt(res.advancePaidAmount)}`));
                const b = h('div', 'bsf-line is-due');
                b.append(h('span', 'bsf-l', 'Balance'), h('b', 'bsf-a', fmt(res.balancePayable)));
                rows.push(a, b);
            }
            const save = h('button', 'bsf-save', 'Preview & Save');
            save.type = 'button';
            save.addEventListener('click', () => { setOpen(false); document.getElementById('openBillPreviewBtn')?.click(); });
            list.replaceChildren(...rows, save);
            if (open && !drag) list.style.maxHeight = `${Math.min(fullH(), maxLines())}px`;
        }
        paintBata();
    };

    let queued = false;
    const later = () => {
        if (queued) return;
        queued = true;
        requestAnimationFrame(() => { queued = false; try { paint(); } catch (e) { console.warn('[liveBill]', e); } });
    };
    for (const name of ['calculateAndRender', 'switchTab', 'updateSavedBillViewModeUI']) {
        const orig = app[name]?.bind(app);
        if (!orig) continue;
        app[name] = (...args) => { const out = orig(...args); later(); return out; };
    }
    new MutationObserver(later).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    new MutationObserver(later).observe(tab, { attributes: true, attributeFilter: ['class'] });
    window.addEventListener('resize', later);
    later();
}
