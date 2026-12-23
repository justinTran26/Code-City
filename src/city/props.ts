import type { PictureSign } from './pictureSigns.ts'
import { dottedHouseProps } from './eggProps.ts'
import { LANDMARK_KINDS, type LandmarkKind } from './landmarks.ts'
import { SLAB_THICKNESS, type Building, type CityLayout } from './layout.ts'
import { dependencyFolderOf, isAgentFile, MASCOT_KINDS, mascotOf, type MascotKind } from './mascots.ts'
import type { SignText } from './textSigns.ts'
import { dressingOf, type Dressing } from './venueProps.ts'
import { FULL_VENUES, type FullVenue, type VenuePiece } from './venueShapes.ts'
import { WATER_LINE } from './whaleShape.ts'

/**
 * The objects that make each kind of file recognizable from a distance:
 *
 *   tree   in every park, because parks are documentation
 *   pylon  a power pylon on the roof of every utility file (the city's utilities)
 *   tools  a crossed hammer and wrench on the roof of every script or tooling file (a workshop)
 *   flag   a pennant on the roof of every example, demo or template file (a show home)
 *   crane  a tower crane over every folder that is mostly tests, which the
 *          city draws as a building site
 *   cabin  the site office at the foot of each crane: two stacked cabins
 *
 * The easter-egg mascots (a whale by a Dockerfile, an alien in every Markdown
 * park: see mascots.ts) are placed here as well. The picture signs that make a
 * building a hospital, a train station and the like are placed by venueProps.ts,
 * and the other easter eggs (a dotted house for a .gitignore and so on) by
 * eggProps.ts.
 *
 * Landmark buildings (the library for a README, the courthouse for a LICENSE
 * and so on, see landmarks.ts) are placed here too: each is one shape standing
 * on its file's lot.
 *
 * This file only decides where they go and how big they are. RoofProps.tsx draws them.
 */

/** What the few venues with more than a sign are drawn with: "bank-front" and "bank-figure". */
export type VenuePropKind = `${FullVenue}-${VenuePiece}`

/**
 * The easter eggs with a place and a shape of their own (see eggProps.ts and
 * eggShapes.ts): the outline of a .gitignore's house, the pad and the flame of a
 * rocket, the pool of a whale that is not at a dock, a traffic cone, a small sign with words on it, and a big sign with a
 * picture on it (see pictureSigns.ts).
 */
export type EggPropKind = 'dotted' | 'pad' | 'flame' | 'pool' | 'cone' | 'sign' | 'pictureSign'

export type PropKind = 'tree' | 'pylon' | 'tools' | 'flag' | 'crane' | 'cabin' | LandmarkKind | MascotKind | VenuePropKind | EggPropKind

/** Which venue a prop kind is a piece of, and which piece. Null for every other kind of prop. */
export function venuePiece(kind: PropKind): { venue: FullVenue; piece: VenuePiece } | null {
  const [venue, piece] = kind.split('-')
  return piece === 'front' || piece === 'figure' ? { venue: venue as FullVenue, piece } : null
}

export type Prop = {
  kind: PropKind
  building: number // the file it belongs to. It hides when that file is filtered out
  x: number
  z: number
  /** True: it stands on its building's roof. False: it stands on the ground at height `y`. */
  onRoof: boolean
  /** Height above the ground, or above the roof when `onRoof` is set. */
  y: number
  size: number // one unit of the shape is this many city units
  turn: number // which way it faces, in radians
  /** What is written on it. Only for the kind "sign". */
  text?: SignText
  /** What it shows. Only for the kind "pictureSign". */
  board?: PictureSign
}

const MOST_CRANES = 60
/** Past this many, further parks go without trees: a docs-heavy repo would otherwise draw tens of thousands. */
const MOST_TREES = 6000
const MOST_FLAGS = 6000
export const CRANE_MIN_FILES = 4
/** No more than this many of one mascot. Only Markdown's aliens ever get near it. */
export const MOST_OF_A_MASCOT = 1500

/** How big the whale is at a dock, as a share of the dock. */
const DOCK_WHALE = 0.58

/** Where the aliens stand in a Markdown park, clear of its trees, as shares of its width and depth. */
const ALIEN_SPOTS: [x: number, z: number][] = [
  [0.27, 0.27],
  [-0.3, 0.08],
  [0.04, -0.31],
]

