// How Chittu speaks (owner, 30 Dec 2026: "not slow, at normal speed, like a person"; of four samples "D"). Measured on Google's own sounds:
// its pause marks give a gap of 1.0 s, which sounds like reading, a full stop 0.45 s, a comma 0.1 to 0.25 s, as people talk. So the
// sentences of an answer run on with a comma; in a long answer every third one ends, to take a breath. A question stays a question.
// Pure, tested in tests/sayPace.test.js.
export const VOICE = 'Aoede'; // the voice the owner picked, the same in all six languages
export const RATE = 0.9; // the app plays it 1.3 times as fast, higher, like a small bird (src/features/ask/birdVoice.js): 1.17 in the end

export function paced(text: string): string {
    let n = 0;
    return String(text || '')
        .replace(/[[\]]/g, ' ')
        .replace(/\s+([.,!?;:।])/g, '$1')
        .replace(/([!?।])\./g, '$1')
        .replace(/([.,!?])\1+/g, '$1')
        .replace(/\s+/g, ' ').trim()
        .replace(/[.!।] (?=\S)/g, (end) => (++n % 3 ? ', ' : end));
}
