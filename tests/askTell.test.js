// What Chittu says in Hindi, Kannada, Telugu and Malayalam: every sentence of the answers has its row, with all its parts.
import { readFileSync } from 'node:fs';
import { parseAst } from 'vite';
import { beforeAll, describe, expect, it } from 'vitest';
import { FOLD, addSay, en, missing, sayIn, whenIn } from '../src/features/ask/askSay.js';
import { timesIn } from '../src/features/ask/askTime.js';
import { ideasIn, tokens } from '../src/features/ask/askMath.js';
import { askMine } from '../src/features/mywork/myAsk.js';
import hi from '../src/features/ask/tell/hi.js';
import kn from '../src/features/ask/tell/kn.js';
import te from '../src/features/ask/tell/te.js';
import ml from '../src/features/ask/tell/ml.js';

const ALL = { hi, kn, te, ml };
const SCRIPT = { hi: /[ऀ-ॿ]/, kn: /[ಀ-೿]/, te: /[ఀ-౿]/, ml: /[ഀ-ൿ]/ };
beforeAll(() => { for (const [l, d] of Object.entries(ALL)) addSay(l, d); });

/** The English of every say(…) in a file: plain ones, and en`…` with its small words written out ("{} is {} more than {}"). */
function sentences(file) {
    const src = readFileSync(new URL(`../src/features/${file}`, import.meta.url), 'utf8'); const out = [];
    const words = (e) => (e.type === 'ConditionalExpression' ? [e.consequent, e.alternate].flatMap(words) : e.type === 'Literal' && typeof e.value === 'string' ? [e.value] : ['{}']);
    const add = (n) => {
        if (n.type === 'Literal') { if (n.value) out.push([String(n.value)]); } else if (n.type === 'ConditionalExpression') { add(n.consequent); add(n.alternate); } else if (n.type === 'LogicalExpression') { add(n.left); add(n.right); } else if (n.type === 'TaggedTemplateExpression' || n.type === 'TemplateLiteral') {
            const t = n.quasi || n; const text = t.quasis.map((q) => q.value.cooked);
            if (n.type === 'TemplateLiteral' && t.expressions.length) { out.push([`no en\`…\`: ${text.join('{}')}`]); return; } // its parts would be lost
            // Each part is a small word of the key or a hole; one spelling of each written-out set must have a row.
            let list = [text[0]];
            t.expressions.forEach((e, i) => { const w = words(e).every((x) => x !== '{}' && FOLD.has(x)) ? words(e) : ['{}']; list = list.flatMap((a) => w.map((x) => a + x + text[i + 1])); });
            list.forEach((k) => out.push([k]));
        } };
    const walk = (n) => {
        if (!n || typeof n !== 'object') return;
        if (Array.isArray(n)) { n.forEach(walk); return; }
        if (n.type === 'CallExpression') {
            const name = n.callee.type === 'MemberExpression' ? n.callee.property.name : n.callee.name;
            const arg = name === 'say' ? n.arguments[0] : name === 'no' && n.arguments.length >= 3 ? n.arguments[1] : null; // no(x, en, tl, ta) = nothing found
            if (arg && arg.type !== 'SpreadElement') add(arg);
        }
        for (const k of Object.keys(n)) walk(n[k]);
    };
    walk(parseAst(src));
    return [...new Set(out.map(([k]) => k))];
}

