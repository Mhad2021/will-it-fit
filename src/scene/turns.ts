// From the packer's axes to the scene's. The scene stands the truck as a passer-by on the sidewalk sees it, driving off
// to the right: its cab toward +x, up +y, and the passenger's side, where the curb is, toward the viewer at +z. The
// packer counts x from the cab to the rear door, so its x runs the other way here, which also puts the driver on the
// left of the truck, as in the US.

import { Matrix4, Quaternion, Vector3 } from 'three';
import type { Placement, Size, Turn } from '../engine/contract.ts';

type Axis = [number, number, number];

// Where the length, the height and the front of an item point once it is turned. Each keeps the side worth seeing, the
// front of a chest or the face of a mattress, toward the open side (+z) or the rear door (-x).
const POINTS: Record<Turn, [Axis, Axis, Axis]> = {
  flat: [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
  flatTurned: [[0, 0, 1], [0, 1, 0], [-1, 0, 0]],
  onEnd: [[0, 1, 0], [-1, 0, 0], [0, 0, 1]],
  onEndTurned: [[0, -1, 0], [0, 0, 1], [-1, 0, 0]],
  onSide: [[1, 0, 0], [0, 0, 1], [0, -1, 0]],
  onSideTurned: [[0, 0, 1], [-1, 0, 0], [0, -1, 0]],
};

const turnOf = ([length, height, front]: [Axis, Axis, Axis]) => new Quaternion().setFromRotationMatrix(
  new Matrix4().makeBasis(new Vector3(...length), new Vector3(...height), new Vector3(...front)),
);

export const TURN_ROTATION = Object.fromEntries(
  Object.entries(POINTS).map(([turn, axes]) => [turn, turnOf(axes)]),
) as Record<Turn, Quaternion>;

// How an item is drawn in its place: its rotation, and how much its own length, height and depth are drawn out to fill
// the place when it stands a quarter turn from how it was packed.
export interface Stance {
  turn: Quaternion;
  stretch: Vector3;
}

const AS_IT_IS = new Vector3(1, 1, 1);

// How far a footprint may be from square for the item to be turned in it. A washer 27 by 30 passes, a dresser does not.
const NEARLY_SQUARE = 1.24;

// The share of a face, seen along `out`, that what stands before it within an arm's reach hides.
function hidden(face: Placement, others: readonly Placement[], out: 'x' | 'z'): number {
  const across = out === 'x' ? 'z' : 'x';
  const front = face.at[out] + face.size[out];
  const covered = others.reduce((sum, { uid, at, size }) => {
    if (uid === face.uid || at[out] < front - 1 || at[out] > front + 44) {
      return sum;
    }
    const span = (axis: 'x' | 'y' | 'z') => Math.max(0, Math.min(at[axis] + size[axis], face.at[axis] + face.size[axis]) - Math.max(at[axis], face.at[axis]));
    return sum + span(across) * span('y');
  }, 0);
  return covered / (face.size[across] * face.size.y);
}

// Shows the front of an item to the open side, or to the rear door, as it was packed. One with a footprint close to
// square may face either way, so it turns to where nothing stands before it, and a washer shows its door.
export function stanceOf(placement: Placement, others: readonly Placement[]): Stance {
  const { turn, size, item: { size: { l, w }, group } } = placement;
  const packed = { turn: TURN_ROTATION[turn], stretch: AS_IT_IS };
  if ((turn !== 'flat' && turn !== 'flatTurned') || Math.max(l / w, w / l) > NEARLY_SQUARE || group === 'box') {
    return packed;
  }
  const faces = hidden(placement, others, 'z') < 0.5 ? 'flat' : hidden(placement, others, 'x') < 0.5 ? 'flatTurned' : turn;
  return faces === turn ? packed : {
    turn: TURN_ROTATION[faces], stretch: faces === 'flat' ? new Vector3(size.x / l, 1, size.z / w) : new Vector3(size.z / l, 1, size.x / w),
  };
}

export const uprightStance = (turn: Quaternion): Stance => ({ turn, stretch: AS_IT_IS });

// The size of the box a stance fills, along the axes of the scene.
export function filledBy({ turn, stretch }: Stance, { l, h, w }: Size): Vector3 {
  const reach = new Vector3();
  [new Vector3(l * stretch.x, 0, 0), new Vector3(0, h * stretch.y, 0), new Vector3(0, 0, w * stretch.z)].forEach((side) => {
    side.applyQuaternion(turn);
    reach.add(new Vector3(Math.abs(side.x), Math.abs(side.y), Math.abs(side.z)));
  });
  return reach;
}

// The middle of a placement in the cargo box, whose corner at the cab, the floor and the passenger's side is the origin.
export function middleOf({ at, size }: Pick<Placement, 'at' | 'size'>, width: number): Vector3 {
  return new Vector3(-(at.x + size.x / 2), at.y + size.y / 2, at.z + size.z / 2 - width);
}
