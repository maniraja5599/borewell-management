// Ask DrillRig (owner, 29 Dec 2026, "Chittu ok than all ok"): Chittu at the top right of every page. Ask in English, Tamil, Hindi, Kannada,
// Telugu or Malayalam (their own letters or English letters), typed or spoken; the answer comes from the numbers on this phone, without signal too.
//   • Opening it: Chittu says hello and what it noticed (askAnswers.noticed). "This is normal" keeps that quiet for 30 days.
//   • The box writes questions by itself; the arrow asks the one that stands there. While typing, whole questions come up in the language
//     that is typed (askSuggest.js), and bills and people that fit (Find). After an answer, what people ask next is below.
//   • While typing, each thing Chittu understood stands above the box as a green word. Then it looks, with the real thing beside it and its steps below (askActs.js).
//   • Two questions in one sentence get two answers. What it understood is written on the answer; what it could not use too.
//   • Not sure: it asks "Did you mean", and remembers the pick on this phone. "Not right?" tells us, without names or numbers.
//   • An answer only reads. Told to do something (askWants.js), it does it (askDo.js): a small thing at once with Undo, a rate after "Yes".
//   • "Any idea today?": the idea of the day (ideaPage.js).
import { can, canSeeBills, isOwnerOrLocal, isViewer, visibleRigs } from '../../cloud/access.js';
import { noteError } from '../../cloud/errorLog.js';
import { btn, el, openSheet } from '../../ui/sheet.js';
import { lineBox, lineRow } from '../../ui/lineRow.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { finder } from '../find/findPage.js';
import { MAX, failText, letters } from '../support/ticketMath.js';
import { sendTicket } from '../support/support.js';
import { hideNames, langOf, understand } from './askMath.js';
import { understandAny } from './askSpell.js';
import { appSubject } from './askApp.js';
import { artOf, matchTopics, stepsText } from '../help/helpMatch.js';
import { openTopic } from '../help/helpGuide.js';
import { MORE_LANGS, needLang, phoneLangs } from './askMore.js';
import { sayIn } from './askSay.js';
import { ASKABLE, answer, finals, live, mayAsk, nextAsks, noticed, offers, partsOf, peopleOf, placesOf } from './askAnswers.js';
import { suggest } from './askSuggest.js';
import { categories } from '../cash/cashMath.js';
import { readNames } from '../cash/expenseStore.js';
import { doWants, noNet } from './askDo.js';
import { fillIn, wantsOf } from './askWants.js';
import { goOf, notUseful, todayIdea, willDo } from './ideaPage.js';
import { beQuiet, clearAsked, forget, noteAsked, readAsk, setLook, setVisits, teach } from './askStore.js';
import { startVisits } from './homeChittu.js';
import { startTricks } from './topTricks.js';
export { startVisits, startTricks };
import { freshWords, oneWord, sharedWords, shareWord } from './askShare.js';
import { paintButton } from './askStart.js';
import { countAsk, sendCounts } from './askCount.js';
import { makeStage, pic, wait } from './askStage.js';
import { voiceLine } from './voiceUi.js';
import { busyAct } from './acts.js';
import { actOf, subjectOf } from './askActs.js';
import { LOOKS, face, liveFace, lookNow } from './chittu.js';

const KEEP_MS = 15 * 60e3; // the talk is still there when it is opened again within this time
const ymd = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const fresh = () => ({ at: 0, turns: [], last: null, need: null, undo: null }); // need: what it asked back; undo: the last thing it did
let talk = fresh(); // of this app start only: [{ q, u, a }]
let open = null;
// What stands above the box while an order is typed, and examples the box writes by itself.
const DO_TEXT = { undo: 'Take it back', idea: 'Idea of the day', never: 'I never do this', open: 'I open it for you', payment: 'I open it, filled in', pipes: 'I open it, filled in', rate: 'I ask first', expense: 'I will write it', diesel: 'I will write it', staffmoney: 'I will write it', givecash: 'I will write it', attend: 'I will mark it', remind: 'I will set it', spentfrom: 'I will set it', look: 'I will change it', applook: 'I will change it', rigcolor: 'I will change it', rigname: 'I will change it' };
const tellable = (app) => (isViewer() ? ['Make the letters bigger'] : [can('expenses') && '800 lunch', isOwnerOrLocal() && 'Any idea today?', can('expenses') && 'Diesel 5000', isOwnerOrLocal() && 'Make 6.5 inch rate 95', can('workers') && 'Mark all present', 'Remind me at 7 in the morning', 'Make the letters bigger', isOwnerOrLocal() && 'Bill colour blue'].filter(Boolean));
const MANY = 24; // questions offered on opening, the most asked first (owner, 30 Dec 2026: "many suggestions")

