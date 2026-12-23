// The scene itself: the street, the truck, the load and the light on them, all put where they belong at a given moment.
// It knows nothing of the canvas or the camera. Everything in it follows from the plans it was shown and the time, so
// asking for the moment `DONE` gives the picture as it will stand once all of it has settled.

import { Mesh, Scene, Vector3 } from 'three';
import type { DirectionalLight, Group, MeshStandardMaterial, Raycaster, Texture } from 'three';
import type { Ghost, LoadPlan, TruckSpec, ViewAngle } from '../engine/contract.ts';
import { TRUCKS } from '../engine/catalog.ts';
import type { Shot } from './camera.ts';
import { Cat } from './cat.ts';
import type { Actor, Burden } from './choreography.ts';
import { Choreography, DONE } from './choreography.ts';
import { Dust } from './dust.ts';
import { GhostView } from './ghost.ts';
import { ItemShop } from './items.ts';
import { labelTexture, paintLabels } from './labelPainter.ts';
import { SUN_FROM, sunLight } from './lights.ts';
import type { SharedUniforms } from './materials.ts';
import { dioramaMaterial, noiseTexture } from './materials.ts';
import { clamp, easeInOut, mix, ring, Spring, strike } from './motion.ts';
import { Outline } from './outline.ts';
import type { Block } from './skyLight.ts';
import { SkyLight } from './skyLight.ts';
import { crewKit, CURB, FAR, FRONT_END, NEAR, STEP, street } from './street.ts';
import { RAMP } from './truck/box.ts';
import { CAB } from './truck/cab.ts';
import { AXLE, DECK } from './truck/stretch.ts';
import type { BoxSize } from './truck/stretch.ts';
import { sizeOf, Truck } from './truck/truck.ts';

// How far the slab goes on behind the foot of the ramp.
const BEHIND = 30;
const SLIDE = 1150;
const TALLEST = 156;
// The light under the roof, beside that of the sun.
const LAMP = 0.62;
// With the roof off the walls still throw light on the load, and more of it.
const lampAt = (roof: number) => mix(0.95, LAMP, roof);

type Pair = [number, number];

export interface Conditions {
  // 1 for the wind of an idle scene, 0 for none.
  wind: number;
  // 0 takes the roof off.
  roof: number;
}

// How much of its box a thing fills, for the light around it. What is not here is solid.
const FILL: Record<string, number> = {
  dining_chair: 0.22, bar_stool: 0.15, office_chair: 0.35, side_table: 0.2, coffee_table: 0.35, dining_table: 0.25, desk: 0.45, bicycle: 0.1,
  motorcycle: 0.5, exercise_bike: 0.25, treadmill: 0.4, lawn_mower: 0.5, plant: 0.3, ping_pong_table: 0.45, crib: 0.6, golf_bag: 0.7, aquarium: 0.4,
  kayak: 0.6, armchair: 0.7, sofa: 0.75, loveseat: 0.75, sectional_long: 0.75, sectional_chaise: 0.7, grill: 0.6, headboard: 0.8,
};

export function emptyPlan(truck: TruckSpec = TRUCKS[1]): LoadPlan {
  const { length, height, width } = truck.inside;
  return { truck, placements: [], leftOut: [], usedCuFt: 0, truckCuFt: (length * height * width) / 1728, fill: 0, weight: 0, reach: 0 };
}

export class Diorama {
  readonly scene = new Scene();
  readonly sun: DirectionalLight;
  readonly uniforms: SharedUniforms;
  readonly shop: ItemShop;
  readonly truck: Truck;
  readonly cast: Choreography;
  plan: LoadPlan = emptyPlan();
  // What is only there for the visitor's eye, left out of a snapshot.
  private readonly extras: Mesh;
  private readonly cat: Cat;
  private readonly sky = new SkyLight();
  private readonly solid: MeshStandardMaterial;
  private readonly slab = street();
  private readonly dust = new Dust();
  private readonly ghost: GhostView;
  private readonly pointer = new Outline({ color: '#FFFFFF', width: 3.2, mark: 2 });
  private pointed: string | null = null;
  private readonly springs: Record<keyof BoxSize, Spring>;
  private curtain = { from: 0, to: 0, since: -DONE };
  // Whether the curtain is to stay shut over the load, and whether it says the answer now.
  private sealed = false;
  private answered = false;
  private lit = '';
  private sized = '';
  private solving = false;
  // The moment and the conditions the scene was last put at.
  private time = 0;
  private conditions: Conditions = { wind: 0, roof: 1 };
  // The light of the scene once settled, for pictures.
  private still: SkyLight | null = null;

