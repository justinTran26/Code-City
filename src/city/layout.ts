import { hierarchy, treemap, type HierarchyNode, type HierarchyRectangularNode } from 'd3-hierarchy'
import type { CityNode } from '../types.ts'
import { DOTTED_HOUSE, isDottedHouse } from './dottedHouse.ts'
import { findStarterFolders, folderKind, kindOf, type FileKind } from './fileKinds.ts'
import { isManifest, landmarkOf, landmarkRank, LANDMARKS, projectOf, type LandmarkKind } from './landmarks.ts'
import { estimateLines, isProgrammingLanguage, languageOf, type Language } from './languages.ts'
import { findSectors, type SectorInfo } from './sectors.ts'

/**
 * Turns a file tree into positions for a 3D city.
 *
 * How it works: a "treemap" splits a square into nested rectangles, one per
 * folder, then one per file. Folder rectangles become districts (flat slabs)
 * and file rectangles become building lots.
 *
 * World axes: x and z are the ground, y is up. The city is centered on 0,0.
 * The default camera looks from the +z side, so "front" means larger z.
 */

export type Building = {
  index: number // position in CityLayout.buildings
  path: string
  name: string
  dir: string // path of the district it stands in
  language: Language
  kind: FileKind // code, test, docs and so on. Decides what is drawn: see fileKinds.ts
  /** Set for the few files every developer knows by name (README, LICENSE, package.json...). It then has a building all of its own: see landmarks.ts */
  landmark: LandmarkKind | null
  /** True for a .gitignore, whose house is only a dotted outline: see dottedHouse.ts */
  dotted: boolean
  sector: number | null // the service or package it belongs to, as a position in CityLayout.sectors
  sizeBytes: number
  /** Lines of code, estimated from the file's size (see languages.ts). Null for images and other assets, which have none. */
  lines: number | null
  x: number // center
  z: number // center
  width: number
  depth: number
  height: number
  lotWidth: number // the ground set aside for this file. The building covers part of it
  lotDepth: number
  baseY: number // top of the district slab it stands on
}

export type District = {
  index: number // position in CityLayout.districts
  path: string
  name: string
  level: number // 0 = whole repo, 1 = top-level folder, ...
  x: number
  z: number
  width: number
  depth: number
  y: number // center of the slab
  fileCount: number // files anywhere inside, including sub-folders
  sizeBytes: number // total size of those files
  labelHeight: number // height of the name strip along the front edge, 0 = no label
  sector: number | null // the service or package this folder is, or is inside
  isSector: boolean // true for the one folder that is the whole service or package
  /** Set for the folders every repo has (tests, docs, styles, utils, scripts...) and the folders inside them. */
  zone: FileKind | null
  zoneEdge: boolean // true for the outermost folder of a zone, which gets the zone's border
}

/** One service, app or package of the repo. See sectors.ts for how they are found. */
export type Sector = SectorInfo & {
  index: number // position in CityLayout.sectors
  district: number // the folder that is this sector, as a position in CityLayout.districts
  color: string
  fileCount: number
  sizeBytes: number
}

export type LanguageStat = { language: Language; count: number; sizeBytes: number }

export type CityLayout = {
  size: number // side length of the square city
  avenue: number // width of the roads between top-level districts
  maxHeight: number // height of the tallest possible building
  totalBytes: number
  buildings: Building[]
  districts: District[]
  languages: LanguageStat[] // languages present, most files first
  /** How many buildings are drawn as each kind. Landmarks are counted under `landmarks` instead, so the two add up to every file. */
  kinds: Record<FileKind, number>
  landmarks: Partial<Record<LandmarkKind, number>> // how many of each landmark the city has
  sectors: Sector[] // the repo's services and packages, biggest first. Empty for a single-project repo
}

