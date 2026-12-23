// The solids every model is made of, as plain arrays: rounded boxes, turned and bent pieces, cut outlines and cushions.
// They are our own rather than three's because a load draws a hundred and fifty items: a rounded box takes 108
// triangles here in place of 300, and each face carries the direction of its grain, so a plank looks like a plank.

import { CatmullRomCurve3, ShapeUtils, Vector2, Vector3 } from 'three';

export type Triple = [number, number, number];
export type Pair = [number, number];

// A solid around its own centre. `height` is what the kit lifts it by to stand it on its underside.
export interface Part {
  position: number[];
  normal: number[];
  // In inches along and across the grain.
  uv: number[];
  index: number[];
  height: number;
}

const emptyPart = (height = 0): Part => ({ position: [], normal: [], uv: [], index: [], height });

// The six faces of a box as normal, right and up, with right × up = normal so triangles face outward.
const FACES: [Triple, Triple, Triple][] = [
  [[1, 0, 0], [0, 0, -1], [0, 1, 0]],
  [[-1, 0, 0], [0, 0, 1], [0, 1, 0]],
  [[0, 1, 0], [1, 0, 0], [0, 0, -1]],
  [[0, -1, 0], [1, 0, 0], [0, 0, 1]],
  [[0, 0, 1], [1, 0, 0], [0, 1, 0]],
  [[0, 0, -1], [-1, 0, 0], [0, 1, 0]],
];

const axisOf = (direction: Triple) => direction.findIndex((value) => value !== 0);

interface Station {
  at: number;
  lean: number;
}

// Where the rows of a face stand along one side: across the first rounded edge, over the flat, across the second.
function stations(half: number, radius: number, segments: number, cell: number): Station[] {
  const flat = half - radius;
  const steps = Math.max(1, Math.ceil((2 * flat) / cell));
  const middle = Array.from({ length: steps + 1 }, (_, i) => ({ at: -flat + (2 * flat * i) / steps, lean: 0 }));
  if (radius <= 0) {
    return middle;
  }
  const edge = Array.from({ length: segments }, (_, i) => Math.tan((Math.PI / 4) * (1 - i / segments)));
  return [
    ...edge.map((lean) => ({ at: -flat, lean: -lean })),
    ...middle,
    ...edge.map((lean) => ({ at: flat, lean })).reverse(),
  ];
}

function gridFaces(part: Part, start: number, columns: number, rows: number): void {
  for (let row = 0; row < rows - 1; row += 1) {
    for (let column = 0; column < columns - 1; column += 1) {
      const a = start + row * columns + column;
      part.index.push(a, a + 1, a + columns + 1, a, a + columns + 1, a + columns);
    }
  }
}

export interface BoxOptions {
  r?: number;
  seg?: number;
  // Splits the flat of each face into cells of about this size, so shading in corners has points to land on.
  cell?: number;
}

export function roundedBox(size: Triple, { r = 0, seg = 1, cell = 16 }: BoxOptions = {}): Part {
  const part = emptyPart(size[1]);
  const half = size.map((side) => side / 2) as Triple;
  const radius = Math.min(r, ...half);
  const long = size.indexOf(Math.max(...size));
  for (const [out, right, up] of FACES) {
    const [n, u, v] = [axisOf(out), axisOf(right), axisOf(up)];
    const across = stations(half[u], radius, seg, cell);
    const along = stations(half[v], radius, seg, cell);
    const start = part.position.length / 3;
    for (const row of along) {
      for (const column of across) {
        const lean = Math.hypot(1, column.lean, row.lean);
        const point = [0, 1, 2].map((axis) => out[axis] * (half[n] - radius) + right[axis] * column.at
          + up[axis] * row.at + (radius * (out[axis] + right[axis] * column.lean + up[axis] * row.lean)) / lean);
        part.position.push(...point);
        part.normal.push(...[0, 1, 2].map((axis) => (out[axis] + right[axis] * column.lean + up[axis] * row.lean) / lean));
        part.uv.push(...(u === long ? [column.at, row.at] : v === long ? [row.at, column.at] : [row.at * 0.1, column.at]));
      }
    }
    gridFaces(part, start, across.length, along.length);
  }
  return part;
}

interface Row {
  r: number;
  y: number;
  nr: number;
  ny: number;
}

// Two faces that meet at less than this angle are drawn as one smooth surface.
const SMOOTH = Math.cos((42 * Math.PI) / 180);
const SMOOTH_TURNED = Math.cos((50 * Math.PI) / 180);

