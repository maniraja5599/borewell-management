// "Delete my account" (owner's choice A, 1 Jan 2027; SQL 0097). Menu, the last line. It says what goes, offers a copy first and asks
// twice. Then every phone is signed out and this phone is emptied; after 30 days the server deletes everything for good.
// Signing in before that day shows one question: keep the account, or let it go.
import { btn, el, openSheet } from '../../ui/sheet.js';
import { ASK_KEY, getSupabase } from '../../cloud/auth.js';
import { clearPhoneAndReload, flushSync } from '../../cloud/sync.js';
import { getAccess, isOwnerOrLocal } from '../../cloud/access.js';
import { appleToken, inIosApp } from '../../platform/iosApp.js';
import { slot3d } from '../../ui/icons3d.js';

const n = (c, one, many = `${one}s`) => `${Number(c || 0).toLocaleString('en-IN')} ${Number(c) === 1 ? one : many}`;
export const lastDay = (at) => new Date(at).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' });

async function rpc(name, args) {
    const sb = await getSupabase();
    const { data, error } = await sb.rpc(name, args);
    if (error) throw new Error(/fetch|network|timeout/i.test(error.message) ? 'No internet. Please try again when the phone is online.' : error.message);
    return data;
}

/** What goes, in plain lines (pure). */
export function whatGoes(state) {
    const all = state?.businesses || [];
    const lines = all.map((b) => `${b.name}: ${n(b.bills, 'bill')}, customers, payments, staff, stock and settings`);
    const people = all.reduce((s, b) => s + Number(b.people || 0), 0);
    if (people) lines.push(`${n(people, 'person', 'people')} in your team can no longer open it`);
    lines.push('Your sign-in and your mobile number');
    return lines;
}

// The receipt (SQL 0098): after the last day there is no account to ask about, so this phone keeps a random word and asks with it.
const GONE_KEY = 'drillrig_account_gone';
const readGone = () => { try { return JSON.parse(localStorage.getItem(GONE_KEY) || 'null'); } catch { return null; } };
const dropGone = () => { try { localStorage.removeItem(GONE_KEY); } catch { /* ignore */ } };
async function keepReceipt(due) {
    try {
        const word = Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => b.toString(16).padStart(2, '0')).join('');
        if (await rpc('drillrig_account_receipt', { p_receipt: word })) localStorage.setItem(GONE_KEY, JSON.stringify({ word, due }));
    } catch { /* only the last message is missing then */ }
}
/** At every start: after the last day it says, once, that the account is really gone. Returns true when it said it. */
export async function tellGone(now = Date.now()) {
    const g = readGone();
    if (!g?.word) return false;
    const due = Date.parse(g.due);
    if (!(now > due)) return false;
    if (now > due + 60 * 864e5) { dropGone(); return false; }
    let gone = false;
    try { gone = await rpc('drillrig_account_gone', { p_receipt: g.word }); } catch { return false; }
    if (gone !== true) return false; // tonight's run, or they kept it on another phone
    dropGone();
    const sheet = openSheet({ title: 'Your account is deleted', sub: 'DrillRig', ic: 'trash-2' });
    sheet.body.append(el('div', { class: 'tt-card' }, [el('p', { class: 'da-p', text: 'The account you asked us to delete is gone for good, with everything in it. You can start again with a new account at any time.' })]),
        btn('OK', { kind: 'pri', cls: 'tt-wide', onclick: () => sheet.close() }));
    return true;
}

/** Came with Sign in with Apple: Apple is asked once more, and the server gives the permission back. false = they closed Apple's window. */
async function appleBack() {
    const sb = await getSupabase();
    const { data } = await sb.auth.getSession();
    const ids = data?.session?.user?.app_metadata?.providers || [];
    if (!inIosApp() || !ids.includes('apple')) return true;
    let got;
    try { got = await appleToken(); } catch { return true; } // Apple does not answer: the account still goes
    if (got?.closed) return false;
    try { if (got?.code) await sb.functions.invoke('drillrig-apple', { body: { code: got.code } }); } catch { /* the account still goes */ }
    return true;
}

const list = (lines) => el('ul', { class: 'da-list' }, lines.map((t) => el('li', { text: t })));

