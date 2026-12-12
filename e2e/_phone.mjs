import puppeteer from 'puppeteer-core';
const b = await puppeteer.connect({ browserURL: 'http://localhost:9333', defaultViewport: null, protocolTimeout: 30000 });
const p = (await b.pages()).find((x) => x.url().includes('drillrig.in/index'));
const st = () => p.evaluate(() => ({ depth: document.getElementById('totalDepth')?.value, adv: document.getElementById('advancePaidAmount')?.value, chips: [...document.querySelectorAll('#advDiscChips .nb-ad-chip')].map((c) => c.innerText.replace(/\s+/g, ' ')), btn: document.getElementById('openBillPreviewBtn')?.innerText.replace(/\s+/g, ' ') }));
console.log('NOW', JSON.stringify(await st()));
await p.evaluate(() => { for (const id of ['advancePaidAmount', 'totalDepth']) { const e = document.getElementById(id); if (e.value === '5000' || e.value === '300') { e.value = ''; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); } } });
await new Promise((r) => setTimeout(r, 800));
console.log('CLEAN', JSON.stringify(await st()));
b.disconnect();
