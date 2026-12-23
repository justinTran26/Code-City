import type { Building } from './layout.ts'
import type { Obstacle } from './trafficPlan.ts'

/**
 * Where to stand to look at one building: in front of it and low, so that its
 * walls fill the view and not its roof. Neighbors can be in the way. Then the
 * camera steps a little to the side or goes higher, but no more than it has to:
 * a front that is partly hidden is still better than a roof.
 *
 * Plain arithmetic, so it can be tested. CameraRig.tsx does the moving.
 */

export type Facing = {
  /** Compass angle to look from. 0 is straight from the front of the city. */
  theta: number
  /** How steeply to look down, in radians above the horizon. */
  elevation: number
}

/** As low as the camera goes, in front of a tower: about 11 degrees above the horizon. */
const LOWEST = 0.2
/** In front of a low building: about 22 degrees. */
const FOR_LOW = 0.38
/** Something flat, like a park, shows nothing from that low. It is seen from about 32 degrees. */
const FOR_FLAT = 0.56
/** Never steeper than this (about 43 degrees), even when a neighbor hides a part. */
const STEEPEST = 0.75
const STEP = 0.05
/** A little to one side of the front, so that a second wall shows how deep the building is. Best first. The last two look at a corner. */
const SIDES = [0.22, -0.22, 0.5, -0.5, 0.85, -0.85]
/** Only for a building that no place in front shows: from its sides and its back as well, and from high above. */
const ALL_SIDES = [...SIDES, 1.25, -1.25, Math.PI - 0.22, Math.PI + 0.22, 2.46, -2.46]
const STRAIGHT_DOWN = 1.35
/** Steeper than this, the walls hardly show. */
const ALL_ROOF = 0.95
/** This much of the building must be in sight. If no place shows as much, the one that shows the most wins. */
const ENOUGH = 0.3
/** The same for something that stands in a street. Its front is not the only side worth seeing. */
const NEARLY_ALL = 0.9
/** What it costs to hide the whole front, as an angle to climb by (in radians). A higher number climbs sooner. */
const HIDDEN_COST = 1.2
/** What stands on a roof is about this high, in city units. */
const ABOVE_ROOF = 1.6
/** The camera keeps this far away from a train track. */
const CLEAR_OF_TRACK = 5
const BESIDE_COST = 0.3
/** The same for one step to the side. */
const SIDE_COST = 0.02
/** The same for a look at a corner. It shows less of the front, so it must show clearly more of the building. */
const CORNER_COST = 0.15

/** How steeply to look at a building with nothing in the way. The taller it is for its width, the lower. */
export function bestElevation({ height, width, depth }: Pick<Building, 'height' | 'width' | 'depth'>): number {
  if (isFlat({ height, width, depth })) return FOR_FLAT
  return Math.max(LOWEST, FOR_LOW - (0.09 * height) / Math.max(width, depth))
}

/** All roof and no walls. */
export function isFlat({ height, width, depth }: Pick<Building, 'height' | 'width' | 'depth'>): boolean {
  return height < Math.min(width, depth) * 0.25
}

type Point = [x: number, y: number, z: number]

/** Does the straight line from one point to another go through the building's box? */
function blocks({ x, z, baseY, width, depth, height }: Obstacle, from: Point, to: Point): boolean {
  const low = [x - width / 2, baseY, z - depth / 2]
  const high = [x + width / 2, baseY + height, z + depth / 2]
  let enters = 0
  let leaves = 1
  for (let axis = 0; axis < 3; axis++) {
    const start = from[axis]
    const way = to[axis] - start
    if (Math.abs(way) < 1e-9) {
      if (start < low[axis] || start > high[axis]) return false
      continue
    }
    const a = (low[axis] - start) / way
    const b = (high[axis] - start) / way
    enters = Math.max(enters, Math.min(a, b))
    leaves = Math.min(leaves, Math.max(a, b))
    if (enters >= leaves) return false
  }
  return true
}

