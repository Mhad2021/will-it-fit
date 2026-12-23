// The contact sheet: every model of the catalog in a cell of its own under the scene's own light, to judge each at a
// glance. `?kinds=sofa,washer` draws only those, `?yaw=` turns them, `?up=` raises the camera, `?columns=` sets the grid.

import { Box3, Group, Mesh, NeutralToneMapping, PerspectiveCamera, PlaneGeometry, Scene, ShadowMaterial, Vector3, WebGLRenderer } from 'three';
import type { DirectionalLight, Material } from 'three';
import { fontsReady } from '../src/app/fonts.ts';
import type { LoadItem } from '../src/engine/contract.ts';
import type { CatalogKind } from '../src/engine/catalog.ts';
import { CATALOG, catalogItem, crateItem } from '../src/engine/catalog.ts';
import { labelTexture } from '../src/scene/labelPainter.ts';
import { skyMap, SUN_FROM, sunLight } from '../src/scene/lights.ts';
import { dioramaMaterial, glassMaterial, noiseTexture, openSky } from '../src/scene/materials.ts';
import { buildModel, DRAWINGS } from '../src/scene/models/index.ts';

const query = new URLSearchParams(location.search);
const asked = (name: string, fallback: number) => Number(query.get(name) ?? fallback);

declare global {
  interface Window { __sheet?: { triangles: number; milliseconds: number; heaviest: [string, number][] } }
}

function itemOf(kind: string, at: number): LoadItem {
  return kind === 'custom' ? crateItem(`c${at}`, 'Moose head', { l: 40, h: 34, w: 28 }, 80) : catalogItem(kind as CatalogKind, `${kind}-${at}`);
}

function sharedUniforms() {
  const far = (at: number) => ({ value: new Vector3(at, at, at) });
  return {
    uNoise: { value: noiseTexture() }, uLabels: { value: labelTexture() }, uSky: { value: openSky() }, uSkyLow: far(0),
    uSkySize: far(1), uBoxLow: far(1e6), uBoxHigh: far(2e6), uLamp: { value: 0 }, uTime: { value: 0 },
  };
}

function groupOf(item: LoadItem, solid: Material, glass: Material): { group: Group; triangles: number } {
  const built = buildModel(item);
  const group = new Group();
  const parts: [typeof built.glass, Material][] = [[built.geometry, solid], [built.glass, glass], [built.stencil, solid]];
  let triangles = 0;
  for (const [geometry, material] of parts) {
    if (geometry) {
      const mesh = new Mesh(geometry, material);
      mesh.castShadow = material === solid;
      mesh.receiveShadow = true;
      group.add(mesh);
      triangles += (geometry.index?.count ?? 0) / 3;
    }
  }
  group.position.y = item.size.h / 2;
  group.rotation.y = (asked('yaw', 28) * Math.PI) / 180;
  group.visible = false;
  return { group, triangles };
}

function frame(camera: PerspectiveCamera, sun: DirectionalLight, group: Group): void {
  const box = new Box3().setFromObject(group);
  const middle = box.getCenter(new Vector3());
  const reach = box.getSize(new Vector3()).length() / 2;
  const up = (asked('up', 20) * Math.PI) / 180;
  const distance = reach / Math.sin((camera.fov * Math.PI) / 360) * 0.92;
  camera.position.set(middle.x, middle.y + Math.sin(up) * distance, middle.z + Math.cos(up) * distance);
  camera.lookAt(middle);
  sun.position.copy(middle).addScaledVector(SUN_FROM, 900);
  sun.target.position.copy(middle);
  Object.assign(sun.shadow.camera, { left: -reach * 1.6, right: reach * 1.6, top: reach * 1.6, bottom: -reach * 1.6, near: 100, far: 2000 });
  sun.shadow.camera.updateProjectionMatrix();
}

function nameCell(text: string, left: number, top: number): void {
  const label = document.createElement('span');
  label.textContent = text;
  label.style.left = `${left}px`;
  label.style.top = `${top}px`;
  document.querySelector('#names')!.append(label);
}

async function draw() {
  await fontsReady();
  const kinds = (query.get('kinds')?.split(',') ?? [...Object.keys(CATALOG), 'custom']).filter((kind) => kind in DRAWINGS);
  const columns = asked('columns', Math.ceil(Math.sqrt((kinds.length * innerWidth) / innerHeight)));
  const [wide, tall] = [innerWidth / columns, innerHeight / Math.ceil(kinds.length / columns)];
  const renderer = new WebGLRenderer({ canvas: document.querySelector<HTMLCanvasElement>('#sheet')!, antialias: true, alpha: true });
  renderer.setPixelRatio(asked('dpr', 1));
  renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.autoClear = false;
  renderer.setScissorTest(true);

  const scene = new Scene();
  scene.environment = skyMap(renderer).texture;
  const uniforms = sharedUniforms();
  const [solid, glass] = [dioramaMaterial(uniforms), glassMaterial(uniforms)];
  const floor = new Mesh(new PlaneGeometry(9000, 9000), new ShadowMaterial({ opacity: 0.32 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  const sun = sunLight(1024);
  const camera = new PerspectiveCamera(20, wide / tall, 10, 5000);
  scene.add(floor, sun, sun.target);

  const started = performance.now();
  const cells = kinds.map((kind, at) => ({ kind, ...groupOf(itemOf(kind, at), solid, glass) }));
  const milliseconds = performance.now() - started;
  cells.forEach(({ kind, group }, at) => {
    const [x, y] = [(at % columns) * wide, Math.floor(at / columns) * tall];
    scene.add(group);
    group.visible = true;
    frame(camera, sun, group);
    renderer.setViewport(x, innerHeight - y - tall, wide, tall);
    renderer.setScissor(x, innerHeight - y - tall, wide, tall);
    renderer.render(scene, camera);
    group.visible = false;
    nameCell(kind, x + wide / 2, y + tall - 20);
  });
  const heaviest = cells.map(({ kind, triangles }): [string, number] => [kind, triangles]).sort((a, b) => b[1] - a[1]);
  window.__sheet = { triangles: heaviest.reduce((sum, [, count]) => sum + count, 0), milliseconds, heaviest: heaviest.slice(0, 12) };
}

void draw();
