import { defineConfig } from 'vite';
import { resolve } from 'path';
import { readFileSync } from 'fs';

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

export default defineConfig({
    // Relative paths so the build works on GitHub Pages under /borewell-management/
    base: './',
    // App version shown in Settings and on the sign-in page (src/config/version.js)
    define: {
        __APP_VERSION__: JSON.stringify(pkg.version),
        __APP_BUILD_DATE__: JSON.stringify(new Date().toISOString().slice(0, 10)),
        __APP_BUILD_ID__: JSON.stringify(BUILD_ID)
    },
    plugins: [versionJson()],
    build: {
        outDir: 'dist',
        // No public source maps: they would publish the full readable source on drillrig.in
        sourcemap: false,
        rollupOptions: {
            input: {
                main: resolve(import.meta.dirname, 'index.html'),
                dashboard: resolve(import.meta.dirname, 'dashboard.html'),
                admin: resolve(import.meta.dirname, 'admin.html')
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