  constructor(environment: Texture, shadowSize: number) {
    this.uniforms = {
      uNoise: { value: noiseTexture() }, uLabels: { value: labelTexture() }, uSky: { value: this.sky.texture }, uSkyLow: { value: this.sky.low },
      uSkySize: { value: this.sky.size }, uBoxLow: { value: new Vector3() }, uBoxHigh: { value: new Vector3() }, uLamp: { value: 1 }, uTime: { value: 0 },
    };
    this.solid = dioramaMaterial(this.uniforms);
    this.shop = new ItemShop(this.uniforms, this.solid);
    this.truck = new Truck(this.solid, this.uniforms);
    this.cast = new Choreography(this.shop, this.truck.body);
    this.ghost = new GhostView(this.shop, this.truck.body);
    this.sun = sunLight(shadowSize);
    this.scene.environment = environment;
    const ground = [new Mesh(this.slab.slab, this.solid), new Mesh(this.slab.details, this.solid)];
    ground.forEach((mesh, i) => {
      mesh.receiveShadow = true;
      mesh.castShadow = i === 0;
      mesh.frustumCulled = false;
    });
    this.extras = new Mesh(crewKit(), this.solid);
    this.extras.castShadow = true;
    this.extras.receiveShadow = true;
    this.cat = new Cat(this.solid);
    this.truck.body.add(this.cat.root);
    this.scene.add(...ground, this.extras, this.truck.root, this.cast.root, this.dust.mesh, this.ghost.root, this.pointer.group, this.sun, this.sun.target);
    const size = sizeOf(this.plan.truck);
    this.springs = { length: new Spring(size.length, 1.05, 0.56), height: new Spring(size.height, 1.3, 0.5), width: new Spring(size.width, 1.2, 0.6) };
    this.truck.paint(this.plan.truck, { answered: false });
  }

  // Paints what is lettered again, once the page's typefaces have loaded.
  repaint(): void {
    paintLabels(this.uniforms.uLabels.value.image as HTMLCanvasElement);
    this.uniforms.uLabels.value.needsUpdate = true;
    this.truck.paint(this.plan.truck, { answered: this.answered, force: true });
  }

  show(plan: LoadPlan, ghost: Ghost | null | undefined, now: number, cut: boolean): void {
    this.plan = plan;
    const size = sizeOf(plan.truck);
    const [length, height, width] = [this.springs.length, this.springs.height, this.springs.width];
    if (cut) {
      length.jump(size.length);
      height.jump(size.height);
      width.jump(size.width);
    } else {
      length.send(size.length, now);
      height.send(size.height, now + 110);
      width.send(size.width, now + 40);
    }
    this.ghost.show(ghost, plan, now);
    // Behind a shut curtain things come and go at once: nobody sees them.
    const unseen = this.openAt(now) < 0.05 && (this.sealed || plan.placements.length === 0);
    const open = this.drawCurtain(now, cut);
    this.letter(now);
    this.cast.show(plan, now, { ready: Math.max(now, this.curtain.since + (open ? SLIDE * 0.72 : 0)), cut: cut || unseen });
    this.point(this.pointed);
  }

  // Shuts the curtain over a load that is held, or opens it again.
  seal(on: boolean, now: number, cut: boolean): void {
    if (this.sealed !== on) {
      this.sealed = on;
      this.drawCurtain(now, cut);
      this.letter(now);
    }
  }

  // Opens the curtain where there is something to see behind it.
  private drawCurtain(now: number, cut: boolean): boolean {
    const open = !this.sealed && (this.plan.placements.length > 0 || this.ghost.inTruck);
    this.slide(open ? 1 : 0, now, cut);
    return open;
  }

