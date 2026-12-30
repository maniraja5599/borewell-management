// How much Chittu is used (owner, 30 Dec 2026: "see how many people use Chittu"; server: drillrig_ask_count, 0090).
// Goes out: how many questions of one day, about which subject ("due"), in which language, typed or spoken, and how many were not
// understood. Never the question, a name, a place or an amount. The day's totals are sent, not each question, so sending the same
// thing twice (a weak signal) counts nothing twice. No signal: it waits on the phone up to 7 days.
import { getCurrentAccount, getSupabase } from '../../cloud/auth.js';
import { deviceId, osOf } from '../../cloud/seen.js';
import { storage } from '../../data/storage.js';

const KEY = 'drillrig_ask_count';
const KEEP = 7;       // days
const SEND_MS = 20e3; // some questions together
const LANGS = ['en', 'ta', 'hi', 'kn', 'te', 'ml'];
export const indiaDay = (now = Date.now()) => new Date(now + 5.5 * 36e5).toISOString().slice(0, 10);

/** One more in the totals (pure). d = { user, days: { day: { 'due|ta|1': [asked, not answered] } }, sent: { day: total } } */
export function addCount(d, { day, topic = '', lang = 'en', voice = false, miss = false }) {
    const t = /^[a-z]{2,12}$/.test(topic) ? topic : 'none';
    const key = `${t}|${LANGS.includes(lang) ? lang : 'xx'}|${voice ? 1 : 0}`;
    const days = { ...d.days, [day]: { ...(d.days?.[day] || {}) } };
    const [n, m] = days[day][key] || [0, 0];
    days[day][key] = [n + 1, m + (miss ? 1 : 0)];
    const kept = Object.keys(days).sort().slice(-KEEP);
    return { ...d, days: Object.fromEntries(kept.map((k) => [k, days[k]])) };
}
const total = (x) => Object.values(x || {}).reduce((t, [n]) => t + n, 0);
/** Lines the server does not have yet: whole days whose total has changed (pure). */
export const waiting = (d) => Object.entries(d.days || {}).filter(([day, x]) => total(x) !== (d.sent?.[day] || 0))
    .flatMap(([day, x]) => Object.entries(x).map(([k, [n, miss]]) => { const [topic, lang, voice] = k.split('|'); return { day, topic, lang, voice: voice === '1', n, miss }; }));
/** After sending (pure): only days that are still kept. */
export const afterSent = (d, list) => ({ ...d, sent: Object.fromEntries(Object.keys(d.days || {}).map((day) => [day, list.some((x) => x.day === day) ? list.filter((x) => x.day === day).reduce((t, x) => t + x.n, 0) : d.sent?.[day] || 0])) });

/** Tamil in English letters is Tamil. */
const langOut = (l) => (l === 'tl' ? 'ta' : String(l || 'en'));
const read = (user) => { let d = null; try { d = JSON.parse(storage.getRaw(KEY) || 'null'); } catch { /* starts again */ } return d && d.user === user && d.days ? d : { user, days: {}, sent: {} }; };
const write = (d) => { try { storage.setRaw(KEY, JSON.stringify(d)); } catch { /* a full phone: not counted */ } };

let timer = 0;
async function send() {
    try {
        if (navigator.onLine === false) return;
        const me = await getCurrentAccount();
        if (!me) return;
        const list = waiting(read(me.id));
        if (!list.length) return;
        const { error } = await (await getSupabase()).rpc('drillrig_ask_count', { p_device: deviceId(), p_os: osOf(navigator.userAgent), p: list.slice(0, 200) });
        if (!error) write(afterSent(read(me.id), list));
    } catch { /* no signal or an old server: it waits */ }
}
/** A question was asked, or speaking did not work (topic 'novoice'). Never throws, never slows the answer. */
export async function countAsk(x) {
    try {
        const me = await getCurrentAccount();
        if (!me) return;
        write(addCount(read(me.id), { ...x, lang: langOut(x.lang), day: indiaDay() }));
        if (!timer) timer = setTimeout(() => { timer = 0; send(); }, SEND_MS);
    } catch { /* counting must never stop an answer */ }
}
/** On opening Chittu: what waited from before. */
export const sendCounts = () => { if (!timer) timer = setTimeout(() => { timer = 0; send(); }, 4000); };
