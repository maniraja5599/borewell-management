// Re-Bore section (owner's pick, 11 Dec 2026; new look 21 Dec 2026, canvas "New Bill final" F11):
// a short hint, ① Old bore card next to ② "Go down to" (the Depth card), the flushing rate as a
// chip, and three lines under the boxes. Uses the same inputs (#oldBoreDepth, #totalDepth): one
// editor per value.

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
        hammerFt: r(res.hammerFt),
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
    const section = document.getElementById('progDrillingSection');
    const grid = section?.querySelector('.nb-simple-grid');
    const newFt = document.getElementById('rbxNewFt');
    if (!app || !row || !oldIn || !depthIn || !grid || row.dataset.rbx) return;
    row.dataset.rbx = '1';
    const fmt = (n) => app.formatINR(n);

    // ② on the Depth box (Re-Bore only).
    const depthLab = document.querySelector('label[for="totalDepth"]');
    const depthText = depthLab?.textContent || 'Depth';

    // How it is billed: three lines under the boxes (owner, 21 Dec 2026, canvas F11).
    const how = h('div', 'rbx-how');
    how.hidden = true;
    grid.after(how);

    const paint = () => {
        const repair = app.state?.drillingType === 'repair';
        section.classList.toggle('is-rebore', repair);
        if (depthLab) depthLab.textContent = repair ? '② Go down to' : depthText;
        const sp = repair ? reboreSplit(app.boreResult || app.lastResult) : null;
        if (newFt) {
            newFt.hidden = !(sp && sp.newFt > 0);
            newFt.textContent = sp && sp.newFt > 0 ? `New drilling ${sp.newFt} ft` : '';
        }
        how.hidden = !sp;
        if (!sp) return;
        const line = (k, v, cls = '') => `<span class="${cls}">${k}</span><b class="${cls}">${v}</b>`;
        let html = '<div class="rbx-lines">';
        if (sp.flushFt > 0) html += line(`Flushing ${sp.flushFt} ft × ${fmt(sp.rate)}`, fmt(sp.flushCost));
        if (sp.newFt > 0) html += line(`New ${sp.newFt + sp.hammerFt} ft (slab rates)`, fmt(sp.newCost));
        if (sp.total > 0) html += line('Drilling total', fmt(sp.drillTotal), 'is-total');
        html += '</div>';
        if (!(sp.total > 0)) html += '<div class="rbx-warn is-soft">Now type ② Go down to: the final depth after Re-Bore.</div>';
        if (sp.shallower) html += `<div class="rbx-warn">⚠ "Go down to" (${sp.total} ft) is less than the old bore (${sp.old} ft). Only flushing up to ${sp.total} ft is billed. Is that right?</div>`;
        how.innerHTML = html;
    };

    // Re-Bore picked: the cursor goes to ① when it is empty (not on a phone: the keypad opens on tap).
    document.querySelectorAll('#drillingTypeToggle .mini-seg-btn').forEach((btn) => btn.addEventListener('click', () => {
        if (btn.dataset.type === 'repair' && !oldIn.value && !matchMedia('(pointer: coarse)').matches) setTimeout(() => oldIn.focus(), 80);
    }));

    const orig = app.calculateAndRender?.bind(app);
    if (orig) app.calculateAndRender = (...args) => { const out = orig(...args); try { paint(); } catch (e) { console.warn('[rebore]', e); } return out; };
    paint();
}
