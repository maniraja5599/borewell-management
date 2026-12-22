// Company logo crop (owner, 2 Dec 2026: "correct ana crop vechu upload, ella device kum ore mari fit aaganum").
// After a logo is picked, this sheet lets the owner drag / pinch / zoom it inside a fixed frame
// (Square 1:1 or Wide 2:1). The saved image is always that exact shape and size, so the header chip,
// the Company card and the bill paper all show the same logo the same way on every phone and PC.
// Empty space around the logo stays transparent. Blank margins are trimmed automatically on open.
import { svg3d } from '../../ui/icons3d.js';

export const LOGO_FRAMES = {
    square: { label: 'Square', ratio: 1, outW: 384, outH: 384 },
    wide: { label: 'Wide', ratio: 2, outW: 512, outH: 256 },
};

/**
 * Box (in image pixels) around the part of the logo that is not blank: not transparent and not
 * near-white. Falls back to the whole image (e.g. a tainted canvas or an all-white picture).
 */
export function findContentBox(img, nw, nh) {
    const whole = { x: 0, y: 0, w: nw, h: nh };
    try {
        const scale = Math.min(1, 300 / Math.max(nw, nh));
        const w = Math.max(1, Math.round(nw * scale));
        const h = Math.max(1, Math.round(nh * scale));
        const c = document.createElement('canvas');
        c.width = w; c.height = h;
        const ctx = c.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(img, 0, 0, w, h);
        const d = ctx.getImageData(0, 0, w, h).data;
        let minX = w, minY = h, maxX = -1, maxY = -1;
        for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
                const i = (y * w + x) * 4;
                const a = d[i + 3];
                if (a < 16) continue;
                if (d[i] > 244 && d[i + 1] > 244 && d[i + 2] > 244) continue;
                if (x < minX) minX = x;
                if (x > maxX) maxX = x;
                if (y < minY) minY = y;
                if (y > maxY) maxY = y;
            }
        }
        if (maxX < 0) return whole;
        const pad = 1;
        minX = Math.max(0, minX - pad); minY = Math.max(0, minY - pad);
        maxX = Math.min(w - 1, maxX + pad); maxY = Math.min(h - 1, maxY + pad);
        return { x: minX / scale, y: minY / scale, w: (maxX - minX + 1) / scale, h: (maxY - minY + 1) / scale };
    } catch {
        return whole;
    }
}

/** Opens the crop sheet for an image data URL. onDone(dataUrl) gets a PNG of the framed logo. */
export function openLogoCropper(app, srcDataUrl, { onDone } = {}) {
    document.querySelector('.logo-crop-overlay')?.remove();
    const img = new Image();
    img.onerror = () => app.showToast?.('❌ Corrupted or invalid image file');
    img.onload = () => buildSheet(app, img, onDone);
    img.src = srcDataUrl;
}