// The outline of a turned piece as rows of points with normals: two rows where the outline has a corner.
function turnedRows(profile: Pair[]): Row[][] {
  const normals = profile.slice(1).map(([r, y], i) => {
    const [dr, dy] = [r - profile[i][0], y - profile[i][1]];
    const length = Math.hypot(dr, dy) || 1;
    return [dy / length, -dr / length] as Pair;
  });
  const meet = (a: Pair, b: Pair | undefined): Pair => {
    if (!b || a[0] * b[0] + a[1] * b[1] < SMOOTH_TURNED) {
      return a;
    }
    const length = Math.hypot(a[0] + b[0], a[1] + b[1]);
    return [(a[0] + b[0]) / length, (a[1] + b[1]) / length];
  };
  return normals.map((own, i) => {
    const [first, last] = [meet(own, normals[i - 1]), meet(own, normals[i + 1])];
    return [
      { r: profile[i][0], y: profile[i][1], nr: first[0], ny: first[1] },
      { r: profile[i + 1][0], y: profile[i + 1][1], nr: last[0], ny: last[1] },
    ];
  });
}

// A piece turned around the y axis, from its outline going up as [radius, height].
export function turned(profile: Pair[], sides = 16): Part {
  const part = emptyPart();
  for (const [low, high] of turnedRows(profile)) {
    const start = part.position.length / 3;
    for (const row of [low, high]) {
      for (let side = 0; side <= sides; side += 1) {
        const angle = (side / sides) * Math.PI * 2;
        const [cos, sin] = [Math.cos(angle), -Math.sin(angle)];
        part.position.push(row.r * cos, row.y, row.r * sin);
        part.normal.push(row.nr * cos, row.ny, row.nr * sin);
        part.uv.push(row.y, angle * Math.max(low.r, high.r, 0.5));
      }
    }
    for (let side = 0; side < sides; side += 1) {
      const [a, b] = [start + side, start + side + sides + 1];
      if (low.r > 1e-4) {
        part.index.push(a, a + 1, b + 1);
      }
      if (high.r > 1e-4) {
        part.index.push(a, b + 1, b);
      }
    }
  }
  return part;
}

export interface CylinderOptions {
  // The radius at the top, when it differs from the foot.
  top?: number;
  sides?: number;
  // How far the rims are rounded.
  round?: number;
}

export function cylinder(radius: number, height: number, { top = radius, sides = 16, round = 0 }: CylinderOptions = {}): Part {
  const half = height / 2;
  const soft = Math.min(round, half, radius || round, top || round);
  const rim = (r: number, y: number, up: number): Pair[] => (soft > 0
    ? [[r - soft, y], [r - soft * 0.29, y - up * soft * 0.29], [r, y - up * soft]]
    : [[r, y]]);
  const profile: Pair[] = [[0, -half], ...rim(radius, -half, -1), ...rim(top, half, 1).reverse(), [0, half]];
  return { ...turned(profile, sides), height };
}

export function ellipsoid([rx, ry, rz]: Triple, sides = 14): Part {
  const part = emptyPart(ry * 2);
  const rows = Math.max(6, Math.round(sides * 0.6));
  for (let row = 0; row <= rows; row += 1) {
    const tilt = (row / rows) * Math.PI - Math.PI / 2;
    for (let side = 0; side <= sides; side += 1) {
      const angle = (side / sides) * Math.PI * 2;
      const [x, y, z] = [Math.cos(tilt) * Math.cos(angle), Math.sin(tilt), -Math.cos(tilt) * Math.sin(angle)];
      const length = Math.hypot(x / rx, y / ry, z / rz);
      part.position.push(x * rx, y * ry, z * rz);
      part.normal.push(x / rx / length, y / ry / length, z / rz / length);
      part.uv.push(tilt * ry, angle * rx);
    }
  }
  gridFaces(part, 0, sides + 1, rows + 1);
  return part;
}

// A smooth line through the points.
export function curve(points: Triple[], steps: number, closed = false): Triple[] {
  const line = new CatmullRomCurve3(points.map((point) => new Vector3(...point)), closed, 'centripetal');
  const spaced = line.getSpacedPoints(steps).map((point) => point.toArray() as Triple);
  return closed ? spaced.slice(0, -1) : spaced;
}

// A line with its corners bent round, as a tube is bent on a jig.
export function bend(points: Triple[], radius: number, steps = 4): Triple[] {
  const toward = (from: Triple, to: Triple): Triple => {
    const gap = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
    const share = Math.min(radius, gap * 0.48) / gap;
    return from.map((value, axis) => value + (to[axis] - value) * share) as Triple;
  };
  return points.flatMap((point, i) => {
    if (i === 0 || i === points.length - 1) {
      return [point];
    }
    const [a, b] = [toward(point, points[i - 1]), toward(point, points[i + 1])];
    return Array.from({ length: steps + 1 }, (_, step) => {
      const t = step / steps;
      return point.map((value, axis) => (1 - t) ** 2 * a[axis] + 2 * t * (1 - t) * value + t ** 2 * b[axis]) as Triple;
    });
  });
}

