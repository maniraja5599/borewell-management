// DrillRig phone reminders (1d-2, 13 Dec 2026): one message a day, only when something is due.
// mode "cron" (pg_cron, every hour, x-cron-key): every phone whose hour it is (India time) and that
// had no message today gets its due items. mode "test" (signed-in user): one message to this phone now.
// The app keeps each phone's item list in drillrig.push_sub (SQL 0034); this only sends it.
// Instant alerts (22 Dec 2026, SQL 0038): mode "instant" (the database, x-cron-key) sends what waits in
// drillrig.alert_queue to the owners' phones, at once; the hourly run sends anything left over.
// mode "answer": Allow / Don't allow on the phone message, proved by a one-time key only that phone got.
import postgres from 'npm:postgres@3.4.4';
import webpush from 'npm:web-push@3.6.7';
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';
import { alertMessage, attendMessage, boresMessage, dailyMessage, joinAlerts } from './messages.js';
import { isApns, sendApns } from './apns.js';

const sql = postgres(Deno.env.get('SUPABASE_DB_URL')!, { max: 2, prepare: false });
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, 'Content-Type': 'application/json' } });

const istNow = () => new Date(Date.now() + 330 * 60000);
const ymd = (d: Date) => d.toISOString().slice(0, 10);

// pic = its own picture (public/msg), acts = buttons; an old app on the phone leaves both out (24 Dec 2026).
async function send(sub: any, msg: { title: string; body: string; url?: string; tag?: string; ask?: string; pic?: string; acts?: { a: string; t: string }[] }, instant = false, hours = instant ? 24 : 6) {
    try {
        if (isApns(sub.endpoint)) return await sendApns(sub.endpoint, msg, { hours, instant }, { key: Deno.env.get('APNS_KEY'), keyId: Deno.env.get('APNS_KEY_ID'), teamId: Deno.env.get('APNS_TEAM_ID') }); // the iPhone app
        await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
            JSON.stringify({ title: msg.title, body: msg.body, url: msg.url || '/?reminders=1', tag: msg.tag || 'drillrig-reminders', ...(msg.ask ? { ask: msg.ask } : {}), ...(msg.pic ? { pic: msg.pic } : {}), ...(msg.acts ? { acts: msg.acts } : {}) }),
            { TTL: hours * 3600, urgency: instant ? 'high' : 'normal', timeout: 10000 });
        return 'ok';
    } catch (e: any) {
        return e?.statusCode === 404 || e?.statusCode === 410 ? 'gone' : 'fail';
    }
}

const newKey = () => Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => b.toString(16).padStart(2, '0')).join('');

