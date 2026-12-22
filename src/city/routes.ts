import { DISTRICT_EDGE, LABEL_GAP, SLAB_THICKNESS, streetWidth, type Building, type CityLayout, type District } from './layout.ts'
import { buildTrafficLoops, loopLength, pointOnLoop, type StreetLoop } from './streets.ts'

/**
 * Finds the way from one building to another, so a vehicle can make the trip
 * that stands for one file importing another.
 *
 * Every file and every folder stands on its own rectangle of ground with a gap
 * around it, and every gap can be driven on. So there is a loop around every
 * building and around every folder, whatever its size. A trip leaves by the
 * front door of the importing file, follows the loop around that building,
 * changes to a neighboring loop where two run side by side, or to the loop of
 * the folder around it, and so on until it reaches the front door of the
 * imported file. Vehicles keep to the right: one that goes counterclockwise
 * drives in the lane further out. Nothing here knows about imports: it only
 * answers "how do I drive from here to there".
 *
 * A big city has thousands of loops, so they are worked out one folder at a
 * time, when a trip first needs them. A trip only looks at the folders that
 * its two files are in: nobody drives through a folder that is not on the way.
 */

/** A building or a folder, as one number: folders first, then buildings. */
type Plot = number

/** A place where a vehicle can change from one loop to a neighboring one. */
type Link = {
  to: Plot // the loop it leads to
  exit: number // distance along this loop where the vehicle leaves it
  enter: number // distance along the other loop where it joins
  x: number // where that is
  z: number
  cost: number // what the change itself costs: the way across the street, and CHANGE_COST
  /** Notes of the latest search that came by here. */
  search: number
  best: number
  settled: boolean
  cameBy: Link | null
}

export type Router = (from: Building, to: Building) => Route | null

export type RoadNetwork = {
  /** The streets people see: the loops around the large folders. Tells how much traffic the city has room for. */
  streetLength: number
  loopOf: (plot: Plot) => StreetLoop
  /** The changes a loop offers to its neighbors in the same folder. */
  across: (plot: Plot) => readonly Link[]
  /** The changes from a loop to the loop of the folder around it. */
  up: (plot: Plot) => readonly Link[]
  /** The changes from a folder's loop to the loops right inside its edge. */
  down: (folder: Plot) => readonly Link[]
  /** The folder a plot is in, or -1 for the whole repo. */
  parentOf: (plot: Plot) => Plot
  plotOf: (building: Building) => Plot
}

/** A trip's path: points in order, and how far along the path each one is. */
export type Route = {
  points: Float32Array // x, y, z for each point
  distances: Float32Array // distance from the start to each point
  length: number
}

/** How long two neighboring loops must run side by side for a vehicle to change between them. */
const MIN_SHARED_RUN = 0.3
/** Points along each rounded corner, so a vehicle turns smoothly. */
const CORNER_STEPS = 4

function sideRuns(loop: StreetLoop): { run: number[]; start: number[]; arc: number } {
  const across = loop.x1 - loop.x0 - 2 * loop.radius
  const down = loop.z1 - loop.z0 - 2 * loop.radius
  const arc = (Math.PI / 2) * loop.radius
  const run = [across, down, across, down]
  const start = [0, across + arc, across + arc + down + arc, across + arc + down + arc + across + arc]
  return { run, start, arc }
}

/** Where on a loop's given side the coordinate `at` (x for back and front, z for the sides) falls, as a distance along the loop. */
function alongSide(loop: StreetLoop, side: number, at: number): number {
  const { run, start } = sideRuns(loop)
  const r = loop.radius
  const clamp = (value: number) => Math.min(Math.max(value, 0), Math.max(run[side], 0))
  if (side === 0) return start[0] + clamp(at - (loop.x0 + r))
  if (side === 1) return start[1] + clamp(at - (loop.z0 + r))
  if (side === 2) return start[2] + clamp(loop.x1 - r - at)
  return start[3] + clamp(loop.z1 - r - at)
}

type Rect = { x0: number; z0: number; x1: number; z1: number }

const rectOf = (x: number, z: number, width: number, depth: number): Rect => ({ x0: x - width / 2, z0: z - depth / 2, x1: x + width / 2, z1: z + depth / 2 })

