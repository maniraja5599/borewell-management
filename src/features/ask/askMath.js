// Ask DrillRig: from a sentence to what is asked (pure, tests/askMath.test.js). Nothing is sent anywhere, works without signal.
//   1. every word becomes how it sounds, so "டீசல்", "deesal" and "diesel" are one word (sound)
//   2. words become ideas (askWords.js), then come the day, the rig, the feet, a name or a place
//   3. RULES give points to each question it knows. Clear winner = the answer; two close ones = it asks "Did you mean".
//   4. how it is asked turns the question: "why", "against last month", "per foot", "enough?", "above 50,000", "only UPI"
//   5. A second opinion, trained with more than a thousand real ways of asking (askModel.js, scripts/ask-train.mjs), looks at the
//      same words. Both agree = the answer. They do not = it asks. So a wrong answer is rarer than with either alone.
//   7. Hindi, Kannada, Telugu and Malayalam (askLangs.js) go the same way with their own words and their own second opinion
//      (askModelMore.js); a sentence in English, Tanglish or Tamil never sees them.
//   6. understandAll: "diesel and pipes left" is two questions, "Murugan and Ravi" two people
// It never guesses a number: a question it is not sure of is asked back.
import { SMALL, TANGLISH, WORDS } from './askWords.js';
import { timesIn } from './askTime.js';
import { IDS, PACK } from './askModel.js';
import { MORE as LANGS, SAY_MORE } from './askLangs.js';
export { dayName, dayPeriod, monthPeriod, plusDays, plusMonths } from './askTime.js';

// ------------------------------------------------------------------ how a word sounds
const TA = { க: 'k', ங: 'n', ச: 's', ஞ: 'n', ட: 't', ண: 'n', த: 't', ந: 'n', ப: 'p', ம: 'm', ய: 'y', ர: 'r', ல: 'l', வ: 'v', ழ: 'l', ள: 'l', ற: 'r', ன: 'n', ஜ: 's', ஷ: 's', ஸ: 's', ஹ: 'h', ஶ: 's', ஃ: 'f' }; // ஃ = ஃப, the f of "ப்ராஃபிட்"
const TA_SIGN = { 'ா': 'a', 'ி': 'i', 'ீ': 'i', 'ு': 'u', 'ூ': 'u', 'ெ': 'e', 'ே': 'e', 'ை': 'ai', 'ொ': 'o', 'ோ': 'o', 'ௌ': 'au' };
const TA_VOWEL = { அ: 'a', ஆ: 'a', இ: 'i', ஈ: 'i', உ: 'u', ஊ: 'u', எ: 'e', ஏ: 'e', ஐ: 'ai', ஒ: 'o', ஓ: 'o', ஔ: 'au', ஃ: '' };
// Hindi, Kannada, Telugu and Malayalam letters stand in the same order: one list by the place in their block.
const CONS = 'k kh g gh n ch ch j jh n t th d dh n t th d dh n n p ph b bh m y r r l l zh v sh sh s h'.split(' '); // from 0x15
const VOWEL = { 5: 'a', 6: 'a', 7: 'i', 8: 'i', 9: 'u', 10: 'u', 11: 'ri', 13: 'e', 14: 'e', 15: 'e', 16: 'ai', 17: 'o', 18: 'o', 19: 'o', 20: 'au', 114: 'e' };
const SIGN = { 62: 'a', 63: 'i', 64: 'i', 65: 'u', 66: 'u', 67: 'ri', 69: 'e', 70: 'e', 71: 'e', 72: 'ai', 73: 'o', 74: 'o', 75: 'o', 76: 'au', 87: 'au' };
const EXTRA = { 9: { 88: 'k', 89: 'kh', 90: 'g', 91: 'j', 92: 'd', 93: 'dh', 94: 'f', 95: 'y' }, 12: { 88: 's', 89: 'j', 90: 'r', 94: 'f' } }; // 0x09.. Hindi, 0x0C.. Telugu and Kannada
const CHILLU = { 122: 'n', 123: 'n', 124: 'r', 125: 'l', 126: 'l', 127: 'k', 78: 'r' }; // Malayalam letters without a vowel
const INDIC = /[\u0900-\u097f\u0c00-\u0d7f]/;
function indic(word) {
    const w = String(word).normalize('NFC').replace(/റ്റ/g, 'ട്ട').replace(/(?:ന്|ൻ്?)റ/g, 'ന്ട'); const segs = []; let hindi = false; let malayalam = false;
    const put = (c, v, own = false) => segs.push({ c, v, own }); // own: the "a" that is not written
    for (const ch of w) {
        const code = ch.codePointAt(0); const at = code & 0x7f; const block = code >> 7; const last = segs[segs.length - 1];
        if (!INDIC.test(ch)) { put(ch, ''); continue; }
        hindi ||= block === 0x12; malayalam ||= block === 0x1a;
        const c = (malayalam && CHILLU[at]) || (at >= 21 && at <= 57 ? CONS[at - 21] : EXTRA[code >> 8]?.[at]);
        if (malayalam && CHILLU[at]) put(c, ''); else if (c) put(c, 'a', true); else if (VOWEL[at]) put('', VOWEL[at]);
        else if (SIGN[at] && last) Object.assign(last, { v: SIGN[at], own: false }); else if (at === 77 && last) Object.assign(last, { v: '', own: false, cut: true });
        else if (at === 1 || at === 2) put('~', ''); else if (at >= 102 && at <= 111) put(String(at - 102), '');
    }
    segs.forEach((s, i) => { if (s.c === '~') s.c = /^(p|ph|b|bh|m)$/.test(segs[i + 1]?.c || '') || (!segs[i + 1] && !hindi) ? 'm' : 'n'; });
    const end = segs[segs.length - 1];
    if (malayalam && end?.cut) end.v = 'u'; // ഇന്ന് = innu
    if (hindi && segs.length > 1) { // कितना is said kitna: an "a" that is not written falls away at the end and between two vowels
        if (end.own) end.v = '';
        for (let i = segs.length - 2; i > 0; i--) if (segs[i].own && segs[i - 1].v && segs[i + 1].c && segs[i + 1].v) segs[i].v = '';
    }
    return segs.map((s) => s.c + s.v).join('');
}
function latin(word) {
    if (INDIC.test(word)) return indic(word);
    const w = String(word).normalize('NFC').replace(/ற்ற/g, 'த்த').replace(/ட்ச|க்ஷ/g, 'க்ஸ').replace(/ஃப/g, 'ஃ');
    let out = '';
    for (let i = 0; i < w.length; i++) {
        const c = w[i];
        if (TA[c]) {
            const next = w[i + 1];
            if (next === '்') { out += TA[c]; i++; } else if (TA_SIGN[next]) { out += TA[c] + TA_SIGN[next]; i++; } else out += `${TA[c]}a`;
        } else out += TA_VOWEL[c] ?? c;
    }
    return out;
}
/** Words that would sound like another one ("food" and "foot", "kaami" = show and "kammi" = less). */
const SAY = new Map(Object.entries({ thank: 'tanks', food: 'fud', rent: 'rennt', rents: 'rennt', kaami: 'katu', kami: 'katu', kaaminga: 'katu', kaminga: 'katu', காமி: 'katu', காமிங்க: 'katu', காட்டு: 'katu', bata: 'patta', tea: 'teea', nalla: 'nalxa', nallaa: 'nalxa', நல்ல: 'nalxa', நல்லா: 'nalxa', yenda: 'yen', ஏன்டா: 'yen', but: 'but', our: 'ourr', net: 'nett', boss: 'bosss', varatha: 'varala', varaatha: 'varala', varadha: 'varala', varaadha: 'varala', வராத: 'varala', selvu: 'selav', selvau: 'selav', seavu: 'selav', sun: 'sunn', sat: 'satt', bank: 'bankk', baank: 'bankk', soon: 'suunn', free: 'frii', naalla: 'nalxa', nala: 'nalxa', nallah: 'nalxa', varothu: 'varut', varom: 'varut', vaurthu: 'varut', puthanga: 'putanga', weth: 'vith', ...Object.fromEntries(Object.entries(SAY_MORE).map(([w, s]) => [w.normalize('NFC'), s])) }));
/** One word as it sounds. The same for Tamil and English letters; long and short, hard and soft letters are one. */
export function sound(word) {
    const own = SAY.get(String(word || '').toLowerCase().normalize('NFC'));
    if (own) return own;
    let s = latin(String(word || '').toLowerCase()).replace(/[^a-z0-9]/g, '');
    if (/^\d+$/.test(s)) return s;
    s = s.replace(/zh/g, 'l').replace(/sh|ch|j|z/g, 's').replace(/x/g, 'ks').replace(/ck|q/g, 'k').replace(/c(?=[eiy])/g, 's').replace(/c/g, 'k')
        .replace(/ph/g, 'f').replace(/bh|b/g, 'p').replace(/th|dh|d/g, 't').replace(/kh|gh|g/g, 'k').replace(/w$/, '').replace(/w/g, 'v')
        .replace(/ee|ie/g, 'i').replace(/oo|ou/g, 'u').replace(/ai|ae|ay(?=[^aeiou]|$)|ah/g, 'a')
        .replace(/(.)\1+/g, '$1');
    return s.length > 3 ? s.replace(/u$/, '') : s;
}

