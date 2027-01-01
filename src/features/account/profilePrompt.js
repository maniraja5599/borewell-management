// Asked once after sign-in (after the first sync, so the company and role are known):
//  - "Your mobile number" for everyone who has not saved one (myNumber.js; changed later on the Menu card);
//  - "Business name" too, for an owner whose company still has the placeholder name.
// Looks like the first-run setup card (sw-* styles). Before migration 0010 it stays quiet.
import { getCurrentAccount, signOut } from '../../cloud/auth.js';
import { readMyPhone, saveMyPhone } from './myNumber.js';
import { dialMobile, mobileHelp, parseMobile } from '../../core/phone.js';
import { phoneBox } from '../../ui/phoneBox.js';
import { getRole } from '../../cloud/access.js';
import { storage, STORAGE_KEYS } from '../../data/storage.js';
import { workAsCards } from '../hire/workAs.js';
import { openSampleBill, WELCOME_KEY } from '../onboarding/sampleBill.js';
import { focusSoon } from '../../ui/focusSoon.js';
import { askOldMail, keepMailHint, otherMails } from './findMail.js';
import { clearPhoneAndReload } from '../../cloud/sync.js';
import { inIosApp } from '../../platform/iosApp.js';
import { callName } from '../ask/welcomeChittu.js';

/** Google photo, bigger than the 96 px Google sends ("…=s96-c" → "…=s256-c"). */
export const googlePhotoUrl = (url) => String(url || '').replace(/=s\d+(-c)?$/, '=s256-c');

/** Google profile photo as a data URL (the bill logo must work offline and in the PDF). */
async function photoAsDataUrl(url) {
    // Google sometimes answers 429 (busy): try once more after a short wait.
    let res = await fetch(googlePhotoUrl(url), { mode: 'cors', credentials: 'omit' });
    if (res.status === 429 || res.status >= 500) {
        await new Promise((r) => setTimeout(r, 1500));
        res = await fetch(googlePhotoUrl(url), { mode: 'cors', credentials: 'omit' });
    }
    if (!res.ok) throw new Error('photo ' + res.status);
    const blob = await res.blob();
    if (!/^image\//.test(blob.type)) throw new Error('not an image');
    return new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result));
        r.onerror = () => reject(r.error);
        r.readAsDataURL(blob);
    });
}

const PLACEHOLDER_NAMES = ['', 'your borewell company', 'my borewell company', 'my borewells'];
const doneKey = (uid) => `drillrig_profile_done_${uid}`;

export const isPlaceholderCompany = (name) => PLACEHOLDER_NAMES.includes(String(name || '').trim().toLowerCase());

function el(tag, attrs = {}, children = []) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
        if (v === undefined || v === null || v === false) continue;
        if (k === 'text') node.textContent = v;
        else if (k === 'class') node.className = v;
        else node.setAttribute(k, v === true ? '' : v);
    }
    for (const c of [].concat(children)) if (c) node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    return node;
}

let open = false;

/**
 * opts.force: opened from the "Make your first bill" checklist, so ask even if it was
 * finished before (the business name can still be the placeholder).
 */
export async function maybeAskProfile(app, opts = {}) {
    if (open || typeof document === 'undefined') return;
    const acc = await getCurrentAccount().catch(() => null);
    if (!acc?.id) return;
    const needName = (getRole() || 'owner') === 'owner' && isPlaceholderCompany(app?.brand?.companyName);
    try { if (storage.getRaw(doneKey(acc.id)) && !(opts.force && needName)) return; } catch { /* ignore */ }

    // Offline or an older server: still ask for the business name (kept on the phone,
    // synced later); the mobile number is asked another time.
    let profile = null;
    try {
        profile = { phone: await readMyPhone() };
    } catch { /* offline */ }
    if (!profile && !needName) return;

    const needPhone = !!profile && !profile.phone;
    if (!needPhone && !needName) {
        try { storage.setRaw(doneKey(acc.id), '1'); } catch { /* ignore */ }
        return;
    }
    show(app, acc, { needName, needPhone });
    return true;
}

