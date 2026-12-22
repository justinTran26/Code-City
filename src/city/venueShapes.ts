import { CylinderGeometry, type BufferGeometry } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { ball, box, column, disc, gable, leaning, part } from './shapeParts.ts'

/**
 * The two shapes of the few venues that are more than a sign (see
 * venues.ts for which file gets which, and pictureSigns.ts for the signs):
 *
 *   front    the ground floor: an entrance and whatever is parked outside. One
 *            unit wide and FRONT_HEIGHT tall. Its back (z = 0) goes against the
 *            building's front wall and it reaches at most FRONT_REACH forward.
 *   figure   stands on the roof. It stands on y = 0, centered, is at most one
 *            unit wide, and reads from both sides.
 *
 * Like every prop in the city, both are boxes, cylinders and low-poly balls
 * glued together and colored part by part. Where one part lies on another, it
 * stands out by at least 0.004. Closer than that, the two would flash through
 * each other when the camera moves.
 */

export const FULL_VENUES = ['post', 'bank', 'clock', 'lab', 'checkpoint'] as const
export type FullVenue = (typeof FULL_VENUES)[number]
export type VenuePiece = 'front' | 'figure'

/** How tall every front is, in its own units. A sign can stand on top of one. */
export const FRONT_HEIGHT = 0.5
/** How far a front reaches out from the wall, in its own units. */
export const FRONT_REACH = 0.34

const DARK = '#141821'
const WHITE = '#f4f6fb'
const GLASS = '#bfe9ff'
const GOLD = '#f5c542'
const STEEL = '#8a94a8'

/** The ground-floor wall every front starts from. */
function wall(hex: string, height = FRONT_HEIGHT): BufferGeometry {
  return box(1, height, 0.12, hex, 0, 0, 0.06)
}

/** Something flat on the front of that wall: a door, a window, a band of color. */
function face(width: number, height: number, hex: string, x: number, y: number): BufferGeometry {
  return box(width, height, 0.02, hex, x, y, 0.125)
}

/** Four wheels under a vehicle that is `length` long and parked along the street at (x, z). */
function wheels(x: number, z: number, length: number, deep: number): BufferGeometry[] {
  return [-1, 1].flatMap((end) => [-1, 1].map((side) => disc(0.028, 0.02, 8, DARK, x + end * length * 0.3, 0.028, z + side * deep * 0.5)))
}

/** A van or small truck parked along the street, its cab at the right-hand end. */
function van(x: number, z: number, body: string, stripe: string, length = 0.3): BufferGeometry[] {
  return [
    box(length, 0.14, 0.12, body, x, 0.025, z),
    box(length + 0.01, 0.025, 0.13, stripe, x, 0.07, z),
    box(0.05, 0.05, 0.13, '#22304a', x + length / 2 - 0.045, 0.1, z),
    ...wheels(x, z, length, 0.12),
  ]
}

/** Two posts for a figure to stand on. */
function posts(spread: number, height: number): BufferGeometry[] {
  return [box(0.03, height, 0.03, STEEL, -spread, 0), box(0.03, height, 0.03, STEEL, spread, 0)]
}

/** A mark on a figure, thick enough to show on both of its sides. */
function mark(width: number, height: number, hex: string, x: number, y: number, deep = 0.1): BufferGeometry {
  return box(width, height, deep, hex, x, y, 0)
}

