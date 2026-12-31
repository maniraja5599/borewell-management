// Which Help topics fit what a person writes (src/features/help/helpMatch.js).
import { describe, it, expect } from 'vitest';
import { ASKS, answerText, artOf, findTopics, matchTopics, topicOf } from '../src/features/help/helpMatch.js';
import { HELP_TOPICS } from '../src/features/help/helpTopics.js';
import { has3d } from '../src/ui/icons3d.js';

const first = (s) => matchTopics(s)[0]?.id || '';
const all = (s) => matchTopics(s).map((t) => t.id);

describe('help while typing', () => {
    it.each([
        ['pdf varala', 'whatsapp'], ['customer ku bill whatsapp la pogala', 'whatsapp'], ['customerku billa anupanum', 'whatsapp'], ['The PDF is not going to the customer on WhatsApp.', 'whatsapp'],
        ['rate change panna mudiyala', 'rates'], ['new phone la bill ellam kanom', 'backup'], ['How do I add my manager to the app?', 'team'], ['GST bill epdi podanum', 'gst-bill'],
        ['payment epdi podanum', 'payment'], ['kaasu', 'payment'], ['bill design change pannanum', 'billlook'], ['bill colour maathanum', 'billlook'], ['app colour change', 'theme'], ['sambalam epdi podurathu', 'staff-wages'], ['diesel stock kammi aagala', 'diesel-tank'], ['signal illama bill poda mudiyuma', 'offline'],
        ['rendu bore ore bill la epdi podurathu', 'many-bores'], ['Re-bore bill?', 'rebore'], ['old bore deepen 200 feet', 'rebore'], ['bill number change pannanum', 'company'], ['en number maathanum', 'my-number'],
        ['notification varala', 'reminders'], ['qr code bill la varala', 'upiqr'], ['profit thappa iruku', 'profit'], ['excel la report venum', 'reports'], ['bill delete aagala', 'edit-bill'],
        ['பில் வாட்ஸ்அப் அனுப்ப முடியவில்லை', 'whatsapp'], ['ரேட் மாற்ற வேண்டும்', 'rates'], ['வரி பில்', 'gst-bill'],
        ['staff app epdi kudukurathu', 'staff-app'], ['aadhar number enga iruku', 'aadhaar'], ['search button enga iruku', 'find'],
        ['booking epdi podurathu', 'bookings'], ['tamil date calendar la varala', 'bookings'], ['how do I tell the price on the phone', 'quotation']
    ])('"%s" shows %s first', (s, id) => expect(first(s)).toBe(id));

    it('shows nothing when nothing really fits', () => {
        for (const s of ['', '   ', null, 'a', 'bill', 'app is slow', 'app hang aguthu', 'Super app', 'nalla iruku thank you', 'it is OK now', 'password forgot', 'zzzz qqq', '😀😀', '<b>', '(((', 'constructor toString __proto__']) expect(all(s), String(s)).toEqual([]);
    });
    it('two at most, never one that says less than the first', () => {
        expect(all('casing pipe stock epdi add pannurathu')).toEqual(['pipe-stock', 'casing']);
        expect(all('bill number change pannanum')).toEqual(['company']);
        for (const t of HELP_TOPICS) expect(matchTopics(t.steps.join(' ')).length, t.id).toBeLessThanOrEqual(2);
    });
    it('fast on the longest message', () => {
        const s = 'pdf varala rate change panna mudiyala '.repeat(26).slice(0, 1000); matchTopics(s);
        const t = performance.now(); for (let i = 0; i < 20; i++) matchTopics(s);
        expect((performance.now() - t) / 20).toBeLessThan(40);
    });
    it('every topic can be found by its own asks, and has a 3D picture', () => {
        expect(Object.keys(ASKS).sort()).toEqual(HELP_TOPICS.map((t) => t.id).sort());
        for (const t of HELP_TOPICS) {
            expect(has3d(artOf(t)), `${t.id}: ${artOf(t)}`).toBe(true);
            expect(ASKS[t.id].split('|').some((q) => first(q) === t.id), t.id).toBe(true);
        }
        expect(topicOf('whatsapp').title).toBe('Send a bill on WhatsApp'); expect(topicOf('gone')).toBeNull();
    });
});

describe('Help guide search', () => {
    it('whole sentences, Tamil letters and half words find something; an empty box shows all', () => {
        expect(findTopics('pdf varala')[0].id).toBe('whatsapp'); expect(findTopics('ரேட்')[0].id).toBe('rates'); expect(findTopics('paym')[0].id).toBe('payment'); expect(findTopics('casing')[0].id).toBe('casing');
        expect(findTopics('discount kudukka mudiyala staff ku')[0].id).toBe('askowner');
        expect(findTopics('  ')).toHaveLength(HELP_TOPICS.length); expect(findTopics('qqqzz')).toEqual([]);
        for (const q of ['bill', 'rate', 'stock']) { const ids = findTopics(q).map((t) => t.id); expect(new Set(ids).size).toBe(ids.length); }
    });
});

describe('ready answers', () => {
    it('steps with numbers, whole steps only, never longer than the server takes', () => {
        expect(answerText(topicOf('offline'))).toBe('Thank you for telling us. Please try this:\n1. Make and save bills as usual, even with no signal.\n2. When the phone gets signal again, DrillRig backs them up by itself.\nIf it is still not OK, write here again.');
        for (const t of HELP_TOPICS) { const a = answerText(t); expect([...a].length, t.id).toBeLessThanOrEqual(1000); expect(a, t.id).toMatch(/\n1\. .+\n(.|\n)*write here again\.$/); }
        const long = answerText({ steps: Array.from({ length: 6 }, () => 'x'.repeat(250)) });
        expect([...long].length).toBeLessThanOrEqual(1000); expect(long).toContain('More in Menu, Help guide.\nIf it is still');
    });
});
