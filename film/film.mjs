// Films the replay for the README, frame by frame: the page's clock stands still while a frame is taken, so the film
// is smooth on a machine with no graphics card. It plays both people of the replay, with a pointer drawn on the page.
//
//   npm run preview &   then   node film/film.mjs http://localhost:4711/ frames
//   ffmpeg -framerate 30 -i frames/%05d.jpg -pix_fmt yuv420p replay.mp4
//
// The browser is Playwright's own, or the one CHROMIUM names. FROM leaves out the frames before that one and gets past
// them quickly, so two runs side by side can each take a part of the film.

import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';

const [address = 'http://localhost:4711/', folder = 'frames', limit = '4000'] = process.argv.slice(2);
const FPS = 30;
const FRAME_MS = 1000 / FPS;
const FROM = Number(process.env.FROM ?? 0);
const SIZE = { width: Number(process.env.WIDTH ?? 1440), height: Number(process.env.HEIGHT ?? 810) };

await mkdir(folder, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || undefined,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: SIZE });
page.on('pageerror', (error) => console.error('page error:', error.message));

// The truck and the CSS animations follow the page's clock too: the page leaves the truck's own clock to `window.film`,
// and each animation is paused and moved on by the time that passed.
await page.addInitScript(() => {
  window.film = {};
  window.filmStep = (ms) => {
    window.film.view?.tick(ms);
    for (const animation of document.getAnimations()) {
      if (animation.playState === 'running') {
        animation.pause();
      }
      const { endTime } = animation.effect.getComputedTiming();
      const time = Number(animation.currentTime ?? 0) + ms;
      if (Number.isFinite(endTime) && time >= endTime) {
        animation.finish();
      } else {
        animation.currentTime = time;
      }
    }
  };
  // Lets the page run on without drawing the truck, but for the pictures the visitor's AI asks for.
  window.filmBlind = (on) => {
    const view = window.film.view;
    if (view && !view.sees) {
      const { renderer } = view;
      const render = renderer.render.bind(renderer);
      renderer.render = (scene, camera) => (view.sees() || renderer.getRenderTarget() ? render(scene, camera) : undefined);
    }
    if (view) {
      view.sees = () => !on;
      view.dirty = true;
    }
  };
  window.filmPointer = (x, y, pressed) => {
    let pointer = document.getElementById('film-pointer');
    if (!pointer) {
      pointer = document.createElement('div');
      pointer.id = 'film-pointer';
      pointer.innerHTML = '<svg width="30" height="36" viewBox="0 0 30 36"><path d="M3 2l22 17-10 1.4L21 32l-5 2.4L10.4 '
        + '22 3 28.6z" fill="#fff" stroke="#14233c" stroke-width="2.2" stroke-linejoin="round"/></svg>';
      Object.assign(pointer.style, { position: 'fixed', zIndex: 99, left: 0, top: 0, pointerEvents: 'none' });
      document.body.append(pointer);
    }
    pointer.style.transform = `translate(${x - 3}px, ${y - 2}px) scale(${pressed ? 0.86 : 1})`;
  };
});

await page.clock.install({ time: new Date() });
await page.goto(address, { waitUntil: 'load' });
// The fonts, the scene and the desk load on real time, with the clock moved along so their timers fire.
for (let tries = 0; tries < 60; tries += 1) {
  await page.clock.runFor(50);
  await new Promise((resolve) => setTimeout(resolve, 50));
}
// From here on time passes only as the frames are taken.
await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));

let frame = 0;
const pointer = { x: SIZE.width * 0.62, y: SIZE.height * 0.7 };

async function shoot(pressed = false) {
  await page.clock.runFor(FRAME_MS);
  await page.evaluate(([ms, x, y, down, blind]) => {
    if (blind !== null) {
      window.filmBlind(blind);
    }
    window.filmStep(ms);
    window.filmPointer(x, y, down);
  }, [FRAME_MS, pointer.x, pointer.y, pressed, frame <= FROM && FROM > 0 ? frame < FROM : null]);
  if (frame < FROM) {
    frame += 1;
    return;
  }
  const image = await page.screenshot({ type: 'jpeg', quality: 93 });
  await writeFile(`${folder}/${String(frame).padStart(5, '0')}.jpg`, image);
  frame += 1;
}

async function hold(seconds) {
  for (let count = 0; count < seconds * FPS; count += 1) {
    await shoot();
  }
}

// Films until `ready` says so, and no longer than `most` seconds.
async function until(ready, most) {
  for (let count = 0; count < most * FPS && frame < Number(limit); count += 1) {
    if (await ready()) {
      return true;
    }
    await shoot();
  }
  return false;
}

const ease = (part) => (part < 0.5 ? 4 * part ** 3 : 1 - (-2 * part + 2) ** 3 / 2);

async function click(locator) {
  const box = await locator.boundingBox();
  const from = { ...pointer };
  const to = { x: box.x + box.width * 0.56, y: box.y + box.height * 0.6 };
  const steps = Math.round(FPS * 0.75);
  for (let step = 1; step <= steps; step += 1) {
    const part = ease(step / steps);
    pointer.x = from.x + (to.x - from.x) * part;
    pointer.y = from.y + (to.y - from.y) * part;
    await shoot();
  }
  await hold(0.2);
  await shoot(true);
  await shoot(true);
  await locator.dispatchEvent('click');
  await shoot(true);
}

const seen = (selector) => () => page.locator(selector).count().then(Boolean);

await hold(1.6);
await click(page.getByRole('button', { name: 'Watch it load' }));
await until(seen('.phone-yes'), 70);
await hold(1.5);
await click(page.locator('.phone-yes'));
await until(seen('.aic-approval[data-state="pending"]'), 25);
await hold(1);
await click(page.locator('.aic-approval[data-state="pending"]').getByRole('button', { name: 'Approve', exact: true }));
await until(seen('.stage-again'), 20);
await hold(2.6);
console.log(`${frame} frames, ${(frame / FPS).toFixed(1)} s`);
await browser.close();
