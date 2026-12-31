// Referrals of the super admin (canvas board 14B, 25 Dec 2026; server: supabase/drillrig/0021, 0058, 0065).
// On top what needs a look before the money goes (both sides opened on one phone), then who is on the way and how far,
// then the finished ones. The rules and the whole list (sort, download) are under them.
const FEW = 8;

/** Where one friend stands: [text, look]. Used by the tests. */
export function referState(x, money) {
    if (x.status === 'rejected') return ['Not counted', 'ended'];
    if (x.status === 'rewarded') return [`+${money(x.referrer_rupees, x.referrer_days)}`, 'free'];
    const need = Number(x.need_bills) || 0; const bills = Number(x.bills ?? x.referred_bills) || 0;
    if (bills < need) return [`${bills} of ${need} bills`, 'plain'];
    if (x.other_day) return ['1 more day', 'plain'];
    const days = Math.ceil((Date.parse(x.free_from || '') - Date.now()) / 864e5);
    if (days > 0) return [`${days} more day${days === 1 ? '' : 's'}`, 'plain'];
    if (Number(x.paid || 0) < Number(x.need_paid || 0)) return ['Payment pending', 'warn'];
    return x.check ? ['Check first', 'warn'] : ['Comes today', 'plain'];
}
/** Closest to the money first. */
export const referRank = (x) => { const need = Number(x.need_bills) || 0; const bills = Math.min(Number(x.bills ?? x.referred_bills) || 0, need); return (need - bills) * 1000 + Math.max(0, Math.ceil((Date.parse(x.free_from || '') - Date.now()) / 864e5) || 0); };
export const toCheck = (r) => (r?.rows || []).filter((x) => x.check && x.status === 'pending').length;

