// A crisp line around an item, as thick on the screen wherever the item is, drawn over all that stands in front of it.
// The item is first marked in the stencil, then drawn once more a few pixels larger everywhere but there.

import {
  AlwaysStencilFunc, BufferAttribute, BufferGeometry, Color, DoubleSide, Group, Mesh, NotEqualStencilFunc, ReplaceStencilOp, ShaderMaterial, Vector2,
  Vector3,
} from 'three';
import { placeKey } from './models/solids.ts';

// The geometry of an item with one way out per place, so its enlarged copy does not tear at the edges.
function shellOf(geometry: BufferGeometry): BufferGeometry {
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const sums = new Map<number, Vector3>();
  const key = (i: number) => placeKey(position.getX(i), position.getY(i), position.getZ(i));
  const point = new Vector3();
  for (let i = 0; i < position.count; i += 1) {
    const sum = sums.get(key(i)) ?? new Vector3();
    sums.set(key(i), sum.add(point.fromBufferAttribute(normal, i)));
  }
  const out = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i += 1) {
    sums.get(key(i))!.clone().normalize().toArray(out, i * 3);
  }
  const shell = new BufferGeometry();
  shell.setAttribute('position', position);
  shell.setAttribute('normal', new BufferAttribute(out, 3));
  shell.setIndex(geometry.getIndex());
  shell.boundingSphere = geometry.boundingSphere;
  return shell;
}

const LINE_VERTEX = /* glsl */ `
uniform vec2 uScreen;
uniform float uWidth;
void main() {
  gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
  vec4 way = projectionMatrix * vec4( normalize( normalMatrix * normal ), 0.0 );
  vec2 side = way.xy * uScreen;
  gl_Position.xy += normalize( side + vec2( 1e-5 ) ) * uWidth * 2.0 / uScreen * gl_Position.w;
}
`;

const PLAIN_VERTEX = 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }';

export interface OutlineLook {
  color: string;
  // In pixels of the page.
  width: number;
  // Marks its own items in the stencil, so two outlines do not cut each other.
  mark: number;
}

export class Outline {
  readonly group = new Group();
  private readonly line: ShaderMaterial;
  private readonly mark: ShaderMaterial;
  private readonly screen = new Vector2(1, 1);
  private readonly shells = new Map<BufferGeometry, BufferGeometry>();

  constructor({ color, width, mark }: OutlineLook) {
    const over = { depthTest: false, depthWrite: false, transparent: true, toneMapped: false };
    this.mark = new ShaderMaterial({
      ...over, vertexShader: PLAIN_VERTEX, fragmentShader: 'void main() { gl_FragColor = vec4( 0.0 ); }', colorWrite: false, side: DoubleSide,
      stencilWrite: true, stencilFunc: AlwaysStencilFunc, stencilRef: mark, stencilZPass: ReplaceStencilOp, stencilZFail: ReplaceStencilOp,
    });
    this.line = new ShaderMaterial({
      ...over, vertexShader: LINE_VERTEX, side: DoubleSide,
      fragmentShader: 'uniform vec3 uColor; uniform float uAlpha; void main() { gl_FragColor = vec4( uColor * uAlpha, uAlpha ); }',
      premultipliedAlpha: true,
      uniforms: { uScreen: { value: this.screen }, uWidth: { value: width }, uColor: { value: displayColor(color) }, uAlpha: { value: 1 } },
      stencilWrite: true, stencilFunc: NotEqualStencilFunc, stencilRef: mark, stencilZPass: ReplaceStencilOp,
    });
    this.group.renderOrder = 20 + mark;
    this.group.matrixAutoUpdate = false;
  }

  set color(color: string) {
    (this.line.uniforms.uColor.value as Color).copy(displayColor(color));
  }

  set alpha(alpha: number) {
    this.line.uniforms.uAlpha.value = alpha;
  }

  set width(width: number) {
    this.line.uniforms.uWidth.value = width;
  }

  setScreen(width: number, height: number): void {
    this.screen.set(width, height);
  }

  // Draws the line around this geometry, or none.
  around(geometry: BufferGeometry | null): void {
    this.group.clear();
    if (!geometry) {
      return;
    }
    const shell = this.shells.get(geometry) ?? shellOf(geometry);
    this.shells.set(geometry, shell);
    [this.mark, this.line].forEach((material, i) => {
      const mesh = new Mesh(shell, material);
      mesh.renderOrder = i;
      mesh.frustumCulled = false;
      this.group.add(mesh);
    });
  }

  dispose(): void {
    this.shells.forEach((shell) => shell.dispose());
    this.mark.dispose();
    this.line.dispose();
  }
}

// A color as the screen shows it: these materials write straight to the canvas.
export function displayColor(hex: string): Color {
  const color = new Color(hex);
  return color.convertLinearToSRGB();
}