/** The mascots of one file: where they stand and how big they are. Most files have none. */
function mascotsOf(building: Building, dressing: Dressing | undefined): Prop[] {
  const kind = mascotOf(building.path)
  if (!kind) return []
  const narrow = Math.min(building.width, building.depth)
  const base = { building: building.index, kind, onRoof: true, y: 0, turn: 0 }

  if (kind === 'whale') {
    // In the water at the front of the dock. Its head comes a little toward you.
    if (building.landmark === 'dock') {
      const size = building.width * DOCK_WHALE
      return [{ ...base, onRoof: false, y: building.baseY + building.width * 0.03 - size * WATER_LINE, x: building.x + building.width * 0.02, z: building.z + building.width * 0.25, size, turn: -0.12 }]
    }
    // Anywhere else it has a pool of its own, wide enough to need more room than the other mascots.
    if (building.landmark) return [{ ...base, onRoof: false, y: building.baseY, x: building.x + building.width * 0.33, z: building.z + building.depth * 0.43, size: building.width * 0.22 }]
    return [{ ...base, x: building.x + building.width * (dressing ? 0.3 : 0.18), z: building.z + building.depth * (dressing ? 0.34 : 0.24), size: Math.min(narrow * (dressing ? 0.24 : 0.38), 2.2) }]
  }
  if (building.landmark) {
    // The landmark's own shape fills the lot, so its mascot waits at the front corner, on the ground.
    return [{ ...base, onRoof: false, y: building.baseY, x: building.x + building.width * 0.42, z: building.z + building.depth * 0.46, size: Math.min(Math.max(building.width * 0.24, 0.3), 1.6) }]
  }
  if (kind === 'alien') {
    // One alien, or three for the files that give AI agents their instructions. They stand on the lawn, or on the roof of anything taller.
    // A park with a sign in the middle has room for one, in the front corner.
    const crowd = isAgentFile(building.path) && !dressing ? 3 : 1
    const size = Math.min(Math.max(narrow * (building.kind === 'docs' ? 0.2 : 0.26), 0.22), 1.2)
    return (dressing && building.kind === 'docs' ? [DRESSED_ALIEN_SPOT] : ALIEN_SPOTS.slice(0, crowd)).map(([offsetX, offsetZ], spot) => ({
      ...base,
      x: building.x + offsetX * building.width,
      z: building.z + offsetZ * building.depth,
      size: size * (1 - spot * 0.12),
      // Each looks a slightly different way.
      turn: (vary(building.index * 5 + spot) - 0.5) * 1.2,
    }))
  }
  // A ghost hovers over the middle of the roof, higher if there is a sign.
  if (kind === 'ghost') return [{ ...base, x: building.x, z: building.z, y: dressing?.top ?? 0, size: Math.min(Math.max(narrow * 0.55, 0.34), 2.2) }]
  // Everything else stands at the front corner, clear of whatever marks the roof already. Beside a sign there is less room.
  const size = dressing ? Math.min(narrow * 0.36, building.width * 0.3) : narrow * 0.42
  return [{ ...base, x: building.x + building.width * (dressing ? 0.33 : 0.2), z: building.z + building.depth * (dressing ? 0.34 : 0.2), size: Math.min(Math.max(size, 0.34), 2.2) }]
}

/** A repeatable number from 0 to 1, so props vary a little but a city always looks the same. */
function vary(seed: number): number {
  const value = Math.sin(seed * 12.9898 + 4.1) * 43758.5453
  return value - Math.floor(value)
}

/** Where up to three trees stand in a park, as shares of its width and depth from the center. */
const TREE_SPOTS: [x: number, z: number][][] = [
  [[0.12, -0.1]],
  [
    [-0.24, -0.16],
    [0.22, 0.18],
  ],
  [
    [-0.27, -0.2],
    [0.26, -0.06],
    [-0.04, 0.24],
  ],
]

/** With a picture sign in the middle of the park, the trees stand in the back corners and the alien in the front one. */
const DRESSED_TREE_SPOTS: [x: number, z: number][] = [
  [-0.38, -0.32],
  [0.38, -0.32],
]
const DRESSED_ALIEN_SPOT: [x: number, z: number] = [0.37, 0.3]