/** The share of the building that can be seen from a place, from 0 to 1. */
export function shareInSight(building: Obstacle, others: readonly Obstacle[], { theta, elevation }: Facing, distance: number): number {
  const { x, z, baseY, width, depth, height } = building
  const eye: Point = [
    x + distance * Math.cos(elevation) * Math.sin(theta),
    baseY + height / 2 + distance * Math.sin(elevation),
    z + distance * Math.cos(elevation) * Math.cos(theta),
  ]
  // Points just outside the wall that faces the camera. Something flat is all roof, so there they lie on top. From high
  // above, every building is all roof.
  const flat = isFlat(building) || elevation > ALL_ROOF
  const fromSide = Math.abs(Math.sin(theta)) > Math.SQRT1_2
  const toward = Math.sign(fromSide ? Math.sin(theta) : Math.cos(theta))
  let seen = 0
  for (const across of [-0.4, 0, 0.4]) {
    for (const along of [0.1, 0.3, 0.5, 0.7, 0.95]) {
      const point: Point = flat ? [x + across * width, baseY + height + 0.02, z + (along - 0.5) * depth * 0.9] : fromSide
          ? [x + toward * (width / 2 + 0.02), baseY + along * height, z + across * depth]
          : [x + across * width, baseY + along * height, z + toward * (depth / 2 + 0.02)]
      if (!others.some((other) => blocks(other, eye, point))) seen++
    }
    // What stands on the roof must be in sight as well.
    if (!others.some((other) => blocks(other, eye, [x + across * width, baseY + height + ABOVE_ROOF, z]))) seen++
  }
  return seen / 18
}

/** Is the camera so close to a track that it would fill the view? */
function isBeside(track: Obstacle, building: Obstacle, { theta, elevation }: Facing, distance: number): boolean {
  const x = building.x + distance * Math.cos(elevation) * Math.sin(theta)
  const y = building.baseY + building.height / 2 + distance * Math.sin(elevation)
  const z = building.z + distance * Math.cos(elevation) * Math.cos(theta)
  return (
    Math.abs(x - track.x) < track.width / 2 + CLEAR_OF_TRACK &&
    Math.abs(z - track.z) < track.depth / 2 + CLEAR_OF_TRACK &&
    y > track.baseY - CLEAR_OF_TRACK &&
    y < track.baseY + track.height + CLEAR_OF_TRACK
  )
}

/**
 * The best place to look at a building from. It can also be the hall of a train station, or one part of a building. `distanceFrom` says how far away the camera would stand in each case.
 * `tracks` are the train tracks in the city. With `walls` the camera goes to any side that
 * shows nearly all of a wall, and never so high that it sees only the roof.
 */
export function facingOf(building: Obstacle, buildings: readonly Obstacle[], distanceFrom: (facing: Facing) => number, tracks: readonly Obstacle[] = [], walls = false): Facing {
  const enough = walls ? NEARLY_ALL : ENOUGH
  const lowest = bestElevation(building)
  // Only what stands around the line of sight can be in the way.
  const reach = distanceFrom({ theta: 0, elevation: lowest }) * 1.3 + Math.max(building.width, building.depth)
  const isNear = (other: Obstacle) =>
    Math.abs(other.x - building.x) - other.width / 2 < reach && Math.abs(other.z - building.z) - other.depth / 2 < reach
  const nearTracks = tracks.filter(isNear)
  const near = [...buildings.filter((other) => other !== building && isNear(other)), ...nearTracks]

  const search = (sides: readonly number[], steepest: number) => {
    let best = { facing: { theta: sides[0], elevation: steepest }, seen: 0, cost: Infinity }
    for (let elevation = lowest; elevation <= steepest + 1e-9; elevation += STEP) {
      sides.forEach((theta, side) => {
        const facing = { theta, elevation }
        const least = elevation - lowest + side * SIDE_COST + (Math.abs(theta) > 0.8 ? CORNER_COST : 0)
        if (least >= best.cost) return
        const distance = distanceFrom(facing)
        const seen = shareInSight(building, near, facing, distance)
        const beside = nearTracks.some((track) => isBeside(track, building, facing, distance)) ? BESIDE_COST : 0
        const cost = least + (1 - seen) * HIDDEN_COST + Math.max(enough - seen, 0) * 10 + beside
        if (cost < best.cost) best = { facing, seen, cost }
      })
    }
    return best
  }
  const front = search(SIDES, STEEPEST)
  if (front.seen >= enough) return front.facing
  // It stands right behind something higher. Then a look from the side or from above is better than none.
  const around = search(ALL_SIDES, walls ? STEEPEST : STRAIGHT_DOWN)
  return around.cost < front.cost ? around.facing : front.facing
}
