// Help tickets: words and rules (src/features/support/ticketMath.js) and the phone messages.
import { describe, it, expect } from 'vitest';
import { chipOf, countLine, failText, letters, lineOf, textProblem, whenText } from '../src/features/support/ticketMath.js';
import { shownBy } from '../src/admin/ticketsPage.js';
import { alertMessage, joinAlerts } from '../supabase/functions/drillrig-push/messages.js';

describe('tickets', () => {
    it('needs a few words, 1,000 letters at most; Tamil and emoji count like on the server', () => {
        expect(textProblem('  a ')).toMatch(/few words/); expect(textProblem('')).toMatch(/few words/); expect(textProblem(null)).toMatch(/few words/);
        expect(textProblem('x'.repeat(1000))).toBe(''); expect(textProblem('x'.repeat(1012))).toBe('It is 12 letters too long.');
        expect(letters('😀😀😀')).toBe(3); expect(textProblem('😀'.repeat(1000))).toBe('');
    });
    it('times in India', () => {
        const now = Date.parse('2026-12-24T06:00:00Z'); // 11:30 AM
        expect(whenText('2026-12-24T05:50:00Z', now)).toBe('today, 11:20 AM');
        expect(whenText('2026-12-23T18:29:00Z', now)).toBe('yesterday, 11:59 PM');
        expect(whenText('2026-12-23T18:31:00Z', now)).toBe('today, 12:01 AM');
        expect(whenText('2026-12-20T05:50:00Z', now)).toBe('20 Dec 2026'); expect(whenText('x', now)).toBe('');
    });
    it('chips, lines and counts', () => {
        expect(chipOf({ news: true, state: 'done' })[0]).toBe('New answer'); expect(chipOf({ state: 'done' })[0]).toBe('Closed');
        expect(chipOf({ state: 'looking', answered: true })[0]).toBe('Answered'); expect(chipOf({ state: 'looking' })[0]).toBe('Looking'); expect(chipOf({ state: 'new' })[0]).toBe('Sent');
        expect(countLine([{ mine: true, news: true }, { mine: true }])).toBe('2 sent, 1 has an answer'); expect(countLine([])).toBe('Nothing sent yet'); expect(countLine([{ mine: false }])).toBe('1 from your staff');
        expect(lineOf({ last_at: '2026-12-20T05:50:00Z', state: 'new', says: [{}] }, Date.parse('2026-12-24T06:00:00Z'))).toBe('Sent 20 Dec 2026');
    });
    it('no signal keeps the words; an older server says WhatsApp; a reason from the server is shown', () => {
        expect(failText(new Error('Failed to fetch'))).toMatch(/kept here/); expect(failText(new Error('x'), false)).toMatch(/No signal/);
        expect(failText({ missing: true })).toMatch(/WhatsApp/); expect(failText(new Error('You sent 5 today.'))).toBe('You sent 5 today.');
    });
    it('admin filters', () => {
        const rows = [{ id: 1, state: 'new', kind: 'problem' }, { id: 2, state: 'looking', kind: 'idea' }, { id: 3, state: 'done', kind: 'idea' }];
        const ids = (f) => shownBy(rows, f).map((r) => r.id);
        expect([ids('open'), ids('problem'), ids('idea'), ids('question'), ids('done')]).toEqual([[1, 2], [1], [2], [], [3]]);
    });
    it('phone messages', () => {
        expect(alertMessage('ticket', { id: 14, kind: 'problem', step: 'new', business: 'Raju Borewells', text: 'PDF is empty' })).toMatchObject({ title: 'Problem · T-14', body: 'Raju Borewells · PDF is empty', url: './admin.html#tab=tickets', tag: 'ticket-14' });
        expect(alertMessage('ticket', { id: 14, step: 'not_yet', business: 'Raju' })).toMatchObject({ title: 'Not OK yet · T-14', body: 'Raju' });
        expect(alertMessage('ticket_answer', { id: 14, text: 'Fixed now.' })).toMatchObject({ title: 'DrillRig answered you', body: 'Fixed now.', url: './?ticket=14', tag: 'ticket-14' });
        expect(joinAlerts([1, 2, 3, 4, 5].map((id) => ({ kind: 'ticket', data: { id } })))).toHaveLength(5);
    });
});
