// 10 and more rigs (owner, 23 Dec 2026: "10 or more rig unit irunthalum correct ah manage"): the small
// functions behind the screens. The screens themselves: e2e/tenrigs-*.e2e.mjs.
import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
    setAccessFromServer, clearAccess, applyRig, nextRigPrefix, prefixTaken, rigLetters, rigBillsText, visibleRigs
} from '../src/cloud/access.js';
import { rigNames, needsList } from '../src/ui/rigPick.js';
import { rigFilterOptions, matchesRigFilter, billRigId, watchRigs } from '../src/features/team/rigFilter.js';
import { stillOnRig } from '../src/features/team/rigActions.js';
import { groupByRig, fixSameCodes, readWorkers } from '../src/features/workers/workersUI.js';
import { toolSummary } from '../src/features/tools/toolsMath.js';
import { purchaseBills } from '../src/features/dealers/dealerMath.js';
import { storage, STORAGE_KEYS } from '../src/data/storage.js';

function installStorage() {
    const data = new Map();
    globalThis.window = {
        localStorage: {
            getItem: (k) => (data.has(k) ? data.get(k) : null),
            setItem: (k, v) => data.set(k, String(v)),
            removeItem: (k) => data.delete(k)
        },
        dispatchEvent: () => true, addEventListener: () => {}
    };
}
const rig = (n, extra = {}) => ({ id: `r${n}`, name: `Rig ${n}`, bill_prefix: n === 1 ? 'SM' : `R${n}`, active: true, archived: false, is_default: n === 1, ...extra });
const RIGS = Array.from({ length: 12 }, (_, i) => rig(i + 1));
const as = (role, rigs = RIGS) => setAccessFromServer({ company_id: 'c', role, rigs }, 'u', 'Me');

beforeEach(() => { installStorage(); clearAccess(); });

describe('rig names in one line', () => {
    it('two or three are written out, many end with "+ N more", every rig = "All N rigs"', () => {
        expect(rigNames([])).toBe('');
        expect(rigNames(null)).toBe('');
        expect(rigNames(['Rig 1'])).toBe('Rig 1');
        expect(rigNames(['Rig 1', 'Rig 2', 'Rig 3'])).toBe('Rig 1, Rig 2, Rig 3');
        expect(rigNames(RIGS.slice(0, 10).map((r) => r.name))).toBe('Rig 1, Rig 2 + 8 more');
        expect(rigNames(RIGS.map((r) => r.name), { all: 12 })).toBe('All 12 rigs');
        expect(rigNames(RIGS.slice(0, 11).map((r) => r.name), { all: 12 })).toBe('Rig 1, Rig 2 + 9 more');
        expect(rigNames(['Rig 1', '', undefined, 'Rig 2'], { all: 2 })).toBe('Rig 1, Rig 2'); // two rigs: their names say more
        expect(rigNames(['A', 'B', 'C', 'D', 'E'], { show: 3 })).toBe('A, B, C + 2 more');
    });
    it('buttons for a few short names, a list for many or a lorry number', () => {
        const opt = (names) => names.map((n) => ({ key: n, label: n }));
        expect(needsList(opt(['All rigs', 'Rig 1', 'Rig 2', 'Rig 3']))).toBe(false);
        expect(needsList(opt(['All rigs', 'Rig 1', 'Rig 2', 'Rig 3', 'Rig 4']))).toBe(true);
        expect(needsList(opt(['TN 45 AB 1210', 'Rig 2']))).toBe(false);
        expect(needsList(opt(['TN 45 AB 12101', 'Rig 2']))).toBe(true);
    });
});

