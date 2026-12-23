// A keypad key that works on finger-down (no wait for the finger to lift); mouse / keyboard still click.
export function fastBtn(b, fn) {
    b.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'mouse' || e.button > 0) return;
        e.preventDefault();
        b.classList.add('is-hit');
        setTimeout(() => b.classList.remove('is-hit'), 140);
        fn();
    });
    b.addEventListener('click', (e) => {
        if (e.detail > 0 && b.dataset.touched) return; // a finger: already done on finger-down
        fn();
    });
    b.addEventListener('touchstart', () => { b.dataset.touched = '1'; }, { passive: true });
    return b;
}
