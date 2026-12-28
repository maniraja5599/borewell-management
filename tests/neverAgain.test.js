// Faults the owner saw on a real phone that a computer browser cannot show. Each has a line here, so it never comes back
// unseen (owner, 25 Dec 2026: "build so that no error I tell you comes again"). Others have their own test; see the list:
//   popup in the middle of the screen (iPhone)      kbFit.test.js, e2e/harness keyboardProblems() in popups + setupnext
//   ⌫ cleared the whole number                      numPad.test.js, e2e/numpad N3b2, e2e/drill D3c2
//   set-up: keyboard by itself, height jumps, Next  e2e/setupnext, setupNext.test.js (drawIcons)
//   an error with no message on people's phones     appHealth.test.js, e2e/health
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';

const css = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const js = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');
const walk = (dir) => readdirSync(new URL(`../src/${dir}`, import.meta.url), { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? walk(`${dir}/${f.name}`) : [`${dir}/${f.name}`]));

describe('never again', () => {
    it('iPhone date boxes keep to their place, in the app and in the admin pages', () => {
        for (const f of ['styles/notch.css', 'admin/admin.css']) {
            const rules = [...css(f).matchAll(/([^{}]*)\{([^{}]*)\}/g)].filter((m) => /(^|[\s,(])(input)?(:is\()?\[type="date"\]/.test(m[1])).map((m) => m[2]);
            expect(rules.some((r) => /-webkit-appearance: none/.test(r) && /min-width: 0/.test(r) && /max-width: 100%/.test(r)), f).toBe(true);
        }
    });
    it('no style makes the dark layer of a popup shorter than the screen while a keyboard is open', () => {
        const all = walk('styles').filter((f) => f.endsWith('.css')).map(css).join('\n');
        const layers = [...all.matchAll(/html\.(?:kb-fit|np-open)[^{}]*(?:overlay|backdrop)[^{}]*\{([^}]*)\}/g)].map((m) => m[1]);
        expect(layers.length).toBeGreaterThan(0);
        for (const r of layers) { expect(r).not.toMatch(/height:\s*var\(--kb-vh\)/); expect(r).not.toMatch(/bottom:\s*auto/); }
    });
    it('Google\'s own sign-in button cannot be seen through ours: 0.011 showed a faint second "Google" on both phones (28 Dec 2026)', () => {
        const r = css('styles/app.css').match(/\.sg-greal\s*\{([^}]*)\}/)[1];
        expect(+r.match(/opacity:\s*([\d.]+)/)[1]).toBeLessThanOrEqual(0.001);
    });
    it('icons are drawn only by drawIcons(): lucide draws every icon again, which made taps slow', () => {
        const bad = walk('.').filter((f) => f.endsWith('.js') && !/ui\/icon\.js$|admin\//.test(f)).filter((f) => /lucide\??\.createIcons\(/.test(js(f).replace(/\/\/.*$/gm, '')));
        expect(bad).toEqual([]);
    });
    it('asking for a new version never makes an error when there is no signal', () => {
        for (const f of walk('.').filter((x) => x.endsWith('.js'))) for (const m of js(f).matchAll(/\breg\??\.update\(\)(.{0,14})/g)) expect(m[1], f).toMatch(/^\)*\.catch\(/);
    });
});

// Owner, 25 Dec 2026: a country code in front of every number box, a copied number always goes in right.
describe('every number box is the one with the country code', () => {
    it('no form makes its own phone box', () => {
        const own = ['app', 'cloud', 'features', 'ui'].flatMap(walk).filter((f) => /\.js$/.test(f) && !/phoneBox\.js$/.test(f) && /type: 'tel'/.test(js(f)));
        expect(own).toEqual([]);
    });
});

// 25 Dec 2026: quick.css lost its last "}". Every style file after it then counted only on phones with "less motion":
// a big logo lay over the bottom bar on a real iPhone, while the computer's tests (less motion is on there) saw nothing.
describe('style files', () => {
    it('every { has its }, in each file', () => {
        const bad = [];
        for (const f of walk('.').filter((x) => x.endsWith('.css'))) {
            const s = css(f).replace(/"[^"\n]*"|'[^'\n]*'/g, '');
            let depth = 0; let low = 0;
            for (const c of s) { if (c === '{') depth++; else if (c === '}') { depth--; low = Math.min(low, depth); } }
            if (depth || low) bad.push(`${f}: ${depth}`);
        }
        expect(bad).toEqual([]);
    });
});

// 25 Dec 2026, seen on a real phone after the push: an empty yellow box in What's new ("phone-user" is only a 3D picture).
describe('line icons', () => {
    it('every icon name used is one of lucide 1.60 (tests/lucideNames.txt)', () => {
        const names = new Set(readFileSync(new URL('./lucideNames.txt', import.meta.url), 'utf8').trim().split(' '));
        const pascal = (n) => n.replace(/(\w)(\w*)(_|-|\s*)/g, (g, a, b) => a.toUpperCase() + b.toLowerCase()); // as lucide does it
        const pages = ['index.html', 'admin.html'].map((f) => [f, readFileSync(new URL(`../${f}`, import.meta.url), 'utf8')]);
        const bad = [];
        for (const [f, s] of [...walk('.').filter((x) => /\.(js|json)$/.test(x)).map((x) => [x, js(x)]), ...pages]) {
            for (const m of s.matchAll(/(?:\bicon\(|data-lucide="|"icon": ")['"]?([a-z0-9-]+)['"]/g)) if (!['rig', 'support'].includes(m[1]) && !names.has(pascal(m[1]))) bad.push(`${f}: ${m[1]}`);
        }
        expect(bad).toEqual([]);
    });
});

// 25 Dec 2026: Supabase refuses an UPDATE or DELETE without WHERE when the app calls it (pg safeupdate); the SQL editor and
// PGlite do not, so drillrig_expense_pics worked in every test and failed on the first phone.
describe('server functions', () => {
    it('no update or delete without its own WHERE', () => {
        const dir = new URL('../supabase/drillrig/', import.meta.url);
        const last = new Map();
        for (const f of readdirSync(dir).filter((x) => /^0\d+_.*\.sql$/.test(x)).sort()) {
            const s = readFileSync(new URL(f, dir), 'utf8');
            for (const m of s.matchAll(/create (?:or replace )?function\s+([\w.]+)\s*\([\s\S]*?\bas (\$\w*\$)([\s\S]*?)\2/gi)) last.set(m[1], [f, m[3]]);
        }
        expect(last.size).toBeGreaterThan(80);
        const bad = [];
        for (const [name, [f, body]] of last) {
            for (const st of body.replace(/--[^\n]*/g, '').replace(/'(?:[^']|'')*'/g, "''").split(';')) {
                for (const m of st.matchAll(/\bupdate\s+[\w.]+\s+(?:\w+\s+)?set\b|\bdelete\s+from\b/gi)) {
                    let depth = 0; let own = ''; // only this statement's own level: a WHERE inside brackets is another one's
                    for (const c of st.slice(m.index)) { if (c === '(') depth++; else if (c === ')') { if (--depth < 0) break; } else if (!depth) own += c; }
                    if (!/\bwhere\b/i.test(own)) bad.push(`${f} ${name}: ${own.trim().slice(0, 60)}`);
                }
            }
        }
        expect(bad).toEqual([]);
    });
});