/** What changing loops costs when comparing ways, in city units. Stops a route weaving between loops to save a hair. */
const CHANGE_COST = 2

/** Seen from the middle of a street, a loop runs this far out from the ground it goes around, as a share of the street's width. */
const LOOP_OFFSET = 0.28

export function buildRoadNetwork(layout: Pick<CityLayout, 'districts' | 'buildings' | 'avenue' | 'size'>): RoadNetwork {
  const { districts, buildings, avenue } = layout
  const folderAt = new Map(districts.map((district) => [district.path, district.index]))
  /** The nearest folder at or above a path. */
  const folderFor = (path: string): Plot => {
    for (let at = path; at !== ''; at = at.slice(0, Math.max(at.lastIndexOf('/'), 0))) {
      const found = folderAt.get(at)
      if (found !== undefined) return found
    }
    return folderAt.get('') ?? 0
  }
  const above = (path: string) => path.slice(0, Math.max(path.lastIndexOf('/'), 0))
  const parents = Int32Array.from([
    ...districts.map((district) => (district.level === 0 ? -1 : folderFor(above(district.path)))),
    ...buildings.map((building) => folderFor(building.dir)),
  ])
  const children: Plot[][] = districts.map(() => [])
  parents.forEach((parent, plot) => {
    if (parent !== -1) children[parent].push(plot)
  })
  // Files at the top of the repo stand together in a block with ordinary streets inside, unless there are no folders (see layout.ts).
  const topIsBlock = districts.length > 1

  const rects: (Rect | undefined)[] = []
  const rect = (plot: Plot): Rect => {
    if (rects[plot]) return rects[plot]
    const district: District | undefined = districts[plot]
    const building = buildings[plot - districts.length]
    return (rects[plot] = district ? rectOf(district.x, district.z, district.width, district.depth) : rectOf(building.x, building.z, building.lotWidth, building.lotDepth))
  }

  const loops: (StreetLoop | undefined)[] = []
  const loopOf = (plot: Plot): StreetLoop => {
    const known = loops[plot]
    if (known) return known
    const { x0, z0, x1, z1 } = rect(plot)
    const parent = districts[parents[plot]]
    const isFile = plot >= districts.length
    const gap = streetWidth(isFile && parent.level === 0 && topIsBlock ? 2 : (parent?.level ?? 0), avenue)
    const out = gap * LOOP_OFFSET
    return (loops[plot] = {
      x0: x0 - out,
      z0: z0 - out,
      x1: x1 + out,
      z1: z1 + out,
      y: ((parent?.level ?? -1) + 1) * SLAB_THICKNESS, // the top of the slab it stands on
      level: (parent?.level ?? -1) + 1,
      gap,
      radius: Math.min(gap * 0.5, (Math.min(x1 - x0, z1 - z0) + out * 2) / 2),
      fileCount: districts[plot]?.fileCount ?? 1,
      district: districts[plot] ? plot : parents[plot],
    })
  }

  const link = (from: Plot, fromSide: number, to: Plot, toSide: number, at: number): Link => {
    const exit = alongSide(loopOf(from), fromSide, at)
    const enter = alongSide(loopOf(to), toSide, at)
    const a = pointOnLoop(loopOf(from), exit)
    const b = pointOnLoop(loopOf(to), enter)
    return { to, exit, enter, x: b.x, z: b.z, cost: Math.hypot(a.x - b.x, a.z - b.z) + CHANGE_COST, search: 0, best: 0, settled: false, cameBy: null }
  }

  // The links inside one folder: between its children, and between them and the folder's own loop.
  const linked = new Uint8Array(districts.length)
  const across: Link[][] = Array.from({ length: parents.length }, () => [])
  const up: Link[][] = Array.from({ length: parents.length }, () => [])
  const down: Link[][] = districts.map(() => [])

  const linkFolder = (folder: Plot) => {
    if (linked[folder]) return
    linked[folder] = 1
    // From left to right, so each plot only has to be compared with the ones it can reach.
    const inside = [...children[folder]].sort((a, b) => rect(a).x0 - rect(b).x0)
    const widest = streetWidth(districts[folder].level, avenue) * 1.2
    for (let i = 0; i < inside.length; i++) {
      const a = inside[i]
      const A = rect(a)
      for (let j = i + 1; j < inside.length; j++) {
        const b = inside[j]
        const B = rect(b)
        const gapX = B.x0 - A.x1
        if (gapX > widest) break
        // The width of the street between these two. Any further apart, and something else stands in between.
        const street = Math.max(loopOf(a).gap, loopOf(b).gap) * 1.2
        const sharedX = Math.min(A.x1, B.x1) - B.x0
        const sharedZ = Math.min(A.z1, B.z1) - Math.max(A.z0, B.z0)
        const gapZ = Math.max(B.z0 - A.z1, A.z0 - B.z1)
        if (gapX > 0 && gapX <= street && sharedZ >= MIN_SHARED_RUN) {
          // a's right side faces b's left side.
          const at = (Math.max(A.z0, B.z0) + Math.min(A.z1, B.z1)) / 2
          across[a].push(link(a, 1, b, 3, at))
          across[b].push(link(b, 3, a, 1, at))
        } else if (gapZ > 0 && gapZ <= street && sharedX >= MIN_SHARED_RUN) {
          const at = (B.x0 + Math.min(A.x1, B.x1)) / 2
          const [sideA, sideB] = B.z0 > A.z1 ? [2, 0] : [0, 2]
          across[a].push(link(a, sideA, b, sideB, at))
          across[b].push(link(b, sideB, a, sideA, at))
        }
      }
    }

    const { level, labelHeight } = districts[folder]
    if (level === 0) return // nothing drives around the whole city
    const O = rect(folder)
    // The gap the layout leaves inside a folder's edge. The front is deeper, to make room for the folder's name.
    const edge = DISTRICT_EDGE + 0.3
    const front = Math.max(edge, labelHeight + LABEL_GAP * 2 + 0.3)
    for (const plot of inside) {
      const I = rect(plot)
      const midX = (I.x0 + I.x1) / 2
      const midZ = (I.z0 + I.z1) / 2
      const join = (side: number, at: number) => {
        up[plot].push(link(plot, side, folder, side, at))
        down[folder].push(link(folder, side, plot, side, at))
      }
      if (I.z0 - O.z0 <= edge) join(0, midX)
      if (O.x1 - I.x1 <= edge) join(1, midZ)
      if (O.z1 - I.z1 <= front) join(2, midX)
      if (I.x0 - O.x0 <= edge) join(3, midZ)
    }
  }
  const withLinks = (folder: Plot, links: Link[]) => {
    if (folder !== -1) linkFolder(folder)
    return links
  }

  const streets = buildTrafficLoops(layout).reduce((sum, loop) => sum + loopLength(loop), 0)
  return {
    // A repo with few folders has few streets, but there is still the ground between its buildings.
    streetLength: Math.max(streets, layout.size * 8),
    loopOf,
    across: (plot) => withLinks(parents[plot], across[plot]),
    up: (plot) => withLinks(parents[plot], up[plot]),
    down: (folder) => withLinks(folder, down[folder]),
    parentOf: (plot) => parents[plot],
    plotOf: (building) => districts.length + building.index,
  }
}

