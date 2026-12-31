// The pace of supabase/functions/drillrig-say. The app does not use it since v2.157.0 (Chittu answers in writing only); phones with an older app still do.
import { describe, expect, it } from 'vitest';
import { RATE, VOICE, paced } from '../supabase/functions/drillrig-say/pace.ts';

describe('the pace', () => {
    it('the sentences run on, every third one ends; a question stays; no pause marks', () => {
        expect(paced('வணக்கம் ரவி! ரெண்டு போர் முடிஞ்சது. பாக்கி இல்ல.')).toBe('வணக்கம் ரவி, ரெண்டு போர் முடிஞ்சது, பாக்கி இல்ல.');
        expect(paced('a. b. c. d. e.')).toBe('a, b, c. d, e.');
        expect(paced('Is it so?. Yes ,  he paid...')).toBe('Is it so? Yes, he paid.'); expect(paced('ठीक है। . नकद')).toBe('ठीक है, नकद');
        expect(paced('Ravi [pause long] owes 7.5')).toBe('Ravi pause long owes 7.5'); expect(paced(null)).toBe('');
    });
    it('the voice the owner picked, not slower than a person', () => { expect(VOICE).toBe('Aoede'); expect(RATE).toBeGreaterThan(0.8); expect(RATE).toBeLessThan(1.25); });
});
