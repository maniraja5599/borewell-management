// Recycle bin screen (owner, 11 Dec 2026): Menu → Recycle bin. Restore puts a bill / customer back
// (the normal save path, so cloud sync sends it again); Delete forever drops it from the bin.
import { STORAGE_KEYS } from '../../data/storage.js';
import { openSheet } from '../../ui/sheet.js';
import { svg3d } from '../../ui/icons3d.js';
import { readBin, writeBin, addEntries, removeItems, daysLeft, BIN_DAYS } from './binStore.js';

export function binAdd(kind, items) { writeBin(addEntries(readBin(), kind, items)); paintMenuCount(); }
export function binRemove(kind, ids) { writeBin(removeItems(readBin(), kind, ids)); paintMenuCount(); }

let menuRow = null;
function paintMenuCount() {
    if (!menuRow) return;
    const n = readBin().length;
    const c = menuRow.querySelector('.bin-count');
    c.textContent = String(n);
    c.hidden = !n;
}

function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
}

function restoreEntry(app, e) {
    if (e.kind === 'bill') {
        if (app.history.some((h) => h.id === e.item.id)) return 'already';
        app.history.unshift(e.item);
        app.history.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
        app.saveToStorage(STORAGE_KEYS.history, app.history, []);
        app.renderHistoryList?.(document.getElementById('historySearchInput')?.value || '');
        app.renderCustomerDirectory?.();
        app.applyBrandToUI?.();
        return 'ok';
    }
    if (e.kind === 'customer') {
        if (app.customers.some((c) => c.id === e.item.id)) return 'already';
        app.customers.push(e.item);
        app.saveToStorage(STORAGE_KEYS.customers, app.customers, []);
        app.renderCustomerDirectory?.(document.getElementById('crmSearchInput')?.value || '');
        app.renderQuickCustomerPicker?.(document.getElementById('quickCustSearchInput')?.value || '');
        app.applyBrandToUI?.();
        return 'ok';
    }
    return 'unknown';
}

function describe(app, e) {
    const it = e.item || {};
    const when = new Date(e.deletedAt);
    const today = new Date().toDateString() === when.toDateString();
    const at = today ? `today ${when.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}` : when.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    if (e.kind === 'bill') {
        const quote = (it.snapshot?.docType || 'QUOTATION') === 'QUOTATION';
        return { ic: quote ? '📋' : '🧾', title: `#${it.billNo || '—'} · ${it.custName || 'Direct bill'} · ${app.formatINR(it.snapshot?.grandTotal || 0)}`, sub: `${quote ? 'Quotation' : 'Bill'} · deleted ${at}` };
    }
    return { ic: '👤', title: `${it.name || 'Customer'}${it.phone ? ' · ' + it.phone : ''}`, sub: `Customer${it.village ? ' · ' + it.village : ''} · deleted ${at}` };
}

export function openRecycleBin(app) {
    let filter = 'all';
    const sh = openSheet({ title: 'Recycle bin', sub: `Deleted bills and customers stay ${BIN_DAYS} days`, ic: 'trash-2' });
    const draw = () => {
        const all = readBin();
        sh.body.replaceChildren();
        const note = el('div', 'bin-note', `Deleted bills and customers stay here for ${BIN_DAYS} days, then go away by themselves. Only on this phone.`);
        const chips = el('div', 'bin-chips');
        const count = (k) => all.filter((e) => k === 'all' || e.kind === k).length;
        [['all', 'All'], ['bill', 'Bills'], ['customer', 'Customers']].forEach(([k, t]) => {
            const b = el('button', `bin-chip${filter === k ? ' is-on' : ''}`, `${t} ${count(k)}`);
            b.type = 'button';
            b.addEventListener('click', () => { filter = k; draw(); });
            chips.append(b);
        });
        sh.body.append(note, chips);
        const list = all.filter((e) => filter === 'all' || e.kind === filter);
        if (!list.length) { sh.body.append(el('p', 'bin-empty', 'Nothing here.')); return; }
        for (const e of list) {
            const d = describe(app, e);
            const left = daysLeft(e);
            const row = el('div', 'bin-row');
            const top = el('div', 'bin-row-top');
            const tx = el('div', 'bin-row-tx');
            tx.append(el('strong', '', `${d.ic} ${d.title}`), el('small', '', d.sub));
            top.append(tx, el('span', `bin-left${left <= 3 ? ' is-soon' : ''}`, `${left} day${left === 1 ? '' : 's'} left`));
            const acts = el('div', 'bin-acts');
            const rs = el('button', 'bin-restore', '↩ Restore');
            rs.type = 'button';
            rs.addEventListener('click', () => {
                const r = restoreEntry(app, e);
                binRemove(e.kind, [e.item.id]);
                app.showToast?.(r === 'already' ? 'Already back in the list' : `↩️ ${e.kind === 'bill' ? '#' + (e.item.billNo || '') : e.item.name || 'Customer'} restored`);
                draw();
            });
            const del = el('button', 'bin-del', 'Delete forever');
            del.type = 'button';
            del.addEventListener('click', () => {
                app.confirmDeleteModal({
                    title: 'Delete forever?',
                    itemLabel: `${d.ic} ${d.title}`,
                    message: 'It cannot be brought back after this.',
                    confirmBtnLabel: 'Delete forever',
                    onConfirm: () => { binRemove(e.kind, [e.item.id]); draw(); }
                });
            });
            acts.append(rs, del);
            row.append(top, acts);
            sh.body.append(row);
        }
        const empty = el('button', 'bin-empty-btn', 'Empty recycle bin');
        empty.type = 'button';
        empty.addEventListener('click', () => {
            app.confirmDeleteModal({
                title: 'Empty recycle bin?',
                itemLabel: `🗑️ ${all.length} item${all.length === 1 ? '' : 's'}`,
                message: 'Everything in the bin is deleted for good.',
                confirmBtnLabel: 'Empty bin',
                onConfirm: () => { writeBin([]); paintMenuCount(); draw(); }
            });
        });
        sh.body.append(empty);
    };
    draw();
}

/** Menu row (above Support). */
export function initRecycleBin(app) {
    const support = document.querySelector('.settings-menu .set-seg-support');
    if (!support || menuRow) return;
    menuRow = el('button', 'set-menu-row set-seg-bin');
    menuRow.type = 'button';
    menuRow.innerHTML = '<span class="smr-ic is-3d">' + svg3d('trash-2', 30) + '</span>'
        + '<span class="smr-tx"><strong>Recycle bin <span class="bin-count" hidden></span></strong><small>Deleted bills and customers, 30 days</small></span>'
        + '<span class="smr-chev" aria-hidden="true">›</span>';
    menuRow.addEventListener('click', () => openRecycleBin(app));
    support.before(menuRow);
    paintMenuCount();
    try { window.lucide?.createIcons?.(); } catch { /* ignore */ }
}
