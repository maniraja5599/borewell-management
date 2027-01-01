// The Menu in groups (owner pick A, 31 Dec 2026): which page stands under which heading, and in which order.
// menuTiles.js makes the pages; a page a person may not open is simply not there, and a group without pages is not shown.
export const GROUPS = [
    ['Daily work', ['Bookings', 'Customers', 'Staff', 'Work log', 'My work']],
    ['Money', ['Profit & Loss', 'Expenses', 'Agents', 'Dealers', 'Reports']],
    ['Rigs and stock', ['Rigs & vehicles', 'Rigs I hire', 'Stock']],
    ['Bill settings', ['Rates & slabs', 'Bill look', 'WhatsApp bill', 'Recycle bin']],
    ['My business', ['Company profile', 'Team', 'Phone alerts', 'App lock', 'Backup', 'Look of the app']],
    ['DrillRig', ['My plan', 'Refer and earn', 'Help guide', 'Support']] // and anything new without a place of its own
];
/** The work groups are also rows in the side menu of a computer; the others are inside Menu there. */
export const SIDE_GROUPS = ['Daily work', 'Money', 'Rigs and stock'];

/** [{ title }] in any order → [{ name, pages: [{ title }] }] in the order above. */
export function inGroups(pages) {
    const left = [...pages];
    const take = (t) => { const i = left.findIndex((p) => p.title === t); return i < 0 ? [] : left.splice(i, 1); };
    const out = GROUPS.map(([name, titles]) => ({ name, pages: titles.flatMap(take) }));
    out.at(-1).pages.push(...left);
    return out.filter((g) => g.pages.length);
}
