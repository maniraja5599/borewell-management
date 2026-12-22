// Android phones and tablets: the page scrolls inside <body> (html.page-box in app.css), not as a document. The
// bottom bar then has nothing to move with, so it cannot jump up while scrolling (owner, 22 Dec 2026). Elsewhere
// (iPhone, computer) the window scrolls as before. Everything that reads or sets the scroll goes through here.
const boxed = () => !!document.documentElement?.classList?.contains('page-box') && window.innerWidth < 1100;
const box = () => (boxed() ? document.body : window);

export const pageTop = () => Math.round(boxed() ? document.body.scrollTop : window.scrollY || 0);
export const pageScrollTo = (opts) => box().scrollTo(opts);
export const pageScrollBy = (opts) => box().scrollBy(opts);
export function onPageScroll(fn) {
    window.addEventListener('scroll', fn, { passive: true });
    document.body.addEventListener('scroll', fn, { passive: true });
}
