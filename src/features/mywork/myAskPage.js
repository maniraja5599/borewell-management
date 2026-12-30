// Chittu on "My work" (owner, 29 Dec 2026): a popup where a staff person asks about their own days, salary and advance, in
// English, Tanglish, Tamil, Hindi, Kannada, Telugu or Malayalam. The bird, the sky and the box are the ones of Ask DrillRig (ask/askStage.js); what is asked and
// the sums are myAsk.js. It reads only what this page already shows. Nothing asked is kept, no signal needed (only speaking needs it: ask/askVoice.js).
import { el, openSheet } from '../../ui/sheet.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { noteError } from '../../cloud/errorLog.js';
import { langOf } from '../ask/askMath.js';
import { MORE_LANGS, needSay, phoneLangs } from '../ask/askMore.js';
import { makeStage, pic, wait } from '../ask/askStage.js';
import { busyAct } from '../ask/acts.js';
import { ACTS, actOf, subjectOf } from '../ask/askActs.js';
import { countAsk } from '../ask/askCount.js';
import { aloud } from '../ask/askSpeak.js';
import { MINE, answerMine, askMine, learnMine, nextMine, offersMine } from './myAsk.js';

let model = null;
/** One of the four new languages: its sentences and what the staff part has learned come once, when it is asked in. */
const needMine = (lang) => (MORE_LANGS.includes(lang) ? Promise.all([needSay(lang), model ||= import('./myModel.js').then((m) => { learnMine(m.IDS_MY, m.PACK_MY); return true; }).catch(() => { model = null; return false; })]) : null);

