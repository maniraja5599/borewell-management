// "Help us launch DrillRig on Play Store" (owner, 22 Dec 2026, canvas "Launch partner invite", pick A):
//   popup, once    Interested / Not interested  →  Is this your Play Store mail?  →  Thank you, launch partner
//   later          when the mail is in the Play Console tester list: "Your Play Store app is ready" (phone
//                  message + popup once) → 1 Join, 2 Install
// The server decides who is asked (SQL 0041: Android, not on the Play app, has a bill or came back another day) and keeps the answer.
//   after launch   the super admin says it is on Play Store (SQL 0041) → everyone on Android: "DrillRig is on Play Store", once
// It waits for every other popup, and never comes over a bill being made. Menu keeps the way back to it.
import { onSwMessage } from '../../pwa/swMessages.js';
import { inIosApp } from '../../platform/iosApp.js';
import { getSupabase } from '../../cloud/auth.js';
import { osOf } from '../../cloud/seen.js';
import { getAccess, onAccessChange } from '../../cloud/access.js';
import { el, btn, field, input, openSheet } from '../../ui/sheet.js';
import { svg3d } from '../../ui/icons3d.js';
import { storage } from '../../data/storage.js';
import { popupBusy } from '../reminders/openReminders.js';
import { anyPopupOpen } from '../../ui/scrollLock.js';
import { supported, allowed, phoneAlertsOn, turnOn, permission } from '../reminders/phoneReminders.js';
import { notePopup, popupToday, waitsOnce } from '../../ui/popupDay.js';

export const JOIN_URL = 'https://play.google.com/apps/testing/in.drillrig.app';
export const STORE_URL = 'https://play.google.com/store/apps/details?id=in.drillrig.app';
export const INVITE_KEY = 'drillrig_play_invite'; // { user, state, mail, login, name, ready, joined }
const CHECK_MS = 6 * 3600e3;
const QUIET_MS = 6000; // the screen is free for this long before ours comes
const AFTER_POPUP_MS = 20000; // another popup was open (reminders, What's new…): a longer pause, never one right after the other

const read = () => { try { return JSON.parse(storage.getRaw(INVITE_KEY) || 'null') || {}; } catch { return {}; } };
const mine = () => { const s = read(); return s.user && s.user === getAccess()?.userId ? s : {}; };
const write = (more) => { try { storage.setRaw(INVITE_KEY, JSON.stringify({ ...mine(), ...more, user: getAccess()?.userId })); } catch { /* ignore */ } };

/** Ask the server again now? Someone waiting to be added is looked up on every open. (pure) */
export function shouldCheck({ state, at } = {}, now = Date.now()) {
    if (state === 'no' || state === 'installed') return now - (at || 0) > 7 * 864e5;
    return !at || state === 'yes' || now - at > CHECK_MS;
}
/** Which popup opens by itself for this state: 'ask', 'ready', 'store' or null. Each only once. (pure) */
export const popupFor = ({ state, ready, stored } = {}) => (state === 'ask' ? 'ask' : state === 'added' && !ready ? 'ready' : state === 'store' && !stored ? 'store' : null);
/** The Menu tile: [title, line] or null. (pure) */
export function tileFor({ state } = {}) {
    if (state === 'ask' || state === 'later') return ['Play Store app', 'Help us launch it'];
    if (state === 'yes') return ['Play Store app', 'We are adding you'];
    if (state === 'added') return ['Play Store app', 'Ready · join and install'];
    if (state === 'store') return ['Play Store app', 'Install it now'];
    return null;
}
export const isPartner = ({ state, partner } = {}) => ['yes', 'added', 'installed'].includes(state) || (state === 'store' && partner === true);
/** Why this person is asked: only someone with a bill reads "you make your bills here". (pure) */
export const askReason = ({ bills } = {}) => `Before launch, Google asks for real people to use the app. We are asking you, because you ${bills === false ? 'already use DrillRig' : 'already make your bills here'}.`;
export const okMail = (v) => /^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/i.test(String(v || '').trim());

