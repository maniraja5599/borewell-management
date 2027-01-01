// What the phone heard, made ready to read (pure; owner's tests on both phones, 1 Jan 2027). It changes only two things: the stray dots
// and quotes at the end, and a rig's name that was heard as another word ("Righ 1-க்கு", "ரீக் ஒன்ல", "Firt One-ல" = Rig 1).
// "போர்" stays as it is: it is a bore.
const RIG = ['rigg?', 'righ', 'reg', 'regu', 'rik', 'rick', 'trick', 'trig', 'drig', 'firt', 'ரிக்', 'ரிக்கு', 'ரீக்', 'ரெக்', 'ரெகு', 'ரிகு', 'டிரிக்', 'ட்ரிக்', 'रिग', 'रीग', 'रिक', 'ट्रिक', 'ड्रिग', 'రిగ్', 'రిగ్గు', 'రిక్', 'ట్రిక్', 'ರಿಗ್', 'ರಿಗ್ಗು', 'ರಿಕ್', 'ಟ್ರಿಕ್', 'റിഗ്', 'റിഗ്ഗ്', 'റിക്', 'ട്രിക്'];
const NUM = {
    1: ['1', 'one', 'ஒன்று', 'ஒண்ணு', 'ஒன்னு', 'ஒன்', 'ஒண்', 'வன்', 'एक', 'वन', 'ఒకటి', 'వన్', 'ఒన్', 'ಒಂದು', 'ಒನ್', 'ವನ್', 'ഒന്ന്', 'വൺ', 'വണ്‍'],
    2: ['2', 'two', 'ரெண்டு', 'இரண்டு', 'டூ', 'दो', 'टू', 'రెండు', 'టూ', 'ಎರಡು', 'ಟೂ', 'രണ്ട്', 'ടൂ'],
    3: ['3', 'three', 'மூணு', 'மூன்று', 'த்ரீ', 'तीन', 'थ्री', 'మూడు', 'త్రీ', 'ಮೂರು', 'ತ್ರೀ', 'മൂന്ന്', 'ത്രീ'],
    4: ['4', 'four', 'நாலு', 'நான்கு', 'ஃபோர்', 'चार', 'फोर', 'నాలుగు', 'ఫోర్', 'ನಾಲ್ಕು', 'ಫೋರ್', 'നാല്', 'ഫോർ'],
    5: ['5', 'five', 'அஞ்சு', 'ஐந்து', 'ஃபைவ்', 'पांच', 'पाँच', 'फाइव', 'ఐదు', 'ఫైవ్', 'ಐದು', 'ಫೈವ್', 'അഞ്ച്', 'ഫൈവ്']
};
const WORDS = Object.entries(NUM).flatMap(([n, l]) => l.map((w) => [w, n])).sort((a, b) => b[0].length - a[0].length);
const AT = new RegExp(`(^|[\\s,])(?:${RIG.join('|')})[\\s-]+(${WORDS.map(([w]) => w).join('|')})(?![0-9])-?([^\\s,.?!]*)`, 'gi');
const numberIn = (name) => String(name).match(/\d+/g)?.join(' ') || '';

/** text → as it stands in the box. rigs = [{ name }]. */
export function tidyHeard(text, rigs = []) {
    const t = String(text || '').replace(/\s+/g, ' ').trim().replace(/([?!])?[\s.'’"`]+$/, '$1');
    return t.replace(AT, (all, before, word, end) => {
        if (/^[a-z]/i.test(word) && /^[a-z]/i.test(end)) return all; // "trick oneself"
        const n = WORDS.find(([w]) => w.toLowerCase() === word.toLowerCase())?.[1];
        const mine = rigs.filter((r) => numberIn(r.name) === n); if (mine.length !== 1) return all; // no such rig, or two that could be meant
        return `${before}${mine[0].name}${end ? `-${end}` : ''}`;
    });
}