const LOT_SIZE = 5 // ground units per file, before padding
const STREET = 0.9 // gap between neighbors
export const DISTRICT_EDGE = 1.1 // gap between a district's edge and its contents
const LOT_FILL = 0.78 // how much of its lot a building covers
const MIN_HEIGHT = 0.5
const TARGET_FOOTPRINT = 2.6 // grow the city until even the narrower lots fit a building this wide
const MAX_ASPECT = 2 // longest allowed building shape, length to width
const SMALLEST_FOOTPRINT = 0.6 // no building is ever thinner than this
const SMALLEST_LOT = SMALLEST_FOOTPRINT * 1.25 // no lot is thinner than this, so a building never reaches past its own ground
const ROOM_ATTEMPTS = 40 // how often to give squeezed files more ground and lay the city out again
const MORE_ROOM = 1.35 // how much more ground a squeezed file gets each time
const PARK_FILL = 0.92 // parks and warehouses spread over nearly the whole lot
const WIDE_ASPECT = 2.5 // longest allowed park or warehouse, length to width
export const PARK_HEIGHT = 0.14 // a park is a thin green pad
const BILLBOARD_HEIGHT = 2.0 // a billboard is a thin upright board, the same height whatever the file's size
const BILLBOARD_THICKNESS = 0.16
const LANDMARK_FILL = 0.94 // a landmark takes up nearly its whole lot
const LANDMARK_HEIGHT_CAP = 0.5 // a landmark is never taller than this share of the tallest tower
const DATA_HEIGHT_CAP = 0.4 // files that are not source code never rise above this share of the tallest tower
const ZONE_MIN_FILES = 3 // a tests folder with one file in it does not need a fence
const WAREHOUSE_HEIGHT = 0.3 // a warehouse is this fraction of the tower it would have been...
const WAREHOUSE_MIN_HEIGHT = 0.7
const WAREHOUSE_SQUAT = 0.55 // ...and never taller than this fraction of its narrower side
export const SLAB_THICKNESS = 0.25

const LABEL_MIN_FILES = 2 // folders with fewer files get no name strip
export const LABEL_GAP = 0.35 // space above and below the name inside its strip
const SECTOR_LABEL_SCALE = 1.7 // a sector's name is written this much bigger than a folder's
const ZONE_SHARE = 0.5 // a folder called "tests" is only a test zone if at least this share of its files are tests
/** Every sector's border and sign are this pale blue-white. Color is kept for one meaning only: the language. */
export const SECTOR_COLOR = '#dfe7f7'
const CONFIG_HEIGHT = 1.0 // a control box is a low cabinet, whatever is in the file

/**
 * How tall a folder's name is written on the ground. Bigger folders get bigger
 * names, so the top-level districts are readable from far away.
 */
function labelHeightFor(node: HierarchyNode<CityNode>, files: number, isSector: boolean): number {
  if (node.depth === 0 || node.data.kind !== 'dir') return 0
  if (files < LABEL_MIN_FILES && !isSector) return 0
  const height = Math.min(Math.max(Math.sqrt(files) * LOT_SIZE * 0.12, 1.3), 48)
  return isSector ? Math.max(height * SECTOR_LABEL_SCALE, 2.4) : height
}

/** Avenues between top-level districts get wider as the city grows, so they stay visible from far away. */
function avenueWidth(size: number): number {
  return Math.min(Math.max(size * 0.014, 1.8), 8)
}

/** The road around the folders inside a district at this depth. Depth 0 is the whole repo. */
export function streetWidth(depth: number, avenue: number): number {
  if (depth === 0) return avenue
  if (depth === 1) return Math.max(STREET, avenue * 0.5)
  return STREET
}

/**
 * `block` is the invisible group that holds the files at the top of the repo
 * (see buildCityLayout). It gets ordinary streets inside and no edge or name.
 */
function runTreemap(
  root: HierarchyNode<CityNode>,
  size: number,
  block: CityNode | null,
  labelHeight: (node: HierarchyNode<CityNode>) => number,
): HierarchyRectangularNode<CityNode> {
  const avenue = avenueWidth(size)
  // The city's outer edge needs room for a ring road. Other districts only need a curb.
  const edge = (node: HierarchyNode<CityNode>) => {
    if (node.data === block) return 0
    return node.depth === 0 ? Math.max(DISTRICT_EDGE, avenue * 0.6) : DISTRICT_EDGE
  }
  return treemap<CityNode>()
    .size([size, size])
    .paddingInner((node) => (node.data === block ? STREET : streetWidth(node.depth, avenue)))
    .paddingTop(edge)
    .paddingLeft(edge)
    .paddingRight(edge)
    // Extra room along the front edge of each district for its name.
    .paddingBottom((node) => (node.data === block ? 0 : Math.max(edge(node), labelHeight(node) + LABEL_GAP * 2)))
    .round(false)(root)
}

