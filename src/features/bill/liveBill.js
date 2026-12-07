// See the bill while making it (owner's pick "A + B", 7 Dec 2026).
//  A · the fixed top bar grows a second line: customer · Advance · Due, and small chips
//      Drill / Casing / Others. Tap still opens the preview (previewTag.js).
//  B · "Bill so far" bar above the bottom menu: total and due; ▴ See bill opens every line
//      and Preview & Save. Hidden while the keyboard is open, in a saved bill's view and
//      on the other tabs. Everything comes from app.lastResult (same numbers as the bill).

const r = (n) => Math.round(Number(n) || 0);

/** The bill's lines in print order: [{ label, amount, kind }] (kind: 'minus' / 'plus' / ''). */
export function billLines(res) {
    if (!res) return [];
    const out = [];
    const add = (label, amount, kind = '') => { if (r(amount) > 0) out.push({ label, amount: r(amount), kind }); };
    if (r(res.oldBoreCost) > 0) add(`Old bore flush ${r(res.oldBoreDepth)} ft`, res.oldBoreCost);
    add(`Drilling ${r(res.totalDepth)} ft`, res.drillingCost);
    add(`7" ${res.pvc7Mode === 'drill' ? 'drilling' : 'casing'} ${r(res.pvc7Length)} ft`, res.pvc7Cost);
    add(`10" casing ${r(res.pvc10Length)} ft`, res.pvc10Cost);
    (res.extraItems || []).forEach((it) => add(it.qty > 0 ? `${it.name} ${it.qty} ${it.unit}` : it.name, it.amount));
    add('Bore bata', res.boreBataCost);
    add('Collar cap', res.collarCapCost);
    add('Transport / survey', res.transportSurveyCost);
    add(String(res.customExtraLabel || '').trim() || 'Extra', res.customExtraAmount);
    add('Discount', res.discountAmount, 'minus');
    add(`GST ${r(res.gstPercentage)}%`, res.gstEnabled ? res.gstAmount : 0, 'plus');
    add('Payment discount', res.paymentDiscount, 'minus');
    return out;
}

/** Chips for the top bar: drilling, casing (7" + 10"), everything else. */
export function billChips(res) {
    if (!res) return [];
    const drill = r(res.drillingCost) + r(res.oldBoreCost);
    const casing = r(res.pvc7Cost) + r(res.pvc10Cost);
    const others = Math.max(0, r(res.grossSubtotal) - drill - casing);
    return [['Drill', drill], ['Casing', casing], ['Others', others]].filter(([, v]) => v > 0);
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
    const money = h('span', 'lb-money');
    const chips = h('div', 'lb-chips');
    top.append(h('div', 'lb-row'), chips);
    top.firstChild.append(who, money);
    inner.appendChild(top);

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
    const go = h('span', 'bsf-go', '▴ See bill');
    head.append(headL, go);
    const list = h('div', 'bsf-lines');
    list.hidden = true;
    sofar.append(h('span', 'bsf-grip'), head, list);
    document.body.appendChild(sofar);

    let open = false;
    const setOpen = (v) => {
        open = v;
        list.hidden = !v;
        sofar.classList.toggle('is-open', v);
        head.setAttribute('aria-expanded', String(v));
        go.textContent = v ? '▾ Hide' : '▴ See bill';
    };
    head.addEventListener('click', () => { setOpen(!open); paint(); });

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
            const adv = r(res.advancePaidAmount);
            const bal = r(res.balancePayable);
            who.textContent = String(app.state?.custName || '').trim() || 'No customer yet';
            money.replaceChildren(
                ...(adv > 0 ? [h('span', 'lb-adv', `Adv ${fmt(adv)}`)] : []),
                h('span', bal > 0 ? 'lb-due' : 'lb-paid', bal > 0 ? `Due ${fmt(bal)}` : 'Paid')
            );
            chips.replaceChildren(...billChips(res).map(([k, v]) => h('span', 'lb-chip', `${k} ${fmt(v)}`)));
        }
        const show = visibleNow();
        sofar.hidden = !show;
        document.body.classList.toggle('has-bill-so-far', show);
        if (!show) { if (open) setOpen(false); return; }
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
        amt.textContent = fmt(res.grandTotal);
        const bal = r(res.balancePayable);
        due.textContent = r(res.advancePaidAmount) > 0 ? (bal > 0 ? `· Due ${fmt(bal)}` : '· Paid') : '';
        if (open || !list.childElementCount) {
            const rows = billLines(res).map((l) => {
                const row = h('div', `bsf-line${l.kind ? ` is-${l.kind}` : ''}`);
                row.append(h('span', 'bsf-l', l.label), h('b', 'bsf-a', `${l.kind === 'minus' ? '− ' : ''}${fmt(l.amount)}`));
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
        }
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
