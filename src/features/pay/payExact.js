// Pay an own amount (owner, 26 Dec 2026; server: SQL 0070): "₹1,248.63" belongs to this person only, the bank's mail tells the
// server that it came, and the plan starts by itself. This file: the amount, the waiting page, "your plan is on". The page asks the
// server every 5 seconds while it is on the screen; after 10 minutes it asks for the UPI number and the old way goes on.
import QRCode from 'qrcode';
import { PLANS } from '../../config/plans.js';
import { btn, el } from '../../ui/sheet.js';
import { slot3d } from '../../ui/icons3d.js';
import { paiseText, upiLink } from './payMath.js';
import { phoneKind, upiAppButtons } from './upiApps.js';
import { payHelp } from '../support/contact.js';

const KEY = 'drillrig_pay_order';
const ASK = 5000;
export const LATE = 10 * 60e3;
const DAY = 864e5;
/** The amount this phone waits for: { id, company, paise, line, at (made), paid (they went to the UPI app) } or null. */
export function waiting(company, now = Date.now()) {
    try { const o = JSON.parse(localStorage.getItem(KEY) || 'null'); return o?.id && o.company === company && o.paid && now - o.at < 7 * DAY ? o : null; } catch { return null; }
}
const keep = (o) => { try { if (o) localStorage.setItem(KEY, JSON.stringify(o)); else localStorage.removeItem(KEY); } catch { /* ignore */ } };
export const forget = () => keep(null);

/**
 * sh = the open sheet, o = { id, company, paise, line }, ask = () => state of the server, onPaid(state), byHand() = the UPI number, back().
 */
export function payExact({ sh, app, o, ask, onPaid, byHand, back }) {
    let timer = 0; let over = false; let seen = ''; let apps = null;
    const stop = () => { over = true; apps?.stop(); clearTimeout(timer); document.removeEventListener('visibilitychange', wake); };
    const on = () => !over && sh.body.isConnected;
    async function look() {
        clearTimeout(timer);
        if (!on()) { stop(); return; }
        if (document.visibilityState === 'visible') {
            try {
                const s = await ask();
                if (!on()) return;
                if (s?.status === 'paid') { stop(); forget(); onPaid(s); return; }
                if (s?.status === 'none') { stop(); forget(); back(); return; }
                if (seen !== 'exact') wait();
            } catch { /* no signal: again in 5 seconds */ }
        }
        if (on()) timer = setTimeout(look, ASK);
    }
    function wake() { if (document.visibilityState === 'visible') look(); }
    const leave = (f) => () => { stop(); f(); };

    function went() { if (!o.paid) { o.paid = Date.now(); o.at ??= o.paid; keep(o); } }
    function exact() {
        seen = 'exact';
        const [rupees, paise] = paiseText(o.paise).split('.');
        const pic = el('div', { class: 'py-qr', hidden: true });
        const showQr = async () => {
            const canvas = el('canvas', { 'aria-label': 'QR code to pay' });
            await QRCode.toCanvas(canvas, upiLink(o.paise / 100), { scale: 6, margin: 2, errorCorrectionLevel: 'M' });
            pic.replaceChildren(canvas, el('small', { text: 'Scan it with the phone that pays' })); pic.hidden = false; qr.hidden = true;
        };
        const qr = el('button', { type: 'button', class: 'tt-btn py-go', text: 'Show a QR code', onclick: () => { showQr(); went(); } });
        apps?.stop();
        // The app is not there: nobody paid, so this page stays.
        apps = phoneKind() ? upiAppButtons({ amount: o.paise / 100, onGo: went, onAway: () => { if (on()) wait(); }, onMissing: () => { o.paid = 0; keep(null); } }) : null;
        sh.body.replaceChildren(
            el('div', { class: 'py-card py-upi' }, [
                el('small', { text: 'Pay exactly' }), el('strong', { class: 'py-amt is-exact' }, [rupees, el('i', { text: `.${paise}` })]),
                el('small', { text: o.line }),
                el('p', { text: `The .${paise} is only for you. It tells us the payment is yours, so do not change it.` })
            ]),
            ...(apps ? [el('h3', { class: 'py-h', text: 'Pay with' }), apps.box] : []),
            qr, pic,
            el('div', { class: 'py-card' }, [
                el('div', { class: 'py-say' }, [slot3d('rp-ic', 'receipt', 32), el('span', {}, [el('strong', { text: 'No number to type' }), el('small', { text: 'The plan starts by itself, 1 to 3 minutes after you pay' })])]),
                el('div', { class: 'py-say' }, [slot3d('rp-ic', 'landmark', 32), el('span', {}, [el('strong', { text: PLANS.upiId }), el('small', { text: 'UPI ID of DrillRig' })]),
                    el('button', { type: 'button', class: 'tt-btn is-soft', text: 'Copy', onclick: () => { went(); navigator.clipboard?.writeText(PLANS.upiId).then(() => app?.showToast?.('UPI ID copied')).catch(() => {}); } })])
            ]),
            btn('I have paid', { cls: 'py-go', onclick: () => { went(); wait(); } }),
            el('button', { type: 'button', class: 'tt-btn py-back', text: '‹ Change rigs or months', onclick: leave(() => { forget(); back(); }) }),
            payHelp(app, `${paiseText(o.paise)}, ${o.line}`)
        );
        if (!apps) showQr(); // a computer has no UPI app
        sh.scroller.scrollTop = 0; // the amount first, also when the page before was scrolled
        look();
    }
    function wait() {
        const late = Date.now() - (o.paid || Date.now()) > LATE;
        if (seen === (late ? 'late' : 'wait')) return;
        seen = late ? 'late' : 'wait';
        apps?.stop(); apps = null;
        const again = el('button', { type: 'button', class: 'tt-btn py-go', onclick: () => { o.paid = 0; keep(null); exact(); } }, [slot3d('py-bic', 'wallet', 26), 'I did not pay yet']);
        const hand = (kind) => { const b = btn('Send the UPI number', { kind, cls: 'py-go', onclick: leave(() => byHand(o)) }); b.prepend(slot3d('py-bic', 'send', 26)); return b; };
        sh.body.replaceChildren(...(late ? [
            el('div', { class: 'py-card py-done is-late' }, [el('strong', { text: 'The bank has not told us yet' }), el('p', { text: 'If you paid, your money is safe. Send us the 12-digit UPI number and we check it by hand. If you did not pay, nothing is taken.' })]),
            hand('pri'), again, payHelp(app, `${paiseText(o.paise)}, ${o.line}`)
        ] : [
            el('div', { class: 'py-card py-done is-wait' }, [el('span', { class: 'py-spin', 'aria-hidden': 'true' }), el('strong', { text: 'Waiting for the bank' }), el('b', { text: `₹${paiseText(o.paise).slice(1)}` }), el('p', { text: 'Usually 1 to 3 minutes' })]),
            el('div', { class: 'py-card' }, [el('div', { class: 'py-say' }, [slot3d('rp-ic', 'calendar-check', 32), el('span', {}, [el('strong', { text: 'You need not stay here' }), el('small', { text: 'Paid? Close this page or the app. The plan starts by itself, and My plan shows it.' })])])]),
            again, hand(''), payHelp(app, `${paiseText(o.paise)}, ${o.line}`)
        ]));
        sh.scroller.scrollTop = 0;
    }
    document.addEventListener('visibilitychange', wake);
    if (o.paid) { wait(); look(); } else exact();
    return { stop };
}
