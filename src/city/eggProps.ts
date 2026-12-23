import type { ImportGraph } from '../imports/graph.ts'
import { facingOf, shareInSight } from './facing.ts'
import type { Building, CityLayout } from './layout.ts'
import { mascotOf } from './mascots.ts'
import type { Prop } from './props.ts'
import type { SignText } from './textSigns.ts'
import { planTraffic, trackBoxes, type Obstacle } from './trafficPlan.ts'
import { dressingOf } from './venueProps.ts'
import { FRONT_REACH } from './venueShapes.ts'

/**
 * Where the newer easter eggs stand and how big they are: the dotted house and
 * its sign, the "No deploy on Friday" signs, the roadworks and the ghosts on
 * dead code. venueProps.ts places the picture signs, and props.ts all the rest.
 *
 * The last two are not known from the names of the files. They come out of the
 * text of the files, so they can arrive some time after the city itself.
 */

/** Never more of these than this. The files with the most notes come first. */
export const MOST_ROADWORKS = 1500
export const MOST_DEAD = 1500

const NOTHING_TO_SEE: SignText = { lines: ['Nothing', 'to see here'], look: 'plain' }
const NO_DEPLOY: SignText = { lines: ['No deploy', 'on Friday'], look: 'notice' }

/** The outline of a .gitignore's house, and the sign in its front yard. */
export function dottedHouseProps(building: Building): [house: Prop, sign: Prop] {
  const base = { building: building.index, onRoof: false, y: building.baseY, turn: 0 }
  return [
    { ...base, kind: 'dotted', x: building.x, z: building.z, size: building.width },
    { ...base, kind: 'sign', x: building.x + building.width * 0.2, z: building.z + building.depth * 0.42, size: building.width * 0.52, text: NOTHING_TO_SEE },
  ]
}

/** The sign beside each rocket on a Friday. */
export function fridaySigns(rockets: readonly Prop[]): Prop[] {
  return rockets.map((rocket) => ({
    ...rocket,
    kind: 'sign',
    x: rocket.x - rocket.size * 0.95,
    z: rocket.z + rocket.size * 0.1,
    size: Math.max(rocket.size * 1.15, 0.6),
    text: NO_DEPLOY,
  }))
}

/** How many cones stand at a building with this many notes: one for a single note, five for 25 and more. */
export function conesFor(notes: number): number {
  return notes >= 25 ? 5 : notes >= 10 ? 4 : notes >= 4 ? 3 : notes >= 2 ? 2 : 1
}

/** Where the cones stand beside the sign, in signs from its middle. The order they are added in. */
const CONE_SPOTS = [0.72, -0.72, 1.04, -1.04, 1.36]

/** The cones and the sign on the ground in front of every building whose file has TODO notes. */
export function placeRoadworks(layout: CityLayout, graph: ImportGraph): { cones: Prop[]; signs: Prop[] } {
  const cones: Prop[] = []
  const signs: Prop[] = []
  const dressed = dressingOf(layout)
  const busiest = layout.buildings.filter(({ index }) => graph.todos[index] > 0).sort((a, b) => graph.todos[b.index] - graph.todos[a.index])
  for (const building of busiest.slice(0, MOST_ROADWORKS)) {
    const notes = graph.todos[building.index]
    const front = building.z + building.depth / 2
    // From the wall to the edge of the lot. The street with the traffic starts there.
    const yard = Math.max((building.lotDepth - building.depth) / 2, 0.3)
    const size = Math.min(Math.max(building.width * 0.42, 0.5), 1.5)
    // The doors and the van of a post office take all of the front, so there the roadworks go a little further out.
    const shop = dressed.get(building.index)?.pieces.find((piece) => piece.kind.endsWith('-front') && !piece.onRoof)
    const taken = shop ? shop.size * FRONT_REACH : 0
    const z = front + taken + Math.min(yard * 0.5, 0.45)
    const base = { building: building.index, onRoof: false, y: building.baseY, z, turn: 0 }
    // With two or four cones the group is even on both sides. With an odd number it moves over, so that it stays in front of the middle.
    const count = conesFor(notes)
    const x = building.x - (count % 2 === 1 ? 0.18 * size : 0)
    signs.push({ ...base, kind: 'sign', x, size, text: { lines: ['TODO', notes > 999 ? '999+' : String(notes)], look: 'roadworks' } })
    for (const spot of CONE_SPOTS.slice(0, count)) cones.push({ ...base, kind: 'cone', x: x + spot * size, z: z + 0.04 * size, size: size * 0.38 })
  }
  return { cones, signs }
}

/** The cones and the sign of one building as a box, for the camera. */
export function roadworksBox({ x, y, z, size }: Prop): Obstacle {
  return { x, z, baseY: y, width: size * 3, depth: size, height: size * 1.4 }
}

/** The camera of the tour stands about this far from the cones, in city units. */
const FROM_THE_CONES = 11
/** It is not worth looking at more files than this for one with a clear sign. */
const MOST_TRIED = 60

/**
 * The file with TODO notes that the tour goes to: the one with the most notes, of those whose
 * sign can be seen from the front. A neighbor can hide a sign. `visited` holds the files that
 * the tour has shown already. Null when no file has notes.
 */
export function roadworksToShow(layout: CityLayout, graph: ImportGraph, visited: ReadonlySet<number>): number | null {
  const tracks = trackBoxes(planTraffic(layout, graph, null, null).rail?.tracks ?? [], layout.avenue)
  const { signs } = placeRoadworks(layout, graph)
  const inSight = (sign: Prop) => {
    const box = roadworksBox(sign)
    const near = [...layout.buildings, ...tracks].filter(
      (each) => Math.abs(each.x - box.x) - each.width / 2 < FROM_THE_CONES * 2 && Math.abs(each.z - box.z) - each.depth / 2 < FROM_THE_CONES * 2,
    )
    return shareInSight(box, near, facingOf(box, layout.buildings, () => FROM_THE_CONES, tracks), FROM_THE_CONES) > 0.9
  }
  const fresh = signs.filter((sign) => !visited.has(sign.building))
  return (fresh.slice(0, MOST_TRIED).find(inSight) ?? fresh[0] ?? signs[0])?.building ?? null
}

/** A ghost over the roof of every file that nobody uses. A file that already has one because of its name gets no second. */
export function placeDeadCode(layout: CityLayout, graph: ImportGraph): Prop[] {
  const ghosts: Prop[] = []
  const dressed = dressingOf(layout)
  for (const index of graph.unused ?? []) {
    const building = layout.buildings[index]
    if (ghosts.length >= MOST_DEAD) break
    if (mascotOf(building.path) === 'ghost') continue
    const narrow = Math.min(building.width, building.depth)
    // Above the power pylon and the sign, if they are on the roof.
    const y = Math.max(building.kind === 'util' ? Math.max(narrow * 0.42, 0.36) * 1.7 : 0, dressed.get(index)?.top ?? 0)
    ghosts.push({ kind: 'ghost', building: index, x: building.x, z: building.z, onRoof: true, y, size: Math.min(Math.max(narrow * 0.55, 0.34), 2.2), turn: 0 })
  }
  return ghosts
}
