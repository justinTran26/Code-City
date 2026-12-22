import { DISTRICT_EDGE, LABEL_GAP, SLAB_THICKNESS, streetWidth, type CityLayout, type District } from './layout.ts'

/**
 * Works out where the streets are, so streetlights, lane markings and traffic
 * have somewhere to go.
 *
 * The layout leaves gaps between districts. Those gaps are the streets. Each
 * top-level district (and each district one level down) gets a loop running
 * around it, a little way out into the gap, with rounded corners so cars turn
 * smoothly. Cars drive clockwise around every loop, which means the two loops
 * sharing a street run in opposite directions: two-way traffic without any
 * extra work.
 *
 * Which cars drive where is decided in routes.ts: every trip is one file
 * importing another.
 */

export type StreetLoop = {
  x0: number // back-left corner
  z0: number
  x1: number // front-right corner
  z1: number
  y: number // road surface height
  level: number // 1 = avenue around a top-level district, 2 = side street
  gap: number // width of the street this loop runs along
  radius: number // how rounded the corners are. 0 = square corners
  fileCount: number // files in the folder this loop runs around
  district: number // the folder this loop runs around, as a position in CityLayout.districts
}

/** A short painted line down the middle of an avenue. */
export type LaneDash = { x: number; y: number; z: number; alongX: boolean }

export type Lamp = { x: number; y: number; z: number }

type Rect = { x0: number; z0: number; x1: number; z1: number }

/** The road around one lot: everything inside `outer` that is not inside `lot`. */
export type Road = { lot: Rect; outer: Rect; y: number }

const MIN_DISTRICT_SIDE = 6 // districts smaller than this get no loop of their own

function loopAround(district: District, offset: number, gap: number, radius = 0): StreetLoop {
  const shortSide = Math.min(district.width, district.depth) + offset * 2
  return {
    x0: district.x - district.width / 2 - offset,
    z0: district.z - district.depth / 2 - offset,
    x1: district.x + district.width / 2 + offset,
    z1: district.z + district.depth / 2 + offset,
    // The road is the top of the slab this district sits on.
    y: district.y - SLAB_THICKNESS / 2,
    level: district.level,
    gap,
    radius: Math.min(radius, shortSide / 2),
    fileCount: district.fileCount,
    district: district.index,
  }
}

function eligible(district: District): boolean {
  return (
    (district.level === 1 || district.level === 2) &&
    Math.min(district.width, district.depth) >= MIN_DISTRICT_SIDE
  )
}

/** Loops for cars: a quarter of the way across the street, so opposing traffic has its own lane. */
export function buildTrafficLoops(layout: Pick<CityLayout, 'districts' | 'avenue'>): StreetLoop[] {
  return layout.districts.filter(eligible).map((district) => {
    const gap = streetWidth(district.level - 1, layout.avenue)
    return loopAround(district, gap * 0.28, gap, gap * 0.5)
  })
}

/** How far a road reaches past the outermost lots of a folder, as a share of the free edge there. */
const EDGE_ROAD = 0.8

/**
 * The roads inside folders. The avenues need none: the whole lowest slab is
 * road. Further in, the ground is the slab of a folder, so without these a car
 * would drive over bare ground.
 *
 * Every lot (a file, or a folder inside the folder) brings its own half of the
 * street around it, up to the middle. Its neighbor brings the other half. So
 * together they are one road, and no two of them lie on top of each other.
 */
export function placeRoads({ districts, buildings, avenue }: Pick<CityLayout, 'districts' | 'buildings' | 'avenue'>): Road[] {
  const byPath = new Map(districts.map((district) => [district.path, district]))
  /** The nearest folder at or above a path. */
  const folderFor = (path: string): District | undefined => {
    for (let at = path; at !== ''; at = at.slice(0, Math.max(at.lastIndexOf('/'), 0))) {
      const found = byPath.get(at)
      if (found) return found
    }
    return byPath.get('')
  }
  const roads: Road[] = []
  const add = (ground: District | undefined, x: number, z: number, width: number, depth: number) => {
    if (!ground || ground.level === 0) return
    const half = streetWidth(ground.level, avenue) / 2
    const lot = { x0: x - width / 2, z0: z - depth / 2, x1: x + width / 2, z1: z + depth / 2 }
    const edge = { x0: ground.x - ground.width / 2, z0: ground.z - ground.depth / 2, x1: ground.x + ground.width / 2, z1: ground.z + ground.depth / 2 }
    // Beside a neighbor the road ends in the middle of the street. At the edge of the folder there is none, so it takes most of the free ground.
    const reach = (free: number) => (free <= DISTRICT_EDGE + 0.05 ? free * EDGE_ROAD : half)
    // The folder's name is written along its front. The road stops above it.
    const label = ground.labelHeight > 0 ? ground.labelHeight + LABEL_GAP * 2 : 0
    const front = edge.z1 - lot.z1
    const outer = {
      x0: lot.x0 - reach(lot.x0 - edge.x0),
      z0: lot.z0 - reach(lot.z0 - edge.z0),
      x1: lot.x1 + reach(edge.x1 - lot.x1),
      z1: lot.z1 + (label > 0 && front <= label + 0.05 ? Math.min(half, LABEL_GAP + ground.labelHeight * 0.1) : reach(front)),
    }
    roads.push({ lot, outer, y: (ground.level + 1) * SLAB_THICKNESS })
  }
  for (const { path, level, x, z, width, depth } of districts) {
    if (level > 1) add(folderFor(path.slice(0, Math.max(path.lastIndexOf('/'), 0))), x, z, width, depth)
  }
  for (const { dir, x, z, lotWidth, lotDepth } of buildings) add(folderFor(dir), x, z, lotWidth, lotDepth)
  return roads
}

