/* global console, document, window, performance */
// Runs the view on its own clock, as the page does: it settles, idles at a lower rate, rests when hidden and turns when
// dragged.
import { chromium } from '@playwright/test';

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || undefined,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 320, height: 240 } });
page.on('pageerror', (error) => console.log('pageerror', error.message));
page.on('console', (message) => message.type() === 'error' && console.log('error', message.text()));
await page.goto('http://localhost:4720/dev/scene.html?bare');
await page.waitForFunction(() => window.__ready, null, { timeout: 120000 });
const said = await page.evaluate(async () => {
  const view = window.__view;
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const draws = async (ms) => {
    const from = view.renderer.info.render.frame;
    await wait(ms);
    return view.renderer.info.render.frame - from;
  };
  const out = {};
  await view.settled();
  out.idlePerSecond = await draws(2000) / 2;
  window.__go('three');
  const start = performance.now();
  const flying = draws(1500);
  await view.settled();
  out.settledAfterMs = Math.round(performance.now() - start);
  out.sceneClockMs = Math.round(view.now);
  out.flyingPerSecond = Math.round(await flying / 1.5);
  // A hidden tab: nothing is drawn, and whoever waits goes on at once.
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
  window.__go('studio');
  document.dispatchEvent(new Event('visibilitychange'));
  const hiddenFrom = performance.now();
  await view.settled();
  out.hiddenSettledMs = Math.round(performance.now() - hiddenFrom);
  out.drawnWhileHidden = await draws(700);
  const picture = await view.snapshot('side');
  out.hiddenPictureKb = Math.round(picture.url.length / 1366);
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
  document.dispatchEvent(new Event('visibilitychange'));
  out.drawnAfterReturn = await draws(700);
  out.pixelRatio = view.renderer.getPixelRatio();
  out.prepared = view.diorama.shop.built.size;
  // Without motion nothing is drawn when nothing changes.
  view.setReducedMotion(true);
  while (view.dirty) {
    await wait(100);
  }
  await wait(300);
  out.reducedPerSecond = await draws(1500) / 1.5;
  view.setReducedMotion(false);
  return out;
});
console.log(JSON.stringify(said, null, 1));
const angles = () => page.evaluate(() => {
  const { around, above, distance } = window.__view.rig.pose;
  return [around, above, distance].map((value) => Math.round(value * 10) / 10);
});
const before = await angles();
await page.mouse.move(160, 120);
await page.mouse.down();
await page.mouse.move(230, 60, { steps: 6 });
await page.mouse.up();
await page.waitForTimeout(500);
const dragged = await angles();
await page.mouse.move(160, 120);
await page.mouse.down();
await page.mouse.move(160, -800, { steps: 12 });
await page.mouse.up();
await page.waitForTimeout(500);
const lowest = await angles();
await page.mouse.move(160, 120);
await page.mouse.wheel(0, -900);
await page.waitForTimeout(500);
const near = await angles();
await page.mouse.dblclick(160, 100);
await page.waitForTimeout(2500);
console.log('at first', before, 'dragged', dragged, 'dragged all the way down', lowest, 'wheel', near, 'home again', await angles());
await browser.close();
