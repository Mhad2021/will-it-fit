// The truck, put together: what stands on the road, what rides on the springs, and the few things about it that move:
// its size, its curtain, its springs, its roof and its lamps. Its box begins at the origin and runs back along -x, with
// the passenger's side, where the curtain is, at z = 0.

import { BufferGeometry, CylinderGeometry, DoubleSide, FrontSide, Group, Mesh } from 'three';
import type { Material, MeshStandardMaterial, Texture } from 'three';
import type { TruckSpec } from '../../engine/contract.ts';
import type { SharedUniforms } from '../materials.ts';
import { dioramaMaterial } from '../materials.ts';
import { ALUMINIUM, print } from '../palette.ts';
import { Model } from '../models/kit.ts';
import { quad } from '../models/solids.ts';
import { boxModel, lampModel, numeralsModel, RAMP, rampModel, roofModel } from './box.ts';
import { CAB, cabModel, deflectorModel, FRONT_AXLE } from './cab.ts';
import { blinkerModel, chassisModel, WHEEL, wheelModel } from './chassis.ts';
import { curtainShape } from './curtain.ts';
import type { CurtainPose } from './curtain.ts';
import { liveryTexture, paintLivery } from './livery.ts';
import { footTexture, stripGeometry } from './strips.ts';
import type { BoxSize, Stretches } from './stretch.ts';
import { AXLE, BOX_STRETCH, DECK, DRAWN, FRAME_STRETCH, stretchable } from './stretch.ts';

// The gap between the cab and the box.
const GAP = 7;
const FRONT = GAP + FRONT_AXLE;

export const sizeOf = ({ inside }: TruckSpec): BoxSize => ({ ...inside });

export class Truck {
  // Everything, on the road.
  readonly root = new Group();
  // What the springs carry: the cab, the box and the load in it.
  readonly body = new Group();
  readonly size: BoxSize = { ...DRAWN };
  // The parts drawn with a see-through material, which cast shadows only while they show.
  readonly roof: Mesh;
  readonly curtain: Mesh;

  private readonly shell: Mesh[];
  private readonly grow: ((size: BoxSize) => void)[] = [];
  private readonly cab = new Group();
  private readonly ramp: Mesh;
  private readonly wheels: Mesh[] = [];
  private readonly pole: Mesh;
  private readonly wall: Mesh;
  private readonly numerals: BufferGeometry;
  private readonly cloth = curtainShape();
  private readonly livery = liveryTexture();
  private readonly deflector: Mesh;
  private readonly blinkers: MeshStandardMaterial;
  private readonly owned: { dispose: () => void }[] = [];
  private readonly uniforms: SharedUniforms;
  private painted = '';

  constructor(material: Material, uniforms: SharedUniforms) {
    this.uniforms = uniforms;
    const { body, root, cab } = this;
    const solid = (geometry: BufferGeometry, stretch?: Stretches, own = material) => {
      const mesh = new Mesh(geometry, own);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.owned.push(geometry);
      if (stretch) {
        this.grow.push(stretchable(geometry, stretch));
        // Its points move on the processor, so its bounds would lag behind for a frame.
        mesh.frustumCulled = false;
      }
      return mesh;
    };
    const plain = { shaded: false };
    this.shell = [solid(boxModel().cast(plain), BOX_STRETCH), solid(chassisModel().cast(), FRAME_STRETCH)];
    body.add(...this.shell);

    this.roof = solid(roofModel().cast(plain), BOX_STRETCH, this.own(dioramaMaterial(uniforms, { transparent: true })));
    body.add(this.roof);
    const glow = this.own(dioramaMaterial(uniforms, { emissive: '#FFE2B0', emissiveIntensity: 1.6 }));
    const lamp = solid(lampModel().cast(plain), BOX_STRETCH, glow);
    lamp.castShadow = false;
    this.roof.add(lamp);

    this.blinkers = this.own(dioramaMaterial(uniforms, { emissive: '#FF8A1F', emissiveIntensity: 0 }));
    body.add(solid(blinkerModel().cast(plain), FRAME_STRETCH, this.blinkers));

    this.deflector = solid(deflectorModel().cast());
    this.deflector.position.set(2, CAB.height - 1, 0);
    cab.add(solid(cabModel().cast()), this.deflector);
    body.add(cab);

    this.numerals = numeralsModel().cast(plain);
    // They keep their place along the box and follow its wall.
    const numbers = solid(this.numerals, { z: BOX_STRETCH.z });
    numbers.castShadow = false;
    const strips = stripGeometry();
    const foot = this.own(footTexture());
    const tape = solid(strips.geometry, undefined, this.own(dioramaMaterial({ ...uniforms, uLabels: { value: foot } })));
    tape.castShadow = false;
    tape.frustumCulled = false;
    this.grow.push(strips.setSize);
    body.add(numbers, tape);

    const paint = this.liveryMaterial(DoubleSide);
    this.curtain = solid(this.cloth.geometry, undefined, paint);
    this.curtain.frustumCulled = false;
    this.pole = solid(new Model().add(ALUMINIUM, { ...tubeOf(1.1, 1), height: 1 }, [0, 0, 0]).cast(plain));
    this.wall = solid(sideWall(), undefined, this.liveryMaterial(FrontSide));
    body.add(this.curtain, this.pole, this.wall);

    this.ramp = solid(rampModel().cast());
    root.add(body, this.ramp);
    this.addWheels(solid);
    this.setSize(DRAWN);
    this.setRide(0, 0);
  }

