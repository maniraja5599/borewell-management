// New Bill: "＋ Advance" / "＋ Discount" chips just above Preview & Save (owner picked A on canvas,
// 12 Dec 2026: the two were hidden behind one "Advance" button). They open the same Discount &
// Advance drawer and focus its box — one box per value; with an amount a chip reads
// "Advance ₹20,000 ✕" and ✕ clears that box. The old button is hidden by CSS.
const $ = (id) => document.getElementById(id);
const rupee = (n) => '₹' + Math.round(Math.abs(Number(n) || 0)).toLocaleString('en-IN');
const num = (id) => parseFloat($(id)?.value) || 0;

export function chipText(label, value) {
    return value > 0 ? `${label} ${rupee(value)}` : `＋ ${label}`;
}

export function initAdvDiscChips(app) {
    const bar = $('proceedToPreviewBar');
    if (typeof document === 'undefined' || !app || !bar || $('advDiscChips')) return;
    const row = document.createElement('div');
    row.className = 'nb-ad-chips';
    row.id = 'advDiscChips';
    const chips = [['advancePaidAmount', 'Advance'], ['discountAmount', 'Discount']].map(([field, label]) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'nb-ad-chip';
        b.dataset.field = field;
        const txt = document.createElement('span');
        txt.className = 'nb-ad-txt';
        const x = document.createElement('span');
        x.className = 'nb-ad-x';
        x.textContent = '✕';
        x.setAttribute('aria-label', `Clear ${label.toLowerCase()}`);
        b.append(txt, x);
        b.addEventListener('click', (e) => {
            const input = $(field);
            if (!input) return;
            if (e.target === x) {
                input.value = '';
                input.dispatchEvent(new Event('input', { bubbles: true }));
                input.dispatchEvent(new Event('change', { bubbles: true }));
                paint();
                return;
            }
            // Each chip opens only its own box (owner, 13 Dec 2026): Advance shows the advance box and
            // the balance due, Discount only the discount box. Tapping the open one again closes it.
            const dr = $('extraChargesDrawer');
            if (!dr) return;
            const mode = field === 'advancePaidAmount' ? 'advance' : 'discount';
            const open = dr.style.display !== 'none';
            if (open && dr.dataset.only === mode) { dr.style.display = 'none'; return; }
            dr.dataset.only = mode;
            const head = dr.querySelector('.sheet-head h4 span');
            if (head) head.textContent = mode === 'advance' ? 'Advance paid' : 'Discount';
            if (!open) $('extraChargesToggleBtn')?.click();
            setTimeout(() => { input.scrollIntoView({ behavior: 'smooth', block: 'center' }); input.focus(); input.select?.(); }, 80);
        });
        return { b, txt, x, field, label };
    });
    row.append(...chips.map((c) => c.b));
    // Mark the two boxes so the drawer can show one at a time.
    $('advancePaidAmount')?.closest('.field-group')?.classList.add('ad-adv-group');
    $('discountAmount')?.closest('.field-group')?.classList.add('ad-disc-group');
    bar.before(row);
    function paint() {
        // Only once the bill boxes show (a customer is picked): before that the boxes are hidden.
        const formShown = $('progCasingSection')?.style.display !== 'none' && $('totalDepth')?.offsetParent !== null;
        row.style.display = getComputedStyle(bar).display === 'none' || !formShown ? 'none' : '';
        for (const c of chips) {
            const v = num(c.field);
            const locked = c.field === 'advancePaidAmount' && $('advancePaidAmount')?.disabled;
            c.b.classList.toggle('is-set', v > 0);
            c.txt.textContent = chipText(c.label, v);
            c.x.hidden = !(v > 0) || locked;
        }
    }
    const orig = app.syncProgressiveBillSections?.bind(app);
    if (orig) app.syncProgressiveBillSections = (...a) => { const r = orig(...a); try { paint(); } catch { /* never break the bill */ } return r; };
    let raf = 0;
    const later = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { try { paint(); } catch { /* ignore */ } }); };
    const form = $('tab-bill');
    form?.addEventListener('input', later);
    form?.addEventListener('change', later);
    form?.addEventListener('click', later);
    paint();
}
