import type { BufferGeometry } from 'three'
import { describe, expect, it } from 'vitest'
import { buildPictureSign } from '../src/city/pictureSigns.ts'
import { buildCone, buildDottedHouse, buildFlame, buildPad } from '../src/city/eggShapes.ts'
import { buildKong } from '../src/city/kongShape.ts'
import { LANDMARK_KINDS } from '../src/city/landmarks.ts'
import { buildLandmarkShape } from '../src/city/landmarkShapes.ts'
import { MASCOT_KINDS } from '../src/city/mascots.ts'
import { buildMascotShape } from '../src/city/mascotShapes.ts'
import { buildSignShape } from '../src/city/textSigns.ts'
import { buildPool } from '../src/city/whaleShape.ts'
import { buildVenueShape, FULL_VENUES } from '../src/city/venueShapes.ts'

/**
 * Two faces of different colors in the same place flash through each other
 * whenever the camera moves. This looks for them in every shape in the city.
 */

type Point = [x: number, y: number]
type Face = { corners: number[][]; normal: number[]; offset: number; color: string }

const LEAST_GAP = 0.002 // in the shape's own units. It is about one unit wide
const LEAST_AREA = 0.0005

function facesOf(shape: BufferGeometry): Face[] {
  const position = shape.getAttribute('position')
  const color = shape.getAttribute('color')
  const faces: Face[] = []
  for (let i = 0; i < position.count; i += 3) {
    const corners = [0, 1, 2].map((k) => [position.getX(i + k), position.getY(i + k), position.getZ(i + k)])
    const [u, v] = [1, 2].map((k) => corners[k].map((value, axis) => value - corners[0][axis]))
    const cross = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
    const length = Math.hypot(...cross)
    if (length < 1e-9) continue
    const normal = cross.map((value) => value / length)
    faces.push({ corners, normal, offset: dot(normal, corners[0]), color: [color.getX(i), color.getY(i), color.getZ(i)].map((value) => value.toFixed(3)).join() })
  }
  return faces
}

const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const side = (a: Point, b: Point, p: Point) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])

/** The area two faces share, seen along their common direction. */
function sharedArea(a: Face, b: Face): number {
  const [across, up] = [0, 1, 2].sort((p, q) => Math.abs(a.normal[p]) - Math.abs(a.normal[q]))
  const flat = (face: Face) => {
    const points = face.corners.map((corner): Point => [corner[across], corner[up]])
    return side(points[0], points[1], points[2]) < 0 ? points.reverse() : points
  }
  let shared = flat(a)
  const cutter = flat(b)
  for (let edge = 0; edge < 3; edge++) {
    const [from, to] = [cutter[edge], cutter[(edge + 1) % 3]]
    shared = shared.flatMap((point, i) => {
      const next = shared[(i + 1) % shared.length]
      const [here, there] = [side(from, to, point), side(from, to, next)]
      const kept: Point[] = here >= 0 ? [point] : []
      if (here * there < 0) kept.push([0, 1].map((axis) => point[axis] + ((next[axis] - point[axis]) * here) / (here - there)) as Point)
      return kept
    })
  }
  return Math.abs(shared.reduce((sum, point, i) => sum + point[0] * shared[(i + 1) % shared.length][1] - point[1] * shared[(i + 1) % shared.length][0], 0) / 2)
}

/** Descriptions of the faces that would flash. */
function clashes(shape: BufferGeometry): string[] {
  // Nobody sees a shape from underneath.
  const faces = facesOf(shape).filter((face) => face.normal[1] > -0.99)
  const totals = new Map<string, number>()
  faces.forEach((a, i) => {
    for (const b of faces.slice(i + 1)) {
      if (a.color === b.color || Math.abs(a.offset - b.offset) >= LEAST_GAP || dot(a.normal, b.normal) < 0.9999) continue
      const key = `facing ${a.normal.map((value) => value.toFixed(1)).join(' ')} at ${a.offset.toFixed(3)}`
      totals.set(key, (totals.get(key) ?? 0) + sharedArea(a, b))
    }
  })
  return [...totals].filter(([, area]) => area > LEAST_AREA).map(([key]) => key)
}

describe('no two faces of a shape are in the same place', () => {
  it.each(LANDMARK_KINDS)('landmark: %s', (kind) => {
    expect(clashes(buildLandmarkShape(kind))).toEqual([])
  })

  it.each(MASCOT_KINDS)('mascot: %s', (kind) => {
    expect(clashes(buildMascotShape(kind))).toEqual([])
  })

  it.each(FULL_VENUES)('venue: %s', (kind) => {
    for (const piece of ['front', 'figure'] as const) expect(clashes(buildVenueShape(kind, piece))).toEqual([])
  })

  it.each([
    ['dotted house', buildDottedHouse()],
    ['traffic cone', buildCone()],
    ['rocket pad', buildPad()],
    ['rocket flame', buildFlame()],
    ['whale pool', buildPool()],
    ['sign with words', buildSignShape()],
    ['King Kong', buildKong()],
    ['pictureSign', buildPictureSign()],
  ])('%s', (_, shape) => {
    expect(clashes(shape)).toEqual([])
  })
})
