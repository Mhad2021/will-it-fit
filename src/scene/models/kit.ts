// The workbench a model is built on: it places solids in inches, gives each its finish, and merges them all into one
// geometry with the colour, the surface and the shading in its corners stored per point, so an item is one draw call.
//
// A model stands on the floor (y = 0), centred on x and z, with its length along x and its front toward +z. `at` is the
// middle of a solid in x and z and its underside in y, as one would stack furniture.

import { BufferAttribute, BufferGeometry, Color, Euler, Matrix4, Quaternion, Vector3 } from 'three';
import type { Size } from '../../engine/contract.ts';
import type { Finish } from '../palette.ts';
import { GRAIN, shade } from '../palette.ts';
import { occlusion } from './occlusion.ts';
import { cushion, curve, cylinder, disc, ellipsoid, plate, quad, quilt, roundedBox, tube, turned } from './solids.ts';
import type {
  BoxOptions, CushionOptions, CylinderOptions, Pair, Part, PlateOptions, QuiltOptions, Triple, TubeOptions,
} from './solids.ts';

// Degrees about x, y and z.
interface Turned {
  turn?: Triple;
}

// Where a label is on the sheet, as [left, bottom, right, top] from 0 to 1.
export type Region = [number, number, number, number];

export type Facing = 'front' | 'back' | 'left' | 'right' | 'up' | 'down';

const FACING: Record<Facing, Triple> = {
  front: [0, 0, 0], back: [0, 180, 0], right: [0, 90, 0], left: [0, -90, 0], up: [-90, 0, 0], down: [90, 0, 0],
};

interface BoardOptions extends PlateOptions, Turned {
  depth: number;
  plane?: 'front' | 'side' | 'plan';
}

interface LabelOptions {
  size: Pair;
  facing?: Facing;
  // Degrees the label is stuck on askew.
  roll?: number;
  // Cuts the label round, for a sticker.
  round?: boolean;
}

const AXES = { x: [0, 0, -90], y: [0, 0, 0], z: [90, 0, 0] } satisfies Record<string, Triple>;
type Axis = keyof typeof AXES;

const radians = ([x, y, z]: Triple) => new Euler((x * Math.PI) / 180, (y * Math.PI) / 180, (z * Math.PI) / 180, 'YXZ');

const linear = new Map<string, Color>();
const colorOf = (hex: string): Color => {
  const known = linear.get(hex) ?? new Color(hex);
  linear.set(hex, known);
  return known;
};

export interface Built {
  geometry: BufferGeometry;
  // The see-through parts, drawn after everything else.
  glass: BufferGeometry | null;
  // Where a crate carries the visitor's own words, which have a texture of their own.
  stencil: BufferGeometry | null;
}

interface Heap {
  position: number[];
  normal: number[];
  color: number[];
  surface: number[];
  uv: number[];
  index: number[];
}

const emptyHeap = (): Heap => ({ position: [], normal: [], color: [], surface: [], uv: [], index: [] });

export class Model {
  private readonly solid = emptyHeap();
  private readonly clear = emptyHeap();
  private readonly words = emptyHeap();
  private frame = new Matrix4();
  private parts = 0;

  // Draws inside a frame of its own, moved and turned.
  within(at: Triple, turn: Triple, draw: () => void): this {
    const outer = this.frame;
    const place = new Matrix4().compose(new Vector3(...at), new Quaternion().setFromEuler(radians(turn)), new Vector3(1, 1, 1));
    this.frame = outer.clone().multiply(place);
    draw();
    this.frame = outer;
    return this;
  }

  // How many corners have been drawn, to know where in the geometry a part ends.
  get drawn(): number {
    return this.solid.index.length;
  }

  add(finish: Finish, part: Part, at: Triple = [0, 0, 0], turn: Triple = [0, 0, 0]): this {
    this.pour(this.solid, finish, part, { at, turn });
    return this;
  }

  // The same, for glass.
  pane(finish: Finish, part: Part, at: Triple = [0, 0, 0], turn: Triple = [0, 0, 0]): this {
    this.pour(this.clear, finish, part, { at, turn });
    return this;
  }

