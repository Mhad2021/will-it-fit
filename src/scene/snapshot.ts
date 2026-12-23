// Pictures of the load for the visitor's own model. The scene is put at the moment it has settled, drawn once into a
// picture of its own, and put back, all between two frames, so what the visitor watches does not flinch. The light is
// brighter and the street plainer than on the page: this picture is there to be counted and measured.

import { Color, SRGBColorSpace, UnsignedByteType, WebGLRenderTarget } from 'three';
import type { WebGLRenderer } from 'three';
import type { Snapshot, ViewAngle } from '../engine/contract.ts';
import { aim, fit, newCamera } from './camera.ts';
import type { Diorama } from './diorama.ts';

const WIDTH = 1024;
const HEIGHT = 768;
const QUALITY = 0.86;
const PAPER = new Color('#EAE3D5');

export class Photographer {
  private readonly renderer: WebGLRenderer;
  private readonly diorama: Diorama;
  private readonly camera = newCamera();
  private target: WebGLRenderTarget | null = null;

  constructor(renderer: WebGLRenderer, diorama: Diorama) {
    this.renderer = renderer;
    this.diorama = diorama;
  }

  // A target that three draws to exactly as it draws to the canvas, tone mapping, color space and all. Drawing to a plain
  // one would need a second set of shader programs, and building those takes long enough to be seen as a stutter.
  private film(): WebGLRenderTarget {
    if (!this.target) {
      this.target = new WebGLRenderTarget(WIDTH, HEIGHT, { samples: 4, stencilBuffer: true, type: UnsignedByteType, colorSpace: SRGBColorSpace });
      this.target.texture.internalFormat = 'RGBA8';
      Object.assign(this.target, { isXRRenderTarget: true });
    }
    return this.target;
  }

  async take(angle: ViewAngle): Promise<Snapshot> {
    const { renderer, diorama } = this;
    const film = this.film();
    diorama.settledPicture(angle, (scene) => {
      const frame = { width: WIDTH, height: HEIGHT, insets: { top: 0, right: 0, bottom: 0, left: 0 } };
      aim(this.camera, fit(diorama.shot(angle, WIDTH / HEIGHT, true), frame), frame);
      const [background, exposure] = [scene.background, renderer.toneMappingExposure];
      scene.background = PAPER;
      renderer.toneMappingExposure = exposure * 1.12;
      renderer.shadowMap.needsUpdate = true;
      renderer.setRenderTarget(film);
      renderer.render(scene, this.camera);
      renderer.setRenderTarget(null);
      renderer.toneMappingExposure = exposure;
      scene.background = background;
    });
    const pixels = new Uint8Array(WIDTH * HEIGHT * 4);
    await renderer.readRenderTargetPixelsAsync(film, 0, 0, WIDTH, HEIGHT, pixels);
    return { url: jpegOf(pixels), width: WIDTH, height: HEIGHT, angle };
  }

  dispose(): void {
    this.target?.dispose();
  }
}

// The graphics card hands the rows over from the bottom up.
function jpegOf(pixels: Uint8Array): string {
  const canvas = document.createElement('canvas');
  Object.assign(canvas, { width: WIDTH, height: HEIGHT });
  const pen = canvas.getContext('2d');
  if (!pen) {
    throw new Error('This browser cannot make a picture of the truck.');
  }
  const image = pen.createImageData(WIDTH, HEIGHT);
  const row = WIDTH * 4;
  for (let y = 0; y < HEIGHT; y += 1) {
    image.data.set(pixels.subarray((HEIGHT - 1 - y) * row, (HEIGHT - y) * row), y * row);
  }
  for (let i = 3; i < image.data.length; i += 4) {
    image.data[i] = 255;
  }
  pen.putImageData(image, 0, 0);
  return canvas.toDataURL('image/jpeg', QUALITY);
}
