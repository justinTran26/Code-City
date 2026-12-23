import type { Trip } from '../imports/graph.ts'
import { DISTRICT_EDGE, streetWidth, type Building, type CityLayout } from './layout.ts'
import type { Route } from './routes.ts'

/**
 * The train lines between projects.
 *
 * One line is one sentence: "web imports ui". It is a raised track from the
 * station of the project that imports to the station of the project it
 * imports, and trains only ever run that way. It starts and ends inside the
 * halls of its stations, so that no train appears or vanishes in the open. Two projects that import each
 * other get two lines.
 *
 * The track follows the streets, above the cars, so it never cuts through a
 * building when there is a way round. Lines that would meet are put at
 * different heights and side by side, so each can be followed by eye.
 */

/** The most lines drawn at once. A big repo can have hundreds: the busiest are shown. */
export const MAX_LINES = 8
/** The most trains on one line at once. */
export const MAX_TRAINS = 6

/** A project, or a top-level folder that is in no project: somewhere a line can start or end. */
export type Stop = {
  key: string
  name: string
  x: number // where its station stands: in the street, at the middle of its front edge
  z: number
}

export type RailLine = {
  key: string
  from: Stop
  to: Stop
  /** The imports this line stands for. Its trains carry them in turn. */
  trips: Trip[]
}

/** A line with its track. */
export type Track = RailLine & {
  slot: number // which lane and height it runs at. 0 is the lowest
  aside: number // how far it is moved from the middle of its streets, along x and z alike
  y: number // height of the top of the track
  route: Route
}

export type RailPlan = {
  tracks: Track[]
  /** How many lines there are in all. More than `tracks.length` when only the busiest are shown. */
  total: number
}

type RailLayout = Pick<CityLayout, 'buildings' | 'districts' | 'sectors' | 'avenue'>
type Point = { x: number; z: number }
type Rect = { x0: number; z0: number; x1: number; z1: number }

/** Sizes of the track and trains, which grow with the width of the avenues. */
export function railSizes(avenue: number) {
  const width = Math.min(Math.max(avenue * 0.3, 0.7), 2.4)
  return {
    width, // of the track
    lane: width * 1.2, // from the middle of one track to the next one beside it
    base: Math.max(avenue * 0.45, 1.9), // height of the lowest track above the road
    level: width * 1.45, // from one track to the next one above
  }
}

/** The project a building belongs to, or its top-level folder when it is in no project. */
export function stopOf(layout: RailLayout, building: Building): Stop {
  const sector = building.sector === null ? null : layout.sectors[building.sector]
  const district =
    sector !== null
      ? layout.districts[sector.district]
      : layout.districts.find((each) => each.level === 1 && (building.path.startsWith(`${each.path}/`) || building.dir === each.path))
  if (district) {
    const street = streetWidth(district.level - 1, layout.avenue)
    return { key: district.path || '.', name: sector?.name ?? district.name, x: district.x, z: district.z + district.depth / 2 + street / 2 }
  }
  // Files at the very top of the repo stand together in one block, which has no edge and no name of its own.
  let x0 = Infinity
  let x1 = -Infinity
  let z1 = -Infinity
  for (const each of layout.buildings) {
    if (each.dir !== building.dir || each.sector !== null) continue
    x0 = Math.min(x0, each.x - each.lotWidth / 2)
    x1 = Math.max(x1, each.x + each.lotWidth / 2)
    z1 = Math.max(z1, each.z + each.lotDepth / 2)
  }
  return { key: '.', name: 'top level', x: (x0 + x1) / 2, z: z1 + layout.avenue / 2 }
}

/** Sorts trips into lines, busiest first. Trips inside one project belong to no line. */
export function findLines(layout: RailLayout, trips: readonly Trip[]): RailLine[] {
  const stops = new Map<string, Stop>()
  const stopFor = (index: number): Stop => {
    const building = layout.buildings[index]
    const group = building.sector !== null ? `sector ${building.sector}` : `folder ${building.path.includes('/') ? building.path.split('/')[0] : ''}`
    let stop = stops.get(group)
    if (!stop) stops.set(group, (stop = stopOf(layout, building)))
    return stop
  }
  const lines = new Map<string, RailLine>()
  for (const trip of trips) {
    if (trip.vehicle !== 'train') continue
    const from = stopFor(trip.from)
    const to = stopFor(trip.to)
    const key = `${from.key} > ${to.key}`
    const line = lines.get(key)
    if (line) line.trips.push(trip)
    else lines.set(key, { key, from, to, trips: [trip] })
  }
  return [...lines.values()].sort((a, b) => b.trips.length - a.trips.length || (a.key < b.key ? -1 : 1))
}

