// "Chittu" in the super admin (owner's pick A, 30 Dec 2026; server: supabase/drillrig/0090): how many people ask Chittu, typed or
// spoken, about what, and what it could not answer. Only counts and the subject come here, never the words of a question.
import bird from './pics/chittu-hello.webp';

export const SPANS = [['today', 'Today'], ['week', '7 days'], ['month', '30 days']];
const OPENED = { today: 'who opened the app today', week: 'who opened the app in 7 days', month: 'who opened the app in 30 days' };
/** Each subject of Chittu in the super admin's words: [name, picture]. my… = asked by a staff person on their own page. */
export const TOPICS = {
    due: ['Who has to pay', 'hand-coins'], topay: ['What they have to pay', 'wallet'], work: ['Bores and feet', 'drill'], got: ['Money that came', 'coins'], spent: ['Money spent', 'receipt'], profit: ['Profit', 'indian-rupee'],
    diesel: ['Diesel left', 'fuel'], dieselused: ['Diesel used', 'fuel'], dieselrate: ['Rate of diesel', 'fuel'], pipes: ['Pipes left', 'cylinder'], pipesused: ['Pipes used', 'cylinder'], bits: ['Bits', 'drill'], hammers: ['Hammers', 'hammer'], stock: ['Stock', 'package'],
    cash: ['Cash in hand', 'wallet'], bank: ['Bank balance', 'landmark'], staff: ['Who came to work', 'hard-hat'], salary: ['Salary and advance', 'users'], operators: ['Best operator', 'hard-hat'], rigs: ['Best rig', 'rig'],
    booking: ['Bookings', 'booking'], depth: ['Depth in a place', 'map-pin'], price: ['Price for a depth', 'indian-rupee'], summary: ['How the day is', 'bar-chart-3'], lastbill: ['Last bill', 'receipt'], quotes: ['Quotations', 'file-text'],
    shops: ['Shop dues', 'store'], agents: ['Agent commission', 'handshake'], papers: ['Vehicle papers', 'file-text'], emi: ['EMI', 'landmark'], gst: ['GST', 'file-text'], customers: ['Customers', 'users'], topcust: ['Best customer', 'users'],
    topbore: ['Biggest bill', 'receipt'], places: ['Work by village', 'map-pin'], water: ['Water in the bores', 'drill'], panchang: ['Nalla Neram', 'clock'], howto: ['How to do something', 'headphones'], person: ['About a person', 'users'],
    compare: ['This month and last month', 'bar-chart-3'], why: ['Why the profit changed', 'coins'], average: ['Average of a bore', 'ruler'], enough: ['Is the stock enough', 'fuel'], todo: ['What needs them today', 'list-checks'],
    hello: ['Hello', 'message-circle'], thanks: ['Thanks', 'message-circle'], whoru: ['Who is Chittu', 'message-circle'], none: ['Something it does not know', 'message-circle'],
    plan: ['Their plan', 'plan'], refer: ['Refer and earn', 'gift'], support: ['Calling us', 'headphones'], company: ['Their business details', 'building-2'], team: ['Who uses the app', 'users'], approvals: ['Waiting for an OK', 'key'], backup: ['Is the data safe', 'database-backup'],
    doit: ['Work given to Chittu', 'list-checks'], idea: ['Idea of the day', 'sparkles'],
    version: ['App version', 'book-open'], bin: ['Recycle bin', 'trash-2'], booklink: ['Booking link', 'booking'], vehicles: ['Vehicles and numbers', 'support'], meter: ['Meter and service', 'compressor'], value: ['Value of the rigs', 'rig'], people: ['Staff list', 'hard-hat'],
    hours: ['Hours of drilling', 'clock'], rates: ['Their rates', 'calculator'], bought: ['Things bought', 'package'], toolinfo: ['How many bits and hammers', 'drill'], billno: ['A bill by its number', 'receipt'], billcount: ['How many bills', 'receipt'], discount: ['Discount', 'indian-rupee'],
    bestmonth: ['Best month', 'bar-chart-3'], spendmonths: ['Expenses month by month', 'wallet'], smallbore: ['Shortest bore', 'drill'], rebore: ['Re-bore bills', 'drill'], custin: ['Customers in a village', 'map-pin'], hire: ['Hired rigs', 'rig'], open: ['Open a page', 'list-checks'], about: ['About the app', 'book-open'], cancelled: ['Cancelled bookings', 'booking'],
    mybalance: ['Staff: salary balance', 'indian-rupee'], mysalary: ['Staff: salary', 'hand-coins'], mydays: ['Staff: days worked', 'calendar-check'], mygiven: ['Staff: advance', 'hand-coins'], myleave: ['Staff: leave', 'calendar-check'],
    mylastmoney: ['Staff: last money', 'indian-rupee'], myunmarked: ['Staff: days not marked', 'calendar-check'], myrate: ['Staff: salary for a day', 'indian-rupee'], mycompare: ['Staff: this month and last', 'calendar-check'], myholiday: ['Staff: holiday', 'calendar-check'], myday: ['Staff: one day', 'calendar-check']
};
export const topicOf = (id) => TOPICS[id] || (/^my/.test(id) ? ['Staff: something else', 'users'] : ['Something else', 'message-circle']);
const LANG = { en: 'English', ta: 'Tamil', hi: 'Hindi', kn: 'Kannada', te: 'Telugu', ml: 'Malayalam', xx: 'Another language' };
const OS = { android: 'Android', ios: 'iPhone', windows: 'Windows', mac: 'Mac', linux: 'Linux', other: 'Other' };
const s = (n, one, many = `${one}s`) => `${Number(n || 0).toLocaleString('en-IN')} ${Number(n) === 1 ? one : many}`;
/** The yellow card on Today: [big line, small line, what it could not answer] (pure). */
export const chittuLines = (c) => (Number(c.people) ? [`${s(c.people, 'person', 'people')} asked Chittu`, s(c.n, 'question'), Number(c.miss) ? `${Number(c.miss)} it could not answer` : ''] : ['Nobody asked Chittu', 'In these days', '']);
/** Lines with a bar: the longest is full (pure). */
export const barList = (list, max = 6) => { const top = Math.max(1, ...list.map((x) => Number(x.n))); return list.slice(0, max).map((x) => ({ ...x, name: topicOf(x.id)[0], pct: Math.max(3, Math.round((Number(x.n) / top) * 100)) })); };