  box(finish: Finish, size: Triple, at: Triple, { turn, ...options }: BoxOptions & Turned = {}): this {
    return this.add(finish, roundedBox(size, options), at, turn);
  }

  pad(finish: Finish, size: Triple, at: Triple, { turn, ...options }: CushionOptions & Turned = {}): this {
    return this.add(finish, cushion(size, options), at, turn);
  }

  // A cylinder along `axis`, as radius and length. One that lies down rests on its side.
  cylinder(finish: Finish, [radius, length]: Pair, at: Triple, options: CylinderOptions & { axis?: Axis; turn?: Triple } = {}): this {
    const { axis = 'y', turn, ...rest } = options;
    const part = cylinder(radius, length, rest);
    const lift = axis === 'y' ? length : Math.max(radius, rest.top ?? radius) * 2;
    return this.add(finish, { ...part, height: lift }, at, turn ?? AXES[axis]);
  }

  // A turned piece, whose outline goes up from `at` along `axis`.
  turned(finish: Finish, outline: Pair[], at: Triple, { sides, axis = 'y', turn }: { sides?: number; axis?: Axis; turn?: Triple } = {}): this {
    return this.add(finish, turned(outline, sides), at, turn ?? AXES[axis]);
  }

  ball(finish: Finish, radii: Triple, at: Triple, { sides, turn }: { sides?: number; turn?: Triple } = {}): this {
    return this.add(finish, ellipsoid(radii, sides), at, turn);
  }

  // A straight bar between two points.
  rod(finish: Finish, ends: [Triple, Triple], radius: number, options: TubeOptions = {}): this {
    return this.add(finish, tube(ends, radius, options));
  }

  // A bar along a line of points, or along a smooth curve through them when `smooth` says in how many steps.
  tube(finish: Finish, points: Triple[], radius: number, { smooth, ...options }: TubeOptions & { smooth?: number } = {}): this {
    return this.add(finish, tube(smooth ? curve(points, smooth, options.closed) : points, radius, options));
  }

  // A cut board. `plane` says what the outline is drawn in: the front (x and y), the side (z and y) or the floor plan
  // (x and z). The board is centred on `at` across its thickness.
  plate(finish: Finish, outline: Pair[], at: Triple, { depth, plane = 'front', turn = [0, 0, 0], ...rest }: BoardOptions): this {
    const lay: Triple = plane === 'side' ? [0, -90, 0] : plane === 'plan' ? [90, 0, 0] : [0, 0, 0];
    return this.within(at, turn, () => this.add(finish, plate(outline, depth, rest), [0, 0, 0], lay));
  }

  quilt(finish: Finish, [l, w]: Pair, at: Triple, { turn, ...options }: QuiltOptions & Turned): this {
    return this.add(finish, quilt(l, w, options), at, turn);
  }

  // A label from the sheet, its middle at `at`. It is ink over `finish`, so it goes on any colour.
  label(finish: Finish, region: Region, at: Triple, { size, facing = 'front', roll = 0, round = false }: LabelOptions): this {
    const grain = finish.grain === GRAIN.card ? GRAIN.inked : GRAIN.print;
    return this.within(at, FACING[facing], () => {
      this.add({ ...finish, grain }, (round ? disc : quad)(...size, region), [0, 0, 0], [0, 0, roll]);
    });
  }

  // A place for the item's own words: the whole of its texture, over the wood.
  stencil(finish: Finish, at: Triple, { size, facing = 'front' }: Pick<LabelOptions, 'size' | 'facing'>): this {
    return this.within(at, FACING[facing], () => {
      this.pour(this.words, { ...finish, grain: GRAIN.print }, quad(...size, [0, 0, 1, 1]), { at: [0, 0, 0], turn: [0, 0, 0] });
    });
  }