/** Where a building's front door opens onto the loop around it. */
export function doorOf(network: RoadNetwork, building: Building): { plot: Plot; along: number } {
  const plot = network.plotOf(building)
  return { plot, along: alongSide(network.loopOf(plot), 2, building.x) }
}

/**
 * How far a vehicle drives along a loop to get from one point on it to
 * another, by the shorter way round. Negative means counterclockwise.
 */
function shortestWay(loop: StreetLoop, from: number, to: number): number {
  const length = loopLength(loop)
  const clockwise = (((to - from) % length) + length) % length
  return clockwise <= length / 2 ? clockwise : clockwise - length
}

/** How much further out the counterclockwise lane is, as a share of the street's width. */
const LANE_GAP = 0.28

/** The links still to look at, the cheapest first. */
class Queue {
  private items: { link: Link; cost: number }[] = []

  push(link: Link, cost: number): void {
    const { items } = this
    let at = items.length
    items.push({ link, cost })
    while (at > 0) {
      const parent = (at - 1) >> 1
      if (items[parent].cost <= cost) break
      items[at] = items[parent]
      at = parent
    }
    items[at] = { link, cost }
  }

  pop(): { link: Link; cost: number } | undefined {
    const { items } = this
    const first = items[0]
    const last = items.pop()
    if (!last || items.length === 0) return first
    let at = 0
    for (;;) {
      let child = at * 2 + 1
      if (child >= items.length) break
      if (child + 1 < items.length && items[child + 1].cost < items[child].cost) child++
      if (items[child].cost >= last.cost) break
      items[at] = items[child]
      at = child
    }
    items[at] = last
    return first
  }
}