async function rpc(name, args) {
    const sb = await getSupabase();
    const { data, error } = await sb.rpc(name, args);
    if (error) throw new Error(/fetch|network/i.test(error.message || '') ? 'No internet. Try again.' : error.message);
    return data;
}

const pic = (art, size, cls = '') => { const s = el('div', { class: `pi-pic ${cls}`.trim(), 'aria-hidden': 'true' }); s.innerHTML = svg3d(art, size); return s; };
const wide = (label, onclick, kind = 'pri') => btn(label, { kind, cls: 'pi-btn', onclick });
const redraw = (app) => { app.renderMenuTiles?.(); app.renderProfileHero?.(); };
let open = null;

function sheet(title, sub) {
    open?.close();
    const sh = openSheet({ title, sub, ic: 'play-store', onClose: () => { if (open === sh) open = null; } });
    sh.body.closest('.tt-sheet')?.classList.add('pi-sheet');
    open = sh;
    return sh;
}

/** Step 1 → 2 → 3 in one popup. */
export function openAsk(app) {
    const s = mine();
    const sh = sheet('Play Store launch', 'We need your help');
    rpc('drillrig_tester_shown').catch(() => {});
    if (s.state === 'ask') write({ state: 'later' });
    const answer = async (yes, mail, from) => {
        from.disabled = true;
        try {
            const r = await rpc('drillrig_tester_answer', { p_yes: yes, p_mail: mail });
            if (!r?.ok) throw new Error(r?.error || 'Could not save. Try again.');
            write({ state: r.state, mail: r.mail });
            redraw(app);
            return true;
        } catch (e) { sh.say(e.message); from.disabled = false; return false; }
    };
    const step1 = () => sh.body.replaceChildren(
        pic('play-store', 124, 'is-hero'),
        el('h3', { class: 'pi-h', text: 'Help us bring this app to Play Store' }),
        el('p', { class: 'pi-p', text: askReason(s) }),
        wide('Interested', () => step2()),
        wide('Not interested', async (e) => { if (await answer(false, null, e.currentTarget)) { sh.close(); app.showToast?.('OK, we will not ask again.'); } }, '')
    );
    const step2 = () => {
        const login = mine().mail || mine().login || '';
        sh.say('');
        sh.setSub('Step 1 of 2');
        sh.body.replaceChildren(
            pic('mail', 84),
            el('h3', { class: 'pi-h', text: 'Is this your Play Store mail?' }),
            el('p', { class: 'pi-p', text: 'It must be the same Gmail as in Play Store on this phone.' }),
            el('div', { class: 'pi-mail' }, [el('b', { text: login }), el('small', { text: 'You sign in here with this mail' })]),
            wide('Yes, this mail is OK', async (e) => { if (await answer(true, login, e.currentTarget)) step3(); }),
            wide('Use another Gmail', () => other(), ''),
            el('p', { class: 'pi-note', text: 'We use this mail only to add you in Google Play.' })
        );
        if (!okMail(login)) other();
    };
    const other = () => {
        const inp = input('piMail', { type: 'email', inputmode: 'email', autocapitalize: 'none', spellcheck: 'false', maxlength: 120, placeholder: 'name@gmail.com' });
        const save = wide('Save this mail', async () => {
            if (!okMail(inp.value)) { sh.say('Check the mail. Example: name@gmail.com'); inp.focus(); return; }
            if (await answer(true, inp.value.trim(), save)) step3();
        });
        sh.say('');
        sh.body.replaceChildren(
            pic('mail', 84),
            el('h3', { class: 'pi-h', text: 'Which Gmail is in your Play Store?' }),
            field('piMail', 'Play Store Gmail', inp, 'Open Play Store and tap your photo: the mail is there.'),
            save, wide('Back', () => step2(), ''),
            el('p', { class: 'pi-note', text: 'We use this mail only to add you in Google Play.' })
        );
        setTimeout(() => inp.focus(), 80);
    };
    const step3 = () => { sh.say(''); sh.setSub('Step 2 of 2'); thanks(sh, app); };
    step1();
    return sh;
}

