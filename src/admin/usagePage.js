// Home and Usage of the super admin (server: supabase/drillrig/0040_usage.sql): who came today, who uses
// DrillRig the longest, who stopped. The numbers come from one call (drillrig_admin_usage); this file only shows them.
const DAY = 864e5;

/* ---------- pure: used by the tests ---------- */
/** 48 min · 1 h 05 m · nothing below a minute */
export const minText = (m) => { const n = Math.round(Number(m) || 0); return n < 1 ? '' : n < 60 ? `${n} min` : `${Math.floor(n / 60)} h ${String(n % 60).padStart(2, '0')} m`; };
const bills = (n) => (n ? `${n} bill${n === 1 ? '' : 's'}` : 'no bill');
const indiaDay = (t) => new Date(Date.parse(t) + 5.5 * 3600e3).toISOString().slice(0, 10);
export const isNew = (p, today) => indiaDay(p.created_at) === today;
export function todayOf(d) {
    const came = d.people.filter((p) => p.today).sort((a, b) => b.min1 - a.min1 || Date.parse(b.last_at) - Date.parse(a.last_at));
    const made = came.filter((p) => p.bills1);
    return { came, fresh: came.filter((p) => isNew(p, d.today)), made, none: came.filter((p) => !p.bills1), bills: made.reduce((n, p) => n + p.bills1, 0) };
}
/** by: time | days | bills · span: 7 | 30. Whoever has nothing in that span is left out. */
export function mostUsed(people, span, by) {
    const val = (p) => Number(by === 'time' ? p[`min${span}`] : by === 'days' ? p[`days${span}`] : p[`bills${span}`]) || 0;
    const rows = people.filter((p) => val(p) > 0).sort((a, b) => val(b) - val(a) || b[`days${span}`] - a[`days${span}`]);
    const top = rows.length ? val(rows[0]) : 1;
    return rows.map((p) => ({ p, value: val(p), pct: Math.max(3, Math.round((val(p) / top) * 100)) }));
}
/** far false: last use 7 to 30 days ago · true: over 30 days */
export const notUsing = (people, far, now = Date.now()) => people.filter((p) => { const a = (now - Date.parse(p.last_at)) / DAY; return far ? a > 30 : a >= 7 && a <= 30; })
    .sort((a, b) => Date.parse(b.last_at) - Date.parse(a.last_at));