/** Sorted, with values that are all but equal kept once. */
function gridLines(values: number[]): number[] {
  return values.sort((a, b) => a - b).filter((value, index, all) => index === 0 || value - all[index - 1] > 0.02)
}

/** The position of the first entry above `value`. */
function firstAbove(values: number[], value: number): number {
  let low = 0
  let high = values.length
  while (low < high) {
    const middle = (low + high) >> 1
    if (values[middle] > value) high = middle
    else low = middle + 1
  }
  return low
}

/** What running a track through a building costs, next to running it down a street. Only done when there is no other way. */
const THROUGH_BUILDING = 40
/** What crossing a project or a top-level folder costs, even where nothing stands in the way. Going round looks right. */
const ACROSS_BLOCK = 4

/**
 * Finds the way for a track: along the middle of the streets, with as few
 * bends as possible. The streets make a grid of lines, and the search walks
 * from crossing to crossing.
 */
export function createTrackFinder(layout: RailLayout): (from: Stop, to: Stop) => Point[] {
  const { width, base } = railSizes(layout.avenue)
  const xs: number[] = []
  const zs: number[] = []
  const sectorDistricts = new Set(layout.sectors.map((sector) => sector.district))
  for (const district of layout.districts) {
    if (district.level !== 1 && !sectorDistricts.has(district.index)) continue
    const out = streetWidth(Math.max(district.level - 1, 0), layout.avenue) / 2
    xs.push(district.x - district.width / 2 - out, district.x, district.x + district.width / 2 + out)
    zs.push(district.z - district.depth / 2 - out, district.z + district.depth / 2 + out)
  }
  const cache = new Map<string, Point[]>()

  // A stop can stand off the grid (the block of files at the top of the repo), so the grid is made once those are known.
  const top = layout.buildings.find((building) => building.sector === null && !building.path.includes('/'))
  if (top) {
    const stop = stopOf(layout, top)
    xs.push(stop.x)
    zs.push(stop.z)
  }
  const gridX = gridLines(xs)
  const gridZ = gridLines(zs)
  const columns = gridX.length
  const rows = gridZ.length

  // What each step of the grid costs, for every unit of its length.
  const priceX = new Uint8Array(columns * rows).fill(1) // the step from a crossing to the next one along x
  const priceZ = new Uint8Array(columns * rows).fill(1)
  /** Marks every step that touches a rectangle, unless it is already marked with something worse. */
  const mark = (x0: number, x1: number, z0: number, z1: number, price: number) => {
    const c0 = firstAbove(gridX, x0)
    const c1 = firstAbove(gridX, x1)
    const r0 = firstAbove(gridZ, z0)
    const r1 = firstAbove(gridZ, z1)
    for (let r = r0; r < r1; r++) for (let c = Math.max(c0 - 1, 0); c < c1; c++) priceX[r * columns + c] = Math.max(priceX[r * columns + c], price)
    for (let c = c0; c < c1; c++) for (let r = Math.max(r0 - 1, 0); r < r1; r++) priceZ[r * columns + c] = Math.max(priceZ[r * columns + c], price)
  }
  for (const district of layout.districts) {
    if (district.level !== 1 && !sectorDistricts.has(district.index)) continue
    // A folder that holds projects ("packages") has their streets inside it, and those are fine to follow.
    if (layout.sectors.some((sector) => sector.district !== district.index && layout.districts[sector.district].path.startsWith(`${district.path}/`))) continue
    const halfWidth = district.width / 2 - 0.05
    const halfDepth = district.depth / 2 - 0.05
    mark(district.x - halfWidth, district.x + halfWidth, district.z - halfDepth, district.z + halfDepth, ACROSS_BLOCK)
  }
  const margin = width / 2 + 0.1
  for (const building of layout.buildings) {
    if (building.height < base * 0.5) continue
    const halfWidth = building.width / 2 + margin
    const halfDepth = building.depth / 2 + margin
    mark(building.x - halfWidth, building.x + halfWidth, building.z - halfDepth, building.z + halfDepth, THROUGH_BUILDING)
  }

  const nearest = (values: number[], value: number): number => {
    const above = firstAbove(values, value)
    if (above === 0) return 0
    if (above === values.length) return above - 1
    return values[above] - value < value - values[above - 1] ? above : above - 1
  }
  const bend = layout.avenue * 4
  const straight = STRAIGHT * width

  // Each crossing counts twice: once arrived at along x, once along z, so bends can be charged for.
  // A repo with a thousand projects has a million of them, so every search uses the same lists and cleans up after itself.
  const cost = new Float64Array(columns * rows * 2).fill(Infinity)
  const cameBy = new Int32Array(columns * rows * 2).fill(-1)
  const settled = new Uint8Array(columns * rows * 2)
  const touched: number[] = []

  return (from, to) => {
    const key = `${from.key} > ${to.key}`
    const known = cache.get(key)
    if (known) return known

    const startRow = nearest(gridZ, from.z)
    const goalRow = nearest(gridZ, to.z)
    const start = startRow * columns + nearest(gridX, from.x)
    const goal = goalRow * columns + nearest(gridX, to.x)
    const goalX = gridX[goal % columns]
    const goalZ = gridZ[goalRow]
    /**
     * The crossings still to try, most promising first. `total` is the cost so far plus the least that the
     * rest can cost: every step costs at least its length, so that is the straight way to the goal. This
     * keeps the search quick in a repo with a thousand projects.
     */
    const heap: { state: number; total: number }[] = []
    const before = (a: { total: number }, b: { total: number }) => a.total < b.total
    const push = (state: number) => {
      touched.push(state)
      const node = state >> 1
      const total = cost[state] + Math.abs(gridX[node % columns] - goalX) + Math.abs(gridZ[Math.floor(node / columns)] - goalZ)
      let at = heap.push({ state, total }) - 1
      while (at > 0) {
        const parent = (at - 1) >> 1
        if (!before(heap[at], heap[parent])) break
        ;[heap[at], heap[parent]] = [heap[parent], heap[at]]
        at = parent
      }
    }
    const pop = (): number => {
      const first = heap[0].state
      const last = heap.pop()!
      if (heap.length > 0) {
        heap[0] = last
        let at = 0
        for (;;) {
          let least = at
          for (const child of [at * 2 + 1, at * 2 + 2]) if (child < heap.length && before(heap[child], heap[least])) least = child
          if (least === at) break
          ;[heap[at], heap[least]] = [heap[least], heap[at]]
          at = least
        }
      }
      return first
    }

    cost[start * 2] = 0
    cost[start * 2 + 1] = 0
    push(start * 2)
    push(start * 2 + 1)
    let end = -1
    while (heap.length > 0) {
      const state = pop()
      if (settled[state]) continue
      settled[state] = 1
      const node = state >> 1
      const axis = state & 1
      if (node === goal) {
        end = state
        break
      }
      const c = node % columns
      const r = (node - c) / columns
      // A station's hall lies along x, so a track must not turn off right beside one.
      const beside = (r === startRow && Math.abs(gridX[c] - from.x) < straight) || (r === goalRow && Math.abs(gridX[c] - to.x) < straight)
      const step = (next: number, nextAxis: number, length: number, price: number, extra = 0) => {
        const total = cost[state] + length * price + (axis === nextAxis ? 0 : bend) + (nextAxis === 1 && beside ? bend * 6 : 0) + extra
        const target = next * 2 + nextAxis
        if (total < cost[target]) {
          cost[target] = total
          cameBy[target] = state
          // An entry already waiting for this crossing is left behind and skipped when it comes up.
          push(target)
        }
      }
      if (c + 1 < columns) step(node + 1, 0, gridX[c + 1] - gridX[c], priceX[node])
      if (c > 0) step(node - 1, 0, gridX[c] - gridX[c - 1], priceX[node - 1])
      // Arriving at the row of the goal from another row, right beside the station, is a turn there too.
      const into = (row: number) => (row === goalRow && Math.abs(gridX[c] - to.x) < straight ? bend * 6 : 0)
      if (r + 1 < rows) step(node + columns, 1, gridZ[r + 1] - gridZ[r], priceZ[node], into(r + 1))
      if (r > 0) step(node - columns, 1, gridZ[r] - gridZ[r - 1], priceZ[node - columns], into(r - 1))
    }

    const crossings: Point[] = []
    for (let state = end; state !== -1; state = cameBy[state]) {
      const node = state >> 1
      crossings.unshift({ x: gridX[node % columns], z: gridZ[Math.floor(node / columns)] })
    }
    for (const state of touched) {
      cost[state] = Infinity
      cameBy[state] = -1
      settled[state] = 0
    }
    touched.length = 0
    // Keep only the ends and the bends.
    const points = crossings.filter((point, index) => {
      const last = crossings[index - 1]
      const next = crossings[index + 1]
      if (!last || !next) return true
      return !((last.x === point.x && next.x === point.x) || (last.z === point.z && next.z === point.z))
    })
    cache.set(key, points)
    return points
  }
}

