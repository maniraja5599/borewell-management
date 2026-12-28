// Home of an agent (owner, 23 Dec 2026, canvas "DrillRig for agents" 2): the month's profit and how it is made,
// what to collect, what to pay the rigs, and the pipes in hand. Maths: hireMath.agentMonth.
import { el, openSheet } from '../../ui/sheet.js';
import { slot3d } from '../../ui/icons3d.js';
import { inr } from '../../ui/ledger.js';
import { addMonths, monthLong, thisMonth } from '../money/moneyMath.js';
import { agentMonth } from './hireMath.js';

/** "Profit in December": billed − GST − rig cost − pipes used − other expenses. */
export function profitCard(app, d, month, setMonth) {
    const x = agentMonth({ ...d, month });
    const now = month >= thisMonth();
    const row = (name, value, minus = true) => (value || !minus ? el('div', { class: 'hr-line' }, [el('span', { text: name }), el('strong', { text: `${minus ? '− ' : ''}${inr(value)}` })]) : null);
    const arrow = (text, label, go, off = false) => el('button', { type: 'button', class: 'hm-arrow', 'aria-label': label, text, disabled: off, onclick: go });
    return el('div', { class: 'hm-card hm-mcard hr-month', id: 'agentMonth' }, [
        el('div', { class: 'hm-month' }, [arrow('◀', 'Month before', () => setMonth(addMonths(month, -1))), el('strong', { text: monthLong(month) }), arrow('▶', 'Next month', () => setMonth(addMonths(month, 1)), now)]),
        el('div', { class: 'hr-big' }, [slot3d('hr-ic', 'trending-up', 34), el('span', { text: x.profit < 0 ? 'Loss' : 'Profit' }), el('strong', { class: x.profit < 0 ? 'is-loss' : '', text: inr(Math.abs(x.profit)) })]),
        row(`Billed, ${x.bores} bore${x.bores === 1 ? '' : 's'}`, x.billed, false),
        row('GST', x.gst), row('Rig cost', x.rig), row('My pipes used', x.pipes), row('Other expenses', x.other),
        x.noRig.length ? el('button', { type: 'button', class: 'hr-norig', onclick: () => openNoRig(app, x.noRig) }, [el('span', { text: `${x.noRig.length} bill${x.noRig.length === 1 ? ' has' : 's have'} no rig cost yet. Add it.` }), el('i', { 'aria-hidden': 'true', text: '›' })]) : null
    ].filter(Boolean));
}

function openNoRig(app, bills) {
    if (bills.length === 1) { app.openBillHire(bills[0].id); return; }
    const sheet = openSheet({ title: 'No rig cost yet', sub: 'Tap a bill and choose its rig', ic: 'hand-coins' });
    sheet.body.append(el('div', { class: 'lg-list' }, bills.map((b) => el('button', { type: 'button', class: 'lg-drow', onclick: () => { sheet.close(); app.openBillHire(b.id); } }, [
        el('span', { class: 'lg-dtx' }, [el('strong', { text: b.custName || 'Party' }), el('small', { text: [`#${b.billNo}`, b.custLocation].filter(Boolean).join(' · ') })]), el('span', { class: 'lg-end' }, [el('strong', { text: inr(b.snapshot?.grandTotal) })])
    ]))));
}
