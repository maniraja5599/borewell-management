// The pictures of the phone messages: public/msg/<name>.png, drawn from the app's own 3D pictures
// (src/ui/icons3d.js). Run again after a picture changes:  node scripts/message-pictures.mjs
import fs from 'node:fs';
import puppeteer from 'puppeteer-core';
import { svg3d, has3d } from '../src/ui/icons3d.js';
import { MESSAGE_PICS } from '../supabase/functions/drillrig-push/messages.js';

const out = new URL('../public/msg/', import.meta.url);
fs.mkdirSync(out, { recursive: true });
const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new' });
const page = await browser.newPage();
await page.setViewport({ width: 192, height: 192 });
for (const name of MESSAGE_PICS) {
    if (!has3d(name)) throw new Error(`No 3D picture "${name}"`);
    await page.setContent(`<style>html,body{margin:0;background:transparent}body{width:192px;height:192px;display:flex;align-items:center;justify-content:center}</style>${svg3d(name, 168)}`);
    fs.writeFileSync(new URL(`${name}.png`, out), await page.screenshot({ omitBackground: true }));
}
await browser.close();
console.log(`${MESSAGE_PICS.length} pictures`);
