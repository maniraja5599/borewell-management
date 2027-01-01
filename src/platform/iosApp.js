// The iPhone app from the App Store (1 Jan 2027): the same pages, kept inside the app, in Apple's own page view. It can do
// three things a Safari page cannot: the Share list with a file, Google's sign-in window and Sign in with Apple
// (DrillRigPlugin.swift in the iPhone project). Nothing here does anything in a browser or in the Play Store app.
export function inIosApp(win = globalThis) {
    try { return win.Capacitor?.getPlatform?.() === 'ios'; } catch { return false; }
}
const plugin = () => window.Capacitor?.Plugins?.DrillRig;
export const SITE = 'https://drillrig.in/';
/** The address to send to other people. Inside the iPhone app the page's own address opens nowhere else. */
export const webUrl = () => (inIosApp() ? SITE : location.origin + location.pathname.replace(/[^/]*$/, ''));

const base64 = (blob) => new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1] || '');
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
});
/** The iPhone's Share list (WhatsApp, Save to Files, Print ...). Closed without choosing = AbortError, like navigator.share. */
async function share({ files, text = '', url = '', title = '' } = {}) {
    const file = files?.[0];
    const res = await plugin().share(file ? { name: file.name || 'DrillRig', data: await base64(file) } : { text: [text, url].filter(Boolean).join('\n') || title });
    if (!res?.done) throw new DOMException('Closed', 'AbortError');
}
const closedIsFine = (e) => { if (e?.name !== 'AbortError') console.error(e); };

/** One place for the whole app: navigator.share and every "download" link go to the iPhone's Share list. */
export function initIosApp() {
    if (!inIosApp() || !plugin()) return;
    document.documentElement.classList.add('ios-app');
    const put = (k, value) => { try { Object.defineProperty(navigator, k, { value, configurable: true, writable: true }); } catch { /* keep Apple's own */ } };
    put('share', share);
    put('canShare', (d) => !d?.files || d.files.length === 1);
    const click = HTMLAnchorElement.prototype.click;
    const save = async (a) => share({ files: [new File([await (await fetch(a.href)).blob()], a.download || 'DrillRig')] }).catch(closedIsFine);
    const isFile = (a) => a?.hasAttribute('download') && /^(blob:|data:)/.test(a.href);
    HTMLAnchorElement.prototype.click = function () { if (isFile(this)) save(this); else click.call(this); };
    document.addEventListener('click', (e) => { const a = e.target?.closest?.('a[download]'); if (isFile(a)) { e.preventDefault(); save(a); } }, true);
}

/** { token, nonce } | { closed: true } */
export const googleToken = (clientId) => plugin().google({ clientId });
export const appleToken = () => plugin().apple();
/** A piece of a language file for Chittu's microphone (voiceStore.js), from drillrig.in/voice/ only. */
export async function voiceBytes(name, from, to) {
    const s = atob((await plugin().voicePart({ name, from, to })).data);
    const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
    if (b.length !== to - from + 1) throw new Error('voice file came short');
    return b;
}
/** One short buzz under the finger (Look of the app). */
export const tapBuzz = () => plugin()?.buzz?.();
/** App lock: { on, kind: 'Face ID' | 'Touch ID' | 'Passcode' } */
export const lockState = () => plugin().lockState();
export const lockSet = (on) => plugin().lockSet({ on });
