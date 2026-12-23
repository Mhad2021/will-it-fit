// The harness of the scene: the real view with buttons for each load and each place to look from. For the scripts that
// take pictures, `?manual` stops the clock, `?panels` covers the canvas as the page does, and `window.__view`,
// `window.__go` and `window.__ghost` do what the buttons do.

import { fontsReady } from '../src/app/fonts.ts';
import { catalogItem } from '../src/engine/catalog.ts';
import type { CatalogKind } from '../src/engine/catalog.ts';
import type { LoadPlan, TruckView, ViewAngle } from '../src/engine/contract.ts';
import { ghostFor } from '../src/engine/fit.ts';
import { packLoad } from '../src/engine/pack.ts';
import { createTruckView } from '../src/scene/truckView.ts';
import { home, HOMES, planOf } from './plans.ts';

declare global {
  interface Window {
    __view: TruckView;
    __ready: boolean;
    __go: (name: string) => string;
    __ghost: (kind: CatalogKind | null) => string;
    __add: (kind: CatalogKind, count?: number) => string;
    __hovered: string | null;
    __plan: () => LoadPlan;
  }
}

const query = new URLSearchParams(location.search);
const manual = query.has('manual');
let plan = planOf('empty');

async function start() {
  await fontsReady();
  const canvas = document.querySelector<HTMLCanvasElement>('#stage')!;
  const view = createTruckView(canvas, {
    manualClock: manual, reducedMotion: query.has('reduced'), onHover: (uid) => {
      window.__hovered = uid;
    },
  });
  window.__view = view;
  const report = () => `${plan.truck.id} ft, ${plan.placements.length} in, ${plan.leftOut.length} left, ${Math.round(plan.fill * 100)}%`;
  window.__plan = () => plan;
  window.__go = (name) => {
    plan = planOf(name);
    view.show(plan, null);
    return report();
  };
  window.__ghost = (kind) => {
    const ghost = kind ? ghostFor(plan, catalogItem(kind, 'ghost')) : null;
    view.show(plan, ghost);
    return ghost ? `${kind}: ${ghost.fits ? 'fits' : `needs ${ghost.needs ?? 'more than any truck'}`}` : 'none';
  };
  let added = 0;
  window.__add = (kind, count = 1) => {
    added += 1;
    const more = home([[kind, count]]).map((item) => ({ ...item, uid: `${item.uid}-added-${added}` }));
    plan = packLoad([...plan.placements.map((placement) => placement.item), ...plan.leftOut, ...more], { previous: plan });
    view.show(plan, null);
    return report();
  };
  if (query.has('panels')) {
    document.body.classList.add('panels');
    view.setInsets({ top: 0, right: 350, bottom: 0, left: 390 });
  }
  window.addEventListener('resize', () => view.resize());
  const bar = document.querySelector('#buttons')!;
  bar.classList.toggle('hidden', manual || query.has('bare'));
  const button = (text: string, act: () => void) => {
    const element = document.createElement('button');
    element.textContent = text;
    element.addEventListener('click', act);
    bar.append(element);
  };
  ['empty10', 'empty', 'empty20', 'empty26', ...Object.keys(HOMES)].forEach((name) => button(name, () => window.__go(name)));
  (['motorcycle', 'medium_box', 'kayak'] as CatalogKind[]).forEach((kind) => button(`+ ${kind}`, () => window.__add(kind)));
  (['armchair', 'hot_tub'] as CatalogKind[]).forEach((kind) => button(`? ${kind}`, () => window.__ghost(kind)));
  button('? none', () => window.__ghost(null));
  (['home', 'rear', 'side', 'top', 'close'] as ViewAngle[]).forEach((angle) => button(angle, () => view.look(angle)));
  if (query.get('plan')) {
    window.__go(query.get('plan')!);
  }
  if (query.get('angle')) {
    view.look(query.get('angle') as ViewAngle);
  }
  if (manual) {
    view.tick(9000);
  }
  window.__ready = true;
}

void start();
