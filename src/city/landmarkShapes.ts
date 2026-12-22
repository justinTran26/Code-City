import { BoxGeometry, ConeGeometry, ExtrudeGeometry, Shape, TorusGeometry, type BufferGeometry } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { LandmarkKind } from './landmarks.ts'
import { box, column, disc, part } from './shapeParts.ts'
import { WATER } from './whaleShape.ts'

/**
 * The 3D shape of each landmark. See landmarks.ts for which file gets which.
 *
 * Every shape stands on y = 0, fits a base one unit square, and has its front
 * toward +z, which is the side the city is first seen from. The heights here
 * match `tall` in landmarks.ts.
 *
 * Where two parts meet, one always reaches a little further than the other. Two
 * faces in the very same place would flash through each other when the camera moves.
 */

/** A roof with four sloping sides, over a base `width` by `depth`. */
function hipRoof(width: number, depth: number, height: number, hex: string, x: number, y: number, z: number): BufferGeometry {
  const pyramid = new ConeGeometry(Math.SQRT1_2, height, 4).rotateY(Math.PI / 4).scale(width, 1, depth)
  return part(pyramid, hex, x, y + height / 2, z)
}

/** A shape drawn from the side (x across, y up), given thickness along z and centered on z. */
function profile(points: [x: number, y: number][], depth: number, hex: string, x: number, y: number, z: number): BufferGeometry {
  const outline = new Shape()
  points.forEach(([px, py], index) => (index === 0 ? outline.moveTo(px, py) : outline.lineTo(px, py)))
  outline.closePath()
  return part(new ExtrudeGeometry(outline, { depth, bevelEnabled: false }), hex, x, y, z - depth / 2)
}