describe('letters of the bill numbers', () => {
    it('a new rig gets letters no rig has, a hidden one keeps its own', () => {
        as('owner');
        expect(nextRigPrefix()).toBe('R13');
        expect(nextRigPrefix({ rigs: [] })).toBe('R2');
        expect(nextRigPrefix({ rigs: [rig(1), rig(2, { bill_prefix: 'R3' }), rig(3, { bill_prefix: 'R4', archived: true })] })).toBe('R5');
        expect(nextRigPrefix({ rigs: [rig(1), rig(2, { bill_prefix: 'r3' })] })).toBe('R4'); // small letters are the same letters
        expect(nextRigPrefix({ rigs: [rig(1)], brandPrefix: 'r2' })).toBe('R3'); // the company's own letters count for the first rig
    });
    it('says who has the letters; its own are free to keep', () => {
        as('owner', [...RIGS.slice(0, 11), rig(12, { archived: true })]);
        expect(prefixTaken('r5')).toMatch(/^R5 is already used by Rig 5\. /);
        expect(prefixTaken(' R12 ')).toMatch(/Rig 12 \(hidden, its bills stay\)/);
        expect(prefixTaken('R5', { except: 'r5' })).toBe('');
        expect(prefixTaken('KM')).toBe('');
        expect(prefixTaken('AB', { brandPrefix: 'ab' })).toMatch(/used by Rig 1/);
        expect(prefixTaken('SM', { brandPrefix: 'AB' })).toBe(''); // Rig 1 prints AB, so SM is free
        expect(prefixTaken('')).toBe('');
        expect(prefixTaken('', { rigs: [rig(1), rig(2, { bill_prefix: '' })] })).toMatch(/^No letters is already used by Rig 2/);
    });
    it('how the numbers look', () => {
        expect(rigLetters(rig(1), 'ab')).toBe('AB');
        expect(rigLetters(rig(1))).toBe('SM');
        expect(rigLetters(rig(2), 'ab')).toBe('R2');
        expect(rigBillsText(rig(2), 'ab')).toBe('Bills R2-1, R2-2 …');
        expect(rigBillsText(rig(1), 'ab')).toBe('Bills AB-1, AB-2 …');
    });
});

describe('bills of 12 rigs', () => {
    it('every rig can be chosen, the hidden ones too; a bill is on one rig only', () => {
        as('owner', [...RIGS.slice(0, 11), rig(12, { archived: true })]);
        const options = rigFilterOptions();
        expect(options).toHaveLength(13);
        expect(options[0]).toEqual({ key: 'all', label: 'All rigs' });
        expect(options[12]).toEqual({ key: 'r12', label: 'Rig 12 (hidden)' });
        for (const b of [{}, { rigId: 'r7' }, { rigId: 'r12' }]) expect(options.filter((o) => o.key !== 'all' && matchesRigFilter(b, o.key)).map((o) => o.key)).toEqual([billRigId(b)]);
    });
    it('the list is drawn again when a rig gets another name, colour or is hidden, not for anything else', () => {
        as('owner');
        globalThis.document = { getElementById: () => ({ value: 'kumar' }), documentElement: { classList: { add() {}, remove() {}, toggle() {} } } };
        const app = { renderHistoryList: vi.fn() };
        try {
            watchRigs(app);
            as('owner'); // the same answer from the server
            applyRig({ ...rig(3), trial_ends_at: '2027-03-31' });
            expect(app.renderHistoryList).not.toHaveBeenCalled();
            applyRig({ ...rig(3), name: 'TN 45 AB 1210' });
            expect(app.renderHistoryList).toHaveBeenCalledTimes(1);
            expect(app.renderHistoryList).toHaveBeenLastCalledWith('kumar'); // what was typed in the search box stays
            applyRig({ ...rig(4), archived: true });
            expect(app.renderHistoryList).toHaveBeenCalledTimes(2);
        } finally { delete globalThis.document; }
    });
});