/** get() = { data, today, family, name, staleDay } as the page has it now. go = { wrong, details, family }: opens it on the page. */
export function openMyAsk({ get, go }) {
    let run = 0; let after = null; let last = null;
    const first = get();
    const hour = new Date().getHours();
    const sheet = openSheet({ title: 'Chittu', sub: first.family ? `The days and salary of ${first.name}` : 'Your days, salary and advance', ic: 'search', onClose: () => { run++; stage.stop(); const f = after; after = null; f?.(); } });
    const ideas = offersMine(first.data); phoneLangs().forEach(needMine);
    const stage = makeStage(sheet, { hour, label: 'Ask Chittu', idea: (n) => (ideas.length ? MINE[ideas[n % ideas.length]][0] : ''), onAsk: (q, spoken) => ask(q, '', spoken), clear: (q) => { try { const { data, today, family, staleDay } = get(); return Boolean(MINE[askMine(data, q, today, { last, family, staleDay }).u.id]); } catch { return false; } } });
    const { root, b, log, box, chips, hints, down, night, eve } = stage;
    root.querySelector('.tt-tile.is-head')?.replaceWith(el('span', { class: 'ask-headface', 'aria-hidden': 'true' }));
    let hearT = 0;
    box.addEventListener('input', () => { hints.hidden = true; clearTimeout(hearT); hearT = setTimeout(() => { // what it understood, while they type
        let id = ''; try { const { data, today, family, staleDay } = get(); if (box.value.trim().length > 1) id = askMine(data, box.value, today, { last, family, staleDay }).u.id || ''; } catch { id = ''; }
        const text = subjectOf(`my${id}`); stage.heard(text ? [{ art: MINE[id]?.[1] || 'calendar-check', text }] : []);
    }, 90); });
    const leave = (f) => { after = f; sheet.close(); };
    const chip = (id, next = false) => el('button', { type: 'button', class: `ask-chip${next ? ' is-next' : ''}`, 'data-ask': id, onclick: () => ask(MINE[id][0], id) }, next ? [MINE[id][0]] : [pic(MINE[id][1], 22), MINE[id][0]]);
    const drawChips = (id = '') => {
        const { data } = get(); const next = id ? nextMine(data, id) : [];
        chips.replaceChildren(...next.map((k) => chip(k, true)), ...offersMine(data).filter((k) => k !== id && !next.includes(k)).map((k) => chip(k)));
        chips.scrollLeft = 0; paintIcons();
    };

    function card(a, lang = 'en', tamil = null) { // tamil() = the same answer for the Tamil voice, when it stands there in English letters
        const act = { wrong: ['Tell your owner', go.wrong], details: ['Open My details', go.details], family: ['Show my family', go.family] }[a.act];
        const row = (r) => el('div', { class: `ask-r${r.tone ? ` is-${r.tone}` : ''}` }, [pic(r.art), el('span', { class: 'ask-r-t' }, [el('span', { text: r.t }), r.s ? el('small', { text: r.s }) : null]), r.e ? el('b', { text: r.e }) : null]);
        const pick = (id) => el('button', { type: 'button', class: 'ask-r', 'data-pick': id, onclick: () => ask(MINE[id][0], id) }, [pic(MINE[id][1]), el('span', { class: 'ask-r-t' }, [el('span', { text: MINE[id][0] })]), icon('chevron-right')]);
        return el('article', { class: 'ask-a is-num', 'data-id': a.id || 'none' }, [
            el('header', { class: `ask-top${['worry', 'alert'].includes(a.mood) ? ' is-warn' : ''}` }, [stage.speaker(() => { const x = tamil?.() || a; return { text: [x.head, x.sub].filter(Boolean).join('. '), lang }; }), subjectOf(`my${a.id}`) ? el('p', { class: 'ask-tags' }, [el('b', {}, [pic(MINE[a.id]?.[1] || 'calendar-check', 24), subjectOf(`my${a.id}`)])]) : null, el('p', { class: 'ask-head', text: a.head }), a.sub ? el('p', { class: 'ask-sub', text: a.sub }) : null]),
            a.rows.length ? el('div', { class: 'ask-rows' }, a.rows.map(row)) : null,
            a.choose?.length ? el('div', { class: 'ask-rows' }, a.choose.map(pick)) : null,
            a.note ? el('p', { class: 'ask-note', text: a.note }) : null,
            act ? el('div', { class: 'ask-acts' }, [el('button', { type: 'button', class: 'ask-act', text: act[0], onclick: () => leave(act[1]) })]) : null
        ].filter(Boolean));
    }

    async function ask(q, id = '', spoken = false) {
        q = String(q || '').trim();
        if (!q) { box.focus(); return; }
        const mine = ++run;
        const dots = stage.take(q);
        b.mood('listen');
        await Promise.all([wait(420), Promise.race([needMine(langOf(q, last?.lang)), wait(4000)])]); if (mine !== run) return; // the sentences of a new language come once
        const { data, today, family, staleDay } = get();
        let r;
        try { r = askMine(data, q, today, { last, id, family, staleDay }); } catch (e) { noteError(e, 'my work ask'); r = { u: { id: '' }, a: { id: '', head: 'Sorry, I could not add this up. We have been told.', sub: '', rows: [], note: '', mood: 'sorry', failed: true } }; }
        dots.remove();
        await stage.look(r.a.failed || (r.u.id && (!ACTS[`my${r.u.id}`] || r.a.mood === 'sorry')) ? { kind: '' } : actOf(`my${r.u.id || 'lost'}`, r.a, { today }), [], busyAct(r.u.id), () => mine === run); if (mine !== run) return;
        countAsk({ topic: r.u.id && `my${r.u.id}`, lang: r.u.lang || langOf(q, last?.lang), voice: spoken, miss: Boolean(!r.u.id || r.a.failed) });
        if (MINE[r.u.id] || ['holiday', 'day'].includes(r.u.id)) last = r.u;
        drawChips(MINE[r.u.id] || r.u.id === 'day' ? r.u.id : '');
        const lang = r.u.lang || langOf(q, last?.lang); const c = card(r.a, lang, lang === 'tl' && !r.a.failed ? () => answerMine(data, { ...r.u, lang: 'ta' }, today, { family, staleDay }) : null); log.append(c); paintIcons(); down(); if (spoken && aloud()) c.querySelector('.ask-loud')?.play(); await stage.write(c); if (mine !== run) return;
        stage.feel(r.a.mood, r.u.id);
    }

    const hi = night ? 'Night time. Chittu is still here for you.' : `Good ${eve ? 'evening' : hour < 12 ? 'morning' : 'afternoon'}! I am Chittu.`;
    log.append(el('p', { class: 'ask-hi ask-offer', text: hi }), el('p', { class: 'ask-hi is-small ask-offer', text: first.family ? `Ask me about the days, salary and advance of ${first.name}.` : 'Ask me about your days, salary and advance.' }));
    b.mood('hello', 3200); drawChips(); stage.home();
    return sheet;
}
