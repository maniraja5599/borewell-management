import { describe, it, expect } from 'vitest';
import { matchByName, matchByPhone, placeSuggestions } from '../src/features/customers/custSuggest.js';

const C = [
    { name: 'Ravi Kumar', phone: '+919876543210', village: 'Salem' },
    { name: 'Ravichandran', phone: '9443012345', village: 'Attur' },
    { name: 'S. Ravi', phone: '9842011223', village: 'Salem' },
    { name: 'Lakshmi', phone: '9790055667', village: 'Sankari' }
];
describe('Add Customer suggestions', () => {
    it('name: start of name first, then word start; 2+ letters', () => {
        expect(matchByName(C, 'r')).toEqual([]);
        expect(matchByName(C, 'ravi').map((c) => c.name)).toEqual(['Ravi Kumar', 'Ravichandran', 'S. Ravi']);
        expect(matchByName(C, 'zz')).toEqual([]);
    });
    it('mobile: exact 10-digit match first, prefix after 5 digits, +91 ignored', () => {
        expect(matchByPhone(C, '9876')).toEqual([]);
        expect(matchByPhone(C, '98765').map((c) => c.name)).toEqual(['Ravi Kumar']);
        expect(matchByPhone(C, '98765 43210')[0].name).toBe('Ravi Kumar');
    });
    it('place: most used first, filtered by what is typed, not the same word again', () => {
        expect(placeSuggestions(C, '')).toEqual(['Salem', 'Attur', 'Sankari']);
        expect(placeSuggestions(C, 'sa')).toEqual(['Salem', 'Sankari']);
        expect(placeSuggestions(C, 'salem')).toEqual([]);
    });
});