interface Cap {
  // The first point of the ring the cap closes.
  ring: number;
  centre: Vector3;
  out: Vector3;
}

function capTube(part: Part, sides: number, { ring, centre, out }: Cap): void {
  const start = part.position.length / 3;
  part.position.push(...centre.toArray());
  for (let side = 0; side <= sides; side += 1) {
    part.position.push(...part.position.slice((ring + side) * 3, (ring + side) * 3 + 3));
  }
  for (let point = 0; point < sides + 2; point += 1) {
    part.normal.push(...out.toArray());
    part.uv.push(0, 0);
  }
  // The cap at the start of a bar looks back along it, so its triangles turn the other way.
  const back = ring === 0;
  for (let side = 0; side < sides; side += 1) {
    part.index.push(start, start + 1 + side + (back ? 1 : 0), start + 1 + side + (back ? 0 : 1));
  }
}

export interface TubeOptions {
  sides?: number;
  closed?: boolean;
  // The radius at the far end, when the piece tapers.
  end?: number;
}

// A round bar along a line of points.
export function tube(points: Triple[], radius: number, { sides = 8, closed = false, end = radius }: TubeOptions = {}): Part {
  const part = emptyPart();
  const line = points.map((point) => new Vector3(...point));
  const count = line.length;
  const ahead = (i: number) => line[closed ? (i + 1) % count : Math.min(i + 1, count - 1)];
  const behind = (i: number) => line[closed ? (i + count - 1) % count : Math.max(i - 1, 0)];
  const tangents = line.map((_, i) => ahead(i).clone().sub(behind(i)).normalize());
  const side = new Vector3(0, 1, 0);
  if (Math.abs(tangents[0].y) > 0.9) {
    side.set(1, 0, 0);
  }
  let run = 0;
  for (let i = 0; i < (closed ? count + 1 : count); i += 1) {
    const at = i % count;
    // The frame is carried along the line, so the bar does not twist.
    side.addScaledVector(tangents[at], -side.dot(tangents[at])).normalize();
    const up = tangents[at].clone().cross(side);
    run += i > 0 ? line[at].distanceTo(line[(i - 1) % count]) : 0;
    const thick = radius + (end - radius) * (i / Math.max(count - 1, 1));
    for (let s = 0; s <= sides; s += 1) {
      const angle = (s / sides) * Math.PI * 2;
      const out = side.clone().multiplyScalar(Math.cos(angle)).addScaledVector(up, Math.sin(angle));
      part.position.push(...line[at].clone().addScaledVector(out, thick).toArray());
      part.normal.push(...out.toArray());
      part.uv.push(run, angle * radius);
    }
  }
  const rings = closed ? count + 1 : count;
  for (let ring = 0; ring < rings - 1; ring += 1) {
    for (let s = 0; s < sides; s += 1) {
      const a = ring * (sides + 1) + s;
      part.index.push(a, a + 1, a + sides + 2, a, a + sides + 2, a + sides + 1);
    }
  }
  if (!closed) {
    const last = count - 1;
    capTube(part, sides, { ring: 0, centre: line[0], out: tangents[0].clone().negate() });
    capTube(part, sides, { ring: last * (sides + 1), centre: line[last], out: tangents[last] });
  }
  return part;
}

interface Corner {
  point: Pair;
  // The way in from this corner, long enough to keep the inset edges parallel.
  inward: Pair;
  normals: Pair[];
}

// Each corner of an outline with its normals: one where the outline curves, two where it turns.
function corners(outline: Vector2[]): Corner[] {
  const count = outline.length;
  const normals = outline.map((point, i) => {
    const next = outline[(i + 1) % count];
    const length = point.distanceTo(next) || 1;
    return [(next.y - point.y) / length, -(next.x - point.x) / length] as Pair;
  });
  return outline.map((point, i) => {
    const [before, after] = [normals[(i + count - 1) % count], normals[i]];
    const dot = before[0] * after[0] + before[1] * after[1];
    const sum = Math.hypot(before[0] + after[0], before[1] + after[1]) || 1;
    const middle: Pair = [(before[0] + after[0]) / sum, (before[1] + after[1]) / sum];
    const reach = Math.min(1 / Math.max(0.35, Math.sqrt((1 + dot) / 2)), 2);
    const smooth = dot > SMOOTH;
    return {
      point: [point.x, point.y], inward: [-middle[0] * reach, -middle[1] * reach], normals: smooth ? [middle] : [before, after],
    };
  });
}

