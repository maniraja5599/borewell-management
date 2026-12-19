// Keyboard shortcuts for computers (9 Dec 2026). Only when a real keyboard + mouse is used on a wide
// screen, never while typing in a box or when a popup is open. They only click the existing menu
// buttons / focus the existing search boxes, so nothing here changes bills or data.
const KEYS = { h: 'tab-home', n: 'tab-bill', b: 'tab-history', c: 'tab-customers', r: 'tab-rates', m: 'tab-brand' };
const SEARCH = { 'tab-history': 'historySearchInput', 'tab-customers': 'crmSearchInput', 'tab-bill': 'quickCustSearchInput' };
const wide = () => window.matchMedia('(min-width: 1100px) and (pointer: fine)').matches;

function popupOpen() {
    return [...document.querySelectorAll('[id$="ModalOverlay"], [id$="Popup"], .cust-popup-backdrop, [role="dialog"]')]
        .some((m) => getComputedStyle(m).display !== 'none' && !m.hidden && m.getBoundingClientRect().width > 0);
}

export function initDesktopKeys() {
    for (const [k, tab] of Object.entries(KEYS)) {
        document.querySelector(`.bottom-nav .b-nav-item[data-tab="${tab}"]`)?.setAttribute('data-key', k.toUpperCase());
    }
    document.addEventListener('keydown', (e) => {
        if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || !wide()) return;
        const t = e.target;
        if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
        if (popupOpen()) return;
        const key = e.key.toLowerCase();
        if (KEYS[key]) {
            const btn = document.querySelector(`.bottom-nav .b-nav-item[data-tab="${KEYS[key]}"]`);
            if (!btn) return;
            e.preventDefault();
            btn.click();
        } else if (key === '/') {
            const active = document.querySelector('.tab-panel.active')?.id;
            const box = document.getElementById(SEARCH[active]);
            if (!box || box.offsetParent === null) return;
            e.preventDefault();
            box.focus();
        }
    });
}
