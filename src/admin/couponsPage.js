// Coupons (owner, 23 Dec 2026, canvas "A: tap and done"; server: supabase/drillrig/0021, 0025): a clean list, and one form
// where everything common is a tap. The ticket shows the coupon in words before it is made. Rare rules are in "More rules".
const DAY = 864e5;
const MAX = { days: 3650, percent: 100, flat: 1000000 };
const AMOUNTS = { days: [15, 30, 60], percent: [5, 10, 20], flat: [500, 1000, 2000] };
const FIRST = { days: 30, percent: 10, flat: 500 };
const FREE_TILL = '2027-03-31'; // the free time of every rig ends here: an often used last day
const n = (v) => Number(v || 0).toLocaleString('en-IN');
const rupees = (v) => `₹${n(Math.round(Number(v) || 0))}`;
const clean = (v) => String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

const main = (c) => (c.kind === 'days' ? `${n(c.value)} free days` : c.kind === 'percent' ? `${Number(c.value)}% off` : `${rupees(c.value)} off`);
const extra = (c) => (c.kind !== 'days' && Number(c.bonus_days) > 0 ? ` + ${n(c.bonus_days)} free days` : '');
/** "30 free days", "10% off + 15 free days". (pure) */
export const offerText = (c) => main(c) + extra(c);
/** [look, word]: where a coupon is now. (pure) */
export function couponState(c, now = Date.now()) {
    if (!c.active) return ['archived', 'Off'];
    if (c.ends_at && Date.parse(c.ends_at) < now) return ['ended', 'Expired'];
    if (c.starts_at && Date.parse(c.starts_at) > now) return ['paid', 'Scheduled'];
    if (c.max_uses && Number(c.uses) >= Number(c.max_uses)) return ['ended', 'Used up'];
    return ['free', 'Live'];
}
/** Who, how often and until when, in one line. brief: the list leaves out "once each". (pure) */
export function ruleWords(c, day, { brief = false, now = Date.now() } = {}) {
    const one = !!c.for_company;
    const per = Number(c.per_business) || 1;
    const over = c.ends_at && Date.parse(c.ends_at) < now;
    return [one ? `Only ${c.for_company_name || 'one business'}` : c.new_only_days ? `New businesses (${n(c.new_only_days)} days)` : 'Everyone',
        per > 1 ? `${n(per)} times${one ? '' : ' each'}` : brief ? '' : one ? 'once' : 'once each',
        Number(c.min_rigs) > 1 ? `${n(c.min_rigs)} rigs or more` : '',
        !brief && !one && c.max_uses ? `first ${n(c.max_uses)}` : '',
        c.starts_at && Date.parse(c.starts_at) > now ? `from ${day(c.starts_at)}` : '',
        c.ends_at ? `${over ? 'ended' : 'till'} ${day(c.ends_at)}` : ''].filter(Boolean).join(', ');
}
/** A code that says what it gives (FREE30, OFF10, RS500, ANAND10) and is not used yet. (pure) */
export function suggestCode({ kind, value, name }, taken = []) {
    const word = clean(String(name || '').trim().split(/\s+/)[0]).slice(0, 10);
    const base = (word.length > 1 ? word : { days: 'FREE', percent: 'OFF', flat: 'RS' }[kind]) + (Number(value) || '');
    const used = new Set(taken.map(clean));
    if (!used.has(base) && base.length > 2) return base;
    for (const l of 'BCDEFGHJKLMNPQRSTUVWXYZ') if (!used.has(base + l) && base.length > 1) return base + l;
    return '';
}
/** What is wrong with the form, or ''. The server checks the code again. (pure) */
export function couponProblem(f, today) {
    const whole = (v, hi) => Number.isInteger(Number(v)) && Number(v) >= 1 && Number(v) <= hi;
    if (!whole(f.value, MAX[f.kind])) return f.kind === 'percent' ? 'Type a number from 1 to 100 for % off.' : f.kind === 'days' ? 'Type how many free days, 1 to 3650.' : 'Type how many rupees off.';
    if (f.kind !== 'days' && f.bonus && !whole(f.bonus, 3650)) return 'Extra free days can be 1 to 3650.';
    if (f.who === 'one' && !f.biz) return 'Pick the business this coupon is for.';
    if (!f.ends) return 'Pick the last day.';
    if (f.ends < today) return 'The last day is already over.';
    if (f.starts && f.starts > f.ends) return 'It starts after the last day. Change one of the two dates.';
    if (clean(f.code).length < 3) return 'The code needs 3 to 20 letters or numbers.';
    if (!whole(f.per, 100)) return 'Times for each business can be 1 to 100.';
    if (!whole(f.rigs, 100)) return 'Minimum rigs can be 1 to 100.';
    if (f.who === 'all' && f.newOnly && !whole(f.newOnly, 3650)) return 'New businesses: type 1 to 3650 days.';
    return '';
}

