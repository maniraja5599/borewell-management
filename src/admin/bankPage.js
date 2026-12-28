// "Money by itself" on the Payments page (owner, 26 Dec 2026; server: SQL 0070): is the script in the owner's Gmail running, and the
// payments nobody could be found for ("whose is it?"). The script and its secret are made here; the owner pastes it into Google.
import { monthsText } from './monthsText.js';
import { bankScript } from './bankScript.js';
import { CLOUD } from '../config/cloud.js';
import { PLANS } from '../config/plans.js';
import { paiseText } from '../features/pay/payMath.js';

/** ok = heard in the last hour and a half (it speaks twice an hour), late, or none = never set up (pure). */
export const scriptState = (b, now = Date.now()) => (!b?.made_at ? 'none' : !b.seen_at ? 'new' : now - Date.parse(b.seen_at) < 90 * 60e3 ? 'ok' : 'late');
const STATE = { ok: ['Working', 'ok'], late: ['Stopped', 'bad'], new: ['Waiting for the script', 'warn'], none: ['Not set up', 'warn'] };

export function createBankUi({ h, rpc, write, toast, kv, when, num, openSheet, closeSheet, sureButton, openBusiness, refresh }) {
    const steps = (list) => h('ol', { class: 'bk-steps' }, list.map((t) => h('li', { text: t })));
    function setup(b) {
        const sheet = openSheet({ mono: 'landmark', title: 'Money by itself', sub: 'A small script in your own Gmail' });
        const box = h('div', {});
        const make = async () => {
            try {
                const secret = await rpc('drillrig_admin_bank_key', {});
                const text = bankScript({ url: CLOUD.supabaseUrl, anon: CLOUD.supabasePublishableKey, secret });
                const area = h('textarea', { class: 'bk-code', readonly: true, rows: 8, 'aria-label': 'The script' }); area.value = text;
                box.replaceChildren(h('button', { type: 'button', class: 'btn primary', text: 'Copy the script', onclick: async () => { try { await navigator.clipboard.writeText(text); toast('Copied.'); } catch { area.select(); toast('Press Ctrl + C.'); } } }), area,
                    steps(['On your computer open script.google.com with the Gmail that gets the bank mails. Tap New project.', 'Delete what is there, paste the script, and tap Save.', 'Choose "start" at the top and tap Run.', 'Google asks once: tap Allow. It says the app is not checked, because it is your own.', 'Come back here. In a minute this page says Working.']),
                    h('p', { class: 'note', text: 'The script has your secret inside. Do not send it to anybody. A new script stops this one.' }));
            } catch (e) { toast(e.message); }
        };
        box.append(b?.made_at ? sureButton('Make a new script', make, 'btn') : h('button', { type: 'button', class: 'btn primary', text: 'Make my script', onclick: make }));
        sheet.append(h('p', { class: 'note', text: `Canara Bank writes a mail for each payment to ${PLANS.upiId}. The script reads only those mails, and sends only the UPI number, the amount, the name and the time. Never the balance or the account number.` }), box);
    }
    function whose(m) {
        const sheet = openSheet({ mono: 'wallet', title: `${paiseText(m.paise)}: whose is it?`, sub: m.payer || '' });
        const pick = async (order) => {
            try { const r = await write('drillrig_admin_bank_pick', { p_utr: m.utr, p_order: order }); if (!r?.ok) { toast(r?.error || 'Try again.'); return; } closeSheet(); toast(order ? 'Their plan is on.' : 'Taken off.'); refresh(); } catch (e) { toast(e.message); }
        };
        sheet.append(...[kv([['UPI number', m.utr], ['From', m.payer || 'Not known'], ['Came', when(m.at)]]),
            m.sure ? null : h('p', { class: 'note bk-warn', text: 'This mail does not carry the signature of the bank. Look in your bank app that the money is really there.' }),
            h('h3', { text: 'Who asked to pay this amount' }),
            ...(m.fits.length ? m.fits.map((f) => h('div', { class: 'pay-row' }, [h('div', { class: 'pay-top' }, [h('button', { type: 'button', class: 'link', text: f.business, onclick: () => openBusiness(f.company_id) }), h('strong', { text: paiseText(f.paise) })]),
                h('p', { class: 'note', text: `${num(f.rigs)} rig${Number(f.rigs) === 1 ? '' : 's'}, ${monthsText(f.months)}. Asked ${when(f.at)}` }), f.paid ? h('p', { class: 'note bk-warn', text: 'They paid this already: the money came a second time. Send it back, or open the business and add the days.' }) : sureButton('It is theirs, start the plan', () => pick(f.id), 'btn primary')]))
                : [h('p', { class: 'note', text: 'Nobody. They asked more than 30 days ago, or for another amount.' })]),
            sureButton('Not for DrillRig', () => pick(null), 'btn')].filter(Boolean));
    }
    /** The card on top of the Payments page. */
    function card(b) {
        const s = scriptState(b); const [label, cls] = STATE[s];
        return h('div', { class: 'card bk-bank' }, [
            h('div', { class: 'card-head' }, [h('h2', { text: 'Money by itself' }), h('span', { class: `chip ${cls}`, text: label })]),
            h('p', { class: 'note', text: s === 'none' ? 'Each person pays an own amount. When the bank mail comes to your Gmail, their plan starts without you.' : s === 'late' ? `Last heard ${when(b.seen_at)}. Payments still come, but you check them by hand until the script runs again.` : s === 'new' ? 'Paste the script into Google and run it once.' : `Last heard ${when(b.seen_at)}. ${b.fee ? '' : 'The fee is off: nobody can pay yet.'}` }),
            ...b.open.map((m) => h('button', { type: 'button', class: 'bk-whose', onclick: () => whose(m) }, [h('span', {}, [h('strong', { text: `${paiseText(m.paise)}: whose is it?` }), h('small', { text: [m.payer, when(m.at)].filter(Boolean).join(', ') })]), h('b', { text: 'Choose' })])),
            h('button', { type: 'button', class: `btn ${s === 'none' ? 'primary' : ''}`, text: s === 'none' ? 'Set it up' : 'The script', onclick: () => setup(b) })
        ]);
    }
    return { card };
}
