// "Collection" on the Payments page (owner, 26 Dec 2026; server: SQL 0072): the money of each day, who it is from, and "Checked" once
// it was compared with the bank. Money that comes into a checked day later shows as "Changed".
import { monthsText } from './monthsText.js';
import { couponText, paiseText } from '../features/pay/payMath.js';

/* ---------- pure: used by the tests ---------- */
/** ok = compared and still the same, changed = compared but the sum is another one now, open = to compare. */
export const dayState = (d) => (!d.check ? 'open' : Number(d.check.paise) === Number(d.paise) && Number(d.check.n) === Number(d.n) ? 'ok' : 'changed');
const STATE = { ok: ['Checked', 'ok'], changed: ['Changed', 'bad'], open: ['To check', 'warn'] };
const HOW = { auto: 'Found by itself', picked: 'You chose the business', hand: 'You confirmed the UTR' };
const dateOf = (d) => new Date(`${d}T00:00:00Z`);
export const dayName = (d) => dateOf(d).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
export const monthName = (d) => dateOf(d).toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });
export const monthStep = (d, by) => { const x = dateOf(d); x.setUTCMonth(x.getUTCMonth() + by, 1); return x.toISOString().slice(0, 10); };
const rupees = (v) => `₹${Number(v).toLocaleString('en-IN')}`;
/** Why less came: "Coupon RIG10, 10% off: ₹242. Their balance: ₹300". Empty when nothing came off. */
export const takenOff = (r) => [r.coupon?.off ? `${couponText(r.coupon)}: ${rupees(r.coupon.off)}` : '', Number(r.balance) ? `Their balance: ${rupees(r.balance)}` : ''].filter(Boolean).join('. ');
const clock = (t) => new Date(t).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });
const payments = (n) => `${Number(n).toLocaleString('en-IN')} payment${Number(n) === 1 ? '' : 's'}`;

export function createCollectionUi({ h, cachedRpc, write, toast, kv, openSheet, closeSheet, openBusiness, saveCsv, copyBtn, isMissing, refresh }) {
    let month = null; // null = this month
    const load = () => cachedRpc('drillrig_admin_collection', { p_month: month }).catch((e) => (isMissing(e) || /drillrig_admin_collection/.test(e?.message || '') ? null : { error: e?.message || 'No answer' })); // not on the server yet: no card
    function dayRow(d, today) {
        const s = dayState(d);
        return h('button', { type: 'button', class: 'cl-day', onclick: () => daySheet(d) }, [
            h('span', {}, [h('strong', { text: d.day === today ? 'Today' : dayName(d.day) }), h('small', { text: `${payments(d.n)}${Number(d.open) ? `, and ${paiseText(d.open)} not known whose` : ''}` })]),
            h('span', { class: 'cl-side' }, [h('b', { text: paiseText(d.paise) }), h('span', { class: `chip ${STATE[s][1]}`, text: STATE[s][0] })])]);
    }
    function daySheet(d) {
        const s = dayState(d);
        const sheet = openSheet({ mono: 'landmark', title: `${paiseText(d.paise)} on ${dayName(d.day)}`, sub: payments(d.n), chips: [h('span', { class: `chip ${STATE[s][1]}`, text: STATE[s][0] })] });
        const save = async (ok, btn) => {
            btn.disabled = true;
            try {
                const r = await write('drillrig_admin_collection_check', { p_day: d.day, p_paise: d.paise, p_ok: ok });
                if (!r?.ok) toast(r?.error || 'Try again.'); else toast(ok ? 'Checked.' : 'Back to "To check".');
                closeSheet(); refresh();
            } catch (e) { btn.disabled = false; toast(e.message); }
        };
        const button = (text, ok, cls) => { const b = h('button', { type: 'button', class: cls, text, onclick: () => save(ok, b) }); return b; };
        sheet.append(...[
            s === 'changed' ? h('p', { class: 'note bk-warn', text: `You checked ${paiseText(d.check.paise)} (${payments(d.check.n)}). It is ${paiseText(d.paise)} now: look again.` }) : null,
            Number(d.open) ? h('p', { class: 'note bk-warn', text: `${paiseText(d.open)} more came on this day and is not in the sum yet: tell whose it is first, at "Money by itself".` }) : null,
            s === 'ok' ? null : h('p', { class: 'note', text: 'Open your bank app and compare this day. All there? Then tap Checked.' }),
            ...d.rows.map((r) => h('div', { class: 'pay-row' }, [
                h('div', { class: 'pay-top' }, [h('button', { type: 'button', class: 'link', text: r.business, onclick: () => openBusiness(r.company_id) }), h('strong', { text: paiseText(r.paise) })]),
                kv([['Time', clock(r.at)], ['From', r.payer || null], ['UPI number', h('span', { class: 'pay-utr' }, [h('strong', { text: r.utr }), copyBtn(r.utr)])], ['Taken off', takenOff(r) || null], ['Months', monthsText(r.months)], ['How', HOW[r.how] || r.how]])])),
            s === 'ok' ? button('Take "Checked" back', false, 'btn') : button('Checked: it is the same in my bank', true, 'btn primary')].filter(Boolean));
    }
    /** The card on the Payments page. */
    function card(c) {
        if (c.error) return h('div', { class: 'card cl-card' }, [h('h2', { text: 'Collection' }), h('p', { class: 'note bk-warn', text: `Could not load the days: ${c.error}` })]);
        const left = c.days.filter((d) => dayState(d) !== 'ok').length;
        const move = (by) => { month = monthStep(c.month, by); refresh(); };
        const nav = (text, label, by, off) => h('button', { type: 'button', class: 'btn cl-nav', text, 'aria-label': label, disabled: off, onclick: () => move(by) });
        return h('div', { class: 'card cl-card' }, [
            h('div', { class: 'card-head' }, [h('h2', { text: 'Collection' }), c.days.length ? h('span', { class: `chip ${left ? 'warn' : 'ok'}`, text: left ? `${left} day${left === 1 ? '' : 's'} to check` : 'All checked' }) : null]),
            h('div', { class: 'cl-month' }, [nav('‹', 'Month before', -1, c.month <= c.first), h('div', {}, [h('small', { text: monthName(c.month) }), h('strong', { text: paiseText(c.paise) }), h('small', { text: payments(c.n) })]), nav('›', 'Next month', 1, c.month.slice(0, 7) >= c.today.slice(0, 7))]),
            c.days.length ? h('div', {}, c.days.map((d) => dayRow(d, c.today))) : h('div', { class: 'empty', text: 'No money in this month' }),
            c.n ? h('button', { type: 'button', class: 'btn', text: 'Download this month (CSV)', onclick: () => saveCsv(`collection-${c.month.slice(0, 7)}`, ['Day', 'Time', 'Business', 'Amount', 'From', 'UPI number', 'Months', 'How', 'Day checked', 'Coupon', 'Coupon off', 'Their balance'],
                c.days.flatMap((d) => d.rows.map((r) => [d.day, clock(r.at), r.business, (r.paise / 100).toFixed(2), r.payer || '', `'${r.utr}`, r.months, HOW[r.how] || r.how, STATE[dayState(d)][0], r.coupon?.code || '', r.coupon?.off || '', Number(r.balance) || '']))) }) : null
        ].filter(Boolean));
    }
    return { load, card };
}