/** Send everything waiting in drillrig.alert_queue. Rows are taken first, so two runs never send one twice. */
async function sendInstant() {
    const rows = await sql`update drillrig.alert_queue set sent_at = now()
        where id in (select id from drillrig.alert_queue where sent_at is null and made_at > now() - interval '1 day' and (not_before is null or not_before <= now()) order by id limit 300 for update skip locked)
        returning id, company_id, kind, data, not_to, only_to`;
    if (!rows.length) return 0;
    rows.sort((a: any, b: any) => Number(a.id) - Number(b.id));
    const ids = [...new Set(rows.map((r: any) => r.data?.approval).filter(Boolean))] as string[];
    const asks = new Map<string, any>();
    if (ids.length) for (const r of await sql`select a.id, a.status, drillrig.approval_json(a) as j from drillrig.approval a where a.id = any(${ids}::uuid[])`) asks.set(String(r.id), r.j);
    const companies = [...new Set(rows.map((r: any) => String(r.company_id)))];
    const subs = await sql`select s.*, m.role from drillrig.push_sub s
        join drillrig.member m on m.company_id = s.company_id and m.user_id = s.user_id and m.status = 'active'
        where s.company_id = any(${companies}::uuid[]) and s.fails < 10`;
    let sent = 0;
    await Promise.all(subs.map(async (sub: any) => {
        const mine = rows.filter((r: any) => String(r.company_id) === String(sub.company_id) && (r.only_to
            ? String(r.only_to) === String(sub.user_id) && (r.kind !== 'today' || (sub.kinds || []).includes('today')) // each phone turns it off for itself
            : sub.role === 'owner' && String(r.not_to) !== String(sub.user_id) && (sub.kinds || []).includes(r.kind === 'staff' || r.kind === 'request' ? 'ask' : r.kind)
                && (r.kind !== 'spent' || Number(r.data?.amount) >= Number(sub.spent_from ?? 5000)))); // each phone has its own lowest amount (SQL 0074). // "My work" of staff and a customer's request (SQL 0073): the same switch as "Ask the owner"
        for (const r of joinAlerts(mine) as any[]) {
            const a = r.data?.approval ? asks.get(String(r.data.approval)) : null;
            if (r.kind === 'ask' && a?.status !== 'waiting') continue; // answered or taken back meanwhile
            const m: any = r.many || alertMessage(r.kind, r.data, a);
            if (!m) continue;
            if (r.kind === 'ask') {
                m.ask = newKey();
                await sql`insert into drillrig.answer_key (hash, approval_id, user_id) values (sha256(convert_to(${m.ask}, 'UTF8')), ${a.id}::uuid, ${sub.user_id}::uuid)`;
            }
            const res = await send(sub, m, true);
            if (res === 'ok') sent++;
            else if (res === 'gone') { await sql`delete from drillrig.push_sub where id = ${sub.id}`; break; }
            else await sql`update drillrig.push_sub set fails = fails + 1 where id = ${sub.id}`;
        }
    }));
    return sent;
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
            const m = dailyMessage(sub.items || [], sub.kinds || [], today);
            const r = await send(sub, m ? { ...m, title: `Test: ${m.title}` } : { pic: 'bell', title: 'DrillRig reminders are on', body: `Nothing due today. When something is due you get one message at ${sub.send_hour > 12 ? sub.send_hour - 12 : sub.send_hour || 12} ${sub.send_hour >= 12 ? 'PM' : 'AM'}.` });
            if (r === 'gone') await sql`delete from drillrig.push_sub where id = ${sub.id}`;
            return json({ ok: r === 'ok', error: r === 'ok' ? null : 'The phone did not take the message. Turn reminders off and on again.' });
        }

        if (body.mode === 'answer') {
            const key = String(body.key || '');
            if (!/^[0-9a-f]{48}$/.test(key) || typeof body.yes !== 'boolean') return json({ ok: false, error: 'Open DrillRig to answer.' }, 400);
            const [r] = await sql`select drillrig.decide_by_key(${key}, ${body.yes}) as j`;
            const row = r?.j?.row;
            return json({ ok: Boolean(r?.j?.ok), already: Boolean(r?.j?.already), status: row?.status || null, by: row?.by || '', answered_by: row?.answered_by || '', error: r?.j?.error || null });
        }

        if (req.headers.get('x-cron-key') !== cfg.cron_key) return json({ ok: false }, 403);
        if (body.mode === 'instant') return json({ ok: true, sent: await sendInstant() });

        // Left over from a moment when this function could not be reached, and old rows out.
        const late = await sendInstant();
        await sql`delete from drillrig.alert_queue where made_at < now() - interval '7 days'`;
        await sql`delete from drillrig.answer_key where made_at < now() - interval '4 days'`;
        const hour = istNow().getUTCHours();
        const subs = await sql`select * from drillrig.push_sub where send_hour = ${hour} and (last_sent is null or last_sent < ${today}::date) and fails < 10`;
        let sent = 0;
        for (const sub of subs) {
            const m = dailyMessage(sub.items || [], sub.kinds || [], today);
            if (!m) continue;
            const r = await send(sub, m);
            if (r === 'ok') { sent++; await sql`update drillrig.push_sub set last_sent = ${today}::date, fails = 0 where id = ${sub.id}`; }
            else if (r === 'gone') await sql`delete from drillrig.push_sub where id = ${sub.id}`;
            else await sql`update drillrig.push_sub set fails = fails + 1 where id = ${sub.id}`;
        }
        // "Mark today's attendance", at the hour each phone chose in Staff (25 Dec 2026). The day's marks are read here,
        // so a phone stays quiet when somebody else has marked them.
        let attend = 0;
        const phones = await sql`select s.id, s.endpoint, s.p256dh, s.auth, s.company_id, i.item from drillrig.push_sub s
            cross join lateral jsonb_array_elements(s.items) i(item)
            where s.fails < 10 and i.item->>'kind' = 'attendance' and i.item->>'at' = ${String(hour)}`;
        for (const p of phones) {
            const ids = (Array.isArray(p.item.ids) ? p.item.ids : []).map(String).slice(0, 100);
            if (!ids.length) continue;
            const [{ n }] = await sql`select count(*)::int as n from drillrig.record where company_id = ${p.company_id} and kind = 'attendance' and not deleted
                and id = any(${ids.map((x: string) => `att_${x}_${today}`)}) and coalesce(data->>'status', 'none') <> 'none'`;
            const m = attendMessage({ ids }, n);
            if (!m) continue;
            const r = await send(p, m);
            if (r === 'ok') attend++;
            else if (r === 'gone') await sql`delete from drillrig.push_sub where id = ${p.id}`;
            else await sql`update drillrig.push_sub set fails = fails + 1 where id = ${p.id}`;
        }
        // The day's bores (25 Dec 2026), at the hour each phone chose, and the next day's the evening before. Read here, so a
        // booking made on another phone is in it. Who sees which: as drillrig.can_see (SQL 0068), owner all, manager their rigs
        // and what they booked. Billed or cancelled bookings are left out. One question for all phones; only phones with a bore come back.
        let bores = 0;
        const tomorrow = ymd(new Date(istNow().getTime() + 86400000));
        const due = await sql`select s.id, s.endpoint, s.p256dh, s.auth, s.items, i.item->>'day' as day, b.list,
                (select count(*)::int from drillrig.rig g where g.company_id = s.company_id and g.archived_at is null) as rigs
            from drillrig.push_sub s
            join drillrig.member m on m.company_id = s.company_id and m.user_id = s.user_id and m.status = 'active' and m.role in ('owner', 'manager')
            cross join lateral jsonb_array_elements(s.items) i(item)
            cross join lateral (
                select jsonb_agg(jsonb_build_object('name', r.data->>'name', 'agent', r.data #>> '{agent,name}', 'village', r.data->>'village', 'place', r.data->>'place',
                        'job', r.data->>'job', 'feet', r.data->'feet', 'rig', g.name) order by r.data->>'createdAt', r.id) as list
                from drillrig.record r left join drillrig.rig g on g.id = r.rig_id and g.company_id = r.company_id
                where r.company_id = s.company_id and r.kind = 'booking' and not r.deleted and r.data->>'status' is distinct from 'cancelled'
                  and r.data->>'date' = case when i.item->>'day' = '1' then ${tomorrow} else ${today} end
                  and not exists (select 1 from drillrig.record h where h.company_id = r.company_id and h.kind = 'bill' and h.id = r.data->>'billId' and not h.deleted)
                  and (m.role = 'owner' or r.created_by = s.user_id or exists (select 1 from drillrig.member_rig mr where mr.company_id = r.company_id and mr.user_id = s.user_id and mr.rig_id = r.rig_id))
            ) b
            where s.fails < 10 and i.item->>'kind' = 'bores' and i.item->>'at' = ${String(hour)} and b.list is not null`;
        for (let k = 0; k < due.length; k += 20) {
            await Promise.all(due.slice(k, k + 20).map(async (p: any) => {
                const pipe = (Array.isArray(p.items) ? p.items : []).find((x: any) => x?.kind === 'stock' && x.art === 'cylinder' && (!x.on || x.on <= today) && (!x.until || x.until >= today));
                const m = boresMessage(p.list, { tomorrow: p.day === '1', many: p.rigs > 1, pipe: pipe ? [pipe.title, pipe.text].filter(Boolean).join(': ') : '' });
                if (!m) return;
                const r = await send(p, m, true, 6); // at once also when the phone sleeps; after 6 hours it is of no use
                if (r === 'ok') bores++;
                else if (r === 'gone') await sql`delete from drillrig.push_sub where id = ${p.id}`;
                else await sql`update drillrig.push_sub set fails = fails + 1 where id = ${p.id}`;
            }));
        }
        return json({ ok: true, hour, checked: subs.length, sent, late, attend, bores });
    } catch (e: any) {
        console.error('drillrig-push', e?.message || e); // the text can hold database details: log it, do not send it out
        return json({ ok: false, error: 'Something went wrong. Open DrillRig and try there.' }, 500);
    }
});
