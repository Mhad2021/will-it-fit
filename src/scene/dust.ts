// The puff of dust where something lands: a few soft clouds that roll out from under it and thin out in half a second.
// They are worked out from the clock, like everything else, and drawn in one call.

import { Color, InstancedMesh, Matrix4, ShaderMaterial, SphereGeometry, Vector3 } from 'three';
import type { Actor } from './choreography.ts';
import { clamp, easeOut } from './motion.ts';

const MOST = 320;
const LIFE = 680;
const TURN = 2.399963;

// A ball that is thick in the middle and gone at its edge looks like a cloud, whichever way it is seen.
const VERTEX = /* glsl */ `
varying vec3 vFacing;
varying vec3 vView;
varying float vThick;
void main() {
  vec4 view = modelViewMatrix * instanceMatrix * vec4( position, 1.0 );
  vFacing = normalMatrix * mat3( instanceMatrix ) * normal;
  vView = -view.xyz;
  vThick = instanceColor.r;
  gl_Position = projectionMatrix * view;
}
`;

const FRAGMENT = /* glsl */ `
varying vec3 vFacing;
varying vec3 vView;
varying float vThick;
void main() {
  vec3 facing = normalize( vFacing );
  float middle = max( dot( facing, normalize( vView ) ), 0.0 );
  float alpha = smoothstep( 0.0, 0.9, middle ) * vThick;
  vec3 color = mix( vec3( 0.60, 0.50, 0.38 ), vec3( 1.0, 0.94, 0.82 ), clamp( facing.y * 0.5 + 0.55, 0.0, 1.0 ) );
  gl_FragColor = vec4( color, alpha );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb *= alpha;
}
`;

export class Dust {
  readonly mesh: InstancedMesh<SphereGeometry, ShaderMaterial>;
  private readonly place = new Matrix4();
  private readonly at = new Vector3();
  private readonly thick = new Color();

  constructor() {
    const material = new ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, premultipliedAlpha: true, depthWrite: false });
    this.mesh = new InstancedMesh(new SphereGeometry(1, 14, 10), material, MOST);
    this.mesh.setColorAt(0, this.thick);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.renderOrder = 2;
  }

  // Draws the puffs of everything that landed a moment ago.
  apply(actors: Iterable<Actor>, now: number): void {
    let count = 0;
    for (const { move, end, spot, node } of actors) {
      const age = (now - end) / LIFE;
      if (move !== 'in' || age <= 0 || age >= 1) {
        continue;
      }
      const { half, at } = spot;
      const strong = clamp(node.item.weight / 260, 0.3, 1.3);
      const puffs = 8 + Math.round(strong * 7);
      for (let i = 0; i < puffs && count < MOST; i += 1) {
        const turn = i * TURN + node.item.weight;
        const [c, s] = [Math.cos(turn), Math.sin(turn)];
        const lag = clamp(age * 1.2 - (i % 3) * 0.07);
        const out = easeOut(lag) * (6 + 9 * strong) * (0.75 + (i % 4) * 0.16);
        const size = (2.2 + 3.4 * strong) * (0.35 + 0.65 * easeOut(clamp(lag * 3))) * (0.75 + (i % 3) * 0.25);
        this.at.set(at.x + c * (half.x + out), at.y - half.y + size * 0.55 + lag * (2 + (i % 4) * 1.5), at.z + s * (half.z + out));
        this.place.makeScale(size, size * 0.8, size).setPosition(this.at);
        this.mesh.setMatrixAt(count, this.place);
        this.mesh.setColorAt(count, this.thick.setRGB(0.85 * clamp(lag * 9) * (1 - lag) ** 1.4, 0, 0));
        count += 1;
      }
    }
    this.mesh.count = count;
    this.mesh.visible = count > 0;
    if (count > 0) {
      this.mesh.instanceMatrix.needsUpdate = true;
      this.mesh.instanceColor!.needsUpdate = true;
    }
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.dispose();
  }
}