/* ---------- pages ---------- */
/** ui = the admin page's own helpers (h, rowItem, openSheet, …) so both look the same. */
export function usagePages(ui) {
    const { h, body, num, when, day, cachedRpc, rowItem, rowsOf, openSheet, kv, segmented, contactBtns, saveCsv, waLink, firstName, go, openBusiness, firstBillText, view, rememberView, osLabel } = ui;
    const load = () => cachedRpc('drillrig_admin_usage', {}, 60e3);
    const nameOf = (p) => p.business || p.name || p.email || '—';
    const who = (p) => (p.business && p.name ? p.name : p.email);
    const clock = (t) => new Date(t).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
    const short = (d) => new Date(`${d}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
    const big = (text) => h('strong', { class: 'us-time', text });
    const missing = () => h('div', { class: 'card empty' }, [h('strong', { text: 'Usage not installed on the server yet' }),
        h('p', { class: 'note', text: 'Run supabase/drillrig/0040_usage.sql in the Supabase SQL editor, then tap Refresh.' })]);
    const waText = (p) => (p.bills ? `Hi${firstName(p) ? ` ${firstName(p)}` : ''}, this is Mani from DrillRig. Is everything fine with the app? If something is missing or difficult, reply here and I will help.` : firstBillText(p));

    const four = (d) => {
        const t = todayOf(d);
        return h('div', { class: 't4' }, [[t.came.length, 'Came', 'all'], [t.fresh.length, 'New', 'new'], [t.made.length, 'Made bills', 'bills'], [t.bills, 'Bills', 'bills']]
            .map(([n, label, k]) => h('button', { type: 'button', 'aria-label': `${label} ${n}: see who`, onclick: () => { rememberView('usage', { ...(view.usage || {}), tab: 'today', today: k }); go('usage'); } }, [h('b', { text: num(n) }), h('small', { text: label })])));
    };
    /** 14 days: green came before, orange joined that day; the total on top of each bar. */
    function cameChart(d) {
        const days = d.daily || [];
        const max = Math.max(1, ...days.map((x) => x.came));
        const firstTimed = d.since && days[0] && d.since <= days[0].d;
        return h('div', { class: 'card' }, [
            h('div', { class: 'sb' }, days.map((x) => { const fresh = Math.min(x.new, x.came); return h('div', { class: 'sb-c', title: `${short(x.d)}: ${x.came} came, ${fresh} new`, 'aria-label': `${short(x.d)}: ${x.came} came, ${fresh} new`, role: 'img' }, [
                h('span', { text: num(x.came) }), h('i', { class: 'nw', style: `height:${(fresh / max) * 80}%` }), h('i', { style: `height:${((x.came - fresh) / max) * 80}%` })]); })),
            h('div', { class: 'sb-ax' }, [h('span', { text: days[0] ? short(days[0].d) : '' }), h('span', { text: days[7] ? short(days[7].d) : '' }), h('span', { text: 'Today' })]),
            h('div', { class: 'sb-lg' }, [h('span', {}, [h('i'), 'Came before']), h('span', {}, [h('i', { class: 'nw' }), 'New that day'])]),
            firstTimed ? null : h('p', { class: 'note', text: `${d.since ? `Before ${short(d.since)}` : 'Until now'} only people who saved something or signed in are counted, so older days can be higher.` })
        ]);
    }

    function personSheet(p) {
        const wa = waLink(p.phone, waText(p));
        const chart = h('div', { class: 'us-chart' }, h('div', { class: 'muted', text: 'Loading…' }));
        const left = [minText(p.min1), p.opens1 ? `opened ${p.opens1} time${p.opens1 === 1 ? '' : 's'}` : ''].filter(Boolean).join(' · ');
        openSheet({ who: p.user_id || p.company_id, title: nameOf(p), sub: [who(p), p.phone].filter(Boolean).join(' · '), chips: [], body: [
            p.phone ? h('div', { class: 'two-btn' }, [h('a', { class: 'btn', href: `tel:${p.phone}`, text: 'Call' }), h('a', { class: 'btn primary', href: wa, target: '_blank', rel: 'noopener', text: 'WhatsApp' })]) : null,
            h('section', { class: 'sh-sec' }, [h('h4', { text: 'Minutes a day, 14 days' }), chart]),
            kv([['Today', left || (p.today ? 'Came' : 'Not yet')], ['Last 7 days', [minText(p.min7), `${p.days7} of 7 days`].filter(Boolean).join(' · ')],
                ['Bills', `${num(p.bills1)} today · ${num(p.bills7)} in 7 days · ${num(p.bills)} in all`], ['Last used', when(p.last_at)], ['Joined', day(p.created_at)],
                ['Phone', p.os ? [osLabel(p.os), { play: 'Play Store app', installed: 'Installed', browser: 'Browser' }[p.opened_as], p.version ? `v${p.version}` : ''].filter(Boolean).join(' · ') : 'Not known'],
                ['Mail', p.email]]),
            p.company_id ? h('button', { type: 'button', class: 'btn', text: 'Open the business', onclick: () => openBusiness(p.company_id) }) : null] });
        cachedRpc('drillrig_admin_usage_person', { p_user: p.user_id }, 60e3).then((days) => {
            const max = Math.max(1, ...days.map((x) => x.minutes));
            chart.replaceChildren(days.some((x) => x.minutes) ? h('div', { class: 'sb' }, days.map((x) => h('div', { class: 'sb-c', role: 'img', 'aria-label': `${short(x.d)}: ${x.minutes} minutes, ${x.bills} bills`, title: `${short(x.d)}: ${x.minutes} min, ${bills(x.bills)}` }, [
                h('span', { text: x.minutes || '' }), h('i', { class: x.came && !x.minutes ? 'dot' : null, style: `height:${(x.minutes / max) * 80}%` })]))) : h('p', { class: 'note', text: `No minutes counted yet. Came on ${days.filter((x) => x.came).length} of 14 days.` }),
            h('div', { class: 'sb-ax' }, [h('span', { text: short(days[0].d) }), h('span', { text: 'Today' })]));
        }).catch((e) => chart.replaceChildren(h('p', { class: 'note', text: e.message })));
    }
    const chips = (list, on, pick) => h('div', { class: 'fchips', role: 'group', 'aria-label': 'Filter' }, list.map(([k, label, n]) =>
        h('button', { type: 'button', class: `fchip${k === on ? ' on' : ''}`, 'aria-pressed': String(k === on), onclick: () => pick(k) }, [label, n === undefined ? null : h('b', { text: num(n) })])));

    async function usage() {
        let d;
        try { d = await load(); } catch (e) { if (!/drillrig_admin_usage/.test(e?.message || '')) throw e; body.replaceChildren(missing()); return; }
        const st = { tab: 'today', today: 'all', span: 7, by: 'time', far: false, made: 'all', ...(view.usage || {}) };
        const slot = h('div', { class: 'stack' });
        const timed = h('p', { class: 'note', text: d.since ? `Minutes are counted from ${short(d.since)}.` : 'Minutes start to count when people open the new version of the app.' });
        const set = (x) => { Object.assign(st, x); rememberView('usage', st); draw(); };
        function draw() {
            if (st.tab === 'today') {
                const t = todayOf(d);
                const lists = { all: t.came, new: t.fresh, bills: t.made, none: t.none };
                slot.replaceChildren(four(d), chips([['all', 'All', t.came.length], ['new', 'New', t.fresh.length], ['bills', 'Made bills', t.made.length], ['none', 'No bill', t.none.length]], st.today, (k) => set({ today: k })),
                    h('div', { class: 'card' }, rowsOf(lists[st.today].map((p) => rowItem({ who: p.user_id || p.company_id || null, name: nameOf(p), title: nameOf(p), tag: isNew(p, d.today) ? h('span', { class: 'chip soon', text: 'New' }) : null,
                        sub: `${who(p)} · ${clock(p.last_at)} · ${bills(p.bills1)}`, side: [big(minText(p.min1))], onOpen: () => personSheet(p) })), 'Nobody yet today')), timed);
            } else if (st.tab === 'most') {
                const rows = mostUsed(d.people, st.span, st.by);
                const unit = { time: minText, days: (v) => `${v} day${v === 1 ? '' : 's'}`, bills }[st.by];
                slot.replaceChildren(chips([[7, '7 days'], [30, '30 days']], st.span, (k) => set({ span: k })), segmented([['time', 'Time'], ['days', 'Days'], ['bills', 'Bills']], st.by, (k) => set({ by: k })),
                    h('div', { class: 'card' }, rowsOf(rows.slice(0, 100).map(({ p, value, pct }) => rowItem({ who: p.user_id || p.company_id || null, name: nameOf(p), title: nameOf(p), sub: `${p[`days${st.span}`]} of ${st.span} days · ${bills(p[`bills${st.span}`])}`,
                        meta: h('span', { class: 'pb' }, h('i', { style: `width:${pct}%` })), side: [big(unit(value))], onOpen: () => personSheet(p) })), st.by === 'time' ? 'No minutes counted yet. Look at Days or Bills.' : 'Nobody yet')), timed);
            } else {
                const near = notUsing(d.people, false); const far = notUsing(d.people, true);
                const list = (st.far ? far : near).filter((p) => (st.made === 'all' ? true : st.made === 'yes' ? p.bills : !p.bills));
                slot.replaceChildren(chips([[false, '7 to 30 days', near.length], [true, 'Over 30 days', far.length]], st.far, (k) => set({ far: k })),
                    segmented([['all', 'All'], ['yes', 'Made bills before'], ['no', 'Never made a bill']], st.made, (k) => set({ made: k })),
                    h('div', { class: 'card' }, rowsOf(list.map((p) => rowItem({ who: p.user_id || p.company_id || null, name: nameOf(p), title: nameOf(p), sub: `${when(p.last_at)} · ${p.bills ? `${bills(p.bills)} before` : 'no bill'}`,
                        side: contactBtns(p.phone, waText(p)), onOpen: () => personSheet(p) })), 'Nobody here')),
                    list.length ? h('button', { type: 'button', class: 'btn', text: 'Download this list (CSV)', onclick: () => saveCsv('not-using', ['Business', 'Name', 'Mobile', 'Mail', 'Last used', 'Bills'], list.map((p) => [p.business || '', p.name || '', p.phone || '', p.email, indiaDay(p.last_at), p.bills])) }) : '');
            }
        }
        body.replaceChildren(segmented([['today', 'Today'], ['most', 'Most used'], ['away', 'Not using']], st.tab, (k) => set({ tab: k }), 'big'), slot);
        draw();
    }

    /** The three parts of Home that need the usage numbers; one short card when the server does not have them yet. */
    async function homeParts() {
        let d;
        try { d = await load(); } catch (e) { return { note: /drillrig_admin_usage/.test(e?.message || '') ? missing() : h('div', { class: 'card empty', text: e.message }) }; }
        const openToday = () => { rememberView('usage', { ...(view.usage || {}), tab: 'today', today: 'all' }); go('usage'); };
        const newest = d.people.slice().sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)).slice(0, 5);
        return {
            today: h('section', {}, [h('div', { class: 'h2row' }, [h('h2', { text: 'Today' }), h('button', { type: 'button', class: 'link', text: 'See who ›', onclick: openToday })]), four(d)]),
            chart: h('section', {}, [h('h2', { text: 'People who came, 14 days' }), cameChart(d)]),
            newest: h('section', {}, [h('div', { class: 'h2row' }, [h('h2', { text: 'Newest users' }), h('button', { type: 'button', class: 'link', text: 'See all ›', onclick: () => go('users') })]),
                h('div', { class: 'card' }, rowsOf(newest.map((p) => rowItem({ who: p.user_id || p.company_id || null, name: nameOf(p), title: nameOf(p), sub: `${who(p)} · joined ${when(p.created_at)} · ${bills(p.bills)}`, side: contactBtns(p.phone, waText(p)), onOpen: () => personSheet(p) }))))])
        };
    }
    /** The 14 days on the Today page (owner 30 Dec 2026: "the yellow and green bars were good, bring them back"). It fills in when the numbers come, the page does not wait. */
    function chartPart() {
        const slot = h('div', { class: 'sb-slot' }, h('div', { class: 'card empty', text: 'Loading…' }));
        const box = h('section', { class: 'td-part is-came' }, [h('div', { class: 'td-hrow' }, [h('h2', { class: 'td-h', text: 'People who came, 14 days' }),
            h('button', { type: 'button', class: 'td-all', text: 'Open', 'aria-label': 'See who came', onclick: () => { rememberView('usage', { ...(view.usage || {}), tab: 'today', today: 'all' }); go('usage'); } })]), slot]);
        load().then((d) => slot.replaceChildren(cameChart(d))).catch((e) => (/drillrig_admin_usage/.test(e?.message || '') ? box.remove() : slot.replaceChildren(h('div', { class: 'card empty', text: e.message }))));
        return box;
    }
    return { usage, homeParts, chartPart };
}
