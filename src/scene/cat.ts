// The cat on the roof of the truck. It sits at the edge over the open side with its tail hanging down between two words
// of the lettering, looks about while nothing goes on, and follows whatever flies past with its head. It is there for
// the visitor alone: the pictures for the visitor's model leave it out, so nobody's cat ends up on the bill.

import { Group, Mesh, Vector3 } from 'three';
import type { Material } from 'three';
import type { Actor } from './choreography.ts';
import { Model } from './models/kit.ts';
import { ellipsoid, warp } from './models/solids.ts';
import { clamp, mix } from './motion.ts';
import type { Finish } from './palette.ts';
import { BRASS, GRAIN, ORANGE_PAINT } from './palette.ts';

const COAT: Finish = { color: '#2A2C35', rough: 0.8, metal: 0, grain: GRAIN.plain };
const BIB: Finish = { color: '#F6EEDF', rough: 0.9, metal: 0, grain: GRAIN.plain };
const PINK: Finish = { color: '#E2A08F', rough: 0.7, metal: 0, grain: GRAIN.plain };
const EYE: Finish = { color: '#D8C94A', rough: 0.12, metal: 0, grain: GRAIN.plain };

function bodyModel(): Model {
  const m = new Model();
  // Sitting: broad over the haunches, upright through the chest.
  const trunk = warp(ellipsoid([4.5, 6.4, 5.2], 22), ([x, y, z]) => {
    const up = (y + 6.4) / 12.8;
    return [x * (1.08 - 0.42 * up), y, z * (1.1 - 0.5 * up) + up * 2 - 1.4];
  });
  m.add(COAT, { ...trunk, height: 12.8 }, [0, -0.6, 0]);
  m.ball(BIB, [2, 3.8, 1.5], [0, 3.4, 2.5], { sides: 14 });
  for (const x of [-1, 1]) {
    m.ball(COAT, [2.2, 2.9, 3.6], [x * 3.1, 0, 0.2], { sides: 14 });
    m.ball(BIB, [1.05, 0.8, 1.7], [x * 3.5, 0, 3.5], { sides: 10 });
    m.rod(COAT, [[x * 1.35, 6, 2.4], [x * 1.25, 1, 4]], 1.05, { end: 0.85, sides: 10 });
    m.ball(BIB, [1, 0.8, 1.3], [x * 1.25, 0, 4.4], { sides: 10 });
  }
  m.turned(ORANGE_PAINT, [[2.1, 0], [2.35, 0.3], [2.35, 0.8], [2.1, 1.1]], [0, 11, 0.9], { sides: 18 });
  m.ball(BRASS, [0.55, 0.65, 0.3], [0, 10.1, 3.2], { sides: 8 });
  // The tail comes round its side to the edge, from where it hangs on its own.
  m.tube(COAT, [[1.6, 1.4, -5], [5, 1.1, -4.4], [6.6, 0.9, -1], [6.8, 0.9, 3], [6.8, 0.4, 6.4]], 0.95, { smooth: 16, sides: 9 });
  return m;
}

function headModel(): Model {
  const m = new Model();
  m.ball(COAT, [3.3, 2.75, 2.9], [0, -0.6, 0], { sides: 22 });
  for (const x of [-1, 1]) {
    m.ball(BIB, [1.05, 0.85, 0.9], [x * 0.7, -0.1, 2.35], { sides: 12 });
    m.ball(EYE, [0.78, 0.8, 0.35], [x * 1.35, 1.7, 2.35], { sides: 14 });
    m.ball({ ...COAT, color: '#101116', rough: 0.1 }, [0.3, 0.66, 0.2], [x * 1.33, 1.84, 2.62], { sides: 10 });
    m.within([x * 1.95, 3.5, -0.1], [-8, 0, x * -20], () => {
      m.turned(COAT, [[1.35, 0], [1, 1], [0, 2.7]], [0, 0, 0], { sides: 4, turn: [0, 45, 0] });
      m.turned(PINK, [[0.8, 0], [0, 1.9]], [0, 0.2, 0.42], { sides: 4, turn: [0, 45, 0] });
    });
  }
  m.ball(BIB, [1, 0.6, 0.8], [0, -0.55, 2], { sides: 10 });
  m.ball(PINK, [0.42, 0.28, 0.3], [0, 1.05, 2.95], { sides: 8 });
  return m;
}

