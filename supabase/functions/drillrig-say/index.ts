// DrillRig: an answer of Chittu → a human voice (owner, 30 Dec 2026). Google Cloud Text-to-Speech, Chirp 3 HD.
// The words of the answer go to Google and the sound comes back; neither is kept or logged here. Only a signed-in person of a business;
// our own stop comes before the end of Google's free part (SQL 0092). Without sound the app uses the phone's own voice.
// Secret needed: GOOGLE_TTS_KEY (a key that opens only Text-to-Speech).
import postgres from 'npm:postgres@3.4.4';
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';
import { RATE, VOICE, paced } from './pace.ts';

const sql = postgres(Deno.env.get('SUPABASE_DB_URL')!, { max: 2, prepare: false });
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200, headers: { ...cors, 'Content-Type': 'application/json' } });
const LANGS = ['ta', 'en', 'kn', 'hi', 'te', 'ml'];
const MOST = 400; // letters; an answer is about 100

Deno.serve(async (req) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
    try {
        if (req.method !== 'POST' || Number(req.headers.get('content-length') || 0) > 8000) return json({ why: 'none' });
        const ask = await req.json().catch(() => null);
        const lang = String(ask?.lang || '');
        const text = paced(String(ask?.text || ''));
        const letters = [...text].length;
        if (!LANGS.includes(lang) || !letters || letters > MOST) return json({ why: 'none' });
        const token = (req.headers.get('Authorization') || '').replace(/^Bearer /, '');
        const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!);
        const { data } = await sb.auth.getUser(token);
        if (!data?.user?.id) return json({ why: 'sign' });
        const [{ may }] = await sql`select drillrig.say_take(${data.user.id}::uuid, ${letters}::integer) as may`;
        if (may !== 'ok') return json({ why: may });
        const r = await fetch('https://texttospeech.googleapis.com/v1/text:synthesize', {
            method: 'POST',
            headers: { 'x-goog-api-key': (Deno.env.get('GOOGLE_TTS_KEY') || '').trim(), 'Content-Type': 'application/json' },
            body: JSON.stringify({ input: { text }, voice: { languageCode: `${lang}-IN`, name: `${lang}-IN-Chirp3-HD-${VOICE}` }, audioConfig: { audioEncoding: 'MP3', speakingRate: RATE } }),
            signal: AbortSignal.timeout(12000)
        });
        if (!r.ok) { console.log('google', r.status); return json({ why: r.status === 429 ? 'full' : 'none' }); }
        const sound = String((await r.json())?.audioContent || '');
        if (!sound) return json({ why: 'none' });
        const bytes = Uint8Array.from(atob(sound), (c) => c.charCodeAt(0));
        // octet-stream: supabase-js hands only this kind over as it is; the app knows that it is MP3
        return new Response(bytes, { status: 200, headers: { ...cors, 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-store' } });
    } catch (e) {
        console.log('say', (e as Error)?.name || 'error'); // never the words
        return json({ why: 'signal' });
    }
});