export function openAsk(app, { q = '' } = {}) {
    if (open) { if (q) open.ask(q); return open.sheet; }
    const today = ymd(); const hour = new Date().getHours();
    if (Date.now() - talk.at > KEEP_MS) talk = fresh();
    let know = null; // names and places are read once, at the first question
    const facts = () => (know ||= { today, rigs: visibleRigs().map((r) => ({ id: r.id, name: r.name })), people: peopleOf(app), places: placesOf(app), kinds: categories(app.brand).filter((k) => k.key !== 'other').map((k) => ({ name: k.label })) });
    const langs = [...new Set([readAsk().lang, ...phoneLangs()])].filter((l) => MORE_LANGS.includes(l)); // here before the first question
    langs.forEach((l) => needLang(l));
    const used = () => readAsk().lang;
    let hunt = null;
    const find = () => (hunt ||= finder(app, () => sheet.close()));
    let run = 0; let after = null;

    const sheet = openSheet({ title: 'Ask DrillRig', sub: 'Ask, or give me work', ic: 'search', onClose: () => { open = null; run++; stage.stop(); const go = after; after = null; go?.(); } });
    const ideas = offers(app, hour, readAsk().asked, MANY); const tells = tellable(app);
    const stage = makeStage(sheet, { hour, label: 'Ask DrillRig', idea: (n) => (!ideas.length ? '' : n % 2 && tells.length ? tells[(n >> 1) % tells.length] : ASKABLE[ideas[(n >> (tells.length ? 1 : 0)) % ideas.length]]?.[0]), onAsk: (q, spoken) => ask(q, '', null, spoken), rigs: () => visibleRigs(), speaks: () => used() || phoneLangs()[0] || '' });
    const { root, b, log, box, chips, hints, down, night, eve } = stage;
    const headFace = el('button', { type: 'button', class: 'ask-headface', 'aria-label': 'Chittu: colour, what I have learned', onclick: () => openChittu() }); // Chittu itself stands there (askStage.js)
    root.querySelector('.tt-tile.is-head')?.replaceWith(headFace);
    root.querySelector('.tt-head .is-close').before(el('button', { type: 'button', class: 'tt-icon-btn', id: 'askFind', 'aria-label': 'Find', title: 'Find', onclick: () => leave(() => app.openFind({ text: box.value.trim() })) }, [icon('search')]));

    /** Close, then go: the page behind is free. */
    const leave = (go) => { after = go; sheet.close(); };

    /** Below the box: what people ask next after this answer, then the usual ones. */
    const drawChips = () => {
        const t = talk.turns[talk.turns.length - 1]; const next = t && t.u.sure && t.u.id && !t.u.did ? nextAsks(app, t.u, t.a, today) : [];
        const said = new Set(next.map((x) => x.u.id));
        chips.replaceChildren(...next.map((x) => el('button', { type: 'button', class: 'ask-chip is-next', 'data-next': x.u.id, text: x.text, onclick: () => ask(x.text, '', { ...t.u, ...x.u }) })), ...offers(app, hour, readAsk().asked, MANY).filter((id) => !said.has(id) && id !== t?.u.id).slice(0, t ? 12 : MANY).map((id) => chip(id)));
        chips.scrollLeft = 0;
    };
    const chip = (id) => { const c = el('button', { type: 'button', class: 'ask-chip', 'data-ask': id, onclick: () => ask(ASKABLE[id][0], id) }, [pic(ASKABLE[id][1], 22), ASKABLE[id][0]]); return c; };

    // ---- while typing: questions and things that fit
    let hintT = 0;
    const drawHints = () => {
        const q = box.value.trim();
        hints.hidden = q.length < 2; chips.hidden = !hints.hidden;
        if (hints.hidden) { stage.heard([]); return; }
        const does = wants(q)[0];
        if (does) { stage.heard([{ art: 'sparkles', text: DO_TEXT[does.do] || 'I can do this' }]); hints.hidden = true; chips.hidden = false; return; } // told, not asked: no questions in between
        const know = facts(); const said = langOf(q, used());
        if (MORE_LANGS.includes(said) && !langs.includes(said)) { langs.push(said); needLang(said).then((ok) => { if (ok && box.value.trim()) drawHints(); }).catch((e) => noteError(e, 'ask hints')); }
        const clear = read(q).filter((x) => x.sure && x.id && x.id !== 'open');
        stage.heard([...new Map(clear.flatMap((x) => [subjectOf(x.id) ? { art: ASKABLE[x.id]?.[1], text: x.people?.length === 1 && x.id === 'person' ? x.people[0].name : subjectOf(x.id) } : null, ...partsOf(x, today).tags.map((t) => ({ text: t }))]).filter(Boolean).map((x) => [x.text, x])).values()].slice(0, 4));
        const asks = suggest(box.value, { used: used(), may: (id) => id === 'person' || (ASKABLE[id] ? mayAsk(app, id) : true), people: know.people, places: know.places, asked: readAsk().asked, max: 6 });
        const found = q.split(/\s+/).length <= 3 ? find().find(q) : [];
        // One of each kind first, people and bills before money lines: "ravi" shows the customer, not three expenses.
        const FIRST = ['customer', 'bill', 'staff', 'booking', 'dealer', 'agent', 'rig', 'bit', 'hammer', 'expense'];
        const near = found.filter((g) => g.kind !== 'page').sort((a, b) => (FIRST.indexOf(a.kind) + 99) % 99 - (FIRST.indexOf(b.kind) + 99) % 99);
        const rows = [0, 1, 2].flatMap((i) => near.map((g) => g.items[i])).filter(Boolean).slice(0, 4 - asks.length);
        const n = found.reduce((t, g) => t + g.n, 0);
        const kids = [...asks.map((x) => lineRow({ art: ASKABLE[x.id]?.[1] || 'map-pin', title: x.text, onclick: () => ask(x.text), cls: 'ask-hint' })), ...rows.map((it) => find().row(it, q)), n > rows.length && rows.length ? el('button', { type: 'button', class: 'ask-all', text: `See all ${n} in Find`, onclick: () => leave(() => app.openFind({ text: q })) }) : null].filter(Boolean);
        hints.hidden = !kids.length;
        hints.replaceChildren(...kids);
        paintIcons();
    };
    box.addEventListener('input', () => { clearTimeout(hintT); hintT = setTimeout(() => { try { drawHints(); } catch (e) { hints.hidden = true; noteError(e, 'ask hints'); } }, 90); });

    // ---- told to do something
    const wants = (q) => { try { return wantsOf(q, { ...facts(), names: (names ||= readNames(app)), used: used() }); } catch (e) { noteError(e, 'ask wants'); return []; } };
    let names = null;
    const ctx = (lang) => ({ app, today, lang, undo: talk.undo });
    const ideaCard = (x) => (!x ? { head: 'No new idea now. I look at your numbers again tomorrow.', mood: 'calm', none: true } : { head: x.head, s: x.s, art: x.art, mood: x.good ? 'happy' : 'talk', rows: x.rows.map((r) => ({ t: r.t, s: r.s, e: r.e, tone: r.bad ? 'bad' : '' })), note: x.look.map((t, i) => `${i + 1}. ${t}`).join('\n'), acts: [goOf(app, x)].filter(Boolean), btns: x.kind === 'result' ? [] : [{ text: 'I will do it', main: true, run: async () => { willDo(x); return { head: x.m > 0 ? 'Good! After 7 days I tell you if it came down.' : 'Good! A new idea comes tomorrow.', mood: 'happy' }; } }, { text: 'Not useful', run: async () => { notUseful(x); return { head: 'OK. That kind of idea comes less often.', mood: 'calm' }; } }] });
    /** What it did is always shown, also when Chittu was closed or asked again meanwhile: Undo stands there. */
    async function doIt(list, q, lang) {
        const a = list[0].do === 'idea' ? ideaCard(todayIdea(app)) : await doWants(ctx(lang), list);
        const turn = { q, u: { lang, id: list[0].do === 'idea' ? 'idea' : 'doit', sure: true, did: true }, a };
        keep(turn, list[0].do === 'undo'); names = null;
        if (open?.sheet !== sheet) app.showToast?.(a.head);
        return turn;
    }
    function keep(turn, undone = false) {
        const { a } = turn; talk.need = a.need || null;
        if (a.undo) talk.undo = a.undo; else if (undone && !a.none) { talk.undo = null; talk.turns.forEach((t) => { t.a.undo = null; }); log.querySelectorAll('.ask-undo').forEach((x) => x.remove()); }
        talk.turns = [...talk.turns, turn].slice(-12); talk.at = Date.now();
    }
    /** A button of a card: it runs once, what came of it is the next card. */
    const runBtn = (x, turn, undone = false) => el('button', { type: 'button', class: `ask-act${x.main ? ' is-main' : ''}${undone ? ' ask-undo' : ''}`, text: x.art ? undefined : x.text, onclick: async (e) => {
        const box = e.currentTarget.closest('.ask-a'); const all = [...box.querySelectorAll('.ask-act')]; if (all.some((y) => y.disabled)) return;
        all.forEach((y) => { y.disabled = true; }); b.mood('think', 1500);
        try {
            const a = await x.run(); turn.a.btns = null; if (undone) turn.a.undo = null;
            const next = { q: '', u: turn.u, a }; if (undone) { talk.undo = null; } keep(next);
            box.querySelector('.ask-yn')?.remove(); all.filter((y) => y.classList.contains('ask-undo')).forEach((y) => y.remove()); all.forEach((y) => { y.disabled = false; });
            const c = card(next); log.append(c); paintIcons(); down(c); b.mood(a.mood || 'happy', 3000); if (open?.sheet !== sheet) app.showToast?.(a.head);
        } catch (err) { all.forEach((y) => { y.disabled = false; }); app.showToast?.(noNet(err) || err?.message || 'Could not save. Try again.'); b.mood('sorry', 2500); }
    } }, x.art ? [pic(x.art, 24), x.text] : undefined);

    // ---- one question
    const read = (q) => understandAny(q, { ...facts(), subject: (t) => appSubject(t, { app, places: understand(t, facts()).places }), used: used(), learned: [...readAsk().learned, ...sharedWords()].filter((x) => mayAsk(app, x.id)), last: talk.last });
    async function ask(q, id = '', made = null, voice = false) { // made = already understood (a button under an answer); voice = it was spoken
        q = String(q || '').trim();
        if (!q) { box.focus(); return; }
        const mine = ++run;
        clearTimeout(hintT);
        const dots = stage.take(q);
        await Promise.race([needLang(langOf(q, used())), new Promise((r) => setTimeout(r, 4000))]); if (mine !== run) return; // weak signal: it goes on with what is here
        const filled = talk.need && !made && !id ? fillIn(talk.need, q, { ...facts(), names: (names ||= readNames(app)) }) : null; talk.need = null;
        const told = made || id ? [] : filled ? [filled] : wants(q);
        let turns = []; let u;
        if (told.length) turns = [await doIt(told, q, told[0].lang || langOf(q, used()))];
        else try {
            const list = made ? [{ ...made, sure: true, rest: '' }] : id ? [{ ...understand(q, { today, rigs: [], people: [], places: [] }), id, topic: id === 'why' ? 'profit' : id === 'compare' || id === 'average' ? 'summary' : '', rest: '', sure: true }] : read(q);
            turns = list.map((x, i) => { u = x; return { q, u: x, a: x.sure && x.id ? answer(app, x, q, today) : unsure(x, q), more: i > 0 }; });
        } catch (e) { noteError(e, `ask ${u?.id || ''}`); u ||= { lang: 'en', id: '' }; turns = [{ q, u, a: { head: sayIn(u.lang)('Sorry, I could not add this up. We have been told.'), mood: 'sorry', failed: true } }]; }
        u = turns[0].u; const a = turns[0].a;
        const tags = turns.flatMap((t) => (t.u.sure ? partsOf(t.u, today).tags : []));
        b.mood('listen'); await wait(420); if (mine !== run && !u.did) return;
        dots.remove();
        if (u.did) { // done already: the card, no looking around
            noteAsked(q, '', u.lang); countAsk({ topic: u.id, lang: u.lang, voice, miss: Boolean(a.none) });
            const c = card(turns[0]); log.append(c); paintIcons(); down(c); drawChips(); if (mine === run) { await stage.write(c); down(c); stage.feel(a.mood, ''); } return;
        }
        const id1 = u.sure ? u.id : ''; const act = id1 && a.shut ? { kind: '' } : actOf(id1, a, { today, bills: canSeeBills() && id1 !== 'quotes' ? finals((app.history || []).filter(live), null).length : 0, art: ASKABLE[id1]?.[1], hit: u.people?.length === 1 ? u.people[0].name : '', names: facts().people.map((x) => x.name) });
        await stage.look(act, [...new Set(tags)].slice(0, 3), busyAct(id1), () => mine === run); if (mine !== run) return;
        noteAsked(q, u.sure ? u.id : '', u.lang);
        for (const t of turns) countAsk({ topic: t.u.id || t.u.maybe?.[0], lang: t.u.lang, voice, miss: Boolean(t.a.choose || t.a.failed) });
        for (const t of turns) if (t.u.sure && !t.a.none) talk.last = t.u;
        talk.turns = [...talk.turns, ...turns].slice(-12); talk.at = Date.now(); drawChips();
        for (const t of turns) { const c = card(t); log.append(c); paintIcons(); down(); await stage.write(c); if (mine !== run) { if (t === turns[0] && turns[1]) c.after(card(turns[1])); return; } }
        stage.feel(a.mood, u.sure ? u.id : '');
    }
    /** Two meanings, or none: choices to tap, and things with these words in them. */
    function unsure(u, q) {
        const say = sayIn(u.lang);
        const found = (u.rest || q) && u.lang !== 'other' ? find().find(u.rest || q).filter((g) => g.kind !== 'page').flatMap((g) => g.items.slice(0, 3)).slice(0, 4) : [];
        const like = u.maybe.filter((id) => ASKABLE[id] && mayAsk(app, id, u.topic));
        if (u.lang === 'other') return { head: 'I am still learning your language.', note: 'Please ask in English, Tamil, Hindi, Kannada, Telugu or Malayalam, or tap one of these.', mood: 'sorry', choose: offers(app, hour, [], 4), key: '' };
        // What the Help guide knows about these words, when the numbers do not: "dark mode", "aadhaar", "quick menu".
        const steps = like.length > 1 ? [] : matchTopics(q, 2);
        if (steps.length) return { head: say('This shows you how', 'Ippadi pannalaam', 'இப்படி பண்ணலாம்'), rows: steps.map((x) => ({ art: artOf(x), t: x.title, s: stepsText(x), go: () => leave(() => openTopic(app, x)) })), found, q: u.rest || q, choose: like, key: like.length ? u.key : '', word: oneWord(u.rest), mood: 'talk' };
        if (found.length && !like.length) return { head: say('I found these', 'Idhu kidaichadhu', 'இது கிடைச்சது'), found, q: u.rest || q, mood: 'happy', key: '' };
        return { head: like.length > 1 || (like.length && u.key) ? say('Did you mean this?', 'Edha kekkuringa?', 'எதை கேக்குறீங்க?') : say('I did not understand. Is it one of these?', 'Sariya puriyala. Idhula edhu?', 'சரியா புரியல. இதுல எது?'), choose: [...new Set([...like, ...offers(app, hour, [], 6)])].slice(0, 4), found, q: u.rest || q, key: u.key, word: oneWord(u.rest), mood: 'think' };
    }

    // ---- the answer
    function rowOf(r, turn) {
        const go = r.go ? () => leave(r.go) : r.ask ? () => ask(r.ask.trim()) : r.one ? () => pickOne(r.one, turn) : null;
        return el(go ? 'button' : 'div', { type: go ? 'button' : undefined, class: `ask-r${r.tone ? ` is-${r.tone}` : ''}`, onclick: go }, [turn.a?.rows?.some((y) => y.art) ? pic(r.art) : null, el('span', { class: 'ask-r-t' }, [el('span', { text: r.t }), r.s ? el('small', { text: r.s }) : null]), r.e ? el('b', { text: r.e }) : null, go ? icon('chevron-right') : null]);
    }
    function pickOne(one, turn) { // "Which one?": the same question for this person only
        const u = { ...turn.u, people: [one] };
        const a = answer(app, u, turn.q, today); const next = { q: turn.q, u, a };
        talk.turns = [...talk.turns, next].slice(-12); log.append(card(next)); paintIcons(); down(); b.mood(a.mood || 'talk', 3000);
    }
    function card(turn) {
        const { a, u, q } = turn;
        const what = u.sure && !a.shut && !u.did ? subjectOf(u.id) : '';
        const kids = [el('header', { class: `ask-top${['worry', 'alert'].includes(a.mood) ? ' is-warn' : ''}` }, [what || a.tags?.length ? el('p', { class: 'ask-tags', 'aria-label': 'What I understood' }, [what ? el('b', {}, [pic(ASKABLE[u.id]?.[1] || 'sparkles', 24), what]) : null, ...(a.tags || []).map((t) => el('span', { text: t }))]) : null, el('p', { class: 'ask-head', text: a.head }), a.s ? el('p', { class: 'ask-sub', text: a.s }) : null]), a.rows?.length ? el('div', { class: 'ask-rows' }, a.rows.map((r) => rowOf(r, turn))) : null, a.note ? el('p', { class: 'ask-note', text: a.note }) : null, a.skipped ? el('p', { class: 'ask-note ask-skip', text: a.skipped }) : null];
        if (a.found?.length) kids.push(lineBox(a.found.map((it) => find().row(it, a.q)), 'ask-found'));
        if (a.picks) kids.push(el('div', { class: 'ask-picks' }, a.picks.map((p) => el('button', { type: 'button', class: 'ask-chip', text: p.text, onclick: () => ask(p.ask) }))));
        if (a.choose) kids.push(el('div', { class: 'ask-rows' }, [...a.choose.map((id) => el('button', { type: 'button', class: 'ask-r', 'data-pick': id, onclick: () => { if (a.key) { teach(a.key, id, q, a.word); shareWord(a.word, id, facts()); app.showToast?.('Chittu will remember this'); } ask(ASKABLE[id][0], id); } }, [pic(ASKABLE[id][1]), el('span', { class: 'ask-r-t' }, [el('span', { text: ASKABLE[id][0] })]), icon('chevron-right')])),
            el('button', { type: 'button', class: 'ask-r', 'data-pick': 'none', onclick: () => tellUs(turn) }, [pic('headphones'), el('span', { class: 'ask-r-t' }, [el('span', { text: 'None of these' }), el('small', { text: 'Tell DrillRig, we will teach Chittu' })]), icon('chevron-right')])]));
        const acts = (a.acts || []).map((x) => (x.href ? el('a', { class: 'ask-act', href: x.href, text: x.text }) : el('button', { type: 'button', class: 'ask-act', text: x.text, onclick: () => (x.ask ? ask(x.ask) : leave(x.go)) })));
        if (a.btns?.length) kids.push(el('div', { class: `ask-yn${a.btns.length > 2 ? ' is-many' : ''}` }, a.btns.map((x) => runBtn(x, turn))));
        if (a.undo) acts.unshift(runBtn({ text: 'Undo', run: a.undo }, turn, true));
        const wrong = u.did || a.choose || ['hello', 'thanks', 'whoru'].includes(u.id) ? null : el('button', { type: 'button', class: 'ask-wrong', text: 'Not right?', onclick: () => tellUs(turn) });
        if (acts.length || wrong) kids.push(el('div', { class: 'ask-acts' }, [...acts, wrong]));
        return el('article', { class: `ask-a${a.found?.length || a.choose ? '' : ' is-num'}`, 'data-id': u.id || 'none' }, kids.filter(Boolean));
    }

    // ---- telling us: what is sent is shown first, names and numbers are dots
    function tellUs(turn) {
        const WHY = [['num', 'The number is wrong'], ['ask', 'It did not understand me'], ['more', 'I want something more']];
        let why = turn.a.choose ? 'ask' : 'num';
        b.mood('sorry', 3000);
        const sh = openSheet({ title: 'Tell DrillRig', sub: 'We make Chittu better with this', ic: 'headphones' });
        const names = facts();
        const asked = hideNames(turn.q, [...names.people, ...names.places, ...names.rigs].map((x) => x.name));
        const more = el('textarea', { id: 'askMore', class: 'tt-input ask-more', rows: '3', maxlength: '500', 'data-limit': 'own', placeholder: 'What should it say? (you can leave this empty)', 'aria-label': 'What should it say?' });
        const text = () => [`Ask DrillRig: ${WHY.find(([k]) => k === why)[1]}.`, `Asked: ${asked}`, `Answer: ${ASKABLE[turn.u.id]?.[0] || 'not understood'}`, more.value.trim()].filter(Boolean).join('\n');
        const seen = el('p', { class: 'ask-sent' });
        const paint = () => { seen.textContent = text(); };
        const kinds = el('div', { class: 'ask-why', role: 'radiogroup', 'aria-label': 'What is wrong?' });
        const drawWhy = () => { kinds.replaceChildren(...WHY.map(([k, t]) => el('button', { type: 'button', role: 'radio', 'aria-checked': String(k === why), class: `ask-chip${k === why ? ' is-on' : ''}`, text: t, onclick: () => { why = k; drawWhy(); } }))); paint(); };
        more.addEventListener('input', paint);
        const go = btn('Send', { kind: 'pri', cls: 'tt-wide', onclick: async () => {
            if (go.disabled) return;
            go.disabled = true; go.lastChild.textContent = 'Sending…';
            try {
                const body = text();
                const r = await sendTicket({ kind: why === 'more' ? 'idea' : 'problem', text: letters(body) > MAX ? [...body].slice(0, MAX).join('') : body, page: 'ask' });
                sh.close(); app.showToast?.(`✅ Sent. Your answer comes in Support, My tickets (T-${r?.id}).`);
            } catch (e) { sh.say(failText(e, navigator.onLine !== false)); }
            go.disabled = false; go.lastChild.textContent = 'Send';
        } });
        go.id = 'askTell';
        sh.body.replaceChildren(kinds, more, el('p', { class: 'ask-lbl', text: 'This goes to DrillRig. Names and numbers in your question are hidden.' }), seen, go);
        drawWhy(); paintIcons();
    }

    // ---- Chittu: colour, what it learned, what was asked
    function openChittu() {
        const sh = openSheet({ title: 'Chittu', sub: 'Colour, and what it knows about you', ic: 'sparkles' });
        const top = el('span', { class: 'ask-headface', 'aria-hidden': 'true' }, [liveFace()]);
        sh.body.closest('.tt-sheet').querySelector('.tt-tile.is-head')?.replaceWith(top);
        const draw = () => {
            const d = readAsk(); const now = lookNow();
            sh.body.replaceChildren(...[
                el('p', { class: 'ask-lbl', text: 'Colour' }),
                el('div', { class: 'ask-looks', role: 'radiogroup', 'aria-label': 'Colour' }, LOOKS.map(([k, t]) => el('button', { type: 'button', role: 'radio', 'aria-checked': String(k === now), 'data-look': k, class: `ask-look${k === now ? ' is-on' : ''}`, onclick: () => { setLook(k); b.look(k); b.mood('happy', 1800); headFace.replaceChildren(liveFace()); top.replaceChildren(liveFace()); paintButton(); draw(); } }, [face(k), el('span', { text: t })]))),
                el('button', { type: 'button', class: 'ask-switch', id: 'askVisits', role: 'switch', 'aria-checked': String(!d.visit.off), onclick: () => { setVisits(d.visit.off); draw(); } }, [el('span', { class: 'ask-r-t' }, [el('span', { text: 'Come to the Home page' }), el('small', { text: 'With one small tip, a few times a day' })]), el('i', { 'aria-hidden': 'true' })]),
                ...voiceLine(draw),
                el('p', { class: 'ask-lbl', text: 'What I have learned' }),
                d.learned.length ? lineBox([...d.learned].reverse().map((x) => lineRow({ art: ASKABLE[x.id]?.[1] || 'sparkles', title: x.q, sub: ASKABLE[x.id]?.[0] || '', end: el('button', { type: 'button', class: 'tt-icon-btn', 'aria-label': `Forget "${x.q}"`, onclick: () => { forget(x.key); draw(); } }, [icon('trash-2')]) }))) : el('p', { class: 'ask-note', text: 'Nothing yet. When I am not sure, I ask you, and I remember what you picked.' }),
                d.asked.length ? el('p', { class: 'ask-lbl', text: 'Asked in the last 30 days' }) : null,
                d.asked.length ? lineBox([...new Map([...d.asked].reverse().map((x) => [x.q.toLowerCase(), x])).values()].slice(0, 12).map((x) => lineRow({ art: ASKABLE[x.id]?.[1] || 'headphones', title: x.q, onclick: () => { sh.close(); ask(x.q); } }))) : null,
                d.asked.length ? el('button', { type: 'button', class: 'ask-act', id: 'askClear', text: 'Clear these questions', onclick: () => { clearAsked(); draw(); } }) : null,
                el('p', { class: 'ask-note', text: 'Your questions and numbers stay on this phone. Only a new word you teach (never a name or a number) goes to DrillRig; when three businesses teach the same, every Chittu learns it.' })
            ].filter(Boolean));
            paintIcons();
        };
        draw();
    }

    // ---- opening
    function greet() {
        const quiet = readAsk().quiet;
        let seen = [];
        try { seen = noticed(app, today).filter((x) => !quiet[x.key]).slice(0, 2); } catch (e) { noteError(e, 'ask noticed'); }
        const hi = night ? 'Night time. Chittu is still here for you.' : eve ? 'Good evening! Chittu here. Shall we see today?' : `Good ${hour < 12 ? 'morning' : 'afternoon'}! I am Chittu. What do you want to know?`;
        log.append(el('p', { class: 'ask-hi ask-offer', text: hi }));
        for (const x of seen) {
            const c = el('article', { class: 'ask-a ask-saw ask-offer', 'data-key': x.key }, [
                el('button', { type: 'button', class: 'ask-r', onclick: () => leave(x.go) }, [pic(x.art, 34), el('span', { class: 'ask-r-t' }, [el('span', { text: x.t }), x.s ? el('small', { text: x.s }) : null]), icon('chevron-right')]),
                el('button', { type: 'button', class: 'ask-wrong', text: x.key.startsWith('next|') ? 'OK, seen' : 'This is normal', onclick: () => { beQuiet(x.key); c.remove(); b.mood('happy', 1500); } })
            ]);
            log.append(c);
        }
        const mood = seen.find((x) => x.mood)?.mood || (night ? 'sleep' : 'calm');
        b.rest(mood); b.mood('hello', 3200);
    }
    if (talk.turns.length) { stage.talk(); for (const t of talk.turns) log.append(...(t.more || !t.q ? [] : [el('p', { class: 'ask-q', text: t.q })]), card(t)); b.mood('hello', 1600); setTimeout(down, 60); } else { greet(); stage.home(); }
    drawChips(); paintIcons(); freshWords(); sendCounts();
    open = { sheet, ask };
    if (q) ask(q);
    return sheet;
}
