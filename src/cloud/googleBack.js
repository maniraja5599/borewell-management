// The second way to sign in with Google: the same page goes to Google and comes back (1 Jan 2027).
// Some phones open the app in another browser; there Google's small window stays white and never answers.
// Google sends the same kind of ID token as its button, in the part of the address after "#": it never reaches a server log.
import { CLOUD } from '../config/cloud.js';

const WAIT = 'drillrig_google_back'; // what this phone asked for: { nonce, state, at }
const TAPPED = 'drillrig_google_tapped'; // when Google's button was tapped and nobody came back yet
const FRESH_MS = 15 * 60e3, TAP_MS = 24 * 3600e3;
const box = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* private window */ } return null; };

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const random = () => hex(crypto.getRandomValues(new Uint8Array(24)));

/** Google's page for this request. The mark (nonce) goes there scrambled; the server compares it with the plain one. */
export function googleUrl({ state, mark, origin, hint = '' }) {
    const q = new URLSearchParams({ client_id: CLOUD.googleClientId, redirect_uri: `${origin}/`, response_type: 'id_token', scope: 'openid email profile', nonce: mark, state, prompt: 'select_account', ...(hint ? { login_hint: hint } : {}) });
    return `https://accounts.google.com/o/oauth2/v2/auth?${q}`;
}

/** Leaves this page for Google's. */
export async function goToGoogle({ go = (u) => location.assign(u), origin = location.origin, hint = '' } = {}) {
    const nonce = random(), state = random();
    const mark = hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(nonce)));
    box(WAIT, JSON.stringify({ nonce, state, at: Date.now() }));
    go(googleUrl({ state, mark, origin, hint }));
}

/** Reads Google's answer from the address: null = this page was opened in the normal way. */
export function readAnswer(hash, kept, now = Date.now()) {
    const q = new URLSearchParams(String(hash || '').replace(/^#/, ''));
    const token = q.get('id_token'), error = q.get('error');
    if (!q.get('state') || (!token && !error)) return null;
    let w = null;
    try { w = JSON.parse(kept || 'null'); } catch { /* damaged */ }
    // Only an answer this phone asked for, a few minutes ago: nobody can sign somebody into a strange account with a link.
    if (!w || w.state !== q.get('state') || !(now - w.at < FRESH_MS)) return { error: 'This sign-in is too old. Please try again.' };
    if (error) return { error: error === 'access_denied' ? 'You closed the Google page.' : 'Google did not sign you in.' };
    return { token, nonce: w.nonce };
}

let answer = null;
/** First thing at the start of the app: takes the answer and cleans the address, so it is never seen, shared or kept. */
export function catchAnswer() {
    try {
        answer = readAnswer(location.hash, box(WAIT));
        if (answer) { box(WAIT, null); history.replaceState(history.state, '', location.pathname + location.search); }
    } catch { answer = null; }
}
export const takeAnswer = () => { const a = answer; answer = null; return a; };

export const noteTap = () => box(TAPPED, String(Date.now()));
export const forgetTap = () => box(TAPPED, null);
/** Google's button was tapped on this phone in the last day and nobody is signed in: show the second way at once. */
export const tappedBefore = () => { const t = Number(box(TAPPED)); return t > 0 && Date.now() - t < TAP_MS; };
