// How the truck grows. Its box and its frame are drawn once, for the 15 ft truck, and every point knows how far it goes
// along when the box gets longer, taller or wider: not at all by the cab, all the way at the rear door, in part between.
// So corners, lamps and hinges keep their shape while the walls stretch.

import type { BufferAttribute, BufferGeometry } from 'three';

export interface BoxSize {
  length: number;
  height: number;
  width: number;
}

// The truck the geometry is drawn for.
export const DRAWN: BoxSize = { length: 180, height: 86, width: 92 };

// The floor of the cargo box over the road.
export const DECK = 39;

// The rear axle stands this share of the box behind the cab.
export const AXLE = 0.67;

// Maps a coordinate to a share of the growth: pairs of [coordinate, share], straight lines between them.
type Shares = [number, number][];

export interface Stretches {
  x?: Shares;
  y?: Shares;
  z?: Shares;
}

const { length, height, width } = DRAWN;
const axle = -length * AXLE;

export const BOX_STRETCH: Stretches = {
  x: [[-length + 12, 1], [-12, 0]],
  y: [[DECK + 12, 0], [DECK + height - 12, 1]],
  z: [[-width + 10, 1], [-10, 0]],
};

// The frame under the box: rigid around the rear axle, so the springs and guards there keep their shape.
export const FRAME_STRETCH: Stretches = {
  x: [[-length + 12, 1], [axle - 27, AXLE], [axle + 27, AXLE], [-12, 0]],
  z: [[-width + 10, 1], [-10, 0]],
};

function shareAt(shares: Shares | undefined, at: number): number {
  if (!shares) {
    return 0;
  }
  const next = shares.findIndex(([from]) => at <= from);
  if (next <= 0) {
    return shares[next === 0 ? 0 : shares.length - 1][1];
  }
  const [[a, low], [b, high]] = [shares[next - 1], shares[next]];
  return low + ((high - low) * (at - a)) / (b - a);
}

// Returns a function that moves the points of the geometry to where a box of the given size puts them.
export function stretchable(geometry: BufferGeometry, { x, y, z }: Stretches): (size: BoxSize) => void {
  const position = geometry.getAttribute('position') as BufferAttribute;
  const drawn = Float32Array.from(position.array);
  const shares = new Float32Array(drawn.length);
  for (let i = 0; i < drawn.length; i += 3) {
    shares[i] = shareAt(x, drawn[i]);
    shares[i + 1] = shareAt(y, drawn[i + 1]);
    shares[i + 2] = shareAt(z, drawn[i + 2]);
  }
  return (size) => {
    // The box grows backward and toward the driver's side, both away from the origin at the cab and the curb.
    const [longer, taller, wider] = [length - size.length, size.height - height, width - size.width];
    for (let i = 0; i < drawn.length; i += 3) {
      position.array[i] = drawn[i] + shares[i] * longer;
      position.array[i + 1] = drawn[i + 1] + shares[i + 1] * taller;
      position.array[i + 2] = drawn[i + 2] + shares[i + 2] * wider;
    }
    position.needsUpdate = true;
    geometry.computeBoundingSphere();
  };
}
