// Quick menu (owner, 23 Dec 2026, canvas "Quick menu bar and messages", picks A and A):
//   Home          the bar is always there under the top bar: pages this person uses most + Edit
//   other pages   no bar: the button in the top bar is Find since 25 Dec 2026 (features/find)
//   Edit          show / hide, order, "Most used first"; only on this phone, only for this person
//   a wish or message from DrillRig: above the bar until it is closed (server: SQL 0046); more than one: wishStrip.js
// The pages come from the Menu tiles (menuTiles.js), so permissions and names are the same everywhere.
import { getAccess, onAccessChange, can } from '../../cloud/access.js';
import { getSupabase } from '../../cloud/auth.js';
import { storage } from '../../data/storage.js';
import { FEATURES } from '../../config/features.js';
import { el, openSheet } from '../../ui/sheet.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { svg3d, has3d } from '../../ui/icons3d.js';
import { todayYmd } from '../workers/workersMath.js';
import { openTools } from '../tools/toolsUI.js';
import { KINDS, TOOL_KINDS } from '../tools/toolsMath.js';
import { isAgent } from '../hire/hireStore.js';
import { canSeeHome } from '../home/homePage.js';
import { canRefer } from '../team/referPage.js';
import { cachedRewards, inr, loadRewards } from '../team/rewardsStore.js';
import { createWishStrip } from './wishStrip.js';
import { initQuickHint } from './quickHint.js';
import { readState, noteUse, split, toggle, move, setAuto, timesNow, noticesNow } from './quickMath.js';

export const QUICK_KEY = 'drillrig_quick_menu';
export const NOTICE_KEY = 'drillrig_notice'; // { user, at, notices: [], closed: [ids] }; notice = one, from an app before 2.145
const NOTICE_MS = 3600e3;

const me = () => getAccess()?.userId || '';
const readJson = (k) => { try { return JSON.parse(storage.getRaw(k) || 'null'); } catch { return null; } };
const writeJson = (k, v) => { try { storage.setRaw(k, JSON.stringify(v)); } catch { /* phone full: the bar still works, only not remembered */ } };
const read = () => readState(readJson(QUICK_KEY), me());
const write = (s) => writeJson(QUICK_KEY, s);

/** Every page opened from a tile, the side menu or the bar counts once (menuTiles.js calls this). */
export function noteOpen(name) { try { write(noteUse(read(), name)); } catch { /* never stop a page from opening */ } }

const pic = (ic, size) => { const s = el('span', { class: 'qm-ic', 'aria-hidden': 'true' }); if (has3d(ic)) s.innerHTML = svg3d(ic, size); else s.append(icon(ic)); return s; };