  // What the curtain says: the question, or the answer once the truck is held. The words change while the cloth is
  // gathered, where nobody can read them.
  private letter(now: number): void {
    if (this.sealed) {
      this.answered = true;
    } else if (this.openAt(now) > 0.98 || this.plan.placements.length === 0) {
      this.answered = false;
    }
    this.truck.paint(this.plan.truck, { answered: this.answered });
  }

  private openAt(now: number): number {
    const { from, to, since } = this.curtain;
    return mix(from, to, easeInOut(clamp((now - since) / SLIDE)));
  }

  private slide(to: number, now: number, cut: boolean): void {
    if (this.curtain.to !== to) {
      // It closes only once the last thing is out.
      this.curtain = { from: this.openAt(now), to, since: cut ? -DONE : now + (to === 0 ? 650 : 60) };
    }
  }

  point(uid: string | null): void {
    this.pointed = uid;
    const actor = uid === null ? undefined : this.cast.actors.get(uid);
    this.pointer.around(actor ? (actor.node.group.children[0] as Mesh).geometry : null);
  }

  setScreen(width: number, height: number): void {
    this.pointer.setScreen(width, height);
    this.ghost.setScreen(width, height);
  }

  get pulsing(): boolean {
    return this.ghost.active;
  }

  // How much hangs outside the rear door, for the camera to notice a change.
  get outside(): number {
    return this.ghost.outside.reduce((sum, { x, y, z }) => sum + x * 3 + y * 5 + z * 7, 0);
  }

  // Whether anything but the wind is still moving.
  moving(now: number): boolean {
    const { length, height, width } = this.springs;
    const settled = this.cast.done + 1100;
    return now < settled || now < this.curtain.since + SLIDE + 700 || !length.still(now, 0.05) || !height.still(now, 0.05) || !width.still(now, 0.05);
  }

  // Puts everything where it is at this moment. Returns whether a shadow has moved.
  apply(now: number, conditions: Conditions): boolean {
    const { wind, roof } = conditions;
    Object.assign(this, { time: now, conditions });
    const size = { length: this.springs.length.at(now), height: this.springs.height.at(now), width: this.springs.width.at(now) };
    const sized = [size.length, size.height, size.width].map((value) => value.toFixed(2)).join();
    if (sized !== this.sized) {
      this.sized = sized;
      this.resize(size);
    }
    const seconds = Math.min(now, 1e7) / 1000;
    this.uniforms.uTime.value = seconds;
    const { front, rear } = rideOf(this.cast.burdens, now, { length: size.length, most: this.plan.truck.maxLoad });
    this.truck.setRide(front, rear);
    this.drape(now, wind, seconds);
    this.truck.setRoof(roof);
    this.uniforms.uLamp.value = lampAt(roof);
    this.cast.apply(now);
    this.dust.apply(this.cast.actors.values(), now);
    this.ghost.apply(now);
    const loading = now < this.cast.done && [...this.cast.actors.values()].some(({ move, end }) => move === 'in' && now < end);
    // It flashes twice as the curtain shuts over a held load, as a car does when it locks.
    const locked = now - this.curtain.since - SLIDE;
    const locking = this.sealed && locked > 0 && locked < 760 && locked % 380 < 190;
    this.truck.setBlink(locking || (loading && seconds % 0.76 < 0.4) ? 1 : 0);
    const actor = this.pointed === null ? undefined : this.cast.actors.get(this.pointed);
    if (actor) {
      this.pointer.group.matrix.copy(actor.node.group.matrix);
      this.pointer.group.matrixWorldNeedsUpdate = true;
    }
    return this.moving(now);
  }

  private drape(now: number, wind: number, seconds: number): void {
    const open = this.openAt(now);
    // The hem is where the rail was a moment ago, and swings out when the pole stops.
    const lag = (this.openAt(now - 120) - open) * this.truck.size.length;
    const stopped = (now - this.curtain.since - SLIDE) / 1000;
    const swing = strike(stopped, 1.5, 0.22) * (this.curtain.to - this.curtain.from) * -5;
    this.truck.setCurtain({ open, drag: Math.max(-26, Math.min(26, -lag * 0.8)) - swing, time: seconds, wind });
  }

