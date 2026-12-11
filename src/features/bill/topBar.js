// New Bill top bar, option B (owner's pick, 11 Dec 2026): "FINAL BILL · #AB-143" over a big total,
// "Advance ₹x · Balance ₹y" under it, Preview + Clear on the right, and four steps
// (Customer · Site · Depth · Pipes) that turn green as they are filled. A grey step is a button that
// goes to that field. The old pieces (doc tag, meta, chips row) stay in the page for the code that
// fills them, hidden by CSS (html.ui-v3 .sticky-live-bar.tb-b).

import { paintIcons } from '../../ui/icon.js';

const r = (v) => Math.round(Number(v) || 0);

function h(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
}

/** Which steps are done, from the bill's state and last result. Pure: unit-tested. */
export function topBarSteps(state = {}, res = {}) {
    const items = Array.isArray(state.extraItems) && state.extraItems.some((it) => Number(it?.rate) > 0);
    return [
        { key: 'customer', label: 'Customer', done: Boolean(String(state.custName || '').trim()), target: 'quickCustSearchInput' },
        { key: 'site', label: 'Site', done: Boolean(String(state.custLocation || '').trim()), target: 'custLocation' },
        { key: 'depth', label: 'Depth', done: r(res.totalDepth ?? state.totalDepth) > 0, target: 'totalDepth' },
        { key: 'pipes', label: 'Pipes', done: r(res.pvc7Length) > 0 || r(res.pvc10Length) > 0 || items, target: 'pvc7Length' }
    ];
}

/** The line under the total. */
export function topBarSub(res, fmt) {
    const total = r(res?.grandTotal);
    if (!(total > 0)) return 'Type depth to start';
    const adv = r(res.advancePaidAmount);
    if (adv > 0) return `Advance ${fmt(adv)} · Balance ${fmt(Math.max(0, r(res.balancePayable)))}`;
    return 'No advance yet';
}

export function initTopBar(app) {
    const bar = document.getElementById('stickyLiveBar');
    const top = bar?.querySelector('.live-bar-top');
    const amount = document.getElementById('liveTotalBannerAmount');
    const clear = document.getElementById('liveClearBillBtn');
    if (!app || !bar || !top || !amount || !clear || bar.classList.contains('tb-b')) return;
    const fmt = (n) => app.formatINR(n);
    bar.classList.add('tb-b');

    // Left: label, total, sub line. Right: Preview + Clear.
    const left = h('div', 'tb-left');
    const label = h('div', 'tb-label');
    const sub = h('div', 'tb-sub');
    left.append(label, amount, sub);
    const right = h('div', 'tb-right');
    const preview = h('button', 'live-clear-btn tb-preview');
    preview.type = 'button';
    preview.setAttribute('aria-label', 'Show the bill preview');
    preview.innerHTML = '<i data-lucide="eye" class="icon-xs"></i><span>Preview</span>';
    // Preview: the tap goes on to the strip, which opens the preview (previewTag.js).
    right.append(preview, clear);
    top.append(left, right);

    // Steps row: a grey step goes to its field; the tap must not open the preview.
    const steps = h('div', 'tb-steps');
    top.after(steps);
    const go = (id) => {
        const t = document.getElementById(id);
        if (!t) return;
        t.scrollIntoView({ behavior: 'smooth', block: 'center' });
        setTimeout(() => t.focus?.(), 350);
    };

    const paint = () => {
        const res = app.lastResult || {};
        const st = app.state || {};
        const doc = (res.docType || st.docType) === 'INVOICE' ? 'FINAL BILL' : 'QUOTATION';
        const no = String(document.getElementById('billNoInput')?.value || '').trim();
        label.textContent = no ? `${doc} · #${no.replace(/^#/, '')}` : doc;
        sub.textContent = topBarSub(res, fmt);
        const has = r(res.grandTotal) > 0;
        preview.hidden = !has;
        steps.replaceChildren(...topBarSteps(st, res).map((s) => {
            const b = h('button', `tb-step${s.done ? ' is-done' : ''}`);
            b.type = 'button';
            b.textContent = s.done ? `✓ ${s.label}` : s.label;
            b.setAttribute('aria-label', s.done ? `${s.label} done` : `Add ${s.label.toLowerCase()}`);
            b.addEventListener('click', (e) => { e.stopPropagation(); go(s.target); });
            return b;
        }));
        steps.hidden = app.isSavedBillReadOnly === true;
    };

    const orig = app.calculateAndRender?.bind(app);
    if (orig) app.calculateAndRender = (...args) => { const out = orig(...args); try { paint(); } catch (e) { console.warn('[topBar]', e); } return out; };
    paint();
    paintIcons();
}