describe('what Chittu says in four more languages', () => {
    it('has a row for every sentence of the answers', () => {
        for (const f of ['ask/askAnswers.js', 'ask/askThink.js', 'ask/askApp.js', 'ask/askDo.js', 'mywork/myAsk.js']) {
            const keys = sentences(f); expect(keys.length).toBeGreaterThan(30);
            // "{} is not entered {}." is written with its small word: "Diesel is not entered {}."
            const like = (k) => new RegExp(`^${k.split('{}').map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join(`(?:\\{\\}|${[...FOLD].filter(Boolean).map((x) => x.replace(/[.?]/g, '\\$&')).join('|')}|)`)}$`);
            for (const [l, d] of Object.entries(ALL)) expect([f, l, keys.filter((k) => !Object.hasOwn(d.rows, k) && !(k.includes('{}') && Object.keys(d.rows).some((r) => like(k).test(r))))]).toEqual([f, l, []]);
        }
    });
    it('has the same rows and times in all four, with every part in its place', () => {
        const keys = Object.keys(hi.rows); const times = Object.keys(hi.times);
        for (const [l, d] of Object.entries(ALL)) {
            expect([l, Object.keys(d.rows)]).toEqual([l, keys]);
            expect([l, times.filter((t) => !d.times[t])]).toEqual([l, []]);
            for (const [k, v] of Object.entries(d.rows)) {
                const n = (k.match(/\{\}/g) || []).length; const got = [...new Set(v.match(/\{\d\}/g) || [])].sort();
                expect([l, k, got]).toEqual([l, k, Array.from({ length: n }, (_, i) => `{${i + 1}}`)]);
                if (k !== '{} L' && /[a-z]{3}/i.test(k.replace(/\{\}/g, ''))) expect([l, k, SCRIPT[l].test(v)]).toEqual([l, k, true]);
            }
        }
    });
    it('says every time in the language', () => {
        const today = '2026-12-30'; missing.clear();
        const label = (q) => { const t = tokens(q); return timesIn(t, ideasIn(t).marks, today, new Set(), {}).period; };
        for (const q of ['today', 'yesterday', 'tomorrow', 'this week', 'last week', 'next week', 'this month', 'last month', 'next month', 'this year', 'last year', 'this financial year', 'last financial year', 'november', 'march', 'on 5 dec', 'dec 1 to 15', 'since november', 'last 3 months', 'last 10 days', 'last 2 weeks', 'next 5 days', '3 weeks ago', '2 months ago', 'monday', 'till now']) {
            const p = label(q); expect([q, Boolean(p)]).toEqual([q, true]);
            for (const l of Object.keys(ALL)) expect([q, l, whenIn(l, p)]).toEqual([q, l, expect.stringMatching(SCRIPT[l])]);
        }
        expect([...missing]).toEqual([]);
        expect(whenIn('hi', label('last 3 months'))).toBe('पिछले 3 महीने में');
        expect(whenIn('te', label('3 weeks ago'))).toBe('3 వారాల క్రితం');
    });
    it('puts the parts where the language wants them, and says English without a row', () => {
        expect(sayIn('hi')(en`${3} people have to pay ${'₹45,000'}`)).toBe('3 लोगों से ₹45,000 लेने हैं');
        expect(sayIn('kn')(en`${'x'} never written`)).toBe('x never written'); expect([...missing]).toEqual(['{} never written']);
        expect(sayIn('ta')(en`${1} a`, 'b', 'c')).toBe('c');
    });
    it('answers the staff in the language', () => {
        missing.clear();
        const d = { worker: { name: 'Ravi', joined: '2026-10-01' }, days: true, money: true, marks: [['2026-12-28', 'present'], ['2026-12-29', 'half'], ['2026-12-27', 'absent'], ['2026-12-25', 'holiday']], wages: [['2026-10-01', 700, 'day']], entries: [], told: [['2026-12-24', 'present', 'new']], start: '2026-12-01', since: '2026-12-01' };
        for (const [l] of Object.entries(ALL)) for (const id of ['balance', 'salary', 'days', 'given', 'leave', 'lastmoney', 'unmarked', 'rate', 'compare']) {
            const q = { hi: 'बताओ', kn: 'ಹೇಳಿ', te: 'చెప్పు', ml: 'പറയൂ' }[l];
            const { a } = askMine(d, q, '2026-12-30', { id });
            expect([l, id, a.head]).toEqual([l, id, expect.stringMatching(SCRIPT[l])]);
        }
        expect([...missing]).toEqual([]);
    });
});
