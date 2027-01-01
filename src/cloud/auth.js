// Google sign-in through Supabase.
// Flow: Google's own button gives us an ID token → supabase.auth.signInWithIdToken.
// No client secret and no page redirect, so it also works inside an installed PWA.
// Everything is loaded lazily so the app still opens instantly (and offline) without it.
import { CLOUD } from '../config/cloud.js';
import { inIosApp, googleToken, appleToken } from '../platform/iosApp.js';

// After a sign-in the app asks the server once whether this account waits to be deleted (features/account/deleteAccount.js).
export const ASK_KEY = 'drillrig_ask_closing';
const noteSignIn = () => { try { localStorage.setItem(ASK_KEY, '1'); } catch { /* ignore */ } };

const GSI_SRC = 'https://accounts.google.com/gsi/client';

let clientPromise = null;

// Every cloud call gives up after 45 s (11 Dec 2026): a request that never answered (phone asleep,
// network switch) kept sync "running" for ever, so the logo badge kept turning.
export const CLOUD_FETCH_TIMEOUT_MS = 45000;
// An answer that says "wrong" is noted for the super admin (errorLog.js puts its own function here; 31 Dec 2026).
export const badCall = { tell: null };
async function lookAt(input, res) {
    try {
        if (!badCall.tell || !res || res.ok !== false) return;
        const said = await res.clone().json().catch(() => null);
        badCall.tell(String(input?.url || input), res.status, String(said?.code || '').slice(0, 12));
    } catch { /* only a note */ }
}
export function fetchWithTimeout(input, init = {}, ms = CLOUD_FETCH_TIMEOUT_MS) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(new Error('Cloud did not answer in time')), ms);
    const outer = init.signal;
    if (outer) {
        if (outer.aborted) ctl.abort(outer.reason);
        else outer.addEventListener('abort', () => ctl.abort(outer.reason), { once: true });
    }
    return fetch(input, { ...init, signal: ctl.signal }).then((res) => { lookAt(input, res); return res; }).finally(() => clearTimeout(timer));
}
let gsiPromise = null;

/** Lazily create the Supabase client (kept out of the first-load bundle). */
export function getSupabase() {
    if (!clientPromise) {
        clientPromise = import('@supabase/supabase-js').then(({ createClient }) =>
            createClient(CLOUD.supabaseUrl, CLOUD.supabasePublishableKey, {
                auth: { persistSession: true, autoRefreshToken: true, storageKey: 'drillrig_auth' },
                global: { fetch: (input, init) => fetchWithTimeout(input, init) }
            })
        );
        clientPromise.catch(() => { clientPromise = null; });
    }
    return clientPromise;
}

/** Load Google Identity Services once. Rejects when offline. */
function loadGoogleScript() {
    if (window.google?.accounts?.id) return Promise.resolve(window.google);
    if (!gsiPromise) {
        gsiPromise = new Promise((resolve, reject) => {
            const s = document.createElement('script');
            s.src = GSI_SRC;
            s.async = true;
            s.onload = () => (window.google?.accounts?.id ? resolve(window.google) : reject(new Error('Google sign-in did not load')));
            s.onerror = () => reject(new Error('Could not reach Google. Check your internet connection.'));
            document.head.appendChild(s);
        });
        gsiPromise.catch(() => { gsiPromise = null; });
    }
    return gsiPromise;
}

/** Plain summary of the signed-in user, or null. */
export function toAccount(user) {
    if (!user) return null;
    const meta = user.user_metadata || {};
    return {
        id: user.id,
        email: user.email || '',
        name: meta.full_name || meta.name || (user.email || '').split('@')[0] || 'User',
        avatarUrl: meta.avatar_url || meta.picture || ''
    };
}

export async function getCurrentAccount() {
    const sb = await getSupabase();
    const { data } = await sb.auth.getSession();
    return toAccount(data.session?.user);
}

/** Calls cb(account|null) now and whenever the session changes. Returns an unsubscribe fn. */
export async function onAccountChange(cb) {
    const sb = await getSupabase();
    const { data } = sb.auth.onAuthStateChange((_event, session) => cb(toAccount(session?.user)));
    return () => data.subscription.unsubscribe();
}

/**
 * Render Google's "Continue with Google" button into `container`.
 * onResult({ account }) on success, onResult({ error }) on failure.
 */
/** iPhone app: our own button, then Google's or Apple's own sign-in window. The server gets the same kind of ID token. */
export function iosButton(container, provider, onResult) {
    const b = document.createElement('button');
    Object.assign(b, { type: 'button', className: 'ios-signin', ariaLabel: `Continue with ${provider === 'apple' ? 'Apple' : 'Google'}` });
    b.onclick = async () => {
        if (b.disabled) return;
        b.disabled = true;
        try {
            const got = provider === 'apple' ? await appleToken() : await googleToken(CLOUD.googleIosClientId);
            if (got?.closed) return;
            const sb = await getSupabase();
            noteSignIn();
            const { data, error } = await sb.auth.signInWithIdToken({ provider, token: got.token, nonce: got.nonce });
            if (error) throw error;
            if (got.name) await sb.auth.updateUser({ data: { full_name: got.name } }).catch(() => {}); // Apple says the name only the first time
            onResult({ account: toAccount(data.user) });
        } catch (err) {
            onResult({ error: err?.message || 'Sign-in failed' });
        } finally { b.disabled = false; }
    };
    container.replaceChildren(b);
}

/** Draws Google's own sign-in button. `look` can override its theme / width (e.g. the sign-in page). */
export async function renderGoogleButton(container, onResult, look = {}) {
    if (inIosApp()) { iosButton(container, 'google', onResult); return; }
    const google = await loadGoogleScript();
    google.accounts.id.initialize({
        client_id: CLOUD.googleClientId,
        callback: async (resp) => {
            try {
                const sb = await getSupabase();
                noteSignIn();
                const { data, error } = await sb.auth.signInWithIdToken({ provider: 'google', token: resp.credential });
                if (error) throw error;
                onResult({ account: toAccount(data.user) });
            } catch (err) {
                onResult({ error: err?.message || 'Sign-in failed' });
            }
        },
        ux_mode: 'popup',
        auto_select: false,
        cancel_on_tap_outside: true
    });
    container.innerHTML = '';
    google.accounts.id.renderButton(container, {
        theme: 'outline',
        size: 'large',
        shape: 'pill',
        text: 'continue_with',
        logo_alignment: 'left',
        width: Math.min(look.maxWidth || 320, Math.max(220, container.clientWidth || 280)),
        ...(look.theme ? { theme: look.theme } : {})
    });
}

/** The answer of Google's page (googleBack.js): the same sign-in as with the button. */
export async function signInWithAnswer({ token, nonce }) {
    const sb = await getSupabase();
    noteSignIn();
    const { data, error } = await sb.auth.signInWithIdToken({ provider: 'google', token, nonce });
    if (error) throw error;
    return toAccount(data.user);
}

export async function signOut() {
    const sb = await getSupabase();
    await sb.auth.signOut();
    try { window.google?.accounts?.id?.disableAutoSelect(); } catch { /* ignore */ }
}