export const SCRIPTS = [['ta', /[஀-௿]/], ...Object.entries(LANGS).map(([k, m]) => [k, m.script]), ['other', /[ঀ-௿؀-ۿ]/]];
const tanglish = new Set(TANGLISH.split(/\s+/));
const MARKS = Object.entries(LANGS).map(([k, m]) => { const all = new Set(m.marks.split(/\s+/)); const weak = new Set(m.weak.split(/\s+/)); return [k, (w) => (weak.has(w) ? 0.6 : all.has(w) || m.stem.test(w) ? 1 : 0), new Set(m.shared.split(/\s+/))]; });
/** 'en', 'tl' (Tamil in English letters), 'ta', 'hi', 'kn', 'te', 'ml' (their own letters or English letters), or 'other' for a script it does not read yet. */
export function langOf(text, used = '') { // used: the language this person asked in before; it wins when a sentence fits two
    const t = String(text || '').toLowerCase();
    for (const [k, re] of SCRIPTS) if (re.test(t)) return k;
    const words = t.split(/[^a-z]+/); const ours = words.filter((w) => tanglish.has(w));
    let best = ''; let most = 0; let tl = ours.length;
    for (const [k, points, shared] of MARKS) {
        let n = words.reduce((sum, w) => sum + points(w), 0); if (k === 'te' && used !== 'ml' && /\benth?a(\s+(v?undi|ayy?in|vach|avut|avt|padu|ivva|katta|raa?va|migil|mandi)|\s*\??\s*$)/.test(t)) n++; // "diesel entha" is Telugu, "entha rig" Tamil
        if (n && k === used) n++;
        if (n > most) { best = k; most = n; tl = ours.reduce((sum, w) => sum + (shared.has(w) ? 0 : points(w) ? 1 : 1.5), 0); } // "adi" is a foot in both, "romba" only Tamil
    }
    return most >= 1 && most > tl ? best : ours.length ? 'tl' : 'en';
}
const MULT = [[/^(k|thousands?|aayira|aayira\S*|ayira\S*|ஆயிர\S*)$/i, 1e3], [/^(lakhs?|lacs?|laks?h?|latcha\S*|latcham|லட்ச\S*|இலட்ச\S*)$/i, 1e5]];
// A depth said in words, the way a phone writes a voice: "அறுநூறு அடி", "ஆயிரத்து இருநூறு அடி" (only before feet: "ஆயிரம் பேர்" stays).
const HUNDRED = [['தொள்ளாயிரம்', 900], ['எண்ணூறு', 800], ['எழுநூறு', 700], ['அறுநூறு', 600], ['ஆறுநூறு', 600], ['ஐநூறு', 500], ['ஐந்நூறு', 500], ['ஐஞ்ஞூறு', 500], ['நானூறு', 400], ['நாநூறு', 400], ['முந்நூறு', 300], ['முன்னூறு', 300], ['இருநூறு', 200], ['இரநூறு', 200], ['நூறு', 100]];
const SAID = new RegExp(`(^|\\s)(?:(ஆயிரம்)|(ஆயிரத்து)?\\s*(${HUNDRED.map(([w]) => w).join('|')}))(?=\\s*(?:அடி|feet|ft|பீட்|ஃபீட்))`, 'gu');
const saidFeet = (text) => text.replace(SAID, (all, gap, just, over, h) => `${gap}${just ? 1000 : (over ? 1000 : 0) + HUNDRED.find(([w]) => w === h)[1]}`);
/** "पचास हजार", "सात सौ फुट", "ఏడు వందల అడుగులు", "ഇരുനൂറ് അടി": a number said in words, before a thousand, a lakh or feet. */
const bigOf = (w) => { const s = sound(w); return D.big.get(s) || (/^laks/.test(s) ? 1e5 : /^(savir|ayir)/.test(s) ? 1e3 : 0); };
function saidMore(text) {
    if (!D.big) return text;
    const w = text.replace(/([\u0d23\u0d28\u0d30\u0d32\u0d33])\u0d4d\u200d/g, (all, c) => ({ ണ: 'ൺ', ന: 'ൻ', ര: 'ർ', ല: 'ൽ', ള: 'ൾ' }[c])).replace(/[०-९౦-౯೦-೯൦-൯]/g, (c) => String((c.codePointAt(0) & 0x7f) - 102)).split(/\s+/).filter(Boolean);
    const s = w.map((x) => sound(x)); const feet = (i) => D.feet.has(s[i]); const out = [];
    for (let i = 0; i < w.length; i++) {
        let v = 0; let j = i;
        for (;;) {
            const n = /^\d+$/.test(w[j] || '') ? Number(w[j]) : D.count[s[j]] || D.tens.get(s[j]) || 0; const next = w[j + 1] ? bigOf(w[j + 1]) : 0;
            if (n && next) { v += n * next; j += 2; } else if (n && n < 10 && D.hundred.has(s[j + 1])) { v += n * 100; j += 2; } else if (D.said.has(s[j]) && (j > i || feet(j + 1) || (w[j + 1] && D.tens.get(s[j + 1]) && feet(j + 2)))) { v += D.said.get(s[j]); j++; }
            else if (w[j] && bigOf(w[j]) && !v && (feet(j + 1) || D.said.has(s[j + 1]) || D.hundred.has(s[j + 2]))) { v += bigOf(w[j]); j++; } else if (D.hundred.has(s[j]) && !v && feet(j + 1)) { v += 100; j++; } else if (v && v % 100 === 0 && D.tens.get(s[j])) { v += D.tens.get(s[j]); j++; } else break;
        }
        if (v) { out.push(String(v)); i = j - 1; } else out.push(D.split ? w[i].replace(D.split, ' $1') : w[i]);
    }
    return out.join(' ');
}
/** "50k", "1.5 lakh", "2 aayiram" become the number; "1-15 dec" and "25-12-2026" are written the way the days are read. */
const plain = (text) => saidMore(saidFeet(String(text || '').normalize('NFC'))).replace(/(\d),(?=\d{2,3}\b)/g, '$1')
    .replace(/(\d+(?:\.\d+)?)\s*([\p{L}\p{M}]+)/gu, (all, n, w) => { const m = MULT.find(([re]) => re.test(w))?.[1] || (D.big ? bigOf(w) : 0); return m ? `${Math.round(Number(n) * m)} ` : all; })
    .replace(/\b(\d{1,2})[-.](\d{1,2})[-.](\d{4}|\d{2})\b/g, '$1/$2/$3').replace(/\b(\d{1,2})\s*[-–]\s*(\d{1,2})\b/g, '$1 to $2').replace(/(\p{L})[-–](\d)/gu, '$1 $2').replace(/\s[-–]\s/g, ' to ');