export function placeProps(layout: CityLayout): Record<PropKind, Prop[]> {
  const { buildings, districts } = layout
  const venueKinds = FULL_VENUES.flatMap((venue): VenuePropKind[] => [`${venue}-front`, `${venue}-figure`])
  const kinds: PropKind[] = ['tree', 'pylon', 'tools', 'flag', 'crane', 'cabin', 'dotted', 'pad', 'flame', 'pool', 'cone', 'sign', 'pictureSign', ...LANDMARK_KINDS, ...MASCOT_KINDS, ...venueKinds]
  const dressed = dressingOf(layout)
  const props = Object.fromEntries(kinds.map((kind) => [kind, [] as Prop[]])) as Record<PropKind, Prop[]>

  for (const building of buildings) {
    const narrow = Math.min(building.width, building.depth)
    const base = { building: building.index, x: building.x, z: building.z, onRoof: true, y: 0 }

    const dressing = dressed.get(building.index)
    for (const piece of dressing?.pieces ?? []) props[piece.kind].push(piece)

    for (const mascot of mascotsOf(building, dressing)) {
      const list = props[mascot.kind]
      if (list.length >= MOST_OF_A_MASCOT) continue
      list.push(mascot)
      // A rocket flies now and then. Its pad stays, and its flame comes and goes.
      if (mascot.kind === 'whale' && building.landmark !== 'dock') props.pool.push({ ...mascot, kind: 'pool' })
      if (mascot.kind === 'rocket') {
        props.pad.push({ ...mascot, kind: 'pad' })
        props.flame.push({ ...mascot, kind: 'flame' })
      }
    }

    if (building.landmark) {
      // The landmark's shape stands in for the whole building, so nothing else goes on it.
      props[building.landmark].push({ ...base, kind: building.landmark, onRoof: false, y: building.baseY, size: building.width, turn: 0 })
      continue
    }
    if (building.dotted) {
      const [house, sign] = dottedHouseProps(building)
      props.dotted.push(house)
      props.sign.push(sign)
      continue
    }

    if (building.kind === 'docs') {
      if (props.tree.length >= MOST_TREES) continue
      // Bigger parks get more trees, up to three.
      const count = narrow < 1.6 ? 1 : Math.min(3, Math.max(1, Math.round((building.width * building.depth) / 12)))
      const spots = dressing ? DRESSED_TREE_SPOTS : TREE_SPOTS[count - 1]
      spots.forEach(([offsetX, offsetZ], spot) => {
        const seed = building.index * 3 + spot
        props.tree.push({
          ...base,
          kind: 'tree',
          x: building.x + offsetX * building.width,
          z: building.z + offsetZ * building.depth,
          size: Math.max(narrow * 0.15, 0.22) * (0.85 + 0.3 * vary(seed)),
          turn: vary(seed + 0.5) * Math.PI,
        })
      })
    } else if (building.kind === 'util') {
      // Half face one way and half the other, so a row of them is not a row of clones.
      const turn = vary(building.index) > 0.5 ? Math.PI / 2 : 0
      props.pylon.push({ ...base, kind: 'pylon', size: Math.max(narrow * 0.42, 0.36), turn })
    } else if (building.kind === 'tool') {
      const turn = vary(building.index) > 0.5 ? Math.PI / 2 : 0
      props.tools.push({ ...base, kind: 'tools', size: Math.max(narrow * 0.4, 0.36), turn })
    } else if (building.kind === 'example' && props.flag.length < MOST_FLAGS) {
      // The flag stands at a corner of the roof and flies toward the middle.
      props.flag.push({ ...base, kind: 'flag', x: building.x - building.width * 0.3, z: building.z + building.depth * 0.3, size: Math.max(narrow * 0.5, 0.4), turn: 0 })
    }
  }

  // One crane for each folder that is mostly tests, biggest folders first.
  const sites = new Map<string, { tallest: number; building: number }>()
  for (const district of districts) {
    if (district.zone === 'test' && district.zoneEdge && district.fileCount >= CRANE_MIN_FILES) {
      sites.set(district.path, { tallest: 0, building: -1 })
    }
  }
  if (sites.size > 0) {
    for (const building of buildings) {
      if (building.kind !== 'test') continue
      // Every folder this file is inside, from its own outwards.
      for (let folder = building.dir; folder !== ''; folder = folder.slice(0, Math.max(folder.lastIndexOf('/'), 0))) {
        const site = sites.get(folder)
        if (site && (site.building === -1 || building.height > site.tallest)) {
          site.tallest = building.height
          site.building = building.index
        }
      }
    }
    const chosen = districts
      .filter((district) => (sites.get(district.path)?.building ?? -1) !== -1)
      .sort((a, b) => b.fileCount - a.fileCount)
      .slice(0, MOST_CRANES)
    for (const district of chosen) {
      const site = sites.get(district.path)!
      const inset = Math.min(1.1, district.width * 0.2, district.depth * 0.2)
      const x = district.x - district.width / 2 + inset
      const z = district.z - district.depth / 2 + inset
      props.crane.push({
        kind: 'crane',
        building: site.building,
        x,
        z,
        onRoof: false,
        y: district.y + SLAB_THICKNESS / 2,
        // Tall enough for its arm to clear the tallest building on the site, but never out of scale with the site itself.
        size: Math.max(Math.min(site.tallest * 1.3 + 2, Math.max(district.width, district.depth) * 0.7, layout.maxHeight * 0.9), 5),
        // The arm points across the site, toward its far corner.
        turn: Math.atan2(-(district.z - z), district.x - x),
      })
      // The site office sits at the foot of the crane, along the fence.
      props.cabin.push({ kind: 'cabin', building: site.building, x: x + inset * 0.75, z, onRoof: false, y: district.y + SLAB_THICKNESS / 2, size: Math.min(Math.max(inset * 0.8, 0.45), 0.9), turn: 0 })
    }
  }

  // One black hole over each folder of committed dependencies, above its tallest building.
  const holes = new Map<string, Building>()
  for (const building of buildings) {
    const folder = dependencyFolderOf(building.path)
    if (!folder) continue
    const tallest = holes.get(folder)
    if (!tallest || building.height > tallest.height) holes.set(folder, building)
  }
  for (const [folder, tallest] of holes) {
    // A folder that holds only one other folder is merged with it: "vendor/github.com".
    const district = districts.find((candidate) => candidate.path === folder) ?? districts.find((candidate) => candidate.path.startsWith(`${folder}/`))
    if (!district) continue
    const size = Math.min(Math.max(Math.min(district.width, district.depth) * 0.5, 1.5), layout.size * 0.12)
    props.blackhole.push({ kind: 'blackhole', building: tallest.index, x: district.x, z: district.z, onRoof: false, y: tallest.baseY + tallest.height + size * 0.9, size, turn: 0 })
  }

  return props
}