const FRONTS: Record<FullVenue, () => BufferGeometry[]> = {
  // A red band over the counter window, a pillar box and parcels by the door, and a mail van.
  post: () => [
    wall('#f2efe6'),
    face(0.99, 0.08, '#d62828', 0, 0.38),
    face(0.14, 0.24, '#27408b', -0.1, 0),
    face(0.3, 0.14, GLASS, 0.25, 0.1),
    column(0.04, 0.04, 0.14, 8, '#d62828', -0.4, 0, 0.22),
    column(0.03, 0.045, 0.03, 8, '#b91c1c', -0.4, 0.14, 0.22),
    box(0.05, 0.012, 0.01, DARK, -0.4, 0.1, 0.26),
    box(0.09, 0.07, 0.08, '#c69a5d', -0.26, 0, 0.2),
    box(0.07, 0.05, 0.07, '#b07a45', -0.255, 0.07, 0.2),
    ...van(0.26, 0.27, '#2563eb', WHITE, 0.28),
    box(0.1, 0.06, 0.138, WHITE, 0.2, 0.097, 0.27),
  ],
  // Gray stone, tall columns, golden doors, a cash machine at the end and an armored truck outside.
  bank: () => [
    wall('#6b7a8a'),
    ...[-0.3, -0.14, 0.14, 0.3].map((x) => column(0.04, 0.04, 0.36, 8, '#e8ecf5', x, 0, 0.18)),
    box(0.8, 0.04, 0.2, '#e8ecf5', 0, 0.36, 0.15),
    box(0.5, 0.025, 0.012, GOLD, 0, 0.368, 0.255),
    face(0.16, 0.26, GOLD, 0, 0),
    box(0.012, 0.255, 0.032, '#a87b12', 0, 0, 0.125),
    box(0.1, 0.2, 0.06, '#22304a', 0.44, 0, 0.15),
    box(0.06, 0.05, 0.01, '#22d3ee', 0.44, 0.11, 0.185),
    ...van(-0.3, 0.27, '#8a94a8', GOLD, 0.26),
  ],
  // A departures board with a row for every job and a green light for each one on time, beside a pair of gears.
  clock: () => [
    wall('#2b3445'),
    face(0.56, 0.32, '#0f141d', -0.16, 0.1),
    ...[0.36, 0.3, 0.24, 0.18, 0.12].flatMap((y, row) => [
      box([0.3, 0.22, 0.34, 0.18, 0.26][row], 0.025, 0.01, '#ffb020', -0.39 + [0.3, 0.22, 0.34, 0.18, 0.26][row] / 2, y, 0.14),
      box(0.025, 0.025, 0.01, row === 3 ? '#ef4444' : '#4ade80', 0.08, y, 0.14),
    ]),
    disc(0.11, 0.03, 8, GOLD, 0.3, 0.3, 0.14),
    disc(0.03, 0.045, 8, DARK, 0.3, 0.3, 0.14),
    disc(0.075, 0.03, 8, '#e0a92e', 0.41, 0.15, 0.14),
    disc(0.02, 0.045, 8, DARK, 0.41, 0.15, 0.14),
    box(0.24, 0.012, 0.05, '#b07a45', -0.16, 0.045, 0.25),
    box(0.02, 0.045, 0.04, STEEL, -0.26, 0, 0.25),
    box(0.02, 0.045, 0.04, STEEL, -0.06, 0, 0.25),
  ],
  // A long window with bottles on the sill and the shelf, a hazard-yellow door, and gas cylinders at the end.
  lab: () => [
    wall('#eef2f7'),
    face(0.52, 0.26, GLASS, -0.16, 0.1),
    box(0.52, 0.012, 0.03, STEEL, -0.16, 0.22, 0.14),
    ...[-0.34, -0.22, -0.1, 0.02].flatMap((x, bottle) => [
      column(0.012, 0.028, 0.055, 6, ['#4ade80', '#e879f9', '#22d3ee', '#ffd23f'][bottle], x, 0.232, 0.15),
      column(0.012, 0.028, 0.055, 6, ['#ffd23f', '#22d3ee', '#4ade80', '#e879f9'][bottle], x + 0.06, 0.1, 0.15),
    ]),
    face(0.14, 0.26, '#f5b301', 0.26, 0),
    box(0.13, 0.03, 0.035, DARK, 0.26, 0.17, 0.125),
    column(0.03, 0.03, 0.2, 8, '#38bdf8', 0.44, 0, 0.18),
    column(0.012, 0.03, 0.03, 8, STEEL, 0.44, 0.2, 0.18),
    column(0.03, 0.03, 0.16, 8, '#4ade80', 0.44, 0, 0.26),
    column(0.012, 0.03, 0.03, 8, STEEL, 0.44, 0.16, 0.26),
  ],
  // A guard booth and a striped barrier across the way in, with bollards behind it.
  checkpoint: () => [
    wall('#55617a'),
    box(1, 0.02, 0.2, '#3a4150', 0, 0, 0.22),
    box(0.2, 0.3, 0.18, '#e5e9f0', -0.38, 0.02, 0.17),
    box(0.14, 0.1, 0.01, '#7dd3fc', -0.38, 0.17, 0.265),
    box(0.26, 0.03, 0.24, '#27408b', -0.38, 0.32, 0.17),
    box(0.04, 0.17, 0.04, '#f5b301', -0.24, 0.02, 0.25),
    ...Array.from({ length: 7 }, (_, piece) => box(0.1, 0.03, 0.03, piece % 2 ? WHITE : '#e11d48', -0.17 + piece * 0.1, 0.16, 0.25)),
    box(0.03, 0.14, 0.03, STEEL, 0.47, 0.02, 0.25),
    ...[-0.05, 0.15, 0.35].map((x) => column(0.02, 0.02, 0.08, 6, '#f5b301', x, 0.02, 0.17)),
  ],
}