function pieces(points: readonly Point[], reach: number): Rect[] {
  return points.slice(1).map((point, index) => {
    const last = points[index]
    return {
      x0: Math.min(last.x, point.x) - reach,
      x1: Math.max(last.x, point.x) + reach,
      z0: Math.min(last.z, point.z) - reach,
      z1: Math.max(last.z, point.z) + reach,
    }
  })
}

function meet(a: Rect[], b: Rect[]): boolean {
  return a.some((one) => b.some((two) => one.x0 < two.x1 && one.x1 > two.x0 && one.z0 < two.z1 && one.z1 > two.z0))
}

const BEND_STEPS = 8

/** A path from corner to corner turned into one with rounded bends. */
export function roundedRoute(corners: readonly Point[], y: number, radius: number): Route {
  const points: number[] = []
  corners.forEach((corner, index) => {
    const last = corners[index - 1]
    const next = corners[index + 1]
    if (!last || !next) {
      points.push(corner.x, y, corner.z)
      return
    }
    const before = Math.hypot(corner.x - last.x, corner.z - last.z)
    const after = Math.hypot(next.x - corner.x, next.z - corner.z)
    const cut = Math.min(radius, before / 2, after / 2)
    const ax = corner.x + ((last.x - corner.x) / before) * cut
    const az = corner.z + ((last.z - corner.z) / before) * cut
    const bx = corner.x + ((next.x - corner.x) / after) * cut
    const bz = corner.z + ((next.z - corner.z) / after) * cut
    for (let step = 0; step <= BEND_STEPS; step++) {
      const t = step / BEND_STEPS
      const u = 1 - t
      points.push(u * u * ax + 2 * u * t * corner.x + t * t * bx, y, u * u * az + 2 * u * t * corner.z + t * t * bz)
    }
  })
  const count = points.length / 3
  const distances = new Float32Array(count)
  for (let i = 1; i < count; i++) {
    distances[i] = distances[i - 1] + Math.hypot(points[i * 3] - points[i * 3 - 3], points[i * 3 + 2] - points[i * 3 - 1])
  }
  return { points: Float32Array.from(points), distances, length: distances[count - 1] }
}

