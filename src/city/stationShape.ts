import { CylinderGeometry, type BufferGeometry } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { railSizes, type Station } from './rail.ts'
import { box, disc, part } from './shapeParts.ts'

/**
 * The hall of a train station: walls with lit windows, an arched roof with a
 * clock, and a doorway for every track. It stands over the street on four legs.
 *
 * The walls are solid and the hall is longer than a train. So a train that
 * arrives rolls into the hall until all of it is inside, and nobody ever sees
 * one appear or vanish.
 */

const WALL = '#e3e9f5'
const TRIM = '#8b97b4'
const ROOF = '#6b7a9c'
const FLOOR = '#49546f'
const LIGHT = '#ffd166'
const DARK = '#0c1220'

/** An arch along x: the upper half of a tube, `depth` wide and `height` high. */
function arch(length: number, depth: number, height: number, hex: string, x: number, y: number, z: number): BufferGeometry {
  // Half of an upright tube, laid down along x with its round side up. Nobody sees its flat side, so it stays open.
  const tube = new CylinderGeometry(1, 1, length, 12, 1, false, 0, Math.PI)
  return part(tube.rotateZ(Math.PI / 2).scale(1, height, depth / 2), hex, x, y, z)
}

export function buildStation(station: Station, avenue: number): BufferGeometry {
  const { width: w, level } = railSizes(avenue)
  const { x0, x1, z0, z1, floor, eaves, roof, doors } = station
  const x = (x0 + x1) / 2
  const z = (z0 + z1) / 2
  const long = x1 - x0
  const deep = z1 - z0
  const parts: BufferGeometry[] = [
    box(long + 0.24 * w, 0.18 * w, deep + 0.24 * w, FLOOR, x, floor - 0.18 * w, z),
    box(long, eaves - floor, deep, WALL, x, floor, z),
    box(long + 0.16 * w, 0.12 * w, deep + 0.16 * w, TRIM, x, eaves, z),
    arch(long, deep, roof - eaves - 0.12 * w, ROOF, x, eaves + 0.12 * w, z),
    // Pale ribs over the roof, at both ends and between.
    ...[-0.5, -1 / 6, 1 / 6, 0.5].map((share) => arch(0.2 * w, deep + 0.1 * w, roof - eaves - 0.07 * w, WALL, x + share * (long - 0.1 * w), eaves + 0.12 * w, z)),
  ]
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(box(0.26 * w, floor - 0.1 * w, 0.26 * w, TRIM, x + sx * (long / 2 - 0.3 * w), 0, z + sz * (deep / 2 - 0.2 * w)))

  // Every storey is as high as the way from one track to the next: a row of lit windows on both long sides, and a ledge under it.
  const windows = 5
  const step = long / windows
  const lowest = Math.min(...doors.map(({ y }) => y))
  const storeys = Math.round((eaves - floor) / level)
  for (let storey = 0; storey < storeys; storey++) {
    const y = lowest + storey * level
    for (let i = 0; i < windows; i++) parts.push(box(step * 0.62, 0.55 * w, deep + 0.06 * w, LIGHT, x0 + (i + 0.5) * step, y + 0.35 * w, z))
    if (storey > 0) parts.push(box(long + 0.08 * w, 0.08 * w, deep + 0.1 * w, TRIM, x, y - 0.02 * w, z))
  }

  // A gable across the roof, with a clock at the front and one at the back.
  const middle = eaves + 0.62 * w
  parts.push(box(1.2 * w, 1.2 * w, deep + 0.14 * w, WALL, x, middle - 0.6 * w, z))
  for (const side of [1, -1]) {
    const face = z + side * (deep / 2 + 0.02 * w)
    parts.push(disc(0.46 * w, 0.08 * w, 16, TRIM, x, middle, face + side * 0.07 * w))
    parts.push(disc(0.38 * w, 0.08 * w, 16, '#ffffff', x, middle, face + side * 0.1 * w))
    parts.push(box(0.07 * w, 0.3 * w, 0.04 * w, DARK, x, middle, face + side * 0.15 * w))
    parts.push(box(0.24 * w, 0.07 * w, 0.04 * w, DARK, x + side * 0.1 * w, middle - 0.035 * w, face + side * 0.152 * w))
  }

  // A doorway for each track: a dark opening in a frame, with a lamp over it.
  for (const { side, z: at, y } of doors) {
    const wall = side === 1 ? x1 : x0
    parts.push(box(0.08 * w, 1.05 * w, 1.04 * w, DARK, wall, y - 0.02 * w, at))
    for (const edge of [-1, 1]) parts.push(box(0.36 * w, 1.42 * w, 0.12 * w, TRIM, wall, y - 0.3 * w, at + edge * 0.58 * w))
    parts.push(box(0.4 * w, 0.14 * w, 1.3 * w, TRIM, wall, y + 1.03 * w, at))
    parts.push(box(0.44 * w, 0.07 * w, 0.8 * w, LIGHT, wall, y + 0.97 * w, at))
  }
  const hall = mergeGeometries(parts)
  parts.forEach((each) => each.dispose())
  return hall
}
