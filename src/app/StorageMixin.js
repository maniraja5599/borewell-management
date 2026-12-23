// Auto-split from the original single-file app.js. Methods are mixed into BoreBillSaaSApp (see app/App.js).
import { isSizeOnlyCard } from '../core/boreSize.js';
import { isViewer } from '../cloud/access.js';
import { storage, STORAGE_KEYS, isBigKey } from '../data/storage.js';
import { repairSetting } from '../data/sanitize.js';

/** What a "View only" person can never save on this phone: every list and company setting. */
const COMPANY_KEYS = new Set(['rateProfiles', 'rates', 'brand', 'savedExtras', 'savedNotes', 'waFormat'].map((k) => STORAGE_KEYS[k]));

export class StorageMixin {
    loadFromStorage(key, fallback) {
        // Bills, customers and stock: the live list from IndexedDB (or a parsed localStorage copy).
        if (isBigKey(key)) return storage.getList(key);
        try {
            const raw = storage.getRaw(key);
            if (!raw) return JSON.parse(JSON.stringify(fallback));
            const parsed = JSON.parse(raw);
            if (Array.isArray(fallback)) return Array.isArray(parsed) ? parsed : [];
            return repairSetting(fallback, parsed);
        } catch (e) {
            return JSON.parse(JSON.stringify(fallback));
        }
    }

    /**
     * @param {string} key
     * @param {*} data
     * @param {Iterable<string>} [changed] for bills/customers/stock: ids of records edited in place
     *   (added, removed or replaced records are found without this)
     */
    saveToStorage(key, data, changed) {
        if (isViewer() && (isBigKey(key) || COMPANY_KEYS.has(key))) {
            // Only for a list and after a tap: every page change also saves the company settings by itself.
            if (isBigKey(key) && navigator.userActivation?.isActive) this.showToast?.('🔒 View only. Only the owner can change this.');
            return false;
        }
        // While a saved bill is open, this.rates holds that bill's old prices. The stored
        // (and cloud-synced) rates must stay the company's live rates.
        if (key === STORAGE_KEYS.rates && this.ratesBeforeBillEdit && data === this.rates) {
            data = this.ratesBeforeBillEdit;
        }
        // The 4.75" card is for one size: it prices the bill, but never becomes the company's live rates.
        if (key === STORAGE_KEYS.rates && isSizeOnlyCard(this.rateProfiles, data?.profileId)) return true;
        // Each rig has its own card: only the company's card is the live one (phones on an older version use it).
        if (key === STORAGE_KEYS.rates && this.hasRigCards?.() && data?.profileId && data.profileId !== this.companyCardId()) return true;
        try {
            if (isBigKey(key)) {
                this._bigListVersion = (this._bigListVersion || 0) + 1; // screens rebuild their indexes
                storage.setList(key, data, changed);
            }
            else storage.setRaw(key, JSON.stringify(data));
            // One event for every saved list, so open screens (Staff popup, Menu lines) can redraw.
            try { window.dispatchEvent(new CustomEvent('drillrig:saved', { detail: { key } })); } catch { /* ignore */ }
            return true;
        } catch (e) {
            this.showToast('⚠️ Storage full — NOT saved! Download a backup, then remove old bills or use a smaller logo.');
            try { window.dispatchEvent(new CustomEvent('drillrig:storage-failed')); } catch { /* ignore */ } // Bills card (storageCard.js)
            return false;
        }
    }
}