/** From this height on, a track takes the first free place, even where its station then touches a building. */
const MOST_SLOTS = 9

/** Would the hall of a station stand in a building, with a track at this height, so far aside? */
function isBuiltUp({ buildings, avenue }: RailLayout, stop: Stop, aside: number, y: number): boolean {
  const { width } = railSizes(avenue)
  return buildings.some(
    (each) =>
      each.baseY + each.height > y - 0.6 * width &&
      Math.abs(each.x - stop.x) < each.width / 2 + (HALL / 2) * width &&
      Math.abs(each.z - stop.z - aside) < each.depth / 2 + BESIDE * width,
  )
}

/** The same path, but longer at both ends: it goes on past the middle of the station, to the far end of the hall. */
function intoHalls(path: readonly Point[], further: number): Point[] {
  const beyond = (end: Point, before: Point): Point => {
    const length = Math.hypot(end.x - before.x, end.z - before.z)
    return { x: end.x + ((end.x - before.x) / length) * further, z: end.z + ((end.z - before.z) / length) * further }
  }
  return [beyond(path[0], path[1]), ...path.slice(1, -1), beyond(path[path.length - 1], path[path.length - 2])]
}

/** Lays the tracks for the busiest lines among `trips`. */
export function planRail(layout: RailLayout, trips: readonly Trip[], find: ReturnType<typeof createTrackFinder>): RailPlan {
  const lines = findLines(layout, trips)
  const { width, lane, base, level } = railSizes(layout.avenue)
  const road = layout.districts[0].y
  const laid: { slot: number; space: Rect[] }[] = []
  const tracks: Track[] = []
  for (const line of lines.slice(0, MAX_LINES)) {
    const way = find(line.from, line.to)
    if (way.length < 2) continue
    const path = intoHalls(way, INTO_HALL * width)
    const space = pieces(path, lane * 1.5)
    // The lowest slot that no line it meets has taken.
    const taken = new Set(laid.filter((other) => meet(other.space, space)).map((other) => other.slot))
    // Moving a whole path the same amount in x and z moves every stretch of it sideways by that amount.
    // The two ends lie along x inside their halls, so they only move across.
    const asideAt = (slot: number) => [0, 1, -1][slot % 3] * lane
    const heightAt = (slot: number) => road + base + slot * level
    let slot = 0
    while (taken.has(slot) || (slot < MOST_SLOTS && [line.from, line.to].some((stop) => isBuiltUp(layout, stop, asideAt(slot), heightAt(slot))))) slot++
    laid.push({ slot, space })
    const aside = asideAt(slot)
    const y = heightAt(slot)
    tracks.push({ ...line, slot, aside, y, route: roundedRoute(path.map(({ x, z }, index) => ({ x: index === 0 || index === path.length - 1 ? x : x + aside, z: z + aside })), y, Math.max(width * 2.2, DISTRICT_EDGE)) })
  }
  return { tracks, total: lines.length }
}

