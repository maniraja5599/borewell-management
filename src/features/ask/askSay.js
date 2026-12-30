// Ask DrillRig: how an answer is said in Hindi, Kannada, Telugu and Malayalam (pure, tests/askTell.test.js).
// The answers write English, Tanglish and Tamil side by side: say(en`${n} pipes left`, 'tl', 'ta'). For the other languages the
// English sentence is the key: "{} pipes left" → "{1} ಪೈಪ್ ಉಳಿದಿದೆ" (tell/kn.js). A sentence without a row is said in English.
const ROWS = {}; // language → Map(English → its words)
const DAYS = {}; // language → the words of a time
/** askMore.js brings one language (tell/hi.js …): rows = { English: its words }, times = the words of a time. */
export function addSay(lang, { rows, times }) { ROWS[lang] = new Map(Object.entries(rows)); DAYS[lang] = times; }
export const speaks = (lang) => Object.hasOwn(ROWS, lang);

/** An English sentence that remembers its parts. */
export const en = (s, ...a) => ({ s, a, toString() { return s.reduce((t, x, i) => t + a[i - 1] + x); } });
// Small words that change the sentence around them: they belong to the key, "{} is {} more than {}".
export const FOLD = new Set(['', 's', 'is', 'are', ' is', 's are', ' needs', 's need', 'person', 'people', 'person has', 'people have', 'more', 'less', 'most', 'least', 'the most', 'the least', 'The most', 'The least', ', the most', ', the least', 'above', 'below', 'highest', 'lowest', 'Billed', ' and casing', 'drilled', 'made', 'spent', 'brought in', 'used', 'You', 'get', 'gets', 'Diesel', 'Expenses', ' So the profit looks higher than it was.']);
export const missing = new Set(); // what had no row (the tests look at it)
const fill = (t, a) => t.replace(/\{(\d)\}/g, (_, n) => a[n - 1] ?? '');
function tell(v, lang) {
    const rows = ROWS[lang];
    if (typeof v !== 'object') { const t = rows.get(String(v)); if (t === undefined && v) missing.add(String(v)); return t ?? String(v ?? ''); }
    const key = (fold) => { const rest = []; const k = v.s.reduce((t, x, i) => { const w = v.a[i - 1]; if (fold && FOLD.has(w)) return t + w + x; rest.push(rows.get(w) ?? w); return `${t}{}${x}`; }); return [rows.get(k), rest, k]; };
    const [a, args, k] = key(true); if (a !== undefined) return fill(a, args);
    const [b, all] = key(false); if (b !== undefined) return fill(b, all);
    missing.add(k); return String(v);
}
/** say(en, tl, ta) for one language. */
export const sayIn = (lang) => (e, tl, ta) => String(lang === 'en' ? e : lang === 'tl' ? tl ?? e : lang === 'ta' ? ta ?? tl ?? e : tell(e, lang));

const MONTH = /^(?:in )?(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d{4})$/;
/** The time of an answer: "this month", "on 5 Dec", "from 1 Oct to 29 Dec", "3 weeks ago" … the English label is the key. */
export function whenIn(lang, p) {
    const l = p.label; if (!speaks(lang)) return l[lang] ?? l.en;
    const W = DAYS[lang]; const t = l.en; if (W[t]) return W[t];
    const put = (k, ...a) => fill(W[k], a); let m;
    const one = (x) => W[x] || x;
    if ((m = MONTH.exec(t))) return put('in month', `${W.months?.[m[1]] || m[1]} ${m[2]}`);
    if ((m = /^from (.+) to (.+)$/.exec(t))) return put('from to', one(m[1]), one(m[2]));
    if ((m = /^since (.+)$/.exec(t))) return put('since', one(m[1]));
    if ((m = /^(?:in )?(?:the )?(last|next) (\d+) (day|week|month|year)s?$/.exec(t))) return put(m[1], m[2], W[m[3]]);
    if ((m = /^(\d+) (day|week|month|year)s? ago$/.exec(t))) return put('ago', m[1], W[`ago ${m[2]}`] || W[m[2]]);
    if ((m = /^on (\w+day), (.+)$/.exec(t))) return put('on', `${one(m[1])}, ${m[2]}`);
    if ((m = /^on (.+)$/.exec(t))) return put('on', one(m[1]));
    missing.add(`time: ${t}`); return t;
}