function buildSheet(app, img, onDone) {
    // SVGs without width/height report 0 × 0
    const nw = img.naturalWidth || 512;
    const nh = img.naturalHeight || 512;
    const content = findContentBox(img, nw, nh);
    const esc = (v) => (app.escapeHtml ? app.escapeHtml(String(v ?? '')) : String(v ?? ''));
    const companyName = (app.brand?.companyName || '').trim() || 'Your Company';

    const overlay = document.createElement('div');
    overlay.className = 'logo-crop-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-labelledby', 'logoCropTitle');
    overlay.innerHTML = `
        <div class="logo-crop-sheet">
            <div class="lc-head">
                <span class="lc-pic" aria-hidden="true">${svg3d('image', 36)}</span>
                <div><h3 id="logoCropTitle">Fit your logo</h3>
                <p>Drag to move · pinch or slide to zoom</p></div>
                <button type="button" class="lc-x" aria-label="Close"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
            </div>
            <div class="lc-shape" role="radiogroup" aria-label="Logo shape">
                <button type="button" data-frame="square" role="radio"><span class="lc-ico sq"></span>Square</button>
                <button type="button" data-frame="wide" role="radio"><span class="lc-ico wd"></span>Wide</button>
            </div>
            <div class="lc-stage">
                <img class="lc-img" alt="" draggable="false">
                <div class="lc-frame"></div>
            </div>
            <div class="lc-zoom">
                <button type="button" class="lc-zbtn" data-z="-1" aria-label="Zoom out">−</button>
                <input type="range" class="lc-range" min="0" max="1000" step="1" aria-label="Zoom">
                <button type="button" class="lc-zbtn" data-z="1" aria-label="Zoom in">+</button>
                <button type="button" class="lc-fit">Fit</button>
            </div>
            <div class="lc-preview" aria-hidden="true">
                <span class="lc-pv-label">On the bill</span>
                <div class="lc-pv-row">
                    <canvas class="lc-pv-logo"></canvas>
                    <strong>${esc(companyName)}</strong>
                </div>
            </div>
            <div class="lc-actions">
                <button type="button" class="lc-cancel">Cancel</button>
                <button type="button" class="lc-save">Use this logo</button>
            </div>
        </div>`;

    const $ = (s) => overlay.querySelector(s);
    const stage = $('.lc-stage');
    const frameEl = $('.lc-frame');
    const imgEl = $('.lc-img');
    const range = $('.lc-range');
    const pv = $('.lc-pv-logo');
    imgEl.src = img.src;

    // State, in stage pixels: the image's top-left (x, y) and its scale s (stage px per image px).
    let frameKey = content.w / content.h >= 1.6 ? 'wide' : 'square';
    let S = 300; // stage size
    let fr = { l: 0, t: 0, w: 0, h: 0 };
    let s = 1, x = 0, y = 0, sMin = 0.1, sMax = 10;

    const layoutFrame = () => {
        S = stage.clientWidth || 300;
        const pad = Math.round(S * 0.07);
        const w = S - pad * 2;
        const h = Math.round(w / LOGO_FRAMES[frameKey].ratio);
        fr = { l: pad, t: Math.round((S - h) / 2), w, h };
        Object.assign(frameEl.style, { left: fr.l + 'px', top: fr.t + 'px', width: fr.w + 'px', height: fr.h + 'px' });
        overlay.querySelectorAll('.lc-shape button').forEach((b) => {
            const on = b.dataset.frame === frameKey;
            b.classList.toggle('on', on);
            b.setAttribute('aria-checked', on ? 'true' : 'false');
        });
    };

    // "Fit": the non-blank part of the logo fills the frame (whole logo visible, centred).
    const fit = () => {
        const sc = Math.min(fr.w / content.w, fr.h / content.h);
        sMin = Math.min(fr.w / nw, fr.h / nh, sc) * 0.5; // can shrink to add breathing room
        sMax = Math.max(sc * 8, sMin * 2);
        s = sc;
        x = fr.l + (fr.w - content.w * s) / 2 - content.x * s;
        y = fr.t + (fr.h - content.h * s) / 2 - content.y * s;
        render();
    };

    // Keep at least part of the logo inside the frame.
    const clamp = () => {
        const iw = nw * s, ih = nh * s;
        const m = 0.25; // at least a quarter of the frame stays covered when the logo is bigger
        x = Math.min(fr.l + fr.w - Math.min(iw, fr.w) * m, Math.max(fr.l - iw + Math.min(iw, fr.w) * m, x));
        y = Math.min(fr.t + fr.h - Math.min(ih, fr.h) * m, Math.max(fr.t - ih + Math.min(ih, fr.h) * m, y));
    };

    const sToRange = (v) => Math.round((Math.log(v / sMin) / Math.log(sMax / sMin)) * 1000);
    const rangeToS = (r) => sMin * Math.pow(sMax / sMin, r / 1000);

    const zoomAt = (ns, cx, cy) => {
        ns = Math.min(sMax, Math.max(sMin, ns));
        x = cx - ((cx - x) * ns) / s;
        y = cy - ((cy - y) * ns) / s;
        s = ns;
        render();
    };

    let raf = 0;
    const render = () => {
        clamp();
        imgEl.style.width = nw * s + 'px';
        imgEl.style.height = nh * s + 'px';
        imgEl.style.transform = `translate(${x}px, ${y}px)`;
        range.value = String(sToRange(s));
        if (!raf) raf = requestAnimationFrame(() => { raf = 0; drawPreview(); });
    };

    const drawInto = (canvas, outW, outH) => {
        canvas.width = outW;
        canvas.height = outH;
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, outW, outH);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        const k = outW / fr.w;
        ctx.drawImage(img, (x - fr.l) * k, (y - fr.t) * k, nw * s * k, nh * s * k);
    };

    const drawPreview = () => {
        const f = LOGO_FRAMES[frameKey];
        const h = 96; // drawn at 2× the 48px it shows at
        drawInto(pv, Math.round(h * f.ratio), h);
        pv.style.width = Math.round(48 * f.ratio) + 'px';
        pv.style.height = '48px';
    };

    // ---- Pointer: one finger drags, two fingers pinch ----
    const pts = new Map();
    let last = null; // { x, y, dist }
    const stagePt = (e) => { const r = stage.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const gesture = () => {
        const p = [...pts.values()];
        if (p.length === 1) return { x: p[0].x, y: p[0].y, dist: 0 };
        return { x: (p[0].x + p[1].x) / 2, y: (p[0].y + p[1].y) / 2, dist: Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) };
    };
    stage.addEventListener('pointerdown', (e) => {
        stage.setPointerCapture?.(e.pointerId);
        pts.set(e.pointerId, stagePt(e));
        last = gesture();
        e.preventDefault();
    });
    stage.addEventListener('pointermove', (e) => {
        if (!pts.has(e.pointerId)) return;
        pts.set(e.pointerId, stagePt(e));
        const g = gesture();
        if (last) {
            x += g.x - last.x;
            y += g.y - last.y;
            if (g.dist && last.dist) zoomAt((s * g.dist) / last.dist, g.x, g.y);
            else render();
        }
        last = g;
    });
    const up = (e) => { pts.delete(e.pointerId); last = pts.size ? gesture() : null; };
    stage.addEventListener('pointerup', up);
    stage.addEventListener('pointercancel', up);
    stage.addEventListener('wheel', (e) => {
        e.preventDefault();
        const p = stagePt(e);
        zoomAt(s * Math.exp(-e.deltaY * 0.0015), p.x, p.y);
    }, { passive: false });

    const centreZoom = (ns) => zoomAt(ns, fr.l + fr.w / 2, fr.t + fr.h / 2);
    range.addEventListener('input', () => centreZoom(rangeToS(Number(range.value))));
    overlay.querySelectorAll('.lc-zbtn').forEach((b) => b.addEventListener('click', () => centreZoom(s * (b.dataset.z === '1' ? 1.15 : 1 / 1.15))));
    $('.lc-fit').addEventListener('click', fit);
    overlay.querySelectorAll('.lc-shape button').forEach((b) => b.addEventListener('click', () => {
        if (b.dataset.frame === frameKey) return;
        frameKey = b.dataset.frame;
        layoutFrame();
        fit();
    }));

    const onResize = () => { const old = { ...fr }; layoutFrame(); if (old.w) { const k = fr.w / old.w; x = fr.l + (x - old.l) * k; y = fr.t + (y - old.t) * k; s *= k; sMin *= k; sMax *= k; render(); } };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    const close = () => {
        window.removeEventListener('resize', onResize);
        document.removeEventListener('keydown', onKey);
        overlay.remove();
    };
    window.addEventListener('resize', onResize);
    document.addEventListener('keydown', onKey);
    overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
    $('.lc-cancel').addEventListener('click', close);
    $('.lc-x').addEventListener('click', close);
    $('.lc-save').addEventListener('click', () => {
        const f = LOGO_FRAMES[frameKey];
        const out = document.createElement('canvas');
        drawInto(out, f.outW, f.outH);
        let dataUrl;
        try { dataUrl = out.toDataURL('image/png'); } catch { app.showToast?.('❌ Could not use this image'); return; }
        close();
        onDone?.(dataUrl);
    });

    document.body.appendChild(overlay);
    layoutFrame();
    fit();
    $('.lc-save').focus();
}
