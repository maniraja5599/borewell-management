// Work details: the bit's page and the hammer's page (canvas "Bit and hammer", 23 Dec 2026; each on its own since
// 25 Dec 2026: bit and hammer are never in one place).
// Bit card: Change (the list, biggest size first), size − / +, small bar 165 → 158 mm, "+ Bit changed in
// this bore". Hammer card: Change, feet out of 10,000, "+ Hammer changed in this bore"; the hammer picked
// once stays for the next bores. Changed ones: a parts bar with each one's own feet of this bore.
// Feet shown = every other bore + this one, as it is picked now.
// OB hammer (owner, 30 Dec 2026): its own page; it drills the casing pipe feet of the bill, the hammer and the bit what is
// below them. Nothing is typed for it.
// Size (owner, 29 Dec 2026): a bit used before starts 0.5 mm smaller than at its last bore and never goes above that
// size: + stops there, and a bigger number typed asks "Use 163 mm" or "165 mm is right" before Done or Save.
import { el } from '../../ui/sheet.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { slot3d } from '../../ui/icons3d.js';
import { readTools, billOfTool } from '../tools/toolsUI.js';
import { pickTool, addTool, bitBar, hammerBar } from '../tools/toolPick.js';
import { toolFeet, hammerMax } from '../tools/toolLife.js';
import { KINDS, NEW_BIT_MM, isKind, shortDate, shortName } from '../tools/toolsMath.js';
import { bitAround, boreSegments, cleanWork, halfMm, mmIssue, nextMm, workRuns } from './workMath.js';

const ft = (n) => Math.round(Number(n) || 0).toLocaleString('en-IN');
const COLORS = ['#15803d', '#5b9bd5', '#d97706', '#7c3aed', '#0f766e', '#be123c', '#475569', '#a16207'];

/**
 * toolStep({ app, bill, d, limits, tools(), here(t), lastHammer, rigId, canChange, render })
 *   → { card(kind), problem(kind), choose(kind), ran(id), sizes(id, i), sizeAt(id, i), cased, span(kind) }  kind = 'bit' | 'hammer' | 'ob'.
 *   d.bits / d.hammerId / d.hammer2Id / d.hammerChangeFt / d.obHammerId are changed in place.
 */
