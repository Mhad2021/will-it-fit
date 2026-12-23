// Where the scene is seen from. Each place to look from is a direction and a set of points that must be in the picture;
// the distance follows from the part of the canvas the page's panels leave free, so a 10 ft and a 26 ft truck both fill
// a wide desktop and a phone. Dragging turns around the truck and the wheel comes closer, within limits.

import { PerspectiveCamera, Vector3 } from 'three';
import type { Insets, ViewAngle } from '../engine/contract.ts';
import { clamp, easeInOut, mix } from './motion.ts';

const FOV = 24;
const DEGREE = Math.PI / 180;

export interface Shot {
  // Degrees around the truck from straight across the curb, toward the rear.
  around: number;
  // Degrees over the ground.
  above: number;
  // What must be in the picture.
  points: Vector3[];
  // The share of the free part of the canvas to leave empty at each side.
  air: number;
}

interface Pose {
  around: number;
  above: number;
  target: Vector3;
  distance: number;
  // How far the middle of the picture is from the middle of the canvas, in pixels.
  shift: { x: number; y: number };
}

export interface Frame {
  width: number;
  height: number;
  insets: Insets;
}

const LOWEST = 3;
const HIGHEST = 88;

function basis({ around, above }: { around: number; above: number }) {
  const [turn, rise] = [around * DEGREE, above * DEGREE];
  // From the target to the camera: at 0 it looks straight at the passenger's side, at 90 through the rear door.
  const back = new Vector3(-Math.sin(turn) * Math.cos(rise), Math.sin(rise), Math.cos(turn) * Math.cos(rise));
  const right = new Vector3(Math.cos(turn), 0, Math.sin(turn));
  return { back, right, up: back.clone().cross(right) };
}

// The target and the distance at which the points just fill the free part of the frame.
export function fit({ around, above, points, air }: Shot, { width, height, insets }: Frame): Pose {
  const { back, right, up } = basis({ around, above });
  const wide = Math.max(60, width - insets.left - insets.right) * (1 - 2 * air);
  const tall = Math.max(60, height - insets.top - insets.bottom) * (1 - 2 * air);
  const lens = height / 2 / Math.tan((FOV * DEGREE) / 2);
  const spots = points.map((point) => [point.dot(right), point.dot(up), point.dot(back)]);
  const middle = (axis: number) => {
    const values = spots.map((spot) => spot[axis]);
    return (Math.min(...values) + Math.max(...values)) / 2;
  };
  let [x, y, distance] = [middle(0), middle(1), 2000];
  const depth = middle(2);
  for (let round = 0; round < 14; round += 1) {
    const seen = spots.map(([a, b, c]) => {
      const scale = lens / Math.max(40, distance - (c - depth));
      return [(a - x) * scale, (b - y) * scale];
    });
    const [xs, ys] = [seen.map(([a]) => a), seen.map(([, b]) => b)];
    const [left, rightmost, low, high] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    x += ((left + rightmost) / 2) * (distance / lens);
    y += ((low + high) / 2) * (distance / lens);
    distance *= Math.max((rightmost - left) / wide, (high - low) / tall);
  }
  const target = right.clone().multiplyScalar(x).addScaledVector(up, y).addScaledVector(back, depth);
  return { around, above, target, distance, shift: { x: (insets.left - insets.right) / 2, y: (insets.top - insets.bottom) / 2 } };
}

// Puts a camera there, with the middle of the picture in the middle of the free part of the frame.
export function aim(camera: PerspectiveCamera, { around, above, target, distance, shift }: Pose, { width, height }: Frame): void {
  const { back, up } = basis({ around, above });
  camera.position.copy(target).addScaledVector(back, distance);
  camera.up.copy(up);
  camera.lookAt(target);
  camera.aspect = width / height;
  camera.near = Math.max(8, distance - 900);
  camera.far = distance + 1500;
  camera.setViewOffset(width, height, -shift.x, -shift.y, width, height);
  camera.updateMatrixWorld();
}

export const newCamera = () => new PerspectiveCamera(FOV, 1, 10, 4000);

const NO_INSETS: Insets = { top: 0, right: 0, bottom: 0, left: 0 };
const TRAVEL = 1150;

