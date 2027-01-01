// The microphone of Chittu (1 Jan 2027): what was heard is made ready, the files in parts, and the rules around them.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { wantOf } from '../src/features/ask/askWants.js';
import { addCount, waiting } from '../src/features/ask/askCount.js';
import { tidyHeard } from '../src/features/ask/voiceTidy.js';
import { canHear } from '../src/features/ask/voice.js';
import { micTrouble } from '../src/features/ask/voiceUi.js';
import { EAR, EAR_FAST, PACKS, PART, PAUSE, SPEAK, packOf, partsOf } from '../src/features/ask/voicePacks.js';

const rigs = [{ name: 'Rig 1' }, { name: 'Rig 2' }];
describe('tidyHeard', () => {
    it('the sentences heard on the owner\'s two phones', () => {
        for (const [a, b] of [
            ['ரிக் ஒன்ல டீசல் எவ்வளோ இருக்கு.', 'Rig 1-ல டீசல் எவ்வளோ இருக்கு'], ["Righ ஒண்ணுக்கு 800 ரூபீஸ் லன்ச் செலவு.'.", 'Rig 1-க்கு 800 ரூபீஸ் லன்ச் செலவு'],
            ['Firt One-ல டீசல் எவ்வளோ இருக்கு.', 'Rig 1-ல டீசல் எவ்வளோ இருக்கு'], ["Regu 1-க்கு 800 ரூபீஸ் லன்ச் செலவு.'", 'Rig 1-க்கு 800 ரூபீஸ் லன்ச் செலவு'],
            ['டிரிக் ஒன்ல டீசல்', 'Rig 1-ல டீசல்'], ['ரிக் ரெண்டுல டீசல்', 'Rig 2-ல டீசல்'], ['रिग एक में डीजल', 'Rig 1 में डीजल'], ["இந்த மாதம் எவ்வளோ லாபம்?'", 'இந்த மாதம் எவ்வளோ லாபம்?'], ['நாளைக்கு booking என்ன இருக்கு?', 'நாளைக்கு booking என்ன இருக்கு?']
        ]) expect(tidyHeard(a, rigs)).toBe(b);
    });
    it('everything else stays as it was said', () => {
        expect(tidyHeard('500 அடி போர் போட்டா எவ்வளோ ஆகும்', rigs)).toBe('500 அடி போர் போட்டா எவ்வளோ ஆகும்'); // போர் = a bore
        expect(tidyHeard('rig 7 diesel', rigs)).toBe('rig 7 diesel'); // no such rig
        expect(tidyHeard('rig 12 diesel', rigs)).toBe('rig 12 diesel');
        expect(tidyHeard('ரிக் ஒன்ல டீசல்', [{ name: 'Vel' }])).toBe('ரிக் ஒன்ல டீசல்');
        expect(tidyHeard('rig one', [{ name: 'Rig 1' }, { name: 'New 1' }])).toBe('rig one'); // two it could be
        expect(tidyHeard("Who has to pay me?'", [])).toBe('Who has to pay me?');
        expect(tidyHeard(" .'", rigs)).toBe(''); expect(tidyHeard(null)).toBe('');
    });
});
describe('the files', () => {
    it('parts: every byte once, none twice', () => {
        for (const f of [...PACKS, EAR, EAR_FAST, PAUSE]) {
            const l = partsOf(f, '/voice/'); let at = 0;
            for (const p of l) { expect(p.from).toBe(at); expect(p.to - p.from + 1).toBeLessThanOrEqual(PART); at = p.to + 1; }
            expect(at).toBe(f.size); expect(new Set(l.map((p) => p.key)).size).toBe(l.length);
        }
    });
    it('the files in git are the ones that are meant; the big ones are not in git', () => {
        for (const f of [EAR, EAR_FAST, PAUSE]) {
            const b = fs.readFileSync(`public/voice/${f.name}`); expect(b.length, f.name).toBe(f.size);
            expect(createHash('sha256').update(b).digest('hex').slice(0, 8)).toBe(f.name.match(/-([0-9a-f]{8})\./)[1]);
        }
        for (const f of PACKS) { expect(f.name).toContain(f.sha.slice(0, 8)); expect(fs.existsSync(`public/voice/${f.name}`)).toBe(false); }
        expect(SPEAK.map(([k]) => k)).toEqual(['ta', 'en', 'hi', 'te', 'kn', 'ml']); expect(packOf('ta')).toBe(packOf('te')); expect(packOf('xx')).toBe(null);
    });
    it('the service worker leaves them alone, and the workflow brings them', () => {
        expect(fs.readFileSync('public/sw.js', 'utf8')).toContain('/\\/voice\\//.test(url.pathname)) return;');
        expect('voice-pack'.startsWith('drillrig-v')).toBe(false); // the worker clears boxes that start like this
        const w = fs.readFileSync('.github/workflows/deploy.yml', 'utf8'); expect(w.indexOf('npm run build')).toBeLessThan(w.indexOf('node scripts/voiceFiles.mjs dist'));
    });
});
describe('around it', () => {
    it('a phone that cannot listen keeps the arrow', () => {
        const all = { navigator: { mediaDevices: { getUserMedia() {} }, deviceMemory: 4 }, AudioWorkletNode: 1, DecompressionStream: 1, caches: 1, Worker: 1, WebAssembly };
        expect(canHear(all)).toBe(true); expect(canHear({ ...all, AudioWorkletNode: undefined })).toBe(false); expect(canHear({ ...all, navigator: { ...all.navigator, deviceMemory: 1 } })).toBe(false);
        expect(canHear({ ...all, navigator: {} })).toBe(false); expect(canHear({ ...all, Capacitor: { getPlatform: () => 'ios' } })).toBe(true); // the iPhone app too (owner, 1 Jan 2027)
    });
    it('trouble in plain words', () => { expect(micTrouble({ name: 'NotAllowedError' })).toMatch(/switched off/); expect(micTrouble(new Error('memory'))).toMatch(/type it/); });
    it('a spoken question is counted as spoken', () => { expect(waiting(addCount({ days: {}, sent: {} }, { day: '2027-01-01', topic: 'due', lang: 'ta', voice: true }))[0]).toMatchObject({ topic: 'due', lang: 'ta', voice: true, n: 1 }); });
    it('"15 दिसंबर" is a day, not 15 rupees', () => {
        const know = { today: '2026-12-31', rigs, people: [], places: [], names: [] };
        for (const q of ['15 दिसंबर को हाजिरी बता दो', 'चिट्टू 15 दिसंबर को हाजिरी बता दो']) expect(wantOf(q, know)).toBe(null);
    });
});
