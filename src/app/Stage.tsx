// The truck on the page. It loads the 3D view once the page is up, hands it each new plan of the load, keeps the truck
// framed in the part of the canvas the panels leave free, and offers the four places to look from. A browser without
// 3D graphics gets the plan drawn flat from the side (FlatTruck.tsx), so the load is never invisible. One that takes
// the graphics card away, as phones do to a page in the background, gets the truck again on a new canvas.

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { RefObject } from 'react';
import type { Insets, TruckView, ViewAngle } from '../engine/contract.ts';
import type { LoadStore } from '../engine/store.ts';
import { FlatTruck } from './FlatTruck.tsx';
import { fontsReady } from './fonts.ts';
import type { Lens } from './lens.ts';

const REDUCED = '(prefers-reduced-motion: reduce)';

// What a film puts on the page before it loads (film/film.mjs), and where it finds the truck it moves frame by frame.
export interface Film {
  view?: TruckView;
}

// The panels over the canvas, whose edges the truck keeps clear of.
export interface StagePanels {
  left: RefObject<HTMLElement | null>;
  right: RefObject<HTMLElement | null>;
}

// A panel wider than this share of the canvas lies over the truck for a moment, as the bill does on a phone, so the
// truck keeps its place behind it.
const SHEET_SHARE = 0.6;

// What the panels cover of the canvas now. A panel laid out under or beside the canvas covers none of it.
function insetsOf(canvas: HTMLCanvasElement, { left, right }: StagePanels): Insets {
  const stage = canvas.getBoundingClientRect();
  const over = (panel: HTMLElement | null) => {
    const box = panel?.getBoundingClientRect();
    const overlaps = box && box.width > 0 && box.top < stage.bottom - 1 && box.bottom > stage.top + 1;
    return overlaps && box.width < stage.width * SHEET_SHARE ? box : null;
  };
  const from = over(left.current);
  const to = over(right.current);
  return {
    top: 0,
    bottom: 0,
    left: from && from.left < stage.left + stage.width / 2 ? Math.max(0, from.right - stage.left) : 0,
    right: to && to.right > stage.left + stage.width / 2 ? Math.max(0, stage.right - to.left) : 0,
  };
}

// Draws the store's load on the canvas for as long as the page shows it.
function drawLoad(canvas: HTMLCanvasElement, view: TruckView, store: LoadStore, panels: StagePanels) {
  // The curtain shuts over a truck that is held, and opens before the load behind it changes. A page that comes back to
  // a held truck finds it shut.
  let held = store.get().hold;
  view.seal(held !== null);
  const draw = () => {
    const { plan, ghost, hold } = store.get();
    if (held && !hold) {
      view.seal(false);
    }
    view.show(plan, ghost);
    if (hold && hold !== held) {
      view.seal(true);
    }
    held = hold;
  };
  const frame = () => {
    view.setInsets(insetsOf(canvas, panels));
    view.resize();
  };
  const motion = window.matchMedia(REDUCED);
  const onMotion = () => view.setReducedMotion(motion.matches);
  const sizes = new ResizeObserver(frame);
  [canvas, panels.left.current, panels.right.current].forEach((element) => element && sizes.observe(element));
  motion.addEventListener('change', onMotion);
  const unsubscribe = store.subscribe(draw);
  frame();
  draw();
  onMotion();
  return () => {
    unsubscribe();
    sizes.disconnect();
    motion.removeEventListener('change', onMotion);
    view.dispose();
  };
}

export interface StageProps {
  store: LoadStore;
  lens: Lens;
  panels: StagePanels;
  onHover: (uid: string | null) => void;
  // The view, once it is on the page, for what waits until the truck stands still.
  viewRef: RefObject<TruckView | null>;
  // A film moves the truck's clock itself, so it gets the view too.
  film?: Film;
}

const LOOKS: { angle: ViewAngle; label: string }[] = [
  { angle: 'home', label: 'Whole truck' },
  { angle: 'rear', label: 'Rear door' },
  { angle: 'side', label: 'Side' },
  { angle: 'top', label: 'From above' },
];

// How often the page starts over on a new canvas before it draws the truck flat.
const MOST_LOSSES = 3;

// Resolves once somebody can see the page. A browser may give a page in the background no 3D view.
const onScreen = () => new Promise<void>((resolve) => {
  const look = () => {
    if (!document.hidden) {
      document.removeEventListener('visibilitychange', look);
      resolve();
    }
  };
  document.addEventListener('visibilitychange', look);
  look();
});

function useTruckView({ store, lens, panels, viewRef, onHover, film }: StageProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [flat, setFlat] = useState(false);
  const [losses, setLosses] = useState(0);
  // Read at each event, so a new callback of the page does not make the view again.
  const hovered = useRef(onHover);
  useEffect(() => {
    hovered.current = onHover;
  }, [onHover]);

  useEffect(() => {
    const canvas = canvasRef.current;
    let stop: (() => void) | null = null;
    let left = false;
    const onLost = () => (losses < MOST_LOSSES ? setLosses(losses + 1) : setFlat(true));
    canvas?.addEventListener('webglcontextlost', onLost);
    const start = async () => {
      const [{ createTruckView }] = await Promise.all([import('../scene/truckView.ts'), fontsReady(),
        losses > 0 ? onScreen() : null]);
      if (left || !canvas) {
        return;
      }
      // What stood in the truck before the canvas was lost is there at once.
      const view = createTruckView(canvas, {
        manualClock: film !== undefined, reducedMotion: losses > 0 || window.matchMedia(REDUCED).matches,
        onHover: (uid) => hovered.current(uid),
      });
      lens.attach(view);
      viewRef.current = view;
      Object.assign(film ?? {}, { view });
      stop = drawLoad(canvas, view, store, panels);
    };
    start().catch((error: unknown) => {
      console.warn('The 3D truck could not be drawn, so the page draws it flat.', error);
      if (!left) {
        setFlat(true);
      }
    });
    return () => {
      left = true;
      canvas?.removeEventListener('webglcontextlost', onLost);
      lens.attach(null);
      viewRef.current = null;
      stop?.();
    };
  }, [store, lens, panels, viewRef, film, losses]);
  return { canvasRef, flat, losses };
}

export function Stage(props: StageProps) {
  const { store, lens } = props;
  const { canvasRef, flat, losses } = useTruckView(props);
  const { plan } = useSyncExternalStore(store.subscribe, store.get);
  const loaded = plan.placements.length > 0;
  return (
    <div className="stage">
      {flat ? <FlatTruck plan={plan} /> : (
        <canvas key={losses} ref={canvasRef} className="stage-canvas" role="img"
          aria-label={loaded ? `A ${plan.truck.name}, ${Math.round(plan.fill * 100)}% full, with `
            + `${plan.placements.length} things in it` : 'An empty moving truck with WILL IT FIT? painted on its side'} />
      )}
      {loaded ? (
        <div className="stage-foot">
          {flat ? null : (
            <div className="looks" role="group" aria-label="Look from">
              {LOOKS.map(({ angle, label }) => (
                <button key={angle} type="button" onClick={() => lens.look(angle)}>{label}</button>
              ))}
            </div>
          )}
          <p className="gauge" style={{ '--fill': plan.fill } as React.CSSProperties}>
            <span className="gauge-bar" aria-hidden="true" />
            {plan.truck.name}, {Math.round(plan.fill * 100)}% full
          </p>
        </div>
      ) : null}
    </div>
  );
}
