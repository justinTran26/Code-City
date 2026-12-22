import { BoxGeometry, BufferAttribute, BufferGeometry, CylinderGeometry, ExtrudeGeometry, Shape } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { box, disc, part } from './shapeParts.ts'

/**
 * The Docker whale: a blue whale that carries containers on its back. It swims
 * in the water of the container dock, and the crane there loads it. Away from a
 * dock it has a small pool of its own.
 *
 * It lies along x with its head at +x, and is a little over one unit long. The
 * water comes up to WATER_LINE, so whatever is below that is out of sight.
 */

export const WATER_LINE = 0.08
export const WATER = '#0f4c81'

const BLUE = '#3d9bf7'
const DEEP_BLUE = '#2a7fd9'
const BELLY = '#e3f1ff'
const WHITE = '#ffffff'
const DARK = '#141821'
/** The flat top of its back, where the containers stand. */
const BACK = 0.44
/** Half as wide as the whale is at its widest. */
const HALF = 0.26

type Point = [x: number, y: number, z: number]
/** One slice through the body: its lowest and highest point seen from the side, half its width, and how far up the pale belly comes (0 to 1). */
type Slice = { low: [x: number, y: number]; high: [x: number, y: number]; half: number; belly: number }

const BODY: Slice[] = [
  { low: [0.6, 0.15], high: [0.61, 0.3], half: 0.15, belly: 0.5 },
  { low: [0.53, 0.02], high: [0.55, 0.39], half: 0.22, belly: 0.53 },
  { low: [0.41, 0], high: [0.41, BACK], half: HALF, belly: 0.46 },
  { low: [-0.22, 0], high: [-0.26, BACK], half: HALF, belly: 0.4 },
  { low: [-0.42, 0.06], high: [-0.41, 0.45], half: 0.19, belly: 0.3 },
  { low: [-0.57, 0.22], high: [-0.5, 0.49], half: 0.11, belly: 0 },
  { low: [-0.68, 0.46], high: [-0.58, 0.58], half: 0.06, belly: 0 },
]

/** The corners of a slice, up one side: under the belly, the side of the belly, the edge of the belly, the side, the back. */
function cornersOf({ low, high, half, belly }: Slice, side: 1 | -1): Point[] {
  const at = (up: number, out: number): Point => [low[0] + (high[0] - low[0]) * up, low[1] + (high[1] - low[1]) * up, side * half * out]
  return [at(0, 0.7), at(belly * 0.4, 1), at(belly, 1), at(0.86, 1), at(1, 0.8)]
}

/** The skin between the slices: one closed surface, so that no two faces are ever in the same place. */
function body(): BufferGeometry[] {
  const skin = { pale: [] as number[], blue: [] as number[] }
  const quad = (color: keyof typeof skin, a: Point, b: Point, c: Point, d: Point) => skin[color].push(...a, ...b, ...c, ...a, ...c, ...d)
  const near = BODY.map((slice) => cornersOf(slice, 1))
  const far = BODY.map((slice) => cornersOf(slice, -1))
  const top = near[0].length - 1
  for (let i = 0; i < BODY.length - 1; i++) {
    for (let k = 0; k < top; k++) {
      const color = k < 2 ? 'pale' : 'blue'
      quad(color, near[i][k], near[i][k + 1], near[i + 1][k + 1], near[i + 1][k])
      quad(color, far[i][k], far[i + 1][k], far[i + 1][k + 1], far[i][k + 1])
    }
    quad('blue', near[i][top], far[i][top], far[i + 1][top], near[i + 1][top])
    quad('pale', near[i][0], near[i + 1][0], far[i + 1][0], far[i][0])
  }
  // The face, and the end of the tail (the fin covers that).
  const [first, last] = [0, BODY.length - 1]
  for (let k = 0; k < top; k++) {
    quad(k < 2 ? 'pale' : 'blue', near[first][k], far[first][k], far[first][k + 1], near[first][k + 1])
    quad('blue', near[last][k], near[last][k + 1], far[last][k + 1], far[last][k])
  }
  return [surface(skin.pale, BELLY), surface(skin.blue, BLUE)]
}

function surface(corners: number[], hex: string): BufferGeometry {
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(corners), 3))
  geometry.computeVertexNormals()
  return part(geometry, hex)
}

/** One half of the tail fin: `side` is 1 or -1. The tips point up and out. */
function fluke(side: 1 | -1): BufferGeometry {
  const shape = new Shape()
  // Seen from above, with the root at 0 and the tail behind it.
  const outline: [back: number, out: number][] = [[-0.06, 0], [-0.03, 0.12], [0.1, 0.32], [0.24, 0.4], [0.21, 0.2], [0.12, 0]]
  outline.forEach(([back, out], index) => (index === 0 ? shape.moveTo(-back, side * out) : shape.lineTo(-back, side * out)))
  shape.closePath()
  const leaf = new ExtrudeGeometry(shape, { depth: 0.06, bevelEnabled: false }).translate(0, 0, -0.03)
  // Lay it flat, lift the tip, then point it back and up, the way the tail goes.
  leaf.rotateX(Math.PI / 2).rotateX(-side * 0.4).rotateZ(-0.55)
  return part(leaf, DEEP_BLUE, -0.62, 0.55, 0)
}

const container = (hex: string, x: number, y: number) => box(0.25, 0.17, 0.3, hex, x, y)

export function buildWhale(): BufferGeometry[] {
  return [
    ...body(),
    fluke(1),
    fluke(-1),
    ...[1, -1].flatMap((side) => [
      // An eye on each side.
      disc(0.055, 0.03, 12, WHITE, 0.33, 0.3, side * HALF),
      disc(0.034, 0.03, 10, DARK, 0.34, 0.298, side * (HALF + 0.012)),
      // A flipper on each side, close to the body.
      part(new BoxGeometry(0.2, 0.05, 0.12).rotateY(side * -0.35).rotateX(side * 0.5), DEEP_BLUE, 0.1, 0.13, side * (HALF + 0.03)),
    ]),
    container('#f97316', -0.13, BACK - 0.01),
    container('#22c55e', 0.14, BACK - 0.01),
    container('#fbbf24', -0.13, BACK + 0.17),
  ]
}

/** The pool a whale swims in when it is not at a dock. */
export function buildPool(): BufferGeometry {
  const round = (radius: number, height: number, hex: string) => part(new CylinderGeometry(radius, radius, height, 14).scale(1, 1, 0.62), hex, 0, height / 2)
  return mergeGeometries([round(0.84, 0.05, '#cbd5e6'), round(0.74, WATER_LINE, WATER)])
}
