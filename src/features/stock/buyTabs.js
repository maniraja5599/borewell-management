// The tabs on top of Add purchase, the same in both forms (stockHub.js, tools/buyBill.js): one picture for each thing,
// bits and hammers apart (owner, 25 Dec 2026).
import { el } from '../../ui/sheet.js';
import { svg3d } from '../../ui/icons3d.js';

export const BUY_TABS = [['pipes', 'Pipes', 'cylinder'], ['bit', 'Bit', 'drill'], ['hammer', 'Hammer', 'hammer'], ['diesel', 'Diesel', 'fuel'], ['items', 'Other', 'package']];

export function buyTabs(on, onPick) {
    return el('div', { class: 'sh-tabs is-pic', role: 'tablist' }, BUY_TABS.map(([k, text, art]) => {
        const p = el('span', { class: 'sh-tab-ic', 'aria-hidden': 'true' });
        p.innerHTML = svg3d(art, 28);
        return el('button', { type: 'button', role: 'tab', class: `sh-tab${on === k ? ' is-on' : ''}`, 'aria-selected': String(on === k), 'data-tab': k, onclick: () => { if (k !== on) onPick(k); } }, [p, el('span', { text })]);
    }));
}
