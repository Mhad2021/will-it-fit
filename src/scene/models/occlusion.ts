// The shading in the corners of a model: how much of the sky each point sees past the model itself. It is worked out
// once per model on a coarse grid of filled cells, in a few milliseconds, and stored per point. This is what makes a
// cushion sit in a sofa and a shelf look deep, and it costs nothing per frame.

const CELLS = 30;
const PAD = 3;

// Directions over a half sphere around +z with the share of the light each brings.
const RAYS: [number, number, number, number][] = [
  [0, 0, 1, 1],
  ...Array.from({ length: 6 }, (_, i): [number, number, number, number] => {
    const turn = (i / 6) * Math.PI * 2;
    return [Math.cos(turn) * 0.6, Math.sin(turn) * 0.6, 0.8, 0.8];
  }),
  ...Array.from({ length: 8 }, (_, i): [number, number, number, number] => {
    const turn = ((i + 0.5) / 8) * Math.PI * 2;
    return [Math.cos(turn) * 0.9, Math.sin(turn) * 0.9, 0.436, 0.45];
  }),
];
const STEPS = 8;

interface Grid {
  filled: Uint8Array;
  low: number[];
  cell: number;
  size: number[];
}

function gridOf(position: number[], index: number[]): Grid {
  const low = [Infinity, Infinity, Infinity];
  const high = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < position.length; i += 1) {
    low[i % 3] = Math.min(low[i % 3], position[i]);
    high[i % 3] = Math.max(high[i % 3], position[i]);
  }
  const cell = Math.max(0.7, Math.max(...high.map((value, axis) => value - low[axis])) / CELLS);
  const size = high.map((value, axis) => Math.ceil((value - low[axis]) / cell) + PAD * 2);
  const grid = { filled: new Uint8Array(size[0] * size[1] * size[2]), low: low.map((value) => value - PAD * cell), cell, size };
  for (let i = 0; i < index.length; i += 3) {
    fillTriangle(grid, position, [index[i] * 3, index[i + 1] * 3, index[i + 2] * 3]);
  }
  return grid;
}

function fillTriangle({ filled, low, cell, size }: Grid, position: number[], [a, b, c]: number[]): void {
  const side = (from: number, to: number) => Math.hypot(
    position[to] - position[from], position[to + 1] - position[from + 1], position[to + 2] - position[from + 2],
  );
  const steps = Math.max(1, Math.ceil(Math.max(side(a, b), side(b, c), side(a, c)) / (cell * 0.5)));
  for (let i = 0; i <= steps; i += 1) {
    for (let j = 0; j <= steps - i; j += 1) {
      const [u, v] = [i / steps, j / steps];
      const w = 1 - u - v;
      const x = Math.floor((position[a] * w + position[b] * u + position[c] * v - low[0]) / cell);
      const y = Math.floor((position[a + 1] * w + position[b + 1] * u + position[c + 1] * v - low[1]) / cell);
      const z = Math.floor((position[a + 2] * w + position[b + 2] * u + position[c + 2] * v - low[2]) / cell);
      filled[(z * size[1] + y) * size[0] + x] = 1;
    }
  }
}

export interface OcclusionOptions {
  // Whether the model stands on a floor that shades its foot.
  floor: boolean;
}

// How open the way is from a place in the grid along a direction: 1 when nothing is met.
function openness({ filled, size }: Grid, [x, y, z]: Float32Array, [dx, dy, dz]: Float32Array, ground: number): number {
  for (let step = 1; step <= STEPS; step += 1) {
    const [cx, cy, cz] = [Math.floor(x + dx * step), Math.floor(y + dy * step), Math.floor(z + dz * step)];
    if (cy < ground) {
      return 0.35 + (step / STEPS) * 0.4;
    }
    if (cx < 0 || cy < 0 || cz < 0 || cx >= size[0] || cy >= size[1] || cz >= size[2]) {
      return 1;
    }
    if (filled[(cz * size[1] + cy) * size[0] + cx] === 1) {
      return ((step - 1) / STEPS) * 0.8;
    }
  }
  return 1;
}

const TOTAL = RAYS.reduce((sum, [, , , weight]) => sum + weight, 0);

// The light that reaches each point, from 0 to 1.
export function occlusion(position: number[], normal: number[], index: number[], { floor }: OcclusionOptions): Float32Array {
  const grid = gridOf(position, index);
  const { low, cell } = grid;
  const ground = floor ? PAD - 0.5 : -1;
  const light = new Float32Array(position.length / 3);
  const [from, way] = [new Float32Array(3), new Float32Array(3)];
  for (let i = 0; i < position.length; i += 3) {
    const [nx, ny, nz] = [normal[i], normal[i + 1], normal[i + 2]];
    // Many points share a place and a facing with the one before them.
    if (i > 2 && nx === normal[i - 3] && ny === normal[i - 2] && nz === normal[i - 1]
      && position[i] === position[i - 3] && position[i + 1] === position[i - 2] && position[i + 2] === position[i - 1]) {
      light[i / 3] = light[i / 3 - 1];
      continue;
    }
    // Two directions across the normal.
    const level = Math.abs(ny) < 0.9;
    const [ax, ay, az] = [level ? nz : 0, level ? 0 : -nz, level ? -nx : ny];
    const scale = 1 / (Math.sqrt(ax * ax + ay * ay + az * az) || 1);
    const [tx, ty, tz] = [ax * scale, ay * scale, az * scale];
    const [bx, by, bz] = [ny * tz - nz * ty, nz * tx - nx * tz, nx * ty - ny * tx];
    for (let axis = 0; axis < 3; axis += 1) {
      from[axis] = (position[i + axis] - low[axis]) / cell + normal[i + axis] * 1.3;
    }
    let seen = 0;
    for (const [rx, ry, rz, weight] of RAYS) {
      way[0] = rx * tx + ry * bx + rz * nx;
      way[1] = rx * ty + ry * by + rz * ny;
      way[2] = rx * tz + ry * bz + rz * nz;
      seen += openness(grid, from, way, ground) * weight;
    }
    // Never black: light always comes back from the walls of a corner.
    light[i / 3] = 0.24 + 0.76 * (seen / TOTAL);
  }
  return light;
}
