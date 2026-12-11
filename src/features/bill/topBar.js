// New Bill top bar, option B (owner's pick, 11 Dec 2026): "FINAL BILL · #AB-143" over a big total,
// "Advance ₹x · Balance ₹y" under it, then the bill date (− / + / tap = calendar, B2), Preview +
// Clear on the right. (The Customer · Site · Depth steps were taken out, owner, 11 Dec 2026.) The old pieces (doc tag, meta, chips row) stay in the page for the code that
// fills them, hidden by CSS (html.ui-v3 .sticky-live-bar.tb-b).

import { paintIcons } from '../../ui/icon.js';

const r = (v) => Math.round(Number(v) || 0);

function h(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
}

/** Tag beside the date. days = today minus the bill date (negative = after today). */
export function dateTag(days) {
    if (days === 0) return 'TODAY';
    if (days === 1) return 'YESTERDAY';
    if (days === -1) return 'TOMORROW';
    if (days < -1) return `IN ${-days} DAYS`;
    return '';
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

    // Date (B2, owner's pick, 11 Dec 2026): − / + move one day, tapping the date opens the calendar.
    // It edits the bill's own date box (#billDateInput), so there is one date only. A date after today
    // is allowed (owner, 11 Dec 2026) but shows red with a warning line, and saving asks once.
    const realDate = document.getElementById('billDateInput');
    const dateBox = h('div', 'tb-date');
    const minus = h('button', 'tb-date-step', '−');
    minus.type = 'button';
    minus.setAttribute('aria-label', 'Day before');
    const plus = h('button', 'tb-date-step', '+');
    plus.type = 'button';
    plus.setAttribute('aria-label', 'Next day');
    const mid = h('label', 'tb-date-mid');
    const dTxt = h('span', 'tb-date-txt');
    const dTag = h('span', 'tb-date-tag');
    const pick = h('input', 'tb-date-pick');
    pick.type = 'date';
    pick.setAttribute('aria-label', 'Change bill date');
    mid.innerHTML = '<i data-lucide="calendar" class="icon-xs"></i>';
    mid.append(dTxt, dTag, pick);
    dateBox.append(minus, mid, plus);
    const warn = h('div', 'tb-date-warn', '⚠ Date is after today. Check before saving.');
    warn.hidden = true;
    left.append(dateBox, warn);
    // None of these taps may open the preview (the strip opens it).
    dateBox.addEventListener('click', (e) => e.stopPropagation());
    const ymd = (d) => (typeof app.toLocalYMD === 'function' ? app.toLocalYMD(d) : d.toISOString().slice(0, 10));
    const today = () => ymd(new Date());
    const setDate = (v) => {
        if (!realDate || !v) return;
        const val = v;
        if (realDate.value === val) return;
        realDate.value = val;
        realDate.dispatchEvent(new Event('input', { bubbles: true }));
        realDate.dispatchEvent(new Event('change', { bubbles: true }));
        app.calculateAndRender?.();
    };
    const shift = (n) => {
        const cur = realDate?.value || today();
        const [y, m, d] = cur.split('-').map(Number);
        setDate(ymd(new Date(y, m - 1, d + n)));
    };
    minus.addEventListener('click', () => shift(-1));
    plus.addEventListener('click', () => shift(1));
    pick.addEventListener('change', () => setDate(pick.value));

    const paintDate = () => {
        const t = today();
        const v = realDate?.value || t;
        const [y, m, d] = v.split('-').map(Number);
        const dt = new Date(y, m - 1, d);
        const [ty, tm, td] = t.split('-').map(Number);
        const days = Math.round((new Date(ty, tm - 1, td) - dt) / 86400000);
        dTxt.textContent = dt.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', ...(y !== ty ? { year: 'numeric' } : {}) });
        dTag.textContent = dateTag(days);
        dTag.hidden = !dTag.textContent;
        dateBox.classList.toggle('is-changed', days > 0);
        dateBox.classList.toggle('is-future', days < 0);
        warn.hidden = !(days < 0);
        pick.value = v;
        const ro = app.isSavedBillReadOnly === true;
        minus.disabled = ro;
        pick.disabled = ro;
        plus.disabled = ro;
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
        paintDate();
    };

    const orig = app.calculateAndRender?.bind(app);
    if (orig) app.calculateAndRender = (...args) => { const out = orig(...args); try { paint(); } catch (e) { console.warn('[topBar]', e); } return out; };
    paint();
    paintIcons();
}
