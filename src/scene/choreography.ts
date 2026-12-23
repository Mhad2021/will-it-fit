// Turns one plan of the load into the next. It keeps, for each thing on the street or in the truck, where it is going,
// where it came from and when, and works out from the clock alone where everything stands at any moment, so the same
// plans at the same times give the same picture, and a snapshot can ask for the moment when all of it is done.

import { Group, Matrix4, Quaternion, Vector3 } from 'three';
import type { LoadItem, LoadPlan, Placement } from '../engine/contract.ts';
import type { CurbSpot } from './staging.ts';
import { curbSpots } from './staging.ts';
import type { Pose } from './flight.ts';
import { flyIn, flyOut, glide } from './flight.ts';
import type { ItemNode, ItemShop } from './items.ts';
import { clamp, easeOut, mix, overshoot, ring } from './motion.ts';
import { DECK } from './truck/stretch.ts';
import { RAMP } from './truck/box.ts';
import type { Stance } from './turns.ts';
import { middleOf, stanceOf, uprightStance } from './turns.ts';

// A moment after everything is done.
export const DONE = 1e12;

const POP = 270;
// How long a thing stands on the curb before it may go.
const BEAT = 430;
const FADE = 380;
const UPRIGHT = new Vector3(0, 1, 0);
// What gives when it lands.
const SOFT = /sofa|seat|chair|sectional|ottoman|recliner|rug/;

interface Spot extends Pose, Stance {
  // In the truck the place is that of the box, which rides on its springs.
  inTruck: boolean;
  half: { x: number; y: number; z: number };
}

type Move = 'none' | 'in' | 'out' | 'glide';

export interface Actor {
  node: ItemNode;
  spot: Spot;
  from: Pose;
  // How it was drawn out where it comes from.
  stretched: Vector3;
  move: Move;
  start: number;
  end: number;
  // When it pops up on the curb, and when it starts to fade.
  born: number;
  gone: number;
  order: number;
}

// A change of what the springs carry: from `at` on, this many pounds more this far behind the cab.
export interface Burden {
  at: number;
  weight: number;
  x: number;
}

// The time a load of any size may take, from the moment it is shown to the last landing.
const LIMIT = 4900;

// How fast a queue of this many goes when its first sets off after `wait`: three things one by one, eighty like a zipper.
export function paceOf(count: number, wait = BEAT): { gap: number; flight: number } {
  const flight = 940 - 330 * clamp((count - 3) / 45);
  const eager = 430 * (3 / Math.max(3, count)) ** 0.6;
  return { gap: Math.max(8, Math.min(eager, (LIMIT - wait - flight) / Math.max(1, count - 1))), flight };
}

const scratch = { stretch: new Vector3(), pose: { at: new Vector3(), turn: new Quaternion() }, goal: { at: new Vector3(), turn: new Quaternion() }, matrix: new Matrix4() };

export class Choreography {
  readonly root = new Group();
  readonly actors = new Map<string, Actor>();
  burdens: Burden[] = [];
  // When the last thing stops.
  done = -DONE;
  private readonly shop: ItemShop;
  private readonly body: Group;
  private readonly frameTurn = new Quaternion();
  private ceiling = 0;
  // The pace of the queue now under way.
  private gap = Infinity;
  private shown = '';

  constructor(shop: ItemShop, body: Group) {
    this.shop = shop;
    this.body = body;
  }

