// What Chittu calls a new person (30 Dec 2026): the name of the Google account is typed in every way.
import { describe, expect, it } from 'vitest';
import { callName } from '../src/features/ask/welcomeChittu.js';

describe('callName', () => {
    it.each([['Ravi Kumar', 'Ravi'], ['RAVI KUMAR', 'Ravi'], ['ravi', 'Ravi'], ['K. Ravi', 'Ravi'], ['K.Ravi', 'Ravi'], ['M S Dhanasekar', 'Dhanasekar'], ['Mc Donald', 'Donald'], ['McKenzie', 'McKenzie'], ['ரவி குமார்', 'ரவி'], ['வே. செந்தில்', 'செந்தில்'],
        ['SRI MURUGAN BOREWELLS', 'Sri Murugan Borewells'], ['Vel Rigs', 'Vel Rigs'], ['SRI BALAJI MURUGAN BOREWELLS NAMAKKAL TAMILNADU', 'Sri Balaji Murugan Borewells'], ['Anbu 🚜', 'Anbu'], ['<b>Mani</b>', 'Mani'], ["D'Souza", "D'Souza"], ['R K', 'R'], ['Bo', 'Bo'], ['Siddharth', 'Siddharth'], ['Brigitte', 'Brigitte']])('%s → %s', (name, want) => {
        if (name === '<b>Mani</b>') { expect(callName({ name })).not.toMatch(/[<>]/); return; }
        expect(callName({ name })).toBe(want);
    });
    it('no name: the letters of the mail when they look like a name, else nothing', () => {
        expect(callName({ name: '', email: 'ravi.kumar99@example.com' })).toBe('Ravi');
        expect(callName({ name: '123', email: '9842712345@example.com' })).toBe(''); expect(callName({ email: 'srimuruganborewells@example.com' })).toBe(''); expect(callName({ email: 'ab1@x.in' })).toBe(''); expect(callName({})).toBe(''); expect(callName()).toBe('');
    });
    it('a very long name is cut', () => { expect(callName({ name: 'A'.repeat(200) }).length).toBeLessThanOrEqual(24); expect(callName({ name: 'Bore '.repeat(60) }).length).toBeLessThanOrEqual(40); });
});
