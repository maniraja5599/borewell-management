// The picture of the front page: a block of earth cut open, the owner's lorry on it with the mast up, and the rod that goes as deep
// as the feet on the slider. The lorry is public/signin-lorry.webp in two layers (rig-body without the number
// plate, rig-mast), so the mast can stand up (owner, 27 Dec 2026).
// Ground = y 420, one foot = 0.29.
const band = [['#a8672f', 420], ['#8d4f22', 456], ['#c07a3a', 500], ['#8b8378', 552], ['#6d6c70', 600], ['#4f535b', 642]];
const wave = (y, k) => `M30 ${y}C120 ${y - 9 * k} 200 ${y + 10 * k} 300 ${y} S480 ${y - 9 * k} 560 ${y}`;
export const sceneSvg = () => `<svg class="fp-sc" viewBox="0 22 640 674" role="img" aria-label="A borewell lorry on a block of earth, the drill goes down to the feet you choose"><defs>
<clipPath id="fp-cf"><path d="M30 420H560V676Q560 686 550 686H40Q30 686 30 676z"/></clipPath><clipPath id="fp-cs"><path d="M560 420L628 352V608Q628 614 622 620L560 684z"/></clipPath>
<linearGradient id="fp-gt" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#a6dc5c"/><stop offset="1" stop-color="#5fb038"/></linearGradient><linearGradient id="fp-gh" x1="0" x2="1"><stop stop-color="#0c0a09"/><stop offset=".5" stop-color="#33271f"/><stop offset="1" stop-color="#0c0a09"/></linearGradient>
<linearGradient id="fp-gr" x1="0" x2="1"><stop stop-color="#8d979f"/><stop offset=".4" stop-color="#f4f8fa"/><stop offset="1" stop-color="#6d767e"/></linearGradient><linearGradient id="fp-gw" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#7fdcff"/><stop offset="1" stop-color="#1583d1"/></linearGradient><linearGradient id="fp-gl" x1="0" y1="0" x2="1" y2="0"><stop stop-color="#fff" stop-opacity=".2"/><stop offset="1" stop-color="#000" stop-opacity=".16"/></linearGradient></defs>
<ellipse cx="330" cy="682" rx="310" ry="14" fill="#021a10" opacity=".55"/>
<g clip-path="url(#fp-cf)">${band.map(([c, y], n) => `<path fill="${c}" d="${n ? wave(y, 1) : 'M30 420H560'}V780H30z"/>`).join('')}
<g transform="translate(0 112) scale(1 .74)"><g fill="#00000022"><path d="M210 494l26-7 13 13-20 10zM400 478l22-5 14 9-18 9zM300 560l34-8 17 15-30 10zM470 552l25-7 13 12-20 9zM230 628l33-6 20 14-34 11zM420 622l38-9 17 16-33 11zM300 690l37-8 20 15-36 11zM480 684l30-7 14 14-28 9z"/></g><g fill="#ffffff2b"><path d="M210 494l26-7 5 3-25 8zM300 560l34-8 6 4-33 9zM420 622l38-9 6 5-36 9zM300 690l37-8 6 4-35 9z"/></g></g>
<path fill="url(#fp-gw)" d="M30 562C120 553 200 573 300 563S480 554 560 562V578C480 569 400 587 300 578S120 569 30 578z"/><path fill="#ffffff80" d="M30 562C120 553 200 573 300 563S480 554 560 562V565C480 557 400 574 300 566S120 556 30 565z"/>
<path fill="url(#fp-gl)" d="M30 420H560V780H30z"/></g>
<g clip-path="url(#fp-cs)">${band.map(([c, y], n) => `<path fill="${c}" d="M560 ${y}L628 ${y - 68}V780H560z"/>`).join('')}<path fill="url(#fp-gw)" d="M560 562L628 494V510L560 578z"/><path fill="#00000052" d="M560 340H640V780H560z"/></g>
<path fill="url(#fp-gt)" d="M30 420L112 352H628L560 420z"/><path fill="#478f28" d="M30 420H560V428C540 434 530 426 512 432S470 426 450 433 410 427 390 433 340 426 320 433 270 427 250 433 205 426 185 433 140 427 120 433 60 427 30 431z"/><path fill="#2f6b1c" d="M560 420L628 352V360L560 429z"/>
<path fill="#1d4a1455" d="M108 412L150 372H560L600 392 530 416z"/>
<rect x="70" y="420" width="28" height="0" data-p="hole" fill="url(#fp-gh)"/><ellipse cx="84" cy="420" rx="17" ry="5" fill="#17100b"/>
<path fill="#2c6fd6" d="M66 418h5v26h-5zM97 418h5v26h-5z"/><path fill="#9cc3ff" d="M66 418h2v26h-2zM97 418h2v26h-2z"/>
<image href="./front/rig-body.webp" x="92" y="106" width="470" height="303"/>
<g class="fp-mast"><image href="./front/rig-mast.webp" x="60" y="10" width="170" height="346"/></g>
<g class="fp-rod"><path fill="#a86f00" d="M74 196h36v30H74z"/><path fill="#ffd21f" d="M74 196h28v30H74z"/><path fill="#fff6c2" d="M74 196h28v4H74z"/><rect x="80" y="226" width="8" height="202" fill="url(#fp-gr)"/><path fill="#3a4148" d="M77 226h14v10H77z"/></g>
<g class="fp-in"><rect x="80" y="418" width="8" height="0" data-p="rin" fill="url(#fp-gr)"/><g data-p="bit"><path fill="#3a4148" d="M75 -22h18v18H75z"/><path fill="#aeb8c0" d="M78 -22h5v18h-5z"/><path fill="#ffd21f" d="M73 -5h22l-3 9H76z"/></g>
<g data-p="flag"><path fill="#00000040" d="M108 -19h124a10 10 0 0 1 10 10v24a10 10 0 0 1-10 10H108L98 3z"/><path fill="#fff" d="M108 -23h122a10 10 0 0 1 10 10v24a10 10 0 0 1-10 10H108L98 -1z"/><text data-p="ftx" x="172" y="8" text-anchor="middle" font-size="27" font-weight="800" fill="#10231a">500 ft</text></g></g>
</svg>`;

/** The drill goes down to these feet. */
export function drillTo(svg, feet) {
    const y = 420 + feet * 0.29;
    const part = (n) => svg.querySelector(`[data-p="${n}"]`);
    part('hole').setAttribute('height', y - 416);
    part('rin').setAttribute('height', y - 436);
    part('bit').setAttribute('transform', `translate(0 ${y})`);
    part('flag').setAttribute('transform', `translate(0 ${y - 4})`);
    part('ftx').textContent = `${feet} ft`;
}