  // Sets off for a new plan. `ready` is when the way into the truck is open; `cut` skips every move.
  show(plan: LoadPlan, now: number, { ready, cut }: { ready: number; cut: boolean }): void {
    // The page shows a plan again whenever anything beside it changes. That must not hold up what is on its way.
    const shown = JSON.stringify([plan.truck.id, plan.placements.map(({ uid, at, turn, order }) => [uid, at, turn, order]), plan.leftOut.map(({ uid }) => uid)]);
    if (shown === this.shown && !cut) {
      return;
    }
    this.shown = shown;
    const { length, height } = plan.truck.inside;
    this.ceiling = DECK + height;
    const placed = new Map(plan.placements.map((placement) => [placement.uid, placement]));
    const kept = new Set([...placed.keys(), ...plan.leftOut.map(({ uid }) => uid)]);
    this.burdens = this.burdens.filter(({ at }) => now - at < 3000 && at > -DONE);
    this.dropGone(kept, now, { length, cut });

    const area = { left: -length - RAMP + 16, right: 64 };
    const waiting = plan.leftOut.map((item) => item);
    const stay = curbSpots(waiting, area);
    const fresh = plan.placements.filter(({ uid }) => !this.actors.has(uid)).sort((a, b) => b.order - a.order);
    const taken = [...stay.values()].reduce((most, { uid, x }) => Math.max(most, x + (waiting.find((item) => item.uid === uid)?.size.l ?? 0) / 2 + 6), area.left);
    const stage = curbSpots(fresh.map(({ item }) => item), { ...area, left: taken });

    let popped = 0;
    const step = Math.min(34, 340 / Math.max(1, fresh.length + waiting.length));
    waiting.forEach((item) => {
      const spot = this.curbSpot(item, stay.get(item.uid), area.left);
      const actor = this.actors.get(item.uid);
      if (!actor) {
        this.enter(item, spot, now + step * popped);
        popped += 1;
      } else if (actor.spot.inTruck || actor.spot.at.distanceTo(spot.at) > 0.5) {
        this.send(actor, spot, now, { move: actor.spot.inTruck ? 'out' : 'glide', length: 640 });
      }
    });
    for (const placement of [...fresh].reverse()) {
      const spot = this.curbSpot(placement.item, stage.get(placement.uid), area.left);
      const actor = this.enter(placement.item, spot, stage.has(placement.uid) ? now + step * popped : DONE);
      popped += 1;
      Object.assign(actor, { move: 'in', start: DONE, end: DONE });
    }
    plan.placements.forEach((placement) => this.direct(placement, plan, now));
    this.queue(now, ready);
    if (cut) {
      this.actors.forEach((actor) => Object.assign(actor, { move: 'none', born: -DONE, start: -DONE, end: -DONE }));
    }
    this.weigh(plan, now);
    this.done = Math.max(...[...this.actors.values()].map(({ end, born, gone }) => Math.max(end, born + POP, gone < DONE ? gone + FADE : -DONE)), -DONE);
  }

  private dropGone(kept: Set<string>, now: number, { length, cut }: { length: number; cut: boolean }): void {
    for (const [uid, actor] of this.actors) {
      if (kept.has(uid)) {
        // It came back before it was gone.
        actor.gone = DONE;
      } else if (cut || actor.gone + FADE < now || now < actor.born) {
        this.remove(uid);
      } else if (actor.gone === DONE) {
        const { x } = actor.spot.at;
        const spot = this.curbSpot(actor.node.item, { uid, x: Math.min(x - 34, -length * 0.3), y: 6.4, z: 92, yaw: 0.2 }, 0);
        if (actor.spot.inTruck && now >= actor.end) {
          this.burdens.push({ at: -DONE + 1, weight: actor.node.item.weight, x }, { at: now, weight: -actor.node.item.weight, x });
        }
        this.send(actor, spot, now, { move: actor.spot.inTruck ? 'out' : 'glide', length: actor.spot.inTruck ? 700 : 1 });
        actor.gone = actor.end + 120;
      }
    }
  }

  private remove(uid: string): void {
    const actor = this.actors.get(uid);
    if (actor) {
      this.root.remove(actor.node.group);
      actor.node.dispose();
      this.actors.delete(uid);
    }
  }

  // An item as it stands on the curb: as in a home, its foot on the ground.
  private curbSpot({ size: { l, h, w } }: LoadItem, spot: CurbSpot | undefined, left: number): Spot {
    const { x, y, z, yaw } = spot ?? { x: left + 40, y: 6.4, z: 70, yaw: 0 };
    return {
      inTruck: false, at: new Vector3(x, y + h / 2, z), ...uprightStance(new Quaternion().setFromAxisAngle(UPRIGHT, yaw)), half: { x: l / 2, y: h / 2, z: w / 2 },
    };
  }

