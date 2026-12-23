/* global console, document, process, window */
// Takes several pictures of the scene in one visit. Each argument after the folder is `name|script`: the script runs in
// the page, where `go`, `ghost`, `look`, `run` (milliseconds in steps) and `jump` are at hand, then the picture is taken.
//   node dev/tour.mjs /tmp/shots "query" 1440x900 "studio|go('studio');jump()" "rear|look('rear');jump()"
import { chromium } from '@playwright/test';

const [folder, query, size, ...stops] = process.argv.slice(2);
const [width, height] = size.split('x').map(Number);
const scale = Number(process.env.DPR ?? 1);
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || undefined,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale });
page.on('console', (message) => ['error', 'warning'].includes(message.type()) && !/GL Driver Message/.test(message.text()) && console.log(message.type(), message.text().slice(0, 1200)));
page.on('pageerror', (error) => console.log('pageerror', error.message, error.stack?.slice(0, 600)));
await page.goto(`http://localhost:4720/dev/scene.html?manual&${query}`);
await page.waitForFunction(() => window.__ready, null, { timeout: 180000 });
await page.evaluate(() => {
  Object.assign(window, {
    go: window.__go, ghost: window.__ghost, add: window.__add, look: (angle) => window.__view.look(angle),
    run: (ms, step = 100) => {
      for (let left = ms; left > 0; left -= step) {
        window.__view.tick(Math.min(step, left));
      }
    },
    jump: (ms = 9000) => {
      window.__view.tick(ms);
      window.__view.tick(1);
    },
    snap: async (angle) => {
      const { url } = await window.__view.snapshot(angle);
      const image = document.createElement('img');
      image.src = url;
      image.id = 'snap';
      image.style.cssText = 'position:fixed;left:0;top:0;width:1024px;height:768px;z-index:9';
      document.querySelector('#snap')?.remove();
      document.body.append(image);
      await image.decode();
      return url.length;
    },
  });
});
for (const stop of stops) {
  const at = stop.indexOf('|');
  const [name, script] = [stop.slice(0, at), stop.slice(at + 1)];
  const started = Date.now();
  const said = await page.evaluate(`(async () => { ${script} })()`);
  await page.screenshot({ path: `${folder}/${name}.png`, timeout: 180000 });
  console.log(name, said === undefined ? '' : JSON.stringify(said), `${Date.now() - started} ms`);
}
await browser.close();