// The wall around an outline, rounded over into both faces.
function wall(part: Part, outline: Corner[], depth: number, bevel: number): void {
  const steps = bevel > 0 ? 2 : 0;
  const half = Array.from({ length: steps + 1 }, (_, i) => {
    const turn = steps > 0 ? (i / steps) * (Math.PI / 2) : 0;
    return { inset: bevel * (1 - Math.cos(turn)), z: depth / 2 - bevel + bevel * Math.sin(turn), cos: Math.cos(turn), sin: Math.sin(turn) };
  });
  const rings = [...half.map((ring) => ({ ...ring, z: -ring.z, sin: -ring.sin })).reverse(), ...half];
  let run = 0;
  outline.forEach((corner, i) => {
    const next = outline[(i + 1) % outline.length];
    const length = Math.hypot(next.point[0] - corner.point[0], next.point[1] - corner.point[1]);
    const start = part.position.length / 3;
    for (const ring of rings) {
      for (const [end, normal, at] of [[corner, corner.normals[corner.normals.length - 1], run],
        [next, next.normals[0], run + length]] as [Corner, Pair, number][]) {
        part.position.push(end.point[0] + end.inward[0] * ring.inset, end.point[1] + end.inward[1] * ring.inset, ring.z);
        part.normal.push(normal[0] * ring.cos, normal[1] * ring.cos, ring.sin);
        part.uv.push(at, ring.z);
      }
    }
    gridFaces(part, start, 2, rings.length);
    run += length;
  });
}

export interface PlateOptions {
  bevel?: number;
  holes?: Pair[][];
}

const toRing = (outline: Pair[], clockwise: boolean): Vector2[] => {
  const ring = outline.map((point) => new Vector2(...point));
  return ShapeUtils.isClockWise(ring) === clockwise ? ring : ring.reverse();
};

// An outline cut from a board: in the x and y of the outline, its thickness along z.
export function plate(outline: Pair[], depth: number, { bevel = 0, holes = [] }: PlateOptions = {}): Part {
  const part = emptyPart();
  const soft = Math.min(bevel, depth / 2);
  const rims = [corners(toRing(outline, false)), ...holes.map((hole) => corners(toRing(hole, true)))];
  rims.forEach((rim) => wall(part, rim, depth, soft));
  const inset = rims.map((rim) => rim.map(({ point, inward }) => new Vector2(point[0] + inward[0] * soft, point[1] + inward[1] * soft)));
  const faces = ShapeUtils.triangulateShape(inset[0], inset.slice(1));
  const points = inset.flat();
  const box = points.reduce((most, { x, y }) => [Math.max(most[0], Math.abs(x)), Math.max(most[1], Math.abs(y))], [0, 0]);
  for (const side of [1, -1]) {
    const start = part.position.length / 3;
    for (const { x, y } of points) {
      part.position.push(x, y, (side * depth) / 2);
      part.normal.push(0, 0, side);
      part.uv.push(...(box[0] >= box[1] ? [x, y] : [y, x]));
    }
    for (const [a, b, c] of faces) {
      part.index.push(start + a, start + (side > 0 ? b : c), start + (side > 0 ? c : b));
    }
  }
  return part;
}

// A number for a place to a sixty-fourth of an inch, the same for points that touch.
export const placeKey = (x: number, y: number, z: number): number => (
  ((Math.round(x * 64) + 65536) * 131072 + Math.round(y * 64) + 65536) * 131072 + Math.round(z * 64) + 65536
);

// Gives points that share a place one normal, the average of the faces that meet there.
export function soften(part: Part): Part {
  const sums = new Map<number, Vector3>();
  const key = (i: number) => placeKey(part.position[i * 3], part.position[i * 3 + 1], part.position[i * 3 + 2]);
  const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
  for (let i = 0; i < part.index.length; i += 3) {
    const face = [part.index[i], part.index[i + 1], part.index[i + 2]];
    [a, b, c].forEach((point, corner) => point.fromArray(part.position, face[corner] * 3));
    const normal = b.sub(a).cross(c.sub(a));
    for (const vertex of face) {
      const sum = sums.get(key(vertex)) ?? new Vector3();
      sums.set(key(vertex), sum.add(normal));
    }
  }
  for (let i = 0; i < part.position.length / 3; i += 1) {
    const normal = sums.get(key(i))?.clone().normalize();
    if (normal && normal.lengthSq() > 0.5) {
      normal.toArray(part.normal, i * 3);
    }
  }
  return part;
}

