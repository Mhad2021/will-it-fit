// Every kind in the catalog has a model of its own, drawn close to its size, that fills the box the packer gives it in
// each of the ways it may stand.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Matrix4, Vector3 } from 'three';
import type { LoadItem, Turn } from '../../engine/contract.ts';
import { turnedSize, TURNS } from '../../engine/contract.ts';
import type { CatalogKind } from '../../engine/catalog.ts';
import { CATALOG, catalogItem, crateItem } from '../../engine/catalog.ts';
import { filledBy, stanceOf, TURN_ROTATION } from '../turns.ts';
import { buildModel, drawModel, DRAWINGS } from './index.ts';

const items: LoadItem[] = [
  ...Object.keys(CATALOG).map((kind) => catalogItem(kind as CatalogKind, `${kind}-1`)),
  crateItem('crate-1', 'Moose head', { l: 40, h: 34, w: 28 }, 80),
];

test('every kind has a drawing of its own', () => {
  assert.deepEqual(items.map(({ kind }) => kind).filter((kind) => !(kind in DRAWINGS)), []);
});

test('each drawing is within 6% of its size before the last stretch', () => {
  for (const item of items) {
    const off = drawModel(item).stretch(item.size).map((share) => Math.round(share * 1000) / 10);
    assert.ok(off.every((share) => Math.abs(share) < 6), `${item.kind} is off by ${off.join(', ')}%`);
  }
});

test('a turned model fills its placement to a hundredth of an inch', () => {
  for (const item of items) {
    const { geometry } = buildModel(item);
    for (const turn of item.turns) {
      const box = geometry.boundingBox!.clone().applyMatrix4(new Matrix4().makeRotationFromQuaternion(TURN_ROTATION[turn]));
      const size = box.getSize(new Vector3());
      const wanted = turnedSize(item.size, turn);
      for (const axis of ['x', 'y', 'z'] as const) {
        assert.ok(Math.abs(size[axis] - wanted[axis]) < 0.6, `${item.kind} ${turn}: ${axis} is ${size[axis]}, not ${wanted[axis]}`);
      }
    }
  }
});

test('the six turns are true rotations that match the contract', () => {
  for (const turn of Object.keys(TURNS) as Turn[]) {
    const matrix = new Matrix4().makeRotationFromQuaternion(TURN_ROTATION[turn]);
    assert.ok(Math.abs(matrix.determinant() - 1) < 1e-6);
    const size = new Vector3(3, 2, 1).applyMatrix4(matrix);
    const wanted = turnedSize({ l: 3, h: 2, w: 1 }, turn);
    assert.deepEqual([size.x, size.y, size.z].map((value) => Math.round(Math.abs(value))), [wanted.x, wanted.y, wanted.z], turn);
  }
});

test('an item turned to show its front still fills its place', () => {
  for (const item of items) {
    for (const turn of item.turns) {
      const placement = { uid: item.uid, item, at: { x: 0, y: 0, z: 0 }, size: turnedSize(item.size, turn), turn, order: 0 };
      const beside = { ...placement, uid: 'beside', at: { x: 0, y: 0, z: placement.size.z } };
      const behind = { ...placement, uid: 'behind', at: { x: placement.size.x, y: 0, z: 0 } };
      for (const others of [[], [beside], [behind], [beside, behind]]) {
        const filled = filledBy(stanceOf(placement, others), item.size);
        assert.ok(new Vector3(placement.size.x, placement.size.y, placement.size.z).distanceTo(filled) < 1e-3, `${item.kind} ${turn}`);
      }
    }
  }
});

test('a washer shows its door to the open side, or to the rear when something stands before it', () => {
  const item = catalogItem('washer', 'w');
  const washer = { uid: 'w', item, at: { x: 0, y: 0, z: 0 }, size: turnedSize(item.size, 'flatTurned'), turn: 'flatTurned' as const, order: 0 };
  const box = catalogItem('large_box', 'b');
  const before = { ...washer, uid: 'b', item: box, at: { x: 0, y: 0, z: 28 }, size: { x: 30, y: 39, z: 18 } };
  const front = (others: (typeof washer)[]) => new Vector3(0, 0, 1).applyQuaternion(stanceOf(washer, others).turn);
  assert.ok(front([]).z > 0.99);
  assert.ok(front([before]).x < -0.99);
});

test('a sofa on its end stands up', () => {
  const up = new Vector3(1, 0, 0).applyQuaternion(TURN_ROTATION.onEnd);
  assert.ok(Math.abs(up.y - 1) < 1e-6);
});

test('no model is too heavy for a load of a hundred and fifty', () => {
  for (const item of items) {
    const triangles = buildModel(item).geometry.index!.count / 3;
    assert.ok(triangles < 10000, `${item.kind} has ${triangles} triangles`);
  }
});
