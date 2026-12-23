// How much of the sky reaches each place in the scene. The street, the truck and its load are filled into a coarse grid
// of cells, and light is swept through it from 26 directions: from the sky above, back up off the ground, off the walls
// of the box and from the lamp under its roof. What comes out is a small volume that every material looks its light up
// in (materials.ts), so the gap between two boxes is dark, the floor by the open side is bright, and the furniture on
// the curb stands on the ground, for the price of one texture read. It is solved again as things land.

import { Data3DTexture, LinearFilter, RGBAFormat, Vector3 } from 'three';

const SIZE = { x: 74, y: 21, z: 38 };
const COUNT = SIZE.x * SIZE.y * SIZE.z;
// The grid as it is solved has one more cell on every side: sky above and around, the ground below. So the innermost
// loop, which runs two million times, never asks whether it is at an edge.
const WIDE = { x: SIZE.x + 2, y: SIZE.y + 2, z: SIZE.z + 2 };
const CELLS = WIDE.x * WIDE.y * WIDE.z;
const ROW = WIDE.x;
const LAYER = WIDE.x * WIDE.y;
const cellAt = (x: number, y: number, z: number) => (z + 1) * LAYER + (y + 1) * ROW + x + 1;

interface Ray {
  step: [number, number, number];
  way: [number, number, number];
  // The share of all light that comes from around this direction (Lebedev's 26 points).
  weight: number;
}

const RAYS: Ray[] = [-1, 0, 1].flatMap((x) => [-1, 0, 1].flatMap((y) => [-1, 0, 1].map((z) => [x, y, z] as [number, number, number])))
  .filter(([x, y, z]) => x !== 0 || y !== 0 || z !== 0)
  .map((step) => {
    const sides = step.filter((value) => value !== 0).length;
    const length = Math.sqrt(sides);
    return { step, way: step.map((value) => value / length) as [number, number, number], weight: [0, 0.047619, 0.038095, 0.032143][sides] };
  });

// The light a wall sends back of what falls on it.
const BOUNCE = 0.62;
// Rays swept in one step of the clock, so that solving never holds up a frame.
const PER_STEP = 8;

export interface Block {
  low: [number, number, number];
  high: [number, number, number];
  // How much of its box the thing fills, from 0 to 1: 1 for a carton, little for a bicycle.
  fill: number;
  // A wall thinner than a cell still stops all light.
  wall?: boolean;
  // The light it gives off, for the lamp.
  glow?: number;
}

export class SkyLight {
  readonly low = new Vector3();
  readonly size = new Vector3(1, 1, 1);
  readonly texture: Data3DTexture;
  private readonly shown = new Uint8Array(COUNT * 4);
  private readonly target = new Uint8Array(COUNT * 4);
  private readonly full = new Float32Array(CELLS);
  private readonly glow = new Float32Array(CELLS);
  // The share of the light that falls on a cell which it sends back.
  private readonly back = new Float32Array(CELLS).fill(BOUNCE);
  private readonly seen = new Float32Array(CELLS).fill(1);
  private readonly level = new Float32Array(CELLS).fill(1);
  private readonly sum = new Float32Array(CELLS * 4);
  private ray = RAYS.length;
  private rounds = 0;
  private fading = false;

  constructor() {
    this.shown.fill(128);
    for (let i = 3; i < this.shown.length; i += 4) {
      this.shown[i] = 255;
    }
    for (let z = -1; z <= SIZE.z; z += 1) {
      for (let x = -1; x <= SIZE.x; x += 1) {
        this.back[cellAt(x, -1, z)] = 1;
      }
    }
    this.texture = new Data3DTexture(this.shown, SIZE.x, SIZE.y, SIZE.z);
    this.texture.format = RGBAFormat;
    this.texture.minFilter = LinearFilter;
    this.texture.magFilter = LinearFilter;
    this.texture.needsUpdate = true;
  }

  // The part of the scene the volume covers.
  cover(low: Vector3, high: Vector3): void {
    this.low.copy(low);
    this.size.copy(high).sub(low);
  }

  // Fills the grid anew and starts to solve it. `rounds` is how often light bounces before it is done.
  fill(blocks: Block[], rounds = 2): void {
    this.full.fill(0);
    this.glow.fill(0);
    blocks.forEach((block) => this.place(block));
    for (let i = 0; i < CELLS; i += 1) {
      this.full[i] = Math.min(1, this.full[i]);
    }
    for (let z = -1; z <= SIZE.z; z += 1) {
      this.full.fill(1, cellAt(-1, -1, z), cellAt(SIZE.x, -1, z) + 1);
    }
    this.ray = 0;
    this.rounds = rounds;
    this.sum.fill(0);
  }

  private place({ low, high, fill, wall = false, glow = 0 }: Block): void {
    const cell = [this.size.x / SIZE.x, this.size.y / SIZE.y, this.size.z / SIZE.z];
    const from = [low[0] - this.low.x, low[1] - this.low.y, low[2] - this.low.z].map((value, axis) => value / cell[axis]);
    const to = [high[0] - this.low.x, high[1] - this.low.y, high[2] - this.low.z].map((value, axis) => value / cell[axis]);
    const count = [SIZE.x, SIZE.y, SIZE.z];
    const [first, last] = [from.map((value) => Math.max(0, Math.floor(value))), to.map((value, axis) => Math.min(count[axis] - 1, Math.ceil(value) - 1))];
    const part = (axis: number, at: number) => Math.max(0, Math.min(to[axis], at + 1) - Math.max(from[axis], at));
    for (let z = first[2]; z <= last[2]; z += 1) {
      for (let y = first[1]; y <= last[1]; y += 1) {
        for (let x = first[0]; x <= last[0]; x += 1) {
          const share = part(0, x) * part(1, y) * part(2, z);
          const i = cellAt(x, y, z);
          this.full[i] = wall ? Math.max(this.full[i], share > 0.02 ? fill : 0) : this.full[i] + share * fill;
          if (glow > 0) {
            this.glow[i] = glow;
          }
        }
      }
    }
  }

