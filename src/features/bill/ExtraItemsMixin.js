// "Other items" rows in the Casing card (step 3): for sites that use something other than the two
// casing pipes (MS pipe, motor fitting, cap …). Each row has a name, qty + unit and a rate; the bill
// engine (core/slabEngine.js normalizeExtraItems) works out the amount. Rows live in
// this.state.extraItems, so they are kept in the draft, saved with the bill and synced like it.
import { STORAGE_KEYS } from '../../data/storage.js';
import { EXTRA_ITEM_UNITS, normalizeExtraItems } from '../../core/slabEngine.js';

const MAX_ROWS = 12;
const MAX_PRESETS = 10;
const MAX_HIDDEN = 40;
const COMMON_EXTRA_ITEMS = [
    { name: '8" MS pipe', unit: 'ft' }, { name: 'Collar', unit: 'nos' }, { name: 'End cap', unit: 'nos' },
    { name: 'Welding', unit: 'nos' }, { name: 'Transport', unit: 'nos' }, { name: 'Motor fitting', unit: 'nos' }
];

// The name box is as wide as its text, so ✎ sits right after the name.
const nameSize = (v) => Math.min(30, Math.max(8, String(v || '').length + 1));
const newRowId = () => 'it_' + Date.now().toString(36) + Math.floor(Math.random() * 1000).toString(36);

export class ExtraItemsMixin {
    getExtraItemRows() {
        if (!Array.isArray(this.state.extraItems)) this.state.extraItems = [];
        return this.state.extraItems;
    }

    /** Amount of one row as the bill engine will count it (qty × rate, or the rate alone). */
    extraItemRowAmount(row) {
        return normalizeExtraItems([row])[0]?.amount || 0;
    }

    addExtraItemRow(preset = null) {
        const rows = this.getExtraItemRows();
        // The same saved item twice on one bill is a mistake: go to the row that is already there.
        const presetName = String(preset?.name || '').trim().toLowerCase();
        const existing = presetName && rows.find((r) => String(r.name || '').trim().toLowerCase() === presetName);
        if (existing && preset?.qty) {
            existing.qty = (Number(existing.qty) || 0) + 1;
            this.renderExtraItemsUI();
            this.calculateAndRender();
            return;
        }
        if (existing) {
            this.showToast(`${preset.name} is already on this bill`);
            setTimeout(() => document.querySelector(`.ei-row[data-id="${existing.id}"] .ei-qty`)?.focus(), 30);
            return;
        }
        if (rows.length >= MAX_ROWS) {
            this.showToast(`⚠️ Up to ${MAX_ROWS} items on one bill`);
            return;
        }
        const row = {
            id: newRowId(),
            name: preset?.name || '',
            qty: preset?.qty || '',
            unit: EXTRA_ITEM_UNITS.includes(preset?.unit) ? preset.unit : 'ft',
            rate: preset?.rate > 0 ? preset.rate : ''
        };
        rows.push(row);
        this.renderExtraItemsUI();
        this.calculateAndRender();
        if (preset?.qty) return; // tile "+ Add": on the bill at once, no keyboard
        const sel = preset ? `.ei-row[data-id="${row.id}"] .ei-qty` : `.ei-row[data-id="${row.id}"] .ei-name`;
        setTimeout(() => document.querySelector(sel)?.focus(), 30);
    }

    removeExtraItemRow(id) {
        this.state.extraItems = this.getExtraItemRows().filter((r) => r.id !== id);
        this.renderExtraItemsUI();
        this.calculateAndRender();
    }

    /** Item names the user removed from the quick list (kept in savedExtras, so they sync). */
    hiddenExtraItemNames() {
        return new Set((this.savedExtras || []).filter((x) => x?.type === 'item' && x.hidden)
            .map((x) => String(x.label || '').trim().toLowerCase()));
    }

