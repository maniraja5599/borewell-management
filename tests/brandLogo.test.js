import { describe, it, expect } from 'vitest';
import { splitWord, isLightColour } from '../src/ui/brandLogo.js';

describe('"DrillRig" shows as the logo', () => {
    it('finds the word, with its dot', () => {
        expect(splitWord('DrillRig v2.102.3')).toEqual([{ logo: true, text: 'DrillRig' }, ' v2.102.3']);
        expect(splitWord('Made with DrillRig.')).toEqual(['Made with ', { logo: true, text: 'DrillRig.' }]);
        expect(splitWord('Pay to DrillRig and DrillRig')).toHaveLength(4);
        expect(splitWord('No brand here')).toEqual(['No brand here']);
    });
    it('light text = dark screen = light logo', () => {
        expect(isLightColour('rgb(255, 255, 255)')).toBe(true);
        expect(isLightColour('rgba(240, 253, 244, 0.9)')).toBe(true);
        expect(isLightColour('rgb(17, 24, 39)')).toBe(false);
        expect(isLightColour('rgb(107, 114, 128)')).toBe(false);
        expect(isLightColour('')).toBe(false);
    });
});