const line = (n, done, title, sub) => el('div', { class: 'pi-line' }, [el('i', { class: done ? 'is-ok' : '', text: done ? '✓' : String(n) }), el('span', {}, [el('b', { text: title }), el('small', { text: sub })])]);

function thanks(sh, app) {
    const s = mine();
    const on = phoneAlertsOn();
    // Without phone alerts they would only know when they open the app again: offer them here, once, with what else comes.
    const canAsk = !on && supported() && allowed() && permission() !== 'denied';
    const tell = wide('Tell me on this phone', async () => {
        tell.disabled = true;
        try { await turnOn(app); window.dispatchEvent(new CustomEvent('drillrig:phone-reminders')); thanks(sh, app); sh.say('Phone alerts are on.', true); }
        catch (e) { sh.say(e.message); tell.disabled = false; }
    });
    sh.body.replaceChildren(
        pic('medal', 104, 'is-pop'),
        el('h3', { class: 'pi-h', text: s.name ? `Thank you, ${s.name}!` : 'Thank you!' }),
        el('p', { class: 'pi-p' }, ['You are now a ', el('b', { class: 'pi-green', text: 'launch partner' }), '.']),
        el('div', { class: 'pi-lines' }, [
            line(1, true, 'Your mail is saved', s.mail || ''),
            line(2, false, 'We add you', on ? 'You get a message on this phone when it is ready' : 'You see it here when it is ready'),
            line(3, false, 'Install from Play Store', 'All your bills will be there')
        ]),
        ...(canAsk ? [tell, wide('Not now', () => sh.close(), ''), el('p', { class: 'pi-note', text: 'You also get new bills, payments and reminders. Change it any time in Notifications.' })] : [wide('OK', () => sh.close())])
    );
}

/** The mail is in the tester list: join, then install. */
export function openInstall(app) {
    write({ ready: true });
    const sh = sheet('Your Play Store app is ready', 'Two taps, 1 minute');
    const render = () => {
        const s = mine();
        const go = (url, joined) => { window.open(url, '_blank', 'noopener'); if (joined) { write({ joined: true }); setTimeout(render, 400); } };
        const step = (n, title, sub, label, on, pri) => el('div', { class: `pi-step${pri ? ' is-now' : ''}` }, [line(n, n === 1 && s.joined, title, sub), wide(label, on, pri ? 'pri' : '')]);
        sh.body.replaceChildren(
            pic('play-store', 104, 'is-hero'),
            step(1, 'Join', `Pick ${s.mail || 'your mail'}, then tap "Become a tester"`, 'Open the join page', () => go(JOIN_URL, true), !s.joined),
            step(2, 'Install', `In the app, sign in with ${s.login || 'the same mail'}`, 'Open Play Store', () => go(STORE_URL), Boolean(s.joined)),
            el('p', { class: 'pi-keep', text: 'Please keep the app and use it for at least 14 days. Google checks this.' }),
            el('p', { class: 'pi-note', text: 'Your bills, customers and payments are already there.' })
        );
    };
    render();
    return sh;
}

/** Google approved it: anybody can install it now. */
export function openStore() {
    write({ stored: true });
    const s = mine();
    const sh = sheet('DrillRig is on Play Store', 'Install it in 1 minute');
    sh.body.replaceChildren(
        pic('play-store', 124, 'is-hero'),
        el('h3', { class: 'pi-h', text: 'Now you can install DrillRig from Play Store' }),
        el('p', { class: 'pi-p', text: 'It stays on your phone like any other app. All your bills are already there.' }),
        el('div', { class: 'pi-mail' }, [el('small', { text: 'In the app, sign in with' }), el('b', { text: s.login || 'the same mail' })]),
        wide('Install from Play Store', () => { window.open(STORE_URL, '_blank', 'noopener'); sh.close(); }),
        wide('Later', () => sh.close(), ''),
        el('p', { class: 'pi-note', text: 'You find it again in Menu, "Play Store app".' })
    );
    return sh;
}

