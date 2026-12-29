// What was typed stays when a page with small forms draws itself again: another kind was tapped, or a change came from
// another phone (owner, 29 Dec 2026: an amount was typed, a picture tapped, the amount was gone). By the id of the box.
//   const typed = typedStash(sheet.body);   after drawing: typed.back();   after Save, Cancel or another rig: typed.clear()
export function typedStash(root) {
    const kept = new Map();
    const note = (e) => { const i = e.target; if (i?.id && i.matches('input, textarea') && !/^(radio|checkbox|file)$/.test(i.type)) kept.set(i.id, i.value); };
    root.addEventListener('input', note);
    root.addEventListener('change', note); // the − and + beside a count (sheet.js countBox)
    return {
        back() {
            for (const [id, v] of [...kept]) {
                const i = root.querySelector(`#${CSS.escape(id)}`);
                if (!i || i.value === v) continue;
                i.value = v;
                i.dispatchEvent(new Event('input', { bubbles: true })); // the total beside it follows
            }
        },
        clear() { kept.clear(); }
    };
}
