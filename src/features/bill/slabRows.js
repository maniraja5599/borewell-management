// The drilling rows of a bill paper: one list for the live receipt and the saved bill's paper.
// Several bores: "Bore 1 · 200 ft  ₹30,000" and its slabs under it (owner, 23 Dec 2026).
import { plainRange, slabGroups } from '../../core/bores.js';

export function slabRowsHtml(snap, inr, esc) {
    return slabGroups(snap).map((g) => (g.n ? `<div class="slab-row bore-head">
                    <span class="s-range">Bore ${g.n} · ${esc(g.depth)} ft</span>
                    <span class="s-cost">${inr(g.cost)}</span>
                </div>` : '') + g.slabs.map((s) => `
                <div class="slab-row">
                    <span class="s-range">${s.slabIndex === -1 ? 'Flushing' : 'Drilling'} ${esc(plainRange(s.range).replace(/\s*\(Flush\)/i, '').replace(/^0+(?=\d)/, '').replace(/\s*ft$/i, ''))}</span>
                    <span class="s-feet">${esc(s.depth)}</span>
                    <span class="s-rate">₹${esc(s.rate)}</span>
                    <span class="s-cost">${inr(s.cost)}</span>
                </div>
            `).join('')).join('');
}