export class CameraRig {
  readonly camera = newCamera();
  angle: ViewAngle = 'home';
  private insets = NO_INSETS;
  private frame: Frame = { width: 1, height: 1, insets: NO_INSETS };
  private from: Pose | null = null;
  private left = -Infinity;
  // What the visitor added by hand.
  private turned = { around: 0, above: 0, zoom: 1 };
  private touched = -Infinity;
  private pose: Pose = { around: 36, above: 22, target: new Vector3(), distance: 1000, shift: { x: 0, y: 0 } };

  resize(width: number, height: number): void {
    // A little air under the truck, where the page has its buttons.
    const { insets } = this;
    this.frame = { width: Math.max(1, width), height: Math.max(1, height), insets: { ...insets, bottom: insets.bottom + Math.min(76, height * 0.085) } };
  }

  // Returns whether they are others than before.
  setInsets(insets: Insets): boolean {
    const { top, right, bottom, left } = this.insets;
    const changed = Math.abs(insets.top - top) + Math.abs(insets.right - right) + Math.abs(insets.bottom - bottom) + Math.abs(insets.left - left) > 1;
    this.insets = { ...insets };
    this.resize(this.frame.width, this.frame.height);
    return changed;
  }

  get free(): { width: number; height: number } {
    const { width, height, insets } = this.frame;
    return { width: Math.max(1, width - insets.left - insets.right), height: Math.max(1, height - insets.top - insets.bottom) };
  }

  get above(): number {
    return this.pose.above;
  }

  look(angle: ViewAngle, now: number, cut: boolean): void {
    this.angle = angle;
    this.from = cut ? null : { ...this.pose, target: this.pose.target.clone() };
    this.left = now;
    this.turned = { around: 0, above: 0, zoom: 1 };
  }

  // Goes from what it shows now to what it should show, when something new has to be in the picture.
  ease(now: number): void {
    this.from = { ...this.pose, target: this.pose.target.clone() };
    this.left = now;
  }

  // Turns by pixels of a drag.
  turn(dx: number, dy: number, now: number): void {
    this.turned.around += dx * 0.26;
    this.turned.above = clamp(this.turned.above + dy * 0.2, LOWEST - this.pose.above + this.turned.above, HIGHEST - this.pose.above + this.turned.above);
    this.touched = now;
  }

  zoom(by: number, now: number): void {
    this.turned.zoom = clamp(this.turned.zoom * by, 0.42, 1.5);
    this.touched = now;
  }

  // Whether it is still on its way to the place it was sent.
  travelling(now: number): boolean {
    return this.from !== null && now - this.left < TRAVEL;
  }

  // Moves the camera to where it should be now, for the shot of the angle it looks from. `drift` is how much it may
  // wander on its own.
  update(shot: Shot, now: number, drift: number): void {
    const { turned } = this;
    // After a drag the camera holds still for a while before it wanders again.
    const calm = drift * clamp((now - this.touched - 2500) / 3000);
    // Seen from straight above a turn of the camera looks like a crooked picture, so there it only sways.
    const level = shot.above > 60 ? 0 : 1;
    const wander = { around: Math.sin(now / 5200) * 2.2 * calm * level, above: Math.sin(now / 7400 + 1) * 0.7 * calm };
    const goal = fit(shot, this.frame);
    goal.around += turned.around + wander.around;
    goal.above = clamp(goal.above + turned.above + wander.above, LOWEST, HIGHEST);
    goal.distance *= turned.zoom;
    const share = this.from ? easeInOut(clamp((now - this.left) / TRAVEL)) : 1;
    this.pose = this.from && share < 1 ? {
      around: mix(this.from.around, goal.around, share), above: mix(this.from.above, goal.above, share),
      target: this.from.target.clone().lerp(goal.target, share), distance: mix(this.from.distance, goal.distance, share),
      shift: { x: mix(this.from.shift.x, goal.shift.x, share), y: mix(this.from.shift.y, goal.shift.y, share) },
    } : goal;
    if (share === 1) {
      this.from = null;
    }
    aim(this.camera, this.pose, this.frame);
  }
}
