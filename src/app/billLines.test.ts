import assert from 'node:assert/strict';
import { test } from 'node:test';
import { catalogItem, TRUCKS } from '../engine/catalog.ts';
import type { CatalogKind } from '../engine/catalog.ts';
import type { LoadPlan, Placement } from '../engine/contract.ts';
import { billLines, dayText, pounds } from './billLines.ts';

const at = { x: 0, y: 0, z: 0 };
const placed = (kind: CatalogKind, uid: string, order: number): Placement => ({
  uid, item: catalogItem(kind, uid), at, size: at, turn: 'flat', order,
});

const plan = (placements: Placement[], leftOut: LoadPlan['leftOut'] = []): LoadPlan => ({
  truck: TRUCKS[0], placements, leftOut, usedCuFt: 0, truckCuFt: 0, fill: 0, weight: 0, reach: 0,
});

test('things of one kind share a line, in loading order, with their weight together', () => {
  const lines = billLines(plan([placed('medium_box', 'box-2', 2), placed('sofa', 'sofa-1', 0),
    placed('medium_box', 'box-1', 1)]));
  assert.deepEqual(lines.map(({ label, count, weight }) => [label, count, weight]),
    [['Sofa', 1, 180], ['Medium box', 2, 70]]);
  assert.deepEqual(lines[1].uids, ['box-1', 'box-2']);
});

test('what stays on the curb is counted on its line', () => {
  const [line] = billLines(plan([placed('sofa', 'sofa-1', 0)], [catalogItem('sofa', 'sofa-2')]));
  assert.equal(line.count, 2);
  assert.equal(line.leftOut, 1);
});

test('weights and days are written as a US form writes them', () => {
  assert.equal(pounds(5605.4), '5,605 lb');
  assert.equal(dayText('2026-12-26'), 'Sat, Dec 26');
  assert.equal(dayText('soon'), 'soon');
});
