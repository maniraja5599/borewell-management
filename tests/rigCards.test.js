// Which rate card each rig uses (23 Dec 2026).
import { describe, it, expect } from 'vitest';
import { hasRigCards, companyCard, cardOfRig, rigsOfCard, withRigs } from '../src/core/rigCards.js';
import { splitWord } from '../src/ui/brandLogo.js';

const cards = [{ id: 'reg', isDefault: true }, { id: 'kolli' }, { id: 's475', dia: '4.75"' }];
const rigs = ['r1', 'r2', 'r3'];
describe('rig cards', () => {
    it('not set yet', () => { for (const b of [undefined, {}, { rigCards: {} }, { rigCards: [] }, { rigCards: 'x' }]) expect(hasRigCards(b)).toBe(false); });
    it('one rig gets its own, the others keep the card that was in use', () => {
        const b = { rigCards: withRigs({}, cards, ['r2'], 'reg', { was: 'kolli' }) };
        expect(rigs.map((r) => cardOfRig(b, cards, r))).toEqual(['kolli', 'reg', 'kolli']);
        expect(rigsOfCard(b, cards, rigs, 'kolli')).toEqual(['r1', 'r3']);
        expect(cardOfRig(b, cards, 'new rig')).toBe('kolli');
    });
    it('all rigs: a rig added later has it too', () => expect(withRigs({ rigCards: { '*': 'reg', r2: 'kolli' } }, cards, rigs, 'kolli', { all: true })).toEqual({ '*': 'kolli' }));
    it('a deleted card or a card of one bore size falls back', () => {
        expect(cardOfRig({ rigCards: { '*': 'reg', r1: 'gone', r2: 's475' } }, cards, 'r1')).toBe('reg');
        expect(cardOfRig({ rigCards: { '*': 'gone', r2: 's475' } }, cards, 'r2')).toBe('reg');
        expect(companyCard({}, [])).toBe(null);
    });
    it('the brand given is not changed', () => { const b = { rigCards: { '*': 'reg' } }; withRigs(b, cards, ['r1'], 'kolli'); expect(b).toEqual({ rigCards: { '*': 'reg' } }); });
});
describe('the logo and file names', () => {
    it('a file name stays plain words, the word becomes the logo', () => {
        expect(splitWord('Saved DrillRig-All-bills-Dec.xlsx')).toEqual(['Saved DrillRig-All-bills-Dec.xlsx']);
        expect(splitWord('Made with DrillRig.').at(-1)).toMatchObject({ logo: true });
    });
});