/** The sentence with its numbers as numbers ("50k", "2 aayiram"), in the language of now (askWants.js). */
export const plainText = (text) => plain(text);
/** Read with the words of one language (the staff page does it too, mywork/myAsk.js). */
export function within(lang, fn) { const was = D; D = dictOf(lang); try { return fn(); } finally { D = was; } }
/** The words of a sentence, and how a word is read, in the language of now. */
export const countHere = () => D.count;
export const hear = (w) => D.say?.[w.toLowerCase()] || sound(w);
export const toksHere = (text) => tokens(text).map((t) => { const s = D.say?.[t.raw.toLowerCase()]; return s ? { ...t, s } : t; });
/** "Rig-2la 700ft" → [{ raw, s }]. A number and the letters after it are two words. */
export function tokens(text) {
    return plain(text).replace(/(\d)(?=[^\d\s./-])/g, '$1 ').replace(/([^\d\s./-])(?=\d)/g, '$1 ').replace(/['’`]/g, '')
        .split(/[^\p{L}\p{M}\p{N}/]+/u).filter(Boolean).flatMap((raw) => (/^\d+(\/\d+)+$/.test(raw) ? [raw] : raw.split('/').filter(Boolean))).map((raw) => ({ raw, s: /\//.test(raw) ? raw : sound(raw) })).filter((t) => t.s);
}

// ------------------------------------------------------------------ words → ideas
const termsOf = (words, say = sound) => Object.entries(words).flatMap(([idea, list]) => list.split(',').map((w) => w.trim()).filter(Boolean).map((w) => ({ idea, open: w.endsWith('*'), parts: w.replace('*', '').split(/[\s\u200c]+/).map((x) => say(x)).filter(Boolean) })));
const TERMS = termsOf(WORDS).sort((a, b) => b.parts.length - a.parts.length);
export const smallWords = new Set(SMALL.split(/\s+/).map(sound));
/** Endings that Tamil hangs on a word: Murugan-uku, rig-la, bill-oda. */
const TAIL = /^(u?k|u?ku|uke|kita?|ita|ota|uta|ot|in|a|al|il|la|le|lam|num|um|s|e|ka|ana|ay|yai|tan|inta|irunt|lirunt|atu|ala|yum|yil|yai|vum|kavatu|avatu|kum|kalai|nka)$/;
/** The words of the language that is being read: BASE holds English, Tanglish and Tamil. Changed only inside understand(). */
let D = null;
export const near = (a, b) => { // one letter more, less or other, or two that changed places
    if (Math.abs(a.length - b.length) > 1) return false;
    if (a.length === b.length) { const at = [...a].findIndex((c, i) => c !== b[i]); if (at >= 0 && a[at] === b[at + 1] && a[at + 1] === b[at] && a.slice(at + 2) === b.slice(at + 2)) return true; }
    let i = 0; let j = 0; let bad = 0;
    while (i < a.length && j < b.length) {
        if (a[i] === b[j]) { i++; j++; continue; }
        if (++bad > 1) return false;
        if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; }
    }
    return bad + (a.length - i) + (b.length - j) <= 1;
};
export const fits = (tok, part, open) => tok === part || (open && tok.startsWith(part)) || (part.length > 3 && tok.length > part.length && tok.startsWith(part) && D.tail.test(tok.slice(part.length)));
/** { ideas: idea → its first place, marks: place → { idea, n words }, used }. Longer sayings first; a word is used once. */
export function ideasIn(toks, used = new Set(), named = []) { // named: the words that are a name of this business; only a word that is written the same goes before it
    const ideas = new Map();
    const marks = [];
    const put = (term, i) => { if (!ideas.has(term.idea)) ideas.set(term.idea, i); marks[i] = { idea: term.idea, n: term.parts.length }; term.parts.forEach((_, k) => used.add(i + k)); };
    const walk = (same) => {
        for (const term of D.terms) for (let i = 0; i + term.parts.length <= toks.length; i++) {
            if (term.parts.some((p, k) => used.has(i + k) || !same(toks[i + k].s, p, term.open && k === term.parts.length - 1))) continue;
            put(term, i);
        }
    };
    walk((t, p) => t === p);
    if (D.plain) toks.forEach((t, i) => { if (D.plain.has(t.s)) used.add(i); });
    const held = named.filter((i) => !used.has(i)); held.forEach((i) => used.add(i)); // "സേലത്ത്" is Salem, not an expense
    walk(fits);
    toks.forEach((t, i) => { if (D.small.has(t.s) || (D.little?.some((x) => t.s.startsWith(x)) && !used.has(i))) used.add(i); });
    held.forEach((i) => used.delete(i));
    return { ideas, marks, used };
}
/** Words nobody knew: one letter wrong is forgiven. Only after the names were tried. */
export function forgive(toks, ideas, used) {
    toks.forEach((t, i) => {
        if (used.has(i) || t.s.length < 4 || (t.s.length < 5 && t.raw.length < 6)) return;
        const hit = D.terms.find((x) => x.parts.length === 1 && x.parts[0].length > 4 && x.idea !== 'enough' && x.parts[0][0] === t.s[0] && near(t.s, x.parts[0])); // "pogum" is not "podhum"
        if (hit) { if (!ideas.has(hit.idea)) ideas.set(hit.idea, i); used.add(i); }
    });
}

const timesOf = (terms) => terms.filter((x) => x.parts.length === 1 && x.parts[0].length > 4 && /^(p_|m\d|wd\d)/.test(x.idea));
/** "decmeber", "monady", "yesterdy": a time with one letter wrong is still that time. Not when it is a name this phone knows. */
function forgiveTime(toks, ideas, marks, used, know) {
    toks.forEach((t, i) => {
        if (used.has(i) || t.s.length < 4 || (t.s.length < 5 && t.raw.length < 6) || /\d/.test(t.s)) return;
        const hit = D.times.find((x) => x.parts[0][0] === t.s[0] && near(t.s, x.parts[0]));
        if (!hit || [...(know.people || []), ...(know.places || []), ...(know.kinds || [])].some((x) => tokens(x.name).some((p) => p.s === t.s || (p.s.length > 3 && fits(t.s, p.s, false))))) return;
        if (!ideas.has(hit.idea)) ideas.set(hit.idea, i); marks[i] = { idea: hit.idea, n: 1 }; used.add(i);
    });
}

// ------------------------------------------------------------------ numbers that are a limit: "above 50,000", "90 naalukku mela"
const set = (t) => new Set(t.split(/\s+/).map(sound));
const OVER = set('above over exceeding atleast mela mele meela mel மேல மேலே மேல் தாண்டி thaandi'); const UNDER = set('below under within kela keela kulla kile கீழ கீழே குள்ள குறைவா');
const MORE = set('more greater older longer higher bigger deeper'); const LESS = set('less lesser lower smaller fewer'); const THAN = sound('than');
const OLD = set('old pazhaya palaya பழைய');
const UNITS = [['days', set('day days naal naalu நாள் நாளுக்கு naalukku'), 1], ['days', set('week weeks vaaram வாரம்'), 7], ['days', set('month months maasam masam மாசம் மாதம்'), 30], ['days', set('year years varusham வருஷம்'), 365], ['feet', set('feet foot ft adi அடி அடிக்கு'), 1], ['amt', set('rs rupees rupee rooba roobai ரூபாய் inr'), 1]];
const COUNT = Object.fromEntries('one:1 two:2 three:3 four:4 five:5 six:6 seven:7 eight:8 nine:9 ten:10 oru:1 onnu:1 rendu:2 irandu:2 moonu:3 moondru:3 naalu:4 anju:5 ainthu:5 aaru:6 ezhu:7 yezhu:7 ettu:8 onbathu:9 pathu:10 ஒரு:1 ரெண்டு:2 இரண்டு:2 மூணு:3 மூன்று:3 நாலு:4 நான்கு:4 அஞ்சு:5 ஐந்து:5 ஆறு:6 ஏழு:7 எட்டு:8 பத்து:10'.split(' ').map((x) => x.split(':')).map(([w, n]) => [sound(w), Number(n)]));
const FEET = new Set(WORDS.feet.split(',').map((w) => sound(w.trim())));
const BASE = { terms: TERMS, small: smallWords, tail: TAIL, times: timesOf(TERMS), over: OVER, under: UNDER, old: OLD, units: UNITS, count: COUNT, feet: FEET, inch: set('inch inches in இன்ச் இஞ்ச்') };
D = BASE;
const DICT = {}; const pairs = (t) => (t || '').split(/\s+/).filter(Boolean).map((x) => { const at = x.lastIndexOf(':'); return [sound(x.slice(0, at)), Number(x.slice(at + 1))]; }); const join = (a, t) => new Set([...set(t || ''), ...a]);
/** The words of one of the new languages: its own first, English and the trade words after them. Made once, when it is needed. */
function dictOf(lang) {
    const m = LANGS[lang]; if (!m) return BASE;
    if (DICT[lang]) return DICT[lang];
    const say = Object.fromEntries(m.say.split(' ').map((x) => x.split(':'))); const said = (w) => say[w] || sound(w); // words of one language that would sound alike
    const own = termsOf(m.words, said); const mine = new Set(own.filter((x) => x.parts.length === 1).map((x) => x.parts[0])); const small = new Set(m.small.replace(/\S+\*/g, '').split(/\s+/).filter(Boolean).map(said));
    // "hai" is no hello in Hindi: a word of the language itself is never read as English or Tanglish.
    const terms = [...own, ...TERMS.filter((x) => x.parts.length > 1 || (!mine.has(x.parts[0]) && !small.has(x.parts[0])))].sort((a, b) => b.parts.length - a.parts.length);
    return (DICT[lang] = {
        terms, say, own: mine, plain: small, small: new Set([...small, ...smallWords]), little: (m.small.match(/\S+(?=\*)/g) || []).map(sound), tail: m.tail, times: timesOf(terms), over: join(OVER, m.over), under: join(UNDER, m.under), old: join(OLD, m.old),
        units: [...m.units.map(([k, w, n]) => [k, set(w), n || 1]), ...UNITS], count: { ...COUNT, ...Object.fromEntries(pairs(m.count)) }, feet: join(FEET, m.words.feet.split(',').join(' ')), inch: join(BASE.inch, m.inch),
        big: new Map(pairs(m.big)), tens: new Map(pairs(m.tens)), said: new Map(pairs(m.said)), hundred: set(m.hundred), split: m.split, future: set(m.future || ''), cash: m.cash
    });
}
/** { minAmt, maxAmt, minDays, maxDays, minFeet, maxFeet } of the sentence; the words of it are taken. */
export function limitsIn(toks, used = new Set()) {
    const out = {};
    const s = (i) => toks[i]?.s || ''; const is = (l, i) => l.has(s(i)) || [...l].some((p) => p.length > 3 && fits(s(i), p, false));
    toks.forEach((t, i) => {
        const unit = D.units.find(([, l]) => is(l, i + 1));
        const n = /^\d+$/.test(t.s) ? Number(t.s) : unit?.[0] === 'days' ? D.count[t.s] || 0 : 0; if (!n) return;
        let up = 0; const took = [i]; // 1 = more than, -1 = less than
        if (D.over.has(s(i - 1)) || D.under.has(s(i - 1))) { up = D.over.has(s(i - 1)) ? 1 : -1; took.push(i - 1); }
        else if (s(i - 1) === THAN && (MORE.has(s(i - 2)) || LESS.has(s(i - 2)))) { up = MORE.has(s(i - 2)) ? 1 : -1; took.push(i - 1, i - 2); }
        const after = [i + 1, i + 2, i + 3].slice(0, unit ? 3 : 2).find((j) => D.over.has(s(j)) || D.under.has(s(j)) || (unit && D.old.has(s(j))));
        if (!up && after && (after - 1 === i || !/^\d+$/.test(s(after - 1)))) { up = D.under.has(s(after)) ? -1 : 1; took.push(after); }
        if (!up || (!unit && n < 100)) return;
        const kind = unit?.[0] || 'amt';
        out[`${up > 0 ? 'min' : 'max'}${{ days: 'Days', feet: 'Feet', amt: 'Amt' }[kind]}`] = n * (unit?.[2] || 1);
        if (unit) took.push(i + 1);
        took.forEach((j) => used.add(j)); if (after) for (let j = i + 1; j < after; j++) used.add(j);
    });
    return out;
}

/** The day, week, month or year a sentence is about, or null. used: places taken by it are added. */
export const periodIn = (toks, ideas, today, used = new Set()) => timesIn(toks, ideasIn(toks).marks, today, used, { count: D.count }).period;

// ------------------------------------------------------------------ rig, feet, names, places
/** rigs: [{ id, name }]. "rig 2" = the rig named so, else the second one. */
export function rigIn(toks, ideas, rigs, used = new Set(), marks = []) {
    if (!rigs.length) return null;
    for (const r of rigs) { // its whole name
        const parts = tokens(r.name);
        if (!parts.length || (parts.length === 1 && WORDS_OF_RIG.has(parts[0].s))) continue;
        for (let i = 0; i + parts.length <= toks.length; i++) if (parts.every((p, k) => toks[i + k].s === p.s || (k === parts.length - 1 && fits(toks[i + k].s, p.s, false)))) { parts.forEach((_, k) => used.add(i + k)); return r; }
    }
    if (!ideas.has('rig')) return null;
    const i = ideas.get('rig');
    const word = [1, 2, 3].find((n) => (marks.length ? [i - 1, i + 1].some((x) => marks[x]?.idea === `n${n}` || (toks[x]?.s.length > 5 && ORDER[n].some((w) => w[0] === toks[x].s[0] && w.slice(-3) === toks[x].s.slice(-3)))) : ideas.has(`n${n}`))); // "5 december mudhal" is not the first rig
    const j = [i + 1, i - 1].find((x) => /^\d{1,2}$/.test(toks[x]?.s || '') && byNumber(rigs, Number(toks[x].s)) && (Number(toks[x].s) <= rigs.length || !(toks[x + 1] && isFeet(toks[x + 1].s)))); // "rig 2 feet" is not two feet
    const n = j !== undefined ? Number(toks[j].s) : word;
    if (!n) return null;
    if (j !== undefined) used.add(j);
    return byNumber(rigs, n);
}
/** Every rig that is named: "rig 1 or rig 2", "rig 1 and 2". */
export function rigsIn(toks, marks, rigs, used = new Set()) {
    const out = [];
    const add = (r) => { if (r && !out.includes(r)) out.push(r); };
    toks.forEach((t, i) => {
        if (marks[i]?.idea !== 'rig') return;
        for (let j = i + 1; j < toks.length && j <= i + 5; j++) {
            if (/^\d{1,2}$/.test(toks[j].s) && rigs[Number(toks[j].s) - 1]) { add(byNumber(rigs, Number(toks[j].s))); used.add(j); } else if (!/^(and|or|um|&|vs|illa|matrum|versus)$/i.test(toks[j].raw) && marks[j]?.idea !== 'rig') break;
        }
    });
    return out;
}
const ORDER = [1, 2, 3].reduce((o, n) => ({ ...o, [n]: WORDS[`n${n}`].split(',').map((w) => sound(w.trim())).filter((w) => w.length > 5) }), {});
const byNumber = (rigs, n) => rigs.find((r) => tokens(r.name).some((t) => t.s === String(n))) || rigs[n - 1] || null;
const WORDS_OF_RIG = new Set(['rik', 'riks']);
const isFeet = (s) => D.feet.has(s) || [...D.feet].some((f) => f.length > 2 && s.startsWith(f) && D.tail.test(s.slice(f.length)));
/** "700 adi", "700ft": the feet, 20 to 3,000. A lone number that size counts too when nothing else took it. */
export function feetIn(toks, used = new Set()) {
    const ok = (n) => n >= 20 && n <= 3000;
    const i = toks.findIndex((t, k) => /^\d+$/.test(t.s) && ok(Number(t.s)) && toks[k + 1] && isFeet(toks[k + 1].s));
    if (i >= 0) { used.add(i); return Number(toks[i].s); }
    const j = toks.findIndex((t, k) => /^\d{3,4}$/.test(t.s) && ok(Number(t.s)) && !used.has(k));
    if (j < 0) return 0;
    used.add(j);
    return Number(toks[j].s);
}
const bare = (s) => s.replace(/[aeiouy]/g, '');
const NAME_SMALL = new Set(['sri', 'mr', 'mrs', 'dr', 'tiru', 'tirumati', 'selvi', 'no', 'name']);
/**
 * Names or places in the sentence, best first: list = [{ name, ... }] → [{ item, n }]. n = how many of its words were said.
 * "முருகனுக்கு", "murugan kitta" and "Murugan" are one. Words already used for something else are left alone.
 */
export function namesIn(toks, list, used = new Set(), others = []) { // others: places; "selam" is Salem, not a wrongly typed Selvam
    const free = toks.map((t, i) => ({ ...t, i })).filter((t) => !used.has(t.i) && t.s.length > 2 && !/^\d+$/.test(t.s));
    if (!free.length) return { hits: [], places: [] };
    const out = [];
    // "சேலத்துல" is Salem: the -am a place loses, and across the two scripts the letters without a, e, i, o, u.
    for (const t of free) { const m = (D.big ? /^(.{2,}?)atu?(l|la|il|ile|inu?|k|ku|kum|lirunt)?$/ : /^(.{2,}?)atu(l|la|k|ku|kum|lirunt)?$/).exec(t.s); t.am = m ? `${m[1]}am` : ''; t.bare = /[ऀ-ൿ]/.test(t.raw) ? bare(t.am || t.s) : ''; }
    const theirs = new Set(others.map((x) => sound(x.name))); const other = (t) => theirs.has(t.s) || theirs.has(t.am) || [...theirs].some((p) => t.bare.length > 2 && bare(p) === t.bare && p[0] === t.s[0]) || [...theirs].some((p) => p.length > 3 && fits(t.s, p, false));
    const like = (t, p) => t.am === p || (t.bare.length > 2 && p[0] === t.s[0] && (bare(p) === t.bare || (bare(p).length > 3 && t.bare.startsWith(bare(p)) && t.bare.length - bare(p).length < 2)));
    for (const item of list) {
        const parts = [...new Set(String(item.name || '').split(/[^\p{L}\p{M}\p{N}]+/u).map(sound))].filter((s) => s.length > 2 && !NAME_SMALL.has(s));
        const where = parts.map((p) => free.find((t) => t.s === p || (p.length > 3 && fits(t.s, p, false)) || (t.raw.length > 4 && p.length > t.s.length + 1 && p.startsWith(t.s) && String(item.name).toLowerCase().split(/[^\p{L}\p{M}]+/u).some((w) => w.startsWith(t.raw.toLowerCase())) && !D.terms.some((x) => x.parts.length === 1 && x.parts[0] === t.s)) /* "venkat" */ || (!(others.length && other(t)) && ((p.length > 5 && near(t.s, p) && !D.terms.some((x) => x.parts.length === 1 && x.parts[0].length > 3 && x.parts[0] !== p && near(t.s, x.parts[0]))) || like(t, p))))?.i).filter((i) => i !== undefined);
        const one = parts.length > 1 ? free.find((t) => t.s === sound(String(item.name).replace(/[^\p{L}\p{M}]+/gu, ''))) : null; // "ரவிகுமார்" for Ravi Kumar: a voice is written together
        if (one) { out.push({ item, n: parts.length, whole: true, where: [one.i] }); continue; }
        if (where.length) out.push({ item, n: new Set(where).size, whole: where.length === parts.length, where });
    }
    out.sort((a, b) => b.n - a.n || Number(b.whole) - Number(a.whole));
    const best = out.filter((x) => x.n === out[0].n); // "ravi" with a Ravi and a Ravi Kumar: both, never a guess
    return { hits: best.map((x) => x.item), places: [...new Set(best.flatMap((x) => x.where))] };
}

// ------------------------------------------------------------------ which question
// [question, points, ideas that must all be there]. '+x' = something found: +rig +feet +person +place +kind +day (day named) +soon (a day to come).
const RULES = [
    ['due', 4, 'due'], ['due', 5, 'who mustpay'], ['due', 4, 'mustpay money'], ['due', 3.5, 'mustpay'], ['due', 4, 'tocome money'], ['due', 3.5, 'tocome'], ['due', 5, 'due customer'], ['due', 5, 'due bill'], ['due', 6.5, 'due best'], ['due', 8, 'due customer best'], ['due', 5.5, 'due gst'], ['due', 5.5, 'due cash'], ['due', 5.5, 'due +old'], ['due', 6, 'due left'], ['due', 6.4, 'customer left'],
    ['topay', 4, 'ipay'], ['topay', 6, 'me mustpay'], ['topay', 6, 'whom mustpay'], ['topay', 6, 'whom due'], ['topay', 5, 'me due'], ['topay', 6, 'me ipay'], ['topay', 6, 'whom ipay'],
    ['shops', 3.5, 'shop'], ['shops', 7, 'shop due'], ['shops', 8, 'shop mustpay'], ['shops', 7, 'shop ipay'],
    ['salary', 5, 'salary'], ['salary', 8, 'staff mustpay'], ['salary', 7, 'staff due'], ['salary', 8, 'salary mustpay'], ['salary', 6, 'salary due'], ['salary', 7, 'staff ipay'], ['salary', 7, 'salary ipay'], ['salary', 6, 'staff advance'], ['salary', 7, 'salary paid'], ['salary', 8, 'staff salary paid'], ['salary', 3.2, 'advance'], ['salary', 5, 'advance +day'], ['salary', 5, 'advance howmuch'], ['salary', 6.8, 'advance least'], ['salary', 6.8, 'advance best'],
    ['staff', 3.5, 'staff'], ['staff', 5, 'camein staff'], ['staff', 5, 'camein who'], ['staff', 4, 'camein'], ['staff', 7, 'camein best'], ['staff', 7, 'camein least'], ['staff', 6, 'camein +rig'],
    ['work', 3.5, 'bore'], ['work', 4, 'bore howmuch'], ['work', 4, 'bore feet'], ['work', 4, 'feet +day'], ['work', 4, 'feet howmuch'], ['work', 5, 'bore +day'], ['work', 4, 'bill +day'], ['work', 4, 'bill howmuch'], ['work', 3.2, 'bill +rig'], ['work', 5, 'bill +place'], ['work', 4.6, 'bore +deep'], ['work', 6.5, 'bore +place +day'], ['work', 6.5, 'feet +place +day'],
    ['operators', 7, 'operator best'], ['operators', 5, 'operator feet'], ['operators', 4, 'operator'], ['operators', 4, 'speed'], ['operators', 6, 'operator speed'], ['operators', 6, 'who feet best'], ['operators', 6, 'who bore best'], ['operators', 6, 'operator least'],
    ['rigs', 6, 'rig best'], ['rigs', 7, 'rig best bore'], ['rigs', 7, 'rig best feet'], ['rigs', 7, 'rig best profit'], ['rigs', 7.5, 'rig least'], ['rigs', 8, '+rigs best'], ['rigs', 8, '+rigs cmp'], ['rigs', 8, '+rigs least'], ['rigs', 7.5, '+rigs bore'], ['rigs', 7.5, '+rigs feet'], ['rigs', 7.5, '+rigs profit'], ['rigs', 7.5, '+rigs spent'], ['rigs', 7.5, '+rigs got'], ['rigs', 7.5, 'rig best spent'], ['rigs', 7.5, 'rig best diesel'],
    ['profit', 5, 'profit'], ['got', 4, 'got'], ['got', 5, 'got money'], ['got', 5, 'got howmuch'], ['got', 5.5, 'money camein'], ['spent', 4, 'spent'], ['spent', 5, 'spent howmuch'], ['spent', 5, 'spent money'], ['gst', 5, 'gst'], ['gst', 6, 'gst paid'],
    ['got', 5, 'who paid'], ['got', 4, 'paid'], ['got', 6, 'paid customer'], ['spent', 6, 'me paid'], ['got', 5, 'upi'], ['got', 6.2, 'upi cash'], ['got', 6.2, 'upi got'], ['got', 6.4, 'cash paid'], ['got', 5.8, 'bank paid'], ['got', 6, 'bank got'], ['got', 6.2, 'upi cmp'], ['got', 7.2, 'bank cash'], ['got', 4.5, 'bank +over'], ['got', 7, 'bank bill'], ['got', 6, 'cash cmp'],
    ['spent', 5, '+kind'], ['spent', 7, '+kind spent'], ['spent', 7, '+kind paid'], ['spent', 7, '+kind when'], ['stock', 7.5, 'stock +kind'], ['spent', 7, 'spent best'], ['spent', 7, 'spent diesel +kind'], ['booking', 7.3, 'booking got'], ['booking', 7.3, 'booking got advance'],
    ['bank', 6.5, 'bank left'], ['bank', 9, 'bank enough'], ['bank', 5, 'bank'],
    ['diesel', 4, 'diesel'], ['diesel', 6, 'diesel left'], ['diesel', 6, 'diesel stock'], ['dieselused', 6.5, 'diesel used'], ['dieselused', 7, 'diesel spent'], ['dieselused', 5, 'diesel +day'], ['dieselused', 6.6, 'diesel when'], ['dieselused', 6.6, 'diesel avg'], ['dieselused', 6.6, 'diesel perfoot'], ['dieselused', 6.6, 'diesel perbore'], ['dieselrate', 7, 'diesel price'], ['dieselused', 6.2, 'diesel paid'],
    ['stock', 4, 'stock'], ['pipes', 5, 'pipe'], ['pipes', 7.6, 'pipe left'], ['pipes', 6, 'pipe stock'], ['pipesused', 7, 'pipe used'], ['pipesused', 6.5, 'pipe +day'], ['pipesused', 6.5, 'pipe spent'], ['pipesused', 7.6, 'pipe spent best'], ['pipesused', 6, 'pipe best'], ['pipesused', 6.5, 'pipe cmp'], ['pipesused', 6.2, 'pipe bore'], ['pipesused', 7.4, 'pipe used +day'],
    ['bits', 5, 'bit'], ['bits', 7, 'bit left'], ['hammers', 5, 'hammer'], ['hammers', 7, 'hammer feet'], ['hammers', 7, 'hammer left'],
    ['cash', 4, 'cash'], ['cash', 6, 'inhand'], ['cash', 5, 'cash left'], ['cash', 5, 'money left'], ['cash', 5.5, 'inhand money'], ['got', 6, 'cash got'], ['spent', 6, 'cash spent'], ['cash', 7, 'cash inhand'],
    ['booking', 5, 'booking'], ['booking', 6, 'bore +soon'], ['booking', 6.2, 'bore p_next'], ['booking', 3.5, '+soon'], ['booking', 7.2, 'booking +place'], ['booking', 7, 'booking advance'], ['booking', 8, 'booking best place'],
    ['depth', 4, 'depth'], ['depth', 6, 'depth +place'], ['depth', 6, 'feet +place'], ['work', 5, 'bore +place'], ['work', 6.4, 'bore +place howmuch'], ['rigs', 7.6, 'rig least profit'], ['depth', 3, '+place'], ['depth', 6.5, 'depth avg'], ['depth', 6, 'bore feet avg'], ['depth', 6.5, 'perbore feet'], ['depth', 6, 'bore depth avg'],
    ['topbore', 7, 'deepest'], ['topbore', 6.5, 'depth best'], ['topbore', 5.5, 'bore best'], ['topbore', 6.5, 'bill best'], ['topbore', 7.5, 'bill best +day'], ['topbore', 8, 'bore best profit'], ['topcust', 6, 'customer best'], ['topcust', 7, 'customer best bill'],
    ['places', 5, 'village'], ['places', 7, 'village bore'], ['places', 9, 'village best'], ['places', 9, 'village least'], ['places', 7, 'village due'], ['places', 7, 'village booking'],
    ['water', 6, 'water'], ['water', 6, 'dry'], ['water', 8, 'water bore'], ['water', 8, 'dry bore'], ['water', 9, 'water got bore'], ['water', 9, 'water dry'], ['water', 10, 'water village best'], ['water', 9.5, 'dry bore best'],
    ['price', 4, 'price'], ['price', 7, 'price +feet'], ['price', 5, 'price bore'], ['price', 5, 'price feet'], ['price', 5, '+feet howmuch'], ['price', 3, '+feet'], ['price', 7, 'price +place'],
    ['quotes', 5, 'quotation'], ['quotes', 6, 'quotation due'], ['quotes', 7.2, 'quotation +place'], ['price', 7.5, 'quotation +feet'], ['lastbill', 6, 'lastbill'], ['work', 2.5, 'bill'],
    ['papers', 5, 'papers'], ['papers', 7, 'papers +rig'], ['emi', 5, 'emi'], ['emi', 6.5, 'emi due'], ['emi', 7, 'emi mustpay'], ['emi', 7, 'emi paid'], ['agents', 5, 'agent'], ['agents', 7, 'agent mustpay'], ['agents', 7, 'agent due'], ['agents', 7, 'agent best'], ['agents', 7, 'agent paid'], ['customers', 3.5, 'customer'], ['customers', 4, 'customer howmuch'],
    ['panchang', 7, 'nalla'], ['howto', 4, 'howto'], ['howto', 9, 'howto act'], ['summary', 4, 'summary'], ['summary', 3, 'total'], ['summary', 5, 'summary +day'], ['summary', 3, '+day'], ['summary', 2, 'money'], ['todo', 6.5, 'todo'], ['enough', 3.2, 'enough'],
    ['person', 5, '+person'], ['person', 9, '+person due'], ['person', 9, '+person mustpay'], ['person', 9, '+person tocome'], ['person', 9, '+person salary'], ['person', 9, '+person advance'], ['person', 7, '+person camein'], ['person', 7, '+person bill'], ['person', 7, '+person got'], ['person', 7, '+person left'], ['person', 7, '+person feet'], ['person', 7, '+person bore'], ['person', 8, '+person agent'], ['person', 8, '+person shop'], ['person', 9, '+person paid'], ['person', 9, '+person when'], ['person', 9, '+person phone'], ['person', 8, '+person booking'], ['person', 8, '+person money'], ['person', 9, '+person upi'], ['person', 9, '+person cash'],
    ['hello', 2, 'hello'], ['thanks', 2, 'thanks'], ['whoru', 6, 'whoru']
].map(([id, pts, need]) => ({ id, pts, need: need.split(' ') }));
export const QUESTIONS = [...new Set(RULES.map((r) => r.id))];
/** What the trained second opinion (askModel.js) looks at: the ideas, two ideas in a row, what was found, how a word sounds. Never a name, a village or a number. */
export function signs({ toks, ideas, marks, slots, names, first }) {
    const f = new Set(['~']);
    for (const k of ideas.keys()) if (!/^(p_|m\d|n\d|wd\d)/.test(k)) f.add(`i:${k}`);
    for (const k of slots) f.add(k);
    if (first) f.add(`r:${first}`);
    const row = marks.filter((m) => m && !/^(p_|m\d|n\d|wd\d)/.test(m.idea)).map((m) => m.idea);
    row.forEach((k, i) => { if (i) f.add(`${row[i - 1]}>${k}`); });
    const words = toks.filter((t, i) => !names.has(i) && !/\d/.test(t.s)).map((t) => t.s);
    words.forEach((w, i) => { f.add(`w:${w}`); if (i) f.add(`w:${words[i - 1]} ${w}`); });
    f.add(toks.length < 3 ? 'n:s' : toks.length < 8 ? 'n:m' : 'n:l');
    return [...f];
}
let names = IDS; let WEIGHT = new Map(); let namesMore = []; let WEIGHT_MORE = new Map(); // MORE = Hindi, Kannada, Telugu, Malayalam: comes when it is asked in (askMore.js)
/** The trained part: which question, and what every sign says for it. scripts/ask-train.mjs puts in its own to examine it. */
export const weigh = (pack) => new Map(pack.split('\n').filter(Boolean).map((l) => { const [f, w] = l.split('\t'); return [f, w.split(',').map((x) => { const [k, v] = x.split(':'); return [Number(k), Number(v) / 10]; })]; }));
export function learn(ids, pack, more = false) { if (more) { namesMore = ids; WEIGHT_MORE = weigh(pack); } else { names = ids; WEIGHT = weigh(pack); } }
learn(IDS, PACK);
/** The second opinion: [{ id, p }], likeliest first; p is between 0 and 1. [] before it is trained. */
export function opinion(seen, lang = '') { // lang: one of the new languages has its own
    const W = LANGS[lang] ? WEIGHT_MORE : WEIGHT; const ids = LANGS[lang] ? namesMore : names;
    return W.size ? vote(ids, W, seen) : [];
}
export function vote(ids, W, seen) {
    const s = ids.map(() => 0);
    for (const f of seen) for (const [k, v] of W.get(f) || []) s[k] += v;
    const top = Math.max(...s); const e = s.map((v) => Math.exp(v - top)); const all = e.reduce((a, b) => a + b, 0);
    return e.map((v, k) => ({ id: ids[k], p: v / all })).sort((a, b) => b.p - a.p);
}
/** How sure it has to be: alone (take), when the rules say the same (same), when the rules say another thing that it finds possible
 *  (agree); every word nobody knew asks for more (more). Found by examining with questions that were kept back. */
export const LINE = { take: 0.7, same: 0.5, agree: 0.45, more: 0.1 };
const SURE = 3; // fewer points than this: ask back
const CLOSE = 0.4; // the second one this near: ask back

export function score(has) {
    const by = new Map();
    for (const r of RULES) if (r.pts > (by.get(r.id)?.pts || 0) && r.need.every(has)) by.set(r.id, r);
    return [...by.values()].sort((a, b) => b.pts - a.pts);
}
/** Questions that are a sum over a time: these can be held against another time, explained and spread over a foot or a bore. */
export const SUMS = ['profit', 'spent', 'got', 'work', 'dieselused', 'summary'];
/** Ideas that only say HOW it is asked: a sentence with nothing else goes on from the last question. */
const TWIST = /^(polite$|p_|m\d|n\d|wd\d|rig$|left$|howmuch$|me$|who$|whom$|money$|why$|cmp$|avg$|perbore$|perfoot$|when$|he$|upi$|bank$|least$|best$|enough$|total$|phone$|paid$|act$|howto$)/;
/** Things one can ask about side by side: "diesel and pipes left". */
const SIDE = { diesel: 'diesel', pipe: 'pipes', bit: 'bits', hammer: 'hammers', booking: 'booking', salary: 'salary', emi: 'emi', papers: 'papers', got: 'got', spent: 'spent', profit: 'profit', due: 'due', quotation: 'quotes' };
const KINDS = { x_food: 'Food', x_service: 'Service & spares', x_tyre: 'Tyres', x_rent: 'Rent', x_bike: 'Bike', x_toll: 'Toll' };

/**
 * The sentence, understood: { lang, id, sure, maybe: [ids], period, vs, up, rig, rigs, feet, people, also, places, limit, modes, kinds, pipe, topic, key, rest }.
 * know = { today, rigs, people: [{ name, kind, id }], places: [{ name }], kinds: [{ name }], learned: [{ key, id, word }], last: the one before }.
 */
export function understand(text, know = {}) {
    const lang = langOf(text, know.used);
    return within(lang, () => read(text, know, lang));
}
function read(text, know, lang) {
    const today = know.today;
    text = String(text || '').replace(/\bdid\b(.*?)\bcollect\b/i, 'did$1collected'); // "how much did rig 1 collect" is money that came, "to collect" is money to come
    text = text.replace(/\b(whom?|which customers?)\b[^.?]*?\bcollect\b(\s+(money|cash|payments?|dues))?(\s+from)?/i, 'who has to pay me');
    const toks = toksHere(text);
    const used = new Set();
    const limit = limitsIn(toks, used);
    const { ideas, marks } = ideasIn(toks, used, D.big ? namesIn(toks, [...(know.places || []), ...(know.people || [])], used).places : []);
    settle(toks, ideas, marks, used);
    const cmp = ideas.has('cmp');
    const pipe = pipeIn(toks, ideas, marks, used);
    forgiveTime(toks, ideas, marks, used, know);
    let { period, vs, up } = timesIn(toks, marks, today, used, { cmp, count: D.count, rigs: (know.rigs || []).length });
    const rigs = know.rigs || [];
    const more = rigsIn(toks, marks, rigs, used);
    const rig = more[0] || rigIn(toks, ideas, rigs, used, marks);
    const feet = limit.minFeet || limit.maxFeet ? 0 : feetIn(toks, used);
    const who = namesIn(toks, know.people || [], used, know.places || []);
    who.places.forEach((i) => used.add(i));
    if (who.hits.length > 1) { // "Ravi Paramathi": the village says which Ravi
        const near = namesIn(toks, who.hits.filter((x) => x.place).map((x) => ({ name: x.place, x })), used);
        if (near.hits.length) { who.hits = near.hits.map((h) => h.x); near.places.forEach((i) => used.add(i)); }
    }
    const apart = splitNames(toks, who.hits); // "Murugan and Selvam": two people, not two with one name
    const second = apart ? { hits: [], places: [] } : who.hits.length ? namesIn(toks, know.people || [], used, know.places || []) : { hits: [], places: [] };
    second.places.forEach((i) => used.add(i));
    const where = who.hits.length ? { hits: [], places: [] } : namesIn(toks, know.places || [], used);
    where.places.forEach((i) => used.add(i));
    const own = namesIn(toks, know.kinds || [], used); // the names of this business for its expenses
    own.places.forEach((i) => used.add(i));
    const kinds = [...Object.keys(KINDS).filter((k) => ideas.has(k)).map((k) => ({ key: k.slice(2), name: KINDS[k] })), ...own.hits.map((x) => ({ key: '', name: x.name }))];
    forgive(toks, ideas, used);
    const last = know.last;
    if (ideas.has('he') && !who.hits.length && last?.people?.length === 1) who.hits = last.people; // "his number?"
    if (up && ideas.has('booking')) period = up; // "Monday" for a booking is the coming one
    const soon = period && period.from > today;
    const SLOT = { '+rig': Boolean(rig), '+rigs': more.length > 1, '+feet': feet > 0, '+person': who.hits.length > 0, '+place': where.hits.length > 0, '+kind': kinds.length > 0, '+day': Boolean(period) && !soon, '+soon': Boolean(soon), '+old': Boolean(limit.minDays), '+over': Boolean(limit.minAmt), '+deep': Boolean(limit.minFeet || limit.maxFeet) };
    const has = (n) => SLOT[n] ?? ideas.has(n);
    const list = score(has);
    const slots = Object.keys(SLOT).filter((k) => SLOT[k]);
    const seen = signs({ toks, ideas, marks, slots, names: new Set([...who.places, ...second.places, ...where.places]), first: list[0]?.id });
    const key = keyOf(toks, ideas);
    const left = toks.filter((t, i) => !used.has(i) && !/^(x+|\d)$/.test(t.s) && !(who.hits.length && NAME_SMALL.has(t.s)));
    const modes = [ideas.has('upi') ? 'upi' : '', ideas.has('bank') ? 'bank' : '', toks.some((t) => /^(cash|கேஷ்|ரொக்கம்|rokkam)/i.test(t.raw) || D.cash?.test(t.raw)) && !ideas.has('inhand') ? 'cash' : ''].filter(Boolean);
    const out = {
        lang, period, vs, up, rig: more.length > 1 ? null : rig, rigs: more.length > 1 ? more : [], feet, people: who.hits, also: second.hits, apart, places: where.hits, limit, modes, kinds, pipe, ideas, seen, short: toks.length < 3, key, rest: left.map((t) => t.raw).join(' '), need: list[0]?.need || [],
        id: list[0]?.id || '', topic: '', sure: false, maybe: list.length ? list.slice(0, 3).map((x) => x.id) : ideas.has('left') || ideas.has('money') ? ['cash', 'due', 'diesel', 'pipes'] : [] // "what is the balance": of what?
    };
    const taught = key && (know.learned || []).find((x) => x.key === key);
    if (taught) return { ...out, id: taught.id, sure: true, taught: true };
    if (/^\s*how to\b/i.test(text) && list[0]?.id !== 'panchang') return { ...out, id: 'howto', sure: true, maybe: ['howto'] };
    out.sure = Boolean(list[0]) && list[0].pts >= SURE && !(list[1] && list[0].pts - list[1].pts < CLOSE) || (list.length === 1 && ['hello', 'thanks'].includes(list[0].id));
    // "And rig 2?", "last month?", "only UPI?", "why?": the same question again with the new part.
    const only = [...ideas.keys()].filter((k) => !TWIST.test(k) && !(k === 'cash' && modes.includes('cash') && ['got', 'spent'].includes(last?.id)));
    const changed = rig || more.length > 1 || period || feet || where.hits.length || kinds.length || pipe || (modes.length && ['got', 'spent', 'person'].includes(last?.topic || last?.id)) || Object.keys(limit).length || ['why', 'cmp', 'avg', 'perbore', 'perfoot', 'when', 'phone', 'paid', 'least', 'enough'].some((k) => ideas.has(k));
    const lost = ((period || vs) && NO_TIME.includes(last?.topic || last?.id)) || (feet && list[0]?.id === 'price' && last?.id !== 'price'); // "shop dues", then "today": a new question; "700 feet" is a price
    if (last?.id && !only.length && !left.length && changed && !lost && toks.length <= 8 && !['hello', 'thanks', 'whoru', 'howto'].includes(last.id)) {
        if (last.people?.length === 1 && !who.hits.length && (last.id === 'person')) return turn({ ...out, id: 'person', people: last.people, sure: true, again: true });
        if (last.id !== 'person' && !who.hits.length) {
            const base = SUMS.includes(last.topic) ? last.topic : last.id;
            const id = soon && !['booking', 'panchang', 'diesel', 'pipes', 'enough'].includes(base) ? 'booking' : base;
            return turn({ ...out, id, sure: true, again: true, period: period || last.period || null, vs, rig: out.rigs.length ? null : rig || last.rig || null, feet: feet || last.feet || 0, places: where.hits.length ? where.hits : last.places || [], kinds: kinds.length ? kinds : last.kinds || [], modes: modes.length ? modes : last.modes || [], pipe: pipe || last.pipe || '', limit: { ...last.limit, ...limit } }, last.topic && !['why', 'cmp', 'avg', 'perbore', 'perfoot'].some((k) => ideas.has(k)) ? last.id : '');
        }
    }
    if (!out.sure && !list.length && left.length === 1) { // a new word it was taught in another sentence
        const word = left[0].s; const hit = (know.learned || []).find((x) => x.word && x.word === word);
        if (hit) return turn({ ...out, id: hit.id, sure: true, taught: true });
    }
    return both(turn(out), opinion(seen, lang));
}
/** What the new languages say in another way: "कल" is yesterday and tomorrow, "క్రితం నెల" last month, "बाकी" of diesel is what is left. */
export function settle(toks, ideas, marks, used) {
    if (!D.big) return;
    const turnTo = (i, idea) => { const was = marks[i]?.idea; if (was && !marks.some((m, j) => j !== i && m?.idea === was)) ideas.delete(was); marks[i] = { idea, n: marks[i]?.n || 1 }; if (!ideas.has(idea)) ideas.set(idea, i); used.add(i); };
    const coming = ['booking', 'enough', 'todo', 'p_next', 'mustpay'].some((k) => ideas.has(k)) || toks.some((t) => D.future.has(t.s));
    toks.forEach((t, i) => {
        const k = marks[i]?.idea; const n = (j) => /^\d+$/.test(toks[j]?.s || '');
        if (k === 'p_kal') turnTo(i, coming ? 'p_tom' : 'p_yest'); else if (k === 'p_parso') turnTo(i, coming ? 'p_after' : 'p_before2');
        else if (k === 'p_since' && n(i - 1) && n(i + 1)) turnTo(i, 'p_to'); // 5 से 12 दिसंबर
        else if (k === 'p_ago' && /^p_(week|month|year)$/.test(marks[i + 1]?.idea || '') && !n(i - 1)) turnTo(i, 'p_last');
        else if (t.s === 'kolam' && /^p_(this|last|next)$/.test(marks[i - 1]?.idea || '')) turnTo(i, 'p_year'); // ഈ കൊല്ലം; alone it is the town
    });
    if (ideas.has('profit') && ideas.has('got') && !/^[ck]ol+ec|^va[sr]u?[lv]|^pirivu|कलेक्शन|वसूल|उगाही|ಕಲೆಕ್ಷನ್|ವಸೂಲಿ|కలెక్షన్|వసూలు|കളക്ഷൻ|വരവ്|പിരിവ്/i.test(toks[ideas.get('got')]?.raw || '')) { marks[ideas.get('got')] = null; ideas.delete('got'); } // "లాభం ఎంత వచ్చింది": how much profit came
    if (ideas.has('due') && ['diesel', 'pipe', 'stock', 'bit', 'hammer'].some((k) => ideas.has(k)) && !['shop', 'customer', 'who', 'staff', 'mustpay', 'tocome', 'whom'].some((k) => ideas.has(k))) turnTo(ideas.get('due'), 'left');
}
const NO_TIME = ['shops', 'topay', 'emi', 'agents', 'papers', 'depth', 'price', 'bank', 'cash', 'bits', 'hammers', 'stock', 'lastbill', 'todo'];
const ASPECT = ['compare', 'why', 'average', 'enough']; // found by a word that says it: "why", "per foot"
/** The rules and the second opinion together. They do not agree: not sure, and both are offered. */
function both(u, say) {
    if (!say.length || u.taught) return u;
    const [top] = say; const p = (id) => say.find((x) => x.id === id)?.p ?? 1; // a question it was not taught: the rules decide
    const maybe = [...new Set([top.p >= 0.3 ? top.id : '', u.sure ? u.id : '', ...u.maybe, ...say.slice(0, 3).filter((x) => x.p > 0.08).map((x) => x.id)])].filter((id) => id && id !== 'none').slice(0, 3);
    if (top.id === 'none' && top.p >= 0.6) return { ...u, id: '', sure: false, maybe: u.sure && p(u.id) <= 0.15 ? [] : u.maybe };
    if (u.id === 'person' && u.people.length && !(top.id === 'howto' && top.p >= LINE.take)) return u; // a name was said
    if (u.sure && ASPECT.includes(u.id) && (top.id === u.id || p(u.id) >= 0.05 || top.id === u.topic || top.p < 0.9) && u.rest.split(' ').length < 4) return u;
    const need = Math.min(3, u.rest ? u.rest.split(' ').length : 0) * LINE.more;
    if (u.sure && top.id === u.id) { if (top.p >= LINE.same + need || (u.short && !u.rest)) return u; /* "today", "bookings" */ } else if (top.p >= Math.min(0.97, LINE.take + need) && top.id !== 'person') return turn({ ...u, id: top.id, topic: ASPECT.includes(top.id) ? topicOf(u, top.id) : '', sure: true, maybe: [top.id] }, '', true);
    else if (u.sure && p(u.id) >= LINE.agree + need) return u;
    return { ...u, id: u.sure ? u.id : top.id, sure: false, maybe };
}
/** "why", "compare", "average" said without its word: of what? The sum that was named, else the whole. */
const topicOf = (u, id) => (id === 'enough' ? (u.ideas.has('diesel') ? 'diesel' : u.ideas.has('pipe') ? 'pipes' : '') : ['profit', 'spent', 'got'].find((k) => u.ideas.has(k)) || (u.ideas.has('diesel') ? 'dieselused' : u.ideas.has('bore') || u.ideas.has('feet') ? 'work' : id === 'why' ? 'profit' : 'summary'));
/** "why", "against last month", "per foot", "enough": what is asked about the thing. keep = stay with this kind of question. */
function turn(u, keep = '', picked = false) {
    if (picked && ASPECT.includes(u.id)) return u;
    if (u.vs && u.id === 'howto') u = { ...u, id: 'summary' }; // "how is this month against last"
    const has = (k) => u.ideas.has(k); const to = (id, topic = u.id) => ({ ...u, id, topic, sure: true, maybe: [id] });
    if (['compare', 'why', 'average'].includes(keep) && SUMS.includes(u.id)) return to(keep);
    if (has('enough') && !['bank', 'person', 'howto', 'cash'].includes(u.id)) return to('enough', ['diesel', 'dieselused'].includes(u.id) ? 'diesel' : ['pipes', 'pipesused'].includes(u.id) ? 'pipes' : '');
    if (u.id === 'dieselrate' && ['why', 'perfoot', 'perbore', 'avg'].some(has)) u = { ...u, id: 'dieselused' }; // "diesel cost per foot"
    const sum = SUMS.includes(u.id) ? u.id : u.id === 'diesel' ? 'dieselused' : ['', 'price', 'depth'].includes(u.id) ? '' : null;
    if (sum === null) return u;
    if (has('why') && sum) return to('why', sum);
    if ((has('cmp') || u.vs) && !u.modes.length && (sum || u.vs)) return to('compare', sum || (u.id === 'price' ? 'rate' : 'summary'));
    if (has('least') && sum && u.id !== 'summary' && !u.kinds.length && !u.rigs.length && has('best')) return to('compare', sum); // "more or less?"
    if ((has('perbore') || has('perfoot') || has('avg')) && u.id !== 'depth' && !(u.id === 'price' && u.feet)) return to('average', sum === 'dieselused' ? 'dieselused' : sum || (u.id === 'price' ? 'rate' : ''));
    return u;
}
/** 7", 10" or 5" pipe, when pipes are asked about. */
function pipeIn(toks, ideas, marks, used) {
    const got = toks.flatMap((t, i) => (/^(5|7|10)$/.test(t.s) && (D.inch.has(toks[i + 1]?.s) || (ideas.has('pipe') && (marks[i + 1]?.idea === 'pipe' || marks[i - 1]?.idea === 'pipe'))) ? [[t.s, i]] : []));
    if (!got.length) return '';
    got.forEach(([, i]) => used.add(i));
    return [...new Set(got.map(([n]) => ({ 5: 'pvc5', 7: 'casing1', 10: 'casing2' }[n])))].join(' ');
}
/** Names that were said with different words are different people: [[Murugan …], [Selvam …]], else null. */
function splitNames(toks, hits) {
    if (hits.length < 2) return null;
    const groups = new Map();
    for (const x of hits) { const w = namesIn(toks, [x]).places.sort().join(); groups.set(w, [...(groups.get(w) || []), x]); }
    const keys = [...groups.keys()];
    return keys.length === 2 && !keys[0].split(',').some((i) => keys[1].split(',').includes(i)) ? [...groups.values()] : null;
}

const CUT = /[;?\n।]+|,(?!\d)|\s(?:and|also|then|plus|apram|aprm|appuram|apuram|appram|matrum|அப்புறம்|மற்றும்)\s|\s*&\s*/i;
/** Every question in the sentence, at most three: [u]. One that is unsure alone stays together with the others. */
export function understandAll(text, know = {}) {
    const whole = understand(text, know);
    const parts = (list) => list.slice(0, 3).map((u) => ({ ...u, sure: true }));
    if (whole.taught || whole.again || whole.lang === 'other') return [whole];
    if (whole.id === 'person' && (whole.apart || whole.also.length === 1)) return parts((whole.apart || [whole.people, whole.also]).map((people) => ({ ...whole, people, also: [], apart: null })));
    if (['howto', 'compare', 'why', 'rigs', 'places', 'water', 'person', 'enough', 'topbore', 'todo', 'panchang'].includes(whole.id) || whole.vs || whole.modes.length > 1) return [whole];
    const more = LANGS[whole.lang]?.cut; const said = String(text || '').split(CUT).flatMap((t) => (more ? ` ${t} `.split(new RegExp(more.source, 'i')) : [t])).map((t) => t.trim()).filter(Boolean);
    if (said.length > 1) {
        let last = know.last; const got = [];
        for (const t of said) { const u = understand(t, { ...know, last }); got.push(u); if (u.sure) last = u; }
        const real = got.filter((u) => !['hello', 'thanks'].includes(u.id));
        if (real.length === 1 && got.length > 1 && real[0].sure) return real;
        if (real.length > 1 && real.every((u) => u.sure) && new Set(real.map((u) => u.id)).size === real.length) {
            const day = real.filter((u) => u.period); const one = real.filter((u) => u.rig); const place = real.filter((u) => u.places.length);
            return parts(real.map((u) => ({ ...u, period: u.period || (day.length === 1 ? day[0].period : null), rig: u.rig || (one.length === 1 ? one[0].rig : null), places: u.places.length ? u.places : place.length === 1 ? place[0].places : [] })));
        }
    }
    if (whole.sure && SIDE_IDS.has(whole.id)) { // "diesel pipe evlo iruku": two things without a word between them
        const more = Object.keys(SIDE).filter((k) => whole.ideas.has(k) && !whole.need.includes(k) && SIDE[k] !== whole.id && !(k === 'got' && whole.ideas.has('spent')) && !(k === 'booking' && whole.id === 'bits') && !(['got', 'due', 'spent'].includes(k) && ['booking', 'salary', 'emi', 'papers', 'quotes'].includes(whole.id)));
        if (more.length) return parts([whole, ...more.map((k) => ({ ...whole, id: SIDE[k], topic: '' }))]);
    } else if (!whole.sure && whole.maybe.length > 1) {
        const both = Object.keys(SIDE).filter((k) => whole.ideas.has(k));
        if (both.length === 2) return parts(both.map((k) => ({ ...whole, id: SIDE[k], topic: '' })));
    }
    return [whole];
}
const SIDE_IDS = new Set(Object.values(SIDE));
/** What a sentence is about, without days, rigs and names: what it learns is kept under this. */
export function keyOf(toks, ideas) {
    const taken = new Set(ideas.values());
    const words = toks.filter((t, i) => !/\d/.test(t.s) && !smallWords.has(t.s) && !taken.has(i)).map((t) => t.s);
    return [...[...ideas.keys()].filter((k) => !/^(p_|m\d|n\d|wd\d)/.test(k)).sort(), ...words.sort()].join(' ');
}

// ------------------------------------------------------------------ hiding names before a report goes out
const DOTS = '●●●';
/** Numbers and every known name are taken out: what is left tells us how it was asked, not who or how much. */
export function hideNames(text, names = []) {
    const secret = new Set(names.flatMap((n) => String(n || '').split(/[^\p{L}\p{M}]+/u)).map(sound).filter((s) => s.length > 2 && !smallWords.has(s)));
    return String(text || '').replace(/[₹+]?\d[\d,.]*/g, DOTS).split(/(\s+)/).map((w) => {
        const s = sound(w);
        return s.length > 2 && [...secret].some((x) => s === x || (x.length > 3 && s.startsWith(x))) ? DOTS : w;
    }).join('').replace(/(●●●[\s,.-]*){2,}/g, `${DOTS} `).trim();
}