export async function openDeleteAccount(app) {
    const sheet = openSheet({ title: 'Delete my account', sub: getAccess()?.email || 'DrillRig', ic: 'trash-2' });
    const wait = el('p', { class: 'da-p', text: 'Opening…' });
    sheet.body.append(wait);
    let state;
    try { state = await rpc('drillrig_account_state'); } catch (e) { wait.remove(); sheet.say(e.message); return; }
    const first = () => sheet.body.replaceChildren(
        el('div', { class: 'tt-card' }, [
            el('strong', { class: 'da-h', text: 'This will be deleted' }), list(whatGoes(state)),
            state.businesses?.length ? null : el('p', { class: 'da-p', text: 'Bills you made for your owner stay with the owner.' })
        ]),
        el('div', { class: 'tt-card' }, [
            el('strong', { class: 'da-h', text: 'You have 30 days to change your mind' }),
            el('p', { class: 'da-p', text: 'You are signed out on all phones now. Sign in again within 30 days to keep the account. After that nobody can bring it back.' })
        ]),
        ...(isOwnerOrLocal() && app.switchSettingsView ? [btn('Download a copy first', { ic: 'download', cls: 'tt-wide', onclick: () => { sheet.close(); app.switchTab?.('tab-brand'); app.switchSettingsView('set-view-vault'); } })] : []),
        btn('Delete my account', { kind: 'danger', cls: 'tt-wide', onclick: second }),
        btn('Keep my account', { kind: 'pri', cls: 'tt-wide', onclick: () => sheet.close() })
    );
    let askApple = true;
    const second = () => {
        const yes = btn('Yes, delete it', { kind: 'danger', cls: 'tt-wide', onclick: go });
        sheet.body.replaceChildren(el('div', { class: 'da-sure' }, [slot3d('da-ic', 'trash-2', 56), el('strong', { text: 'Delete your account?' }),
            el('p', { class: 'da-p', text: `Everything is deleted for good on ${lastDay(Date.now() + 30 * 864e5)}.` })]), yes, btn('Go back', { cls: 'tt-wide', onclick: () => { sheet.say(''); first(); } }));
        async function go() {
            yes.disabled = true; sheet.say('');
            try {
                // what is only on this phone goes up first: who comes back within 30 days finds every bill
                const left = navigator.onLine === false ? 1 : await flushSync(app);
                if (left) throw new Error('Some changes are not backed up yet. Please try again with internet.');
                if (askApple) { askApple = false; if (!await appleBack()) throw new Error('Nothing is deleted. Tap again to delete without Apple\'s window.'); }
                const d = await rpc('drillrig_account_delete');
                await keepReceipt(d?.due);
            } catch (e) { yes.disabled = false; sheet.say(e.message); return; }
            try { await (await getSupabase()).auth.signOut({ scope: 'global' }); } catch { /* the phone forgets it below */ }
            await clearPhoneAndReload();
        }
    };
    first();
}

/** Called once after a sign-in. 'signed-out' = they let the account go; anything else = go on as always. */
export async function askClosing() {
    try { if (!localStorage.getItem(ASK_KEY)) return 'ok'; } catch { return 'ok'; }
    let state;
    const late = new Promise((_, no) => { setTimeout(() => no(new Error('slow')), 6000); });
    try { state = await Promise.race([rpc('drillrig_account_state'), late]); } catch { return 'ok'; } // no or slow signal, or the server does not know it yet: asked again at the next opening
    const done = () => { try { localStorage.removeItem(ASK_KEY); } catch { /* ignore */ } };
    if (!state?.due) { done(); return 'ok'; }
    return new Promise((resolve) => {
        let over = false;
        const end = (v) => { if (over) return; over = true; sheet.close(); resolve(v); };
        const out = async () => { try { await (await getSupabase()).auth.signOut(); } catch { /* ignore */ } done(); end('signed-out'); await clearPhoneAndReload(); };
        const sheet = openSheet({ title: 'Your account is being deleted', sub: `Last day: ${lastDay(state.due)}`, ic: 'trash-2', onClose: () => { if (!over) out(); } });
        const keep = btn('Keep my account', { kind: 'pri', cls: 'tt-wide', onclick: async () => {
            keep.disabled = true;
            try { await rpc('drillrig_account_keep'); dropGone(); done(); end('ok'); } catch (e) { keep.disabled = false; sheet.say(e.message); }
        } });
        sheet.body.append(el('div', { class: 'tt-card' }, [el('p', { class: 'da-p', text: `You asked us to delete this account. On ${lastDay(state.due)} this is gone for good:` }), list(whatGoes(state))]),
            keep, btn('Let it be deleted', { cls: 'tt-wide', onclick: out }));
    });
}