// Bends a solid: `map` says where each of its points goes, and the normals follow.
export function warp(part: Part, map: (point: Triple) => Triple): Part {
  const step = 0.05;
  const position: number[] = [];
  const normal: number[] = [];
  const across = new Vector3();
  const [first, second] = [new Vector3(), new Vector3()];
  for (let i = 0; i < part.position.length; i += 3) {
    const point = new Vector3().fromArray(part.position, i);
    const out = new Vector3().fromArray(part.normal, i);
    across.set(Math.abs(out.y) < 0.9 ? 0 : 1, Math.abs(out.y) < 0.9 ? 1 : 0, 0).cross(out).normalize();
    const along = out.clone().cross(across);
    const there = new Vector3(...map(point.toArray() as Triple));
    first.set(...map(point.clone().addScaledVector(across, step).toArray() as Triple)).sub(there);
    second.set(...map(point.clone().addScaledVector(along, step).toArray() as Triple)).sub(there);
    position.push(...there.toArray());
    normal.push(...first.cross(second).normalize().toArray());
  }
  return { ...part, position, normal };
}

export interface CushionOptions {
  r?: number;
  // How far each broad face swells past its edges.
  puff?: number;
}

// A stuffed box: its edges are rounded and its faces swell, and it still ends exactly at `size`.
export function cushion([l, h, w]: Triple, { r = 2.4, puff = 1 }: CushionOptions = {}): Part {
  const swell = [Math.min(puff * 0.5, l * 0.1), Math.min(puff, h * 0.3), Math.min(puff * 0.5, w * 0.1)];
  const base: Triple = [l - 2 * swell[0], h - 2 * swell[1], w - 2 * swell[2]];
  const part = roundedBox(base, { r, seg: 2, cell: Math.max(l, w, h) / 5 });
  for (let i = 0; i < part.position.length; i += 3) {
    const share = [0, 1, 2].map((axis) => part.position[i + axis] / (base[axis] / 2));
    for (const axis of [0, 1, 2]) {
      const [b, c] = [share[(axis + 1) % 3], share[(axis + 2) % 3]];
      const bulge = Math.max(0, 1 - b * b) * Math.max(0, 1 - c * c);
      part.position[i + axis] += share[axis] * Math.abs(share[axis]) * swell[axis] * Math.sqrt(bulge);
    }
  }
  return { ...soften(part), height: h };
}

export interface QuiltOptions {
  // The side of one stitched square.
  cell: number;
  puff: number;
}

// A stitched top, flat side down: squares that swell between their seams, as on a mattress or a tufted seat.
export function quilt(l: number, w: number, { cell, puff }: QuiltOptions): Part {
  const part = emptyPart(puff);
  const [columns, rows] = [Math.max(1, Math.round(l / cell)) * 4, Math.max(1, Math.round(w / cell)) * 4];
  for (let row = 0; row <= rows; row += 1) {
    for (let column = 0; column <= columns; column += 1) {
      const rise = (Math.abs(Math.sin((column / 4) * Math.PI)) * Math.abs(Math.sin((row / 4) * Math.PI))) ** 0.5;
      part.position.push((column / columns - 0.5) * l, puff * (rise - 0.5), (0.5 - row / rows) * w);
      part.normal.push(0, 1, 0);
      part.uv.push((column / columns) * l, (row / rows) * w);
    }
  }
  gridFaces(part, 0, columns + 1, rows + 1);
  return { ...soften(part), height: puff };
}

// A flat label. Its uv spans a region of the sheet of labels, as [left, bottom, right, top].
export function quad(width: number, height: number, [left, bottom, right, top]: [number, number, number, number]): Part {
  const [x, y] = [width / 2, height / 2];
  return {
    position: [-x, -y, 0, x, -y, 0, x, y, 0, -x, y, 0],
    normal: [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1],
    uv: [left, bottom, right, bottom, right, top, left, top],
    index: [0, 1, 2, 0, 2, 3],
    height: 0,
  };
}

// The same label cut round.
export function disc(width: number, height: number, [left, bottom, right, top]: [number, number, number, number]): Part {
  const part = emptyPart();
  const sides = 24;
  for (let side = 0; side < sides; side += 1) {
    const [x, y] = [Math.cos((side / sides) * Math.PI * 2) / 2, Math.sin((side / sides) * Math.PI * 2) / 2];
    part.position.push(x * width, y * height, 0);
    part.normal.push(0, 0, 1);
    part.uv.push(left + (right - left) * (x + 0.5), bottom + (top - bottom) * (y + 0.5));
    if (side > 1) {
      part.index.push(0, side - 1, side);
    }
  }
  return part;
}