/** Every search gets a number of its own, so the notes that older ones left on the links can be told apart. */
let searches = 0

/** Finds routes through one city: for each trip, the shortest way between two front doors. */
export function createRouter(network: RoadNetwork): Router {
  const { loopOf } = network
  // Where each loop's straight runs and corners start and end, so a path can follow the corners.
  const cornersOf = (loop: StreetLoop) => {
    const { run, start, arc } = sideRuns(loop)
    const found: number[] = []
    for (let side = 0; side < 4; side++) {
      found.push(start[side], start[side] + run[side])
      for (let step = 1; step < CORNER_STEPS; step++) found.push(start[side] + run[side] + (arc * step) / CORNER_STEPS)
    }
    return found
  }

  return (from, to) => {
    const start = doorOf(network, from)
    const end = doorOf(network, to)

    // The folders this trip may drive in: the ones around each file, up to the first that holds both.
    const around = (plot: Plot) => {
      const found: Plot[] = []
      for (let folder = network.parentOf(plot); folder !== -1; folder = network.parentOf(folder)) found.push(folder)
      return found
    }
    const aroundFrom = around(start.plot)
    const aroundTo = around(end.plot)
    const shared = aroundFrom.find((folder) => aroundTo.includes(folder))
    if (shared === undefined) return null
    const open = new Set([...aroundFrom.slice(0, aroundFrom.indexOf(shared)), ...aroundTo.slice(0, aroundTo.indexOf(shared))])

    const search = ++searches
    const queue = new Queue()
    const goal = pointOnLoop(loopOf(end.plot), end.along)
    /** Looks at every change of loop that can be reached by driving along one loop from a point on it. */
    const reach = (plot: Plot, along: number, spent: number, cameBy: Link | null) => {
      const loop = loopOf(plot)
      const consider = (each: Link) => {
        const cost = spent + Math.abs(shortestWay(loop, along, each.exit)) + each.cost
        if (each.search === search && (each.settled || each.best <= cost)) return
        each.search = search
        each.settled = false
        each.best = cost
        each.cameBy = cameBy
        // What is left can never be shorter than a straight line, so ways that head for the goal are tried first.
        queue.push(each, cost + Math.hypot(each.x - goal.x, each.z - goal.z))
      }
      network.across(plot).forEach(consider)
      if (open.has(network.parentOf(plot))) network.up(plot).forEach(consider)
      if (open.has(plot)) network.down(plot).forEach(consider)
    }

    let best = start.plot === end.plot ? 0 : Infinity
    let bestVia: Link | null = null
    if (best > 0) reach(start.plot, start.along, 0, null)
    for (let next = queue.pop(); next && next.cost < best; next = queue.pop()) {
      const { link } = next
      if (link.settled) continue
      link.settled = true
      if (link.to === end.plot) {
        const total = link.best + Math.abs(shortestWay(loopOf(end.plot), link.enter, end.along))
        if (total < best) {
          best = total
          bestVia = link
        }
      }
      reach(link.to, link.enter, link.best, link)
    }
    if (best === Infinity) return null

    const taken: Link[] = []
    for (let each = bestVia; each; each = each.cameBy) taken.unshift(each)

    const steps: Step[] = []
    let stretch = 0 // goes up by one at every change of loops
    const push = (x: number, y: number, z: number) => {
      const last = steps.at(-1)
      // Two points in the same place would leave a vehicle with no direction to face.
      if (last && Math.hypot(last.x - x, last.z - z) < SAME_PLACE) return
      steps.push({ x, y, z, stretch })
    }
    const add = (loop: StreetLoop, along: number, reverse: boolean) => {
      const { x, z, dx, dz } = pointOnLoop(loop, along)
      // Away from the block, into the lane for vehicles going the other way.
      const out = reverse ? loop.gap * LANE_GAP : 0
      push(x + dz * out, loop.y, z - dx * out)
    }
    /** Follows one loop from `fromAlong` for `distance` (negative = counterclockwise), adding a point at every corner on the way. */
    const drive = (loop: StreetLoop, fromAlong: number, distance: number) => {
      const length = loopLength(loop)
      const reverse = distance < 0
      const far = Math.abs(distance)
      add(loop, fromAlong, reverse)
      const ahead = cornersOf(loop)
        .map((corner) => {
          const clockwise = (((corner - fromAlong) % length) + length) % length
          return reverse ? length - clockwise : clockwise
        })
        .filter((each) => each > 1e-3 && each < far - 1e-3)
        .sort((x, y) => x - y)
      for (const each of ahead) add(loop, fromAlong + (reverse ? -each : each), reverse)
      add(loop, fromAlong + distance, reverse)
    }
    /** The front door, in the middle of the building's front wall. */
    const door = (building: Building) => push(building.x, building.baseY, building.z + building.depth / 2)

    door(from)
    let plot = start.plot
    let along = start.along
    for (const change of taken) {
      drive(loopOf(plot), along, shortestWay(loopOf(plot), along, change.exit))
      plot = change.to
      along = change.enter
      stretch++
    }
    drive(loopOf(plot), along, shortestWay(loopOf(plot), along, end.along))
    door(to)
    cutDetours(steps)

    const points = steps.flatMap(({ x, y, z }) => [x, y, z])
    const count = points.length / 3
    const distances = new Float32Array(count)
    for (let i = 1; i < count; i++) {
      distances[i] = distances[i - 1] + Math.hypot(points[i * 3] - points[i * 3 - 3], points[i * 3 + 1] - points[i * 3 - 2], points[i * 3 + 2] - points[i * 3 - 1])
    }
    return { points: Float32Array.from(points), distances, length: distances[count - 1] }
  }
}

