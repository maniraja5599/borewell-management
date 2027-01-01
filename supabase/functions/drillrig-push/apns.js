// Messages to the iPhone app from the App Store (1 Jan 2027): straight to Apple. Browsers on an iPhone keep the web's way
// (web.push.apple.com). Needs three secrets: APNS_KEY (the .p8 file's text), APNS_KEY_ID, APNS_TEAM_ID.
const TOPIC = 'in.drillrig.app';
export const isApns = (endpoint) => /^https:\/\/api(\.sandbox)?\.push\.apple\.com\/3\/device\/[0-9a-f]{40,200}$/.test(String(endpoint || ''));

const b64url = (b) => btoa(typeof b === 'string' ? b : String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
let kept = null; // Apple wants the same token again for 20 to 60 minutes, not a new one for every message
export async function apnsToken({ key, keyId, teamId }, now = Date.now()) {
    if (kept && kept.keyId === keyId && now - kept.at < 40 * 60000) return kept.jwt;
    const der = Uint8Array.from(atob(key.replace(/-----[^-]+-----/g, '').replace(/\\n|\s/g, '')), (c) => c.charCodeAt(0));
    const k = await crypto.subtle.importKey('pkcs8', der, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
    const text = `${b64url(JSON.stringify({ alg: 'ES256', kid: keyId }))}.${b64url(JSON.stringify({ iss: teamId, iat: Math.floor(now / 1000) }))}`;
    const jwt = `${text}.${b64url(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, k, new TextEncoder().encode(text)))}`;
    kept = { jwt, keyId, at: now };
    return jwt;
}

/** The message in Apple's form. url / tag / ask are read by the app (PhoneMessages in DrillRigPlugin.swift). */
export function apnsBody(msg) {
    const tag = msg.tag || 'drillrig-reminders';
    return {
        aps: { alert: { title: msg.title, body: msg.body }, sound: 'default', 'thread-id': tag, ...(msg.ask ? { category: 'ask' } : {}) },
        url: msg.url || './?reminders=1', tag, ...(msg.ask ? { ask: msg.ask } : {})
    };
}

/** 'ok' | 'gone' (this address is dead: forget it) | 'fail' */
export async function sendApns(endpoint, msg, { hours = 6, instant = false } = {}, cfg = {}, doFetch = fetch) {
    if (!cfg.key || !cfg.keyId || !cfg.teamId) return 'fail';
    const tag = msg.tag || 'drillrig-reminders';
    const res = await doFetch(endpoint, {
        method: 'POST', signal: AbortSignal.timeout(10000), body: JSON.stringify(apnsBody(msg)),
        headers: {
            authorization: `bearer ${await apnsToken(cfg)}`, 'apns-topic': TOPIC, 'apns-push-type': 'alert', 'apns-priority': instant ? '10' : '5',
            'apns-expiration': String(Math.floor(Date.now() / 1000) + hours * 3600), 'apns-collapse-id': tag.slice(0, 60)
        }
    });
    if (res.status === 200) { await res.body?.cancel?.(); return 'ok'; }
    const why = (await res.json().catch(() => ({}))).reason || '';
    if (res.status === 410 || ['BadDeviceToken', 'DeviceTokenNotForTopic', 'Unregistered', 'ExpiredToken'].includes(why)) return 'gone';
    if (why === 'ExpiredProviderToken' || why === 'InvalidProviderToken') kept = null;
    console.error('apns', res.status, why);
    return 'fail';
}
