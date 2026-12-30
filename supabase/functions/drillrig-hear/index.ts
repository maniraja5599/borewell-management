// DrillRig: a spoken question to Chittu → its words (30 Dec 2026). For phones whose own voice service does not work (every iPhone).
// The recording goes to Google (gemini-transcribe-1, free tier: 300 a day for the whole app) and only the words go back to the phone.
// Neither the voice nor the words are kept or logged here. Only a signed-in person of a business; 40 a day each (SQL 0089).
// Secret needed: GEMINI_API_KEY.
import postgres from 'npm:postgres@3.4.4';
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';

const sql = postgres(Deno.env.get('SUPABASE_DB_URL')!, { max: 2, prepare: false });
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-lang, x-sound', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200, headers: { ...cors, 'Content-Type': 'application/json' } });
const LANGS = ['ta', 'en', 'kn', 'hi', 'te', 'ml', 'auto']; // auto = Google finds the language by itself (no code is sent)
const SOUNDS = ['audio/mp4', 'audio/webm', 'audio/ogg'];
const MOST = 1_500_000; // 15 s is about 60 KB; an iPhone may not follow the asked quality

const base64 = (b: Uint8Array) => { let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(s); };

Deno.serve(async (req) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
    try {
        const lang = req.headers.get('x-lang') || ''; const sound = req.headers.get('x-sound') || '';
        if (req.method !== 'POST' || !LANGS.includes(lang) || !SOUNDS.includes(sound)) return json({ why: 'none' });
        if (Number(req.headers.get('content-length') || 0) > MOST) return json({ why: 'none' });
        const token = (req.headers.get('Authorization') || '').replace(/^Bearer /, '');
        const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!);
        const { data } = await sb.auth.getUser(token);
        if (!data?.user?.id) return json({ why: 'sign' });
        const voice = new Uint8Array(await req.arrayBuffer());
        if (voice.length < 200) return json({ why: 'quiet' });
        if (voice.length > MOST) return json({ why: 'none' });
        const [{ may }] = await sql`select drillrig.hear_take(${data.user.id}::uuid) as may`;
        if (may !== 'ok') return json({ why: may });
        const r = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
            method: 'POST',
            headers: { 'x-goog-api-key': (Deno.env.get('GEMINI_API_KEY') || '').trim(), 'Content-Type': 'application/json' },
            body: JSON.stringify({
                model: 'gemini-transcribe-1',
                input: [{ type: 'audio', data: base64(voice), mime_type: sound }],
                generation_config: { transcription_config: lang === 'auto' ? {} : { language_codes: [`${lang}-IN`] } }
            }),
            signal: AbortSignal.timeout(18000)
        });
        if (!r.ok) { console.log('google', r.status); return json({ why: r.status === 429 ? 'full' : 'none' }); }
        const out = await r.json();
        const text = (out?.steps || []).flatMap((s: any) => (s?.type === 'model_output' ? s.content || [] : [])).map((c: any) => c?.text || '').join(' ').replace(/\s+/g, ' ').trim().slice(0, 300);
        return json(text ? { text } : { why: 'quiet' });
    } catch (e) {
        console.log('hear', (e as Error)?.name || 'error'); // never the voice or the words
        return json({ why: 'signal' });
    }
});