  private resize(size: BoxSize): void {
    const { length, height, width } = size;
    this.truck.setSize(size);
    const rear = -length - RAMP - BEHIND;
    this.slab.setRear(rear);
    this.extras.position.x = -length;
    // Over the gap between two words, whichever way they are painted (truck/livery.ts).
    this.cat.root.position.set(-length * (length / height > 2.5 ? 0.45 : 0.315), DECK + height + 4.3, -5.2);
    this.uniforms.uBoxLow.value.set(-length, DECK, -width);
    this.uniforms.uBoxHigh.value.set(0, DECK + height, 1);
    this.sky.cover(new Vector3(rear - 6, 0, FAR - 4), new Vector3(FRONT_END + 4, TALLEST, NEAR + 4));
    this.aimSun(new Vector3(rear, -4, FAR), new Vector3(FRONT_END, DECK + height + 8, NEAR));
  }

  // Fits the sun's shadow to the slab, so no part of the map is spent on nothing.
  private aimSun(low: Vector3, high: Vector3): void {
    const middle = low.clone().add(high).multiplyScalar(0.5);
    const across = new Vector3(0, 1, 0).cross(SUN_FROM).normalize();
    const up = SUN_FROM.clone().cross(across);
    const corners = [low.x, high.x].flatMap((x) => [low.y, high.y].flatMap((y) => [low.z, high.z].map((z) => new Vector3(x, y, z).sub(middle))));
    const reach = (way: Vector3) => Math.max(...corners.map((corner) => Math.abs(corner.dot(way)))) + 2;
    const depth = reach(SUN_FROM);
    const { sun } = this;
    sun.position.copy(middle).addScaledVector(SUN_FROM, depth + 20);
    sun.target.position.copy(middle);
    Object.assign(sun.shadow.camera, { left: -reach(across), right: reach(across), top: reach(up), bottom: -reach(up), near: 10, far: depth * 2 + 40 });
    sun.shadow.camera.updateProjectionMatrix();
    sun.updateMatrixWorld();
    sun.target.updateMatrixWorld();
  }

  // Works the light of the sky out again when something has landed or left. Returns whether it is still changing.
  // `all` does it at once, however long it takes.
  light(now: number, roof: number, all = false): boolean {
    if (!this.solving || all) {
      const sign = this.lightSign(now, roof);
      if (sign !== this.lit) {
        this.lit = sign;
        this.sky.fill(this.blocks(now, roof));
      }
    }
    this.solving = this.sky.advance(all);
    return this.solving;
  }

  // Names everything the light depends on: the box, its curtain and roof, and what stands where.
  private lightSign(now: number, roof: number): string {
    const { length, height, width } = this.truck.size;
    return [length / 3, height / 3, width / 3, this.openAt(now) * 8, roof > 0.5 ? 1 : 0].map(Math.round).join()
      + this.standing(now).map(({ node, spot, start }) => `|${node.item.uid}${now < start ? 'c' : ''}${Math.round(spot.at.x + spot.at.y * 3 + spot.at.z * 7)}`).join('');
  }

  // What stands still at this moment, on the curb or in its place.
  private standing(now: number): Actor[] {
    return [...this.cast.actors.values()].filter(({ born, start, end, move, gone }) => now > born && now < gone && (move === 'none' || now < start || now >= end));
  }

  private blocks(now: number, roof: number): Block[] {
    return [...this.truckBlocks(this.openAt(now), roof), ...this.standing(now).map(({ node, spot, from, start, move }): Block => {
      const { size: { l, h, w }, kind } = node.item;
      const [at, half] = move !== 'none' && now < start ? [from.at, { x: l / 2, y: h / 2, z: w / 2 }] : [spot.at, spot.half];
      return { low: [at.x - half.x, at.y - half.y, at.z - half.z], high: [at.x + half.x, at.y + half.y, at.z + half.z], fill: FILL[kind] ?? 0.96 };
    })];
  }

