/* global console, process, window */
// Takes the contact sheet of every model: node dev/sheet.mjs <out.png> [width] [height] [query of sheet.html]
import { chromium } from '@playwright/test';

const [out, width = '1900', height = '1250', query = ''] = process.argv.slice(2);
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || undefined,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: Number(width), height: Number(height) } });
page.on('pageerror', (error) => console.log('pageerror', error.message));
await page.goto(`http://localhost:4720/dev/sheet.html?${query}`);
await page.waitForFunction(() => window.__sheet, null, { timeout: 180000 });
await page.screenshot({ path: out, timeout: 180000 });
console.log(JSON.stringify(await page.evaluate(() => window.__sheet)));
await browser.close();
