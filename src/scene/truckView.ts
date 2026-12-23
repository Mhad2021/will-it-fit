// The truck on the page, as `TruckView` promises it (src/engine/contract.ts): it owns the canvas, the camera and the
// clock, draws a frame when something moves and few or none when nothing does, and takes the pictures the visitor's
// model gets to see.

import { Color, Mesh, NeutralToneMapping, PCFShadowMap, PlaneGeometry, Raycaster, ShaderMaterial, Vector2, WebGLRenderer } from 'three';
import { fontsReady } from '../app/fonts.ts';
import type { Ghost, Insets, LoadPlan, Snapshot, TruckView, TruckViewOptions, ViewAngle } from '../engine/contract.ts';
import { CATALOG, catalogItem } from '../engine/catalog.ts';
import type { CatalogKind } from '../engine/catalog.ts';
import { CameraRig } from './camera.ts';
import { Diorama } from './diorama.ts';
import { skyMap } from './lights.ts';
import { smooth } from './motion.ts';
import { listenToPointer } from './pointer.ts';
import { Photographer } from './snapshot.ts';
import { FAR, FRONT_END, NEAR } from './street.ts';
import { RAMP } from './truck/box.ts';

const MOST_PIXELS = 2;
// A machine that takes longer than this for a frame, on average over so many, gets fewer pixels to draw.
const SLOW_FRAME = 23;
const JUDGED = 45;
const FEWEST_PIXELS = 0.8;
// The longest step the clock takes in one frame, so a hiccup does not skip a flight. A machine that is always this slow
// gets longer ones, so it shows fewer pictures of the load but not a slower load.
const LONGEST_STEP = 90;
// A manual step longer than this many milliseconds is a jump.
const SKIP = 200;
// Frames a second when only the wind moves.
const IDLE_RATE = 30;

function makeRenderer(canvas: HTMLCanvasElement): WebGLRenderer {
  try {
    const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, stencil: true, powerPreference: 'high-performance' });
    renderer.toneMapping = NeutralToneMapping;
    renderer.toneMappingExposure = 1;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.setClearColor(new Color(0, 0, 0), 0);
    return renderer;
  } catch (cause) {
    throw new Error('This browser cannot draw 3D graphics (WebGL 2), so the truck cannot be shown.', { cause });
  }
}