// One length of the hanging tail, from its joint down.
const tailModel = (from: number, to: number, tip: boolean): Model => {
  const m = new Model();
  m.tube(COAT, [[0, 0.6, 0], [0, -2, 0.3], [0, -5.4, 0]], from, { smooth: 8, end: to, sides: 9 });
  if (tip) {
    m.ball(BIB, [to * 1.12, 1.5, to * 1.12], [0, -7, 0], { sides: 10 });
  } else {
    m.ball(COAT, [to, to, to], [0, -5.4 - to, 0], { sides: 9 });
  }
  return m;
};

const TURN_MOST = 1.25;
const TILT_MOST = 0.6;

export class Cat {
  readonly root = new Group();
  private readonly head = new Group();
  private readonly tail = [new Group(), new Group(), new Group()];
  private readonly gaze = { turn: 0, tilt: 0 };
  private readonly seen = new Vector3();
  private last = 0;

  constructor(material: Material) {
    const add = (model: Model, to: Group) => {
      const mesh = new Mesh(model.cast(), material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      to.add(mesh);
    };
    add(bodyModel(), this.root);
    add(headModel(), this.head);
    this.head.position.set(0, 13, 1.1);
    this.root.add(this.head);
    const [first, second, third] = this.tail;
    add(tailModel(0.95, 0.9, false), first);
    add(tailModel(0.9, 0.85, false), second);
    add(tailModel(0.85, 0.7, true), third);
    first.position.set(6.8, 0.4, 6.6);
    second.position.y = -5.4;
    third.position.y = -5.4;
    first.add(second);
    second.add(third);
    this.root.add(first);
    // Half turned toward whoever looks at the truck from its rear.
    this.root.rotation.y = -0.42;
  }

  // Lets it look at what flies past, the nearest first, or about.
  watch(now: number, actors: Iterable<Actor>, still: boolean): void {
    const seconds = now / 1000;
    const step = clamp((now - this.last) / 1000, 0, 0.25);
    this.last = now;
    let nearest = Infinity;
    let [turn, tilt] = [Math.sin(seconds * 0.21) * 0.7 + Math.sin(seconds * 0.47 + 1) * 0.25, 0.12 + Math.sin(seconds * 0.33) * 0.12];
    this.root.updateWorldMatrix(true, false);
    for (const { move, start, end, node } of actors) {
      if (move === 'none' || now < start || now > end + 120) {
        continue;
      }
      this.root.worldToLocal(this.seen.setFromMatrixPosition(node.group.matrix)).sub(this.head.position);
      const far = this.seen.length();
      if (far < nearest) {
        nearest = far;
        turn = Math.atan2(this.seen.x, this.seen.z);
        tilt = Math.atan2(-this.seen.y, Math.hypot(this.seen.x, this.seen.z));
      }
    }
    if (still) {
      [turn, tilt] = [0, 0.1];
    }
    // A cat turns its head fast and then holds it.
    const share = 1 - Math.exp(-step * (nearest < Infinity ? 9 : 2.4));
    this.gaze.turn = mix(this.gaze.turn, clamp(turn, -TURN_MOST, TURN_MOST), share);
    this.gaze.tilt = mix(this.gaze.tilt, clamp(tilt, -0.35, TILT_MOST), share);
    this.head.rotation.set(this.gaze.tilt, this.gaze.turn, 0, 'YXZ');
    const eager = nearest < Infinity ? 1.5 : 1;
    this.tail.forEach((joint, i) => {
      const sway = still ? 0 : Math.sin(seconds * 1.25 * eager - i * 0.8) * (0.1 + i * 0.07) + Math.sin(seconds * 0.41 - i * 0.5) * 0.07;
      joint.rotation.z = sway + 0.05 + i * 0.05;
    });
  }

  dispose(): void {
    this.root.traverse((thing) => {
      if (thing instanceof Mesh) {
        thing.geometry.dispose();
      }
    });
  }
}
