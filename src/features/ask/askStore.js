// Ask DrillRig: what it keeps on this phone, only for this person (a new word that was taught may help others: askShare.js) (owner, 29 Dec 2026: "in their mobile only").
//   learned: [{ key, id, q, word }]  a sentence it was unsure of, and what the person said it means; word = the only one it did not know
//   asked:   [{ q, id, at }]   questions of the last 30 days (for "Asked before" and what is offered first)
//   quiet:   { key: day }      "This is normal": not said again till that day
//   look:    the colour of Chittu
//   lang:    'hi' | 'kn' | 'te' | 'ml' when the last question was in it: its words are fetched at the start, and it wins when a sentence fits two
//   idea:    { day, now, done, seen: { id: day }, no: { kind: times }, doing: [] }  the idea of the day (askIdea.js, ideaPage.js)
//   visit:   { at, key, shut, off }  Chittu on the Home page: when, what it said, how often it was closed with ✕ in a row, switched off
import { getAccess } from '../../cloud/access.js';
import { storage } from '../../data/storage.js';

const KEY = 'drillrig_ask';
const DAYS = 30;
const MOST = { learned: 80, asked: 120 };
const me = () => getAccess()?.userId || '';
const firm = () => getAccess()?.companyId || '';
const list = (v) => (Array.isArray(v) ? v.filter(Boolean) : []);

export function readAsk(now = Date.now()) {
    let d = null;
    try { d = JSON.parse(storage.getRaw(KEY) || 'null'); } catch { /* a broken note is an empty one */ }
    const mine = d && typeof d === 'object' && (d.user || '') === me() ? d : { look: d?.look }; // another person on this phone: only the colour stays
    const today = new Date(now).toISOString().slice(0, 10);
    return {
        user: me(), look: mine.look || 'amber', lang: String(mine.lang || ''), visit: mine.visit && typeof mine.visit === 'object' ? mine.visit : {}, learned: list(mine.learned),
        idea: ideaMem((mine.idea?.co || '') === firm() ? mine.idea : null), // an idea is about one business
        asked: list(mine.asked).filter((x) => now - Number(x.at) < DAYS * 864e5),
        quiet: Object.fromEntries(Object.entries(mine.quiet || {}).filter(([, till]) => till >= today))
    };
}
const ideaMem = (x) => { const o = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {}); const i = o(x); return { day: String(i.day || ''), now: i.now && typeof i.now === 'object' && i.now.line ? i.now : null, done: i.done === true, seen: Object.fromEntries(Object.entries(o(i.seen)).slice(-60)), no: o(i.no), doing: list(i.doing) }; };
const write = (d) => { try { storage.setRaw(KEY, JSON.stringify(d)); } catch { /* full phone: it only forgets */ } };
const change = (fn) => { const d = readAsk(); fn(d); write(d); return d; };

export const setLook = (look) => change((d) => { d.look = look; });
export const noteAsked = (q, id, lang = '') => change((d) => { if (lang && lang !== 'en') d.lang = ['hi', 'kn', 'te', 'ml'].includes(lang) ? lang : ''; d.asked = [...d.asked, { q: String(q).slice(0, 160), id, at: Date.now() }].slice(-MOST.asked); });
export const teach = (key, id, q, word = '') => (key ? change((d) => { d.learned = [...d.learned.filter((x) => x.key !== key), { key, id, q: String(q).slice(0, 160), ...(word ? { word } : {}) }].slice(-MOST.learned); }) : null);
export const forget = (key) => change((d) => { d.learned = d.learned.filter((x) => x.key !== key); });
export const clearAsked = () => change((d) => { d.asked = []; });
/** It came to Home and said this; how = 'tap' | 'shut' | 'time' once it is over. */
export const noteVisit = (key, at, how = '') => change((d) => { d.visit = { ...d.visit, at, key, ...(how ? { shut: how === 'shut' ? (d.visit.shut || 0) + 1 : how === 'tap' ? 0 : d.visit.shut || 0 } : {}) }; });
export const setVisits = (on) => change((d) => { d.visit = { ...d.visit, off: !on, shut: 0 }; });
export const saveIdea = (fn) => change((d) => { fn(d.idea); d.idea.co = firm(); });
export const beQuiet = (key, now = Date.now()) => change((d) => { d.quiet[key] = new Date(now + DAYS * 864e5).toISOString().slice(0, 10); });
