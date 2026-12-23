import { describe, it, expect } from 'vitest';
import { mayFocus } from '../src/ui/focusSoon.js';

const box = (value = '') => ({ tagName: 'INPUT', value });
const page = { tagName: 'BODY' };

describe('the cursor goes to a box a moment later', () => {
    it('goes there when nothing happened in between', () => {
        const depth = box(); const site = box('Erode');
        expect(mayFocus(depth, { value: '', active: page }, page)).toBe(true);
        expect(mayFocus(depth, { value: '', active: site }, site)).toBe(true); // still in the box it came from
        expect(mayFocus(depth, { value: '', active: page }, depth)).toBe(true);
    });
    it('leaves the box alone when a digit was already typed', () => {
        const depth = box(); const was = { value: '', active: page };
        depth.value = '4';
        expect(mayFocus(depth, was, depth)).toBe(false);
    });
    it('does not pull the person out of another box', () => {
        expect(mayFocus(box(), { value: '', active: page }, box())).toBe(false);
        expect(mayFocus(null, { value: '', active: page }, page)).toBe(false);
    });
});
