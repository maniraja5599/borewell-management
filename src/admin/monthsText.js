/** What a payment is for: "12 months"; 0 = only the days till the last date of the other rigs (SQL 0078). */
export const monthsText = (n) => (Number(n) ? `${n} month${Number(n) === 1 ? '' : 's'}` : 'days till the last date');
