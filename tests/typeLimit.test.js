import { describe, it, expect } from 'vitest';
import { textLimit, digitLimit, tooLong } from '../src/ui/typeLimit.js';

const box = (o) => ({ tagName: 'INPUT', type: 'text', maxLength: -1, max: '', dataset: {}, ...o });
describe('how much a box takes', () => {
    it('its own maxlength wins, else by the kind of box', () => {
        expect(textLimit(box({ maxLength: 40 }))).toBe(40);
        expect([textLimit(box()), textLimit(box({ type: 'search' })), textLimit(box({ type: 'email' })), textLimit(box({ tagName: 'TEXTAREA', type: 'textarea' }))]).toEqual([100, 60, 120, 500]);
        expect(textLimit(box({ type: 'tel' }))).toBe(0); // the mobile box has its own rule
        expect(textLimit(box({ tagName: 'TEXTAREA', dataset: { limit: 'own' } }))).toBe(0);
        expect(textLimit(box({ readOnly: true }))).toBe(0);
    });
    it('digits: maxlength, else as many as its biggest number, else 9', () => {
        expect(digitLimit(box({ type: 'number', maxLength: 5, max: '99' }))).toBe(5);
        expect(digitLimit(box({ type: 'number', max: '2500' }))).toBe(4);
        expect(digitLimit(box({ type: 'number' }))).toBe(9);
    });
    it('one digit too many does not stay; an old long number can get shorter', () => {
        expect(tooLong('123456', '12345', 5)).toBe(true);
        expect(tooLong('12345.75', '12345.7', 5)).toBe(false);
        expect(tooLong('-12345', '-1234', 5)).toBe(false);
        expect(tooLong('1234567', '12345678', 5)).toBe(false);
        expect(tooLong('1.2345', '1.234', 5)).toBe(true);
    });
});
