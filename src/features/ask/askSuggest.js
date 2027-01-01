// Ask DrillRig: whole questions offered while typing, in the language that is typed (pure, tests/askTrain.test.js).
// "die" → "diesel evlo iruku" or "Diesel left"; "muru" → "Murugan evlo tharanum". Every sentence here is one Chittu understands:
// the test asks each of them.
import { SCRIPTS, langOf, tokens } from './askMath.js';

/** id → [English, Tanglish, Tamil], several ways to say it, the usual one first. */
export const SAYINGS = {
    due: [['who has to pay', 'yaar panam tharanum', 'யார் பணம் தரணும்'], ['dues above 50000', '50000 mela yaar tharanum', '50000 மேல யார் தரணும்'], ['dues more than 90 days', '90 naalukku mela baaki', '90 நாளுக்கு மேல பாக்கி'], ['who owes the most', 'yaar adhigama tharanum', 'யார் அதிகமா தரணும்'], ['pending amount', 'baaki evlo', 'பாக்கி எவ்வளவு']],
    topay: [['what do i have to pay', 'naan yaaruku kudukanum', 'நான் யாருக்கு கொடுக்கணும்']],
    shops: [['shop dues', 'kadaiku evlo kudukanum', 'கடைக்கு எவ்வளவு கொடுக்கணும்'], ['dealer dues', 'dealer ku evlo kudukanum', 'டீலருக்கு எவ்வளவு கொடுக்கணும்']],
    work: [['bores this month', 'intha maasam evlo bore', 'இந்த மாசம் எத்தனை போர்'], ['feet drilled today', 'innaiku evlo adi', 'இன்னைக்கு எத்தனை அடி'], ['bores last month', 'pona maasam evlo bore', 'போன மாசம் எத்தனை போர்'], ['bills this week', 'intha vaaram evlo bill', 'இந்த வாரம் எத்தனை பில்'], ['feet in the last 3 months', 'kadaisi 3 maasam evlo adi', 'கடைசி 3 மாசம் எத்தனை அடி']],
    got: [['collection today', 'innaiku evlo panam vandhuchu', 'இன்னைக்கு எவ்வளவு பணம் வந்துச்சு'], ['money that came this month', 'intha maasam vasool evlo', 'இந்த மாசம் வசூல் எவ்வளவு'], ['upi collection this month', 'upi la evlo vandhuchu', 'யுபிஐல எவ்வளவு வந்துச்சு'], ['collection yesterday', 'nethu vasool evlo', 'நேத்து வசூல் எவ்வளவு']],
    spent: [['expenses this month', 'intha maasam selavu evlo', 'இந்த மாசம் செலவு எவ்வளவு'], ['expenses today', 'innaiku selavu evlo', 'இன்னைக்கு செலவு எவ்வளவு'], ['food expense', 'saapadu selavu evlo', 'சாப்பாடு செலவு எவ்வளவு'], ['service expense', 'service selavu evlo', 'சர்வீஸ் செலவு எவ்வளவு'], ['tyre expense', 'tyre selavu evlo', 'டயர் செலவு எவ்வளவு'], ['biggest expense this month', 'edhu adhigama selavu', 'எது அதிகமா செலவு']],
    profit: [['profit this month', 'intha maasam laabam evlo', 'இந்த மாசம் லாபம் எவ்வளவு'], ['profit last 3 months', 'kadaisi 3 maasam laabam', 'கடைசி 3 மாசம் லாபம்'], ['profit this year', 'intha varusham laabam', 'இந்த வருஷம் லாபம்']],
    compare: [['this month against last month', 'intha maasam pona maasam compare', 'இந்த மாசம் போன மாசத்தை விட எப்படி'], ['profit this month against last month', 'laabam pona maasatha vida evlo', 'லாபம் போன மாசத்தை விட எவ்வளவு']],
    why: [['why is the profit less', 'laabam yen kammi', 'லாபம் ஏன் கம்மி'], ['why are the expenses more', 'selavu yen adhigam', 'செலவு ஏன் அதிகம்']],
    average: [['expense for a foot', 'oru adiku evlo selavu', 'ஒரு அடிக்கு எவ்வளவு செலவு'], ['profit for a bore', 'oru boreku evlo laabam', 'ஒரு போருக்கு எவ்வளவு லாபம்']],
    enough: [['is the diesel enough for tomorrow', 'naalaiku diesel podhuma', 'நாளைக்கு டீசல் போதுமா'], ['are the pipes enough', 'pipe podhuma', 'பைப் போதுமா']],
    todo: [['what is important today', 'innaiku enna mukkiyam', 'இன்னைக்கு என்ன முக்கியம்'], ['what should i do today', 'innaiku enna pannanum', 'இன்னைக்கு என்ன பண்ணணும்']],
    diesel: [['diesel left', 'diesel evlo iruku', 'டீசல் எவ்வளவு இருக்கு']],
    dieselused: [['diesel used this month', 'intha maasam diesel evlo pottom', 'இந்த மாசம் டீசல் எவ்வளவு போட்டோம்'], ['when was diesel filled last', 'diesel kadaisiya eppo pottom', 'டீசல் கடைசியா எப்போ போட்டோம்']],
    dieselrate: [['diesel rate', 'diesel rate evlo', 'டீசல் ரேட் எவ்வளவு']],
    pipes: [['pipes left', 'pipe evlo iruku', 'பைப் எவ்வளவு இருக்கு'], ['7 inch pipe stock', '7 inch pipe evlo iruku', '7 இன்ச் பைப் எவ்வளவு இருக்கு']],
    pipesused: [['pipes used this month', 'intha maasam pipe evlo pochu', 'இந்த மாசம் பைப் எவ்வளவு போச்சு']],
    bits: [['which bit for the next bore', 'adutha bore ku endha bit', 'அடுத்த போருக்கு எந்த பிட்'], ['bit size', 'bit size evlo', 'பிட் சைஸ் எவ்வளவு']],
    hammers: [['hammer life', 'hammer evlo adi pottuchu', 'ஹேமர் எவ்வளவு அடி போட்டுச்சு']],
    stock: [['stock now', 'stock enna iruku', 'ஸ்டாக் என்ன இருக்கு']],
    cash: [['cash in hand', 'kaila evlo cash iruku', 'கையில எவ்வளவு காசு இருக்கு']],
    staff: [['who came today', 'innaiku yaar vandhanga', 'இன்னைக்கு யார் வந்தாங்க'], ['who took leave this month', 'intha maasam yaar leave', 'இந்த மாசம் யார் லீவு']],
    salary: [['salary to pay', 'sambalam evlo kudukanum', 'சம்பளம் எவ்வளவு கொடுக்கணும்'], ['advance given this month', 'intha maasam staff advance evlo', 'இந்த மாசம் ஸ்டாஃப் அட்வான்ஸ் எவ்வளவு']],
    operators: [['best operator', 'operator yaar adhigam', 'ஆபரேட்டர் யார் அதிகம்'], ['fastest operator', 'operator speed', 'ஆபரேட்டர் வேகம்']],
    rigs: [['which rig drilled the most', 'entha rig adhigama pottuchu', 'எந்த ரிக் அதிகமா போட்டுச்சு'], ['which rig made the most profit', 'entha rig laabam adhigam', 'எந்த ரிக் லாபம் அதிகம்']],
    booking: [['bookings tomorrow', 'naalaiku enga bore', 'நாளைக்கு எங்க போர்'], ['next bookings', 'adutha bore enga', 'அடுத்த போர் எங்க'], ['bookings this week', 'intha vaaram booking', 'இந்த வாரம் புக்கிங்']],
    depth: [['average depth', 'sarasari aazham evlo', 'சராசரி ஆழம் எவ்வளவு']],
    price: [['price for 700 feet', '700 adi evlo aagum', '700 அடி எவ்வளவு ஆகும்'], ['price for 1000 feet', '1000 adi evlo aagum', '1000 அடி எவ்வளவு ஆகும்']],
    topbore: [['biggest bill', 'periya bill edhu', 'பெரிய பில் எது'], ['deepest bore', 'rombha aazhamana bore', 'ரொம்ப ஆழமான போர்']],
    topcust: [['best customer', 'customer yaar adhigam', 'கஸ்டமர் யார் அதிகம்']],
    places: [['which village has the most bores', 'entha oorla adhigam bore', 'எந்த ஊர்ல அதிகம் போர்'], ['which village has the most dues', 'entha oorla adhigam baaki', 'எந்த ஊர்ல அதிகம் பாக்கி']],
    water: [['bores with water', 'thanni vandha bore ethana', 'தண்ணி வந்த போர் எத்தனை']],
    lastbill: [['last bill', 'kadaisi bill', 'கடைசி பில்']],
    quotes: [['open quotations', 'quotation evlo iruku', 'கொட்டேஷன் எத்தனை இருக்கு']],
    papers: [['papers to renew', 'fc eppo mudiyudhu', 'எஃப்சி எப்போ முடியுது'], ['insurance date', 'insurance eppo mudiyudhu', 'இன்சூரன்ஸ் எப்போ முடியுது']],
    emi: [['emi to pay', 'emi evlo kattanum', 'இஎம்ஐ எவ்வளவு கட்டணும்']],
    agents: [['agent commission', 'agent commission evlo kudukanum', 'ஏஜென்ட் கமிஷன் எவ்வளவு கொடுக்கணும்']],
    customers: [['how many customers', 'customer ethana peru', 'கஸ்டமர் எத்தனை பேர்']],
    gst: [['gst this month', 'intha maasam gst evlo', 'இந்த மாசம் ஜிஎஸ்டி எவ்வளவு']],
    summary: [['how is today', 'innaiku nilavaram', 'இன்னைக்கு நிலவரம்'], ['how is this month', 'intha maasam epdi iruku', 'இந்த மாசம் எப்படி இருக்கு']],
    panchang: [['good time today', 'innaiku nalla neram', 'இன்னைக்கு நல்ல நேரம்']]
};
const NAMED = {
    customer: [['{} has to pay', '{} evlo tharanum', '{} எவ்வளவு தரணும்'], ['when did {} last pay', '{} kadaisiya eppo kuduthar', '{} கடைசியா எப்போ கொடுத்தார்'], ['{} phone number', '{} phone number', '{} போன் நம்பர்']],
    staff: [['{} salary', '{} sambalam evlo', '{} சம்பளம் எவ்வளவு'], ['{} days worked this month', '{} intha maasam leave evlo', '{} இந்த மாசம் லீவு எவ்வளவு']],
    dealer: [['{} dues', '{} ku evlo kudukanum', '{} எவ்வளவு கொடுக்கணும்']],
    agent: [['{} commission', '{} commission evlo', '{} கமிஷன் எவ்வளவு']],
    cash: [['cash with {}', '{} kitta evlo cash', '{} கிட்ட எவ்வளவு கேஷ்']],
    place: [['dues in {}', '{} la yaar tharanum', '{} ல யார் தரணும்'], ['depth in {}', '{} la evlo aazham', '{} ல எவ்வளவு ஆழம்'], ['bores in {} this year', '{} la intha varusham evlo bore', '{} ல இந்த வருஷம் எத்தனை போர்']]
};
const LANG = { en: 0, tl: 1, ta: 2 };
let bank = null; // [{ id, lang, text, s: sounds, at }], made once
const MORE = {}; // Hindi, Kannada, Telugu, Malayalam once they are here (askMore.js): { asks: { id: [[own letters], [English letters]] }, names }
export function addAsks(lang, { asks, names }) { MORE[lang] = { asks, names }; bank = null; }
const all = () => (bank ||= Object.entries(SAYINGS).flatMap(([id, list]) => list.flatMap((row, i) => row.map((text, lang) => ({ id, lang, text, at: i, s: tokens(text).map((t) => t.s) })))).concat(Object.entries(MORE).flatMap(([l, m]) => Object.entries(m.asks).flatMap(([id, two]) => two.flatMap((list, eng) => list.map((text, i) => ({ id, lang: eng ? `${l}-en` : l, text, at: i, s: tokens(text).map((t) => t.s) })))))));

