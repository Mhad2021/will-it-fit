// What the visitor's hand does on the canvas: drag to turn, the wheel or two fingers to come closer, a double click to
// go home, and where the pointer rests, for the name of what is under it.

import { Vector2 } from 'three';

export interface PointerMoves {
  // By pixels of the page.
  turn: (dx: number, dy: number) => void;
  // Below 1 comes closer.
  zoom: (by: number) => void;
  home: () => void;
  // In the camera's own measure, from -1 to 1, or null when it left.
  over: (at: Vector2 | null) => void;
}

// Listens until the returned function is called.
export function listenToPointer(canvas: HTMLCanvasElement, { turn, zoom, home, over }: PointerMoves): () => void {
  const held = new Map<number, Vector2>();
  const until = new AbortController();
  const listen = <K extends keyof HTMLElementEventMap>(name: K, handler: (event: HTMLElementEventMap[K]) => void, passive = true) => (
    canvas.addEventListener(name, handler, { signal: until.signal, passive })
  );
  const spread = () => {
    const [first, second] = [...held.values()];
    return first.distanceTo(second);
  };

  const placeOf = (event: PointerEvent) => {
    const { left, top, width, height } = canvas.getBoundingClientRect();
    return new Vector2(((event.clientX - left) / width) * 2 - 1, 1 - ((event.clientY - top) / height) * 2);
  };

  listen('pointerdown', (event) => {
    if (event.pointerType === 'touch') {
      // A finger does not hover, so a tap names what is under it until the next one.
      over(placeOf(event));
    }
    held.set(event.pointerId, new Vector2(event.clientX, event.clientY));
    canvas.setPointerCapture(event.pointerId);
    canvas.style.cursor = 'grabbing';
  });
  listen('pointermove', (event) => {
    const from = held.get(event.pointerId);
    if (!from) {
      over(placeOf(event));
      return;
    }
    const to = new Vector2(event.clientX, event.clientY);
    if (held.size === 1) {
      turn(to.x - from.x, to.y - from.y);
      held.set(event.pointerId, to);
    } else if (held.size === 2) {
      const before = spread();
      held.set(event.pointerId, to);
      zoom(before / Math.max(1, spread()));
    }
  });
  const release = (event: PointerEvent) => {
    held.delete(event.pointerId);
    canvas.style.cursor = held.size > 0 ? 'grabbing' : 'grab';
  };
  listen('pointerup', release);
  listen('pointercancel', release);
  listen('pointerleave', ({ pointerType }) => pointerType !== 'touch' && over(null));
  listen('dblclick', home);
  listen('wheel', (event) => {
    event.preventDefault();
    const lines = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 32 : 1;
    zoom(Math.exp(Math.max(-120, Math.min(120, event.deltaY * lines)) * 0.0016));
  }, false);
  canvas.style.cursor = 'grab';
  // A finger drags the page up and down as before, and turns the truck when it goes across.
  canvas.style.touchAction = 'pan-y';
  return () => {
    until.abort();
    canvas.style.cursor = '';
    canvas.style.touchAction = '';
  };
}
