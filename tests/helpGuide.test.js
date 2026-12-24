import { describe, it, expect } from 'vitest';
import { HELP_TOPICS, HELP_GROUPS, MOST_ASKED, searchTopics } from '../src/features/help/helpTopics.js';
import { cmpVersion, newsToShow } from '../src/features/help/helpGuide.js';
import WHATS_NEW from '../src/features/help/whatsNew.json';
import { has3d } from '../src/ui/icons3d.js';
import pkg from '../package.json';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const GO = [null, 'notif', 'home', 'bill', 'sample', 'history', 'customers', 'agents', 'rates', 'company', 'theme', 'backup', 'support', 'team', 'vehicles', 'upi', 'refer', 'reports', 'menu', 'rates-slabs', 'rates-casing', 'rates-items'];

describe('help topics', () => {
    it('every topic is complete and in a known group, with a known "Show me"', () => {
        const groups = new Set(HELP_GROUPS.map((g) => g.id));
        const ids = new Set();
        for (const t of HELP_TOPICS) {
            expect(groups.has(t.group), t.id).toBe(true);
            expect(ids.has(t.id), t.id).toBe(false);
            ids.add(t.id);
            expect(t.title && t.short && t.icon, t.id).toBeTruthy();
            expect(t.steps.length, t.id).toBeGreaterThan(0);
            expect(t.steps.length, t.id).toBeLessThanOrEqual(6);
            expect(GO.includes(t.go) || /^page:[A-Z]/.test(t.go), t.id).toBe(true);
        }
        for (const g of HELP_GROUPS) expect(HELP_TOPICS.some((t) => t.group === g.id), g.id).toBe(true);
    });

    it('short: small steps on top, the rest in Good to know (owner, 24 Dec 2026)', () => {
        for (const t of HELP_TOPICS) {
            expect(t.title.length, t.id).toBeLessThanOrEqual(40);
            for (const s of t.steps) expect(s.length, `${t.id}: ${s}`).toBeLessThanOrEqual(120);
            for (const m of t.more || []) expect(m.length, `${t.id}: ${m}`).toBeLessThanOrEqual(260);
        }
        for (const [id, name] of MOST_ASKED) expect(HELP_TOPICS.some((t) => t.id === id) && name.length < 28, id).toBe(true);
        for (const g of HELP_GROUPS) expect(has3d(g.icon), g.id).toBe(true);
    });
    it('"Show me" pages are names of the Menu', () => {
        const menu = readFileSync('src/features/settings/menuTiles.js', 'utf8');
        for (const t of HELP_TOPICS.filter((x) => x.go?.startsWith('page:'))) for (const n of t.go.slice(5).split('|')) expect(menu.includes(`', '${n}', `), `${t.id}: ${n}`).toBe(true);
    });

    it('every topic explains with a worked example', () => {
        for (const t of HELP_TOPICS) {
            expect(typeof t.example, t.id).toBe('string');
            expect(t.example.length, t.id).toBeGreaterThan(30);
        }
    });

    // The guide must match the screens: every button / label a topic names has to exist in the app.
    // A renamed or removed screen fails here until its help topic is updated.
    it('every screen word a topic names is still in the app', () => {
        const files = [];
        const walk = (d) => readdirSync(d).forEach((f) => {
            const p = join(d, f);
            if (statSync(p).isDirectory()) walk(p);
            else if (/\.(js|html)$/.test(f) && !p.replace(/\\/g, '/').endsWith('help/helpTopics.js')) files.push(p);
        });
        walk('src');
        const app = [readFileSync('index.html', 'utf8'), ...files.map((f) => readFileSync(f, 'utf8'))].join('\n');
        for (const t of HELP_TOPICS) {
            expect(Array.isArray(t.ui), t.id).toBe(true);
            for (const w of t.ui) expect(app.includes(w), `${t.id}: "${w}"`).toBe(true);
        }
    });

    it('Rates topics match the Rates menu (Slab rates, Casing pipes, Other items)', () => {
        const ids = HELP_TOPICS.map((t) => t.id);
        for (const id of ['rates', 'new-rate', 'casing', 'other-items', 'grace']) expect(ids, id).toContain(id);
        expect(searchTopics('casing')[0].id).toBe('casing');
        expect(searchTopics('ms pipe').map((t) => t.id)).toContain('other-items');
        expect(searchTopics('slab ladder')[0].id).toBe('new-rate');
    });

    it('search finds by title first, also by Tanglish words, and needs every word', () => {
        expect(searchTopics('payment')[0].id).toBe('payment');
        expect(searchTopics('kaasu').map((t) => t.id)).toContain('payment');
        expect(searchTopics('vilai').map((t) => t.id)).toContain('rates');
        expect(searchTopics('new phone')[0].id).toBe('backup');
        expect(searchTopics('WhatsApp')[0].id).toBe('whatsapp');
        expect(searchTopics('zzzz')).toEqual([]);
        expect(searchTopics('  ')).toHaveLength(HELP_TOPICS.length);
    });
});

describe("what's new", () => {
    it('compares versions', () => {
        expect(cmpVersion('2.35.1', '2.36.0')).toBe(-1);
        expect(cmpVersion('2.36.0', '2.36.0')).toBe(0);
        expect(cmpVersion('2.10.0', '2.9.9')).toBe(1);
    });

    it('the running version has notes, newest first', () => {
        // The newest notes are for this release (x.y.0), so a feature release never ships without them.
        expect(WHATS_NEW[0].version).toBe(pkg.version.replace(/\.\d+$/, '.0'));
        for (let i = 1; i < WHATS_NEW.length; i++) expect(cmpVersion(WHATS_NEW[i - 1].version, WHATS_NEW[i].version)).toBe(1);
    });

    it('new user: nothing; old user first time: newest only; later: what came since', () => {
        const list = WHATS_NEW;
        expect(newsToShow({ seen: null, current: '2.36.0', bills: 0, list })).toEqual([]);
        expect(newsToShow({ seen: null, current: '2.36.0', bills: 5, list }).map((e) => e.version)).toEqual(['2.36.0']);
        expect(newsToShow({ seen: '2.35.1', current: '2.36.0', bills: 5, list }).map((e) => e.version)).toEqual(['2.36.0']);
        expect(newsToShow({ seen: '2.31.0', current: '2.36.0', bills: 5, list }).map((e) => e.version)).toEqual(['2.36.0', '2.35.0', '2.32.0']);
        expect(newsToShow({ seen: '2.36.0', current: '2.36.0', bills: 5, list })).toEqual([]);
        expect(newsToShow({ seen: '2.35.0', current: '2.35.1', bills: 5, list })).toEqual([]); // notes for a later version are not shown early
    });
});