/**
 * What the person may be about to ask: [{ text, id }], best first.
 * may(id): is it allowed. people: [{ name, kind }], places: [{ name }]. asked: [{ q, id }] of this phone, newest last.
 */
export function suggest(text, { may = () => true, people = [], places = [], asked = [], max = 3, used = '' } = {}) {
    const toks = tokens(text).map((t) => t.s); const raw = String(text || '').trim();
    if (!toks.length || raw.length < 2) return [];
    const typing = !/\s$/.test(text); const letters = SCRIPTS.find(([, re]) => re.test(raw))?.[1]; // the letters that are typed: a sentence in others is no help
    const fits = (t) => (letters ? letters.test(t) : !/[a-z]/i.test(raw) || !/[\u0900-\u0D7F]/.test(t)); // typed in English letters: nothing in others
    const last = raw.toLowerCase().split(/\s+/).pop(); const spelt = (t) => (t.toLowerCase().split(/\s+/).some((w) => w.startsWith(last)) ? 1 : 0); // "die" is "diesel" before "this", which only sounds like it
    const half = (w, t) => w.startsWith(t) || Boolean(letters && t.length > 2 && t.endsWith('a') && w.startsWith(t.slice(0, -1))); // "డీజ" is read "disa", the word goes on with "disil"
    const now = langOf(raw, used); const said = now === 'en' && MORE[used] ? used : now; const own = /[^\x00-\x7f]/.test(raw); const lang = MORE[said] ? (own ? said : `${said}-en`) : LANG[said] ?? 0; const tail = toks[toks.length - 1];
    // Each word that is written has to be in the sentence; the last one may be half typed.
    const fit = (s) => { let score = 0; let from = 0; for (let i = 0; i < toks.length; i++) { const lastOne = typing && i === toks.length - 1; const k = s.findIndex((w) => w === toks[i] || (lastOne && half(w, toks[i])) || (toks[i].length > 3 && w.startsWith(toks[i]))); if (k < 0) return -1; score += (k === i ? 3 : 1) + (k >= from ? 1 : 0); from = k; } return score / toks.length + (toks.length === s.length ? 0.4 : 0); };
    const out = new Map(); const put = (t, id, score) => { const k = t.toLowerCase(); if (k !== raw.toLowerCase() && (out.get(k)?.score ?? -1) < score) out.set(k, { text: t, id, score }); };
    const often = new Map(); for (const x of asked) if (x.id) often.set(x.id, (often.get(x.id) || 0) + 1);
    for (const x of asked) if (x.id && may(x.id) && fits(x.q)) { const f = fit(tokens(x.q).map((t) => t.s)); if (f >= 0) put(x.q, x.id, f + 2.5); }
    const other = (l) => typeof l === 'string' && l.slice(0, 2) !== said; // Hindi, Kannada … only for who types in it
    for (const x of all()) { if (!may(x.id) || other(x.lang) || !fits(x.text)) continue; const f = fit(x.s); if (f >= 0) put(x.text, x.id, f + spelt(x.text) + (x.lang === lang ? 1.5 : lang === 0 && x.lang === 1 ? 0.8 : -2) - x.at * 0.1 + Math.min(1, (often.get(x.id) || 0) * 0.2)); }
    // A name that begins like the last word: what is asked about that person or place.
    if (tail.length >= 3) for (const x of [...people, ...places.map((p) => ({ ...p, kind: 'place' }))]) {
        const parts = tokens(x.name).map((t) => t.s); if (!parts.some((w) => w.startsWith(tail))) continue;
        const rest = toks.slice(0, -1);
        (MORE[said]?.names || NAMED)[x.kind]?.forEach((row, i) => { const t = row[MORE[said] ? (own ? 0 : 1) : lang === 0 && !/[a-z]/i.test(raw) ? 2 : lang].replace('{}', x.name); const s = tokens(t).map((y) => y.s); if (rest.every((w) => s.some((y) => y.startsWith(w)))) put(t, x.kind === 'place' ? '' : 'person', 3.4 - i * 0.3 + (parts[0].startsWith(tail) ? 0.5 : 0)); });
        if (out.size > 40) break;
    }
    return [...out.values()].sort((a, b) => b.score - a.score).slice(0, max).map(({ text: t, id }) => ({ text: t, id }));
}
