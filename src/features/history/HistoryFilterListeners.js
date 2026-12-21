// Auto-split from the original single-file app.js. Methods are mixed into BoreBillSaaSApp (see app/App.js).
export class HistoryFilterListeners {
    setupHistoryFilterListeners() {
        document.querySelectorAll('#historyDocTabSwitcher .bq-tab-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                this.historyDocFilter = btn.dataset.doctab === 'QUOTATION' ? 'QUOTATION' : 'INVOICE';
                // GST bills tab (21 Dec 2026): final bills with GST, one month at a time.
                this.historyGstView = btn.dataset.doctab === 'GST';
                this.historyPage = 1;
                this.renderHistoryList(document.getElementById('historySearchInput')?.value || '');
            });
        });

        // Bills filter "B" (2 Dec 2026): payment switch, date chips, custom range, Clear, sort.
        const rerender = () => {
            this.historyPage = 1;
            this.renderHistoryList(document.getElementById('historySearchInput')?.value || '');
        };

        document.getElementById('resetHistoryFiltersBtn')?.addEventListener('click', () => {
            this.resetHistoryFilters(true);
        });

        const clearDateFilter = () => {
            this.historyDatePreset = 'all';
            this.historyDateFrom = '';
            this.historyDateTo = '';
            const fromEl = document.getElementById('historyDateFrom');
            const toEl = document.getElementById('historyDateTo');
            if (fromEl) fromEl.value = '';
            if (toEl) toEl.value = '';
            rerender();
        };
        // Older markup had a separate "clear date" chip
        document.getElementById('historyActiveDateChip')?.addEventListener('click', clearDateFilter);

        document.querySelectorAll('#historyPaymentQuickPills [data-payfilter]').forEach(btn => {
            btn.addEventListener('click', () => {
                this.historyPayFilter = btn.dataset.payfilter || 'all';
                rerender();
            });
        });

        document.querySelectorAll('#historyDatePresetPills [data-datepreset]').forEach(btn => {
            btn.addEventListener('click', () => {
                const preset = btn.dataset.datepreset || 'all';
                this.historyDatePreset = preset;
                if (preset !== 'custom') {
                    this.historyDateFrom = '';
                    this.historyDateTo = '';
                    const fromEl = document.getElementById('historyDateFrom');
                    const toEl = document.getElementById('historyDateTo');
                    if (fromEl) fromEl.value = '';
                    if (toEl) toEl.value = '';
                }
                rerender();
            });
        });

        const handleCustomHistoryDateChange = () => {
            this.historyDateFrom = (document.getElementById('historyDateFrom')?.value || '').trim();
            this.historyDateTo = (document.getElementById('historyDateTo')?.value || '').trim();
            this.historyDatePreset = 'custom';
            rerender();
        };
        document.getElementById('historyDateFrom')?.addEventListener('change', handleCustomHistoryDateChange);
        document.getElementById('historyDateTo')?.addEventListener('change', handleCustomHistoryDateChange);

        document.getElementById('historySortSelect')?.addEventListener('change', (e) => {
            this.historySort = e.target.value || 'newest';
            rerender();
        });

        // Steppers (Never leave "0" in depth or pipe length inputs; clear to "" when <= 0)
    }
}