// The soft shadow the slab throws on the page under it, which is see-through, so the page's own pattern shows in it.
function pageShadow(): Mesh<PlaneGeometry, ShaderMaterial> {
  const material = new ShaderMaterial({
    transparent: true, depthWrite: false, premultipliedAlpha: true,
    uniforms: { uHalf: { value: new Vector2(1, 1) } },
    vertexShader: 'varying vec2 vAt; void main() { vAt = position.xy * 2.0; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: /* glsl */ `
      uniform vec2 uHalf;
      varying vec2 vAt;
      void main() {
        vec2 out2 = abs( vAt ) * uHalf - ( uHalf - 150.0 );
        float gap = length( max( out2, 0.0 ) ) / 150.0;
        float alpha = 0.46 * pow( clamp( 1.0 - gap, 0.0, 1.0 ), 1.7 );
        gl_FragColor = vec4( vec3( 0.02, 0.05, 0.11 ) * alpha, alpha );
      }`,
  });
  const mesh = new Mesh(new PlaneGeometry(1, 1), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;
  return mesh;
}

class View implements TruckView {
  private readonly canvas: HTMLCanvasElement;
  private readonly options: TruckViewOptions;
  private readonly renderer: WebGLRenderer;
  private readonly sky: { dispose: () => void };
  private readonly diorama: Diorama;
  private readonly rig = new CameraRig();
  private readonly photographer: Photographer;
  private readonly under = pageShadow();
  private readonly ray = new Raycaster();
  private readonly watch: IntersectionObserver;
  private readonly unlisten: () => void;
  private readonly waiting: (() => void)[] = [];
  private now = 0;
  private last = 0;
  private request = 0;
  private reduced: boolean;
  private seen = true;
  private gone = false;
  private dirty = true;
  private drawn = false;
  private size = '';
  private pixels = MOST_PIXELS;
  private pace = { frames: 0, time: 0 };
  private usual = 16;
  private hover: { at: Vector2 | null; uid: string | null; due: boolean } = { at: null, uid: null, due: false };
  private errands: (() => boolean)[] = [];

  constructor(canvas: HTMLCanvasElement, options: TruckViewOptions) {
    this.canvas = canvas;
    this.options = options;
    this.reduced = options.reducedMotion ?? false;
    this.renderer = makeRenderer(canvas);
    const { texture, dispose } = skyMap(this.renderer);
    this.sky = { dispose };
    const small = Math.min(window.screen.width, window.screen.height) < 600;
    this.diorama = new Diorama(texture, Math.min(this.renderer.capabilities.maxTextureSize, small ? 2048 : 4096));
    this.diorama.scene.add(this.under);
    this.photographer = new Photographer(this.renderer, this.diorama);
    this.unlisten = listenToPointer(canvas, {
      turn: (dx, dy) => this.touch(() => this.rig.turn(dx, dy, this.now)),
      zoom: (by) => this.touch(() => this.rig.zoom(by, this.now)),
      home: () => this.look('home'),
      over: (at) => {
        this.hover = { ...this.hover, at, due: true };
        this.wake();
      },
    });
    this.watch = new IntersectionObserver(([entry]) => {
      this.seen = entry.isIntersecting;
      this.wake();
    });
    this.watch.observe(canvas);
    document.addEventListener('visibilitychange', this.onVisibility);
    canvas.addEventListener('webglcontextrestored', this.onRestored);
    this.resize();
    void fontsReady().then(() => {
      if (!this.gone) {
        this.diorama.repaint();
        this.touch(() => undefined);
      }
    });
    this.planErrands();
    this.wake();
  }

  private readonly onVisibility = () => {
    if (document.hidden) {
      // Nobody watches: whatever is on its way arrives, so a page that waits for it can go on.
      this.finish();
    }
    this.wake();
  };

  private readonly onRestored = () => this.touch(() => undefined);

  // Builds the furniture a visitor is likely to name while nothing else goes on, so the first load does not stutter.
  private planErrands(): void {
    if (!this.options.manualClock) {
      const looks = (kind: CatalogKind) => (CATALOG[kind].group === 'box' ? 40 : 1);
      this.errands = (Object.keys(CATALOG) as CatalogKind[]).flatMap((kind) => (
        Array.from({ length: looks(kind) }, (_, i) => () => this.diorama.shop.prepare(catalogItem(kind, `${kind} ${i}`)))
      ));
    }
  }

  private touch(change: () => void): void {
    change();
    this.dirty = true;
    this.wake();
  }

  private get moving(): boolean {
    return this.diorama.moving(this.now) || this.rig.travelling(this.now);
  }

  // Jumps to the end of everything that is under way.
  private finish(): void {
    if (this.moving) {
      this.now = Math.max(this.now, Math.min(this.diorama.cast.done, this.now + 20000)) + 3000;
    }
    this.report();
  }

  // Tells whoever waits that nothing moves.
  private report(): void {
    if (!this.moving) {
      this.waiting.splice(0).forEach((resolve) => resolve());
    }
  }

  // ---- What the page calls -------------------------------------------------------------------------------------------

  show(plan: LoadPlan, ghost?: Ghost | null): void {
    this.touch(() => {
      const before = this.diorama.outside;
      this.diorama.show(plan, ghost, this.now, this.reduced);
      if (this.diorama.outside !== before && !this.reduced) {
        this.rig.ease(this.now);
      }
    });
    if (document.hidden && !this.options.manualClock) {
      this.finish();
    }
  }

  settled(): Promise<void> {
    if (!this.moving || (document.hidden && !this.options.manualClock)) {
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      this.waiting.push(resolve);
    });
  }

  async snapshot(angle: ViewAngle): Promise<Snapshot> {
    await fontsReady();
    const picture = await this.photographer.take(angle);
    this.touch(() => undefined);
    return picture;
  }

  look(angle: ViewAngle): void {
    this.touch(() => this.rig.look(angle, this.now, this.reduced));
  }

  seal(on: boolean): void {
    this.touch(() => this.diorama.seal(on, this.now, this.reduced));
  }

  point(uid: string | null): void {
    this.touch(() => this.diorama.point(uid));
  }

  setReducedMotion(on: boolean): void {
    this.reduced = on;
    if (on) {
      this.finish();
    }
    this.wake();
  }

  resize(): void {
    const { clientWidth: width, clientHeight: height } = this.canvas;
    const ratio = Math.min(window.devicePixelRatio || 1, this.pixels);
    const size = [width, height, ratio].join();
    if (width === 0 || height === 0 || size === this.size) {
      return;
    }
    this.size = size;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(width, height, false);
    this.rig.resize(width, height);
    this.diorama.setScreen(width, height);
    // The canvas is blank after this, so it is drawn at once and never flickers.
    if (this.options.manualClock) {
      this.dirty = true;
    } else {
      this.touch(() => undefined);
      this.draw();
    }
  }

  setInsets(insets: Insets): void {
    // A panel that opens moves the truck aside. The first time there is nothing to move from.
    if (this.rig.setInsets(insets) && this.drawn && !this.reduced) {
      this.rig.ease(this.now);
    }
    this.touch(() => undefined);
  }

  tick(ms: number): void {
    this.now += ms;
    // Whoever skips ahead wants to see the light as it will be, not on its way there.
    this.draw(ms > SKIP);
    this.report();
  }

  dispose(): void {
    this.gone = true;
    cancelAnimationFrame(this.request);
    this.unlisten();
    this.watch.disconnect();
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.canvas.removeEventListener('webglcontextrestored', this.onRestored);
    this.photographer.dispose();
    this.diorama.dispose();
    this.under.geometry.dispose();
    this.under.material.dispose();
    this.sky.dispose();
    this.renderer.dispose();
    this.waiting.splice(0).forEach((resolve) => resolve());
  }

  // ---- The clock -----------------------------------------------------------------------------------------------------

  private wake(): void {
    if (this.request === 0 && !this.gone && !this.options.manualClock && this.seen && !document.hidden) {
      this.last = performance.now();
      this.request = requestAnimationFrame(this.frame);
    }
  }

  private readonly frame = (time: number) => {
    this.request = 0;
    if (this.gone || document.hidden || !this.seen) {
      return;
    }
    const passed = Math.max(0, time - this.last);
    const idle = !this.dirty && !this.moving && !this.diorama.pulsing;
    if (idle && this.reduced && !this.hover.due) {
      return;
    }
    if (!idle || passed > 1000 / IDLE_RATE - 4) {
      this.last = time;
      if (!idle) {
        this.judge(passed);
      }
      this.usual += (Math.min(passed, 1000) - this.usual) * 0.2;
      this.now += Math.min(passed, Math.max(LONGEST_STEP, this.usual * 1.4));
      this.draw();
      this.report();
      if (idle) {
        this.runErrand();
      }
    }
    this.request = requestAnimationFrame(this.frame);
  };

  // Lowers the resolution a step when the machine cannot keep up, and never raises it again, so it does not waver.
  private judge(passed: number): void {
    const { pace } = this;
    pace.frames += 1;
    pace.time += Math.min(passed, 200);
    if (pace.frames < JUDGED) {
      return;
    }
    const slow = pace.time / pace.frames > SLOW_FRAME;
    this.pace = { frames: 0, time: 0 };
    const ratio = this.renderer.getPixelRatio();
    if (slow && ratio > FEWEST_PIXELS) {
      this.pixels = Math.max(FEWEST_PIXELS, ratio * 0.8);
      this.resize();
    }
  }

  private runErrand(): void {
    while (this.errands.length > 0) {
      if (this.errands.shift()?.()) {
        return;
      }
    }
  }

  private draw(skipped = false): void {
    const { diorama, rig, renderer, now } = this;
    const { width, height } = rig.free;
    const roof = 1 - smooth(38, 56, rig.above);
    const shadows = diorama.apply(now, { wind: this.reduced ? 0 : 1, roof }) || this.dirty;
    rig.update(diorama.shot(rig.angle, width / height), now, this.reduced ? 0 : 1);
    const lit = diorama.light(now, roof, skipped);
    diorama.live(now, this.reduced);
    this.placeShadow();
    renderer.shadowMap.needsUpdate = shadows;
    renderer.render(diorama.scene, rig.camera);
    this.dirty = lit;
    this.drawn = true;
    if (this.hover.due) {
      this.findHover();
    }
  }

  private placeShadow(): void {
    const rear = -this.diorama.truck.size.length - RAMP - 30;
    const [wide, deep] = [FRONT_END - rear + 230, NEAR - FAR + 230];
    this.under.scale.set(wide, deep, 1);
    this.under.position.set((FRONT_END + rear) / 2 + 22, -74, (NEAR + FAR) / 2 - 14);
    this.under.material.uniforms.uHalf.value.set(wide / 2, deep / 2);
  }

  private findHover(): void {
    const { at } = this.hover;
    let uid: string | null = null;
    if (at) {
      this.ray.setFromCamera(at, this.rig.camera);
      uid = this.diorama.under(this.ray);
    }
    this.hover.due = false;
    if (uid !== this.hover.uid) {
      this.hover.uid = uid;
      this.options.onHover?.(uid);
    }
  }
}

export function createTruckView(canvas: HTMLCanvasElement, options: TruckViewOptions = {}): TruckView {
  return new View(canvas, options);
}
