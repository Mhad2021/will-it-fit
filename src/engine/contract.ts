// The vocabulary every part of Will It Fit shares: the items of a home, how each one stands in the truck, the plan
// the packer makes, the trip and its price, and the truck view the page draws the plan with. The engine writes plans,
// the scene draws them, the tools let the visitor's model change them, and the server works them out again on its own.
//
// Units are inches and pounds, as movers in the US measure. The axes of the cargo box:
//   x runs from the cab wall (0) to the rear door (`inside.length`),
//   y runs up from the floor (0) to the roof (`inside.height`),
//   z runs from the driver's side wall (0) to the passenger's side wall (`inside.width`).

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

// An item as it stands in a home: its length, its height and its depth.
export interface Size {
  l: number;
  h: number;
  w: number;
}

// How an item stands in the truck. Each turn says which side of the item runs along each axis of the box (`TURNS`).
export type Turn = 'flat' | 'flatTurned' | 'onEnd' | 'onEndTurned' | 'onSide' | 'onSideTurned';

export const TURNS: Record<Turn, { x: keyof Size; y: keyof Size; z: keyof Size }> = {
  // As it stands in a home, its length along the truck.
  flat: { x: 'l', y: 'h', z: 'w' },
  // As it stands in a home, its length across the truck.
  flatTurned: { x: 'w', y: 'h', z: 'l' },
  // Stood on its end, as movers stand a sofa.
  onEnd: { x: 'h', y: 'l', z: 'w' },
  onEndTurned: { x: 'w', y: 'l', z: 'h' },
  // Stood on its side, as movers stand a mattress against the wall.
  onSide: { x: 'l', y: 'w', z: 'h' },
  onSideTurned: { x: 'h', y: 'w', z: 'l' },
};

// The room an item takes in the truck once turned.
export function turnedSize(size: Size, turn: Turn): Vec3 {
  const sides = TURNS[turn];
  return { x: size[sides.x], y: size[sides.y], z: size[sides.z] };
}

export type ItemGroup = 'appliance' | 'furniture' | 'mattress' | 'box' | 'odd';

// One thing to load. `uid` stays the same from plan to plan, so the scene moves an item in place of drawing it again.
export interface LoadItem {
  uid: string;
  kind: string;
  label: string;
  group: ItemGroup;
  size: Size;
  weight: number;
  turns: Turn[];
  // The pounds its top may carry once loaded. 0 for an item nothing goes on.
  bears: number;
  fragile: boolean;
}

// Where an item stands: `at` is its corner nearest the cab, the floor and the driver's side.
export interface Placement {
  uid: string;
  item: LoadItem;
  at: Vec3;
  size: Vec3;
  turn: Turn;
  // Its place in the order the crew loads the truck, from 0.
  order: number;
}

export type TruckId = '10' | '15' | '20' | '26';

export interface TruckSpec {
  id: TruckId;
  name: string;
  inside: { length: number; height: number; width: number };
  maxLoad: number;
}

export interface LoadPlan {
  truck: TruckSpec;
  placements: Placement[];
  // What stays on the curb: it fits no truck beside the rest.
  leftOut: LoadItem[];
  usedCuFt: number;
  truckCuFt: number;
  // The share of the truck's room the items take, from 0 to 1.
  fill: number;
  weight: number;
  // How far from the cab wall the load reaches, in inches.
  reach: number;
}

// An item the visitor asks about before adding it: where it would stand, or null when it does not fit.
export interface Ghost {
  item: LoadItem;
  placement: Placement | null;
  // True when it fits the truck as it is loaded now, false when it needs a larger truck or fits none.
  fits: boolean;
  // The truck it needs when it does not fit this one.
  needs?: TruckId;
}

export interface Trip {
  from: string | null;
  to: string | null;
  // The day of the move, as YYYY-MM-DD.
  date: string | null;
  // Flights of stairs at each address.
  stairsFrom: number;
  stairsTo: number;
}

export interface QuoteLine {
  label: string;
  detail: string;
  // Integer cents: a price in floats drifts.
  cents: number;
}

export interface Quote {
  truck: TruckId;
  cuFt: number;
  weight: number;
  miles: number | null;
  crew: number;
  hours: number;
  lines: QuoteLine[];
  discountPercent: number;
  totalCents: number;
}

// ---- The scene -----------------------------------------------------------------------------------------------------

// Where the camera stands: the resting view from behind the passenger's side, straight in through the rear door, the
// passenger's side with its wall open, from above with no roof, and close on the last items loaded.
export type ViewAngle = 'home' | 'rear' | 'side' | 'top' | 'close';

export interface Snapshot {
  // A JPEG as a `data:` URL.
  url: string;
  width: number;
  height: number;
  angle: ViewAngle;
}

export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface TruckViewOptions {
  // Skips the flights: items appear in place.
  reducedMotion?: boolean;
  // The page drives the clock with `tick`, to film the scene frame by frame.
  manualClock?: boolean;
  // Called with the item under the pointer, or null.
  onHover?: (uid: string | null) => void;
}

// The truck on the page. The scene keeps no state of the load: `show` gets the whole plan each time and animates from
// what is drawn to it.
export interface TruckView {
  // Draws the plan: new items fly in from the curb in loading order, items that moved glide, removed ones fly out, a
  // larger truck grows, and what does not fit waits on the curb. A `ghost` is drawn see through, green or red.
  show(plan: LoadPlan, ghost?: Ghost | null): void;
  // Resolves once nothing moves.
  settled(): Promise<void>;
  // A picture of the plan as it will stand once settled, drawn off screen, so the visible camera does not move.
  snapshot(angle: ViewAngle): Promise<Snapshot>;
  look(angle: ViewAngle): void;
  // Draws the curtain shut over a truck that is held, with the answer to its question on it, or open again.
  seal(on: boolean): void;
  // Outlines an item, or none.
  point(uid: string | null): void;
  setReducedMotion(on: boolean): void;
  resize(): void;
  // The parts of the canvas the page's panels cover, in CSS pixels. The truck is framed in what is left.
  setInsets(insets: Insets): void;
  // Advances a manual clock by this many milliseconds and draws one frame.
  tick(ms: number): void;
  dispose(): void;
}
