import { BoxGeometry, Vector3, type BufferGeometry } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { DOTTED_HOUSE } from './dottedHouse.ts'
import { box, column, part } from './shapeParts.ts'

/**
 * The shapes of the easter eggs that are more than a mascot: the dotted house
 * of a .gitignore, the cones at the roadworks, and the pad and the flame of a
 * rocket. Built like every other prop: a few colored parts,
 * standing on y = 0, facing the front of the city (+z). King Kong is not built
 * from parts: see kongShape.ts.
 */

type Corner = [x: number, y: number, z: number]

const LINE = '#dfe7f7'
const LINE_THICK = 0.026
const DASH = 0.085
const DASH_AND_GAP = 0.155

/** A dashed line. It starts and ends with a dash, so that corners are always there. */
function dashes(from: Corner, to: Corner): BufferGeometry[] {
  const start = new Vector3(...from)
  const way = new Vector3(...to).sub(start)
  const steps = Math.max(1, Math.round((way.length() - DASH) / DASH_AND_GAP))
  const direction = way.clone().normalize()
  // From the middle of the first dash to the middle of the last one.
  const reach = way.length() - DASH
  return Array.from({ length: steps + 1 }, (_, index) => {
    const middle = start.clone().addScaledVector(direction, DASH / 2 + (reach * index) / steps)
    const dash = new BoxGeometry(LINE_THICK, LINE_THICK, DASH)
    // A box lies along z. Turn it to point along the line.
    dash.rotateX(-Math.asin(direction.y))
    dash.rotateY(Math.atan2(direction.x, direction.z))
    return part(dash, LINE, middle.x, middle.y, middle.z)
  })
}

/** A small house of which only the edges are there. Its front leaves room for a sign. */
export function buildDottedHouse(): BufferGeometry {
  const side = 0.42
  const front = 0.3
  const back = -0.46
  const eaves = 0.52
  const floor = LINE_THICK / 2
  const ridge = DOTTED_HOUSE.tall - LINE_THICK / 2
  const lines: [Corner, Corner][] = [front, back].flatMap((z): [Corner, Corner][] => [
    [[-side, floor, z], [side, floor, z]],
    [[-side, floor, z], [-side, eaves, z]],
    [[side, floor, z], [side, eaves, z]],
    [[-side, eaves, z], [side, eaves, z]],
    [[-side, eaves, z], [0, ridge, z]],
    [[side, eaves, z], [0, ridge, z]],
  ])
  for (const [x, y] of [[-side, floor], [side, floor], [-side, eaves], [side, eaves], [0, ridge]]) lines.push([[x, y, back], [x, y, front]])
  // The door.
  lines.push([[-0.24, floor, front], [-0.24, 0.34, front]], [[-0.04, floor, front], [-0.04, 0.34, front]], [[-0.24, 0.34, front], [-0.04, 0.34, front]])
  return mergeGeometries(lines.flatMap(([from, to]) => dashes(from, to)))
}

/** A traffic cone, one unit tall. */
export function buildCone(): BufferGeometry {
  return mergeGeometries([
    box(0.76, 0.08, 0.76, '#e85d04', 0, 0),
    column(0.07, 0.29, 0.92, 12, '#ff7a1a', 0, 0.08),
    column(0.165, 0.215, 0.16, 12, '#ffffff', 0, 0.44),
    column(0.105, 0.14, 0.12, 12, '#ffffff', 0, 0.74),
  ])
}

/** The gray disc a rocket stands on. It stays on the roof when the rocket flies. */
export function buildPad(): BufferGeometry {
  return mergeGeometries([column(0.34, 0.4, 0.07, 8, '#4a5568', 0, 0), column(0.2, 0.2, 0.02, 8, '#f5b301', 0, 0.065)])
}

/** The flame under a rocket. It hangs down from y = 0, one unit long. */
export function buildFlame(): BufferGeometry {
  return mergeGeometries([column(0.15, 0, 1, 8, '#ff8a1f', 0, -1), column(0.155, 0.075, 0.5, 8, '#ffd45e', 0, -0.51)])
}