    /**
     * Quick-pick list: names + rates used before (saved for next time, and from past bills).
     * Most used first (owner, 7 Dec 2026), then newest; the rate is the latest one used.
     * Items removed from the list (✕) stay away, even when an old bill still has them.
     */
    getExtraItemPresets() {
        const hidden = this.hiddenExtraItemNames();
        const byKey = new Map();
        let order = 0;
        const push = (name, unit, rate, uses = 1) => {
            const n = String(name || '').trim();
            const r = Math.round(Number(rate) || 0);
            if (!n || r <= 0) return;
            const key = n.toLowerCase();
            if (hidden.has(key)) return;
            const cur = byKey.get(key);
            if (cur) { cur.uses += uses; return; }
            byKey.set(key, { name: n, unit: EXTRA_ITEM_UNITS.includes(unit) ? unit : 'ft', rate: r, uses, order: order++ });
        };
        (this.savedExtras || []).filter((x) => x?.type === 'item' && !x.hidden).forEach((x) => push(x.label, x.unit, x.amount, 0));
        (this.history || []).forEach((b) => (b.snapshot?.extraItems || []).forEach((it) => push(it.name, it.unit, it.rate)));
        return [...byKey.values()]
            .sort((a, b) => b.uses - a.uses || a.order - b.order)
            .slice(0, MAX_PRESETS)
            .map(({ name, unit, rate }) => ({ name, unit, rate }));
    }

    /** ✕ on a quick-pick chip: take the item off the list (Undo puts it back). Bills are not changed. */
    hideExtraItemPreset(name) {
        const n = String(name || '').trim();
        if (!n) return;
        const key = n.toLowerCase();
        if (!Array.isArray(this.savedExtras)) this.savedExtras = [];
        this.savedExtras = this.savedExtras.filter((x) => !(x?.type === 'item' && String(x.label || '').trim().toLowerCase() === key));
        this.savedExtras.push({ id: 'ext_item_' + Date.now() + '_' + Math.floor(Math.random() * 1000), type: 'item', label: n, hidden: true, updatedAt: new Date().toISOString() });
        let hiddenKept = 0; // keep the newest removals only
        this.savedExtras = this.savedExtras.filter((x) => !(x?.type === 'item' && x.hidden) || ++hiddenKept <= MAX_HIDDEN || String(x.label).trim().toLowerCase() === key);
        this.saveToStorage(STORAGE_KEYS.savedExtras, this.savedExtras);
        this.renderExtraItemsUI();
        this.showToast?.(`"${n}" removed from the list`); // no Undo here (owner, 11 Dec 2026)
    }

    /** After a bill is saved: remember its items (name, unit, rate) for the next bill. */
    recordExtraItemsForNextTime(items) {
        const list = normalizeExtraItems(items);
        if (!list.length) return;
        if (!Array.isArray(this.savedExtras)) this.savedExtras = [];
        list.slice().reverse().forEach((it) => {
            const idx = this.savedExtras.findIndex((x) => x?.type === 'item' && String(x.label || '').trim().toLowerCase() === it.name.toLowerCase());
            // A rate set in Rates › Other items stays; one bill's price does not replace it.
            const fixed = idx !== -1 && this.savedExtras[idx].fixed && !this.savedExtras[idx].hidden ? this.savedExtras[idx] : null;
            const entry = {
                id: idx !== -1 ? this.savedExtras[idx].id : 'ext_item_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
                type: 'item',
                label: fixed ? fixed.label : it.name,
                unit: fixed ? fixed.unit : it.unit,
                amount: fixed ? fixed.amount : Math.round(it.rate),
                ...(fixed ? { fixed: true } : {}),
                updatedAt: new Date().toISOString()
            };
            if (idx !== -1) this.savedExtras.splice(idx, 1); // also takes away a "removed" mark: used again
            this.savedExtras.unshift(entry);
        });
        // Keep the list small: at most 12 remembered items (removed marks are not counted).
        let kept = 0;
        this.savedExtras = this.savedExtras.filter((x) => x?.type !== 'item' || x.hidden || ++kept <= 12);
        this.saveToStorage(STORAGE_KEYS.savedExtras, this.savedExtras);
    }

