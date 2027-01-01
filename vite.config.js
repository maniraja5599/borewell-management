import { Features } from 'lightningcss';
import { oldPhoneCss } from './scripts/oldPhoneCss.mjs';
import { lookCss } from './scripts/lookCss.mjs';
import { defineConfig } from 'vite';
import { resolve } from 'path';
import { readFileSync } from 'fs';
import { createHash } from 'crypto';
import { guideHtml } from './tools/guidePage.mjs';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf-8'));
// The newest "What's new" headline goes into version.json, so the "Update ready" pill can say what is new.
const news = JSON.parse(readFileSync(new URL('./src/features/help/whatsNew.json', import.meta.url), 'utf-8'));
const headline = news.find((e) => e.version === pkg.version)?.headline || '';
// One id per build. The app compares it with dist/version.json to know a newer build is live
// (src/pwa/updateNotice.js), even when package.json "version" was not bumped.
const BUILD_ID = String(Date.now());
const versionJson = () => ({
    name: 'drillrig-version-json',
    apply: 'build',
    generateBundle() {
        this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ version: pkg.version, build: BUILD_ID, headline }) });
    }
});

// Content-Security-Policy (8 Dec 2026 security pass): only our own code, the pinned CDN files (SRI),
// Google sign-in / analytics and our Supabase project may run or be reached. Inline scripts are
// allowed by their sha256, worked out here at build time, so an injected <script> never runs.
const SUPABASE = 'https://xfmienkhenkykgljprsk.supabase.co';
const csp = (hashes) => [
    "default-src 'self'",
    `script-src 'self' ${hashes.join(' ')} https://unpkg.com/lucide@1.60.0/ https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/ https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/ https://www.googletagmanager.com https://accounts.google.com https://apis.google.com https://www.gstatic.com`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://accounts.google.com",
    "font-src 'self' data: https://fonts.gstatic.com",
    "img-src 'self' data: blob: https:",
    `connect-src 'self' ${SUPABASE} ${SUPABASE.replace('https', 'wss')} https://*.google-analytics.com https://*.analytics.google.com https://www.google.com https://www.googletagmanager.com https://accounts.google.com https://unpkg.com https://cdnjs.cloudflare.com https://fonts.googleapis.com https://fonts.gstatic.com`,
    'frame-src https://accounts.google.com https://*.google.com',
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'"
].join('; ');
export const cspFor = (html) => {
    const hashes = [];
    for (const m of html.matchAll(/<script(?![^>]*src=)([^>]*)>([\s\S]*?)<\/script>/g)) {
        if (/type=["']?application\/ld\+json/i.test(m[1]) || !m[2].trim()) continue;
        // Browsers hash the script text with line ends turned into \n (a Windows checkout has \r\n).
        hashes.push(`'sha256-${createHash('sha256').update(m[2].replace(/\r\n?/g, '\n')).digest('base64')}'`);
    }
    return csp(hashes);
};
const cspMeta = () => ({
    name: 'drillrig-csp',
    apply: 'build',
    transformIndexHtml: {
        order: 'post',
        handler(html) {
            if (/http-equiv=["']Content-Security-Policy/i.test(html)) return html;
            return html.replace(/<head>/i, `<head>
    <meta http-equiv="Content-Security-Policy" content="${cspFor(html)}">`);
        }
    }
});

// Files the app asks for only later (the cloud part) are named in index.html too: the browser gets them when it is
// free, and public/sw.js keeps them with the page. Without this, an update opened with no signal had no cloud part.
const laterFiles = () => ({
    name: 'drillrig-later-files',
    apply: 'build',
    transformIndexHtml: {
        order: 'post',
        handler(html, ctx) {
            if (!/index\.html$/.test(ctx.filename) || !ctx.bundle) return html;
            const now = new Set();
            const add = (name) => { if (!now.has(name) && ctx.bundle[name]) { now.add(name); (ctx.bundle[name].imports || []).forEach(add); } };
            add(ctx.chunk.fileName);
            // With the files those need themselves: Chittu's page was kept but not its askStage.js, so an app opened from the
            // phone after a new version could not open Chittu ("File is missing: askStage.js", App errors, 31 Dec 2026).
            const later = new Set();
            const keep = (name) => { if (!now.has(name) && !later.has(name) && ctx.bundle[name]) { later.add(name); (ctx.bundle[name].imports || []).forEach(keep); } };
            [...now].flatMap((name) => ctx.bundle[name].dynamicImports || []).forEach(keep);
            return html.replace('</head>', `${[...later].map((f) => `  <link rel="prefetch" as="script" crossorigin href="./${f}">\n`).join('')}</head>`);
        }
    }
});

// drillrig.in/guide.html: the Help guide of the app, made new at every build.
const guidePage = () => ({
    name: 'drillrig-guide',
    apply: 'build',
    generateBundle() {
        const html = guideHtml();
        this.emitFile({ type: 'asset', fileName: 'guide.html', source: html.replace('<meta charset="utf-8">', `<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${cspFor(html)}">`) });
    }
});

export default defineConfig({
    // Relative paths so the build works on GitHub Pages under /borewell-management/
    base: './',
    // App version shown in Settings and on the sign-in page (src/config/version.js)
    define: {
        __APP_VERSION__: JSON.stringify(pkg.version),
        __APP_BUILD_DATE__: JSON.stringify(new Date().toISOString().slice(0, 10)),
        __APP_BUILD_ID__: JSON.stringify(BUILD_ID)
    },
    plugins: [versionJson(), laterFiles(), cspMeta(), guidePage()],
    css: { postcss: { plugins: [lookCss(), oldPhoneCss()] }, lightningcss: { exclude: Features.IsSelector } }, // its own copy of :is() would be stronger than the rule
    build: {
        outDir: 'dist',
        // No public source maps: they would publish the full readable source on drillrig.in
        sourcemap: false,
        // Keep the style rules an old phone needs (Chrome 87 is still in use, 1 Jan 2027): the default drops 100vh beside
        // 100dvh and joins rules with :is(), so the bottom bar and the popups lost their look there.
        cssTarget: ['chrome87', 'safari14.1', 'firefox91', 'edge88'],
        rollupOptions: {
            input: {
                main: resolve(import.meta.dirname, 'index.html'),
                dashboard: resolve(import.meta.dirname, 'dashboard.html'),
                admin: resolve(import.meta.dirname, 'admin.html'),
                book: resolve(import.meta.dirname, 'b/index.html') // customers ask for a bore: drillrig.in/b/?name-of-the-business
            }
        }
    },
    server: {
        port: 5173
    },
    test: {
        include: ['tests/**/*.test.js']
    }
});