/**
 * A folder's edge, its name and its streets take ground before its files get
 * any. In a small folder beside a huge one that can be all the ground there
 * is, and its buildings would end up on top of each other. So files that came
 * out too thin get a bigger share, until every one of them has room to stand.
 */
function giveRoom(
  root: HierarchyNode<CityNode>,
  layOut: () => HierarchyRectangularNode<CityNode>,
): HierarchyRectangularNode<CityNode> {
  let laidOut = layOut()
  const share = new Map<CityNode, number>()
  for (let attempt = 0; attempt < ROOM_ATTEMPTS; attempt++) {
    const squeezed = laidOut.leaves().filter((leaf) => leaf.data.kind === 'file' && Math.min(leaf.x1 - leaf.x0, leaf.y1 - leaf.y0) < SMALLEST_LOT)
    if (squeezed.length === 0) break
    for (const leaf of squeezed) share.set(leaf.data, (share.get(leaf.data) ?? 1) * MORE_ROOM)
    root.sum((node) => (node.kind === 'file' ? (share.get(node) ?? 1) : 0))
    laidOut = layOut()
  }
  return laidOut
}

/** Width and depth of every file's lot, with negative sizes (squeezed-out lots) as zero. */
function lotSizes(laidOut: HierarchyRectangularNode<CityNode>): { width: number; depth: number }[] {
  return laidOut
    .leaves()
    .filter((leaf) => leaf.data.kind === 'file')
    .map((leaf) => ({ width: Math.max(0, leaf.x1 - leaf.x0), depth: Math.max(0, leaf.y1 - leaf.y0) }))
}

/** The value a given fraction of the way through a list, once sorted. 0.5 is the median. */
function percentile(values: number[], fraction: number): number | undefined {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length * fraction)]
}

/**
 * The ground a building covers. It follows the shape of its lot, but is never
 * more than twice as long as it is wide, and never larger than the standard area.
 */
function footprintFor(lotWidth: number, lotDepth: number, standardArea: number): { width: number; depth: number } {
  let width = Math.max(0, lotWidth) * LOT_FILL
  let depth = Math.max(0, lotDepth) * LOT_FILL
  width = Math.min(width, depth * MAX_ASPECT)
  depth = Math.min(depth, width * MAX_ASPECT)
  const area = width * depth
  if (area > standardArea) {
    const shrink = Math.sqrt(standardArea / area)
    width *= shrink
    depth *= shrink
  }
  return { width: Math.max(width, SMALLEST_FOOTPRINT), depth: Math.max(depth, SMALLEST_FOOTPRINT) }
}

/**
 * Parks and warehouses are low and wide: they fill their lot instead of
 * standing in the middle of it. Very long, thin lots (common for files at the
 * top of a big repo) are trimmed, so nothing ends up as a sliver.
 */
function wideFootprintFor(lotWidth: number, lotDepth: number): { width: number; depth: number } {
  let width = Math.max(0, lotWidth) * PARK_FILL
  let depth = Math.max(0, lotDepth) * PARK_FILL
  width = Math.min(width, depth * WIDE_ASPECT)
  depth = Math.min(depth, width * WIDE_ASPECT)
  return { width: Math.max(width, SMALLEST_FOOTPRINT), depth: Math.max(depth, SMALLEST_FOOTPRINT) }
}