export function createReferralsUi(ui) {
    const { h, body, num, inr, when, full, ymd, cachedRpc, write, toast, go, field, chip, slot3d, rowItem, rowsOf, kv, openSheet, closeSheet, sureButton, statTile, listView, openBusiness, byTime, byNum, byText, timeTag, busted } = ui;
    const gave = (money, days) => (Number(money) ? inr(money) : Number(days) ? `${num(days)} days` : inr(0)); // days: before 24 Dec 2026
    const stateChip = (x) => { const [text, look] = referState(x, gave); return chip(look, text); };
    const d1 = (t) => (t ? new Date(t).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' }) : '');

    async function decide(x, approve) {
        try { await write('drillrig_admin_referral_decide', { p_id: x.id, p_approve: approve }); toast(approve ? 'Approved' : 'Not counted'); closeSheet(); busted(); go('referrals'); } catch (e) { toast(e.message); }
    }
    async function same(x) {
        try { const r = await write('drillrig_admin_referral_same_ok', { p_id: x.id }); toast(r.status === 'rewarded' ? 'OK. The money went.' : 'OK. The money comes when all steps are done.'); closeSheet(); busted(); go('referrals'); } catch (e) { toast(e.message); }
    }
    const checkBtns = (x) => h('div', { class: 'two-btn' }, [sureButton('Do not count', () => decide(x, false), 'btn'), h('button', { type: 'button', class: 'btn primary', text: 'It is OK', onclick: () => same(x) })]);
    const checkCard = (x) => h('div', { class: 'card rf-check' }, [
        h('button', { type: 'button', class: 'rf-check-h', onclick: () => sheet(x) }, [slot3d('td-pic', 'phone-user', 40), h('span', {}, [h('strong', { text: `${x.referrer} brought ${x.referred}` }), h('small', { text: 'Both were opened on the same phone' })])]),
        h('p', { class: 'rf-why', text: 'It can be one person with two mails, or somebody who helped a friend on their own phone. Call and ask.' }), checkBtns(x)]);

    function sheet(x) {
        const biz = (id, name) => h('button', { type: 'button', class: 'link', text: name, onclick: () => openBusiness(id) });
        const wait = x.status === 'pending';
        openSheet({ who: x.referred_id, title: x.referred, sub: `brought by ${x.referrer}`, chips: [stateChip(x)], body: [
            x.check ? checkBtns(x) : wait ? h('div', { class: 'act-row sh-acts' }, [h('button', { type: 'button', class: 'btn sm primary', text: 'Approve now', onclick: () => decide(x, true) }), sureButton('Do not count', () => decide(x, false))]) : null,
            kv([['New business', biz(x.referred_id, x.referred)], ['Brought by', biz(x.referrer_id, x.referrer)], ['When', `${when(x.at)} · ${full(x.at)}`, true],
                ['Bills that count', wait ? `${num(x.bills ?? x.referred_bills)} of ${num(x.need_bills)}` : num(x.referred_bills)], ['Days done on', wait && x.free_from ? d1(x.free_from) : null],
                ['Paid by UPI', wait && x.need_paid ? `${inr(x.paid)} of ${inr(x.need_paid)}` : null], ['Same phone', x.check ? 'Yes, check it' : x.same_ok ? 'Yes, you said OK' : null],
                ['New business got', x.status === 'rewarded' || x.friend_at ? gave(x.referee_rupees, x.referee_days) : x.status === 'rejected' ? '—' : `${gave(x.referee_rupees, x.referee_days)} after the bills and days`],
                ['Who brought them got', x.status === 'rewarded' ? gave(x.referrer_rupees, x.referrer_days) : '—'], ['Note', x.note, true]])] });
    }
    const row = (x, sub) => rowItem({ who: x.referred_id || null, name: x.referred, title: x.referred, sub, side: [stateChip(x)], onOpen: () => sheet(x) });
    function part(title, rows, draw, empty) {
        const card = h('div', { class: 'card rf-list' });
        const paint = (all) => card.replaceChildren(rowsOf((all ? rows : rows.slice(0, FEW)).map(draw), empty), !all && rows.length > FEW ? h('button', { type: 'button', class: 'btn td-more', text: `Show all ${num(rows.length)}`, onclick: () => paint(true) }) : '');
        paint(false);
        return [h('h2', { class: 'td-h', text: title }), card];
    }

    function rules(s) {
        const numIn = (v, min, max) => h('input', { type: 'number', min, max, value: v });
        const on = h('input', { type: 'checkbox', checked: !!s.referrals_on });
        const inputs = { referrer_rupees: numIn(s.referrer_rupees ?? 0, 0, 10000), referee_rupees: numIn(s.referee_rupees ?? 0, 0, 10000), min_bills: numIn(s.min_bills, 0, 1000), min_days: numIn(s.min_days ?? 0, 0, 365),
            min_paid: numIn(s.min_paid ?? 0, 0, 100000), new_business_days: numIn(s.new_business_days, 1, 365), max_rewards: numIn(s.max_rewards, 0, 1000) };
        return h('form', { class: 'card', onsubmit: async (e) => {
            e.preventDefault();
            try { await write('drillrig_admin_reward_settings', { p: { referrals_on: on.checked, ...Object.fromEntries(Object.entries(inputs).map(([k, i]) => [k, Number(i.value)])) } }); toast('Referral rules saved'); go('referrals'); } catch (ex) { toast(ex.message); }
        } }, [
            h('div', { class: 'card-head' }, [h('h2', { text: 'Referral rules' }), h('label', { class: 'check' }, [on, h('span', { text: 'Referrals on' })])]),
            h('div', { class: 'form-grid' }, [
                field('Who brings gets (₹)', inputs.referrer_rupees, 'off the rig fee, the same for every friend, for 1 rig or 10'),
                field('New business gets (₹)', inputs.referee_rupees, 'off its rig fee, after the bills and days below (0 = nothing). Friends who joined earlier keep what they were told'),
                field('Bills', inputs.min_bills, 'real bills of the new business, on 2 or more days'),
                field('Days', inputs.min_days, 'since the new business joined'),
                field('They must have paid (₹)', inputs.min_paid, 'by UPI, before the one who brought them gets the money. Coupons and balance do not count (0 = no payment needed)'),
                field('Code can be entered within', inputs.new_business_days, 'days of the new business joining'),
                field('Max friends in a year', inputs.max_rewards, 'for one business (0 = no limit)')]),
            h('div', { class: 'bar' }, [h('button', { type: 'submit', class: 'btn primary', text: 'Save rules' }), h('span', { class: 'note', text: 'Friends who joined earlier keep the rules they joined with. Each business finds its code in Menu, Refer and earn.' })])]);
    }

    async function referrals() {
        const r = await cachedRpc('drillrig_admin_referrals');
        const s = r.settings || {}; const rows = (r.rows || []).map((x) => ({ ...x, need_bills: x.need_bills ?? s.min_bills })); const top = r.top || [];
        const check = rows.filter((x) => x.check && x.status === 'pending');
        const way = rows.filter((x) => x.status === 'pending' && !x.check).sort((a, b) => referRank(a) - referRank(b));
        const done = rows.filter((x) => x.status === 'rewarded').sort((a, b) => String(b.decided_at).localeCompare(String(a.decided_at)));
        const all = h('details', { class: 'all-nums' }, [h('summary', { text: `All ${num(rows.length)}, sort and download` }), h('div', { class: 'stack' })]);
        all.addEventListener('toggle', () => {
            const box = all.lastChild; if (!all.open || box.childNodes.length) return;
            const view = listView({ key: 'referrals', filters: [['all', 'All', () => true], ['pending', 'On the way', (x) => x.status === 'pending'], ['rewarded', 'Finished', (x) => x.status === 'rewarded'], ['rejected', 'Not counted', (x) => x.status === 'rejected']],
                sorts: [['at', 'Newest', byTime((x) => x.at)], ['bills', 'Most bills', byNum((x) => x.referred_bills)], ['referrer', 'Brought by A–Z', byText((x) => x.referrer)]],
                item: (x) => rowItem({ who: x.referred_id || null, name: x.referred, title: x.referred, sub: `Brought by ${x.referrer}`, meta: `${num(x.referred_bills)} bills${x.note ? ` · ${x.note}` : ''}`, side: [stateChip(x), timeTag(x.at)], onOpen: () => sheet(x) }),
                csv: { name: 'referrals', head: ['New business', 'Brought by', 'When', 'Bills', 'Status', 'Who brought got', 'New business got'], line: (x) => [x.referred, x.referrer, ymd(x.at), x.referred_bills, referState(x, gave)[0], x.referrer_rupees, x.status === 'rewarded' || x.friend_at ? x.referee_rupees : 0] } });
            view.set(rows); box.append(h('div', { class: 'card' }, [view.el]));
        });
        const given = rows.reduce((t, x) => t + (x.status === 'rewarded' ? Number(x.referrer_rupees || 0) : 0) + (x.status === 'rewarded' || x.friend_at ? Number(x.referee_rupees || 0) : 0), 0);
        body.replaceChildren(...[
            ...(check.length ? [h('h2', { class: 'td-h', text: 'Check before the money goes' }), ...check.map(checkCard)] : []),
            ...part('On the way', way, (x) => row(x, `Brought by ${x.referrer}`), 'Nobody on the way'),
            ...(done.length ? part('Finished', done, (x) => row(x, `Brought by ${x.referrer}, ${d1(x.decided_at)}`), '') : []),
            h('div', { class: 'tiles' }, [statTile('Friends who joined', num(rows.length), null, 'gift', 'green'), statTile('Given', inr(given), 'off the rig fee, in all', 'wallet', 'violet')]),
            rules(s), rows.length ? all : null,
            top.length ? h('div', { class: 'card' }, [h('h2', { text: 'Who brings the most' }), rowsOf(top.map((t) => rowItem({ who: t.id, name: t.name, title: t.name, sub: `${num(t.count)} joined · ${num(t.rewarded)} finished`, side: [h('small', { class: 'rw-time', text: `${inr(t.rupees)} earned` })], onOpen: () => openBusiness(t.id) })))]) : null
        ].filter(Boolean));
    }
    return { referrals };
}
