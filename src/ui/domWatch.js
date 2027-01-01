// "Do this with every box of that kind, as soon as it is on the page." Several parts of the app need it, and each of them
// used to search the whole page after every small change: on a big list and a slow phone that was a tenth of a second for
// every tap (1 Jan 2027). Now only what is new on the page is looked at.

/** The elements in this piece of the page (itself included) that fit `sel` (pure). */
export function within(node, sel) {
    if (node?.nodeType !== 1) return [];
    const inside = node.firstElementChild ? [...node.querySelectorAll(sel)] : [];
    return node.matches(sel) ? [node, ...inside] : inside;
}

/** take(element) for all that are there now and for every one that comes. `sel` must no longer fit an element that was taken. */
export function watchFor(sel, take) {
    const all = () => { for (const e of document.querySelectorAll(sel)) take(e); };
    let t = 0;
    new MutationObserver((list) => {
        let came = false;
        for (const m of list) for (const n of m.addedNodes) {
            if (n.nodeType !== 1) continue;
            came = true;
            if (n.isConnected) for (const e of within(n, sel)) if (e.matches(sel)) take(e);
        }
        // A box that got its kind only after it was put on the page: found a moment later, when the phone is quiet.
        if (came) { clearTimeout(t); t = setTimeout(all, 1200); }
    }).observe(document.body, { childList: true, subtree: true });
    all();
}
