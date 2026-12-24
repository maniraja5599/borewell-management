/**
 * A copy of a part of the page with its drawings. cloneNode copies a <canvas> empty, so the UPI QR was a white box
 * in the "Live bill" of a computer (owner, 24 Dec 2026). Every copy of the bill paper is made here.
 */
export function cloneDrawn(node) {
    const copy = node.cloneNode(true);
    const to = copy.querySelectorAll('canvas');
    node.querySelectorAll('canvas').forEach((from, i) => {
        try { if (from.width && from.height) to[i]?.getContext('2d')?.drawImage(from, 0, 0); } catch { /* leave it blank */ }
    });
    return copy;
}
