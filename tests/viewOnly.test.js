// View only (23 Dec 2026): which button words count as "changes something", what a viewer may see, and that nothing leaves or stays on their phone.
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { isChange } from '../src/ui/viewOnly.js';
import { setAccessFromServer, setPerms, clearAccess, can, isViewer, canSeeBills, seesAllSpending } from '../src/cloud/access.js';
import { StorageMixin } from '../src/app/StorageMixin.js';

describe('isChange', () => {
    it('words that add, change or remove', () => {
        for (const w of ['Add staff', 'Save', 'Edit', 'Delete', 'Give advance', 'Pay wages', 'Mark today', 'Count again', 'Received ✓', 'Update readings', 'Holiday for all']) expect(isChange(w), w).toBe(true);
    });
    it('words that only show or take a copy', () => {
        for (const w of ['Download', 'Share', 'Details', 'Save as PDF', 'Save picture', 'Close', 'Papers', 'Service', '', null, 'Editor list']) expect(isChange(w), String(w)).toBe(false);
    });
});

describe('a View only person', () => {
    const rigs = [{ id: 'r1', name: 'Rig 1', active: true }, { id: 'r2', name: 'Rig 2', active: true }];
    const as = (perms, role = 'viewer') => { setAccessFromServer({ user_id: 'u', company_id: 'c', role, rigs }, null); setPerms(perms); };
    beforeEach(() => { clearAccess(); });

    it('never makes a bill, whatever is ticked', () => {
        as({ bills: true, reports: true, expenses: true, workers: true, stock: true, all_rigs: true });
        expect([isViewer(), can('bills'), canSeeBills()]).toEqual([true, false, true]);
        expect(can('pnl')).toBe(false);
    });
    it('sees salary only with the Staff tick', () => {
        as({ expenses: true });
        expect([seesAllSpending(), canSeeBills()]).toEqual([false, false]);
        as({ expenses: true, workers: true });
        expect(seesAllSpending()).toBe(true);
    });
    it('cannot save a list or a company setting; the message comes only for a list', () => {
        as({ bills: true });
        const app = Object.assign(Object.create(StorageMixin.prototype), { showToast: vi.fn() });
        vi.stubGlobal('navigator', { userActivation: { isActive: true } });
        expect(app.saveToStorage('borebill_brand', {})).toBe(false);
        expect(app.showToast).not.toHaveBeenCalled();
        expect(app.saveToStorage('borebill_history', [])).toBe(false);
        expect(app.showToast).toHaveBeenCalledTimes(1);
        vi.unstubAllGlobals();
    });
});