export function loopLength(loop: StreetLoop): number {
  // Four straight sides, each shortened by the corners, plus four quarter circles.
  const straight = 2 * (loop.x1 - loop.x0 + (loop.z1 - loop.z0)) - 8 * loop.radius
  return straight + 2 * Math.PI * loop.radius
}

export type LoopPoint = {
  x: number
  z: number
  /** Direction of travel, as a step of length 1. */
  dx: number
  dz: number
}

/**
 * The point a given distance along a loop, and the direction of travel there.
 * Seen from above the route is clockwise: along the back, down the right side,
 * along the front, up the left side. Corners are quarter circles.
 */
export function pointOnLoop(loop: StreetLoop, distance: number): LoopPoint {
  const r = loop.radius
  const arc = (Math.PI / 2) * r
  const length = loopLength(loop)
  let d = ((distance % length) + length) % length

  // Each side is a straight run followed by the corner at its end.
  // `from` is where the straight run starts, (dx, dz) the way it heads.
  const sides = [
    { fromX: loop.x0 + r, fromZ: loop.z0, dx: 1, dz: 0, run: loop.x1 - loop.x0 - 2 * r },
    { fromX: loop.x1, fromZ: loop.z0 + r, dx: 0, dz: 1, run: loop.z1 - loop.z0 - 2 * r },
    { fromX: loop.x1 - r, fromZ: loop.z1, dx: -1, dz: 0, run: loop.x1 - loop.x0 - 2 * r },
    { fromX: loop.x0, fromZ: loop.z1 - r, dx: 0, dz: -1, run: loop.z1 - loop.z0 - 2 * r },
  ]

  for (const side of sides) {
    if (d < side.run || arc === 0) {
      if (d < side.run) return { x: side.fromX + side.dx * d, z: side.fromZ + side.dz * d, dx: side.dx, dz: side.dz }
      d -= side.run
      continue
    }
    d -= side.run
    if (d < arc) {
      // Turning right: the next heading is the current one rotated a quarter turn clockwise.
      const nextDx = -side.dz
      const nextDz = side.dx
      const endX = side.fromX + side.dx * side.run
      const endZ = side.fromZ + side.dz * side.run
      const angle = d / r
      const sin = Math.sin(angle)
      const cos = Math.cos(angle)
      return {
        x: endX + r * (side.dx * sin + nextDx * (1 - cos)),
        z: endZ + r * (side.dz * sin + nextDz * (1 - cos)),
        dx: side.dx * cos + nextDx * sin,
        dz: side.dz * cos + nextDz * sin,
      }
    }
    d -= arc
  }
  // Only reached through rounding errors right at the end of the loop.
  return { x: sides[0].fromX, z: sides[0].fromZ, dx: 1, dz: 0 }
}

/**
 * Dashed lines down the middle of the avenues (the streets between top-level
 * districts). Dashes sit on a fixed grid, so where two districts share an
 * avenue their dashes land on the same spots and are only kept once.
 */
export function placeLaneDashes(layout: Pick<CityLayout, 'districts' | 'avenue'>, maxDashes = 6000): LaneDash[] {
  const gap = streetWidth(0, layout.avenue)
  const loops = layout.districts
    .filter((district) => district.level === 1 && eligible(district))
    .map((district) => loopAround(district, gap / 2, gap))
  const total = loops.reduce((sum, loop) => sum + loopLength(loop), 0)
  // Shared avenues are counted twice in `total`, so this stays safely under the limit.
  const period = Math.max(gap * 0.75, total / maxDashes)

  const dashes = new Map<string, LaneDash>()
  const add = (x: number, y: number, z: number, alongX: boolean) => {
    const key = `${Math.round(x * 100)},${Math.round(z * 100)},${alongX ? 1 : 0}`
    if (!dashes.has(key)) dashes.set(key, { x, y, z, alongX })
  }
  for (const loop of loops) {
    // Stop short of the corners so crossings stay clear.
    const inset = gap * 0.6
    for (let k = Math.ceil((loop.x0 + inset) / period); k * period <= loop.x1 - inset; k++) {
      add(k * period, loop.y, loop.z0, true)
      add(k * period, loop.y, loop.z1, true)
    }
    for (let k = Math.ceil((loop.z0 + inset) / period); k * period <= loop.z1 - inset; k++) {
      add(loop.x0, loop.y, k * period, false)
      add(loop.x1, loop.y, k * period, false)
    }
  }
  return [...dashes.values()].slice(0, maxDashes)
}

/**
 * Streetlights along the curb of every loop, spaced out so there are never
 * more than `maxLamps`. Also returns the spacing used, so the pools of light
 * can be sized to overlap into one soft band.
 */
export function placeLamps(
  layout: Pick<CityLayout, 'districts' | 'avenue'>,
  maxLamps = 5000,
): { lamps: Lamp[]; spacing: number } {
  const loops = layout.districts.filter(eligible).map((district) => {
    const gap = streetWidth(district.level - 1, layout.avenue)
    return loopAround(district, Math.min(0.4, gap * 0.15), gap)
  })
  const total = loops.reduce((sum, loop) => sum + loopLength(loop), 0)
  const spacing = Math.max(layout.avenue * 1.6, 4.5, total / maxLamps)

  const lamps: Lamp[] = []
  for (const loop of loops) {
    const length = loopLength(loop)
    const count = Math.floor(length / spacing)
    for (let i = 0; i < count; i++) {
      const { x, z } = pointOnLoop(loop, ((i + 0.5) / count) * length)
      lamps.push({ x, y: loop.y, z })
    }
  }
  return { lamps, spacing }
}