export function buildCityLayout(tree: CityNode): CityLayout {
  // Every file gets the same ground area, except where that leaves it no room
  // to stand (see giveRoom). Height carries the size.
  // Inside a folder, sub-folders come first (biggest first), then files from
  // largest to smallest, so tall buildings stand together.
  //
  // Files at the top of the repo (README, LICENSE, package.json...) are laid
  // out together as one block, as if they shared a folder. Otherwise each one
  // would be ringed by full-width avenues, which in a big city squeezes them
  // into slivers. The block is only for the layout: it is not drawn, and its
  // files still belong to the repo's top level.
  const topFiles = (tree.children ?? []).filter((child) => child.kind === 'file')
  const topFolders = (tree.children ?? []).filter((child) => child.kind === 'dir')
  const block: CityNode | null =
    topFiles.length > 1 && topFolders.length > 0 ? { path: tree.path, name: '', kind: 'dir', children: topFiles } : null

  const root = hierarchy(tree, (node) => (block && node === tree ? [...topFolders, block] : node.children))
    .sum((node) => (node.kind === 'file' ? 1 : 0))
    .sort(
      (a, b) => (b.value ?? 0) - (a.value ?? 0) || (b.data.sizeBytes ?? 0) - (a.data.sizeBytes ?? 0),
    )

  // Files inside every folder. Kept apart from the ground shares, which giveRoom changes.
  const filesInside = new Map<CityNode, number>()
  root.each((node) => {
    filesInside.set(node.data, node.value ?? 0)
  })
  const filesIn = (node: HierarchyNode<CityNode>) => filesInside.get(node.data) ?? 0

  // Total bytes inside every folder, for the details panel.
  const bytesInside = new Map<CityNode, number>()
  root.eachAfter((node) => {
    const own = node.data.kind === 'file' ? (node.data.sizeBytes ?? 0) : 0
    const inChildren = (node.children ?? []).reduce((sum, child) => sum + (bytesInside.get(child.data) ?? 0), 0)
    bytesInside.set(node.data, own + inChildren)
  })

  // Which folder is each service or package? Folder chains are merged
  // ("packages/api/src"), so a sector's folder is the first one at or below its path.
  const sectorInfos = findSectors(root.leaves().map((leaf) => leaf.data.path))
  const sectorIndex = new Map(sectorInfos.map((sector, index) => [sector.path, index]))
  // Walks up from the path one folder at a time, so the cost does not grow with the number of sectors.
  const sectorOf = (path: string): number => {
    for (let at = path; at !== ''; at = at.slice(0, Math.max(at.lastIndexOf('/'), 0))) {
      const found = sectorIndex.get(at)
      if (found !== undefined) return found
    }
    return -1
  }
  const sectorFolderOf = new Map<number, CityNode>()
  const sectorFolders = new Set<CityNode>()
  root.eachBefore((node) => {
    if (node.data.kind !== 'dir' || node.data === block || node.depth === 0) return
    const sector = sectorOf(node.data.path)
    if (sector === -1 || sectorFolderOf.has(sector)) return
    sectorFolderOf.set(sector, node.data)
    sectorFolders.add(node.data)
  })

  const fileCount = root.value ?? 0
  let size = Math.max(Math.sqrt(fileCount) * LOT_SIZE, LOT_SIZE * 2)
  const labelHeight = (node: HierarchyNode<CityNode>) => labelHeightFor(node, filesIn(node), sectorFolders.has(node.data))
  const layOut = () => runTreemap(root, size, block, labelHeight)
  let laidOut = layOut()
  // Deeply nested repos spend a lot of ground on streets. If the narrower lots
  // (10th percentile) came out too thin, give the city more room and lay it out again.
  const narrowLot = () =>
    (percentile(lotSizes(laidOut).map((lot) => Math.min(lot.width, lot.depth)), 0.1) ?? LOT_SIZE) * LOT_FILL
  for (let attempt = 0; attempt < 4 && narrowLot() < TARGET_FOOTPRINT; attempt++) {
    size *= Math.min(1.6, (TARGET_FOOTPRINT / Math.max(narrowLot(), 0.01)) * 1.03)
    laidOut = layOut()
  }
  laidOut = giveRoom(root, layOut)

  // Nested folders lose ground to streets, so their lots are smaller. To keep
  // buildings comparable, no building covers more ground than a typical
  // (median) lot allows. Buildings on smaller lots are simply smaller.
  const standardArea =
    (percentile(lotSizes(laidOut).map((lot) => lot.width * lot.depth), 0.5) ?? LOT_SIZE * LOT_SIZE) * LOT_FILL ** 2

  const half = size / 2
  // A building's height is its file's length in lines of code, not its size
  // in bytes: an SVG or a photo is many bytes and no code at all. Heights are
  // measured against the longest file that is drawn as a tower. Parks,
  // warehouses and billboards are low whatever their size, so a huge
  // changelog, lockfile or image never makes the real code look short.
  const kinds = new Map<CityNode, FileKind>()
  const starters = findStarterFolders(laidOut.leaves().map((leaf) => leaf.data.path))
  for (const leaf of laidOut.leaves()) if (leaf.data.kind === 'file') kinds.set(leaf.data, kindOf(leaf.data.path, starters))
  const isTower = (kind: FileKind | undefined) => kind !== 'docs' && kind !== 'generated' && kind !== 'asset' && kind !== 'config'
  const linesOf = (leaf: HierarchyRectangularNode<CityNode>) =>
    estimateLines(leaf.data.sizeBytes ?? 0, languageOf(leaf.data.name)) ?? 0
  // Landmarks: the well-known files that get a building of their own, always the same size.
  // The top of a project is the repo itself, each sector, and any workspace folder above a sector that has its own manifest.
  const withManifest = new Set<string>()
  for (const leaf of laidOut.leaves()) {
    if (leaf.data.kind === 'file' && isManifest(leaf.data.name)) withManifest.add(leaf.data.path.slice(0, -leaf.data.name.length - 1))
  }
  const projectRoots = new Set([''])
  for (const sector of sectorInfos) {
    projectRoots.add(sector.path)
    const parts = sector.path.split('/')
    for (let depth = 1; depth < parts.length; depth++) {
      const above = parts.slice(0, depth).join('/')
      if (withManifest.has(above)) projectRoots.add(above)
    }
  }
  // One of each landmark per project. With three config files, the best-known one is the
  // control room and the other two are ordinary control boxes beside it.
  const best = new Map<string, { node: CityNode; rank: number }>()
  for (const leaf of laidOut.leaves()) {
    const landmark = leaf.data.kind === 'file' ? landmarkOf(leaf.data.path, projectRoots) : null
    if (!landmark) continue
    const project = projectOf(leaf.data.path, projectRoots)
    const key = `${landmark} ${project}`
    const rank = landmarkRank(landmark, leaf.data.path, project)
    const holder = best.get(key)
    if (!holder || rank < holder.rank || (rank === holder.rank && leaf.data.path < holder.node.path)) best.set(key, { node: leaf.data, rank })
  }
  const landmarks = new Map<CityNode, LandmarkKind>()
  for (const [key, { node }] of best) landmarks.set(node, key.slice(0, key.indexOf(' ')) as LandmarkKind)
  const towers = laidOut.leaves().filter((leaf) => isTower(kinds.get(leaf.data)) && !landmarks.has(leaf.data))
  // The scale is set by real source code when there is any. A 700 KB JSON or
  // Markdown data file is long, but it is not what "the longest file" means.
  const written = towers.filter((leaf) => isProgrammingLanguage(languageOf(leaf.data.name)))
  const scaleBy = written.length > 0 ? written : towers.length > 0 ? towers : laidOut.leaves()
  const maxLines = Math.max(1, ...scaleBy.map(linesOf))
  // The tallest building grows with the city, but more slowly than its width,
  // so big repos do not turn into a field of needles.
  const maxHeight = 12 * (size / 30) ** 0.75

  const buildings: Building[] = []
  const districts: District[] = []
  const languageStats = new Map<string, LanguageStat>()
  const kindCounts: Record<FileKind, number> = { code: 0, test: 0, docs: 0, style: 0, util: 0, tool: 0, config: 0, example: 0, generated: 0, asset: 0 }

  // Zones: the folders every developer knows by name. A folder called "tests"
  // is a test zone, "utils" a utilities zone and so on, and the folders inside
  // it belong to the same zone. The name has to match what is inside: a
  // "tests" folder that is mostly something else is not a zone.
  const kindsInside = new Map<CityNode, Map<FileKind, number>>()
  laidOut.eachAfter((node) => {
    const inside = new Map<FileKind, number>()
    if (node.data.kind === 'file') inside.set(kinds.get(node.data) ?? 'code', 1)
    for (const child of node.children ?? []) {
      for (const [kind, count] of kindsInside.get(child.data) ?? []) inside.set(kind, (inside.get(kind) ?? 0) + count)
    }
    kindsInside.set(node.data, inside)
  })
  const zones = new Map<CityNode, FileKind | null>()
  laidOut.eachBefore((node) => {
    if (node.data.kind !== 'dir' || node.depth === 0 || node.data === block) return
    // A folder's own name wins over the zone it sits in: `css/__tests__` is a test zone.
    const inherited = node.parent ? (zones.get(node.parent.data) ?? null) : null
    const zone = folderKind(node.data.name) ?? inherited
    const inside = kindsInside.get(node.data)
    // Snapshots are generated, but in a tests folder they are part of the tests. So are the pictures in a docs folder.
    const alsoCounts = zone === 'test' ? 'generated' : zone === 'docs' ? 'asset' : null
    const matching = zone ? (inside?.get(zone) ?? 0) + (alsoCounts ? (inside?.get(alsoCounts) ?? 0) : 0) : 0
    const files = filesIn(node)
    zones.set(node.data, files >= ZONE_MIN_FILES && matching / Math.max(files, 1) >= ZONE_SHARE ? zone : null)
  })
  const sectorDistrict = new Map<number, number>()

  for (const node of laidOut.descendants()) {
    const width = node.x1 - node.x0
    const depth = node.y1 - node.y0
    const x = (node.x0 + node.x1) / 2 - half
    const z = (node.y0 + node.y1) / 2 - half

    if (node.data === block) continue // only there to group the top-level files
    // How many folders deep this is, not counting the invisible block.
    const level = node.parent?.data === block ? node.depth - 1 : node.depth

    if (node.data.kind === 'dir') {
      if (width <= 0 || depth <= 0) continue // squeezed to nothing, or an empty folder
      districts.push({
        index: districts.length,
        path: node.data.path,
        name: node.data.name,
        level: node.depth,
        x,
        z,
        width,
        depth,
        y: node.depth * SLAB_THICKNESS + SLAB_THICKNESS / 2,
        fileCount: filesIn(node),
        sizeBytes: bytesInside.get(node.data) ?? 0,
        labelHeight: labelHeight(node),
        sector: sectorOf(node.data.path) === -1 ? null : sectorOf(node.data.path),
        isSector: sectorFolders.has(node.data),
        zone: node.depth === 0 ? null : (zones.get(node.data) ?? null),
        zoneEdge:
          node.depth > 0 &&
          zones.get(node.data) != null &&
          (node.parent === null || node.parent.depth === 0 || zones.get(node.parent.data) !== zones.get(node.data)),
      })
      if (sectorFolders.has(node.data)) sectorDistrict.set(sectorOf(node.data.path), districts.length - 1)
      continue
    }

    const sizeBytes = node.data.sizeBytes ?? 0
    const language = languageOf(node.data.name)
    const lines = estimateLines(sizeBytes, language)
    // Square root keeps very long files tall without flattening everything else.
    const towerHeight = Math.max(MIN_HEIGHT, maxHeight * Math.sqrt((lines ?? 0) / maxLines))
    const kind = kinds.get(node.data) ?? 'code'
    let footprint = footprintFor(width, depth, standardArea)
    // Data and text files (JSON, YAML, Markdown...) can be huge without being code, so they stop well short of the skyline.
    let height = Math.min(towerHeight, isProgrammingLanguage(language) ? maxHeight : maxHeight * DATA_HEIGHT_CAP)
    if (kind === 'docs') {
      footprint = wideFootprintFor(width, depth)
      height = PARK_HEIGHT
    } else if (kind === 'config') {
      height = CONFIG_HEIGHT
    } else if (kind === 'generated') {
      footprint = wideFootprintFor(width, depth)
      const squat = Math.min(footprint.width, footprint.depth) * WAREHOUSE_SQUAT
      height = Math.max(WAREHOUSE_MIN_HEIGHT, Math.min(towerHeight * WAREHOUSE_HEIGHT, squat))
    } else if (kind === 'asset') {
      // A billboard: a thin board across the lot, facing the front of the city.
      const lot = wideFootprintFor(width, depth)
      footprint = { width: lot.width, depth: Math.min(BILLBOARD_THICKNESS, lot.depth) }
      height = Math.min(BILLBOARD_HEIGHT, Math.max(lot.width * 0.75, 0.6))
    }
    const landmark = landmarks.get(node.data) ?? null
    if (landmark) {
      // A landmark is a square that nearly fills its lot, and as tall as its shape is.
      // It never stands taller than half the skyline: the longest file is still the tallest thing in the city.
      const fits = Math.max(Math.min(width, depth) * LANDMARK_FILL, SMALLEST_FOOTPRINT)
      const side = Math.min(fits, (maxHeight * LANDMARK_HEIGHT_CAP) / LANDMARKS[landmark].tall)
      footprint = { width: side, depth: side }
      height = side * LANDMARKS[landmark].tall
    } else {
      kindCounts[kind] += 1
    }
    const dotted = !landmark && isDottedHouse(node.data.path)
    if (dotted) {
      const side = Math.max(Math.min(width, depth) * DOTTED_HOUSE.fill, SMALLEST_FOOTPRINT)
      footprint = { width: side, depth: side }
      height = side * DOTTED_HOUSE.tall
    }

    const stat = languageStats.get(language.name)
    if (stat) {
      stat.count += 1
      stat.sizeBytes += sizeBytes
    } else {
      languageStats.set(language.name, { language, count: 1, sizeBytes })
    }

    buildings.push({
      index: buildings.length,
      path: node.data.path,
      name: node.data.name,
      dir: node.parent?.data.path ?? '',
      language,
      kind,
      landmark,
      dotted,
      sector: sectorOf(node.data.path) === -1 ? null : sectorOf(node.data.path),
      sizeBytes,
      lines,
      x,
      z,
      width: footprint.width,
      depth: footprint.depth,
      height,
      lotWidth: Math.max(0, width),
      lotDepth: Math.max(0, depth),
      baseY: level * SLAB_THICKNESS, // top of the parent folder's slab
    })
  }

  const languages = [...languageStats.values()].sort((a, b) => b.count - a.count)
  const landmarkCounts: Partial<Record<LandmarkKind, number>> = {}
  for (const building of buildings) {
    if (building.landmark) landmarkCounts[building.landmark] = (landmarkCounts[building.landmark] ?? 0) + 1
  }

  // Sectors that made it onto the map, biggest first. Buildings and districts
  // were given positions in `sectorInfos`, so those are renumbered to match.
  const kept = [...sectorDistrict.keys()].sort(
    (a, b) => districts[sectorDistrict.get(b)!].fileCount - districts[sectorDistrict.get(a)!].fileCount,
  )
  const renumber = new Map(kept.map((old, index) => [old, index]))
  const sectors: Sector[] = []
  for (const old of kept) {
    const district = districts[sectorDistrict.get(old)!]
    sectors.push({
      ...sectorInfos[old],
      index: sectors.length,
      district: district.index,
      color: SECTOR_COLOR,
      fileCount: district.fileCount,
      sizeBytes: district.sizeBytes,
    })
  }
  for (const district of districts) district.sector = district.sector === null ? null : (renumber.get(district.sector) ?? null)
  for (const building of buildings) building.sector = building.sector === null ? null : (renumber.get(building.sector) ?? null)

  return {
    size,
    avenue: avenueWidth(size),
    maxHeight,
    totalBytes: bytesInside.get(tree) ?? 0,
    buildings,
    districts,
    languages,
    kinds: kindCounts,
    landmarks: landmarkCounts,
    sectors,
  }
}
