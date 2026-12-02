// The circuits and the cars. Three tracks that play differently — one
// flowing loop with an S, one twisty harbour with hairpins, one fast sweeper
// — and four player cars plus five rival drivers, each with its own numbers.
import { buildTrack } from './track.js';

/** Control points are listed in driving order, round the loop. */
export const TRACK_DEFS = [
  {
    id: 'ember',
    name: 'Ember Loop',
    place: 'Sunset Coast',
    blurb: 'Flowing S-curves, one hard hairpin. Brake late, carry speed.',
    ground: 'grass',
    // Sample 0 is the start/finish line: it sits mid-way along the long
    // bottom straight, so the grid behind it is straight road too.
    points: [
      { x: 650, y: 575 }, { x: 950, y: 560 }, { x: 1080, y: 480 },
      { x: 1090, y: 350 }, { x: 1010, y: 240 }, { x: 850, y: 180 },
      { x: 700, y: 230 }, { x: 560, y: 170 }, { x: 380, y: 180 },
      { x: 220, y: 240 }, { x: 160, y: 360 }, { x: 190, y: 480 },
      { x: 300, y: 560 },
    ],
  },
  {
    id: 'harbor',
    name: 'Harbor Hairpins',
    place: 'Old Port',
    blurb: 'Two hairpins and a kinked back straight. Braking wins here.',
    ground: 'sand',
    // Sample 0 is the start/finish line: it sits mid-way along the long
    // bottom straight, so the grid behind it is straight road too.
    points: [
      { x: 700, y: 570 }, { x: 1000, y: 540 }, { x: 1100, y: 420 },
      { x: 1040, y: 300 }, { x: 900, y: 260 }, { x: 760, y: 300 },
      { x: 700, y: 420 }, { x: 560, y: 460 }, { x: 480, y: 360 },
      { x: 360, y: 300 }, { x: 220, y: 340 }, { x: 170, y: 450 },
      { x: 300, y: 550 },
    ],
  },
  {
    id: 'dune',
    name: 'Dune Sweep',
    place: 'Red Dunes',
    blurb: 'Long fast sweepers, one tight corner. Flat out, mostly.',
    ground: 'sand',
    // Sample 0 is the start/finish line: it sits mid-way along the long
    // bottom straight, so the grid behind it is straight road too.
    points: [
      { x: 700, y: 568 }, { x: 540, y: 565 }, { x: 320, y: 540 },
      { x: 180, y: 430 }, { x: 170, y: 290 }, { x: 300, y: 180 },
      { x: 650, y: 150 }, { x: 1000, y: 190 }, { x: 1100, y: 330 },
      { x: 1020, y: 480 }, { x: 850, y: 560 },
    ],
  },
];

export const TRACKS = TRACK_DEFS.map((def) => ({ ...def, track: buildTrack(def.points) }));

/**
 * Player cars. top is top speed in px/s, accel and grip multiply the base
 * tuning; nose and wide change the silhouette the renderer draws.
 */
export const PLAYER_CARS = [
  { id: 'comet', name: 'Comet', color: '#ffcf3d', trim: '#b8860b', top: 470, accel: 1.0, grip: 1.0, nose: 1.0, wide: 1.0, blurb: 'Balanced — quick everywhere.' },
  { id: 'falcon', name: 'Falcon', color: '#e5484d', trim: '#7a1f23', top: 512, accel: 0.88, grip: 0.94, nose: 1.35, wide: 0.94, blurb: 'Top speed — long nose, late braking.' },
  { id: 'viper', name: 'Viper', color: '#37b6ff', trim: '#14567e', top: 448, accel: 1.18, grip: 1.0, nose: 0.9, wide: 1.0, blurb: 'Launch — leaps off the line.' },
  { id: 'badger', name: 'Badger', color: '#7ddc5a', trim: '#2f6b1e', top: 458, accel: 1.0, grip: 1.18, nose: 1.0, wide: 1.14, blurb: 'Grip — wide, planted, forgiving.' },
];

/** Rival drivers: name, colour, car numbers and how they drive. */
export const RIVALS = [
  { name: 'Mara Voss', color: '#9b5de5', trim: '#4c2a86', number: 7, top: 468, accel: 1.0, grip: 1.0, skill: 0.97, lookahead: 150, error: 6 },
  { name: 'Kenji Sato', color: '#f15bb5', trim: '#7c2a5e', number: 21, top: 462, accel: 1.04, grip: 0.98, skill: 0.94, lookahead: 135, error: 9 },
  { name: 'Lena Fischer', color: '#00bbf9', trim: '#0b5a78', number: 33, top: 472, accel: 0.97, grip: 1.02, skill: 0.98, lookahead: 165, error: 5 },
  { name: 'Omar Haddad', color: '#ff7b00', trim: '#7a3c00', number: 44, top: 458, accel: 1.06, grip: 0.97, skill: 0.92, lookahead: 125, error: 11 },
  { name: 'Rosa Lima', color: '#e8e8e8', trim: '#5a5a5a', number: 58, top: 466, accel: 1.0, grip: 1.0, skill: 0.95, lookahead: 145, error: 8 },
];

/** Where the boost pads sit, as fractions of a lap. */
export const BOOST_PADS = [0.24, 0.55, 0.84];
