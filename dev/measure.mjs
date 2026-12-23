/* global console, window, performance */
// Measures the scene: what a frame draws, and what it costs on the processor, apart from the drawing itself.
import { chromium } from '@playwright/test';

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || undefined,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 640, height: 480 } });
page.on('pageerror', (error) => console.log('pageerror', error.message));
await page.goto('http://localhost:4720/dev/scene.html?manual');
await page.waitForFunction(() => window.__ready, null, { timeout: 180000 });
for (const name of ['empty', 'studio', 'replay', 'twoBed', 'full']) {
  const said = await page.evaluate((plan) => {
    const view = window.__view;
    const { diorama, renderer, rig } = view;
    renderer.info.autoReset = false;
    window.__go('empty20');
    view.tick(9000);
    const built = performance.now();
    const loaded = window.__go(plan);
    const show = performance.now() - built;
    // The processor's share of the frames of the whole flight, without drawing them.
    const costs = [];
    const draw = renderer.render.bind(renderer);
    renderer.render = () => undefined;
    for (let i = 0; i < 330; i += 1) {
      const from = performance.now();
      view.tick(16.7);
      costs.push(performance.now() - from);
    }
    renderer.render = draw;
    view.tick(9000);
    renderer.info.reset();
    view.dirty = true;
    view.tick(16);
    const moving = { ...renderer.info.render };
    renderer.info.reset();
    view.dirty = false;
    view.tick(16);
    const idle = { ...renderer.info.render };
    costs.sort((a, b) => a - b);
    void diorama;
    void rig;
    return {
      loaded, showMs: Math.round(show), cpuMedianMs: Number(costs[165].toFixed(2)), cpuWorst5PercentMs: Number(costs[313].toFixed(2)),
      callsWithShadows: moving.calls, trianglesWithShadows: moving.triangles, callsIdle: idle.calls, trianglesIdle: idle.triangles,
      programs: renderer.info.programs.length, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures,
    };
  }, name);
  console.log(name, JSON.stringify(said));
}
await browser.close();