    renderExtraItemsUI() {
        const listEl = document.getElementById('extraItemsList');
        const presetsEl = document.getElementById('extraItemsPresets');
        if (!listEl) return;
        const rows = this.getExtraItemRows();
        listEl.innerHTML = rows.map((row) => this.extraItemRowHtml(row)).join('');

        if (presetsEl) {
            // B (owner, 7 Dec 2026): the add buttons stay on top in one swipe row; tapping one
            // adds it (count 1), tapping it again adds one more. Added items go below.
            if (presetsEl.nextElementSibling !== listEl && listEl.parentNode) listEl.parentNode.insertBefore(presetsEl, listEl);
            const byName = new Map(rows.map((r) => [String(r.name || '').trim().toLowerCase(), r]));
            const presets = this.getExtraItemPresets();
            // Owner, 12 Dec 2026: "Add other item" opens small pick boxes (saved + common);
            // tick some, then "Add". Each added item is its own box below, name editable.
            const picks = this.extraItemPickList(presets, byName);
            const sel = this._eiPicked || (this._eiPicked = new Set());
            const n = [...sel].filter((k) => picks.some((p) => p.key === k)).length;
            presetsEl.innerHTML = this._eiPickerOpen ? `<div class="ei-pick" id="eiPicker">
                <div class="ei-pick-head"><span>Tap items to add</span><button type="button" class="ei-pick-close" aria-label="Close">✕</button></div>
                <div class="ei-pick-grid">${picks.map((p) => {
                    const nm = this.escapeHtml(p.name);
                    return `<span class="ei-pk${sel.has(p.key) ? ' is-sel' : ''}${p.onBill ? ' is-on' : ''}"><button type="button" class="ei-pk-btn" data-key="${this.escapeHtml(p.key)}">${sel.has(p.key) ? '✓ ' : ''}${nm}${p.rate ? ` <small>₹${p.rate.toLocaleString('en-IN')}</small>` : ''}</button>${p.saved ? `<button type="button" class="ei-chip-x" data-name="${nm}" aria-label="Remove ${nm} from this list" title="Remove from list">✕</button>` : ''}</span>`;
                }).join('')}<span class="ei-pk ei-pk-new"><button type="button" class="ei-pk-btn ei-pk-newbtn">＋ New item</button></span></div>
                <button type="button" class="ei-pick-add" ${n ? '' : 'disabled'}>${n ? `Add ${n} item${n > 1 ? 's' : ''}` : 'Pick items above'}</button>
            </div>` : '';
            presetsEl.hidden = !this._eiPickerOpen;
        }
        const addBtn = document.getElementById('addExtraItemBtn');
        if (addBtn) addBtn.disabled = rows.length >= MAX_ROWS;
    }

    /** Pick boxes: saved items (with last rate) first, then common borewell items. */
    extraItemPickList(presets, byName) {
        const hidden = this.hiddenExtraItemNames();
        const out = presets.map((p) => ({ ...p, key: p.name.toLowerCase(), saved: true }));
        COMMON_EXTRA_ITEMS.forEach((c) => {
            const key = c.name.toLowerCase();
            if (hidden.has(key) || out.some((p) => p.key === key)) return;
            out.push({ ...c, rate: 0, key, saved: false });
        });
        return out.map((p) => ({ ...p, onBill: byName.has(p.key) }));
    }

    toggleExtraItemPicker(open = !this._eiPickerOpen) {
        this._eiPickerOpen = open;
        this._eiPicked = new Set();
        this.renderExtraItemsUI();
    }