/** One point of a way that is being worked out. `stretch` counts the loops: it is the same for all points on one of them. */
type Step = { x: number; y: number; z: number; stretch: number }

/** Points nearer to each other than this are one point. */
const SAME_PLACE = 1e-3
/** The longest way across several loops, in city units, that still counts as one crossing. */
const ONE_CROSSING = 4
/** How finely the two legs of a detour are followed, in city units. */
const DETOUR_STEP = 0.25
/** The two legs run side by side for as long as the gap between them grows by no more than this. */
const SIDE_BY_SIDE = 0.3

/**
 * Two loops are joined at the middle of the stretch they share. A vehicle that
 * comes from one end of it and goes back toward that end would drive to the
 * middle, turn on the spot and return. It crosses over as soon as it can
 * instead: at the first place where the way out and the way back run side by
 * side. The first and the last point are doors, and stay.
 */
function cutDetours(steps: Step[]): void {
  for (let out = steps.length - 3; out >= 2; out--) {
    if (steps[out].stretch === steps[out + 1].stretch) continue // not a change of loops
    // Over as many loops as one crossing can take in, and at least over this one.
    let back = out + 1
    let across = gapBetween(steps[out], steps[back])
    for (let next = back + 1; next < steps.length - 1; next++) {
      across += gapBetween(steps[next - 1], steps[next])
      if (across > ONE_CROSSING) break
      if (steps[next].stretch !== steps[next - 1].stretch) back = next
    }
    while (back > out && !cutDetour(steps, out, back)) {
      do back--
      while (back > out && steps[back].stretch === steps[back - 1].stretch)
    }
    // The new, earlier crossing may join up with the one before it. So look here once more.
    if (back > out) out = Math.min(out + 1, steps.length - 2)
  }
  // What is left are spurs: straight on past a turning, and straight back to it.
  for (let i = 2; i < steps.length - 2; i++) {
    const [before, at, after] = [steps[i - 1], steps[i], steps[i + 1]]
    const [ax, az, bx, bz] = [at.x - before.x, at.z - before.z, after.x - at.x, after.z - at.z]
    if ((ax * bx + az * bz) / (Math.hypot(ax, az) * Math.hypot(bx, bz)) > -0.98) continue
    steps.splice(i, gapBetween(before, after) < SAME_PLACE ? 2 : 1)
    i = Math.max(1, i - 2)
  }
}