  private own<T extends { dispose: () => void }>(thing: T): T {
    this.owned.push(thing);
    return thing;
  }

  // The back of the cloth is plain, with the paint just showing through.
  private liveryMaterial(side: typeof DoubleSide | typeof FrontSide): MeshStandardMaterial {
    const material = this.own(dioramaMaterial({ ...this.uniforms, uLabels: { value: this.livery as Texture } }, { side }, {
      fragment: '\nif ( ! gl_FrontFacing ) { diffuseColor.rgb = mix( vec3( 0.87, 0.82, 0.73 ), diffuseColor.rgb, 0.1 ); }\n',
    }));
    return material;
  }

  private addWheels(solid: (geometry: BufferGeometry) => Mesh): void {
    const [outer, inner] = [wheelModel(9.4, true).cast(), wheelModel(9.4, false).cast()];
    this.owned.push(outer, inner);
    for (let i = 0; i < 6; i += 1) {
      const wheel = solid(i < 4 ? outer : inner);
      wheel.position.y = WHEEL;
      this.wheels.push(wheel);
      this.root.add(wheel);
    }
  }

  // Paints the sides for this truck. The page's fonts must have loaded.
  paint({ id, inside: { length, height } }: TruckSpec, { answered, force = false }: { answered: boolean; force?: boolean }): void {
    const sign = `${id} ${answered}`;
    if (this.painted !== sign || force) {
      this.painted = sign;
      paintLivery(this.livery.image as HTMLCanvasElement, { id, length, height, answered });
      // A canvas of another shape needs a new texture on the graphics card.
      this.livery.dispose();
      this.livery.needsUpdate = true;
    }
  }

  setSize(size: BoxSize): void {
    Object.assign(this.size, size);
    const { length, height, width } = size;
    this.grow.forEach((grow) => grow(size));
    this.cab.position.set(GAP, CAB.floor, -width / 2);
    this.deflector.scale.y = Math.max(0.2, (DECK + height + 1 - CAB.floor - CAB.height) / 24);
    this.numerals.setDrawRange(0, Math.floor((length + 4) / 24) * 12);
    this.wall.scale.set(length, height - 2.2, 1);
    this.wall.position.set(-length / 2, DECK + 0.7 + (height - 2.2) / 2, -width - 2.66);
    const axle = -length * AXLE;
    const across = CAB.width / 2 - 6.4;
    const places: [number, number, number][] = [
      [FRONT, -width / 2 + across, 0], [FRONT, -width / 2 - across, Math.PI], [axle, -8.6, 0], [axle, -width + 8.6, Math.PI],
      [axle, -19.4, 0], [axle, -width + 19.4, Math.PI],
    ];
    places.forEach(([x, z, turn], i) => {
      this.wheels[i].position.x = x;
      this.wheels[i].position.z = z;
      this.wheels[i].rotation.y = turn;
    });
  }

  setCurtain(pose: Omit<CurtainPose, 'size'>): void {
    const edge = this.cloth.update({ ...pose, size: this.size });
    this.pole.position.set(edge, DECK + 0.4, 3);
    this.pole.scale.y = this.size.height - 1.4;
  }

  // How far the springs give at each axle, in inches.
  setRide(front: number, rear: number): void {
    const [from, to] = [FRONT, -this.size.length * AXLE];
    const pitch = Math.atan2(rear - front, from - to);
    this.body.rotation.z = pitch;
    this.body.position.y = -front - from * Math.sin(pitch);
    this.body.updateMatrixWorld(true);
    // The ramp hangs from the sill and its foot stays on the road.
    const sill = -this.size.length - 4;
    const height = (DECK - 0.8) * Math.cos(pitch) + sill * Math.sin(pitch) + this.body.position.y;
    this.ramp.position.set(sill * Math.cos(pitch), height, -this.size.width / 2);
    this.ramp.rotation.z = Math.asin(Math.min(0.9, (height - 0.8) / RAMP));
  }

  setRoof(opacity: number): void {
    const material = this.roof.material as MeshStandardMaterial;
    material.opacity = opacity;
    material.depthWrite = opacity > 0.98;
    this.roof.visible = opacity > 0.01;
    this.roof.castShadow = opacity > 0.5;
    this.roof.children[0].visible = opacity > 0.5;
  }

  // What hides the load behind it from the pointer.
  solids(): Mesh[] {
    return [...this.shell, ...(this.roof.visible ? [this.roof] : []), this.curtain];
  }

  setBlink(on: number): void {
    this.blinkers.emissiveIntensity = on * 2.4;
  }

  dispose(): void {
    this.owned.forEach((thing) => thing.dispose());
    this.livery.dispose();
  }
}

function tubeOf(radius: number, height: number) {
  const tube = new CylinderGeometry(radius, radius, height, 10);
  const array = (name: string) => Array.from(tube.getAttribute(name).array);
  const part = { position: array('position'), normal: array('normal'), uv: array('uv'), index: Array.from(tube.getIndex()!.array) };
  tube.dispose();
  return part;
}

// The painted wall across from the curtain: one inch square, stretched to the box.
function sideWall(): BufferGeometry {
  return new Model().add(print('#FFFFFF', 0.5), quad(1, 1, [0, 0, 1, 1]), [0, 0, 0], [0, 180, 0]).cast({ shaded: false });
}