const SHAPES: Record<LandmarkKind, () => BufferGeometry[]> = {
  // README: a sandstone library with a colonnade, and a huge open book on the roof.
  library: () => [
    box(1, 0.07, 1, '#b9a688'),
    box(0.9, 0.07, 0.9, '#cbb89a', 0, 0.07),
    box(0.78, 0.5, 0.66, '#e9d9b8', 0, 0.14, -0.04),
    ...[-0.3, -0.1, 0.1, 0.3].map((x) => column(0.035, 0.035, 0.5, 8, '#fff6e0', x, 0.14, 0.36)),
    box(0.14, 0.26, 0.02, '#6b4a2f', 0, 0.14, 0.3),
    box(0.9, 0.07, 0.86, '#b08a5a', 0, 0.64),
    // The book lies open in a shallow V: red covers, white pages, a dark spine down the middle.
    part(new BoxGeometry(0.38, 0.03, 0.56).rotateZ(-0.32), '#c0392b', -0.175, 0.79),
    part(new BoxGeometry(0.38, 0.03, 0.56).rotateZ(0.32), '#c0392b', 0.175, 0.79),
    part(new BoxGeometry(0.34, 0.05, 0.5).rotateZ(-0.32), '#ffffff', -0.17, 0.83),
    part(new BoxGeometry(0.34, 0.05, 0.5).rotateZ(0.32), '#ffffff', 0.17, 0.83),
    box(0.03, 0.06, 0.58, '#7a2318', 0, 0.71),
  ],

  // LICENSE: a white marble courthouse. Steps, columns all round, and a pediment with a gold seal.
  court: () => [
    box(1, 0.06, 1, '#c3c8d4'),
    box(0.92, 0.06, 0.92, '#d2d7e2', 0, 0.06),
    box(0.84, 0.06, 0.84, '#e1e5ee', 0, 0.12),
    box(0.58, 0.5, 0.56, '#c2c8d6', 0, 0.18, -0.05),
    ...[-0.35, -0.21, -0.07, 0.07, 0.21, 0.35].map((x) => column(0.032, 0.037, 0.5, 8, '#ffffff', x, 0.18, 0.35)),
    ...[-0.35, 0.35].flatMap((x) => [0.175, 0, -0.175, -0.35].map((z) => column(0.032, 0.037, 0.5, 8, '#ffffff', x, 0.18, z))),
    box(0.12, 0.3, 0.02, '#56627a', 0, 0.18, 0.235),
    box(0.84, 0.07, 0.84, '#f3f5fa', 0, 0.68),
    profile([[-0.42, 0], [0.42, 0], [0, 0.22]], 0.84, '#ffffff', 0, 0.75, 0),
    disc(0.06, 0.02, 12, '#f5c542', 0, 0.83, 0.425),
  ],

  // The manifest: a brick town hall with a clock tower and a flag.
  townhall: () => [
    box(1, 0.05, 1, '#8d97a8'),
    box(0.9, 0.4, 0.6, '#b5533c', 0, 0.05, -0.12),
    hipRoof(0.94, 0.64, 0.2, '#3f4a5e', 0, 0.45, -0.12),
    ...[-0.34, -0.2, 0.2, 0.34].map((x) => box(0.08, 0.14, 0.02, '#ffe9a8', x, 0.2, 0.18)),
    box(0.26, 0.95, 0.26, '#c9644a', 0, 0.05, 0.2),
    box(0.1, 0.16, 0.02, '#3b2a20', 0, 0.05, 0.335),
    disc(0.09, 0.02, 14, '#fff8e0', 0, 0.82, 0.335),
    box(0.012, 0.07, 0.01, '#2c3547', 0, 0.82, 0.35),
    box(0.05, 0.012, 0.01, '#2c3547', 0.02, 0.814, 0.35),
    hipRoof(0.3, 0.3, 0.2, '#3f4a5e', 0, 1, 0.2),
    box(0.014, 0.16, 0.014, '#d9dde6', 0, 1.16, 0.2),
    box(0.13, 0.07, 0.012, '#4f8ff7', 0.072, 1.24, 0.2),
  ],

  // A lockfile: a steel vault with a round door, and a gold padlock on top.
  vault: () => [
    box(0.96, 0.06, 0.96, '#3a4458'),
    box(0.9, 0.52, 0.9, '#56627a', 0, 0.06),
    box(0.96, 0.06, 0.96, '#3a4458', 0, 0.58),
    disc(0.25, 0.06, 18, '#c9d2e3', 0, 0.32, 0.47),
    box(0.36, 0.035, 0.03, '#f5c542', 0, 0.3025, 0.505),
    box(0.035, 0.36, 0.03, '#f5c542', 0, 0.14, 0.505),
    disc(0.06, 0.1, 10, '#f5c542', 0, 0.32, 0.5),
    box(0.34, 0.24, 0.14, '#f5c542', 0, 0.64),
    box(0.04, 0.08, 0.02, '#2c3547', 0, 0.71, 0.075),
    part(new TorusGeometry(0.1, 0.028, 6, 12, Math.PI), '#d9dde6', 0, 0.88),
  ],

  // A Dockerfile: shipping containers on a quay, and a strip of water in front. The Docker whale swims there (see whaleShape.ts), and the crane loads it.
  dock: () => {
    const container = (hex: string, x: number, level: number, z: number) => box(0.3, 0.15, 0.17, hex, x, 0.08 + level * 0.15, z)
    const steel = '#f5b301'
    return [
      box(1, 0.08, 0.56, '#3a4458', 0, 0, -0.22),
      box(0.98, 0.03, 0.42, WATER, 0, 0, 0.26),
      // The low wall around the water.
      box(1, 0.06, 0.03, '#56627a', 0, 0, 0.485),
      ...[-0.485, 0.485].map((x) => box(0.03, 0.055, 0.42, '#56627a', x, 0, 0.265)),
      container('#a78bfa', -0.32, 0, -0.38),
      container('#eab308', 0, 0, -0.38),
      container('#ef4444', 0.32, 0, -0.38),
      container('#22c55e', -0.16, 1, -0.38),
      container('#a78bfa', 0.16, 1, -0.38),
      container('#f97316', -0.32, 0, -0.14),
      container('#22c55e', 0.32, 0, -0.14),
      // A harbor crane: four legs on the quay, two arms out over the water, and a container on its way down to the whale.
      ...[-0.46, 0.46].flatMap((x) => [
        ...[-0.26, 0.02].map((z) => box(0.045, 0.7, 0.045, steel, x, 0.02, z)),
        box(0.05, 0.05, 0.76, steel, x, 0.71, 0.06),
      ]),
      box(0.97, 0.07, 0.07, steel, 0, 0.7, 0.25),
      box(0.12, 0.05, 0.12, '#2f3b4c', 0.08, 0.66, 0.25),
      box(0.012, 0.1, 0.012, '#2f3b4c', 0.08, 0.57, 0.25),
      box(0.145, 0.099, 0.174, '#ef4444', 0.08, 0.475, 0.25),
    ]
  },

  // CI: a factory with a saw-tooth roof and two chimneys. Green crates come off the line: builds that passed.
  factory: () => [
    box(0.96, 0.34, 0.66, '#8a94a6', 0, 0, -0.14),
    ...[0, 1, 2].flatMap((bay) => [
      profile([[0, 0], [0.32, 0], [0, 0.17]], 0.66, '#4f5b70', -0.48 + bay * 0.32, 0.34, -0.14),
      box(0.014, 0.12, 0.58, '#9fe3ff', -0.487 + bay * 0.32, 0.36, -0.14),
    ]),
    column(0.055, 0.07, 0.48, 8, '#c9644a', 0.32, 0.34, -0.36),
    column(0.06, 0.06, 0.07, 8, '#f4f1e6', 0.32, 0.77, -0.36),
    column(0.055, 0.07, 0.36, 8, '#c9644a', 0.14, 0.34, -0.36),
    column(0.06, 0.06, 0.07, 8, '#f4f1e6', 0.14, 0.65, -0.36),
    box(0.2, 0.2, 0.02, '#2c3547', -0.25, 0, 0.195),
    box(0.7, 0.05, 0.14, '#2c3547', 0.12, 0.05, 0.36),
    ...[-0.12, 0.12, 0.36].map((x) => box(0.1, 0.1, 0.1, '#22c55e', x, 0.1, 0.36)),
  ],

  // Config: a control room. A low dark building with a big panel on the roof: three sliders, each set to a different level.
  control: () => [
    box(1, 0.05, 1, '#56627a'),
    box(0.84, 0.3, 0.7, '#2c3547', 0, 0.05, -0.04),
    box(0.6, 0.1, 0.02, '#7ad7ff', 0, 0.17, 0.31),
    box(0.9, 0.04, 0.76, '#3a4458', 0, 0.35, -0.04),
    box(0.84, 0.5, 0.08, '#141b27', 0, 0.39, -0.04),
    // The panel reads the same from the front and from behind.
    ...[0.005, -0.085].flatMap((z) =>
      [
        [-0.26, 0.3],
        [0, 0.1],
        [0.26, 0.21],
      ].flatMap(([x, level]) => [box(0.035, 0.4, 0.02, '#3a4458', x, 0.44, z), box(0.16, 0.08, 0.05, '#5eead4', x, 0.44 + level, z)]),
    ),
  ],

  // The entry point: a city gate, with a road through it and a green arrow pointing the way in.
  gate: () => [
    box(1, 0.04, 1, '#8d97a8'),
    box(0.4, 0.045, 0.99, '#2c3547'),
    box(0.28, 0.78, 0.42, '#e2b96a', -0.36, 0.04),
    box(0.28, 0.78, 0.42, '#e2b96a', 0.36, 0.04),
    box(1, 0.2, 0.46, '#ecc882', 0, 0.82),
    box(1.06, 0.06, 0.52, '#c79a48', 0, 1.02),
    box(0.12, 0.06, 0.12, '#22c55e', 0, 1.08),
    box(0.08, 0.05, 0.22, '#22c55e', 0, 0, 0.36),
    part(new ConeGeometry(0.13, 0.18, 3).rotateX(-Math.PI / 2).scale(1, 0.2, 1), '#22c55e', 0, 0.035, 0.18),
  ],
}

export function buildLandmarkShape(kind: LandmarkKind): BufferGeometry {
  return mergeGeometries(SHAPES[kind]())
}