export function toolStep({ app, bill, d, limits, tools, here, lastHammer = '', rigId = null, canChange = false, render }) {
    const snap = bill.snapshot || {};
    const total = Number(snap.totalDepth) || 0;
    const byId = (id) => readTools().find((t) => t.id === id);
    let rest = null; // feet from every other bore, read once (again after a bit was added or taken out)
    const segs = () => boreSegments({ snapshot: snap, work: cleanWork({ ...(bill.work || {}), ...d, hammerChangeFt: d.hammer2Id ? d.hammerChangeFt : '' }) });
    const runs = workRuns({ snapshot: snap, work: bill.work });
    const sum = (f) => Math.round(runs.reduce((n, r) => n + f(r), 0));
    const cased = sum((r) => r.casing); // feet with casing pipe: the OB hammer's
    const newFt = sum((r) => r.to - r.from); // the hammer's and the bit's
    const startFt = () => runs[0]?.from || 0;
    /** "100 to 620 ft: 520 ft" · "Casing 0 to 100 ft: 100 ft" · several bores: "480 ft in 3 bores". */
    const span = (kind) => {
        const n = kind === 'ob' ? runs.filter((r) => r.casing).length : runs.length;
        const feet = kind === 'ob' ? cased : newFt;
        const from = kind === 'ob' ? startFt() - cased : startFt();
        const text = runs.length > 1 ? `${ft(feet)} ft in ${n} bore${n === 1 ? '' : 's'}` : `${ft(from)} to ${ft(from + feet)} ft: ${ft(feet)} ft`;
        return kind === 'ob' ? `Casing${runs.length > 1 ? ':' : ''} ${text}` : text;
    };
    const ran = (id) => {
        rest = rest || toolFeet(readTools(), (app.history || []).filter((b) => b.id !== bill.id), { sameRig: billOfTool });
        return Math.round((rest[id]?.feet || 0) + segs().filter((s) => s.toolId === id).reduce((n, s) => n + s.ft, 0));
    };
    const known = new Map(); // bit → its sizes around this bore, read from the bills once
    const around = (id) => { if (!known.has(id)) known.set(id, byId(id) ? bitAround(app.history, byId(id), bill) : { before: null, after: null, top: null }); return known.get(id); };
    /** The sizes of a bit around its place i in this bore. Used already earlier in this bore: that size is the one before. */
    const sizes = (id, i) => {
        const a = around(id);
        const mine = d.bits.slice(0, i).filter((b) => b.toolId === id && halfMm(b.mm) !== null).pop();
        return mine ? { ...a, before: { mm: halfMm(mine.mm), kind: 'here', ran: true }, top: halfMm(mine.mm) } : a;
    };
    const sizeAt = (id, i) => nextMm(sizes(id, i)) ?? limits.newBitMm ?? NEW_BIT_MM['6.5'];
    const issue = (b) => (!b.toolId || (b.sure !== undefined && b.sure === halfMm(b.mm)) ? null : mmIssue(b.mm, sizes(b.toolId, d.bits.indexOf(b))));
    /** The list shows the size a bit goes in with now, and what it had at its bore before. */
    const mmOf = (t) => halfMm(d.bits.filter((b) => b.toolId === t.id).pop()?.mm) ?? sizeAt(t.id, d.bits.length);
    const wasOf = (t) => { const x = around(t.id).before; return x && x.kind !== 'new' && x.mm !== mmOf(t) ? x.mm : null; };
    const title = (id, kind) => { const t = byId(id); return t ? shortName(t) : `Old ${KINDS[kind].one}`; };
    /** Said under the name when it is not one of the rig's own in use now. */
    const tag = (id) => { const t = byId(id); return !t ? 'deleted from Stock' : !here(t) ? 'not on this rig now' : (t.status || 'active') !== 'active' ? 'not in use now' : ''; };

    /** The list, or straight the short form when there is nothing to choose from. */
    function choose(kind, value, skip, onPick) {
        const list = () => tools().filter((t) => isKind(t, kind) && !skip.includes(t.id));
        const done = (id) => { rest = null; onPick(id); render(); };
        if (!list().length && canChange && !tools().some((t) => isKind(t, kind))) { addTool(app, { kind, rigId, limits, onSaved: (t) => done(t.id) }); return; }
        pickTool(app, {
            kind, value, list, mmOf, wasOf, ran, limits, rigId, canChange, onPick: done,
            onGone: (t, how) => {
                rest = null;
                // Deleted fully: it cannot stay on this bore. Finished or given away: it did drill it.
                if (how === 'mistake') {
                    d.bits = d.bits.filter((b, i) => i === 0 || b.toolId !== t.id).map((b) => (b.toolId === t.id ? { toolId: '' } : b));
                    if (d.hammer2Id === t.id) { d.hammer2Id = ''; d.hammerChangeFt = ''; }
                    if (d.hammerId === t.id) d.hammerId = '';
                    if (d.obHammerId === t.id) d.obHammerId = '';
                }
                render();
            }
        });
    }

    const stepBtn = (ic, label, fn) => el('button', { type: 'button', class: 'wkp-step', 'aria-label': label, onclick: fn }, [icon(ic)]);
    const changeBtn = (text, onclick, label) => el('button', { type: 'button', class: 'wt-change', text, 'aria-label': label, onclick });
    const binBtn = (label, onclick) => el('button', { type: 'button', class: 'tp-bin', 'aria-label': label, onclick }, [icon('trash-2')]);
    const plusLink = (text, onclick) => el('button', { type: 'button', class: 'wkp-link', text, onclick });
    const head = (kind, name, sub, right) => el('div', { class: 'wt-h' }, [
        slot3d('wk-art', KINDS[kind].art, 46),
        el('span', { class: 'wt-ht' }, [el('small', { text: KINDS[kind].name }), el('strong', { text: name }), sub ? el('small', { class: 'wt-sub', text: sub }) : null]), right || null
    ]);

    /** Where a size comes from: "Last bore (#1023)", "Bill #1023, 12 Dec 2026". */
    const whereOf = (x) => (x.kind === 'new' ? 'When new' : x.kind === 'here' ? 'Before in this bore' : x.kind === 'size' ? `Measured ${shortDate(x.day)}` : x.kind === 'away' ? 'On its rig before' : `Last bore (#${x.billNo})`);
    const issueText = (x) => {
        const mm = `${x.than.mm} mm`;
        if (x.kind === 'less') return `Bill #${x.than.billNo} after this one has ${mm}. Before that it cannot be smaller.`;
        const day = shortDate(x.than.day);
        const from = x.than.kind === 'bore' ? `In bill #${x.than.billNo}${day ? ` on ${day}` : ''} you gave ${mm}.` : x.than.kind === 'new' ? `It was ${mm} when new.` : x.than.kind === 'here' ? `It had ${mm} before in this bore.` : x.than.kind === 'size' ? `It was measured at ${mm} on ${day}.` : `It had ${mm} on its rig before.`;
        return `${from} A bit does not get bigger.`;
    };

    /** Size − / + 0.5 mm with its small bar, the change from the point before, a light warning at the owner's size, and the
     *  question when the size cannot be right. */
    function sizeRow(b, label = 'Size now') {
        const val = el('input', { type: 'number', inputmode: 'decimal', step: '0.5', maxlength: '3', class: 'tt-input wkp-num wkp-mm', value: b.mm ?? '', 'aria-label': 'Bit size in mm' });
        const bar = el('div', { class: 'wt-bar' });
        const change = el('p', { class: 'wkp-mmchg' });
        const low = el('p', { class: 'wkp-mmwarn', hidden: true });
        const ask = el('div', { class: 'wt-odd', role: 'alert', hidden: true });
        const { before: prev, top } = sizes(b.toolId, d.bits.indexOf(b));
        const paint = (stop = false) => {
            const m = halfMm(b.mm);
            const odd = issue(b);
            ask.hidden = !odd;
            ask.replaceChildren(...(odd ? [
                el('p', { text: issueText(odd) }),
                el('div', {}, [
                    el('button', { type: 'button', class: 'wt-odd-use', text: `Use ${odd.than.mm} mm`, onclick: () => { b.mm = odd.than.mm; val.value = String(b.mm); paint(); } }),
                    el('button', { type: 'button', text: `${m} mm is right`, onclick: () => { b.sure = m; paint(); } })
                ])
            ] : []));
            const isLow = m !== null && m <= limits.bitWarnMm; // AT the owner's size too; a light warning only
            low.hidden = !isLow;
            low.textContent = isLow ? `Bit is ${m} mm: at your warning size (${limits.bitWarnMm} mm). You can keep using it.` : '';
            val.classList.toggle('is-low', isLow);
            bar.replaceChildren(bitBar(m, byId(b.toolId) || {}, limits));
            const c = m !== null && prev ? Math.round((m - prev.mm) * 2) / 2 : null;
            change.hidden = !prev || !!odd;
            change.classList.toggle('is-stop', stop);
            change.textContent = !prev ? '' : stop ? `${whereOf(prev)}: ${prev.mm} mm. It does not get bigger.` : `${whereOf(prev)}: ${prev.mm} mm${c === null ? '' : c === 0 ? ', same size now' : `, ${Math.abs(c)} mm ${c > 0 ? 'more' : 'less'} now`}`;
        };
        const step = (dx) => {
            const m = halfMm(b.mm) ?? limits.newBitMm;
            if (dx > 0 && top !== null && m === top && b.sure === undefined) { paint(true); return; } // + stops at the size before
            b.mm = halfMm(m + dx);
            val.value = String(b.mm);
            paint();
        };
        val.addEventListener('input', () => { b.mm = val.value; paint(); });
        val.addEventListener('blur', () => { if (val.value !== '') { b.mm = halfMm(val.value); val.value = String(b.mm); paint(); } });
        paint();
        return el('div', {}, [
            el('div', { class: 'wkp-mmrow' }, [el('span', { class: 'wkp-mmlbl', text: label }), el('div', { class: 'wkp-mmbox' }, [stepBtn('minus', 'Minus 0.5 mm', () => step(-0.5)), val, el('span', { text: 'mm' }), stepBtn('plus', 'Plus 0.5 mm', () => step(0.5))])]),
            bar, ask, change, low
        ]);
    }

    /** "Changed at − 300 ft +": typed, or 10 ft a tap. */
    function atRow(kind, value, onChange) {
        const val = el('input', { type: 'number', inputmode: 'decimal', step: '1', placeholder: 'ft', maxlength: '5', class: 'tt-input wkp-num wkp-mm', value: value ?? '', 'aria-label': `${kind === 'bit' ? 'Bit' : 'Hammer'} changed at feet` });
        const step = (dx) => {
            const from = startFt();
            const now = Number(val.value) || 0;
            const next = now > 0 ? now + dx : Math.round((from + total) / 20) * 10; // first tap = the middle
            const v = Math.max(from + 1, Math.min(Math.max(from + 1, total - 1), next));
            val.value = String(v);
            onChange(val.value);
        };
        val.addEventListener('input', () => onChange(val.value));
        return el('div', { class: 'wkp-mmrow' }, [el('span', { class: 'wkp-mmlbl', text: 'Changed at' }), el('div', { class: 'wkp-mmbox' }, [stepBtn('minus', 'Minus 10 ft', () => step(-10)), val, el('span', { text: 'ft' }), stepBtn('plus', 'Plus 10 ft', () => step(10))])]);
    }

    /** The parts of this bore, each one in its colour with its feet. Repainted while the depth is typed. */
    function partsBar(kind) {
        const box = el('div', { class: 'wt-parts', 'aria-live': 'polite' });
        const paint = () => {
            const missing = kind === 'bit' ? d.bits.slice(1).some((b) => !(Number(b.atFt) > 0)) : !(Number(d.hammerChangeFt) > 0);
            const list = missing ? [] : segs().filter((s) => s.kind === kind && !s.ob);
            box.replaceChildren(...(list.length ? list.map((s, i) => el('span', { class: 'wt-part', style: `flex:${Math.max(1, s.ft)} 1 0` }, [
                el('i', { style: `background:${COLORS[i % COLORS.length]}` }),
                el('b', { text: title(s.toolId, kind) }), el('small', { text: `${ft(s.from)} to ${ft(s.to)}` }), el('strong', { text: `${ft(s.ft)} ft` })
            ])) : [el('p', { class: 'wt-ask', text: `Type the depth where the ${kind} was changed.` })]));
        };
        paint();
        return { box, paint };
    }

    /** Said when there were two: the feet they share. The casing pipe feet are the OB hammer's. */
    const drilled = () => `${ft(newFt)} ft new drilling${cased ? ' below the casing' : ''}`;

    function bitCard() {
        const first = d.bits[0];
        const pickFor = (i) => choose('bit', d.bits[i].toolId, [d.bits[i - 1]?.toolId, d.bits[i + 1]?.toolId].filter(Boolean), put(d.bits[i]));
        const more = plusLink('+ Bit changed in this bore', () => choose('bit', '', [d.bits.at(-1).toolId], (id) => d.bits.push({ toolId: id, mm: sizeAt(id, d.bits.length), atFt: '' })));
        const canMore = first.toolId && total - startFt() > 1 && d.bits.length < 8;
        if (d.bits.length < 2) {
            return el('section', { class: 'wk-tool is-bit' }, [
                head('bit', first.toolId ? title(first.toolId, 'bit') : 'No bit picked', first.toolId ? [`${ft(ran(first.toolId))} ft run`, tag(first.toolId)].filter(Boolean).join(', ') : '',
                    changeBtn(first.toolId ? 'Change' : 'Choose', () => pickFor(0), 'Change the bit')),
                first.toolId ? sizeRow(first) : null, canMore ? more : null
            ].filter(Boolean));
        }
        const parts = partsBar('bit');
        return el('section', { class: 'wk-tool is-bit' }, [
            head('bit', `${d.bits.length} bits in this bore`, drilled()), parts.box,
            ...d.bits.map((b, i) => el('div', { class: `wt-sub-box${i ? ' is-change' : ''}` }, [
                el('div', { class: 'wt-line' }, [el('i', { class: 'wt-dot', style: `background:${COLORS[i % COLORS.length]}` }), el('strong', { text: title(b.toolId, 'bit') }), changeBtn('Change', () => pickFor(i), `Change bit ${i + 1}`),
                    i ? binBtn(`Remove ${title(b.toolId, 'bit')} from this bore`, () => { d.bits.splice(i, 1); render(); }) : null]),
                i ? atRow('bit', b.atFt, (v) => { b.atFt = v; parts.paint(); }) : null,
                b.toolId ? sizeRow(b, i ? 'Size going in' : 'Size now') : null
            ])), canMore ? more : null
        ].filter(Boolean));
    }

    /** A hammer's bar and "6,740 ft run, 3,260 ft left of 10,000". */
    function life(hid) {
        const x = byId(hid);
        if (!x) return [];
        const run = ran(hid);
        const max = hammerMax(x, limits);
        return [el('div', { class: 'wt-bar' }, [hammerBar(run, x, limits)]), el('div', { class: `wt-life${run >= max ? ' is-past' : ''}` }, [el('strong', { text: `${ft(run)} ft run` }), el('span', { text: run >= max ? `Past ${ft(max)} ft. You can keep using it.` : `${ft(max - run)} ft left of ${ft(max)}` })])];
    }

    /** The OB hammer: only which one it was. Its feet are the casing pipe feet of the bill. */
    function obCard() {
        const id = d.obHammerId;
        return el('section', { class: 'wk-tool is-ob' }, [
            head('ob', id ? title(id, 'ob') : 'No OB hammer picked', [id ? tag(id) : '', span('ob')].filter(Boolean).join(', '), changeBtn(id ? 'Change' : 'Choose', () => choose('ob', id, [], (h) => { d.obHammerId = h; }), 'Change the OB hammer')),
            ...life(id)
        ]);
    }

    function hammerCard() {
        const id = d.hammerId;
        const more = plusLink('+ Hammer changed in this bore', () => choose('hammer', '', [d.hammerId], (h) => { d.hammer2Id = h; d.hammerChangeFt = ''; }));
        if (!d.hammer2Id) {
            return el('section', { class: 'wk-tool is-hammer' }, [
                head('hammer', id ? title(id, 'hammer') : 'No hammer picked', id ? tag(id) || (cased ? span('hammer') : id === lastHammer ? 'Same as the last bore' : '') : '', changeBtn(id ? 'Change' : 'Choose', () => choose('hammer', id, [], (h) => { d.hammerId = h; }), 'Change the hammer')),
                ...life(id), id && total - startFt() > 1 ? more : null
            ].filter(Boolean));
        }
        const parts = partsBar('hammer');
        const lifeBox = el('div', {});
        const paint = () => { parts.paint(); lifeBox.replaceChildren(...life(d.hammer2Id)); };
        lifeBox.append(...life(d.hammer2Id));
        return el('section', { class: 'wk-tool is-hammer' }, [
            head('hammer', '2 hammers in this bore', drilled()), parts.box,
            el('div', { class: 'wt-sub-box' }, [el('div', { class: 'wt-line' }, [el('i', { class: 'wt-dot', style: `background:${COLORS[0]}` }), el('strong', { text: title(d.hammerId, 'hammer') }), changeBtn('Change', () => choose('hammer', d.hammerId, [d.hammer2Id], (h) => { d.hammerId = h; }), 'Change the first hammer')])]),
            el('div', { class: 'wt-sub-box is-change' }, [
                el('div', { class: 'wt-line' }, [el('i', { class: 'wt-dot', style: `background:${COLORS[1]}` }), el('strong', { text: title(d.hammer2Id, 'hammer') }), changeBtn('Change', () => choose('hammer', d.hammer2Id, [d.hammerId], (h) => { d.hammer2Id = h; }), 'Change the second hammer'),
                    binBtn(`Remove ${title(d.hammer2Id, 'hammer')} from this bore`, () => { d.hammer2Id = ''; d.hammerChangeFt = ''; render(); })]),
                atRow('hammer', d.hammerChangeFt, (v) => { d.hammerChangeFt = v; paint(); }), lifeBox
            ])
        ]);
    }

    /** What stops the save here (a depth outside the new drilling), in plain words; '' = fine. */
    function problem(kind) {
        if (kind === 'ob') return '';
        const from = startFt();
        const bad = (v) => !(Number(v) > from && Number(v) < total);
        if (kind === 'bit') {
            const odd = d.bits.find(issue);
            return d.bits.slice(1).some((b) => b.toolId && bad(b.atFt)) ? `Bit changed at: type a depth between ${ft(from)} and ${ft(total)} ft.` : odd ? `Check the size of ${title(odd.toolId, 'bit')}.` : '';
        }
        return d.hammer2Id && bad(d.hammerChangeFt) ? `Hammer changed at: type a depth between ${ft(from)} and ${ft(total)} ft.` : '';
    }
    const put = (b) => (id) => { if (id === b.toolId) return; b.toolId = id; delete b.sure; b.mm = sizeAt(id, d.bits.indexOf(b)); }; // the same one again keeps its size

    return {
        card: (kind) => { setTimeout(paintIcons, 0); return kind === 'bit' ? bitCard() : kind === 'ob' ? obCard() : hammerCard(); },
        problem, ran, sizes, sizeAt, cased, span,
        choose: (kind) => (kind === 'bit' ? choose('bit', '', [], put(d.bits[0])) : choose(kind, '', [], (h) => { d[kind === 'ob' ? 'obHammerId' : 'hammerId'] = h; }))
    };
}
