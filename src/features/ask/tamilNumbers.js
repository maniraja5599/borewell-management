// Numbers the way people say them in Tamil (owner, 30 Dec 2026: "speak like a person"): 45000 → நாப்பத்தஞ்சாயிரம், not the book word.
// Only for the human voice (askSpeak.js); what stands on the screen keeps its digits. Pure.
const ONES = ['பூஜ்யம்', 'ஒண்ணு', 'ரெண்டு', 'மூணு', 'நாலு', 'அஞ்சு', 'ஆறு', 'ஏழு', 'எட்டு', 'ஒம்பது', 'பத்து', 'பதினொண்ணு', 'பன்னெண்டு', 'பதிமூணு', 'பதினாலு', 'பதினஞ்சு', 'பதினாறு', 'பதினேழு', 'பதினெட்டு', 'பத்தொம்பது'];
const TENS = ['', '', 'இருபது', 'முப்பது', 'நாப்பது', 'அம்பது', 'அறுபது', 'எழுபது', 'எம்பது', 'தொண்ணூறு'];
const HUNDREDS = ['', 'நூறு', 'இருநூறு', 'முன்னூறு', 'நானூறு', 'ஐநூறு', 'அறுநூறு', 'எழுநூறு', 'எண்ணூறு', 'தொள்ளாயிரம்'];
const JOIN = { 'அ': '', 'ஆ': 'ா', 'ஏ': 'ே', 'எ': 'ெ', 'ஒ': 'ொ' }; // நாப்பத்த + அஞ்சு = நாப்பத்தஞ்சு

export function tamilNumber(n) {
    if (n < 20) return ONES[n];
    if (n < 100) {
        const ten = TENS[Math.floor(n / 10)]; const one = n % 10; if (!one) return ten;
        const stem = ten === 'தொண்ணூறு' ? 'தொண்ணூத்' : ten.replace(/து$/, 'த்'); const w = ONES[one];
        return w[0] in JOIN ? `${stem}த${JOIN[w[0]]}${w.slice(1)}` : `${stem}தி ${w}`;
    }
    if (n < 1000) { const h = HUNDREDS[Math.floor(n / 100)]; return n % 100 ? `${h.replace(/ூறு$/, 'ூத்தி').replace(/ரம்$/, 'ரத்தி')} ${tamilNumber(n % 100)}` : h; }
    if (n < 100000) {
        const k = Math.floor(n / 1000); const rest = n % 1000;
        const t = k === 1 ? 'ஆயிரம்' : k === 3 ? 'மூவாயிரம்' : /ொண்ணு$/.test(tamilNumber(k)) ? tamilNumber(k).replace(/ொண்ணு$/, 'ோராயிரம்') : tamilNumber(k).replace(/ு$/, 'ாயிரம்');
        return rest ? `${t.replace(/ரம்$/, 'ரத்து')} ${tamilNumber(rest)}` : t;
    }
    const [size, one, more] = n < 10000000 ? [100000, 'லட்சம்', 'லட்சத்து'] : [10000000, 'கோடி', 'கோடியே'];
    const many = Math.floor(n / size); const rest = n % size;
    return `${many === 1 ? 'ஒரு' : tamilNumber(many)} ${rest ? `${more} ${tamilNumber(rest)}` : one}`;
}

/** A whole sentence. Dates, bill numbers and times (digits with - / : between) stay for the voice to read. */
export const asTamilSays = (text) => String(text || '')
    .replace(/(?<![\d./:-])(\d{1,11})(?:\.(\d{1,3}))?(?![\d/:]|-\d|\.\d)(?=(\s+[஀-௿])?)/g, (all, whole, part, noun) => {
        const n = Number(whole); const w = tamilNumber(n);
        if (part && Number(part)) return /^50*$/.test(part) && n && n < 100 && w.endsWith('ு') ? `${w.slice(0, -1)}ரை` : `${w} புள்ளி ${[...part].map((d) => ONES[d]).join(' ')}`;
        return n === 1 && noun ? 'ஒரு' : w;
    })
    .replace(/ரூபாய்(?![஀-௿])/g, 'ரூபா');
