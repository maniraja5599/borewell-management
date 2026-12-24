// Bills card "Bit / hammer near the end" (13 Dec 2026; 19 Dec: bit = at or below the owner's
// warning size, hammer = past its feet). Sits in the Reminders box; the phone
// reminder sends it too (Low stock, bits & hammers). Tap = Bits & Hammers of that rig.
import { el } from '../../ui/sheet.js';
import { can, visibleRigs, onAccessChange } from '../../cloud/access.js';
import { toolLimits, toolName } from './toolsMath.js';
import { toolFeet, lifeInfo } from './toolLife.js';
import { readTools, openTools, billOfTool } from './toolsUI.js';
import { multiRig } from '../team/rigFilter.js';
import { bitRow, hammerRow, hammerServiceRow } from '../reminders/cardRows.js';
import { hammersDue } from './toolCare.js';
import { toolUsage, lastMm } from '../work/workMath.js';

/** The tools to warn about, most worn first: [{ tool, info, rigName }]. */
export function toolsNearEnd(tools, bills, limits, rigs = []) {
    const feet = toolFeet(tools, bills, { sameRig: billOfTool });
    const name = (id) => rigs.find((r) => r.id === id)?.name || '';
    // Owner 19 Dec 2026: a hammer past its feet (10,000 ft); a bit at or below the owner's warning size.
    const usage = toolUsage(bills);
    return (tools || []).filter((t) => t && (t.status || 'active') === 'active')
        .map((t) => {
            const info = lifeInfo(t, tools, feet, limits);
            const mm = t.tool === 'bit' ? lastMm(t, usage) : null;
            return { tool: t, info, mm, rigName: name(t.rigId), warn: t.tool === 'bit' ? mm !== null && mm <= limits.bitWarnMm : info.warn };
        })
        .filter((x) => x.warn)
        .sort((a, b) => (a.tool.tool === 'bit' ? 0 : 1) - (b.tool.tool === 'bit' ? 0 : 1) || (a.mm ?? 0) - (b.mm ?? 0) || b.info.pct - a.info.pct);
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
        const due = hammersDue(readTools(), app.history || [], every, { sameRig: billOfTool });
        if (!due.length) return;
        const w = due[0];
        const rn = multiRig() ? visibleRigs().find((r) => r.id === w.tool.rigId)?.name : '';
        svcEl.ntRow = hammerServiceRow({ name: toolName(w.tool), since: w.since, rig: rn || '', others: due.length - 1 });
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
        const what = w.tool.tool === 'bit' ? `Bit at your warning size: ${toolName(w.tool)} · ${w.mm} mm`
            : `Hammer past its feet: ${toolName(w.tool)} · ${w.info.used.toLocaleString('en-IN')} of ${w.info.life.toLocaleString('en-IN')} ft`;
        const more = near.length > 1 ? ` · +${near.length - 1} more` : '';
        const said = { name: toolName(w.tool), rig: multiRig() ? w.rigName : '', others: near.length - 1 };
        cardEl.ntRow = w.tool.tool === 'bit' ? bitRow({ ...said, mm: w.mm }) : hammerRow({ ...said, used: w.info.used, life: w.info.life });
        cardEl.replaceChildren(el('span', { 'aria-hidden': 'true', text: '🔩' }), el('span', { class: 'sh-bc-tx', text: `${w.rigName && multiRig() ? `${w.rigName} · ` : ''}${what}${more}` }), el('span', { class: 'sh-bc-go', text: 'Open ›' }));
        cardEl.onclick = () => openTools(app, { rigId: w.tool.rigId, kind: w.tool.tool });
        cardEl.hidden = false;
    };
    const orig = app.switchTab.bind(app);
    app.switchTab = (tabId, ...rest) => { const res = orig(tabId, ...rest); if (tabId === 'tab-history') { try { render(); } catch { /* ignore */ } } return res; };
    window.addEventListener('drillrig:tools-changed', render);
    window.addEventListener('drillrig:tool-saved', render);
    onAccessChange(() => { try { render(); } catch { /* ignore */ } });
    render();
}