/** How many trains run on a line at once: more when it carries more imports, but never so many that they touch. */
export function trainsOn(line: Pick<Track, 'trips' | 'route'>, trainLength: number): number {
  const room = Math.floor(line.route.length / (trainLength * 2.5))
  return Math.max(1, Math.min(line.trips.length, MAX_TRAINS, Math.round(Math.sqrt(line.trips.length)), room))
}

/**
 * What train number `train` of `count` is doing at a moment: which of the
 * line's imports it carries, and how long ago it set out. It depends on
 * nothing but the time, so trains stay evenly spaced for ever.
 */
export function trainAt(time: number, train: number, count: number, tripCount: number, seconds: number, rest: number): { trip: number; since: number } {
  const period = seconds + rest
  const at = Math.max(time, 0) + ((train + 0.5) * period) / count
  const round = Math.floor(at / period)
  return { trip: (round * count + train) % tripCount, since: at - round * period }
}

/**
 * The same, for tracks whose trains began to run at `began`. The line is empty
 * at first: train 0 sets out at that moment and the others follow, each at its
 * turn, so that no train is ever suddenly there halfway. `since` is -1 for a
 * train that waits for its first trip.
 */
export function trainNow(time: number, began: number, train: number, count: number, tripCount: number, seconds: number, rest: number): { trip: number; since: number } {
  if (began === -Infinity) return trainAt(time, train, count, tripCount, seconds, rest)
  const running = time - began
  if (running < 0) return { trip: 0, since: -1 }
  const period = seconds + rest
  const now = trainAt(running + period - (0.5 * period) / count, train, count, tripCount, seconds, rest)
  return now.since > running + 1e-3 ? { trip: now.trip, since: -1 } : now
}

/** Seconds a trip along a track of this length takes. */
export function trainSeconds(length: number, avenue: number): number {
  return Math.max(length / (5 + avenue * 1.6), 4)
}

/** Carriages in a train. */
export const CARRIAGES = 3
/** Seconds between a train's arrival and its next trip. */
export const TRAIN_REST = 2.5

/** Sizes of a train that runs on tracks this wide. */
export function trainSizes(avenue: number) {
  const { width } = railSizes(avenue)
  const carriage = width * 1.9
  const gap = width * 0.18
  return { carriage, gap, wide: width * 0.72, tall: width * 0.7, length: CARRIAGES * (carriage + gap) - gap }
}

