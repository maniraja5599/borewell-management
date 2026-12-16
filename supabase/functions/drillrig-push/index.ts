// DrillRig phone reminders (1d-2, 13 Dec 2026): one message a day, only when something is due.
// mode "cron" (pg_cron, every hour, x-cron-key): every phone whose hour it is (India time) and that
// had no message today gets its due items. mode "test" (signed-in user): one message to this phone now.
// The app keeps each phone's item list in drillrig.push_sub (SQL 0034); this only sends it.
import postgres from 'npm:postgres@3.4.4';
import webpush from 'npm:web-push@3.6.7';
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';

const sql = postgres(Deno.env.get('SUPABASE_DB_URL')!, { max: 2, prepare: false });
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, 'Content-Type': 'application/json' } });

type Item = { kind?: string; title?: string; text?: string; on?: string; until?: string };
const istNow = () => new Date(Date.now() + 330 * 60000);
const ymd = (d: Date) => d.toISOString().slice(0, 10);

function message(items: Item[], kinds: string[], today: string) {
    // "Phone storage full" (kind storage, 16 Dec 2026) always goes: there is no switch for it.
    const due = items.filter((x) => x && x.title && (x.kind === 'storage' || kinds.includes(String(x.kind))) && (!x.on || x.on <= today) && (!x.until || x.until >= today));
    if (!due.length) return null;
    const cut = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
    if (due.length === 1) return { title: cut(due[0].title!, 60), body: cut(due[0].text || 'Open DrillRig to see it.', 180), n: 1 };
    return { title: `${due.length} things due`, body: cut(due.map((x) => x.title).join(' · '), 180), n: due.length };
}

async function send(sub: any, msg: { title: string; body: string }) {
    try {
        await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
            JSON.stringify({ title: msg.title, body: msg.body, url: '/?reminders=1', tag: 'drillrig-reminders' }), { TTL: 6 * 3600, urgency: 'normal' });
        return 'ok';
    } catch (e: any) {
        return e?.statusCode === 404 || e?.statusCode === 410 ? 'gone' : 'fail';
    }
}

Deno.serve(async (req) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
    try {
        const [cfg] = await sql`select vapid_public, vapid_private, vapid_subject, cron_key from drillrig.push_config where id = 1`;
        if (!cfg) return json({ ok: false, error: 'not set up' }, 500);
        webpush.setVapidDetails(cfg.vapid_subject, cfg.vapid_public, cfg.vapid_private);
        const body = await req.json().catch(() => ({}));
        const today = ymd(istNow());

        if (body.mode === 'test') {
            const token = (req.headers.get('Authorization') || '').replace(/^Bearer /, '');
            const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!);
            const { data } = await sb.auth.getUser(token);
            const uid = data?.user?.id;
            if (!uid) return json({ ok: false, error: 'Sign in again.' }, 401);
            const [sub] = await sql`select * from drillrig.push_sub where endpoint = ${String(body.endpoint || '')} and user_id = ${uid}`;
            if (!sub) return json({ ok: false, error: 'Turn on phone reminders first.' }, 404);
            const m = message(sub.items || [], sub.kinds || [], today);
            const r = await send(sub, m ? { title: `Test · ${m.title}`, body: m.body } : { title: 'DrillRig reminders are on', body: `Nothing due today. When something is due you get one message at ${sub.send_hour > 12 ? sub.send_hour - 12 : sub.send_hour || 12} ${sub.send_hour >= 12 ? 'PM' : 'AM'}.` });
            if (r === 'gone') await sql`delete from drillrig.push_sub where id = ${sub.id}`;
            return json({ ok: r === 'ok', error: r === 'ok' ? null : 'The phone did not take the message. Turn reminders off and on again.' });
        }

        if (req.headers.get('x-cron-key') !== cfg.cron_key) return json({ ok: false }, 403);
        const hour = istNow().getUTCHours();
        const subs = await sql`select * from drillrig.push_sub where send_hour = ${hour} and (last_sent is null or last_sent < ${today}::date) and fails < 10`;
        let sent = 0;
        for (const sub of subs) {
            const m = message(sub.items || [], sub.kinds || [], today);
            if (!m) continue;
            const r = await send(sub, m);
            if (r === 'ok') { sent++; await sql`update drillrig.push_sub set last_sent = ${today}::date, fails = 0 where id = ${sub.id}`; }
            else if (r === 'gone') await sql`delete from drillrig.push_sub where id = ${sub.id}`;
            else await sql`update drillrig.push_sub set fails = fails + 1 where id = ${sub.id}`;
        }
        return json({ ok: true, hour, checked: subs.length, sent });
    } catch (e: any) {
        return json({ ok: false, error: String(e?.message || e) }, 500);
    }
});
