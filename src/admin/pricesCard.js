// The prices, in one place (owner, 28 Dec 2026: "change it once, right everywhere"; server: SQL 0077). A card on the Payments page.
// My plan, Pay, the front page and the Terms page all read what is saved here.
import { asPrices } from '../features/pay/listPrices.js';

const PLACES = ['1st rig', '2nd rig', '3rd rig', '4th rig and more, each'];

/** What is wrong with these numbers, or '' (pure; the server checks the same). */
export function priceProblem({ year, month }) {
    if ([...year, ...month].some((n) => !Number.isInteger(n) || n < 1 || n > 1000000)) return 'Write a whole number in every box.';
    if ([year, month].some((l) => l.some((n, i) => i && n > l[i - 1]))) return 'A further rig cannot cost more than the one before it.';
    return year.some((n, i) => n > month[i] * 12) ? 'A year cannot cost more than 12 months.' : '';
}

export function createPricesUi({ h, write, toast, openSheet, closeSheet, sureButton, refresh }) {
    const rs = (n) => `₹${n.toLocaleString('en-IN')}`;
    function change(now) {
        const sheet = openSheet({ mono: 'indian-rupee', title: 'Change the prices', sub: 'Full prices. The first year is half of them.' });
        const box = (k, i) => h('input', { type: 'text', inputmode: 'numeric', maxlength: 7, class: 'pr-in', 'aria-label': `${PLACES[i]}, ${k === 'year' ? '1 year' : '1 month'}`, value: String(now[k][i]) });
        const inputs = { year: PLACES.map((_, i) => box('year', i)), month: PLACES.map((_, i) => box('month', i)) };
        const read = () => Object.fromEntries(Object.entries(inputs).map(([k, l]) => [k, l.map((x) => (/^\d+$/.test(x.value.replace(/[\s,₹]/g, '')) ? Number(x.value.replace(/[\s,₹]/g, '')) : NaN))]));
        const save = async () => {
            const p = read(); const bad = priceProblem(p);
            if (bad) { toast(bad); return; }
            try { await write('drillrig_admin_prices', { p }); closeSheet(); toast('Saved. The new prices are everywhere now.'); refresh(); } catch (e) { toast(e.message); }
        };
        sheet.append(h('table', { class: 'pr-table' }, [h('thead', {}, [h('tr', {}, [h('th', { text: '' }), h('th', { text: '1 year' }), h('th', { text: '1 month' })])]),
            h('tbody', {}, PLACES.map((name, i) => h('tr', {}, [h('td', { text: name }), h('td', {}, [inputs.year[i]]), h('td', {}, [inputs.month[i]])])))]),
        h('p', { class: 'note', text: 'It changes at once in My plan, Pay, the front page and the Terms page. Time that is already paid stays.' }),
        h('p', { class: 'note', text: 'The Terms say: a higher price is told 30 days before. Send the message to the users first.' }),
        sureButton('Save the prices', save, 'btn primary'));
    }
    function card(r) {
        const now = asPrices(r); if (!now || now.year.length !== 4) return null;
        return h('div', { class: 'card pr-card' }, [
            h('div', { class: 'card-head' }, [h('h2', { text: 'Prices' }), h('span', { class: `chip ${r.on ? 'ok' : 'warn'}`, text: r.on ? 'Shown to users' : 'Fee is off' })]),
            h('table', { class: 'pr-table' }, [h('thead', {}, [h('tr', {}, [h('th', { text: '' }), h('th', { text: '1 year' }), h('th', { text: '1 month' })])]),
                h('tbody', {}, PLACES.map((name, i) => h('tr', {}, [h('td', { text: name }), h('td', { text: rs(now.year[i]) }), h('td', { text: rs(now.month[i]) })])))]),
            h('p', { class: 'note', text: 'One place for all: My plan, Pay, the front page and the Terms page.' }),
            h('button', { type: 'button', class: 'btn', text: 'Change the prices', onclick: () => change(now) })
        ]);
    }
    return { card };
}