    addPickedExtraItems() {
        const byName = new Map(this.getExtraItemRows().map((r) => [String(r.name || '').trim().toLowerCase(), r]));
        const picks = this.extraItemPickList(this.getExtraItemPresets(), byName).filter((p) => this._eiPicked?.has(p.key));
        this._eiPickerOpen = false;
        this._eiPicked = new Set();
        picks.forEach((p) => {
            if (byName.has(p.key)) return; // already a box on this bill
            this.addExtraItemRow({ name: p.name, unit: p.unit, rate: p.rate || 0, qty: 1 });
        });
        this.renderExtraItemsUI();
        // An item with no rate yet: put the cursor on its rate box.
        const noRate = this.getExtraItemRows().find((r) => !(Number(r.rate) > 0));
        if (noRate) setTimeout(() => document.querySelector(`.ei-row[data-id="${noRate.id}"] .ei-rate`)?.focus(), 30);
    }

    extraItemRowHtml(row) {
        const val = (v) => (v === 0 || v === '' || v == null ? '' : this.escapeHtml(String(v)));
        const unit = EXTRA_ITEM_UNITS.includes(row.unit) ? row.unit : 'ft';
        const unitOpts = EXTRA_ITEM_UNITS.map((u) => `<option value="${u}"${u === unit ? ' selected' : ''}>${u}</option>`).join('');
        return `
            <div class="ei-row" data-id="${this.escapeHtml(row.id)}">
                <div class="ei-top">
                    <input type="text" class="ei-name" data-field="name" size="${nameSize(row.name)}" value="${this.escapeHtml(row.name || '')}" placeholder="Item name, e.g. 8&quot; MS pipe" maxlength="60" autocomplete="off" aria-label="Item name"><span class="ei-pen" aria-hidden="true">✎</span>
                    <strong class="ei-amt">${this.formatINR(this.extraItemRowAmount(row))}</strong>
                    <button type="button" class="ei-del" aria-label="Remove this item" title="Remove">🗑</button>
                </div>
                <div class="ei-nums">
                    <span class="ei-qbox"><button type="button" class="ei-minus" data-id="${this.escapeHtml(row.id)}" aria-label="One less">−</button><input type="number" class="ei-qty" data-field="qty" value="${val(row.qty)}" placeholder="Qty" min="0" step="any" inputmode="decimal" aria-label="Quantity"><button type="button" class="ei-plus" data-id="${this.escapeHtml(row.id)}" aria-label="One more">+</button></span>
                    <select class="ei-unit" data-field="unit" aria-label="Unit">${unitOpts}</select>
                    <span class="ei-x" aria-hidden="true">×</span>
                    <span class="ei-rate-box"><span aria-hidden="true">₹</span><input type="number" class="ei-rate" data-field="rate" value="${val(row.rate)}" placeholder="Rate" min="0" step="any" inputmode="decimal" aria-label="Rate"></span>
                </div>
            </div>`;
    }

    /** "8" MS pipe (40 ft × ₹550/ft)" — or just the name when it is a single amount. */
    extraItemBillLabel(it) {
        const qty = Number(it?.qty) || 0;
        if (qty <= 0) return it?.name || 'Other item';
        const q = Number.isInteger(qty) ? qty : Number(qty.toFixed(2));
        return `${it.name} (${q} ${it.unit} × ₹${Number(it.rate).toLocaleString('en-IN')}/${it.unit})`;
    }

    /** Rows for a saved bill's card (bill detail popup, customer's bill list). */
    billCardItemRowsHtml(snap) {
        return (snap?.extraItems || []).map((it) => `
            <div class="cbc-row">
                <span class="cbc-r-lbl">${this.escapeHtml(it.name || 'Other item')}</span>
                <span class="cbc-r-val">${Number(it.qty) > 0 ? `${this.escapeHtml(String(it.qty))} ${this.escapeHtml(it.unit || '')} <small>(@ ₹${Number(it.rate).toLocaleString('en-IN')}/${this.escapeHtml(it.unit || '')})</small> • ` : ''}<strong>${this.formatINR(it.amount)}</strong></span>
            </div>`).join('');
    }