  private pour(heap: Heap, finish: Finish, part: Part, { at, turn }: { at: Triple; turn: Triple }): void {
    const { elements: e } = this.frame.clone().multiply(new Matrix4().compose(
      new Vector3(at[0], at[1] + part.height / 2, at[2]), new Quaternion().setFromEuler(radians(turn)), new Vector3(1, 1, 1),
    ));
    const start = heap.position.length / 3;
    const { r, g, b } = colorOf(finish.color);
    this.parts += 1;
    // Each part takes its grain from another place, so two planks side by side differ.
    const printed = finish.grain === GRAIN.print || finish.grain === GRAIN.inked;
    const [along, across] = printed ? [0, 0] : [(this.parts * 37.7) % 211, (this.parts * 71.3) % 193];
    const { position, normal, uv } = part;
    for (let i = 0, j = 0; i < position.length; i += 3, j += 2) {
      const [x, y, z] = [position[i], position[i + 1], position[i + 2]];
      heap.position.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]);
      const [nx, ny, nz] = [normal[i], normal[i + 1], normal[i + 2]];
      heap.normal.push(e[0] * nx + e[4] * ny + e[8] * nz, e[1] * nx + e[5] * ny + e[9] * nz, e[2] * nx + e[6] * ny + e[10] * nz);
      heap.color.push(r, g, b);
      heap.surface.push(finish.rough, finish.metal, 1, finish.grain);
      heap.uv.push(uv[j] + along, uv[j + 1] + across);
    }
    for (const index of part.index) {
      heap.index.push(start + index);
    }
  }

  // The finished model, centred on the middle of its box and stretched the last bit so it fills `size` exactly.
  build(size: Size, { floor = true }: { floor?: boolean } = {}): Built {
    const all = [this.solid, this.clear, this.words].filter((heap) => heap.index.length > 0);
    const low = [Infinity, Infinity, Infinity];
    const high = [-Infinity, -Infinity, -Infinity];
    for (const { position } of all) {
      for (let i = 0; i < position.length; i += 1) {
        low[i % 3] = Math.min(low[i % 3], position[i]);
        high[i % 3] = Math.max(high[i % 3], position[i]);
      }
    }
    const fit = [size.l, size.h, size.w].map((side, axis) => side / (high[axis] - low[axis]));
    for (const { position } of all) {
      for (let i = 0; i < position.length; i += 1) {
        position[i] = (position[i] - (low[i % 3] + high[i % 3]) / 2) * fit[i % 3];
      }
    }
    const shades = occlusion(this.solid.position, this.solid.normal, this.solid.index, { floor });
    shades.forEach((value, i) => {
      this.solid.surface[i * 4 + 2] = value;
    });
    const [glass, stencil] = [this.clear, this.words].map((heap) => (heap.index.length > 0 ? geometryOf(heap) : null));
    return { geometry: geometryOf(this.solid), glass, stencil };
  }

  // The model as drawn, in place and at its own size, for the truck and the street.
  cast({ floor = false, shaded = true }: { floor?: boolean; shaded?: boolean } = {}): BufferGeometry {
    if (shaded) {
      occlusion(this.solid.position, this.solid.normal, this.solid.index, { floor }).forEach((value, i) => {
        this.solid.surface[i * 4 + 2] = value;
      });
    }
    return geometryOf(this.solid);
  }

  // How far the drawn solids are from the size asked for, as a share of each side. For the tests.
  stretch(size: Size): Triple {
    const reach = [0, 1, 2].map((axis) => {
      const line = [...this.solid.position, ...this.clear.position].filter((_, i) => i % 3 === axis);
      return line.reduce((most, value) => Math.max(most, value), -Infinity) - line.reduce((least, value) => Math.min(least, value), Infinity);
    });
    return [size.l / reach[0] - 1, size.h / reach[1] - 1, size.w / reach[2] - 1];
  }
}

function geometryOf(heap: Heap): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(heap.position), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(heap.normal), 3));
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(heap.color), 3));
  geometry.setAttribute('surface', new BufferAttribute(new Float32Array(heap.surface), 4));
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(heap.uv), 2));
  const wide = heap.position.length / 3 > 65535;
  geometry.setIndex(new BufferAttribute(wide ? new Uint32Array(heap.index) : new Uint16Array(heap.index), 1));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

export { shade };
