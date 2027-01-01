import { describe, it, expect } from 'vitest';
import postcss from 'postcss';
import { oldPhoneCss, oldSelectors, withoutIs } from '../scripts/oldPhoneCss.mjs';

const run = (css) => postcss([oldPhoneCss()]).process(css, { from: undefined }).css.replace(/\s+/g, ' ').trim();
describe('style rules for an old Chrome', () => {
    it('writes :is() out, also twice in one selector', () => {
        expect(withoutIs('.a :is(.b, .c) p')).toEqual(['.a .b p', '.a .c p']);
        expect(withoutIs('html:is(.x, .y) :is(h1, h2)')).toEqual(['html.x h1', 'html.x h2', 'html.y h1', 'html.y h2']);
        expect(withoutIs('.x:is([data-id="a"], [data-id="b"])')).toEqual(['.x[data-id="a"]', '.x[data-id="b"]']);
    });
    it('leaves alone what would mean something else', () => {
        expect(withoutIs('.x:is(h2, p)')).toBe(null); expect(withoutIs('.x:is(.a .b, .c)')).toBe(null); expect(withoutIs('.x:not(:is(.a, .b))')).toBe(null);
    });
    it('a list keeps the selectors an old phone knows', () => {
        expect(oldSelectors('.a, .b:has(.c)')).toBe('.a'); expect(oldSelectors('.b:has(.c)')).toBe(''); expect(oldSelectors('.a, .b')).toBe('');
        expect(oldSelectors('.seg label:has(input:checked)')).toBe('.seg label.has-checked');
    });
    it('the copy stands before the rule, and dvh gets vh before it', () => {
        expect(run('.a:is(.b, .c) { color: red }')).toBe('.a.b, .a.c { color: red } .a:is(.b, .c) { color: red }');
        expect(run('.s { max-height: min(92dvh, 700px) }')).toBe('.s { max-height: min(92vh, 700px); max-height: min(92dvh, 700px) }');
        expect(run('.s { height: 100vh; height: 100dvh }')).toBe('.s { height: 100vh; height: 100dvh }');
    });
});
