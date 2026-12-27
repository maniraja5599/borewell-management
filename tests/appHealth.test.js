// Problems without an error message (25 Dec 2026): closed by itself, stuck, a popup in the wrong place, a missing file.
import { describe, it, expect } from 'vitest';
import { cutOff, stuckText, waited, lookProblem, fileName } from '../src/cloud/appHealth.js';
import { cleanMessage } from '../src/cloud/errorLog.js';

describe('app health', () => {
    it('cut off = the mark is still there and fresh; left the normal way or days ago = nothing', () => {
        expect(cutOff({ t: 1000 }, 31000)).toBe(true);
        expect(cutOff({ t: 1000 }, 200000)).toBe(false);
        expect(cutOff({ t: 9000 }, 1000)).toBe(false); // the clock was changed
        for (const x of [null, {}, { t: 'x' }]) expect(cutOff(x, 5)).toBe(false);
    });
    it('closed by the person, but Chrome forgot to take the mark away (25 Dec 2026): nothing', () => {
        expect(cutOff({ t: 1000 }, 31000, 6000)).toBe(false);
        expect(cutOff({ t: 1000 }, 31000, 1000)).toBe(false);
        expect(cutOff({ t: 1000 }, 31000, 900)).toBe(true); // left before, opened again, then cut off
    });
    it('stuck: two lines only', () => expect([200, 2999, 3000, 7999, 8000, 60000].map(stuckText)).toEqual(['', '', 'Screen was stuck for 3 to 8 seconds', 'Screen was stuck for 3 to 8 seconds', 'Screen was stuck for 8 seconds or more', 'Screen was stuck for 8 seconds or more']));
    it('stuck counts only when the person was looking: not the time the phone kept the app asleep', () => {
        expect(waited(1200, 0)).toBe(true);            // open and on the screen since the start
        expect(waited(50000, 95000)).toBe(false);      // began before the app came back on the screen
        expect(waited(96000, 95000)).toBe(true);
        expect(waited(1200, Infinity)).toBe(false);    // in the background
    });
    it('the popup of 25 Dec 2026 (in the middle, page bright below) is found; a good one is not', () => {
        const s = { height: 926, width: 428, pageWidth: 428 };
        expect(lookProblem({ ...s, popup: { top: 141, bottom: 535, layerTop: 0, layerBottom: 540, low: true } })).toMatch(/bright/);
        expect(lookProblem({ ...s, popup: { top: 141, bottom: 535, layerTop: 0, layerBottom: 926, low: true } })).toMatch(/not at the bottom/);
        expect(lookProblem({ ...s, popup: { top: 300, bottom: 926, layerTop: 0, layerBottom: 926, low: true } })).toBe('');
        expect(lookProblem({ ...s, popup: { top: 200, bottom: 700, layerTop: 0, layerBottom: 926, low: false } })).toBe('');
        expect(lookProblem({ ...s, pageWidth: 470 })).toMatch(/wider/);
        expect(lookProblem(s)).toBe('');
    });
    it('file names stay the same over versions; the words come through the cleaner', () => {
        expect(fileName('https://drillrig.in/assets/main-p9ux88Y2.js?x=1')).toBe('main.js');
        expect(cleanMessage('File is missing: main.js')).toBe('File is missing: main.js');
        expect(cleanMessage(stuckText(4000))).toBe('Screen was stuck for 3 to 8 seconds');
    });
});