/** How long a station's hall is, and how far a track runs into it past the middle, both in track widths. A whole train fits inside. */
const HALL = 7
const INTO_HALL = 3.3
/** So much of a track is out of sight at each end, in track widths. */
export const INSIDE = INTO_HALL + HALL / 2
/** A track goes straight for this many widths before it reaches the middle of a station, so that it never bends inside the hall. */
const STRAIGHT = 6
/** The walls of a hall keep this far from the middle of its outer tracks, and rise this high above its highest one, in track widths. */
const BESIDE = 0.95
const ABOVE = 1.32

/** The hall of a station: a solid building that the trains run into. */
export type Station = {
  stop: Stop
  /** The lines that end here and the lines that start here. */
  arriving: RailLine[]
  leaving: RailLine[]
  /** The tracks that start or end here: how far each is moved aside, and its height. */
  platforms: { aside: number; y: number }[]
  /** Where a track goes through an end wall: `side` is 1 for the wall at x1 and -1 for the one at x0. Tracks that only pass have one in both. */
  doors: { side: 1 | -1; z: number; y: number }[]
  x0: number
  x1: number
  z0: number
  z1: number
  floor: number // the lower edge of its walls
  eaves: number // the upper edge of its walls
  roof: number // the top of its roof
}

/** The stations the given tracks run between, one for each project. */
export function stationsOf(tracks: readonly Track[], avenue: number): Station[] {
  const { width } = railSizes(avenue)
  const stations = new Map<string, Station>()
  /** Makes the hall big enough for a track that goes through it at this place. */
  const cover = (station: Station, z: number, y: number) => {
    station.z0 = Math.min(station.z0, z - BESIDE * width)
    station.z1 = Math.max(station.z1, z + BESIDE * width)
    station.floor = Math.min(station.floor, y - 0.4 * width)
    station.eaves = Math.max(station.eaves, y + ABOVE * width)
    station.roof = station.eaves + Math.min(Math.max((station.z1 - station.z0) * 0.36, 0.75 * width), 1.25 * width)
  }
  for (const track of tracks) {
    const { points } = track.route
    const last = points.length - 3
    for (const stop of [track.from, track.to]) {
      let station = stations.get(stop.key)
      if (!station) {
        const [x0, x1] = [stop.x - (HALL / 2) * width, stop.x + (HALL / 2) * width]
        stations.set(stop.key, (station = { stop, arriving: [], leaving: [], platforms: [], doors: [], x0, x1, z0: Infinity, z1: -Infinity, floor: Infinity, eaves: -Infinity, roof: 0 }))
      }
      const starts = stop === track.from
      station[starts ? 'leaving' : 'arriving'].push(track)
      station.platforms.push({ aside: track.aside, y: track.y })
      const z = points[(starts ? 0 : last) + 2]
      station.doors.push({ side: points[starts ? 3 : last - 3] > points[starts ? 0 : last] ? 1 : -1, z, y: track.y })
      cover(station, z, track.y)
    }
  }
  // A track on its way to somewhere else can run along the same street. It goes through the hall, in at one end and out at the other.
  for (const station of stations.values()) {
    const waiting = new Set(tracks.filter(({ from, to }) => from.key !== station.stop.key && to.key !== station.stop.key))
    for (let grew = true; grew; ) {
      grew = false
      for (const track of waiting) {
        if (track.y + width < station.floor || track.y - 0.28 * width > station.roof) continue
        const { points } = track.route
        for (let i = 3; i < points.length; i += 3) {
          const [ax, az, bx, bz] = [points[i - 3], points[i - 1], points[i], points[i + 2]]
          if (Math.abs(az - bz) > 0.01 || Math.max(ax, bx) < station.x0 || Math.min(ax, bx) > station.x1) continue
          if (az + width / 2 < station.z0 || az - width / 2 > station.z1) continue
          if (Math.min(ax, bx) < station.x0) station.doors.push({ side: -1, z: az, y: track.y })
          if (Math.max(ax, bx) > station.x1) station.doors.push({ side: 1, z: az, y: track.y })
          cover(station, az, track.y)
          waiting.delete(track)
          grew = true
          break
        }
      }
    }
  }
  return [...stations.values()]
}
