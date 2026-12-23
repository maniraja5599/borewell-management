// Quick menu (owner, 23 Dec 2026, canvas "Quick menu bar and messages", picks A and A):
//   Home          the bar is always there under the top bar: pages this person uses most + Edit
//   other pages   the ⊞ button in the top bar slides the same bar down; a tap anywhere else puts it back
//   Edit          show / hide, order, "Most used first"; only on this phone, only for this person
//   a wish or message from DrillRig: one line above the bar until it is closed (server: SQL 0046)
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
import { isAgent } from '../hire/hireStore.js';
import { canSeeHome } from '../home/homePage.js';
import { readState, noteUse, split, toggle, move, setAuto, timesNow, noticeNow } from './quickMath.js';

export const QUICK_KEY = 'drillrig_quick_menu';
export const NOTICE_KEY = 'drillrig_notice'; // { user, at, notice, closed: [ids] }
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
    const btn = document.getElementById('headerDashboardBtn');
    if (!wrap || !btn || !app) return;
    const wish = el('div', { class: 'qm-wish', id: 'quickWish', role: 'status', hidden: true });
    const bar = el('nav', { class: 'qm-bar', id: 'quickBar', 'aria-label': 'Quick menu', hidden: true });
    wrap.querySelector('.app-header').after(wish, bar);
    btn.setAttribute('aria-controls', 'quickBar');
    let down = false; // slid down by ⊞ on a page that is not Home
    let shown = null; // names in the bar now: the order changes on the next visit to Home, never under a finger

    const tab = () => document.querySelector('.tab-panel.active')?.id || '';
    const pages = () => {
        const list = (app.menuPages?.() || []).map((p) => ({ name: p.title, ic: p.ic, open: p.open }));
        if (FEATURES.pipeStock && can('stock') && !isAgent(app)) { // an agent has no bits and hammers
            const at = list.findIndex((p) => p.name === 'Stock');
            list.splice(at < 0 ? list.length : at + 1, 0, { name: 'Tools', ic: 'hammer', open: () => { noteOpen('Tools'); openTools(app); } });
        }
        return list;
    };

    function paintBar(fresh) {
        const list = pages();
        const by = new Map(list.map((p) => [p.name, p]));
        if (fresh || !shown) shown = split(read(), list.map((p) => p.name)).bar;
        const now = shown.filter((n) => by.has(n));
        bar.replaceChildren(...now.map((n) => el('button', { type: 'button', class: 'qm-q', 'data-page': n, onclick: () => { slide(false); by.get(n).open(); } }, [pic(by.get(n).ic, 30), el('span', { text: n })])),
            el('button', { type: 'button', class: 'qm-q is-edit', id: 'quickEdit', onclick: () => { slide(false); openEdit(); } }, [el('span', { class: 'qm-ic', 'aria-hidden': 'true' }, [el('i', { class: 'qm-pen' }, [icon('pencil')])]), el('span', { text: 'Edit' })]));
        paintIcons();
        return list.length > 0;
    }
    function paint(fresh = false) {
        const home = tab() === 'tab-home';
        const some = paintBar(fresh);
        btn.hidden = !some;
        if (home) down = false;
        bar.hidden = !some || !(home || down);
        bar.classList.toggle('is-over', !home); // over the page, so nothing on it jumps
        btn.classList.toggle('is-on', down);
        btn.setAttribute('aria-expanded', String(!bar.hidden));
        const t = home ? 'Quick menu: choose what is in the bar' : down ? 'Close the quick menu' : 'Quick menu';
        btn.setAttribute('aria-label', t); btn.title = t;
        btn.replaceChildren(icon(down ? 'x' : 'layout-grid', 'icon-xs'));
        paintIcons();
        paintWish();
    }
    function slide(on) { if (down === on) return; down = on; paint(on); }
    btn.addEventListener('click', (e) => { e.preventDefault(); if (tab() === 'tab-home') openEdit(); else slide(!down); });
    document.addEventListener('click', (e) => { if (down && !bar.contains(e.target) && !btn.contains(e.target)) slide(false); }, true);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && down) slide(false); });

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
    function paintWish() {
        const box = mail();
        const n = tab() === (canSeeHome() ? 'tab-home' : 'tab-history') ? noticeNow(box.notice, box.closed, todayYmd()) : null;
        wish.hidden = !n;
        if (!n) { wish.replaceChildren(); wish.dataset.id = ''; return; }
        if (wish.dataset.id === `${n.id}|${n.title}|${n.body}`) return;
        wish.dataset.id = `${n.id}|${n.title}|${n.body}`;
        const x = el('button', { type: 'button', class: 'qm-x', 'aria-label': 'Close message', onclick: () => { const b = mail(); writeJson(NOTICE_KEY, { ...b, closed: [...(Array.isArray(b.closed) ? b.closed : []), n.id].slice(-30) }); paintWish(); } }, [icon('x')]);
        wish.replaceChildren(pic(has3d(n.pic) ? n.pic : 'bell', 34), el('span', { class: 'qm-tx' }, [el('strong', { text: n.title }), n.body ? el('small', { text: n.body }) : null]), x);
        paintIcons();
    }
    let asking = false;
    async function fetchNotice() {
        const user = me(); const box = mail();
        if (!user || asking || (box.at && Date.now() - box.at < NOTICE_MS && Date.now() >= box.at)) return;
        asking = true;
        try {
            const sb = await getSupabase();
            const { data, error } = await sb.rpc('drillrig_notice');
            if (!error && me() === user) { writeJson(NOTICE_KEY, { ...mail(), user, at: Date.now(), notice: data || null }); paintWish(); }
        } catch { /* no signal: what is saved on the phone shows */ }
        asking = false;
    }

    const orig = app.switchTab.bind(app);
    app.switchTab = (tabId, ...rest) => { const r = orig(tabId, ...rest); try { down = false; paint(tabId === 'tab-home'); } catch (e) { console.error('Quick menu:', e); } return r; };
    window.addEventListener('drillrig:menu-pages', () => { try { paint(); } catch { /* ignore */ } }); // other permissions, first dealer …
    onAccessChange(() => { shown = null; setTimeout(fetchNotice, 1500); });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') fetchNotice(); });
    app.openQuickEdit = openEdit;
    paint(true);
    setTimeout(fetchNotice, 3000);
}
