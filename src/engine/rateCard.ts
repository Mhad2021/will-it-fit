// The example rate card. Will It Fit is a made up moving company, and these are made up prices in the range US movers
// charge. No real company's rates are here, and nobody can book with them. A mover who uses this code changes this
// file.
//
// Every amount is in cents, except where the name says otherwise.

export const EXAMPLE_RATES = {
  // A move of this many miles or less is local, and pays for the crew's time.
  localMiles: 100,

  // The crew by the cubic feet it carries. A piano or a safe takes at least three.
  crews: [
    { upToCuFt: 400, movers: 2 },
    { upToCuFt: 900, movers: 3 },
    { upToCuFt: 1400, movers: 4 },
    { upToCuFt: Infinity, movers: 5 },
  ],
  heavyCrew: 3,
  // What one mover loads and unloads in an hour.
  cuFtPerMoverHour: 40,
  milesPerHour: 35,
  moverHour: 6200,
  truckHour: 3000,
  minimumHours: 2,

  // Long distance goes by the room the load takes and the miles it rides.
  longDistancePerCuFt: 300,
  longDistancePerCuFtPer100Miles: 18,
  longDistanceMinimumCuFt: 250,

  stairsPerCuFtPerFlight: 12,

  // An item over this many pounds takes straps, a dolly and extra hands.
  heavyOverPounds: 400,
  heavyPerPound: 50,
} as const;