const FIGURES: Record<FullVenue, () => BufferGeometry[]> = {
  // An envelope with a red wax seal.
  post: () => [
    ...posts(0.24, 0.12),
    box(0.6, 0.36, 0.06, WHITE, 0, 0.12),
    leaning(0.35, 0.02, 0.08, -0.54, STEEL, -0.15, 0.39, 0),
    leaning(0.35, 0.02, 0.08, 0.54, STEEL, 0.15, 0.39, 0),
    disc(0.04, 0.09, 8, '#d62828', 0, 0.3, 0),
  ],
  // A piggy bank, with a coin about to drop in.
  bank: () => {
    const pink = '#f7a8c0'
    const rose = '#f48fb1'
    return [
      box(0.4, 0.04, 0.2, '#cfd6e4', 0, 0),
      ball(0.24, 0.18, 0.16, pink, 0, 0.26, 0),
      part(new CylinderGeometry(0.06, 0.06, 0.06, 8).rotateZ(Math.PI / 2), rose, 0.25, 0.25, 0),
      ...[-0.07, 0.07].flatMap((z) => [
        box(0.05, 0.07, 0.03, rose, 0.12, 0.4, z),
        box(0.05, 0.1, 0.05, rose, -0.12, 0.04, z),
        box(0.05, 0.1, 0.05, rose, 0.12, 0.04, z),
        box(0.02, 0.025, 0.02, DARK, 0.19, 0.31, z * 1.5),
      ]),
      box(0.03, 0.03, 0.03, rose, -0.25, 0.3),
      box(0.1, 0.012, 0.03, DARK, -0.02, 0.435),
      disc(0.06, 0.02, 10, GOLD, -0.02, 0.53, 0),
    ]
  },
  // A clock face on a short tower, under a little red roof. It says three o'clock.
  clock: () => [
    box(0.16, 0.22, 0.12, '#5b6475', 0, 0),
    disc(0.24, 0.1, 16, '#27324a', 0, 0.44, 0),
    disc(0.2, 0.12, 16, '#fffbe6', 0, 0.44, 0),
    ...[
      [0, 0.59],
      [0, 0.25],
    ].map(([x, y]) => box(0.02, 0.04, 0.13, DARK, x, y)),
    box(0.04, 0.02, 0.13, DARK, -0.17, 0.43),
    box(0.04, 0.02, 0.13, DARK, 0.17, 0.43),
    box(0.03, 0.12, 0.14, DARK, 0, 0.43),
    box(0.15, 0.025, 0.14, DARK, 0.06, 0.4275),
    gable(0.4, 0.1, 0.14, '#b91c1c', 0, 0.68, 0),
  ],
  // A flask of something green and bubbling, with a test tube beside it.
  lab: () => [
    box(0.5, 0.03, 0.2, '#cfd6e4', 0.05, 0),
    column(0.13, 0.2, 0.16, 10, '#4ade80', 0, 0.03),
    column(0.045, 0.13, 0.2, 10, '#d7efff', 0, 0.19),
    column(0.045, 0.045, 0.12, 10, '#d7efff', 0, 0.39),
    column(0.06, 0.06, 0.02, 10, '#d7efff', 0, 0.51),
    ball(0.035, 0.035, 0.035, '#86efac', 0.03, 0.6, 0, 0),
    ball(0.025, 0.025, 0.025, '#86efac', -0.04, 0.68, 0, 0),
    ball(0.02, 0.02, 0.02, '#86efac', 0.02, 0.75, 0, 0),
    column(0.03, 0.03, 0.24, 8, '#d7efff', 0.26, 0.03),
    column(0.036, 0.036, 0.1, 8, '#e879f9', 0.26, 0.03),
  ],
  // A red eight-sided stop sign with a white bar.
  checkpoint: () => [
    box(0.04, 0.3, 0.04, '#cfd6e4', 0, 0),
    part(new CylinderGeometry(0.22, 0.22, 0.06, 8).rotateX(Math.PI / 2).rotateZ(Math.PI / 8), '#e11d48', 0, 0.48, 0),
    mark(0.26, 0.06, WHITE, 0, 0.45, 0.08),
  ],
}

export function buildVenueShape(kind: FullVenue, piece: VenuePiece): BufferGeometry {
  return mergeGeometries((piece === 'front' ? FRONTS : FIGURES)[kind]())
}
