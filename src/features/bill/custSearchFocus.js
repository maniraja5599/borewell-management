import { pageScrollTo, pageTop } from '../../ui/pageScroll.js';
// New Bill, phones: while the customer search is being typed in, the keyboard takes half the
// screen. The search box moves to the top and the cards above it (bill type, booking) step
// aside, so the matching customers fill what is left (owner's pick "A", 7 Dec 2026).
const PHONE_MAX = 699;

export function initCustSearchFocus() {
    const input = document.getElementById('quickCustSearchInput');
    const card = document.getElementById('customerCard');
    if (!input || !card || input.dataset.focusMode) return;
    input.dataset.focusMode = '1';
    const root = document.body;
    let offTimer = null;

    const toTop = () => {
        const bar = document.querySelector('.app-header, header');
        const top = card.getBoundingClientRect().top + pageTop() - ((bar?.getBoundingClientRect().height || 0) + 8);
        pageScrollTo({ top: Math.max(0, top), behavior: 'auto' });
    };
    input.addEventListener('focus', () => {
        if (window.innerWidth > PHONE_MAX) return;
        clearTimeout(offTimer);
        root.classList.add('nb-cust-search');
        requestAnimationFrame(toTop);
        setTimeout(toTop, 350); // after the keyboard has opened
    });
    input.addEventListener('blur', () => {
        // a little later, so a tap on a customer row lands before the layout moves back
        clearTimeout(offTimer);
        offTimer = setTimeout(() => {
            if (!root.classList.contains('nb-cust-search')) return;
            root.classList.remove('nb-cust-search');
            // The cards above come back (the agent card is tall), which pushed the next step
            // (Total Depth, focused after a pick) off screen: the page sat on the agent card and
            // looked stuck (10 Dec 2026). Bring the next step back into view.
            const next = document.activeElement;
            const target = next && next !== input && next !== document.body && document.getElementById('tab-bill')?.contains(next) ? next : (document.getElementById('custName')?.value ? card : null);
            if (target) requestAnimationFrame(() => target.scrollIntoView({ block: 'center', behavior: 'auto' }));
        }, 300);
    });
}
