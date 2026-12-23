// Small inline SVG icons (strings) for HTML built in JS: no lucide repaint needed.
// Size follows the font (1em) unless CSS sets it; colour is currentColor.

const line = (paths, extra = '') =>
    `<svg class="ui-ic" viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${extra}>${paths}</svg>`;

export const TRASH_SVG = line('<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="m6 6 1 14h10l1-14"/><path d="M10 11v6M14 11v6"/>');
