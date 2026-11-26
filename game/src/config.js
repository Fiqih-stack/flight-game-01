// Harbour Run — Island Courier: every tuning number lives here, in one place.
// Units: distances in metres, altitude in feet, speed in knots, angles in degrees.
// The world is a small island chain; the home airfield sits on the big island.
export const CONFIG = {
  title: 'HARBOUR RUN',
  subtitle: 'Island Courier',
  worldSeed: 20261126,
  // Flight model.
  minSpeed: 45,
  maxSpeed: 185,
  cruiseSpeed: 120,
  stallSpeed: 58,
  climbRate: 9.5,
  sinkRate: 7.0,
  turnRate: 26,
  bankMax: 48,
  pitchMax: 22,
  throttleStep: 0.5,
  // Fuel and damage: the decisions. Full throttle drinks fuel; a hard
  // touchdown or a mountain costs the airframe.
  fuelBurnCruise: 0.55,
  fuelBurnFull: 1.35,
  fuelBurnIdle: 0.16,
  damageHardLanding: 34,
  damageGroundStrike: 100,
  damageMountain: 100,
  // Landing window: gentle, slow, lined up with the runway.
  landingMaxSpeed: 105,
  landingMaxSink: 620,
  landingMaxOffset: 26,
  flareBonusSpeed: 82,
  // Scoring.
  ringPoints: 100,
  ringTimeBonus: 40,
  landingPoints: 500,
  perfectLandingBonus: 150,
  // Camera and view.
  cameraDistance: 26,
  cameraHeight: 7.5,
  fieldOfView: 62,
  horizonLift: 0.42,
};

export const COLOURS = {
  skyTop: '#2f6fb4',
  skyMid: '#7fb6dd',
  skyLow: '#dceef7', // v8: whiter horizon haze (was #cfe8f2) — the fog colour follows it
  duskTop: '#3a3f6e',
  duskMid: '#e07a4a', // v9: deeper dusk (was #e08a5a)
  duskLow: '#f7c47e', // v9: warmer golden haze (was #f2c98f)
  sea: '#2e7fa8',
  seaDeep: '#1d5c82',
  sand: '#e8d9a0',
  grass: '#5da24a',
  fieldA: '#7fb84f',
  fieldB: '#c9a94e',
  forest: '#2f6b34',
  rock: '#8a7f72',
  snow: '#f4f7f8',
  runway: '#3c4148',
  runwayLine: '#f2f0d8',
  ring: '#ffb02e',
  ringGlow: '#ffe08a',
  hudAmber: '#ffc845',
  hudGreen: '#7dff9a',
  hudRed: '#ff5d5d',
  hudPanel: 'rgba(8, 20, 32, 0.62)',
  hudLine: 'rgba(255, 255, 255, 0.85)',
  planeRed: '#d8402e',
  planeCream: '#f6ead0',
  planeDark: '#26313d',
};

// The three sorties. Each one is a different job, not the same flight again:
// more rings, a longer leg, wind, and a golden-hour finish. The hour is
// the time of day the sortie flies at — the sun and the sky follow it.
export const MISSIONS = [
  {
    id: 1,
    name: 'First Light',
    brief: 'Carry the morning mail. Thread 4 rings, then land on Runway 27, far island.',
    rings: 4,
    fuel: 100,
    wind: 0,
    hour: 6.5,
    startHeading: 90,
    startAlt: 900,
    startSpeed: 110,
  },
  {
    id: 2,
    name: 'Crosswind Mail',
    brief: 'A crosswind is up. Thread 5 rings and land on Runway 09, home field.',
    rings: 5,
    fuel: 88,
    wind: 14,
    hour: 11,
    startHeading: 270,
    startAlt: 1100,
    startSpeed: 115,
  },
  {
    id: 3,
    name: 'Storm Courier',
    brief: 'Last light, low cloud. Thread 6 rings and land on Runway 27, far island.',
    rings: 6,
    fuel: 82,
    wind: 18,
    hour: 17.5,
    startHeading: 90,
    startAlt: 1300,
    startSpeed: 118,
  },
];
