// "Message to users" (owner, 23 Dec 2026, canvas Q5; server: supabase/drillrig/0046, 0047): a wish or a message, one line at
// the top of the app until each person closes it, and a phone message too when wanted.
const PICS = [['gift', 'Gift'], ['star', 'Star'], ['bell', 'Bell'], ['rig', 'Rig'], ['trending-up', 'Chart']];
export const WHO = [['me', 'Only me'], ['all', 'Everyone'], ['owners', 'Owners'], ['quiet', 'Not using']];
const WHO_TEXT = { me: 'A test: only you see it, in the app and on your phone', all: 'Every person in a business', owners: 'Only owners', quiet: 'People who did not open the app for 7 days' };
export const addDays = (ymd, n) => { const [y, m, d] = String(ymd).split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };
/** Where a sent message is now. (pure) */
export function stateOf(n, today) {
    if (n.stopped) return ['Stopped', ''];
    if (today > n.till) return ['Over', ''];
    return today < n.from ? ['Waiting', 'warn'] : ['Showing', 'ok'];
}
/** What is wrong with the form, or ''. The server checks the same again. (pure) */
export function problem({ title, body, from, till }, today) {
    if (String(title || '').trim().length < 2) return 'Type a title.';
    if (String(body || '').trim().length > 140) return 'The message can have up to 140 letters.';
    if (!from || !till) return 'Pick both dates.';
    if (from < today) return 'The first day is already over.';
    if (till < from) return 'The last day is before the first day.';
    return till > addDays(from, 60) ? 'It can stay for 60 days at most.' : '';
}

