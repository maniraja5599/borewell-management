// "My mobile number" on the Menu account card (owner pick A, 23 Dec 2026): the number saved for this
// person, with Change. The login stays the Gmail; the number printed on bills is in Company profile.
// readMyPhone / saveMyPhone are the only way to the server (0010): the welcome popup (profilePrompt.js),
// "Who are you?" (whoAreYou.js) and this row all use them, so the row is right after each of them.
import { getSupabase } from '../../cloud/auth.js';
import { isOwnerOrLocal } from '../../cloud/access.js';
import { indianMobile, MOBILE_HELP } from '../../core/phone.js';
import { storage } from '../../data/storage.js';
import { el, field, input, btn, openSheet } from '../../ui/sheet.js';
import { svg3d } from '../../ui/icons3d.js';
import { icon } from '../../ui/icon.js';

const KEY = 'drillrig_my_phone'; // { id, phone }: the row shows with no signal too; removed at sign out
let me = null;       // the signed-in account { id, email }
let phone = null;    // null = not known yet, '' = none saved
let paint = () => {};

const kept = () => { try { return JSON.parse(storage.getRaw(KEY) || 'null'); } catch { return null; } };
function set(p) {
    phone = String(p || '');
    if (me) { try { storage.setRaw(KEY, JSON.stringify({ id: me.id, phone })); } catch { /* storage full: read again next time */ } }
    paint();
}

/** "+919842712345" → "98427 12345"; a number of another country stays as it is. */
export function showMobile(p) {
    const d = indianMobile(p);
    return d ? `${d.slice(0, 5)} ${d.slice(5)}` : String(p || '');
}

/** The saved number ('' = none). Throws when the server cannot be asked. */
export async function readMyPhone() {
    const sb = await getSupabase();
    const who = me?.id;
    const { data, error } = await sb.rpc('drillrig_my_profile');
    if (error) throw new Error(error.message);
    if (me?.id === who) set(data?.phone); // not when another account signed in meanwhile
    return String(data?.phone || '');
}

/** Save the number; throws with the reason when it did not work. */
export async function saveMyPhone(p) {
    const sb = await getSupabase();
    const who = me?.id;
    const { data, error } = await sb.rpc('drillrig_set_my_phone', { p_phone: p });
    if (error) throw new Error(error.message);
    if (me?.id === who) set(data?.phone || p);
}

/** The typed number checked: { phone } to save, or { error } to show. Another country keeps its own rule. */
export function checkMyPhone(app, raw) {
    const code = app?.defaultCountryCode || '+91';
    if (code !== '+91' && app?.validateMobileNumber) {
        const v = app.validateMobileNumber(raw);
        return v.valid ? { phone: v.fullPhone } : { error: v.message };
    }
    const d = indianMobile(raw);
    return d ? { phone: `+91${d}` } : { error: MOBILE_HELP };
}

function openMyNumber(app) {
    const sh = openSheet({ title: 'My mobile number', sub: phone ? `Now ${showMobile(phone)}` : 'No number saved yet', ic: 'phone-user' });
    const box = input('myPhoneIn', { type: 'tel', inputmode: 'tel', autocomplete: 'tel', maxlength: '17', placeholder: '98427 12345', 'aria-describedby': 'myPhoneErr' });
    const err = el('p', { class: 'mynum-err', id: 'myPhoneErr', role: 'alert' });
    const fail = (t) => { err.textContent = t; box.setAttribute('aria-invalid', 'true'); box.focus(); };
    const save = btn('Save number', { kind: 'pri', cls: 'mynum-save' });
    box.addEventListener('input', () => { err.textContent = ''; box.removeAttribute('aria-invalid'); });
    const go = async () => {
        if (save.disabled) return;
        const r = checkMyPhone(app, box.value);
        if (r.error) return fail(r.error);
        if (r.phone === phone) return fail('This is the number you have now.');
        const who = me?.id;
        save.disabled = true;
        save.lastChild.textContent = 'Saving…';
        try {
            await saveMyPhone(r.phone);
            sh.close();
            app.showToast?.(`✅ Your number is now ${showMobile(r.phone)}`);
        } catch (e) {
            if (me?.id !== who) { sh.close(); return; } // signed out meanwhile
            fail(navigator.onLine === false || /fetch|network|abort|time/i.test(e.message) ? 'No internet. Your number is not changed. Try again when you have signal.' : `Not saved: ${e.message}`);
        } finally {
            save.disabled = false;
            save.lastChild.textContent = 'Save number';
        }
    };
    save.addEventListener('click', go);
    box.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
    sh.body.append(...[
        field('myPhoneIn', 'New number', box), err,
        el('p', { class: 'mynum-note', text: `You still sign in with ${me?.email || 'your Gmail'}. Only your number changes.` }),
        save,
        // staff do not change the company's papers
        isOwnerOrLocal() && app.switchSettingsView ? el('button', { type: 'button', class: 'mynum-row', id: 'myNumBills', onclick: () => { sh.close(); app.switchSettingsView('set-view-company'); } }, [
            pic('building-2', 32), el('span', { class: 'mynum-tx' }, [el('strong', { text: 'Change the number on bills' }), el('small', { text: 'Opens Company profile' })]), icon('chevron-right')
        ]) : null
    ].filter(Boolean));
    setTimeout(() => box.focus(), 80);
}

function pic(name, px) {
    const s = el('span', { class: 'mynum-pic', 'aria-hidden': 'true' });
    s.innerHTML = svg3d(name, px);
    return s;
}

export function initMyNumber(app) {
    const signedIn = document.getElementById('accSignedIn');
    if (!signedIn || !app) return;
    const num = el('strong');
    const sub = el('small', { text: 'My mobile number' });
    const word = el('span', { class: 'mynum-go' });
    const row = el('button', { type: 'button', class: 'mynum-row', id: 'myNumRow', hidden: true, onclick: () => openMyNumber(app) }, [pic('phone-user', 34), el('span', { class: 'mynum-tx' }, [num, sub]), word]);
    signedIn.insertAdjacentElement('afterend', row); // under the Gmail, above the chips
    paint = () => {
        row.hidden = !me || phone === null;
        num.textContent = phone ? showMobile(phone) : 'No number yet';
        word.textContent = phone ? 'Change' : 'Add';
    };
    /** Sign-in card (accountUI.js) tells who is signed in; null = signed out. */
    app.showMyNumber = (acc) => {
        if (!acc?.id) {
            me = null; phone = null;
            try { storage.remove(KEY); } catch { /* ignore */ }
            paint();
            return;
        }
        if (me?.id === acc.id) return;
        me = { id: acc.id, email: acc.email || '' };
        const k = kept();
        phone = k?.id === acc.id ? String(k.phone || '') : null;
        paint();
        readMyPhone().catch(() => { /* no signal: the kept number stays */ });
    };
}
