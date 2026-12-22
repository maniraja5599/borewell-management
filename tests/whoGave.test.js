// "Who gave the money?" (22 Dec 2026): only names the server will accept and everyone sees the same way.
import { describe, it, expect, vi } from 'vitest';

let role = 'owner';
vi.mock('../src/cloud/access.js', () => ({
    currentUser: () => ({ id: 'me', name: 'Mani' }), getRole: () => role, can: () => true, isOwnerOrLocal: () => role === 'owner',
    visibleRigs: () => [{ id: 'r1', name: 'Rig 1' }, { id: 'r2', name: 'Rig 2' }]
}));
const { givers } = await import('../src/features/cash/whoGave.js');
const team = [
    { id: 'me', name: 'Mani', role: 'owner', rigIds: [] }, { id: 'o2', name: 'Partner', role: 'owner', rigIds: [] },
    { id: 'm1', name: 'Murugan', role: 'manager', rigIds: ['r1'] }, { id: 'm2', name: 'Selvam', role: 'manager', rigIds: ['r2'] },
    { id: 'f1', name: 'Devi', role: 'office', expenses: true, rigIds: [] }, { id: 'f2', name: 'Kala', role: 'office', expenses: false, rigIds: [] },
    { id: 'd1', name: 'Driver', role: 'driver', rigIds: ['r1'] }
];
const ids = (rig) => givers(rig, team).map((p) => p.id);

describe('who gave the money', () => {
    it('owner: me first, partners, office with Expenses, and only this rig\'s manager', () => {
        role = 'owner';
        expect(ids('r1')).toEqual(['me', 'o2', 'm1', 'f1']);
        expect(ids('r2')).toEqual(['me', 'o2', 'm2', 'f1']);
        expect(ids(null)).toEqual(['me', 'o2', 'f1']);
    });
    it('a manager is never asked: only their own name', () => {
        role = 'manager';
        expect(ids('r1')).toEqual(['me']);
    });
    it('office staff can choose too; no team list yet = just me', () => {
        role = 'office';
        expect(ids('r1')).toContain('m1');
        expect(givers('r1', [])).toHaveLength(1);
    });
});
