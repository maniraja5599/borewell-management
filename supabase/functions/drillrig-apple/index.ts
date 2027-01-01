// DrillRig: "Delete my account" of a person who came with Sign in with Apple (1 Jan 2027). Apple wants the app to give its permission
// back. The app asks Apple once more just before the deletion and sends the one-time code here; it is changed into a token and that
// token is taken back at once. Nothing is stored or logged. Only a signed-in person.
// Secrets: APPLE_SIGNIN_KEY (the .p8 file's text), APPLE_SIGNIN_KEY_ID, APNS_TEAM_ID (the same team as for the messages).
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';
import { giveBack } from './apple.js';

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
    try {
        const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!);
        const { data } = await sb.auth.getUser((req.headers.get('Authorization') || '').replace(/^Bearer /, ''));
        if (!data?.user?.id) return json({ ok: false }, 401);
        const { code } = await req.json().catch(() => ({}));
        const ok = await giveBack(String(code || ''), { key: Deno.env.get('APPLE_SIGNIN_KEY'), keyId: Deno.env.get('APPLE_SIGNIN_KEY_ID'), teamId: Deno.env.get('APNS_TEAM_ID') });
        return json({ ok });
    } catch (e: any) {
        console.error('drillrig-apple', e?.message || e);
        return json({ ok: false }, 500);
    }
});