describe('staff of 12 rigs', () => {
    const person = (id, rigId, extra = {}) => ({ id, name: 'Kumar', code: `OP-${id}`, type: 'operator', rigId, status: 'active', createdAt: `2026-12-0${id}T04:00:00Z`, ...extra });

    it('grouped in the order of the rigs, office last, empty rigs left out', () => {
        as('owner');
        const people = [person(1, null), person(2, 'r10'), person(3, 'r2'), person(4, 'r10'), person(5, 'gone')];
        expect(groupByRig(people).map(([n, l]) => [n, l.map((w) => w.id)])).toEqual([['Rig 2', [3]], ['Rig 10', [2, 4]], ['Office', [1]], ['Old rig', [5]]]);
        expect(groupByRig(people, (w) => (w.id === 2 ? 'r1' : w.rigId))[0]).toEqual(['Rig 1', [people[1]]]); // where they were that day
        expect(groupByRig([])).toEqual([]);
        expect(groupByRig(null)).toEqual([]);
    });
    it('a person of a hidden rig is still found under its name', () => {
        as('owner', [...RIGS.slice(0, 11), rig(12, { archived: true })]);
        expect(visibleRigs()).toHaveLength(11);
        expect(groupByRig([person(1, 'r12')])).toEqual([['Rig 12', [person(1, 'r12')]]]);
    });
    it('two managers gave the same ID on their own phones: the later one gets a new ID, once', () => {
        const app = { showToast: vi.fn() };
        storage.setList(STORAGE_KEYS.workers, [person(1, 'r1', { code: 'OP-001' }), person(2, 'r2', { code: 'OP-001' }), person(3, 'r3', { code: 'OP-002' })]);
        as('manager', [RIGS[1]]);
        expect(fixSameCodes(app)).toBe(0); // a manager's phone does not know everyone: it changes nobody
        as('owner');
        expect(fixSameCodes(app)).toBe(1);
        expect(readWorkers().map((w) => w.code)).toEqual(['OP-001', 'OP-003', 'OP-002']);
        expect(fixSameCodes(app)).toBe(0);
    });
});

describe('what is on a rig', () => {
    const bit = (id, rigId, extra = {}) => ({ id, tool: 'bit', code: `KB-${id}`, rigId, status: 'active', price: 9000, purchasedOn: '2026-12-05', from: 'SRI TOOLS', ...extra });

    it('before a rig is hidden: bits, hammers and staff in use on it, nothing of the other eleven', () => {
        as('owner');
        storage.setList(STORAGE_KEYS.tools, [bit(1, 'r5'), bit(2, 'r5'), bit(3, 'r5', { status: 'finished' }), bit(4, 'r5', { status: 'sold' }), bit(5, 'r6'), bit(6, 'r5', { tool: 'hammer' }), bit(7, 'r5', { deleted: true })]);
        storage.setList(STORAGE_KEYS.workers, [{ id: 1, rigId: 'r5', status: 'active' }, { id: 2, rigId: 'r5', status: 'left' }, { id: 3, rigId: 'r7' }]);
        expect(stillOnRig('r5')).toBe('2 bits, 1 hammer, 1 staff');
        expect(stillOnRig('r6')).toBe('1 bit');
        expect(stillOnRig('r9')).toBe('');
    });
    it('a bit moved to another rig: in use there, its price stays with the rig it was bought for', () => {
        const moved = bit(1, 'r10', { rigLog: [{ rigId: 'r1', until: '2026-12-20' }] });
        const list = [moved, bit(2, 'r10')];
        const at = (rigId) => toolSummary(list, { rigId, month: '2026-12' });
        expect([at('r1').bitsInUse, at('r10').bitsInUse]).toEqual([0, 2]);
        expect([at('r1').boughtThisMonth, at('r10').boughtThisMonth, at(null).boughtThisMonth]).toEqual([9000, 9000, 18000]);
        const bills = purchaseBills({ tools: [{ ...moved, buyId: 'b1' }, bit(3, 'r1', { buyId: 'b1' })] });
        expect(bills).toHaveLength(1);
        expect([bills[0].rigId, bills[0].amount, bills[0].n]).toEqual(['r1', 18000, { bit: 2 }]);
    });
});