  // Sweeps light through the grid along one direction, starting from the side it comes from.
  private sweep({ step: [dx, dy, dz], way: [wx, wy, wz], weight }: Ray): void {
    const { full, seen, level, sum, glow, back } = this;
    const ahead = dz * LAYER + dy * ROW + dx;
    const [px, py, pz] = [wx * weight, wy * weight, wz * weight];
    const [zi, yi, xi] = [dz > 0 ? -1 : 1, dy > 0 ? -1 : 1, dx > 0 ? -1 : 1];
    for (let zs = 0, z = dz > 0 ? SIZE.z - 1 : 0; zs < SIZE.z; zs += 1, z += zi) {
      for (let ys = 0, y = dy > 0 ? SIZE.y - 1 : 0; ys < SIZE.y; ys += 1, y += yi) {
        let i = cellAt(dx > 0 ? SIZE.x - 1 : 0, y, z);
        for (let xs = 0; xs < SIZE.x; xs += 1, i += xi) {
          const next = i + ahead;
          const solid = full[next];
          let light = seen[next];
          if (solid > 0) {
            const bounced = back[next] * level[i];
            light += solid * ((bounced > glow[next] ? bounced : glow[next]) - light);
          }
          seen[i] = light;
          const at = i * 4;
          sum[at] += light * px;
          sum[at + 1] += light * py;
          sum[at + 2] += light * pz;
          sum[at + 3] += light * weight;
        }
      }
    }
  }

  // Solves a little further. Returns whether the picture will still change.
  advance(all = false): boolean {
    let left = all ? Infinity : PER_STEP;
    while (this.rounds > 0 && left > 0) {
      this.sweep(RAYS[this.ray]);
      this.ray += 1;
      left -= 1;
      if (this.ray === RAYS.length) {
        this.finishRound();
      }
    }
    if (this.fading) {
      this.show(all ? 1 : 0.3);
    }
    return this.rounds > 0 || this.fading;
  }

  private finishRound(): void {
    const { sum, level } = this;
    for (let i = 0; i < CELLS; i += 1) {
      level[i] = sum[i * 4 + 3];
    }
    this.rounds -= 1;
    this.ray = 0;
    if (this.rounds === 0) {
      this.develop();
      this.fading = true;
    } else {
      sum.fill(0);
    }
  }

  // Writes what was solved as the texture holds it.
  private develop(): void {
    const { sum, full, target } = this;
    const out = [0, 0, 0, 0];
    let to = 0;
    for (let z = 0; z < SIZE.z; z += 1) {
      for (let y = 0; y < SIZE.y; y += 1) {
        for (let x = 0; x < SIZE.x; x += 1, to += 4) {
          const i = cellAt(x, y, z);
          // Inside a solid there is no light to speak of, so it takes that of the open cells around it: a surface on
          // the edge of a cell would come out dirty otherwise.
          if (full[i] <= 0.4 || !this.around(i, out)) {
            [out[0], out[1], out[2], out[3]] = [sum[i * 4], sum[i * 4 + 1], sum[i * 4 + 2], sum[i * 4 + 3]];
          }
          target[to] = Math.round((out[0] + 0.5) * 255);
          target[to + 1] = Math.round((out[1] + 0.5) * 255);
          target[to + 2] = Math.round((out[2] + 0.5) * 255);
          target[to + 3] = Math.round(Math.min(1, out[3]) * 255);
        }
      }
    }
  }

  // The light of the open cells around one. Returns whether there are any.
  private around(i: number, out: number[]): boolean {
    const { sum, full } = this;
    out.fill(0);
    let total = 0;
    for (const { step: [dx, dy, dz], weight } of RAYS) {
      const next = i + dz * LAYER + dy * ROW + dx;
      // Beyond the edge nothing was solved.
      const open = sum[next * 4 + 3] > 0 ? weight * (1 - full[next]) ** 2 : 0;
      total += open;
      for (let part = 0; part < 4; part += 1) {
        out[part] += sum[next * 4 + part] * open;
      }
    }
    if (total <= 0.004) {
      return false;
    }
    for (let part = 0; part < 4; part += 1) {
      out[part] /= total;
    }
    return true;
  }

  // Moves the volume on the graphics card toward the one solved last, so a landing dims its neighbours softly.
  private show(share: number): void {
    const { shown, target } = this;
    let still = true;
    for (let i = 0; i < shown.length; i += 1) {
      const gap = target[i] - shown[i];
      if (gap !== 0) {
        const move = share === 1 ? gap : Math.trunc(gap * share) || Math.sign(gap);
        shown[i] += move;
        still = still && shown[i] === target[i];
      }
    }
    this.texture.needsUpdate = true;
    this.fading = !still;
  }

  dispose(): void {
    this.texture.dispose();
  }
}