export function createCouponsUi({ h, body, page, num, day, when, full, ymd, endOfDayIst, cachedRpc, write, toast, slot3d, chip, avatar, rowItem, rowsOf, openSheet, closeSheet, sheetSection, kv, sureButton, openBusiness, saveCsv, inr, view, rememberView, businessPicker, isOn }) {
    const pill = (text, on, onclick) => h('button', { type: 'button', class: `cpn-pill${on ? ' on' : ''}`, 'aria-pressed': String(!!on), text, onclick });

    /* ---------- the form ---------- */
    function openForm(c, rows) {
        if (!history.state?.coupon) history.pushState({ coupon: true }, '', location.href); // phone Back = the list
        const close = () => { if (history.state?.coupon) history.back(); else coupons(); };
        const today = ymd(new Date().toISOString());
        const later = (d) => ymd(new Date(Date.now() + d * DAY).toISOString());
        const taken = rows.filter((x) => x.id !== c?.id).map((x) => x.code);
        const f = { kind: c?.kind || 'days', value: 0, bonus: c?.bonus_days || '', who: c?.for_company ? 'one' : 'all', biz: c?.for_company ? { id: c.for_company, name: c.for_company_name } : null,
            ends: c?.ends_at ? ymd(c.ends_at) : later(30), starts: ymd(c?.starts_at), code: c?.code || '', per: c?.per_business || 1, max: c?.max_uses || '', newOnly: c?.new_only_days || '',
            rigs: c?.min_rigs || 1, note: c?.note || '', active: c ? c.active !== false : true };
        const amount = { ...FIRST, ...(c ? { [c.kind]: Number(c.value) } : {}) };
        const typed = { days: false, percent: false, flat: false, bonus: false, ends: false }; // "Other" / "Pick a date" is open
        for (const k of Object.keys(amount)) typed[k] = !AMOUNTS[k].includes(amount[k]);
        typed.bonus = !!f.bonus && ![15, 30].includes(Number(f.bonus));
        const endPicks = [['30 days', later(30)], ['90 days', later(90)], ...(today < FREE_TILL ? [['31 Mar 2027', FREE_TILL]] : [])];
        typed.ends = !endPicks.some(([, d]) => d === f.ends);
        let ownCode = !!c; // the code follows the offer until you type one yourself

        const err = h('p', { class: 'cpn-err', role: 'alert', hidden: true });
        const box = (attrs, oninput) => { const i = h('input', { type: 'text', autocomplete: 'off', ...attrs }); i.addEventListener('input', () => { oninput(i); paint(); }); return i; };
        const digits = (attrs, set) => box({ inputmode: 'numeric', maxlength: 7, ...attrs }, (i) => { i.value = i.value.replace(/\D/g, ''); set(i.value); });
        const unit = (input, before, after) => h('div', { class: 'cpn-num' }, [before, input, after]);
        const word = (text) => h('span', { text });

        // What it gives
        const tiles = (label, list, get, set) => {
            const el = h('div', { class: `cpn-tiles is-${list.length}`, role: 'group', 'aria-label': label }, list.map(([k, icon, t, sub]) => h('button', { type: 'button', class: 'cpn-tile', 'data-k': k, onclick: () => { set(k); paint(); } },
                [slot3d('', icon, 34), h('strong', { text: t }), h('small', { text: sub })])));
            return { el, paint: () => el.querySelectorAll('button').forEach((b) => { const on = b.dataset.k === get(); b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }) };
        };
        const kindTiles = tiles('What does it give?', [['days', 'gift', 'Free days', 'every rig'], ['percent', 'percent', '% off', 'next renewal'], ['flat', 'indian-rupee', '₹ off', 'next renewal']], () => f.kind, (k) => { f.kind = k; });
        const amtPills = h('div', { class: 'cpn-pills', role: 'group', 'aria-label': 'How much' });
        const amtIn = digits({ 'aria-label': 'Amount', value: String(amount[f.kind] || '') }, (v) => { amount[f.kind] = Number(v); });
        const pre = word('₹'); const suf = word('days');
        const amtBox = unit(amtIn, pre, suf);
        const bonusPills = h('div', { class: 'cpn-pills', role: 'group', 'aria-label': 'Free days too' });
        const bonusIn = digits({ 'aria-label': 'Extra free days', value: String(f.bonus) }, (v) => { f.bonus = Number(v) || ''; });
        const bonusBox = unit(bonusIn, null, word('days'));
        const bonusSec = h('div', { class: 'cpn-sec' }, [h('h2', { text: 'Free days too?' }), bonusPills, bonusBox]);

        // Who and until when
        const whoTiles = tiles('Who can use it?', [['all', 'users', 'Everyone', 'all businesses'], ['one', 'landmark', 'One business', 'you pick it']], () => f.who, (k) => { f.who = k; });
        const picker = businessPicker(f.biz?.id, f.biz?.name, (b) => { f.biz = b; paint(); });
        const endPills = h('div', { class: 'cpn-pills', role: 'group', 'aria-label': 'Last day' });
        const endIn = h('input', { type: 'date', class: 'cpn-date', 'aria-label': 'Last day', value: f.ends, min: today, onchange: () => { f.ends = endIn.value; paint(); } });

        // Code
        const code = box({ class: 'cpn-code', 'aria-label': 'Coupon code', maxlength: 20, autocapitalize: 'characters', spellcheck: 'false', placeholder: 'FREE30', value: f.code }, (i) => {
            const at = clean(i.value.slice(0, i.selectionStart)).length; i.value = clean(i.value); i.setSelectionRange(at, at); f.code = i.value; ownCode = true;
        });
        const makeOne = h('button', { type: 'button', class: 'cpn-make', text: 'Make one', onclick: () => {
            f.code = `DRILL${Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => '23456789ABCDEFGHJKMNPQRSTUVWXYZ'[b % 31]).join('')}`; ownCode = true; code.value = f.code; paint();
        } });

        // More rules
        const row = (label, input) => h('label', { class: 'cpn-row' }, [h('span', { text: label }), input]);
        const maxRow = row('How many can use it', digits({ value: String(f.max), placeholder: 'No limit', 'aria-label': 'Total uses' }, (v) => { f.max = v; }));
        const newRow = row('Only new businesses, days old', digits({ value: String(f.newOnly), placeholder: 'No', 'aria-label': 'New businesses only' }, (v) => { f.newOnly = v; }));
        const starts = h('input', { type: 'date', 'aria-label': 'Starts', value: f.starts, onchange: () => { f.starts = starts.value; paint(); } });
        const rules = h('div', { class: 'cpn-rules', id: 'cpnRules', hidden: true }, [
            row('Times for each business', digits({ value: String(f.per), 'aria-label': 'Times per business' }, (v) => { f.per = v; })), maxRow, newRow,
            row('Minimum rigs', digits({ value: String(f.rigs), 'aria-label': 'Minimum rigs' }, (v) => { f.rigs = v; })),
            row('Starts on', starts),
            row('Note, only you see it', box({ value: f.note, maxlength: 200, placeholder: 'None', 'aria-label': 'Note' }, (i) => { f.note = i.value; }))]);
        const rulesNow = h('strong');
        const more = h('button', { type: 'button', class: 'cpn-more', 'aria-expanded': 'false', 'aria-controls': 'cpnRules', onclick: () => {
            rules.hidden = !rules.hidden; more.setAttribute('aria-expanded', String(!rules.hidden));
        } }, [h('span', { text: 'More rules' }), rulesNow, h('i', { 'aria-hidden': 'true' })]);
        const live = h('input', { type: 'checkbox', checked: f.active, onchange: () => { f.active = live.checked; } });

        const ticket = h('div', { class: 'cpn-ticket', role: 'status' });
        const save = h('button', { type: 'submit', class: 'btn primary', text: c ? 'Save changes' : 'Create coupon' });
        const asCoupon = () => ({ kind: f.kind, value: amount[f.kind], bonus_days: f.kind === 'days' ? null : Number(f.bonus) || null,
            for_company: f.who === 'one' ? f.biz?.id || 'none' : null, for_company_name: f.biz?.name || '(pick a business)', per_business: Number(f.per) || 1,
            max_uses: f.who === 'all' ? Number(f.max) || null : null, new_only_days: f.who === 'all' ? Number(f.newOnly) || null : null, min_rigs: Number(f.rigs) || 1,
            starts_at: f.starts ? `${f.starts}T00:00:00+05:30` : null, ends_at: endOfDayIst(f.ends) });

        function paint() {
            err.hidden = true;
            kindTiles.paint(); whoTiles.paint();
            const k = f.kind; const v = amount[k];
            const say = (x) => (k === 'days' ? `${x} days` : k === 'percent' ? `${x}%` : rupees(x));
            amtPills.replaceChildren(...AMOUNTS[k].map((x) => pill(say(x), !typed[k] && v === x, () => { typed[k] = false; amount[k] = x; paint(); })),
                pill('Other', typed[k], () => { typed[k] = true; paint(); amtIn.focus(); amtIn.select(); }));
            amtBox.hidden = !typed[k];
            if (document.activeElement !== amtIn) amtIn.value = String(v || '');
            pre.hidden = k !== 'flat'; suf.hidden = k === 'flat'; suf.textContent = k === 'days' ? 'days' : '%';
            bonusSec.hidden = k === 'days';
            bonusPills.replaceChildren(pill('No', !typed.bonus && !f.bonus, () => { typed.bonus = false; f.bonus = ''; paint(); }),
                ...[15, 30].map((x) => pill(`${x} days`, !typed.bonus && Number(f.bonus) === x, () => { typed.bonus = false; f.bonus = x; paint(); })),
                pill('Other', typed.bonus, () => { typed.bonus = true; paint(); bonusIn.focus(); bonusIn.select(); }));
            bonusBox.hidden = !typed.bonus;
            if (document.activeElement !== bonusIn) bonusIn.value = String(f.bonus);
            picker.el.hidden = f.who !== 'one';
            endPills.replaceChildren(...endPicks.map(([t, d]) => pill(t, !typed.ends && f.ends === d, () => { typed.ends = false; f.ends = d; endIn.value = d; paint(); })),
                pill('Pick a date', typed.ends, () => { typed.ends = true; paint(); endIn.focus(); try { endIn.showPicker(); } catch { /* old browser: the box is there */ } }));
            endIn.hidden = !typed.ends;
            maxRow.hidden = newRow.hidden = f.who === 'one';
            if (!ownCode) { f.code = suggestCode({ kind: k, value: v, name: f.who === 'one' ? f.biz?.name : '' }, taken); code.value = f.code; }
            const x = asCoupon();
            rulesNow.textContent = [x.per_business > 1 ? `${n(x.per_business)} times each` : f.who === 'one' ? 'Once' : 'Once each', f.who === 'one' ? '' : x.max_uses ? `first ${n(x.max_uses)}` : 'no limit',
                x.new_only_days ? 'new only' : '', x.min_rigs > 1 ? `${n(x.min_rigs)}+ rigs` : ''].filter(Boolean).join(', ');
            ticket.replaceChildren(slot3d('', 'percent', 44), h('div', {}, [h('strong', { class: 'cpn-tcode', text: f.code || 'CODE' }),
                h('b', { text: k === 'days' ? `${main(x)} for every rig` : `${main(x)} the next renewal${extra(x)}` }), h('span', { text: ruleWords(x, day) })]));
        }
        paint();

        const form = h('form', { class: `cpn-form${c ? ' is-edit' : ''}`, novalidate: true,
            // Enter on the phone keyboard only closes the keyboard; a coupon is made by its button.
            onkeydown: (e) => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); e.target.blur(); } },
            onsubmit: async (e) => {
                e.preventDefault();
                const bad = couponProblem({ ...f, value: amount[f.kind] }, c && f.ends === ymd(c.ends_at) ? f.ends : today);
                const fail = (t) => { err.textContent = t; err.hidden = false; err.scrollIntoView({ block: 'nearest' }); };
                if (bad) { if (/Times for|Minimum|New businesses:|starts after/.test(bad)) { rules.hidden = false; more.setAttribute('aria-expanded', 'true'); } return fail(bad); }
                save.disabled = true;
                try {
                    const { for_company_name: _name, ...p } = asCoupon();
                    const saved = await write('drillrig_admin_save_coupon', { p: { id: c?.id || null, ...p, code: f.code, active: f.active, note: f.note } });
                    toast(`${c ? 'Saved' : 'Created'} ${saved.code}`);
                    close();
                } catch (ex) { fail(/bonus_days|for_company/.test(ex.message) ? 'Run supabase/drillrig/0025_coupon_for_one_business_and_bonus_days.sql first.' : ex.message); } finally { save.disabled = false; }
            } }, [
            h('div', { class: 'cpn-main' }, [
                h('div', { class: 'cpn-head' }, [slot3d('', 'percent', 36), h('h1', { text: c ? `Edit ${c.code}` : 'New coupon' }), h('button', { type: 'button', class: 'btn', text: 'Close', onclick: close })]),
                h('div', { class: 'cpn-sec' }, [h('h2', { text: 'What does it give?' }), kindTiles.el, amtPills, amtBox]), bonusSec,
                h('div', { class: 'cpn-two' }, [
                    h('div', { class: 'cpn-sec' }, [h('h2', { text: 'Who can use it?' }), whoTiles.el, picker.el]),
                    h('div', { class: 'cpn-sec' }, [h('h2', { text: 'Last day' }), endPills, endIn])])]),
            h('div', { class: 'cpn-side' }, [
                h('div', { class: 'cpn-sec' }, [h('h2', { text: 'Code' }), h('div', { class: 'cpn-codebox' }, [code, makeOne])]),
                h('div', { class: 'cpn-card' }, [more, rules]),
                h('label', { class: 'cpn-live' }, [live, h('span', { text: 'People can use it now' })]),
                ticket, err,
                h('div', { class: 'cpn-go' }, [h('button', { type: 'button', class: 'btn', text: 'Cancel', onclick: close }), save])])
        ]);
        page.classList.add('no-head');
        body.replaceChildren(form);
        page.scrollTop = 0; window.scrollTo(0, 0);
    }

    /* ---------- one coupon ---------- */
    function couponSheet(c, rows) {
        const [st, label] = couponState(c);
        const share = `Use code ${c.code} in DrillRig (Menu → My plan → Coupon code) to get ${offerText(c)}. https://drillrig.in`;
        const done = (t) => { toast(t); closeSheet(); coupons(); };
        const toggle = async () => { try { await write('drillrig_admin_save_coupon', { p: { ...c, active: !c.active } }); done(`${c.code} ${c.active ? 'off' : 'on'}`); } catch (e) { toast(e.message); } };
        const remove = async () => { try { const r = await write('drillrig_admin_delete_coupon', { p_id: c.id }); done(r.deleted ? `Deleted ${c.code}` : `${c.code} switched off`); } catch (e) { toast(e.message); } };
        const usesBox = h('div', {}, h('div', { class: 'muted', text: 'Loading…' }));
        openSheet({
            title: c.code, mono: 'percent', sub: offerText(c),
            chips: [chip(st, label), Number(c.open_offers) ? h('span', { class: 'chip paid', text: `${c.open_offers} to give` }) : null],
            body: [
                h('div', { class: 'act-row sh-acts' }, [
                    h('button', { type: 'button', class: 'btn sm', text: 'Copy code', onclick: () => navigator.clipboard?.writeText(c.code).then(() => toast(`Copied ${c.code}`)) }),
                    h('a', { class: 'btn sm wa-btn', href: `https://wa.me/?text=${encodeURIComponent(share)}`, target: '_blank', rel: 'noopener', text: 'Share on WhatsApp' }),
                    h('button', { type: 'button', class: 'btn sm primary', text: 'Edit', onclick: () => { closeSheet(); openForm(c, rows); } }),
                    h('button', { type: 'button', class: 'btn sm', text: c.active ? 'Turn off' : 'Turn on', onclick: toggle }),
                    sureButton(Number(c.uses) ? 'Off for good' : 'Delete', remove)]),
                kv([['Gives', offerText(c)], ['Used', `${num(c.uses)}${c.max_uses ? ` of ${num(c.max_uses)}` : ' (no limit)'}`],
                    ['For', c.for_company ? `Only ${c.for_company_name || 'one business'}` : 'Everyone'],
                    ['Per business', `${num(c.per_business)}×`], ['New businesses only', c.new_only_days ? `joined in the last ${num(c.new_only_days)} days` : 'No, everyone'],
                    ['Minimum rigs', num(c.min_rigs)], ['Starts', c.starts_at ? day(c.starts_at) : 'At once'], ['Ends', c.ends_at ? day(c.ends_at) : 'Never'],
                    ['Free days given', Number(c.days_given) ? num(c.days_given) : null], ['Last used', c.last_used ? `${when(c.last_used)} · ${full(c.last_used)}` : null],
                    ['Made', day(c.created_at)], ['Note', c.note, true]]),
                sheetSection('Who used it', usesBox)
            ]
        });
        showUses(c, usesBox).catch((e) => usesBox.replaceChildren(h('div', { class: 'empty', text: e.message })));
    }
    async function showUses(c, box) {
        const uses = await cachedRpc('drillrig_admin_coupon_uses', { p_id: c.id });
        const given = async (u) => {
            try { await write('drillrig_admin_settle_offer', { p_use: u.id, p_given: !u.settled_at }); toast('Saved'); await showUses(c, box); coupons(); } catch (e) { toast(e.message); }
        };
        box.replaceChildren(rowsOf(uses.map((u) => h('div', { class: 'rw static' }, [
            avatar(u.company, u.company_id),
            h('div', { class: 'rw-main' }, [h('button', { type: 'button', class: 'link', text: u.company, onclick: () => openBusiness(u.company_id) }),
                h('small', { text: `${u.by || '—'} · ${when(u.at)}` }),
                h('small', { class: 'rw-meta', text: u.discount_kind ? (u.discount_kind === 'percent' ? `${Number(u.discount_value)}% off` : `${inr(u.discount_value)} off`) : `${num(u.days)} free days` }),
                u.payment ? h('small', { class: 'rw-meta', text: `${inr(u.payment.off || 0)} came off payment DR-${String(u.payment.id).padStart(5, '0')}${u.payment.status === 'pending' ? ', to check' : ''}` }) : null]),
            h('div', { class: 'rw-side' }, u.discount_kind && !u.payment ? h('button', { type: 'button', class: `btn sm${u.settled_at ? '' : ' primary'}`, text: u.settled_at ? `Given ${day(u.settled_at)} · undo` : 'Mark given', onclick: () => given(u) }) : null)
        ])), 'Nobody has used it yet'));
    }

    /* ---------- the list ---------- */
    const LISTS = [['all', 'All', () => true], ['live', 'Live', (c) => couponState(c)[1] === 'Live'], ['later', 'Scheduled', (c) => couponState(c)[1] === 'Scheduled'],
        ['give', 'To give', (c) => Number(c.open_offers) > 0], ['off', 'Off', (c) => !['Live', 'Scheduled'].includes(couponState(c)[1])]];
    const SORTS = [['created', 'Newest', (a, b) => Date.parse(b.created_at || 0) - Date.parse(a.created_at || 0)], ['uses', 'Most used', (a, b) => Number(b.uses || 0) - Number(a.uses || 0)],
        ['code', 'Code A to Z', (a, b) => String(a.code).localeCompare(String(b.code), 'en')]];
    async function coupons() {
        const rows = await cachedRpc('drillrig_admin_coupons');
        if (!isOn()) return; // another page was opened while this one was loading
        const st = { filter: 'all', sort: 'created', ...(view.coupons || {}) };
        const list = h('div', { class: 'cpn-list' });
        const pills = h('div', { class: 'cpn-pills', role: 'group', 'aria-label': 'Filter' });
        const sortNow = h('span', { class: 'cpn-sortnow' });
        const sort = h('select', { 'aria-label': 'Sort by', onchange: () => { st.sort = sort.value; draw(); } }, SORTS.map(([id, t]) => h('option', { value: id, text: t })));
        const sortBtn = h('span', { class: 'btn cpn-sort' }, [h('span', { text: 'Sort' }), h('span', { class: 'wide' }), sort]);
        let shown = [];
        const csv = h('button', { type: 'button', class: 'btn', text: 'Download', onclick: () => saveCsv('coupons', ['Code', 'Gives', 'For', 'Kind', 'Value', 'Used', 'Max uses', 'Per business', 'New only days', 'Min rigs', 'Starts', 'Ends', 'Status', 'Note'],
            shown.map((c) => [c.code, offerText(c), c.for_company ? c.for_company_name : 'Everyone', c.kind, c.value, c.uses, c.max_uses, c.per_business, c.new_only_days, c.min_rigs, ymd(c.starts_at), ymd(c.ends_at), couponState(c)[1], c.note])) });
        function draw() {
            const counted = LISTS.map(([id, t, is]) => [id, t, is, rows.filter(is).length]).filter(([id, , , k]) => k || ['all', 'live', 'off'].includes(id));
            const now = counted.find(([id]) => id === st.filter) || counted[0];
            const by = SORTS.find(([id]) => id === st.sort) || SORTS[0];
            rememberView('coupons', { filter: now[0], sort: by[0] });
            pills.replaceChildren(...counted.map(([id, t, , k]) => pill(`${t} ${num(k)}`, id === now[0], () => { st.filter = id; draw(); })));
            sort.value = by[0]; sortNow.textContent = by[0] === 'created' ? 'Newest first' : by[1]; sortBtn.querySelector('.wide').textContent = `: ${by[1]}`;
            shown = rows.filter(now[2]).sort(by[2]);
            list.replaceChildren(...(shown.length ? shown.map((c) => {
                const [look, word] = couponState(c);
                return rowItem({ mono: 'percent', title: c.code, sub: offerText(c), meta: ruleWords(c, day, { brief: true }), onOpen: () => couponSheet(c, rows),
                    side: [chip(look, word), Number(c.open_offers) ? h('span', { class: 'chip paid', text: `${num(c.open_offers)} to give` }) : null,
                        h('small', { class: 'rw-time', text: `${num(c.uses)}${c.max_uses ? ` of ${num(c.max_uses)}` : ''} used` })] });
            }) : [h('div', { class: 'empty', text: rows.length ? 'None here' : 'No coupons yet. Tap New coupon to make the first one.' })]));
        }
        draw();
        page.classList.remove('no-head');
        page.querySelector('.pg-new')?.remove();
        page.querySelector('.pg-head h1').after(h('button', { type: 'button', class: 'btn primary pg-new', text: 'New coupon', onclick: () => openForm(null, rows) }));
        body.replaceChildren(h('div', { class: 'cpn-top' }, [pills, h('div', { class: 'cpn-tools' }, [sortNow, sortBtn, csv])]), list);
    }
    return { coupons };
}