  private truckBlocks(open: number, roof: number): Block[] {
    const { length: L, height: H, width: W } = this.truck.size;
    const top = DECK + H;
    const axle = -L * AXLE;
    const slab = ([x0, x1]: Pair, [y0, y1]: Pair, [z0, z1]: Pair): Pick<Block, 'low' | 'high'> => ({ low: [x0, y0, z0], high: [x1, y1, z1] });
    const blocks: Block[] = [
      { ...slab([-900, 200], [0, STEP], [CURB, 200]), fill: 1 },
      { ...slab([-L - 4, 3], [DECK - 6, DECK], [-W - 3, 3]), fill: 1, wall: true },
      { ...slab([-L - 4, 3], [DECK, top + 3], [-W - 3, -W]), fill: 1, wall: true },
      { ...slab([0.5, 3], [DECK, top + 3], [-W - 3, 3]), fill: 1, wall: true },
      { ...slab([7, 72], [22, 96], [-W / 2 - 40, -W / 2 + 40]), fill: 1 },
      { ...slab([-L, 60], [19, 29], [-W / 2 - 16, -W / 2 + 16]), fill: 0.8 },
      { ...slab([axle - 17, axle + 17], [0, 33], [-W + 3, -3]), fill: 0.62 },
      { ...slab([25, 59], [0, 33], [-W / 2 - 38, -W / 2 + 38]), fill: 0.5 },
    ];
    if (roof > 0.5) {
      blocks.push({ ...slab([-L - 4, 3], [top, top + 4], [-W - 3, 3]), fill: 1, wall: true, glow: 0.8 });
    }
    if (open < 0.98) {
      blocks.push({ ...slab([-L * (1 - open * 0.93), 0], [DECK, top], [0, 4]), fill: 0.93, wall: true });
    }
    return blocks;
  }

  // What the camera must have in its picture from each side.
  shot(angle: ViewAngle, aspect: number, still = false): Shot {
    const { length: L, height: H, width: W } = still ? sizeOf(this.plan.truck) : this.truck.size;
    const top = DECK + H;
    const box = (xs: Pair, ys: Pair, zs: Pair) => xs.flatMap((x) => ys.flatMap((y) => zs.map((z) => new Vector3(x, y, z))));
    if (angle === 'rear') {
      return { around: 90, above: still ? 4 : 7, air: still ? 0.03 : 0.07, points: box([-L - 4, -L - 4], [DECK - 8, top + 4], [-W - 3, 4]).concat(still ? [] : [new Vector3(-L - 60, 14, -W / 2)]) };
    }
    if (angle === 'side') {
      return { around: 0, above: still ? 3 : 6, air: 0.04, points: still ? box([-L - 4, 3], [DECK - 8, top + 5], [3, 3]) : box([-L - 20, CAB.length + 14], [-62, top + 5], [3, 3]) };
    }
    if (angle === 'top') {
      return { around: 0, above: 88, air: still ? 0.03 : 0.07, points: box([-L - 5, 5], [top - 20, top - 20], [-W - 4, 5]) };
    }
    if (angle === 'close') {
      return { around: 47, above: 17, air: still ? 0.05 : 0.1, points: this.lastLoaded() };
    }
    if (still) {
      return { around: 40, above: 21, air: 0.03, points: box([-L - 5, 4], [DECK - 8, top + 5], [-W - 3, 4]) };
    }
    // A tall window looks down on the truck a little more, a wide one sees it lower and longer.
    const wide = clamp((aspect - 0.75) / 1.1);
    const points = [...box([-L - 4, 78], [0, top + 5], [-W - 2, 5]), new Vector3(-L - RAMP * 0.92, 2, -W / 2 + 19), ...this.ghost.outside];
    if (wide > 0) {
      // There is room for the slab the truck stands on, down to its near edge.
      points.push(new Vector3(mix(-L * 0.4, -L - RAMP * 0.6, wide), -10 * wide, mix(60, NEAR, wide)), new Vector3(mix(60, FRONT_END, wide), 0, mix(20, NEAR * 0.7, wide)));
    }
    // In a narrow window a long truck is seen more from its rear, which draws it larger.
    const long = clamp((L - 180) / 134) * (1 - wide);
    return { around: mix(38, 35, wide) + long * 8, above: mix(23.5, 19, wide), air: 0.03, points };
  }