  private enter(item: LoadItem, spot: Spot, born: number): Actor {
    const actor: Actor = {
      node: this.shop.node(item), spot, from: { at: spot.at.clone(), turn: spot.turn.clone() }, move: 'none', start: born, end: born, born, gone: DONE,
      order: 0, stretched: spot.stretch,
    };
    this.actors.set(item.uid, actor);
    this.root.add(actor.node.group);
    return actor;
  }

  private send(actor: Actor, spot: Spot, now: number, { move, length }: { move: Move; length: number }): void {
    const from = { at: new Vector3(), turn: new Quaternion() };
    this.pose(actor, now, from);
    Object.assign(actor, { from, stretched: actor.spot.stretch, spot, move, start: now, end: now + length });
  }

  // Gives a placed item its place, and says how it gets there. New ones and those from the curb join the queue.
  private direct(placement: Placement, { placements, truck: { inside: { width } } }: LoadPlan, now: number): void {
    const { uid, at, size, order } = placement;
    const actor = this.actors.get(uid)!;
    const middle = middleOf({ at, size }, width);
    middle.y += DECK;
    const spot: Spot = { inTruck: true, at: middle, ...stanceOf(placement, placements), half: { x: size.x / 2, y: size.y / 2, z: size.z / 2 } };
    actor.order = order;
    if (!actor.spot.inTruck) {
      // On the curb, or on its way back to it.
      const from = { at: new Vector3(), turn: new Quaternion() };
      this.pose(actor, Math.max(now, Math.min(actor.born + POP, DONE - 1)), from);
      Object.assign(actor, { from, stretched: actor.spot.stretch, spot, move: 'in', start: DONE, end: DONE });
    } else if (actor.spot.at.distanceTo(middle) > 0.05 || actor.spot.half.x !== spot.half.x) {
      if (now < actor.start) {
        actor.spot = spot;
      } else {
        const gap = actor.spot.at.distanceTo(middle);
        this.send(actor, spot, now + (order % 12) * 16, { move: 'glide', length: 520 + Math.min(420, gap * 3.2) });
      }
    }
  }

  // Everything that waits to go goes in loading order.
  private queue(now: number, ready: number): void {
    const waiting = [...this.actors.values()].filter(({ move, start }) => move === 'in' && start > now).sort((a, b) => a.order - b.order);
    // Those on their way already keep their time. The first of a new load waits until it has been seen on the curb.
    const soonest = Math.min(...waiting.map(({ start }) => start));
    const [first] = waiting;
    const seen = first && first.born < DONE ? first.born + BEAT : now + BEAT;
    let next = soonest < DONE ? Math.max(now + 60, soonest, ready) : Math.max(ready, seen);
    const { gap: eager, flight } = paceOf(waiting.length, next - now);
    // What joins a queue under way does not slow it down.
    const gap = soonest < DONE ? Math.min(this.gap, eager) : eager;
    this.gap = gap;
    const left: { at: Vector3; start: number }[] = [];
    for (const actor of waiting) {
      if (actor.born === DONE) {
        // There was no room for it on the curb, so it pops up just before it goes, where one that has left stood.
        actor.born = Math.max(now, next - POP - 160);
        const free = left.findIndex(({ start }) => start < actor.born);
        if (free >= 0) {
          const [{ at }] = left.splice(free, 1);
          actor.from.at.set(at.x, 6.4 + actor.node.item.size.h / 2, at.z);
        }
      }
      actor.start = Math.max(next, actor.born + POP * 0.7);
      actor.end = actor.start + flight;
      left.push({ at: actor.from.at.clone(), start: actor.start });
      next = actor.start + gap;
    }
  }

  // What the springs carry, and since when.
  private weigh(plan: LoadPlan, now: number): void {
    const settled = this.burdens;
    this.burdens = plan.placements.map(({ uid, item: { weight }, at, size }) => {
      const actor = this.actors.get(uid)!;
      return { at: actor.move === 'in' ? actor.end : -DONE, weight, x: -(at.x + size.x / 2) };
    });
    this.burdens.push(...settled.filter(({ at }) => at > now - 3000 || at === -DONE + 1));
  }

