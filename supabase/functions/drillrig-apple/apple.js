// Apple's two calls: the one-time code → a token, the token → taken back.
const APP = 'in.drillrig.app';
const b64url = (b) => btoa(typeof b === 'string' ? b : String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export async function clientSecret({ key, keyId, teamId }, now = Date.now()) {
    const der = Uint8Array.from(atob(key.replace(/-----[^-]+-----/g, '').replace(/\\n|\s/g, '')), (c) => c.charCodeAt(0));
    const k = await crypto.subtle.importKey('pkcs8', der, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
    const iat = Math.floor(now / 1000);
    const text = `${b64url(JSON.stringify({ alg: 'ES256', kid: keyId }))}.${b64url(JSON.stringify({ iss: teamId, iat, exp: iat + 300, aud: 'https://appleid.apple.com', sub: APP }))}`;
    return `${text}.${b64url(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, k, new TextEncoder().encode(text)))}`;
}

export async function giveBack(code, cfg, doFetch = fetch) {
    if (!code || code.length > 1000 || !cfg.key || !cfg.keyId || !cfg.teamId) return false;
    const client_secret = await clientSecret(cfg);
    const ask = (path, more) => doFetch(`https://appleid.apple.com/auth/${path}`, { method: 'POST', signal: AbortSignal.timeout(10000), headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: APP, client_secret, ...more }) });
    const res = await ask('token', { code, grant_type: 'authorization_code' });
    const t = await res.json().catch(() => ({}));
    const token = t.refresh_token || t.access_token;
    if (!res.ok || !token) { console.error('apple token', res.status, t.error || ''); return false; }
    const back = await ask('revoke', { token, token_type_hint: t.refresh_token ? 'refresh_token' : 'access_token' });
    if (!back.ok) console.error('apple revoke', back.status);
    return back.ok;
}
