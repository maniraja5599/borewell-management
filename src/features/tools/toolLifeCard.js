// Bills card "Bit / hammer near the end" (13 Dec 2026): an in-use bit or hammer past the warn %
// of its life (feet from the rig's bills, toolLife.js). Sits in the Reminders box; the phone
// reminder sends it too (Low stock, bits & hammers). Tap = Bits & Hammers of that rig.
import { el } from '../../ui/sheet.js';
import { can, visibleRigs, onAccessChange } from '../../cloud/access.js';
import { toolLimits, toolName } from './toolsMath.js';
import { toolFeet, lifeInfo } from './toolLife.js';
import { readTools, openTools } from './toolsUI.js';
import { billRigId, multiRig } from '../team/rigFilter.js';
import { hammersDue } from './toolCare.js';

/** The tools to warn about, most worn first: [{ tool, info, rigName }]. */
export function toolsNearEnd(tools, bills, limits, rigs = []) {
    const feet = toolFeet(tools, bills, { sameRig: (b, t) => t.rigId === 'local' || !multiRig() || billRigId(b) === t.rigId });
    const name = (id) => rigs.find((r) => r.id === id)?.name || '';
    return (tools || []).filter((t) => t && (t.status || 'active') === 'active')
        .map((t) => ({ tool: t, info: lifeInfo(t, tools, feet, limits), rigName: name(t.rigId) }))
        .filter((x) => x.info.warn)
        .sort((a, b) => b.info.pct - a.info.pct);
}

export function initToolLifeCard(app) {
    if (typeof document === 'undefined' || !app) return;
    const anchor = document.getElementById('stockLowCard') || document.getElementById('unitSetupCard');
    if (!anchor) return;
    const cardEl = el('button', { type: 'button', class: 'sh-billcard', id: 'toolLifeCard', hidden: true });
    anchor.insertAdjacentElement('afterend', cardEl);
    // Hammer service due (owner 5-B, 16 Dec 2026): only when the owner set "every N ft".
    const svcEl = el('button', { type: 'button', class: 'sh-billcard', id: 'hammerServiceCard', hidden: true });
    cardEl.insertAdjacentElement('afterend', svcEl);
    const renderSvc = () => {
        svcEl.hidden = true;
        if (!can('stock')) return;
        const every = toolLimits(app.brand).hammerServiceFt;
        const due = hammersDue(readTools(), app.history || [], every, { sameRig: (b, t) => t.rigId === 'local' || !multiRig() || billRigId(b) === t.rigId });
        if (!due.length) return;
        const w = due[0];
        const rn = multiRig() ? visibleRigs().find((r) => r.id === w.tool.rigId)?.name : '';
        svcEl.replaceChildren(el('span', { 'aria-hidden': 'true', text: '🔧' }),
            el('span', { class: 'sh-bc-tx', text: `${rn ? `${rn} · ` : ''}Hammer service due: ${toolName(w.tool)} · ${w.since.toLocaleString('en-IN')} ft since ${w.last ? 'the last service' : 'it was bought'}${due.length > 1 ? ` · +${due.length - 1} more` : ''}` }),
            el('span', { class: 'sh-bc-go', text: 'Open ›' }));
        svcEl.onclick = () => openTools(app, { rigId: w.tool.rigId });
        svcEl.hidden = false;
    };
    const render = () => {
        try { renderSvc(); } catch { /* ignore */ }
        cardEl.hidden = true;
        if (!can('stock')) return;
        const near = toolsNearEnd(readTools(), app.history || [], toolLimits(app.brand), visibleRigs());
        if (!near.length) return;
        const w = near[0];
        const what = `${w.tool.tool === 'bit' ? 'Bit' : 'Hammer'} near the end: ${toolName(w.tool)} · ${w.info.used.toLocaleString('en-IN')} of ${w.info.life.toLocaleString('en-IN')} ft (${w.info.pct}%)`;
        const more = near.length > 1 ? ` · +${near.length - 1} more` : '';
        cardEl.replaceChildren(el('span', { 'aria-hidden': 'true', text: '🔩' }), el('span', { class: 'sh-bc-tx', text: `${w.rigName && multiRig() ? `${w.rigName} · ` : ''}${what}${more}` }), el('span', { class: 'sh-bc-go', text: 'Open ›' }));
        cardEl.onclick = () => openTools(app, { rigId: w.tool.rigId });
        cardEl.hidden = false;
    };
    const orig = app.switchTab.bind(app);
    app.switchTab = (tabId, ...rest) => { const res = orig(tabId, ...rest); if (tabId === 'tab-history') { try { render(); } catch { /* ignore */ } } return res; };
    window.addEventListener('drillrig:tools-changed', render);
    window.addEventListener('drillrig:tool-saved', render);
    onAccessChange(() => { try { render(); } catch { /* ignore */ } });
    render();
}
