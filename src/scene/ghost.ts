// An item the visitor only asks about: see-through, with a crisp line around it and a slow pulse. Green in its place in
// the load when it fits, red and hanging in the air behind the rear door when it does not.

import { Group, Matrix4, Mesh, Quaternion, ShaderMaterial, Vector3 } from 'three';
import type { Color } from 'three';
import type { Ghost, LoadPlan } from '../engine/contract.ts';
import type { ItemShop } from './items.ts';
import { clamp, easeOut, overshoot } from './motion.ts';
import { displayColor, Outline } from './outline.ts';
import { BRAND } from './palette.ts';
import { DECK } from './truck/stretch.ts';
import type { Stance } from './turns.ts';
import { middleOf, stanceOf, TURN_ROTATION, uprightStance } from './turns.ts';

const VERTEX = /* glsl */ `
varying vec3 vNormalView;
varying vec3 vView;
varying float vHigh;
void main() {
  vec4 view = modelViewMatrix * vec4( position, 1.0 );
  vNormalView = normalMatrix * normal;
  vView = -view.xyz;
  vHigh = ( modelMatrix * vec4( position, 1.0 ) ).y;
  gl_Position = projectionMatrix * view;
}
`;

// Faint in the middle, stronger toward its edges, with light from above and a band of light that climbs it.
const FRAGMENT = /* glsl */ `
uniform vec3 uColor;
uniform float uAlpha;
uniform float uTime;
varying vec3 vNormalView;
varying vec3 vView;
varying float vHigh;
void main() {
  vec3 facing = normalize( vNormalView );
  float edge = 1.0 - abs( dot( facing, normalize( vView ) ) );
  float light = 0.75 + 0.45 * clamp( facing.y * 0.7 + facing.x * -0.3, -0.4, 1.0 );
  float band = pow( 0.5 + 0.5 * sin( vHigh * 0.09 - uTime * 2.4 ), 10.0 ) * 0.16;
  float alpha = clamp( ( 0.52 + 0.4 * pow( edge, 1.4 ) + band ) * uAlpha, 0.0, 0.94 );
  vec3 color = min( vec3( 1.0 ), uColor * light + band );
  gl_FragColor = vec4( color * alpha, alpha );
}
`;

const POP = 320;
const LEAVE = 220;

interface Shown {
  group: Group;
  inTruck: boolean;
  at: Vector3;
  stance: Stance;
  half: Vector3;
  born: number;
  gone: number;
  fits: boolean;
}

export class GhostView {
  // The one in the box moves with it; the other hangs over the street.
  readonly root = new Group();
  private readonly shop: ItemShop;
  private readonly body: Group;
  private readonly outline = new Outline({ color: BRAND.green, width: 2.4, mark: 1 });
  private readonly depth: ShaderMaterial;
  private readonly fill: ShaderMaterial;
  private shown: Shown | null = null;
  private key = '';

  constructor(shop: ItemShop, body: Group) {
    this.shop = shop;
    this.body = body;
    this.depth = new ShaderMaterial({ vertexShader: VERTEX, fragmentShader: 'void main() { gl_FragColor = vec4( 0.0 ); }', colorWrite: false, transparent: true });
    this.fill = new ShaderMaterial({
      vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, premultipliedAlpha: true, toneMapped: false,
      uniforms: { uColor: { value: displayColor(BRAND.green) }, uAlpha: { value: 1 }, uTime: { value: 0 } },
    });
  }

  get active(): boolean {
    return this.shown !== null;
  }

  // The corners of the one that hangs outside, which the camera must make room for.
  get outside(): Vector3[] {
    const { shown } = this;
    return shown === null || shown.inTruck || shown.gone < Infinity ? [] : [-1, 1].flatMap((side) => [
      shown.half.clone().multiplyScalar(side).add(shown.at), new Vector3(shown.at.x + side * shown.half.x, shown.at.y + side * shown.half.y, shown.at.z - side * shown.half.z),
    ]);
  }

