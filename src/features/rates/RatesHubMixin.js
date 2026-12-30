// Rates page = a short menu (owner, 8 Dec 2026): Slab rates · Casing pipes · Other items.
// Tapping a row opens that section with a "‹" back bar. Casing pipes moved here from Settings;
// Other items manages the quick-pick chips New Bill shows (ExtraItemsMixin presets).
import { pageScrollTo } from '../../ui/pageScroll.js';
import { STORAGE_KEYS } from '../../data/storage.js';
import { EXTRA_ITEM_UNITS } from '../../core/slabEngine.js';

const VIEWS = {
    menu: { id: 'ratesMenuView', title: '' },
    slabs: { id: 'ratesSlabsView', title: 'Slab rates' },
    casing: { id: 'ratesCasingView', title: 'Casing pipes' },
    items: { id: 'ratesItemsView', title: 'Other items' }
};

export class RatesHubMixin {
    showRatesView(view = 'menu') {
        const key = VIEWS[view] ? view : 'menu';
        Object.entries(VIEWS).forEach(([k, v]) => {
            const el = document.getElementById(v.id);
            if (el) el.hidden = k !== key;
        });
        const bar = document.getElementById('ratesBackBar');
        if (bar) bar.hidden = key === 'menu';
        const title = document.getElementById('ratesBackTitle');
        if (title) title.textContent = VIEWS[key].title;
        this._ratesView = key;
        if (key === 'menu') this.refreshRatesMenuSubs();
        if (key === 'casing') this.syncCasingNamesUI?.();
        if (key === 'items') this.renderItemsManager();
        this.refreshIcons?.();
    }

    /** One line under each menu row: what is set today. */
    refreshRatesMenuSubs() {
        const set = (id, text) => { const el = document.getElementById(id); if (el && text) el.textContent = text; };
        const profiles = this.rateProfiles || [];
        const active = this.getActiveRateProfile?.();
        set('rmrSlabsSub', profiles.length
            ? `${profiles.length} rate card${profiles.length === 1 ? '' : 's'}${active ? ` · ${active.name} in use` : ''}`
            : 'Drilling rate by depth');
        const r = this.liveRates?.() || this.rates || {};
        const c1 = this.getCasing1Name?.() || '7" Casing Pipe';
        const c2 = this.getCasing2Name?.() || '10" Casing Pipe';
        set('rmrCasingSub', `${c1} ₹${r.pvc7Rate ?? 400}/ft · ${c2} ₹${r.pvc10Rate ?? 700}/ft`);
        const items = this.getExtraItemPresets?.() || [];
        set('rmrItemsSub', items.length
            ? `${items.length} item${items.length === 1 ? '' : 's'} · ${items.slice(0, 3).map((i) => i.name).join(', ')}${items.length > 3 ? ' …' : ''}`
            : 'Add items you put on bills often');
    }

    /** Save (or change) one quick-pick item: name, unit and rate. Old bills are not touched. */
    saveExtraItemPreset(name, unit, rate) {
        const n = String(name || '').trim().slice(0, 40);
        const r = Math.round(Number(rate) || 0);
        if (!n || r <= 0) return false;
        const key = n.toLowerCase();
        if (!Array.isArray(this.savedExtras)) this.savedExtras = [];
        const prev = this.savedExtras.find((x) => x?.type === 'item' && !x.hidden && String(x.label || '').trim().toLowerCase() === key);
        // One entry per name; a removed (hidden) one comes back when it is added again.
        this.savedExtras = this.savedExtras.filter((x) => !(x?.type === 'item' && String(x.label || '').trim().toLowerCase() === key));
        this.savedExtras.unshift({
            id: prev?.id || 'ext_item_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
            type: 'item',
            label: n,
            unit: EXTRA_ITEM_UNITS.includes(unit) ? unit : 'ft',
            amount: r,
            fixed: true, // set by the owner here: saving a bill does not change it
            updatedAt: new Date().toISOString()
        });
        this.saveToStorage(STORAGE_KEYS.savedExtras, this.savedExtras);
        this.renderExtraItemsUI?.();
        return true;
    }

    renderItemsManager() {
        const list = document.getElementById('ratesItemsList');
        if (!list) return;
        const esc = (x) => this.escapeHtml(String(x ?? ''));
        const items = this.getExtraItemPresets?.() || [];
        list.innerHTML = items.length ? items.map((it, i) => `
            <div class="rit-row" data-idx="${i}">
                <span class="rit-row-name">${esc(it.name)}</span>
                <span class="rcas-field rit-rate"><span class="rcas-u">₹</span><input type="number" maxlength="7" data-money="1" class="rit-rate-in" min="0" inputmode="decimal" value="${esc(it.rate)}" aria-label="${esc(it.name)} rate"></span>
                <select class="rit-unit rit-unit-in" aria-label="${esc(it.name)} unit">${EXTRA_ITEM_UNITS.map((u) => `<option value="${u}"${u === it.unit ? ' selected' : ''}>/${u}</option>`).join('')}</select>
                <button type="button" class="rit-del" aria-label="Remove ${esc(it.name)}"><i data-lucide="trash-2" class="icon-xs"></i></button>
            </div>`).join('')
            : '<p class="rit-empty">No items yet. Add one below, or add it on a bill and it shows here next time.</p>';
        list.querySelectorAll('.rit-row').forEach((row) => {
            const it = items[Number(row.dataset.idx)];
            const save = () => {
                const rate = row.querySelector('.rit-rate-in').value;
                const unit = row.querySelector('.rit-unit-in').value;
                if (!(Number(rate) > 0)) { this.showToast('⚠️ Enter a rate more than ₹0'); return; }
                if (this.saveExtraItemPreset(it.name, unit, rate)) this.showToast(`✅ ${it.name} saved`);
            };
            row.querySelector('.rit-rate-in').addEventListener('change', save);
            row.querySelector('.rit-unit-in').addEventListener('change', save);
            row.querySelector('.rit-del').addEventListener('click', () => {
                this.hideExtraItemPreset(it.name);
                this.renderItemsManager();
            });
        });
        this.refreshIcons?.();
    }

    setupRatesHub() {
        document.querySelectorAll('#tab-rates .rates-menu-row').forEach((b) => {
            b.addEventListener('click', () => {
                this.showRatesView(b.dataset.ratesView);
                pageScrollTo({ top: 0, behavior: 'smooth' });
            });
        });
        document.getElementById('ratesBackBtn')?.addEventListener('click', () => {
            if (this.isRateStudioOpen?.()) this.toggleRateStudio(false);
            this.showRatesView('menu');
        });
        document.getElementById('ratesItemAddBtn')?.addEventListener('click', () => {
            const nameEl = document.getElementById('ratesItemNewName');
            const rateEl = document.getElementById('ratesItemNewRate');
            const unitEl = document.getElementById('ratesItemNewUnit');
            const name = (nameEl?.value || '').trim();
            if (!name) { this.showToast('⚠️ Type the item name'); nameEl?.focus(); return; }
            if (!(Number(rateEl?.value) > 0)) { this.showToast('⚠️ Enter a rate more than ₹0'); rateEl?.focus(); return; }
            this.saveExtraItemPreset(name, unitEl?.value, rateEl.value);
            nameEl.value = '';
            rateEl.value = '';
            this.renderItemsManager();
            this.showToast(`✅ ${name} added`);
        });
    }
}
