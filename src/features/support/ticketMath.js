// Help tickets: the words and rules without the screen (pure; tests/tickets.test.js). Server: supabase/drillrig/0056.
export const KINDS = [{ key: 'problem', label: 'Problem', ic: 'wrench' }, { key: 'idea', label: 'Idea', ic: 'sparkles' }, { key: 'question', label: 'Question', ic: 'headphones' }];
export const kindOf = (k) => KINDS.find((x) => x.key === k) || KINDS[0];
export const MAX = 1000;
/** Letters as the server counts them (a Tamil sign or an emoji is not two). */
export const letters = (t) => [...String(t || '').trim()].length;

/** What is wrong with these words, or '' when they can go. */
export function textProblem(t) {
    const n = letters(t);
    if (n < 3) return 'Write a few words first.';
    return n > MAX ? `It is ${(n - MAX).toLocaleString('en-IN')} letters too long.` : '';
}

/** "today, 4:10 PM" / "yesterday, 9:05 AM" / "20 Dec 2026", in India time. */
export function whenText(iso, now = Date.now()) {
    const t = Date.parse(iso);
    if (!Number.isFinite(t)) return '';
    const day = (x) => Math.floor((x + 330 * 60000) / 864e5);
    const ago = day(now) - day(t);
    if (ago > 1) return new Date(t).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
    const clock = new Date(t).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' }).toUpperCase();
    return `${ago === 1 ? 'yesterday' : 'today'}, ${clock}`;
}

/** The small word on the right of a ticket: [text, look]. */
export function chipOf(t) {
    if (t.news) return ['New answer', 'is-new'];
    if (t.state === 'done') return ['Closed', 'is-shut'];
    if (t.answered) return ['Answered', 'is-done'];
    return t.state === 'looking' ? ['Looking', 'is-look'] : ['Sent', ''];
}
/** The line under a ticket's words. */
export function lineOf(t, now) {
    const what = t.answered ? 'Answered' : t.state === 'done' ? 'Closed' : (t.says?.length || 0) > 1 ? 'You wrote' : 'Sent';
    return `${what === 'You wrote' && !t.mine ? 'Wrote' : what} ${whenText(t.last_at, now)}`;
}
/** "2 sent, 1 has an answer" for the row on Support. */
export function countLine(list) {
    const mine = list.filter((t) => t.mine);
    const news = mine.filter((t) => t.news).length;
    if (!mine.length) return list.length ? `${list.length} from your staff` : 'Nothing sent yet';
    return `${mine.length} sent${news ? `, ${news} ${news === 1 ? 'has' : 'have'} an answer` : ''}`;
}
/** A message a person can act on, for anything that went wrong while sending. */
export function failText(e, online = true) {
    if (e?.missing) return 'This opens after the next update. Please use WhatsApp for now.';
    if (!online || /fetch|network|abort|timed? ?out|load failed/i.test(e?.message || '')) return 'No signal. Your words are kept here. Tap Send when the signal comes.';
    return e?.message || 'It did not go. Try again.';
}