function show(app, acc, { needName, needPhone }) {
    open = true;
    const nameIn = el('input', { id: 'ppName', type: 'text', autocomplete: 'organization', maxlength: '80', placeholder: 'e.g. Sri Murugan Borewells' });
    const mobile = phoneBox(app, 'ppPhone', { class: '', autocomplete: 'tel', placeholder: '98427 12345' });
    const phoneIn = mobile.input;
    const placeIn = needName ? el('input', { id: 'ppPlace', type: 'text', maxlength: '120', placeholder: 'e.g. Namakkal, Tamil Nadu' }) : null;
    const error = el('p', { class: 'sw-error', role: 'alert' });
    const saveBtn = el('button', { type: 'button', class: 'sw-btn primary', text: 'Save & Start Billing' });
    // Owner without a logo: offer the Google profile photo as the bill logo (changeable in Settings).
    const isOwner = (getRole() || 'owner') === 'owner';
    const photo = isOwner && !app?.brand?.logoDataUrl && acc.avatarUrl ? googlePhotoUrl(acc.avatarUrl) : '';
    const useLogo = photo ? el('input', { type: 'checkbox', id: 'ppUseLogo', checked: true }) : null;
    const logoRow = photo ? el('label', { class: 'pp-logo-row', for: 'ppUseLogo' }, [
        useLogo,
        el('img', { src: photo, alt: '', referrerpolicy: 'no-referrer' }),
        el('span', { class: 'pp-logo-txt' }, [el('strong', { text: 'Use my Google photo as bill logo' }),
            el('small', { text: 'Change it any time in Settings → Company.' })])
    ]) : null;
    
    // Fetch user name and email from Google OAuth session
    const fullName = String(acc.name || acc.user_metadata?.full_name || '').trim();
    const first = callName({ name: fullName, email: acc.email });
    const emailStr = String(acc.email || '').trim();

    const accountChip = el('div', { class: 'sw-user-chip', style: 'display: inline-flex; align-items: center; gap: 6px; background: #f1f5f9; padding: 4px 10px; border-radius: 999px; font-size: 12px; color: #475569; margin: 4px 0 10px; font-weight: 600;' }, [
        el('span', { style: 'color: #16a34a;' }, '✓'),
        el('span', { text: fullName ? `${fullName} (${emailStr})` : emailStr })
    ]);

    const card = el('div', { class: 'sw-card pp-card', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'ppTitle' }, [
        el('h2', { id: 'ppTitle', class: 'sw-title', text: first ? `Welcome, ${first}!` : 'Welcome!' }),
        accountChip,
        el('p', { class: 'sw-sub', text: needName ? 'A few quick details for your bills and your account.' : 'One quick detail for your account.' }),
        needName ? el('div', { class: 'sw-field' }, [el('label', { for: 'ppName', text: 'Business name *' }), nameIn,
            el('small', { class: 'sw-hint', text: 'Printed at the top of every bill.' })]) : null,
        needPhone ? el('div', { class: 'sw-field' }, [el('label', { for: 'ppPhone', text: `Your mobile number ${inIosApp() ? '(optional)' : '*'}` }), mobile.el,
            el('small', { class: 'sw-hint', text: 'For bills and customer WhatsApp receipts.' })]) : null,
        placeIn ? el('div', { class: 'sw-field' }, [el('label', { for: 'ppPlace', text: 'Place / Address (optional)' }), placeIn,
            el('small', { class: 'sw-hint', text: 'Printed on your bills.' })]) : null,
        logoRow,
        error,
        // No "Later": the mobile number and business name are needed on every bill
        // (25 of 92 members had skipped the number, Dec 2026).
        el('div', { class: 'sw-actions' }, [saveBtn])
    ]);
    // A new business first says what it does (owner, 23 Dec 2026): an agent who hires rigs sees no rig pages.
    let workAs = 'rig';
    let oldMailAsked = false;
    const nextBtn = el('button', { type: 'button', class: 'sw-btn primary', text: 'Next' });
    const first1 = needName ? el('div', { class: 'sw-card pp-card', id: 'ppWorkAs', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'ppWorkTitle' }, [
        el('h2', { id: 'ppWorkTitle', class: 'sw-title', text: 'What do you do?' }),
        el('p', { class: 'sw-sub', text: 'The app shows only what you need. You can change it later in Menu › Company profile.' }),
        workAsCards(workAs, (k) => { workAs = k; }),
        el('div', { class: 'sw-actions' }, [nextBtn])
    ]) : null;
    const overlay = el('div', { class: 'sw-overlay', id: 'profilePromptOverlay' }, [first1 || card]);
    nextBtn.addEventListener('click', () => { overlay.replaceChildren(card); nameIn.focus(); });
    const close = () => { open = false; overlay.classList.remove('show'); setTimeout(() => overlay.remove(), 250); };
    const fail = (msg, input) => { error.textContent = msg; if (input) { input.setAttribute('aria-invalid', 'true'); input.focus(); } };

    saveBtn.addEventListener('click', async () => {
        error.textContent = '';
        [nameIn, phoneIn, placeIn].filter(Boolean).forEach((i) => i.removeAttribute('aria-invalid'));
        const name = nameIn.value.trim();
        if (needName && !name) return fail('Enter your business name.', nameIn);
        let digits = '';
        if (needPhone) {
            digits = dialMobile(mobile.value);
            // The App Store allows no must for a mobile number (rule 5.1.1): in the iPhone app it may stay empty.
            if (!digits && inIosApp() && !String(phoneIn.value).trim()) needPhone = false;
            else if (!digits) return fail(mobileHelp(mobile.value), phoneIn);
        }
        saveBtn.disabled = true;
        saveBtn.textContent = 'Saving…';
        // A new mail on a new phone, and this number already has bills under another mail: ask before a second, empty business is made.
        if (needName && needPhone && !oldMailAsked && ![app.history, app.customers, app.workers].some((l) => l?.length)) {
            const mails = await otherMails(digits);
            const say = mails.length ? await askOldMail(mails) : 'new';
            if (say === 'old') {
                keepMailHint(mails[0].mail);
                try { await signOut(); } catch { /* no signal: the phone forgets it below */ }
                await clearPhoneAndReload(); // nothing of the old business is on this phone yet, so nothing is lost
                return;
            }
            if (!say) { saveBtn.disabled = false; saveBtn.textContent = 'Save & Start Billing'; return; }
            oldMailAsked = true;
        }
        try {
            let phoneSaved = !needPhone;
            if (needPhone) {
                try {
                    await saveMyPhone(digits);
                    phoneSaved = true;
                } catch (e) {
                    if (!needName) throw e; // nothing else to save: show the error
                }
            }
            if (needName) {
                const patch = { companyName: name, ...(workAs !== 'rig' ? { workAs } : {}) };
                if (needPhone && !String(app.brand?.phones || '').trim()) { const m = parseMobile(digits); patch.phones = m.localDigits; patch.phoneCountryCode = m.countryCode; }
                if (placeIn && placeIn.value.trim()) patch.address = placeIn.value.trim();
                app.saveCompany(patch, { numbers: true });
                app.fitHeaderTitles?.();
                if (workAs !== 'rig') window.dispatchEvent(new CustomEvent('drillrig:work-as'));
            }
            // Mobile not saved (offline): the name is kept, the number is asked next time.
            if (phoneSaved) { try { storage.setRaw(doneKey(acc.id), '1'); } catch { /* ignore */ } }
            if (useLogo?.checked && !app.brand?.logoDataUrl) {
                try {
                    app.brand.logoDataUrl = await photoAsDataUrl(photo);
                    app.saveToStorage(STORAGE_KEYS.brand, app.brand);
                    app.applyBrandToUI?.();
                } catch (e) {
                    console.warn('[profile] Google photo not used as logo:', e);
                    app?.showToast?.('ℹ️ Could not load your Google photo. Add a logo any time in Settings → Company.');
                }
            }
            close();
            app?.showToast?.('✅ Business profile set up! Ready to bill.');
            // New business: show the sample bill (with a PDF download) right away.
            if (isOwner && (app.history || []).length === 0) {
                try { storage.setRaw(WELCOME_KEY, String(Date.now())); } catch { /* ignore */ } // not the welcome tour as well
                setTimeout(() => openSampleBill(app), 450);
            }
        } catch (err) {
            saveBtn.disabled = false;
            saveBtn.textContent = 'Save & Start Billing';
            fail(`Could not save: ${err.message || 'try again'}`);
        }
    });
    card.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); saveBtn.click(); } });

    document.body.appendChild(overlay);
    requestAnimationFrame(() => overlay.classList.add('show'));
    if (!first1) focusSoon(phoneIn, 300);
}
