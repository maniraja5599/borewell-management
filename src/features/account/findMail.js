// "Which mail did I use?" (owner, 25 Dec 2026, canvas boards 15, 15A, 15B; server: supabase/drillrig/0066_find_mail.sql).
//  - openFindMail(): from the sign-in page. Type the mobile number, see the mail with its middle hidden (sel••••••an@gmail.com).
//  - otherMails() + askOldMail(): somebody signed in with a new mail and types a number that already has bills under another
//    mail: asked before a second, empty business is made (profilePrompt.js).
import { plainRpc } from '../../cloud/plainRpc.js';
import { deviceId } from '../../cloud/seen.js';
import { dialMobile, mobileHelp } from '../../core/phone.js';
import { btn, el, openSheet } from '../../ui/sheet.js';
import { phoneBox } from '../../ui/phoneBox.js';
import { CALL } from '../support/contact.js';

const HINT = 'drillrig_use_mail'; // this visit only: which mail to choose, shown on the sign-in page
export const keepMailHint = (mail) => { try { sessionStorage.setItem(HINT, String(mail || '')); } catch { /* private window */ } };
export const mailHint = () => { try { return sessionStorage.getItem(HINT) || ''; } catch { return ''; } };
export const dropMailHint = () => { try { sessionStorage.removeItem(HINT); } catch { /* ignore */ } };

const ask = async (phone) => (await plainRpc('drillrig_find_mail', { p_phone: phone, p_device: deviceId() })).mails || [];
const mailBox = (m) => el('div', { class: 'fm-mail' }, [el('span', { text: m.bills ? 'Your bills are in' : 'You signed in with' }), el('strong', { text: m.mail })]);

/** googleInto(slot, say, under): puts Google's own button in the slot, with a small line under its name (signInGate.js). */
export function openFindMail(app, { googleInto, onClose }) {
    const sh = openSheet({ title: 'Which mail did I use?', sub: 'Type the mobile number of your business', ic: 'phone-user', onClose });
    const pb = phoneBox(app, 'fmPhone', { autocomplete: 'tel', placeholder: '98427 12345', 'aria-label': 'Mobile number', 'aria-describedby': 'fmErr' });
    const err = el('p', { class: 'mynum-err', id: 'fmErr', role: 'alert' });
    const out = el('div', { class: 'fm-out', 'aria-live': 'polite' });
    const find = btn('Find my mail', { kind: 'pri', cls: 'fm-go' });
    const fail = (t) => { err.textContent = t; pb.input.setAttribute('aria-invalid', 'true'); };
    const google = (under) => { const slot = el('div', { class: 'sg-gbtn' }); googleInto(slot, (t) => { err.textContent = t || ''; }, under); return el('div', { class: 'fm-google' }, [slot]); };
    const call = (text) => el('a', { class: 'tt-btn fm-call', href: CALL }, [el('span', { text })]);
    pb.input.addEventListener('input', () => { err.textContent = ''; pb.input.removeAttribute('aria-invalid'); out.replaceChildren(); find.hidden = false; });
    const go = async () => {
        if (find.disabled) return;
        const phone = dialMobile(pb.value);
        if (!phone) { fail(mobileHelp(pb.value)); return; }
        find.disabled = true; find.lastChild.textContent = 'Looking…'; err.textContent = '';
        try {
            const mails = await ask(phone);
            find.hidden = true;
            out.replaceChildren(...(mails.length
                ? [...mails.map(mailBox), el('p', { class: 'mynum-note', text: `Tap below and choose this mail. ${mails[0].bills ? 'All your bills come back.' : ''}`.trim() }), google('Choose the mail shown above'), call('I cannot open this mail. Call us')]
                : [el('p', { class: 'fm-none', text: 'No DrillRig account with this number. Try the number printed on your bills, or start new with any Google mail.' }), google('Start new with any mail'), call('Call us')]));
            pb.input.blur();
        } catch (e) {
            fail(e.message);
            if (e.data?.many) out.replaceChildren(call('Call us'));
        }
        find.disabled = false; find.lastChild.textContent = 'Find my mail';
    };
    find.addEventListener('click', go);
    pb.input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
    sh.body.append(el('div', { class: 'fm-page' }, [pb.el, err, find, out]));
    return sh;
}

/** Other accounts with bills under this number. Never stops the person: no signal, old server or a slow answer = none. */
export async function otherMails(phone) {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return [];
    try { return (await Promise.race([ask(phone), new Promise((done) => setTimeout(() => done([]), 6000))])).filter((m) => m.bills); } catch { return []; }
}

/** "Is this your mail?" → 'old' (use it), 'new' (another business) or '' (closed: back to the form). */
export function askOldMail(mails) {
    return new Promise((done) => {
        let answer = '';
        const sh = openSheet({ title: 'Is this your mail?', sub: 'This number already has DrillRig', ic: 'building-2', onClose: () => done(answer) });
        const pick = (a) => { answer = a; sh.close(); };
        sh.body.append(el('div', { class: 'fm-page' }, [...mails.map(mailBox), btn('Use the old mail', { kind: 'pri', cls: 'fm-go', onclick: () => pick('old') }), btn('No, this is another business', { cls: 'fm-call', onclick: () => pick('new') })]));
    });
}
