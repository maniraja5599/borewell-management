import { describe, it, expect } from 'vitest';
import { HELP_TOPICS, HELP_GROUPS, searchTopics } from '../src/features/help/helpTopics.js';
import { cmpVersion, newsToShow } from '../src/features/help/helpGuide.js';
import WHATS_NEW from '../src/features/help/whatsNew.json';
import pkg from '../package.json';

const GO = [null, 'bill', 'sample', 'history', 'customers', 'agents', 'rates', 'company', 'theme', 'backup', 'support', 'team'];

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
            expect(GO.includes(t.go), t.id).toBe(true);
        }
        for (const g of HELP_GROUPS) expect(HELP_TOPICS.some((t) => t.group === g.id), g.id).toBe(true);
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