/** Menu tile / badge: opens what fits now. */
export function openPlayInvite(app) {
    const s = mine();
    if (s.state === 'added') return openInstall(app);
    if (s.state === 'store') return openStore();
    if (isPartner(s)) { const sh = sheet('Play Store launch', 'Launch partner'); thanks(sh, app); return sh; }
    return openAsk(app);
}
export const inviteTile = () => (inIosApp() ? null : tileFor(mine()));
export const invitePartner = () => !inIosApp() && isPartner(mine());

export function initPlayInvite(app) {
    if (typeof document === 'undefined' || !app || inIosApp()) return; // Apple does not allow another store's name
    app.openPlayInvite = () => openPlayInvite(app);
    let timer = 0; let quietSince = 0; let tries = 0; let hadPopup = false; let asking = false; let forced = false;

    async function check(force = false) {
        const a = getAccess();
        if (asking || !a?.userId || osOf(navigator.userAgent) !== 'android') return;
        const s = mine();
        if (!force && !shouldCheck(s)) { arm(); return; }
        asking = true;
        try {
            const r = await rpc('drillrig_tester_me');
            if (r?.state && getAccess()?.userId === a.userId) { write({ state: r.state, mail: r.mail, login: r.login, name: r.name, bills: r.bills, partner: r.partner, at: Date.now() }); redraw(app); }
        } catch { /* offline, or the server does not have it yet: next time */ }
        asking = false;
        if (forced && ['added', 'store'].includes(mine().state)) { forced = false; openPlayInvite(app); return; }
        arm();
    }
    /** Free for our popup: nothing open, not on New Bill, not typing. */
    const free = () => {
        return !popupBusy() && !window.__drillrigRemindersPending && document.visibilityState === 'visible'
            && !document.getElementById('tab-bill')?.classList.contains('active')
            && !document.activeElement?.matches?.('input, textarea, select');
    };
    const tick = () => {
        timer = 0;
        const kind = popupFor(mine());
        waitsOnce('play', Boolean(kind));
        if (!kind || open || popupToday() || (tries += 1) > 400) return; // one popup a day

        if (anyPopupOpen()) hadPopup = true;
        if (!free()) { quietSince = 0; later(1500); return; }
        quietSince = quietSince || Date.now();
        if (Date.now() - quietSince < (hadPopup ? AFTER_POPUP_MS : QUIET_MS)) { later(1000); return; }
        notePopup(); waitsOnce('play', false);
        if (kind === 'ask') openAsk(app); else if (kind === 'store') openStore(); else openInstall(app);
    };
    const later = (ms) => { if (!timer) timer = setTimeout(tick, ms); };
    const arm = () => { if (popupFor(mine())) { tries = 0; later(1500); } };

    waitsOnce('play', Boolean(popupFor(mine()))); // known from last time: the reminders can leave it the day
    onAccessChange(() => setTimeout(check, 800));
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
    // The phone messages "Your Play Store app is ready" and "DrillRig is on Play Store" (drillrig-push → ./?playapp=1).
    const fromMessage = () => { if (['added', 'store'].includes(mine().state)) openPlayInvite(app); else { forced = true; check(true); } };
    onSwMessage((e) => { if (e.data?.type === 'drillrig-open-playapp') fromMessage(); });
    try {
        const u = new URL(location.href);
        if (u.searchParams.get('playapp') === '1') { u.searchParams.delete('playapp'); history.replaceState(history.state, '', u.pathname + (u.search || '') + u.hash); setTimeout(fromMessage, 1800); }
    } catch { /* ignore */ }
    setTimeout(check, 4000);
}
