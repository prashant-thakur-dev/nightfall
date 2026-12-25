/** Contact sheet of test screenshots: node scripts/sheet.mjs <out> <name> <name> ... */
import { pathToFileURL } from 'node:url';
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
const [out, ...names] = process.argv.slice(2);
const html = `<body style="margin:0;background:#444;display:grid;grid-template-columns:1fr 1fr;gap:4px">${names.map((n) => `<img src="${n}.png" style="width:100%">`).join('')}`;
writeFileSync('artifacts/sheet.html', html);
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 1700, height: 400 } });
await page.goto(pathToFileURL('artifacts/sheet.html').href);
await page.screenshot({ path: `artifacts/${out}.png`, fullPage: true });
await browser.close();
