// Ember Rush GP — every tuning number, colour and label in one place.
// The whole circuit fits the 1280x720 logical playfield, so the track, the
// cars, the lap counter and the speed readout are all visible in one frame.
export const FIELD = { width: 1280, height: 720 };

/** Fixed simulation step, in seconds: 60 updates a second at any display rate. */
export const STEP = 1 / 60;

/** A race is this many laps of the chosen circuit. */
export const RACE_LAPS = 3;

/** Cars on the grid: the player plus this many rivals. */
export const RIVAL_COUNT = 5;

/** Seconds of red lights before the green. */
export const COUNTDOWN_SECONDS = 3;

/** How far a car may stray from the centreline before the wall bites. */
export const TRACK_HALF_WIDTH = 52;

export const CAR = {
  length: 38,
  width: 20,
  /** px/s^2 at full throttle, before the car's own engine factor. */
  engineAccel: 400,
  /** px/s^2 of braking. */
  brake: 620,
  /** How fast the nose turns at full lock and full speed, rad/s. */
  steerRate: 2.7,
  /** Grip that pulls velocity back onto the nose: high on tarmac, low off it. */
  gripOn: 7.5,
  gripOff: 2.6,
  gripDrift: 3.4,
  /** Rolling drag, per second. */
  drag: 0.32,
  /** Fastest reverse, px/s. */
  reverseMax: 130,
};

export const BOOST = {
  /** Top-speed bonus while boosting, px/s. */
  extraTop: 150,
  /** Extra acceleration while boosting, px/s^2. */
  extraAccel: 320,
  /** Seconds of boost a full meter buys. */
  meterSeconds: 2.4,
  /** Meter refilled by one pickup pad. */
  padRefill: 0.55,
};

export const PALETTE = {
  backdrop: '#141a12',
  grassA: '#3d7a34',
  grassB: '#356e2d',
  sand: '#c9a86a',
  water: '#2e6f8e',
  asphalt: '#3a3d44',
  asphaltEdge: '#e8e4d8',
  kerbRed: '#d8443a',
  kerbWhite: '#f2efe4',
  startLine: '#f2efe4',
  startDark: '#1c1e22',
  boostPad: '#37e0c8',
  tyre: '#22242a',
  text: '#f5f1e6',
  muted: '#b9c2a8',
  panel: 'rgba(16, 20, 14, 0.82)',
  gold: '#f2c94c',
  player: '#ffcf3d',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Best race times, one per track id, kept in this browser only. */
export const BEST_KEY = 'ember-rush-gp.best';
