// The ways through the air: from the curb over the rail into the truck, out again, and from one place in the load to
// another. An item comes in through the open side a little toward the rear of its place, where nothing stands yet, and
// slides home and drops the last inches, so it lands instead of stopping.

import { Quaternion, Vector3 } from 'three';
import { clamp, easeInOut, easeOut, mix, smooth } from './motion.ts';

export interface Pose {
  at: Vector3;
  turn: Quaternion;
}

export interface Way {
  from: Pose;
  to: Pose;
  // Half the height and half the depth of the item once turned.
  half: { y: number; z: number };
  // The underside of the rail over the open side.
  ceiling: number;
}

// The share of the time spent outside, before it passes the rail.
const OUTSIDE = 0.62;

const [a, b, c, tip] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
const lean = new Quaternion();
const ALONG = new Vector3(1, 0, 0);

function bezier(out: Vector3, points: [Vector3, Vector3, Vector3, Vector3], t: number): Vector3 {
  const [w0, w1, w2, w3] = [(1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t ** 2 * (1 - t), t ** 3];
  const [p0, p1, p2, p3] = points;
  return out.set(
    p0.x * w0 + p1.x * w1 + p2.x * w2 + p3.x * w3, p0.y * w0 + p1.y * w1 + p2.y * w2 + p3.y * w3, p0.z * w0 + p1.z * w1 + p2.z * w2 + p3.z * w3,
  );
}

// Where it passes the rail: beside its place, a hand's width up, just outside.
function gate({ to, half, ceiling }: Way): Vector3 {
  return a.set(to.at.x - 27, Math.min(to.at.y + 7, Math.max(to.at.y, ceiling - half.y - 1.5)), Math.max(to.at.z + 12, 13 + half.z));
}

export function flyIn(way: Way, share: number, out: Pose): void {
  const { from, to } = way;
  const door = gate(way);
  if (share < OUTSIDE) {
    const t = (share / OUTSIDE) ** 1.55;
    const rise = 34 + Math.abs(door.y - from.at.y) * 0.55 + Math.abs(door.x - from.at.x) * 0.1;
    b.set(from.at.x, from.at.y + rise, from.at.z - 6);
    c.set(door.x - 12, door.y + rise * 0.42, door.z + 44);
    bezier(out.at, [from.at, b, c, door], t);
  } else {
    const t = (share - OUTSIDE) / (1 - OUTSIDE);
    const near = 1 - (1 - t) ** 2;
    out.at.set(mix(door.x, to.at.x, near), mix(door.y, to.at.y, t ** 2.6), mix(door.z, to.at.z, near));
  }
  out.turn.slerpQuaternions(from.turn, to.turn, easeInOut(clamp((share - 0.05) / 0.56)));
  // It leans into the curve on the way over.
  lean.setFromAxisAngle(ALONG, -Math.sin(clamp(share / OUTSIDE) * Math.PI) * 0.32);
  out.turn.premultiply(lean);
}

export function flyOut(way: Way, share: number, out: Pose): void {
  // The same way backward, from its place in the truck to the curb.
  const back = { ...way, from: way.to, to: way.from };
  const early = share < 0.3 ? share * 0.9 : 0.27 + ((share - 0.3) / 0.7) * 0.73;
  const door = tip.copy(gate(back));
  if (early < 1 - OUTSIDE) {
    const t = early / (1 - OUTSIDE);
    out.at.set(mix(way.from.at.x, door.x, t * t), mix(way.from.at.y, door.y, easeOut(t)), mix(way.from.at.z, door.z, t * t));
  } else {
    const t = (early - 1 + OUTSIDE) / OUTSIDE;
    const rise = 26 + Math.abs(door.y - way.to.at.y) * 0.35;
    b.set(door.x - 6, door.y + rise * 0.5, door.z + 40);
    c.set(way.to.at.x, way.to.at.y + rise, way.to.at.z - 4);
    bezier(out.at, [door, b, c, way.to.at], t);
  }
  out.turn.slerpQuaternions(way.from.turn, way.to.turn, smooth(0.25, 0.85, share));
}

// From place to place within the load: up a little, out toward the open side, along, and down again.
export function glide({ from, to }: Pick<Way, 'from' | 'to'>, share: number, out: Pose): void {
  const t = easeInOut(share);
  const gap = from.at.distanceTo(to.at);
  const bow = Math.sin(Math.PI * smooth(0, 1, share));
  out.at.lerpVectors(from.at, to.at, t);
  out.at.y += bow * Math.min(9, 3 + gap * 0.05);
  out.at.z += bow * Math.min(46, gap * 0.22);
  out.turn.slerpQuaternions(from.turn, to.turn, t);
}