  // Whether the open side should show it.
  get inTruck(): boolean {
    return this.shown !== null && this.shown.inTruck && this.shown.gone === Infinity;
  }

  show(ghost: Ghost | null | undefined, plan: LoadPlan, now: number): void {
    const key = ghost ? JSON.stringify([ghost.item.kind, ghost.item.size, ghost.item.label, ghost.fits, ghost.placement?.at, ghost.placement?.turn, plan.truck.id]) : '';
    if (key === this.key) {
      return;
    }
    this.key = key;
    if (!ghost) {
      if (this.shown) {
        this.shown.gone = now;
      }
      return;
    }
    const { geometry } = this.shop.modelOf(ghost.item);
    const group = new Group();
    group.matrixAutoUpdate = false;
    [this.depth, this.fill].forEach((material, i) => {
      const mesh = new Mesh(geometry, material);
      mesh.renderOrder = 10 + i;
      group.add(mesh);
    });
    this.root.clear();
    this.root.add(group, this.outline.group);
    this.outline.around(geometry);
    const color = ghost.fits ? BRAND.green : BRAND.red;
    (this.fill.uniforms.uColor.value as Color).copy(displayColor(color));
    this.outline.color = color;
    const { inside } = plan.truck;
    const inTruck = ghost.fits && ghost.placement !== null;
    const { h, l, w } = ghost.item.size;
    // Outside, a long thing hangs across the door it does not go through.
    const across = l > w * 1.3;
    const at = inTruck && ghost.placement ? middleOf(ghost.placement, inside.width).add(new Vector3(0, DECK, 0))
      : new Vector3(-inside.length - 24 - (across ? w : l) / 2, DECK + 13 + h / 2, -inside.width / 2);
    this.shown = {
      group, inTruck, at, born: now, gone: Infinity, fits: ghost.fits,
      stance: inTruck && ghost.placement ? stanceOf(ghost.placement, plan.placements) : uprightStance(across ? TURN_ROTATION.flatTurned : new Quaternion()),
      half: across ? new Vector3(w / 2, h / 2, l / 2) : new Vector3(l / 2, h / 2, w / 2),
    };
  }

  setScreen(width: number, height: number): void {
    this.outline.setScreen(width, height);
  }

  apply(now: number): void {
    const { shown } = this;
    if (!shown) {
      return;
    }
    const left = clamp((now - shown.gone) / LEAVE);
    if (left >= 1) {
      this.root.clear();
      this.shown = null;
      return;
    }
    const seconds = now / 1000;
    const pulse = 0.5 + 0.5 * Math.sin(seconds * 2.6);
    const show = 1 - easeOut(left);
    this.fill.uniforms.uTime.value = seconds;
    this.fill.uniforms.uAlpha.value = (0.72 + 0.28 * pulse) * show;
    this.outline.alpha = (0.8 + 0.2 * pulse) * show;
    this.outline.width = 2.3 + 1.1 * pulse;
    const grow = overshoot(clamp((now - shown.born) / POP)) * (shown.fits ? 1 : 1 + 0.012 * pulse);
    const matrix = new Matrix4().makeRotationFromQuaternion(shown.stance.turn).scale(shown.stance.stretch).premultiply(new Matrix4().makeScale(grow, grow, grow));
    const at = shown.at.clone();
    if (!shown.inTruck) {
      // It hangs in the air and cannot come closer.
      at.y += Math.sin(seconds * 1.9) * 1.6;
      at.x += Math.max(0, Math.sin(seconds * 1.3)) ** 6 * 5;
    }
    matrix.setPosition(at);
    if (shown.inTruck) {
      matrix.premultiply(this.body.matrixWorld);
    }
    for (const group of [shown.group, this.outline.group]) {
      group.matrix.copy(matrix);
      group.matrixWorldNeedsUpdate = true;
    }
  }

  dispose(): void {
    this.root.clear();
    this.outline.dispose();
    this.depth.dispose();
    this.fill.dispose();
  }
}
