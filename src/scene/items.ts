// The things of the load as drawn: one node per item, made from geometry that items of the same look share. Also the
// stencil on a crate, which carries the visitor's own words.

import { CanvasTexture, Group, Mesh, SRGBColorSpace } from 'three';
import type { BufferGeometry, MeshStandardMaterial } from 'three';
import { LIVERY_FONT } from '../app/fonts.ts';
import type { LoadItem } from '../engine/contract.ts';
import type { SharedUniforms } from './materials.ts';
import { dioramaMaterial, glassMaterial } from './materials.ts';
import { buildModel, modelKey } from './models/index.ts';
import type { Built } from './models/kit.ts';

const STENCIL = { width: 512, height: 256 };

// The words in as few lines as let them stand large.
function linesOf(pen: CanvasRenderingContext2D, text: string): { lines: string[]; size: number } {
  const words = text.toUpperCase().split(/\s+/).filter(Boolean).slice(0, 12);
  const layouts = [1, 2, 3].map((count) => {
    const lines: string[] = [];
    const share = Math.ceil(words.join(' ').length / count);
    for (const word of words) {
      const last = lines[lines.length - 1];
      if (last !== undefined && (`${last} ${word}`.length <= share + 2 || lines.length === count)) {
        lines[lines.length - 1] = `${last} ${word}`;
      } else {
        lines.push(word);
      }
    }
    pen.font = `900 100px ${LIVERY_FONT}`;
    const widest = Math.max(1, ...lines.map((line) => pen.measureText(line).width));
    return { lines, size: Math.min((STENCIL.width * 0.92 * 100) / widest, (STENCIL.height * 0.86) / (lines.length * 0.92), 190) };
  });
  return layouts.reduce((best, layout) => (layout.size > best.size * 1.12 ? layout : best));
}

// Sprays the words through a stencil: letters with bridges cut out of them, on plain wood.
function paintStencil(canvas: HTMLCanvasElement, text: string): void {
  Object.assign(canvas, STENCIL);
  const pen = canvas.getContext('2d');
  if (!pen) {
    return;
  }
  pen.fillStyle = '#FFFFFF';
  pen.fillRect(0, 0, STENCIL.width, STENCIL.height);
  const { lines, size } = linesOf(pen, text);
  pen.font = `900 ${size}px ${LIVERY_FONT}`;
  pen.textAlign = 'center';
  pen.textBaseline = 'middle';
  pen.fillStyle = '#2A3040';
  lines.forEach((line, i) => {
    const y = STENCIL.height / 2 + (i - (lines.length - 1) / 2) * size * 0.92;
    pen.fillText(line, STENCIL.width / 2, y + size * 0.04, STENCIL.width * 0.94);
    // The bridges that hold a stencil together.
    pen.fillStyle = '#FFFFFF';
    pen.fillRect(0, y - size * 0.02, STENCIL.width, Math.max(2, size * 0.035));
    pen.fillStyle = '#2A3040';
  });
}

export interface ItemNode {
  group: Group;
  item: LoadItem;
  // Draws it see-through, for the moment it leaves. 1 puts it back on the shared material.
  fade: (opacity: number) => void;
  dispose: () => void;
}

export class ItemShop {
  readonly solid: MeshStandardMaterial;
  private readonly glass: MeshStandardMaterial;
  private readonly uniforms: SharedUniforms;
  private readonly built = new Map<string, Built>();

  constructor(uniforms: SharedUniforms, solid: MeshStandardMaterial) {
    this.uniforms = uniforms;
    this.solid = solid;
    this.glass = glassMaterial(uniforms);
  }

  modelOf(item: LoadItem): Built {
    const key = modelKey(item);
    const built = this.built.get(key) ?? buildModel(item);
    this.built.set(key, built);
    return built;
  }

  // Builds the model ahead of time. Returns whether there was anything to do.
  prepare(item: LoadItem): boolean {
    if (this.built.has(modelKey(item))) {
      return false;
    }
    this.modelOf(item);
    return true;
  }

  node(item: LoadItem): ItemNode {
    const { geometry, glass, stencil } = this.modelOf(item);
    const group = new Group();
    group.matrixAutoUpdate = false;
    const own: { dispose: () => void }[] = [];
    const add = (shape: BufferGeometry, material: MeshStandardMaterial, shadow: boolean) => {
      const mesh = new Mesh(shape, material);
      mesh.castShadow = shadow;
      mesh.receiveShadow = true;
      group.add(mesh);
      return { mesh, material };
    };
    const parts = [add(geometry, this.solid, true)];
    if (glass) {
      parts.push(add(glass, this.glass, false));
    }
    if (stencil) {
      const texture = new CanvasTexture(document.createElement('canvas'));
      paintStencil(texture.image as HTMLCanvasElement, item.label);
      texture.colorSpace = SRGBColorSpace;
      texture.anisotropy = 4;
      const words = dioramaMaterial({ ...this.uniforms, uLabels: { value: texture } });
      own.push(texture, words);
      parts.push(add(stencil, words, false));
    }
    let ghosts: MeshStandardMaterial[] | null = null;
    const drop = () => {
      ghosts?.forEach((material) => material.dispose());
      ghosts = null;
      parts.forEach(({ mesh, material }) => {
        mesh.material = material;
        mesh.castShadow = material === this.solid;
      });
    };
    const fade = (opacity: number) => {
      if (opacity >= 1) {
        if (ghosts) {
          drop();
        }
        return;
      }
      ghosts ??= parts.map(({ mesh, material }) => {
        const map = material === this.solid || material === this.glass ? this.uniforms.uLabels : { value: (own[0] as CanvasTexture) };
        mesh.material = dioramaMaterial({ ...this.uniforms, uLabels: map }, { transparent: true });
        mesh.castShadow = false;
        return mesh.material;
      });
      ghosts.forEach((material, i) => {
        material.opacity = opacity * parts[i].material.opacity;
      });
    };
    return {
      group, item, fade,
      dispose: () => {
        drop();
        own.forEach((thing) => thing.dispose());
      },
    };
  }

  dispose(): void {
    this.glass.dispose();
    for (const { geometry, glass, stencil } of this.built.values()) {
      geometry.dispose();
      glass?.dispose();
      stencil?.dispose();
    }
    this.built.clear();
  }
}