function gapBetween(a: Step, b: Step): number {
  return Math.hypot(a.x - b.x, a.z - b.z)
}

/** Shortens the way that goes out to point `out`, across to point `back`, and returns beside itself. False when it does not. */
function cutDetour(steps: Step[], out: number, back: number): boolean {
  const widest = gapBetween(steps[out], steps[back]) + SIDE_BY_SIDE
  const away = walker(steps, back, 1)
  const toward = walker(steps, out, -1)
  let from = toward.at
  let to = away.at
  let cut = 0
  while (toward.go(DETOUR_STEP)) {
    // The place on the way back that is nearest to this place on the way out.
    let nearest = gapBetween(toward.at, away.at)
    for (let ahead = away.peek(DETOUR_STEP / 2); ahead && gapBetween(toward.at, ahead) < nearest; ahead = away.peek(DETOUR_STEP / 2)) {
      nearest = gapBetween(toward.at, ahead)
      away.go(DETOUR_STEP / 2)
    }
    if (nearest > widest) break
    cut += DETOUR_STEP
    from = { ...toward.at }
    to = { ...away.at }
    out = toward.next()
    back = away.next()
  }
  // The ways may just part at a slant. Only a real way back is worth cutting.
  if (cut <= widest) return false
  steps.splice(out + 1, back - out - 1, from, to)
  return true
}

/** Walks along a way from one of its points, forward (1) or back (-1), and stops before the doors. */
function walker(steps: Step[], start: number, direction: 1 | -1) {
  let index = start
  let at = { ...steps[start] }
  const isLane = (i: number) => i >= 1 && i <= steps.length - 2
  const move = (distance: number) => {
    let [i, x, z, left] = [index, at.x, at.z, distance]
    while (isLane(i + direction)) {
      const goal = steps[i + direction]
      const far = Math.hypot(goal.x - x, goal.z - z)
      if (far > left) {
        // On the way across from one loop to the next it is on neither, so its number is in between.
        const stretch = (steps[i].stretch + goal.stretch) / 2
        return { index: i, at: { y: goal.y, stretch, x: x + ((goal.x - x) / far) * left, z: z + ((goal.z - z) / far) * left } }
      }
      left -= far
      i += direction
      x = goal.x
      z = goal.z
    }
    return null
  }
  return {
    get at() {
      return at
    },
    /** Where it would be `distance` further on. Null when that is past the end. */
    peek: (distance: number) => move(distance)?.at ?? null,
    go(distance: number): boolean {
      const moved = move(distance)
      if (moved) ({ index, at } = moved)
      return moved !== null
    },
    /** The next point of the way that it has not reached yet. */
    next: () => index + direction,
  }
}

export type RoutePoint = { x: number; y: number; z: number; segment: number }

/**
 * The point a given distance along a route. `fromSegment` is where to start
 * looking: pass the `segment` of the previous answer, since vehicles only move
 * forward.
 */
export function pointOnRoute(route: Route, distance: number, fromSegment = 0, into: RoutePoint = { x: 0, y: 0, z: 0, segment: 0 }): RoutePoint {
  const { points, distances } = route
  const last = distances.length - 1
  const d = Math.min(Math.max(distance, 0), route.length)
  let segment = Math.min(Math.max(fromSegment, 0), Math.max(last - 1, 0))
  if (distances[segment] > d) segment = 0
  while (segment < last - 1 && distances[segment + 1] < d) segment++
  const span = distances[Math.min(segment + 1, last)] - distances[segment]
  const t = span > 0 ? (d - distances[segment]) / span : 0
  const a = segment * 3
  const b = Math.min(segment + 1, last) * 3
  into.x = points[a] + (points[b] - points[a]) * t
  into.y = points[a + 1] + (points[b + 1] - points[a + 1]) * t
  into.z = points[a + 2] + (points[b + 2] - points[a + 2]) * t
  into.segment = segment
  return into
}

