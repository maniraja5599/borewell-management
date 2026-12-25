// Auto-split from the original single-file app.js. Methods are mixed into BoreBillSaaSApp (see app/App.js).
import { STORAGE_KEYS, storage } from '../../data/storage.js';
import { binAdd, binRemove } from '../bin/recycleBin.js';
import { allowWipe } from '../../cloud/sync.js';
import { withoutId } from '../workers/aadhaar.js';

export class HistoryBackupListeners {
    setupHistoryAndBackupListeners() {
        let histSearchDebounceTimer;
        document.getElementById('historySearchInput')?.addEventListener('input', (e) => {
            clearTimeout(histSearchDebounceTimer);
            histSearchDebounceTimer = setTimeout(() => {
                this.historyPage = 1;
                this.renderHistoryList(e.target.value);
            }, 75);
        });
        document.getElementById('clearAllHistoryBtn')?.addEventListener('click', () => {
            if (!this.history || this.history.length === 0) {
                this.showToast('ℹ️ No saved bills to clear');
                return;
            }
            const backupBills = JSON.parse(JSON.stringify(this.history));
            this.confirmDeleteModal({
                title: '⚠️ Clear All Saved Bills?',
                itemLabel: `📚 All ${backupBills.length} Saved ${backupBills.length === 1 ? 'Bill / Quotation' : 'Bills & Quotations'}`,
                message: 'WARNING: All saved bills and quotations will be moved to the Recycle bin (kept 30 days)! Type "CLEAR ALL" or "I CONFIRM" below to proceed.',
                requireTypeText: ['CLEAR ALL', 'I CONFIRM'],
                confirmBtnLabel: 'Clear All Bills',
                onConfirm: () => {
                    allowWipe('bill'); // cloud sync's empty-list safety net must let this one through
                    this.history = [];
                    if (this.loadedHistoryBillId) {
                        this.exitSavedBillMode(true);
                    }
                    this.saveToStorage(STORAGE_KEYS.history, this.history, []);
                    this.renderHistoryList();
                    this.renderCustomerDirectory();
                    this.applyBrandToUI();

                    binAdd('bill', backupBills);
                    this.showUndoToast(`🗑️ Cleared all ${backupBills.length} bills`, () => {
                        binRemove('bill', backupBills.map((b) => b.id));
                        this.history = backupBills;
                        this.saveToStorage(STORAGE_KEYS.history, this.history, []);
                        this.renderHistoryList();
                        this.renderCustomerDirectory();
                        this.applyBrandToUI();
                    });
                }
            });
        });

        // JSON Backup & Restore
        document.getElementById('exportDataJsonBtn')?.addEventListener('click', () => {
            const payload = {
                version: '2.4',
                exportedAt: new Date().toISOString(),
                brand: this.brand,
                rates: this.rates,
                rateProfiles: this.rateProfiles,
                customers: this.customers,
                history: this.history,
                savedExtras: this.savedExtras,
                savedNotes: this.savedNotes,
                waFormat: this.waFormat,
                stock: (() => { try { return JSON.parse(storage.getRaw(STORAGE_KEYS.stock) || '[]'); } catch (_) { return []; } })(),
                // Rig work (2.4): workers, bits & hammers, expenses & cash, attendance.
                workers: (storage.getList(STORAGE_KEYS.workers) || []).map(withoutId), // never a full Aadhaar number
                tools: storage.getList(STORAGE_KEYS.tools) || [],
                cash: storage.getList(STORAGE_KEYS.cash) || [],
                attendance: storage.getList(STORAGE_KEYS.attendance) || [],
                agents: storage.getList(STORAGE_KEYS.agents) || [], // agents / brokers (2.31)
                vehicles: storage.getList(STORAGE_KEYS.vehicles) || [], // rig units: vehicles & machines (2.58)
                assets: storage.getList(STORAGE_KEYS.assets) || [], // owner only: purchase value + loan (2.62)
                dealers: storage.getList(STORAGE_KEYS.dealers) || [], // shops we buy from (2.110)
                bookings: storage.getList(STORAGE_KEYS.bookings) || [] // bores promised for a day, with advances (2.131)
            };
            const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `BoreBill_Backup_${this.toLocalYMD(new Date())}.json`;
            a.click();
            URL.revokeObjectURL(url);
            this.showToast('⬇️ Full Backup JSON Downloaded!');
        });

        document.getElementById('importDataJsonInput')?.addEventListener('change', (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            e.target.value = '';
            const reader = new FileReader();
            reader.onload = (evt) => {
                let parsed;
                try {
                    parsed = JSON.parse(evt.target.result);
                } catch (err) {
                    this.showToast('❌ Invalid backup JSON file');
                    return;
                }
                const looksLikeBackup = parsed && typeof parsed === 'object' && !Array.isArray(parsed) &&
                    (Array.isArray(parsed.history) || Array.isArray(parsed.customers) || (parsed.brand && typeof parsed.brand === 'object'));
                if (!looksLikeBackup) {
                    this.showToast('❌ This file is not a DrillRig backup');
                    return;
                }
                const billCount = Array.isArray(parsed.history) ? parsed.history.length : 0;
                const custCount = Array.isArray(parsed.customers) ? parsed.customers.length : 0;
                // Signed in, the restore is merged with the cloud (see resetSyncBaseline):
                // bills in the backup are restored on every phone, newer cloud bills are kept.
                const synced = document.getElementById('accSignedIn') && !document.getElementById('accSignedIn').hidden;
                this.confirmDeleteModal({
                    title: 'Restore Backup?',
                    subtitle: 'This cannot be undone',
                    itemLabel: `📦 ${file.name} — ${billCount} bills, ${custCount} customers`,
                    message: synced
                        ? 'Bills, customers, rates and company details from this backup will be restored on ALL your signed-in phones. Bills saved in the cloud after this backup are kept. Download a backup of the current data first.'
                        : 'This will REPLACE all current bills, customers, rates and company details on this device. Download a backup of current data first if needed.',
                    confirmBtnLabel: 'Yes, Restore',
                    onConfirm: () => this.applyBackupPayload(parsed)
                });
            };
            reader.readAsText(file);
        });
    }
}