    billCardPayDiscountRowHtml(snap) {
        const d = Math.round(Number(snap?.paymentDiscount) || 0);
        if (d <= 0) return '';
        return `
            <div class="cbc-row">
                <span class="cbc-r-lbl">Discount on payment</span>
                <span class="cbc-r-val text-green">−${this.formatINR(d)}</span>
            </div>`;
    }

    setupExtraItemsListeners() {
        const box = document.getElementById('extraItemsBox');
        if (!box) return;
        document.getElementById('addExtraItemBtn')?.addEventListener('click', () => this.toggleExtraItemPicker());
        box.addEventListener('click', (e) => {
            const del = e.target.closest('.ei-del');
            if (del) {
                this.removeExtraItemRow(del.closest('.ei-row')?.dataset.id);
                return;
            }
            if (e.target.closest('.ei-pick-close')) { this.toggleExtraItemPicker(false); return; }
            if (e.target.closest('.ei-pk-newbtn')) { this.toggleExtraItemPicker(false); this.addExtraItemRow(); return; }
            if (e.target.closest('.ei-pick-add')) { this.addPickedExtraItems(); return; }
            const pk = e.target.closest('.ei-pk-btn');
            if (pk) {
                const sel = this._eiPicked || (this._eiPicked = new Set());
                if (sel.has(pk.dataset.key)) sel.delete(pk.dataset.key); else sel.add(pk.dataset.key);
                this.renderExtraItemsUI();
                return;
            }
            const chipX = e.target.closest('.ei-chip-x');
            if (chipX) {
                this.hideExtraItemPreset(chipX.dataset.name);
                return;
            }
            const step = e.target.closest('.ei-minus, .ei-plus');
            if (step) {
                const row = this.getExtraItemRows().find((r) => r.id === step.dataset.id);
                if (!row) return;
                const q = (Number(row.qty) || 0) + (step.classList.contains('ei-plus') ? 1 : -1);
                if (q <= 0) { this.removeExtraItemRow(row.id); return; }
                row.qty = q;
                this.renderExtraItemsUI();
                this.calculateAndRender();
                return;
            }
            const preset = e.target.closest('.ei-preset');
            if (preset) {
                this.addExtraItemRow({ name: preset.dataset.name, unit: preset.dataset.unit, rate: Number(preset.dataset.rate) || 0, qty: preset.classList.contains('ei-add') ? 1 : '' });
            }
        });
        const onEdit = (e) => {
            const field = e.target.dataset?.field;
            const rowEl = e.target.closest('.ei-row');
            if (!field || !rowEl) return;
            const row = this.getExtraItemRows().find((r) => r.id === rowEl.dataset.id);
            if (!row) return;
            if (field === 'name') e.target.size = nameSize(e.target.value);
            row[field] = field === 'name' || field === 'unit' ? e.target.value : (e.target.value === '' ? '' : Math.max(0, Number(e.target.value) || 0));
            const amtEl = rowEl.querySelector('.ei-amt');
            if (amtEl) amtEl.textContent = this.formatINR(this.extraItemRowAmount(row));
            this.calculateAndRender();
        };
        box.addEventListener('input', onEdit);
        box.addEventListener('change', onEdit);
        // Typing a name that another row already has: say so (the amounts would be billed twice).
        box.addEventListener('change', (e) => {
            if (e.target.dataset?.field !== 'name') return;
            const id = e.target.closest('.ei-row')?.dataset.id;
            const name = String(e.target.value || '').trim().toLowerCase();
            if (name && this.getExtraItemRows().some((r) => r.id !== id && String(r.name || '').trim().toLowerCase() === name)) {
                this.showToast(`⚠️ "${e.target.value.trim()}" is already on this bill. Change the quantity there, or remove one.`);
            }
        });
    }
}
