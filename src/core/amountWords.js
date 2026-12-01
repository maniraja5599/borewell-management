// "Rupees Sixty-Two Thousand only" for the bill (bill-book style, 1 Dec 2026).
// Indian grouping: thousand, lakh, crore. Whole rupees only (bills are rounded).

const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
    'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function belowHundred(n) {
    if (n < 20) return ONES[n];
    const t = TENS[Math.floor(n / 10)];
    return n % 10 ? `${t}-${ONES[n % 10]}` : t;
}

function belowThousand(n) {
    const h = Math.floor(n / 100);
    const r = n % 100;
    return [h ? `${ONES[h]} Hundred` : '', r ? belowHundred(r) : ''].filter(Boolean).join(' ');
}

/** 62000 → "Sixty-Two Thousand"; 0 → "Zero". */
export function numberToIndianWords(value) {
    let n = Math.round(Math.abs(Number(value) || 0));
    if (n === 0) return 'Zero';
    const parts = [];
    const crore = Math.floor(n / 10000000); n %= 10000000;
    const lakh = Math.floor(n / 100000); n %= 100000;
    const thousand = Math.floor(n / 1000); n %= 1000;
    if (crore) parts.push(`${numberToIndianWords(crore)} Crore`);
    if (lakh) parts.push(`${belowHundred(lakh)} Lakh`);
    if (thousand) parts.push(`${belowHundred(thousand)} Thousand`);
    if (n) parts.push(belowThousand(n));
    return parts.join(' ');
}

/** 62000 → "Rupees Sixty-Two Thousand only". */
export function rupeesInWords(value) {
    return `Rupees ${numberToIndianWords(value)} only`;
}