export function initQuickMenu(app) {
    const wrap = document.getElementById('appTopHeaderWrap');
    if (!wrap || !app) return;
    const wish = el('div', { class: 'qm-wish', id: 'quickWish', role: 'status', hidden: true });
    const bar = el('nav', { class: 'qm-bar', id: 'quickBar', 'aria-label': 'Quick menu', hidden: true });
    wrap.querySelector('.app-header').after(wish, bar);
    const hint = initQuickHint(bar);
    let shown = null; // names in the bar now: the order changes on the next visit to Home, never under a finger

    const tab = () => document.querySelector('.tab-panel.active')?.id || '';
    const pages = () => {
        const list = (app.menuPages?.() || []).map((p) => ({ name: p.title, ic: p.ic, open: p.open }));
        if (FEATURES.pipeStock && can('stock') && !isAgent(app)) { // an agent has no bits and hammers
            const at = list.findIndex((p) => p.name === 'Stock');
            list.splice(at < 0 ? list.length : at + 1, 0, ...TOOL_KINDS.map((kind) => ({ name: KINDS[kind].page, ic: KINDS[kind].art, open: () => { noteOpen(KINDS[kind].page); openTools(app, { kind }); } })));
        }
        return list;
    };

    function paintBar(fresh) {
        const list = pages();
        const by = new Map(list.map((p) => [p.name, p]));
        if (fresh || !shown) shown = split(read(), list.map((p) => p.name)).bar;
        const now = shown.filter((n) => by.has(n));
        bar.replaceChildren(...now.map((n) => el('button', { type: 'button', class: 'qm-q', 'data-page': n, onclick: () => by.get(n).open() }, [pic(by.get(n).ic, 30), el('span', { text: n })])),
            el('button', { type: 'button', class: 'qm-q is-edit', id: 'quickEdit', onclick: () => openEdit() }, [el('span', { class: 'qm-ic', 'aria-hidden': 'true' }, [el('i', { class: 'qm-pen' }, [icon('pencil')])]), el('span', { text: 'Edit' })]));
        paintIcons();
        return list.length > 0;
    }
    function paint(fresh = false) {
        const some = paintBar(fresh);
        bar.hidden = !some || tab() !== 'tab-home';
        paintWish();
    }

    // ── Edit ──
    function openEdit() {
        const sheet = openSheet({ title: 'Quick menu', sub: 'Only on this phone, only for you', ic: 'list-checks', onClose: () => paint(true) });
        const change = (s) => { write(s); draw(); };
        const sw = (on, label, onclick) => el('button', { type: 'button', class: `qm-sw${on ? ' is-on' : ''}`, role: 'switch', 'aria-checked': String(on), 'aria-label': label, onclick }, [el('i')]);
        function draw() {
            const s = read(); const list = pages(); const by = new Map(list.map((p) => [p.name, p]));
            const { bar: inBar, more } = split(s, list.map((p) => p.name));
            const times = (n) => { const c = timesNow(s, n); return c ? `Opened ${c} time${c === 1 ? '' : 's'} this month` : 'Not opened this month'; };
            const arrow = (n, by1, i) => el('button', { type: 'button', class: 'qm-mv', disabled: i + by1 < 0 || i + by1 >= inBar.length, 'aria-label': `Move ${n} ${by1 < 0 ? 'up' : 'down'}`, onclick: () => change(move(s, inBar, n, by1)) }, [icon(by1 < 0 ? 'chevron-up' : 'chevron-down')]);
            const row = (n, on, i = 0) => el('div', { class: 'qm-row', 'data-page': n }, [pic(by.get(n).ic, 32), el('span', { class: 'qm-tx' }, [el('strong', { text: n }), el('small', { text: times(n) })]),
                ...(on ? [arrow(n, -1, i), arrow(n, 1, i)] : []), sw(on, `${n} in the bar`, () => change(toggle(s, n, !on)))]);
            sheet.body.replaceChildren(
                el('div', { class: 'qm-row' }, [el('span', { class: 'qm-tx' }, [el('strong', { text: 'Most used first' }), el('small', { text: 'The pages you open most come in front' })]), sw(s.auto, 'Most used first', () => change(setAuto(s, inBar, !s.auto)))]),
                el('div', { class: 'tt-label' }, [el('span', { text: 'In the bar' })]),
                ...(inBar.length ? inBar.map((n, i) => row(n, true, i)) : [el('p', { class: 'tt-mini', text: 'Nothing yet. Turn on a page below.' })]),
                ...(more.length ? [el('div', { class: 'tt-label' }, [el('span', { text: 'Add more' })]), ...more.map((n) => row(n, false))] : [])
            );
            paintIcons();
        }
        draw();
    }

    // ── A wish or message from DrillRig ──
    const mail = () => { const n = readJson(NOTICE_KEY); return n && typeof n === 'object' && n.user === me() ? n : { user: me() }; };
    const strip = createWishStrip(wish, { pic: (ic, size) => pic(has3d(ic) ? ic : 'bell', size), onClose: (id) => { const b = mail(); writeJson(NOTICE_KEY, { ...b, closed: [...(Array.isArray(b.closed) ? b.closed : []), id].slice(-30) }); paintWish(); } });
    function paintWish() {
        const box = mail();
        const list = tab() === (canSeeHome() ? 'tab-home' : 'tab-history') ? noticesNow(box, todayYmd()) : [];
        wish.hidden = !list.length;
        if (!list.length) { strip.stop(); wish.replaceChildren(); wish.dataset.id = ''; return; }
        // Under a festival wish: Refer and earn, for the owner while referrals are on (SQL 0063).
        const you = list.some((n) => n.link === 'refer') && canRefer() && app.openRefer ? cachedRewards()?.rules?.you || 0 : null;
        const key = JSON.stringify([you, list.map((n) => [n.id, n.title, n.body])]);
        if (wish.dataset.id === key) return;
        wish.dataset.id = key;
        if (you === 0) loadRewards().then(() => { if (cachedRewards()?.rules) paintWish(); }).catch(() => { /* no signal: the button without a number */ });
        const refer = () => el('button', { type: 'button', class: 'qm-refer', text: you ? `Refer and earn ${inr(you)}` : 'Refer and earn', onclick: () => app.openRefer() });
        strip.show(list.map((n) => ({ ...n, fest: String(n.pic).startsWith('f-'), action: n.link === 'refer' && you !== null ? refer() : null })));
        paintIcons();
    }
    let asking = false;
    async function fetchNotice() {
        const user = me(); const box = mail();
        if (!user || asking || (box.at && Date.now() - box.at < NOTICE_MS && Date.now() >= box.at)) return;
        asking = true;
        try {
            const sb = await getSupabase();
            const { data, error } = await sb.rpc('drillrig_notices'); // SQL 0085
            if (!error && me() === user) { const { notice, ...old } = mail(); writeJson(NOTICE_KEY, { ...old, user, at: Date.now(), notices: Array.isArray(data) ? data : [] }); paintWish(); }
        } catch { /* no signal: what is saved on the phone shows */ }
        asking = false;
    }

    const orig = app.switchTab.bind(app);
    app.switchTab = (tabId, ...rest) => { const r = orig(tabId, ...rest); try { paint(tabId === 'tab-home'); if (tabId === 'tab-home') hint(); } catch (e) { console.error('Quick menu:', e); } return r; };
    window.addEventListener('drillrig:menu-pages', () => { try { paint(); } catch { /* ignore */ } }); // other permissions, first dealer …
    onAccessChange(() => { shown = null; setTimeout(fetchNotice, 1500); });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') fetchNotice(); });
    app.openQuickEdit = openEdit;
    paint(true);
    if (tab() === 'tab-home') hint();
    setTimeout(fetchNotice, 3000);
}