  // Where a place in the truck is on the street, as the springs have it now.
  private onStreet(spot: Spot, out: Pose): Pose {
    out.at.copy(spot.at);
    out.turn.copy(spot.turn);
    if (spot.inTruck) {
      out.at.applyMatrix4(this.body.matrixWorld);
      out.turn.premultiply(this.frameTurn.setFromRotationMatrix(this.body.matrixWorld));
    }
    return out;
  }

  private pose(actor: Actor, now: number, out: Pose): void {
    const goal = this.onStreet(actor.spot, scratch.goal);
    if (actor.move === 'none' || now >= actor.end) {
      out.at.copy(goal.at);
      out.turn.copy(goal.turn);
      return;
    }
    const share = clamp((now - actor.start) / Math.max(1, actor.end - actor.start));
    if (share === 0) {
      out.at.copy(actor.from.at);
      out.turn.copy(actor.from.turn);
      return;
    }
    const way = { from: actor.from, to: goal, half: actor.spot.half, ceiling: this.ceiling };
    if (actor.move === 'in') {
      flyIn(way, share, out);
    } else if (actor.move === 'out') {
      flyOut(way, share, out);
    } else {
      glide(way, share, out);
    }
  }

  // Puts everything where it is at this moment.
  apply(now: number): void {
    for (const actor of this.actors.values()) {
      const { node, born, start, end, move, gone, spot } = actor;
      const { group } = node;
      group.visible = now >= born && now < gone + FADE;
      if (!group.visible) {
        continue;
      }
      const { pose, matrix, stretch } = scratch;
      this.pose(actor, now, pose);
      const size = overshoot(clamp((now - born) / POP));
      const [tall, flat] = this.squash(actor, now);
      node.fade(now > gone ? 1 - easeOut(clamp((now - gone) / FADE)) : 1);
      // It is squashed toward its own foot.
      const rest = move !== 'none' && now < start ? node.item.size.h / 2 : spot.half.y;
      pose.at.y -= rest * (1 - tall * size);
      stretch.lerpVectors(actor.stretched, spot.stretch, move === 'none' ? 1 : clamp((now - start) / Math.max(1, end - start)));
      matrix.makeRotationFromQuaternion(pose.turn).scale(stretch);
      matrix.premultiply(new Matrix4().makeScale(flat * size, tall * size, flat * size)).setPosition(pose.at);
      group.matrix.copy(matrix);
      group.matrixWorldNeedsUpdate = true;
    }
  }

  // How tall and how wide a thing is drawn while it crouches to jump and gives as it lands.
  private squash({ move, start, end, node, spot }: Actor, now: number): [number, number] {
    if (move === 'none' || (now < start && move !== 'in')) {
      return [1, 1];
    }
    const { group, kind } = node.item;
    const soft = group === 'mattress' || SOFT.test(kind) ? 1.5 : 1;
    if (now < end) {
      const crouch = Math.sin((clamp((now - start + 130) / 130) * Math.PI) / 2) * (move === 'in' ? 1 : 0);
      const [air, off] = [(now - start) / (end - start), clamp((now - start) / 80)];
      const tall = mix(1 - 0.12 * crouch, 1 + 0.08 * Math.max(0, Math.sin(clamp(air / 0.45) * Math.PI)), off);
      return [tall, 1 - (tall - 1) * 0.4];
    }
    const since = (now - end) / 1000;
    if (since > 0.7) {
      return [1, 1];
    }
    const give = -0.13 * soft * (ring(since, 4.6, 0.32) - ring(since, 24, 0.7)) * (move === 'glide' ? 0.45 : 1);
    return [1 + give, spot.inTruck ? 1 - give * 0.12 : 1 - give * 0.4];
  }

  // Lets go of what has faded.
  prune(now: number): void {
    for (const [uid, { gone }] of this.actors) {
      if (gone + FADE < now) {
        this.remove(uid);
      }
    }
  }

  dispose(): void {
    [...this.actors.keys()].forEach((uid) => this.remove(uid));
  }
}