export function createChittuUi({ h, body, num, cachedRpc, segmented, slot3d, toast, isMissing }) {
    let span = 'today';
    const pic = (cls = '') => h('img', { class: `ct-bird ${cls}`.trim(), src: bird, alt: '', width: '84', height: '74' });
    const topicBars = (list, max) => h('div', { class: 'ct-bars' }, barList(list, max).map((x) => h('div', {}, [h('span', { text: x.name }), h('b', { text: num(x.n) }), h('i', {}, h('i', { style: `width:${x.pct}%` }))])));
    const card = (title, kids, side) => h('section', { class: 'card ct-card' }, [h('div', { class: 'ct-h' }, [h('h2', { text: title }), side]), ...[].concat(kids)].filter(Boolean));

    function days(list) {
        const top = Math.max(1, ...list.map((d) => Number(d.typed) + Number(d.voice)));
        const long = list.length > 12;
        return card('Questions each day', [h('div', { class: `ct-days${long ? ' is-long' : ''}` }, list.map((d, i) => {
            const t = Number(d.typed); const v = Number(d.voice); const dd = Number(d.day.slice(8));
            return h('div', { title: `${dd}: ${t} typed, ${v} spoken` }, [h('span', { class: 'ct-n', text: t + v && !long ? num(t + v) : '' }), h('i', { class: 'v', style: `height:${v ? Math.max(3, (v / top) * 100) : 0}px` }), h('i', { class: t || v ? 't' : 't zero', style: `height:${t ? Math.max(3, (t / top) * 100) : t + v ? 0 : 3}px` }), h('small', { text: !long || i % 5 === 4 ? String(dd) : '' })]);
        }))], list.some((d) => Number(d.voice)) ? h('span', { class: 'ct-key' }, [h('span', { class: 'k t', text: 'Typed' }), h('span', { class: 'k v', text: 'Voice' })]) : null);
    }
    function draw(d, slot) {
        const top4 = [[d.n, 'questions'], Number(d.voice) ? [d.voice, 'by voice'] : [d.miss, 'not answered'], [Math.max(0, d.n - d.miss), 'answered'], [d.fresh, 'first time']];
        const pill = (text, cls = '') => h('span', { class: `ct-pill ${cls}`.trim(), text });
        slot.replaceChildren(...[
            h('section', { class: 'card' }, [
                h('div', { class: 'ct-top' }, [pic(), h('div', {}, [h('strong', { text: Number(d.people) ? `${s(d.people, 'person', 'people')} talked to Chittu` : 'Nobody talked to Chittu' }), h('small', { text: `of the ${num(d.came)} ${OPENED[d.span] || ''}` })])]),
                h('div', { class: 'ct-4' }, top4.map(([n, t]) => h('div', {}, [h('b', { text: num(n) }), h('small', { text: t })])))]),
            days(d.days || []),
            d.topics.length ? card('What they ask about', topicBars(d.topics, 8)) : null,
            d.missed.length ? card(`Could not answer, ${num(d.miss)}`, h('div', { class: 'ct-miss' }, d.missed.slice(0, 8).map((x) => h('div', {}, [slot3d('td-pic', topicOf(x.id)[1], 32), h('div', {}, [h('strong', { text: topicOf(x.id)[0] }), h('small', { text: `${s(x.n, 'time')}, ${s(x.people, 'person', 'people')}` })])])))) : null,
            d.langs.length || Number(d.novoice) ? card('Language and phone', h('div', { class: 'ct-pills' }, [...d.langs.map((x) => pill(`${LANG[x.id] || 'Other'} ${num(x.n)}`)), ...d.phones.map((x) => pill(`${OS[x.id] || 'Other'} ${s(x.people, 'person', 'people')}`, 'is-phone')), ...(Number(d.novoice) ? [pill(`Voice did not work, ${num(d.novoice)}`, 'is-warn')] : [])])) : null,
            h('p', { class: 'ct-note', text: 'Only counts and the subject come here. The words, names and amounts stay on their phone. Counted from the version with this page on.' })
        ].filter(Boolean));
    }
    async function chittu() {
        const get = (k) => cachedRpc('drillrig_admin_chittu', { p_span: k }, 60e3);
        let d;
        try { d = await get(span); } catch (e) {
            if (!isMissing(e) && !/drillrig_admin_chittu/.test(e?.message || '')) throw e;
            body.replaceChildren(h('div', { class: 'card empty' }, [h('strong', { text: 'Chittu is not counted on the server yet' }), h('p', { class: 'note', text: 'Run supabase/drillrig/0090_ask_use.sql in the Supabase SQL editor, then tap Refresh.' })]));
            return;
        }
        const slot = h('div', { class: 'ct-grid' });
        let asked = 0;
        const seg = segmented(SPANS, span, async (k) => {
            const mine = ++asked; span = k; slot.classList.add('is-wait');
            try { const x = await get(k); if (mine === asked) draw(x, slot); } catch (e) { if (mine === asked) toast(e.message); }
            if (mine === asked) slot.classList.remove('is-wait');
        }, 'big');
        draw(d, slot);
        body.replaceChildren(seg, slot);
    }
    return { chittu, topicBars };
}
