// A day, a week or a limit that is spelled wrong (owner, 30 Dec 2026): read wrong it would show a wrong number without a word. src/features/ask/askSpell.js
import { beforeAll, describe, expect, it } from 'vitest';
import { appSubject } from '../src/features/ask/askApp.js';
import { learn } from '../src/features/ask/askMath.js';
import { IDS, PACK } from '../src/features/ask/askModel.js';
import { readDays, understandAny } from '../src/features/ask/askSpell.js';
import { know as base } from '../scripts/ask-know.mjs';

const know = { ...base, subject: (t) => appSubject(t) };
beforeAll(() => learn(IDS, PACK));
const read = (q) => { const [u] = understandAny(q, know); return [u.sure ? u.id : `?${u.id}`, u.period?.from || '', u.period?.to || '']; };

describe('a day that is spelled wrong', () => {
    it.each([ // as on 29 Dec 2026
        ['who came tday', 'staff', '2026-12-29', '2026-12-29'], ['last mnt rent expense', 'spent', '2026-11-01', '2026-11-30'], ['how many bores laast wk', 'work', '2026-12-21', '2026-12-27'], ['last weak bores', 'work', '2026-12-21', '2026-12-27'],
        ['lest week rig 2 profit', 'profit', '2026-12-21', '2026-12-27'], ['nathu selavu evlo', 'spent', '2026-12-28', '2026-12-28'], ['ink selavu evlo', 'spent', '2026-12-29', '2026-12-29'], ['pone masam bore', 'work', '2026-11-01', '2026-11-30'],
        ['bores sice october', 'work', '2026-10-01', '2026-12-29'], ['net profit this fenancial yar', 'profit', '2026-04-01', '2027-03-31'], ['this munth profit', 'profit', '2026-12-01', '2026-12-31'], ['brs this month', 'work', '2026-12-01', '2026-12-31']
    ])('%s', (q, id, from, to) => expect(read(q)).toEqual([id, from, to]));
    it('a right word is not made into a day', () => {
        expect(read('fc expiring soon')).toEqual(['papers', '', '']); // not June
        expect(read('50000 mela yar tharanum')).toEqual(['due', '', '']); // yaar = who, not year
        expect(read('naalla neram eppo')).toEqual(['panchang', '', '']); // good, not tomorrow
        for (const q of ['are you free now', 'epdi mark panrathu', 'joli', 'intha rig', 'site list', 'who can work', 'drill rate']) expect(readDays(q)).toBe(q);
    });
    it('a limit keeps its number, a village its name, a bank stays a bank', () => {
        expect(understandAny('dues abv 50000', know)[0].limit).toEqual({ minAmt: 50000 });
        expect(understandAny('customers owing mote then 50000', know)[0].limit).toEqual({ minAmt: 50000 });
        expect(understandAny('bores in naamkkal', know)[0].places.map((p) => p.name)).toEqual(['Namakkal']);
        expect(read('baank balance')[0]).toBe('bank');
    });
    it('what was put right is said', () => expect(understandAny('last weak bores', know)[0].fixed).toEqual([{ from: 'weak', to: 'week' }]));
    it('the staff page reads the days the same way', () => { expect(readDays('nathu evlo velai')).toBe('nethu evlo velai'); expect(readDays('நேத்து வேலை')).toBe('நேத்து வேலை'); });
});