export function createNoticesUi({ h, body, cachedRpc, write, toast, slot3d, segmented, sureButton, rowsOf, rowItem, go, num, day, isMissing }) {
    async function notices() {
        let d;
        try { d = await cachedRpc('drillrig_admin_notices'); }
        catch (e) {
            if (!isMissing(e) && !/drillrig_admin_notices/.test(e?.message || '')) throw e;
            body.replaceChildren(h('div', { class: 'card empty' }, [h('strong', { text: 'Messages are not installed on the server yet' }),
                h('p', { class: 'note', text: 'Run supabase/drillrig/0046_notices.sql in the Supabase SQL editor, then tap Refresh.' })]));
            return;
        }
        const people = d.people || {};
        // "Only me" comes first and is picked, so a test never goes to everyone by mistake.
        const who = WHO.filter(([k]) => k !== 'me' || people.me);
        const f = { pic: 'gift', title: '', body: '', from: d.today, till: addDays(d.today, 2), who: who[0][0], phone: false };
        const look = h('div', { class: 'nt-look', id: 'ntLook' });
        const hint = h('small', { class: 'muted' }); const err = h('p', { class: 'nt-err', role: 'alert', hidden: true });
        const send = h('button', { type: 'button', class: 'btn primary nt-send', id: 'ntSend' });
        const phone = h('button', { type: 'button', class: 'sw-row', role: 'switch', 'aria-checked': 'false', id: 'ntPhone' });
        const left = h('small', { class: 'muted' });
        const draw = () => {
            const p = people[f.who] || {};
            look.replaceChildren(slot3d('', f.pic, 36), h('span', {}, [h('strong', { text: f.title.trim() || 'Title' }), h('small', { text: f.body.trim() || 'Message' })]));
            hint.textContent = WHO_TEXT[f.who];
            left.textContent = `${f.body.length} of 140 letters`;
            phone.setAttribute('aria-checked', String(f.phone));
            phone.replaceChildren(slot3d('', 'bell', 36), h('span', {}, [h('strong', { text: 'Phone message too' }), h('small', { text: `${f.who === 'me' ? (Number(p.phones) ? 'Phone alerts are on for you.' : 'First turn on Phone alerts in the app: tap the bell.') : `${num(p.phones)} of them allowed phone alerts.`} ${f.from > d.today ? 'It goes at 9 AM on the first day.' : 'It goes now.'}` })]), h('i', { class: 'sw', 'aria-hidden': 'true' }));
            send.textContent = f.who === 'me' ? 'Send only to me' : `Send to ${num(p.all)} ${Number(p.all) === 1 ? 'person' : 'people'}`;
            send.disabled = !Number(p.all);
        };
        const text = (id, key, attrs, tag = 'input') => { const i = h(tag, { id, ...attrs, oninput: () => { f[key] = i.value; err.hidden = true; draw(); } }); return i; };
        const date = (id, key) => { const i = h('input', { id, type: 'date', value: f[key], min: d.today, onchange: () => { f[key] = i.value; if (key === 'from' && f.till < f.from) { f.till = f.from; till.value = f.till; } err.hidden = true; draw(); } }); return i; };
        const from = date('ntFrom', 'from'); const till = date('ntTill', 'till');
        const pics = h('div', { class: 'nt-pics', role: 'group', 'aria-label': 'Picture' }, PICS.map(([k, label]) => h('button', { type: 'button', class: k === f.pic ? 'on' : '', 'aria-pressed': String(k === f.pic), 'aria-label': label, title: label, onclick: (e) => {
            f.pic = k; pics.querySelectorAll('button').forEach((b) => { const on = b === e.currentTarget; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }); draw();
        } }, [slot3d('', k, 34)])));
        phone.addEventListener('click', () => { f.phone = !f.phone; draw(); });
        let sure = 0;
        send.addEventListener('click', async () => {
            const bad = problem(f, d.today);
            if (bad) { err.textContent = bad; err.hidden = false; return; }
            if (Date.now() - sure > 4000) { sure = Date.now(); send.textContent = 'Sure? Tap again to send'; setTimeout(() => { if (sure && Date.now() - sure >= 4000) { sure = 0; draw(); } }, 4100); return; }
            sure = 0; send.disabled = true;
            try { const r = await write('drillrig_admin_notice_send', { p: f }); toast(f.phone && r.told ? (f.who === 'me' ? 'Sent to your phone.' : `Sent. ${num(r.told)} phones get it now.`) : (f.who === 'me' ? 'Sent. Open the app: it is on top of Home.' : 'Sent. People see it when they open the app.')); go('notices'); }
            catch (e) { err.textContent = e.message; err.hidden = false; draw(); }
        });
        const label = (t, id, kid, more) => h('div', { class: 'nt-f' }, [h('label', { for: id, text: t }), kid, more]);
        const stop = async (n) => { try { await write('drillrig_admin_notice_stop', { p_id: n.id }); toast('Stopped. It is off every phone when the app opens next.'); go('notices'); } catch (e) { toast(e.message); } };
        // Tap a sent one: its words and picture go into the form, to send again.
        const again = (n) => {
            f.title = n.title; f.body = n.body || ''; titleIn.value = f.title; bodyIn.value = f.body;
            [...pics.children][Math.max(0, PICS.findIndex(([k]) => k === n.pic))].click();
            titleIn.scrollIntoView({ block: 'center' }); toast('Copied into the form above.');
        };
        const row = (n) => {
            const [t, cls] = stateOf(n, d.today);
            return rowItem({ mono: n.pic, title: n.title, tag: h('span', { class: `chip ${cls}`, text: t }), sub: n.body || 'No message',
                meta: `${n.from === n.till ? day(n.from) : `${day(n.from)} to ${day(n.till)}`} · ${(WHO.find((w) => w[0] === n.who) || [])[1]}${n.told ? ` · ${num(n.told)} phones` : ''}`,
                side: ['Showing', 'Waiting'].includes(t) ? [h('span', { onclick: (e) => e.stopPropagation(), onkeydown: (e) => e.stopPropagation() }, [sureButton('Stop', () => stop(n))])] : [],
                onOpen: () => again(n) });
        };
        const titleIn = text('ntTitle', 'title', { type: 'text', maxlength: 50, placeholder: 'Happy Pongal!', autocomplete: 'off' });
        const bodyIn = text('ntBody', 'body', { rows: 3, maxlength: 140, placeholder: 'Good bores this year. From DrillRig' }, 'textarea');
        draw();
        body.replaceChildren(
            h('div', { class: 'card nt-form' }, [
                h('div', { class: 'nt-f' }, [h('span', { class: 'nt-l', text: 'Picture' }), pics]),
                label('Title', 'ntTitle', titleIn),
                label('Message', 'ntBody', bodyIn, left),
                h('div', { class: 'nt-2' }, [label('First day', 'ntFrom', from), label('Last day', 'ntTill', till)]),
                h('div', { class: 'nt-f' }, [h('span', { class: 'nt-l', text: 'Who sees it' }), segmented(who, f.who, (k) => { f.who = k; draw(); }, 'big'), hint]),
                phone,
                h('div', { class: 'nt-f' }, [h('span', { class: 'nt-l', text: 'How it looks' }), look]),
                err, send]),
            h('div', { class: 'card' }, [h('div', { class: 'card-head' }, [h('h2', { text: 'Sent' })]), rowsOf((d.rows || []).map(row), 'Nothing sent yet.')])
        );
    }
    return { notices };
}
