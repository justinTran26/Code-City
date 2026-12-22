import { BoxGeometry, CylinderGeometry, TorusGeometry, type BufferGeometry } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { MascotKind } from './mascots.ts'
import { ball, box, column, leaning, part } from './shapeParts.ts'
import { buildWhale } from './whaleShape.ts'

/**
 * The shapes of the easter-egg mascots (see mascots.ts for which file gets
 * which). Like every prop in the city, each is a handful of boxes, cylinders
 * and low-poly balls glued together and colored part by part. Each stands on
 * y = 0, faces the front of the city (+z) and is about one unit across.
 */

const DARK = '#141821'
const WHITE = '#f4f6fb'

/** A ring lying flat, centered on (x, y, z). */
function ring(radius: number, thickness: number, hex: string, x = 0, y = 0, z = 0): BufferGeometry {
  return part(new TorusGeometry(radius, thickness, 6, 14).rotateX(Math.PI / 2), hex, x, y, z)
}

const SHAPES: Record<MascotKind, () => BufferGeometry[]> = {
  // A small orange visitor: a blocky body on four short legs, two arms, two dark eyes and a pair of antennae.
  alien: () => {
    const skin = '#e0805c'
    return [
      box(0.84, 0.46, 0.5, skin, 0, 0.22),
      ...[-0.3, -0.1, 0.1, 0.3].map((x) => box(0.1, 0.24, 0.14, skin, x, 0, 0)),
      box(0.16, 0.14, 0.24, skin, -0.5, 0.36),
      box(0.16, 0.14, 0.24, skin, 0.5, 0.36),
      box(0.09, 0.17, 0.04, DARK, -0.17, 0.4, 0.25),
      box(0.09, 0.17, 0.04, DARK, 0.17, 0.4, 0.25),
      box(0.05, 0.2, 0.05, skin, -0.2, 0.68),
      box(0.05, 0.2, 0.05, skin, 0.2, 0.68),
      box(0.12, 0.12, 0.12, '#ffd9a0', -0.2, 0.86),
      box(0.12, 0.12, 0.12, '#ffd9a0', 0.2, 0.86),
    ]
  },
  // The Docker whale, with containers on its back.
  whale: buildWhale,
  // The classic sheet ghost: a rounded top, a ragged hem, two eyes and a mouth. It floats, so it starts above 0.
  ghost: () => [
    part(new CylinderGeometry(0.34, 0.38, 0.55, 10), WHITE, 0, 0.6, 0),
    ball(0.34, 0.3, 0.34, WHITE, 0, 0.87, 0),
    // The hem: five points hanging down around the bottom.
    ...[0, 1, 2, 3, 4].map((step) => {
      const angle = (step / 5) * Math.PI * 2
      return column(0.13, 0, 0.2, 5, WHITE, Math.cos(angle) * 0.25, 0.13, Math.sin(angle) * 0.25)
    }),
    box(0.09, 0.14, 0.04, DARK, -0.13, 0.82, 0.31),
    box(0.09, 0.14, 0.04, DARK, 0.13, 0.82, 0.31),
    box(0.1, 0.07, 0.04, DARK, 0, 0.68, 0.35),
  ],
  // A boxy robot: square head with glowing eyes and an antenna, body with a chest panel, arms and legs.
  robot: () => [
    box(0.14, 0.26, 0.16, '#7c8aa3', -0.14, 0),
    box(0.14, 0.26, 0.16, '#7c8aa3', 0.14, 0),
    box(0.52, 0.42, 0.32, '#a9b6cc', 0, 0.26),
    box(0.22, 0.14, 0.03, '#22d3ee', 0, 0.4, 0.165),
    box(0.1, 0.34, 0.14, '#7c8aa3', -0.33, 0.3),
    box(0.1, 0.34, 0.14, '#7c8aa3', 0.33, 0.3),
    box(0.08, 0.05, 0.1, '#7c8aa3', 0, 0.68),
    box(0.44, 0.32, 0.34, '#c9d3e4', 0, 0.73),
    box(0.1, 0.1, 0.03, '#22d3ee', -0.1, 0.86, 0.175),
    box(0.1, 0.1, 0.03, '#22d3ee', 0.1, 0.86, 0.175),
    box(0.04, 0.14, 0.04, '#7c8aa3', 0, 1.05),
    box(0.1, 0.1, 0.1, '#ff5a3c', 0, 1.19),
  ],
  // A ladybug: a red dome with a black line down its back and three spots on each side, a black head with two eyes, and short legs.
  ladybug: () => {
    const [long, tall, wide, up] = [0.46, 0.34, 0.4, 0.14]
    /** A flat black patch on the dome, `x` along it and `z` across it, as shares of its size. */
    const spot = (x: number, z: number) => ball(0.085, 0.05, 0.085, DARK, x * long, up + Math.sqrt(1 - x * x - z * z) * tall * 0.97, z * wide)
    return [
      ball(long, tall, wide, '#e5352b', 0, up, 0, 2),
      part(new CylinderGeometry(1, 1, 0.045, 24).rotateX(Math.PI / 2).scale(long * 1.015, tall * 1.02, 1), DARK, 0, up, 0),
      ...[-0.5, 0, 0.45].flatMap((x) => [spot(x, 0.52), spot(x, -0.52)]),
      ball(0.19, 0.19, 0.24, DARK, 0.42, 0.17, 0),
      ...[1, -1].flatMap((side) => [
        ball(0.055, 0.065, 0.055, WHITE, 0.54, 0.23, side * 0.12),
        leaning(0.03, 0.18, 0.03, -0.4, DARK, 0.54, 0.4, side * 0.08),
        ...[-0.22, 0.02, 0.26].map((x) => box(0.07, 0.1, 0.14, DARK, x, 0, side * 0.34)),
      ]),
    ]
  },
  // A rubber duck: yellow body and head, orange beak, a tail flick.
  duck: () => [
    ball(0.42, 0.28, 0.32, '#ffd23f', 0, 0.28, 0),
    ball(0.24, 0.23, 0.23, '#ffd23f', 0.24, 0.66, 0),
    box(0.2, 0.07, 0.16, '#ff8a2b', 0.46, 0.58),
    leaning(0.2, 0.12, 0.2, 0.6, '#ffd23f', -0.4, 0.44, 0),
    box(0.05, 0.06, 0.03, DARK, 0.34, 0.72, 0.2),
    box(0.05, 0.06, 0.03, DARK, 0.34, 0.72, -0.2),
  ],
  // A rocket: white body, red nose and fins, a round window. Its pad and its flame are props of their own (see eggShapes.ts), because it flies.
  rocket: () => [
    column(0.12, 0.17, 0.1, 8, '#4a5568', 0, 0.2),
    column(0.2, 0.2, 0.72, 10, WHITE, 0, 0.3),
    column(0, 0.2, 0.34, 10, '#ff4d5e', 0, 1.02),
    ...[0, 1, 2].map((fin) =>
      part(new BoxGeometry(0.2, 0.3, 0.05).translate(0.27, 0, 0).rotateY((fin / 3) * Math.PI * 2), '#ff4d5e', 0, 0.42, 0),
    ),
    // Three legs, from the fins down to the pad.
    ...[0, 1, 2].map((leg) => part(new BoxGeometry(0.05, 0.24, 0.06).translate(0.32, 0, 0).rotateY((leg / 3) * Math.PI * 2), '#4a5568', 0, 0.19, 0)),
    part(new CylinderGeometry(0.08, 0.08, 0.04, 10).rotateX(Math.PI / 2), '#38bdf8', 0, 0.78, 0.2),
  ],
  // A golden key standing on its teeth, leaning a little.
  key: () =>
    [
      part(new TorusGeometry(0.2, 0.07, 6, 14), '#f5c542', 0, 1.04, 0),
      box(0.1, 0.78, 0.09, '#f5c542', 0, 0.08),
      box(0.22, 0.09, 0.09, '#f5c542', 0.14, 0.1),
      box(0.16, 0.09, 0.09, '#f5c542', 0.11, 0.28),
    ].map((piece) => piece.rotateZ(-0.22)),
  // The database icon: three drums stacked, each with a light band.
  barrels: () =>
    [0, 1, 2].flatMap((level) => [
      column(0.38, 0.38, 0.27, 14, '#5b7ea8', 0, level * 0.31),
      column(0.385, 0.385, 0.05, 14, '#cfe1f7', 0, level * 0.31 + 0.2),
    ]),
  // A gopher: a tall light-blue body, round ears, big eyes, a pale snout with two teeth.
  gopher: () => [
    part(new CylinderGeometry(0.3, 0.34, 0.6, 10), '#6ad7e5', 0, 0.34, 0),
    ball(0.3, 0.26, 0.3, '#6ad7e5', 0, 0.66, 0),
    ball(0.09, 0.09, 0.07, '#6ad7e5', -0.24, 0.9, 0, 0),
    ball(0.09, 0.09, 0.07, '#6ad7e5', 0.24, 0.9, 0, 0),
    ball(0.11, 0.12, 0.06, WHITE, -0.13, 0.7, 0.26, 0),
    ball(0.11, 0.12, 0.06, WHITE, 0.13, 0.7, 0.26, 0),
    box(0.05, 0.06, 0.03, DARK, -0.11, 0.69, 0.31),
    box(0.05, 0.06, 0.03, DARK, 0.11, 0.69, 0.31),
    ball(0.1, 0.07, 0.07, '#e8d3b0', 0, 0.56, 0.3, 0),
    box(0.08, 0.08, 0.03, WHITE, 0, 0.44, 0.32),
    box(0.08, 0.14, 0.1, '#6ad7e5', -0.34, 0.36),
    box(0.08, 0.14, 0.1, '#6ad7e5', 0.34, 0.36),
    box(0.14, 0.06, 0.18, '#e8d3b0', -0.14, 0, 0.08),
    box(0.14, 0.06, 0.18, '#e8d3b0', 0.14, 0, 0.08),
  ],
  // A crab: a wide flat shell, eyes on stalks, two raised claws and six legs.
  crab: () => {
    const shell = '#f0562f'
    return [
      ball(0.42, 0.2, 0.3, shell, 0, 0.28, 0),
      ...[-1, 1].flatMap((side) => [
        box(0.04, 0.16, 0.04, shell, side * 0.14, 0.4, 0.2),
        ball(0.065, 0.065, 0.065, WHITE, side * 0.14, 0.6, 0.2),
        box(0.05, 0.06, 0.03, DARK, side * 0.14, 0.57, 0.255),
        // An arm up and out, and a claw of two fingers.
        leaning(0.1, 0.32, 0.1, side * -0.7, shell, side * 0.46, 0.4, 0.12),
        ball(0.13, 0.12, 0.1, shell, side * 0.58, 0.55, 0.12),
        leaning(0.08, 0.24, 0.11, side * -0.25, shell, side * 0.66, 0.69, 0.12),
        leaning(0.07, 0.17, 0.1, side * 0.35, shell, side * 0.51, 0.68, 0.12),
        ...[-0.17, 0, 0.17].map((z) => leaning(0.34, 0.06, 0.07, side * -0.5, shell, side * 0.38, 0.11, z)),
      ]),
    ]
  },
  // A snake in two coils, head raised, tongue out.
  snake: () => [
    ring(0.34, 0.11, '#3f7fbf', 0, 0.11, 0),
    ring(0.24, 0.1, '#ffd23f', 0, 0.3, 0),
    column(0.1, 0.1, 0.36, 8, '#ffd23f', 0.14, 0.34, 0.1),
    ball(0.16, 0.12, 0.18, '#ffd23f', 0.14, 0.76, 0.16),
    box(0.04, 0.05, 0.03, DARK, 0.06, 0.8, 0.3),
    box(0.04, 0.05, 0.03, DARK, 0.22, 0.8, 0.3),
    box(0.04, 0.02, 0.16, '#ff4d5e', 0.14, 0.71, 0.36),
  ],
  // A cup of coffee on a saucer, with steam.
  coffee: () => [
    column(0.42, 0.36, 0.05, 14, WHITE, 0, 0),
    column(0.3, 0.22, 0.48, 14, WHITE, 0, 0.05),
    column(0.26, 0.26, 0.03, 14, '#5a3620', 0, 0.515),
    part(new TorusGeometry(0.13, 0.04, 6, 12), WHITE, 0.33, 0.3, 0),
    leaning(0.04, 0.2, 0.04, 0.3, '#dfe6f2', -0.08, 0.72, 0),
    leaning(0.04, 0.2, 0.04, -0.3, '#dfe6f2', 0.08, 0.9, 0),
  ],
  // A cut ruby: a wide crown over a pointed base.
  gem: () => [
    column(0.36, 0, 0.42, 6, '#d81e5b', 0, 0),
    column(0.22, 0.36, 0.16, 6, '#f0447c', 0, 0.42),
    column(0.22, 0.22, 0.02, 6, '#ff8fb1', 0, 0.58),
  ],
  // A stack of gold coins, and one that has rolled off.
  coins: () => [
    ...[0, 1, 2, 3, 4].map((coin) => column(0.26, 0.26, 0.09, 12, coin % 2 ? '#e0a92e' : '#f5c542', (coin % 2) * 0.03 - 0.12, coin * 0.1)),
    ...[0, 1].map((coin) => column(0.26, 0.26, 0.09, 12, coin % 2 ? '#e0a92e' : '#f5c542', 0.36, coin * 0.1, 0.12)),
  ],
  // A black hole: a dark ball inside a tilted, glowing ring of light. It hangs in the air, centered on 0.
  blackhole: () => [
    ball(0.3, 0.3, 0.3, '#050308', 0, 0, 0, 2),
    part(new TorusGeometry(0.52, 0.06, 6, 28).rotateX(Math.PI / 2), '#ffb347', 0, 0, 0),
    part(new TorusGeometry(0.7, 0.035, 6, 28).rotateX(Math.PI / 2), '#b06bff', 0, 0, 0),
  ],
}

export function buildMascotShape(kind: MascotKind): BufferGeometry {
  return mergeGeometries(SHAPES[kind]())
}
