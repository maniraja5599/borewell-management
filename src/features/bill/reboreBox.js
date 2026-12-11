// Re-Bore section (owner's pick, 11 Dec 2026): an example line, ① Old bore depth (with − / +),
// ② "Go down to" on the Total Depth box, and "How it is billed" (bar + flushing / new drilling
// lines) under the boxes. Uses the same inputs (#oldBoreDepth, #totalDepth): one editor per value.

const r = (v) => Math.round(Number(v) || 0);

function h(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
}

/** Numbers for "How it is billed". Null when there is nothing to show. */
export function reboreSplit(res) {
    if (!res || res.drillingType !== 'repair') return null;
    const total = r(res.totalDepth);
    const old = r(res.oldBoreDepth);
    if (!(total > 0) && !(old > 0)) return null;
    const flushFt = Math.min(old, total || old);
    const details = res.slabDetails || [];
    const flushCost = r(details.filter((d) => d.slabIndex === -1).reduce((a, d) => a + (Number(d.cost) || 0), 0));
    const newCost = r(details.filter((d) => d.slabIndex !== -1).reduce((a, d) => a + (Number(d.cost) || 0), 0));
    return {
        old, total, flushFt,
        newFt: Math.max(0, total - flushFt),
        rate: r(res.oldBoreRate),
        flushCost, newCost,
        drillTotal: flushCost + newCost,
        shallower: old > 0 && total > 0 && total < old
    };
}

export function initReboreBox(app) {
    const row = document.getElementById('oldBoreRow');
    const oldIn = document.getElementById('oldBoreDepth');
    const depthIn = document.getElementById('totalDepth');
    const grid = row?.parentElement?.querySelector('.nb-simple-grid');
    if (!app || !row || !oldIn || !depthIn || !grid || row.dataset.rbx) return;
    row.dataset.rbx = '1';
    row.classList.add('rbx');
    const fmt = (n) => app.formatINR(n);

    // Example line on top.
    const hint = h('div', 'rbx-hint');
    hint.innerHTML = '<b>Re-Bore = clean the old bore, then drill deeper.</b><br>Eg: old bore is 500 ft, you go down to 850 ft → 500 ft flushing + 350 ft new drilling at slab rates.';
    row.prepend(hint);

    // ① label + − / + around the old depth box.
    const lab = row.querySelector('label[for="oldBoreDepth"]');
    if (lab) lab.innerHTML = '① Old bore depth <small class="rbx-sub">already drilled · flushing</small>';
    const wrap = oldIn.closest('.simple-big-input-wrap');
    if (wrap) {
        const step = (n) => {
            const v = Math.max(0, (parseInt(oldIn.value, 10) || 0) + n);
            oldIn.value = v ? String(v) : '';
            oldIn.dispatchEvent(new Event('input', { bubbles: true }));
            oldIn.dispatchEvent(new Event('change', { bubbles: true }));
        };
        const minus = h('button', 'rbx-step', '−');
        minus.type = 'button';
        minus.setAttribute('aria-label', 'Old bore depth − 50');
        minus.addEventListener('click', () => step(-50));
        const plus = h('button', 'rbx-step', '+');
        plus.type = 'button';
        plus.setAttribute('aria-label', 'Old bore depth + 50');
        plus.addEventListener('click', () => step(50));
        wrap.before(minus);
        wrap.after(plus);
        const box = h('div', 'rbx-old');
        minus.before(box);
        box.append(minus, wrap, plus);
    }

    // ② on the Total Depth box (Re-Bore only).
    const depthLab = document.querySelector('label[for="totalDepth"]');
    const depthText = depthLab?.textContent || 'Total Depth (ft)';

    // How it is billed (under the boxes).
    const how = h('div', 'rbx-how');
    how.hidden = true;
    grid.after(how);

    const paint = () => {
        const repair = app.state?.drillingType === 'repair';
        if (depthLab) depthLab.innerHTML = repair ? '② Go down to (ft) <small class="rbx-sub">final depth</small>' : depthText;
        const sp = repair ? reboreSplit(app.lastResult) : null;
        how.hidden = !sp;
        if (!sp) return;
        let html = '<div class="rbx-how-title">HOW IT IS BILLED</div>';
        if (sp.total > 0) {
            html += `<div class="rbx-bar"><span class="rbx-bar-f" style="flex:${Math.max(sp.flushFt, 0)}">${sp.flushFt ? `0–${sp.flushFt} ft · flushing` : ''}</span>`
                + (sp.newFt > 0 ? `<span class="rbx-bar-n" style="flex:${sp.newFt}">${sp.flushFt + 1}–${sp.total} · new</span>` : '')
                + '</div>';
        }
        const line = (k, v, cls = '') => `<span class="${cls}">${k}</span><b class="${cls}">${v}</b>`;
        html += '<div class="rbx-lines">';
        if (sp.flushFt > 0) html += line(`Flushing ${sp.flushFt} ft × ${fmt(sp.rate)}`, fmt(sp.flushCost));
        if (sp.newFt > 0) html += line(`New drilling ${sp.newFt} ft (slab rates)`, fmt(sp.newCost));
        if (sp.total > 0) html += line('Drilling total', fmt(sp.drillTotal), 'is-total');
        html += '</div>';
        if (!(sp.total > 0)) html += '<div class="rbx-warn is-soft">Now type ② Go down to: the final depth after Re-Bore.</div>';
        if (sp.shallower) html += `<div class="rbx-warn">⚠ "Go down to" (${sp.total} ft) is less than the old bore (${sp.old} ft). Only flushing up to ${sp.total} ft is billed. Is that right?</div>`;
        how.innerHTML = html;
    };

    // Re-Bore picked: the cursor goes to ① when it is empty.
    document.querySelectorAll('#drillingTypeToggle .mini-seg-btn').forEach((btn) => btn.addEventListener('click', () => {
        if (btn.dataset.type === 'repair' && !oldIn.value) setTimeout(() => oldIn.focus(), 80);
    }));

    const orig = app.calculateAndRender?.bind(app);
    if (orig) app.calculateAndRender = (...args) => { const out = orig(...args); try { paint(); } catch (e) { console.warn('[rebore]', e); } return out; };
    paint();
}