const AHEAD: RoutePoint = { x: 0, y: 0, z: 0, segment: 0 }
const BEHIND: RoutePoint = { x: 0, y: 0, z: 0, segment: 0 }

/**
 * Which way a vehicle faces at a point on its route, as a step of length 1:
 * from a little behind it to a little ahead of it, `reach` each way. `segment`
 * is the one `pointOnRoute` gave for that point.
 */
export function facingOnRoute(route: Route, distance: number, segment: number, reach: number): { dx: number; dz: number } {
  pointOnRoute(route, distance + reach, segment, AHEAD)
  // A little further back than it can be, so the search starts before the point.
  pointOnRoute(route, distance - reach, segment - Math.ceil((reach / ROUND_STEP) * 2), BEHIND)
  const dx = AHEAD.x - BEHIND.x
  const dz = AHEAD.z - BEHIND.z
  const length = Math.hypot(dx, dz) || 1
  return { dx: dx / length, dz: dz / length }
}

/** How long a bend in the road is for a vehicle of normal size, in city units. */
export const BEND = 2.5
/** How far ahead of and behind itself a vehicle of normal size looks to see which way the road goes, in city units. */
export const FACING_REACH = 0.35
/** Distance between the points of a rounded route, in city units. */
const ROUND_STEP = 0.2

/**
 * The average of the values up to `reach` places away on either side. Past an
 * end, the line is taken to go on as its own mirror image, turned about the
 * end point. So the ends stay exactly where they are, and a bend right after
 * the start is rounded like any other.
 */
function blur(values: Float32Array, reach: number): Float32Array {
  const last = values.length - 1
  const far = Math.min(reach, last)
  const at = (i: number) => (i < 0 ? 2 * values[0] - values[-i] : i > last ? 2 * values[last] - values[2 * last - i] : values[i])
  let sum = 0
  for (let i = -far; i <= far; i++) sum += at(i)
  return values.map((_, i) => {
    if (i > 0) sum += at(i + far) - at(i - far - 1)
    return sum / (far * 2 + 1)
  })
}

/**
 * The same route with its corners rounded off, so that a vehicle turns in a
 * bend and never on the spot. `bend` is about how long a bend is, in city
 * units. A step up to higher ground becomes a ramp that never goes below it.
 */
export function roundRoute(route: Route, bend: number): Route {
  if (route.length < ROUND_STEP) return route
  const count = Math.max(2, Math.ceil(route.length / ROUND_STEP) + 1)
  const xs = new Float32Array(count)
  const ys = new Float32Array(count)
  const zs = new Float32Array(count)
  const point: RoutePoint = { x: 0, y: 0, z: 0, segment: 0 }
  for (let i = 0; i < count; i++) {
    pointOnRoute(route, (i / (count - 1)) * route.length, point.segment, point)
    xs[i] = point.x
    ys[i] = point.y
    zs[i] = point.z
  }
  // Twice, because one pass still leaves a small kink where a bend starts and ends.
  const reach = Math.max(1, Math.round(bend / ROUND_STEP / 4))
  const round = (values: Float32Array) => blur(blur(values, reach), reach)
  const highest = ys.map((_, i) => ys.subarray(Math.max(0, i - reach * 2), i + reach * 2 + 1).reduce((a, b) => Math.max(a, b)))
  const [x, y, z] = [round(xs), round(highest), round(zs)]

  const points = new Float32Array(count * 3)
  const distances = new Float32Array(count)
  for (let i = 0; i < count; i++) {
    points.set([x[i], y[i], z[i]], i * 3)
    if (i > 0) distances[i] = distances[i - 1] + Math.hypot(x[i] - x[i - 1], z[i] - z[i - 1])
  }
  return { ...route, points, distances, length: distances[count - 1] }
}