  // The corners of what was loaded last, or of the whole box when it is empty.
  private lastLoaded(): Vector3[] {
    const { placements, truck: { inside: { length, width } } } = this.plan;
    const last = [...placements].sort((a, b) => b.order - a.order).slice(0, 6);
    if (last.length === 0) {
      return [new Vector3(-length, DECK, -width), new Vector3(0, DECK + 60, 0)];
    }
    return last.flatMap(({ at, size }) => [new Vector3(-at.x - size.x - 6, DECK + at.y - 6, at.z - width), new Vector3(-at.x, DECK + at.y + size.y + 6, at.z + size.z - width)]);
  }

  // What lives by the moment and not by the plan: called once for each frame the visitor sees.
  live(now: number, still: boolean): void {
    this.letter(now);
    this.cat.root.visible = this.truck.roof.visible && this.conditions.roof > 0.5;
    this.cat.watch(now, this.cast.actors.values(), still);
    this.cast.prune(now);
  }

  // The uid of the item a ray meets first, or null when it meets none, or the truck before one.
  under(ray: Raycaster): string | null {
    const items = [...this.cast.actors.values()].filter(({ node }) => node.group.visible);
    const owners = new Map(items.map(({ node }) => [node.group, node.item.uid]));
    const hits = ray.intersectObjects([...owners.keys(), ...this.truck.solids()], true);
    const first = hits.find(({ object }) => object.visible)?.object.parent;
    return (first && owners.get(first as Group)) ?? null;
  }

  // Has the scene drawn as it will stand once settled, for the visitor's model: without what only decorates it, and with
  // the light of the sky worked out for it. Then puts everything back.
  settledPicture(angle: ViewAngle, draw: (scene: Scene) => void): void {
    const now = this.time;
    const roof = angle === 'top' ? 0 : 1;
    const hidden = [this.extras, this.cat.root, this.dust.mesh, this.ghost.root, this.pointer.group, ...this.scene.children.filter((child) => child.renderOrder < 0)];
    const shown = hidden.map(({ visible }) => visible);
    const { conditions } = this;
    this.apply(DONE, { wind: 0, roof });
    hidden.forEach((thing) => {
      thing.visible = false;
    });
    const live = this.uniforms.uSky.value;
    if (this.solving || this.lightSign(DONE, roof) !== this.lit) {
      this.still ??= new SkyLight();
      this.still.cover(this.sky.low, this.sky.low.clone().add(this.sky.size));
      this.still.fill(this.blocks(DONE, roof));
      this.still.advance(true);
      this.uniforms.uSky.value = this.still.texture;
    }
    this.uniforms.uLamp.value = lampAt(roof) * 1.35;
    draw(this.scene);
    this.uniforms.uSky.value = live;
    hidden.forEach((thing, i) => {
      thing.visible = shown[i];
    });
    this.apply(now, conditions);
  }

  dispose(): void {
    this.cast.dispose();
    this.shop.dispose();
    this.truck.dispose();
    this.dust.dispose();
    this.cat.dispose();
    this.ghost.dispose();
    this.pointer.dispose();
    this.sky.dispose();
    this.still?.dispose();
    this.slab.slab.dispose();
    this.slab.details.dispose();
    this.extras.geometry.dispose();
    this.solid.dispose();
    this.sun.dispose();
    this.uniforms.uNoise.value.dispose();
    this.uniforms.uLabels.value.dispose();
  }
}

// How far the springs give at both axles: down for good with the weight, and a dip for each thing that lands.
export function rideOf(burdens: Burden[], now: number, { length, most }: { length: number; most: number }): { front: number; rear: number } {
  let [front, rear] = [0, 0];
  for (const { at, weight, x } of burdens) {
    const seconds = (now - at) / 1000;
    if (seconds > 0) {
      const sag = (3.3 * weight * (1 - ring(seconds, 2, 0.34))) / most;
      const dip = Math.sign(weight) * 1.15 * (Math.abs(weight) / 480) ** 0.75 * strike(seconds, 2.3, 0.27);
      const share = clamp((42 - x) / (42 + length * AXLE), 0, 1.15);
      front += (sag + dip) * (1 - share) * 0.7;
      rear += (sag + dip) * share;
    }
  }
  return { front, rear };
}
