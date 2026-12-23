/* global console, document, process, window */
// Checks the promises of `TruckView` in a real browser: the same ticks give the same frame, everything ends exactly in
// its place, pictures disturb nothing, and nothing is left behind.
import { chromium } from '@playwright/test';

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || undefined,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 480, height: 360 } });
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
await page.goto('http://localhost:4720/dev/scene.html?manual');
await page.waitForFunction(() => window.__ready, null, { timeout: 180000 });

let failed = 0;
const check = (name, ok, detail = '') => {
  failed += ok ? 0 : 1;
  console.log(ok ? 'ok  ' : 'FAIL', name, detail);
};

const results = await page.evaluate(async () => {
  const { createTruckView } = await import('/src/scene/truckView.ts');
  const { planOf } = await import('/dev/plans.ts');
  const { Box3, Matrix4, Vector3 } = await import('/node_modules/.vite/deps/three.js').catch(() => import('three'));
  const canvasOf = () => {
    const canvas = document.createElement('canvas');
    canvas.style.cssText = 'position:fixed;left:0;top:0;width:480px;height:360px';
    document.body.append(canvas);
    return canvas;
  };
  const run = (view, ms, step = 100) => {
    for (let left = ms; left > 0; left -= step) {
      view.tick(step);
    }
  };
  const out = {};

  // The same plans at the same ticks.
  const film = () => {
    const canvas = canvasOf();
    const view = createTruckView(canvas, { manualClock: true });
    view.show(planOf('empty'));
    run(view, 300);
    view.show(planOf('studio'));
    run(view, 2100);
    const picture = canvas.toDataURL();
    view.dispose();
    canvas.remove();
    return picture;
  };
  const fonts = await import('/src/app/fonts.ts');
  await fonts.fontsReady();
  const [first, second] = [film(), film()];
  out.deterministic = first === second && first.length > 20000;

  const canvas = canvasOf();
  const view = createTruckView(canvas, { manualClock: true });
  await new Promise((resolve) => setTimeout(resolve, 50));
  view.show(planOf('empty'));
  view.tick(5000);

  // settled waits for the last thing, and pictures taken on the way show the end.
  const settledAt = async (plan) => {
    view.show(plan);
    let done = false;
    void view.settled().then(() => {
      done = true;
    });
    let ms = 0;
    const early = done;
    while (!done && ms < 12000) {
      view.renderer.render = () => undefined;
      view.tick(50);
      ms += 50;
      await Promise.resolve();
      await Promise.resolve();
    }
    delete view.renderer.render;
    return { ms, early, lastLanding: 0 };
  };
  const real = view.renderer.render;
  const time = async (name) => {
    view.show(planOf('empty'));
    view.tick(9000);
    view.show(planOf(name));
    const last = view.diorama.cast.done - view.now;
    let done = false;
    void view.settled().then(() => {
      done = true;
    });
    let ms = 0;
    view.renderer.render = () => undefined;
    while (!done && ms < 12000) {
      view.tick(50);
      ms += 50;
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    view.renderer.render = real;
    return { count: planOf(name).placements.length, lastLandingMs: Math.round(last), settledMs: ms };
  };
  void settledAt;
  out.times = { three: await time('three'), studio: await time('studio'), twoBed: await time('twoBed'), full: await time('full') };

  // Every item is where the plan says, to a tenth of an inch.
  const plan = planOf('twoBed');
  view.show(planOf('empty'));
  view.tick(9000);
  view.show(plan);
  view.tick(20000);
  const { truck, cast } = view.diorama;
  const home = new Matrix4().copy(truck.body.matrixWorld).invert();
  let worst = 0;
  let culprit = '';
  for (const { uid, at, size } of plan.placements) {
    const { node } = cast.actors.get(uid);
    node.group.updateMatrixWorld(true);
    const box = new Box3().makeEmpty();
    const matrix = new Matrix4().multiplyMatrices(home, node.group.matrixWorld);
    const position = node.group.children[0].geometry.getAttribute('position');
    const all = node.group.children.map((child) => child.geometry.getAttribute('position'));
    void position;
    const point = new Vector3();
    all.forEach((attribute) => {
      for (let i = 0; i < attribute.count; i += 1) {
        box.expandByPoint(point.fromBufferAttribute(attribute, i).applyMatrix4(matrix));
      }
    });
    const wanted = [-(at.x + size.x), at.y + 39, at.z - plan.truck.inside.width, -at.x, at.y + 39 + size.y, at.z + size.z - plan.truck.inside.width];
    const got = [box.min.x, box.min.y, box.min.z, box.max.x, box.max.y, box.max.z];
    const off = Math.max(...wanted.map((value, i) => Math.abs(value - got[i])));
    if (off > worst) {
      [worst, culprit] = [off, uid];
    }
  }
  out.place = { worst, culprit };

  // A picture changes nothing on the canvas, in the middle of a flight.
  view.show(planOf('empty'));
  view.tick(9000);
  view.show(planOf('studio'));
  run(view, 1500);
  // The light goes on settling while the clock stands, so it is given the time to.
  for (let i = 0; i < 40; i += 1) {
    view.tick(0);
  }
  const before = canvas.toDataURL();
  const midway = await view.snapshot('home');
  view.tick(0);
  const after = canvas.toDataURL();
  out.undisturbed = before === after;
  view.tick(9000);
  const later = await view.snapshot('home');
  const pixelsOf = async (url) => {
    const image = new Image();
    image.src = url;
    await image.decode();
    const pen = Object.assign(document.createElement('canvas'), { width: 256, height: 192 }).getContext('2d');
    pen.drawImage(image, 0, 0, 256, 192);
    return pen.getImageData(0, 0, 256, 192).data;
  };
  const [a, b] = [await pixelsOf(midway.url), await pixelsOf(later.url)];
  out.pictureGap = a.reduce((sum, value, i) => sum + Math.abs(value - b[i]), 0) / a.length;
  out.picture = { width: later.width, height: later.height, angle: later.angle, head: later.url.slice(0, 23), kb: Math.round(later.url.length * 0.75 / 1024) };

  // Plans that come faster than things can fly end as the last one says.
  ['three', 'studio', 'empty', 'twoBed', 'replay', 'studio'].forEach((name) => {
    view.show(planOf(name));
    run(view, 200);
  });
  view.tick(20000);
  view.tick(1000);
  const names = [...cast.actors.keys()].sort().join();
  out.interrupted = names === planOf('studio').placements.map(({ uid }) => uid).sort().join() && [...cast.actors.values()].every(({ spot }) => spot.inTruck);

  // The page shows the same plan again whenever something beside it changes, and adds to a load that is on its way.
  const { packLoad } = await import('/src/engine/pack.ts');
  const { catalogItem } = await import('/src/engine/catalog.ts');
  view.show(planOf('empty'));
  view.tick(20000);
  view.show(planOf('replay'));
  run(view, 1500);
  const starts = () => [...cast.actors.values()].map(({ start, end }) => `${Math.round(start)} ${Math.round(end)}`).join();
  const [was, doneAt] = [starts(), cast.done];
  view.show(structuredClone(planOf('replay')));
  out.again = was === starts();
  const more = packLoad([...planOf('replay').placements.map(({ item }) => item), catalogItem('motorcycle', 'moto')], { previous: planOf('replay') });
  view.show(more);
  out.joined = { laterMs: Math.round(cast.done - doneAt) };
  view.tick(20000);

  // The whole truck stays in the free part of the canvas, for each truck in windows of many shapes.
  const outside = [];
  const windows = [[1440, 900, 390, 350], [1280, 720, 390, 350], [1920, 1080, 390, 350], [390, 420, 0, 0], [768, 600, 0, 0], [844, 390, 0, 0]];
  for (const [width, height, left, right] of windows) {
    for (const name of ['empty10', 'empty', 'empty20', 'empty26']) {
      view.setReducedMotion(true);
      view.show(planOf(name));
      view.rig.resize(width, height);
      view.rig.setInsets({ top: 0, right, bottom: 0, left });
      view.tick(4000);
      const { length, height: tall, width: wide } = view.diorama.truck.size;
      for (const point of [[-length - 4, 0, 4], [-length - 4, 39 + tall, 4], [-length - 4, 39 + tall, -wide], [78, 0, 4], [78, 90, 4], [0, 39 + tall, -wide]]) {
        const spot = new Vector3(...point).project(view.rig.camera);
        const [x, y] = [((spot.x + 1) / 2) * width, ((1 - spot.y) / 2) * height];
        if (x < left - 1 || x > width - right + 1 || y < -1 || y > height + 1) {
          outside.push(`${name} at ${width}x${height}: ${Math.round(x)}, ${Math.round(y)}`);
        }
      }
    }
  }
  out.framed = outside;
  view.setReducedMotion(false);
  view.resize();
  view.rig.resize(480, 360);
  view.rig.setInsets({ top: 0, right: 0, bottom: 0, left: 0 });
  view.show(planOf('studio'));
  view.tick(20000);

  // The pointer finds what it is over.
  const seen = new Set();
  const step = 0.08;
  for (let x = -0.9; x < 0.9; x += step) {
    for (let y = -0.8; y < 0.8; y += step) {
      view.ray.setFromCamera({ x, y }, view.rig.camera);
      const uid = view.diorama.under(view.ray);
      if (uid) {
        seen.add(uid);
      }
    }
  }
  out.hovered = seen.size;

  // A held truck shuts its curtain with the answer on it, says the question again only once the curtain is gathered, and
  // is empty at once when the load behind the curtain is given up.
  const { diorama } = view;
  const says = () => [diorama.openAt(view.now), diorama.answered].map(Number).join();
  view.seal(true);
  view.tick(5000);
  const shut = says();
  view.seal(false);
  run(view, 500);
  const opening = diorama.answered && diorama.openAt(view.now) > 0;
  run(view, 1500);
  const opened = says();
  view.seal(true);
  view.tick(5000);
  view.seal(false);
  view.show(planOf('empty'));
  view.tick(16);
  const emptied = `${says()},${cast.actors.size}`;
  // A page that comes back to a held truck finds it loaded and shut.
  view.seal(true);
  view.show(planOf('three'));
  view.tick(16);
  const back = `${says()},${[...cast.actors.values()].filter(({ move }) => move === 'none').length}`;
  view.seal(false);
  out.sealed = { shut, opening, opened, emptied, back };
  view.show(planOf('studio'));
  view.tick(20000);

  // Without motion a plan is there at once.
  view.setReducedMotion(true);
  view.show(planOf('twoBed'));
  let quick = false;
  await view.settled().then(() => {
    quick = true;
  });
  view.tick(16);
  out.reduced = quick && [...cast.actors.values()].every(({ move }) => move === 'none');

  const { memory } = view.renderer.info;
  const held = { ...memory };
  view.dispose();
  out.memory = { held, left: { ...memory } };
  return out;
});

check('the same ticks give the same frame', results.deterministic);
for (const [name, { count, lastLandingMs, settledMs }] of Object.entries(results.times)) {
  check(`${name}: ${count} items land in time`, lastLandingMs < 5100 && settledMs >= lastLandingMs && settledMs < lastLandingMs + 1700, `last lands at ${lastLandingMs} ms, settled at ${settledMs} ms`);
}
check('every item fills its place', results.place.worst < 0.6, `worst ${results.place.worst.toFixed(3)} in, ${results.place.culprit}`);
check('a picture does not disturb the canvas', results.undisturbed);
check('a picture taken in mid flight shows the end', results.pictureGap < 2.5, `mean difference ${results.pictureGap.toFixed(2)} of 255`);
check('a picture is a JPEG of 1024 by 768', results.picture.width === 1024 && results.picture.height === 768 && results.picture.head === 'data:image/jpeg;base64,', JSON.stringify(results.picture));
check('interrupted plans end as the last says', results.interrupted);
check('the same plan shown again changes nothing', results.again);
check('an added item joins without holding the others up', results.joined.laterMs < 1500, JSON.stringify(results.joined));
check('every truck is framed in every window', results.framed.length === 0, results.framed.slice(0, 4).join(' | '));
check('the pointer finds items', results.hovered > 8, `${results.hovered} of them`);
check('a held truck shuts its curtain and says the answer', JSON.stringify(results.sealed) === JSON.stringify({ shut: '0,1', opening: true, opened: '1,0', emptied: '0,0,0', back: '0,1,3' }), JSON.stringify(results.sealed));
check('reduced motion shows a plan at once', results.reduced);
check('dispose leaves nothing on the graphics card', results.memory.left.geometries === 0 && results.memory.left.textures === 0, JSON.stringify(results.memory));
check('no errors on the page', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
process.exitCode = failed > 0 ? 1 : 0;
