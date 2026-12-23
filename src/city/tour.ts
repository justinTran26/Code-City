import { formatCount, plural } from '../format.ts'
import { SPECIAL_KINDS, type FileKind } from './fileKinds.ts'
import { roadworksToShow } from './eggProps.ts'
import type { CityFilter } from './filter.ts'
import { LANDMARK_KINDS, LANDMARKS, type LandmarkKind } from './landmarks.ts'
import { isProgrammingLanguage } from './languages.ts'
import { CRANE_MIN_FILES } from './props.ts'
import type { ImportGraph } from '../imports/graph.ts'
import type { Building, CityLayout, District } from './layout.ts'
import { mascotOf } from './mascots.ts'
import { SECTOR_KINDS } from './sectors.ts'
import { planTraffic, stationsIn } from './trafficPlan.ts'

/**
 * The guided tour: a walk around the city that explains what everything
 * stands for, using the repo that is actually loaded. Each stop explains one
 * thing and travels to one real example of it, close enough to see it. No two
 * stops go to the same place, so every "Next" moves the camera.
 *
 * Stops are plain data. App.tsx moves the camera and TourCard.tsx shows the
 * words. Text between `backticks` is shown as a file or folder name. A stop
 * has six sentences at most.
 */

/** For a station, `index` is its place in the list that `stationsIn` gives. */
export type TourPick = { kind: 'file' | 'dir' | 'station'; index: number }

export type TourStop = {
  title: string
  text: string
  /** What to fly to and mark. Null means the view of the whole city. */
  pick: TourPick | null
  /** What to spotlight while at this stop, if anything. */
  filter: CityFilter | null
  /** The language color to show beside the title. Only the stop about color has one, because color only means the language. */
  color?: string
  /** True at the stop about traffic. The city then shows the traffic of the file. At other stops the file is only marked. */
  traffic?: boolean
  /** True at the stop about TODO notes. The camera goes to the cones in front of the building, and not to all of the building. */
  roadworks?: boolean
}

/** 0.204 -> "20%". Small shares are "less than 1%" and never "0%". */
function share(part: number, whole: number): string {
  const percent = whole > 0 ? (part / whole) * 100 : 0
  if (percent > 0 && percent < 1) return 'less than 1%'
  return `${Math.round(percent)}%`
}

/** "a courthouse, a town hall and a vault" */
function listed(items: string[]): string {
  return items.length > 1 ? `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}` : (items[0] ?? '')
}

/** "2 services, 1 app and 1 package" */
function sectorSummary(layout: CityLayout): string {
  return listed(
    (['service', 'app', 'package'] as const)
      .map((kind) => ({ kind, count: layout.sectors.filter((sector) => sector.kind === kind).length }))
      .filter((part) => part.count > 0)
      .map((part) => (part.count === 1 ? `1 ${SECTOR_KINDS[part.kind].one.toLowerCase()}` : `${part.count} ${SECTOR_KINDS[part.kind].many}`)),
  )
}

/** The words of the stop for one kind of file. `name` is the file the stop goes to and `count` is how many the repo has. */
type KindStop = { title: string; text: (name: string, count: number, total: number) => string }

const KIND_STOPS: Record<Exclude<FileKind, 'code' | 'test' | 'example'>, KindStop> = {
  docs: {
    title: 'Parks are documentation',
    text: (name, count, total) =>
      `A park is a documentation file, for example a guide or a changelog. This park is \`${name}\`. ` +
      `This repo has ${plural(count, 'park')}, which is ${share(count, total)} of all files.`,
  },
  style: {
    title: 'Murals are stylesheets',
    text: (name, count) =>
      `A building with painted walls is a mural. A mural is a stylesheet or a theme file. This mural is \`${name}\`. ` +
      `This repo has ${plural(count, 'mural')}.`,
  },
  util: {
    title: 'Pylons are utilities',
    text: (name, count) =>
      `A building with a power pylon on the roof is a utility or helper file. Other files often use these files. This one is \`${name}\`. ` +
      `This repo has ${plural(count, 'utility file')}.`,
  },
  tool: {
    title: 'Workshops are scripts and tools',
    text: (name, count) =>
      `A workshop has a roller door, and a hammer and a wrench on the roof. It is a script or a tool file, for example a build script. This workshop is \`${name}\`. ` +
      `This repo has ${plural(count, 'workshop')}.`,
  },
  config: {
    title: 'Control boxes are config files',
    text: (name, count) =>
      `A low box with sliders on top is a control box. It is a config file. This control box is \`${name}\`. ` +
      `All control boxes have the same height, because settings are not lines of code. This repo has ${formatCount(count)} control ${count === 1 ? 'box' : 'boxes'}.`,
  },
  generated: {
    title: 'Warehouses are generated files',
    text: (name, count) =>
      `A warehouse is a file that a tool made, or a library that is not part of the project. This warehouse is \`${name}\`. ` +
      `Warehouses are low. Thus you can easily see the code that people write. This repo has ${plural(count, 'warehouse')}.`,
  },
  asset: {
    title: 'Billboards are images and fonts',
    text: (name, count) =>
      `A billboard is an image, a font or a media file. This billboard is \`${name}\`. ` +
      `These files have no lines of code. Thus billboards are always low. This repo has ${plural(count, 'billboard')}.`,
  },
}

/** What each landmark is, for the stop that explains them all. */
const LANDMARK_MEANINGS: Record<LandmarkKind, string> = {
  library: 'the library is the README',
  court: 'the courthouse is the license',
  townhall: 'the town hall is the manifest',
  vault: 'the vault is the lockfile',
  dock: 'the container dock is for Docker',
  factory: 'the factory is the CI workflow',
  control: 'the control room is the main config file',
  gate: 'the city gate is the entry point',
}

const isCode = (building: Building) => isProgrammingLanguage(building.language)

/**
 * The file of each kind that a developer knows at a glance. A folder of styles can also hold
 * components, and a folder of tests can hold fixtures. The tour goes to a stylesheet or a test.
 */
const TYPICAL: Partial<Record<FileKind, (building: Building) => boolean>> = {
  test: isCode,
  util: isCode,
  tool: isCode,
  docs: (building) => building.language.name === 'Markdown' || building.language.name === 'Text',
  style: (building) => building.language.name === 'CSS',
  config: (building) => !isCode(building),
}

export function buildTour(repoName: string, layout: CityLayout): TourStop[] {
  const { buildings, districts, kinds, languages, sectors } = layout
  const total = buildings.length
  const stops: TourStop[] = []
  if (total === 0) return stops

  // Every stop goes somewhere new. A place that a stop has used is not offered to the stops after it.
  const visited = new Set<string>()
  const key = (pick: TourPick) => `${pick.kind}:${pick.index}`
  function visit(pick: TourPick): TourPick {
    visited.add(key(pick))
    return pick
  }
  /** The best candidate that no earlier stop went to. Candidates are given best first. */
  function fresh<T extends Building | District>(kind: TourPick['kind'], candidates: T[]): T | undefined {
    return candidates.find((each) => !visited.has(key({ kind, index: each.index }))) ?? candidates[0]
  }
  const bySize = (a: Building, b: Building) => b.sizeBytes - a.sizeBytes
  const byFiles = (a: District, b: District) => b.fileCount - a.fileCount
  /** The biggest folder that is mostly this kind of file, if there is one. */
  const zoneOf = (kind: FileKind) => districts.filter((district) => district.zone === kind && district.zoneEdge).sort(byFiles)[0]
  /**
   * A real file of this kind to go to. A typical file is better than an unusual one, a file in the
   * folder that is mostly this kind is better than one elsewhere, and a big file is better than a small one.
   */
  function exampleOf(kind: FileKind): Building | undefined {
    const all = buildings.filter((building) => building.kind === kind && !building.landmark && !building.dotted).sort(bySize)
    const typical = all.filter(TYPICAL[kind] ?? (() => true))
    const zone = zoneOf(kind)
    const inZone = (list: Building[]) => (zone ? list.filter((building) => building.path.startsWith(`${zone.path}/`)) : [])
    return fresh('file', [...inZone(typical), ...typical, ...inZone(all), ...all])
  }

  stops.push({
    title: `This city shows ${repoName}`,
    text:
      `Each building is one file in the ${repoName} repo. The city has ${plural(total, 'building')}. ` +
      'Files in the same folder are together on the same block. The large white sign shows the name of the repo.',
    pick: null,
    filter: null,
  })

  // Sectors: the services and packages. The biggest is first in the list.
  const mainSector = sectors[0]
  if (mainSector) {
    const why = mainSector.manifest ? `its own \`${mainSector.manifest}\`` : `its own folder in \`${mainSector.path.split('/')[0]}/\``
    stops.push({
      title: 'Sectors are services, apps and packages',
      text:
        `This repo contains ${sectorSummary(layout)}. Each one is a sector. A sector has a pale border and a large name sign. ` +
        `This is \`${mainSector.name}\`. It is ${mainSector.kind === 'app' ? 'an' : 'a'} ${SECTOR_KINDS[mainSector.kind].one.toLowerCase()} with ${why} and ${plural(mainSector.fileCount, 'file')}. ` +
        'The ground outside the borders is for files that are not in a sector.',
      pick: visit({ kind: 'dir', index: mainSector.district }),
      filter: { by: 'sector', sector: mainSector.index },
    })
  }

  // Folders. After a sector, step into a folder inside it, so the camera moves in and the smaller blocks show.
  // A folder that holds nearly all of its sector (or of the repo) would look the same as the stop before, so prefer
  // the biggest one that is clearly smaller. An ordinary folder is better than a folder of tests or docs, which get stops of their own.
  const sectorDistrict = mainSector ? districts[mainSector.district] : undefined
  const around = sectorDistrict?.fileCount ?? total
  const folders = districts
    .filter((district) => district.level >= 1 && district !== sectorDistrict && (!mainSector || district.sector === mainSector.index))
    .sort(byFiles)
  const topFolders = districts.filter((district) => district.level === 1).sort(byFiles)
  const smaller = folders.filter((district) => district.fileCount <= around * 0.8)
  const folder = fresh('dir', [...smaller.filter((district) => district.zone === null), ...smaller, ...folders, ...topFolders])
  if (folder) {
    const where = mainSector && folder.sector === mainSector.index && folder !== sectorDistrict ? `, a folder in \`${mainSector.name}\`` : ''
    stops.push({
      title: 'Blocks are folders',
      text:
        'Each block is a folder. The name of the folder is on the front edge of the block. Folders in a folder are smaller blocks on top. ' +
        `This is \`${folder.name}\`${where}. It contains ${plural(folder.fileCount, 'file')}, which is ${share(folder.fileCount, total)} of all files.` +
        (mainSector ? '' : ' This repo has no sectors, because it is a single project.'),
      pick: visit({ kind: 'dir', index: folder.index }),
      filter: null,
    })
  }

  // Height. Parks, warehouses, billboards, control boxes and landmarks are the same height whatever their size, so only towers count.
  // A tower of source code makes the point better than a data file, so prefer one if there is one.
  const towers = buildings.filter(
    (building) =>
      building.kind !== 'docs' && building.kind !== 'generated' && building.kind !== 'asset' && building.kind !== 'config' && !building.landmark,
  )
  const written = towers.filter((building) => building.kind !== 'test' && isProgrammingLanguage(building.language))
  const tallest = (written.length > 0 ? written : towers).reduce<Building | undefined>(
    (best, each) => (best && best.height >= each.height ? best : each),
    undefined,
  )
  if (tallest) {
    const lengths = towers.map((building) => building.lines ?? 0).sort((a, b) => a - b)
    const typical = lengths[Math.floor(lengths.length / 2)]
    stops.push({
      title: 'High buildings have more lines of code',
      text:
        `The height of a building shows the number of lines of code. This is \`${tallest.name}\`, the highest ${written.length > 0 ? 'source file' : 'building'}. It has approximately ${plural(tallest.lines ?? 0, 'line')}. ` +
        `Half of the files have fewer than ${plural(typical, 'line')}. The app calculates the number of lines from the file size.`,
      pick: visit({ kind: 'file', index: tallest.index }),
      filter: null,
    })
  }

  // Color, shown by spotlighting the most common language. This one is about the whole city, so the camera goes back out.
  const top = languages.find((stat) => isProgrammingLanguage(stat.language)) ?? languages[0]
  if (top && languages.length > 1) {
    stops.push({
      title: 'Color shows the language',
      text:
        `Each language has its own color. ${top.language.name} is the main programming language here. It has ${plural(top.count, 'file')} ` +
        `(${share(top.count, total)}). Now only these buildings have their full height. After the tour, use the legend at the bottom left to show one language.`,
      pick: null,
      filter: { by: 'language', name: top.language.name },
      color: top.language.color,
    })
  }

  // Landmarks: the files every developer knows by name. The stop goes to the main one, nearest the top of the repo, and says what the others are.
  const landmarksHere = LANDMARK_KINDS.filter((kind) => (layout.landmarks[kind] ?? 0) > 0)
  if (landmarksHere.length > 0) {
    const main = buildings
      .filter((building) => building.landmark === landmarksHere[0])
      .sort((a, b) => a.path.split('/').length - b.path.split('/').length)[0]
    const meanings = landmarksHere.slice(1).map((kind) => LANDMARK_MEANINGS[kind])
    // Three in a sentence, so that no sentence is too long.
    const sentences = [0, 3, 6].map((from) => listed(meanings.slice(from, from + 3))).filter(Boolean)
    stops.push({
      title: 'Landmarks are files that all developers know',
      text: [
        'A file that is in most repos has a special building with a name sign.',
        `This ${LANDMARKS[landmarksHere[0]].label.toLowerCase()} is \`${main.name}\`.`,
        ...sentences.map((sentence) => `${sentence[0].toUpperCase()}${sentence.slice(1)}.`),
        'After the tour, use the legend to go to each landmark.',
      ].join(' '),
      pick: visit({ kind: 'file', index: main.index }),
      filter: null,
    })
  }

  // One stop for each kind of file the repo has, in the legend's order. Each goes to a real file of that kind.
  // Example files get no stop. The legend explains them.
  for (const kind of SPECIAL_KINDS) {
    if (kinds[kind] === 0 || kind === 'example') continue
    const example = exampleOf(kind)
    if (!example) continue
    if (kind === 'test') {
      // Tests: a building site. A folder that is mostly tests has a fence, and a big one has a crane.
      const site = zoneOf('test')
      const fence = site ? `The folder \`${site.name}\` has a fence${site.fileCount >= CRANE_MIN_FILES ? ' and a crane' : ''}, because most of its files are tests. ` : ''
      stops.push({
        title: 'Building sites are tests',
        text:
          `A test file is a tower with a steel frame on top and warning stripes at the base. This one is \`${example.name}\`. ${fence}` +
          `This repo has ${plural(kinds.test, 'test file')}, which is ${share(kinds.test, total)} of all files. The app finds tests by file name and folder name only.`,
        pick: visit({ kind: 'file', index: example.index }),
        filter: null,
      })
      continue
    }
    if (kind === 'code') continue
    const words = KIND_STOPS[kind]
    stops.push({
      title: words.title,
      text: words.text(example.name, kinds[kind], total),
      pick: visit({ kind: 'file', index: example.index }),
      filter: null,
    })
  }

  stops.push({
    title: 'End of the tour',
    text:
      'Drag to turn the city. Right-drag or use W A S D to move across it. Scroll to zoom. ' +
      'Click a building or a block to go to it and see its details. ' +
      'Use the box at the top to find a file. Use the legend at the bottom left to show only one sector, language, file type or landmark.',
    pick: null,
    filter: null,
  })

  return stops
}

/** "`web`, `api` and 3 more" */
function named(names: string[]): string {
  const shown = names.length > 3 ? names.slice(0, 2) : names
  const quoted = shown.map((name) => `\`${name}\``)
  return names.length > 3 ? `${quoted.join(', ')} and ${names.length - 2} more` : listed(quoted)
}

/**
 * The tour's stops about what the text of the files says: imports, train
 * stations, TODO notes and dead code. They are added separately from the rest
 * because a repo's files are read after its city has appeared (see
 * useImports.ts). Empty while there is nothing to explain.
 */
export function importStops(layout: CityLayout, graph: ImportGraph | null, earlier: readonly TourStop[] = []): TourStop[] {
  if (!graph) return []
  const { buildings } = layout
  const stops: TourStop[] = []
  const visited = new Set(earlier.map((stop) => (stop.pick?.kind === 'file' ? stop.pick.index : -1)))
  /** The best file that no earlier stop went to, so that the camera has somewhere new to go. Files are given best first. */
  function fresh(files: readonly number[]): number {
    const file = files.find((index) => !visited.has(index)) ?? files[0]
    visited.add(file)
    return file
  }

  // Cars and buses, at the file that most others import.
  const cars = graph.trips.some((trip) => trip.vehicle === 'car')
  const buses = graph.trips.some((trip) => trip.vehicle === 'bus')
  if (cars || buses) {
    const importers = (index: number) => graph.importedBy[index].length
    const busiest = buildings.map(({ index }) => index).filter((index) => importers(index) > 0).sort((a, b) => importers(b) - importers(a) || a - b)
    const file = fresh(busiest)
    const kinds =
      cars && buses
        ? 'Buses go to the most imported files, and cars go to the other files in the same project.'
        : cars ? 'A car is an import between two files in the same project.' : 'A bus is an import of one of the most imported files.'
    stops.push({
      title: 'Traffic shows imports',
      text:
        `Each vehicle is one import. It goes from the file that imports to the file that it imports. ${kinds} ` +
        `This is \`${buildings[file].name}\`, ${file === busiest[0] ? 'the most imported file' : 'one of the most imported files'}, and ${plural(importers(file), 'file')} ${importers(file) === 1 ? 'imports' : 'import'} it. ` +
        'Now the city shows only the traffic of this file. An arc connects the two roofs for each import, and light beams show where trips start and end.',
      pick: { kind: 'file', index: file },
      filter: null,
      traffic: true,
    })
  }

  // The station with the most imports. Every train in the city runs at this stop.
  const stations = stationsIn(layout, graph)
  if (stations.length > 0) {
    const importsAt = ({ arriving, leaving }: (typeof stations)[number]) => [...arriving, ...leaving].reduce((sum, line) => sum + line.trips.length, 0)
    const index = stations.reduce((best, station, at) => (importsAt(station) > importsAt(stations[best]) ? at : best), 0)
    const { stop, arriving, leaving } = stations[index]
    const { total, tracks } = planTraffic(layout, graph, null, null).rail!
    const goes = leaving.length > 0 ? `go to ${named(leaving.map(({ to }) => to.name))}` : ''
    const comes = arriving.length > 0 ? `come from ${named(arriving.map(({ from }) => from.name))}` : ''
    stops.push({
      title: 'Trains and stations connect projects',
      text:
        `A train is an import from one project to a different project. This is the train station of \`${stop.name}\`. Its trains ${[comes, goes].filter(Boolean).join(' and ')}. ` +
        'The arrows on each track point to the project that is imported. A track with more imports has more trains. ' +
        (total > tracks.length ? `The city shows the ${tracks.length} busiest train lines of ${formatCount(total)}.` : `This city has ${plural(total, 'train line')}.`),
      pick: { kind: 'station', index },
      filter: null,
    })
  }

  const noted = roadworksToShow(layout, graph, visited)
  if (noted !== null) {
    const file = fresh([noted])
    stops.push({
      title: 'Traffic cones are TODO notes',
      text:
        'Traffic cones and an orange sign show that a file has TODO or FIXME notes. ' +
        `The number on the sign is the number of notes. This is \`${buildings[file].name}\`. It has ${plural(graph.todos[file], 'note')}. ` +
        `A file with more notes has more cones. This repo has ${plural(graph.todos.filter((notes) => notes > 0).length, 'file')} with notes.`,
      pick: { kind: 'file', index: file },
      filter: null,
      roadworks: true,
    })
  }

  // A file with a ghost because of its name does not show the point as well, so it comes last.
  const isHaunted = (index: number) => Number(mascotOf(buildings[index].path) === 'ghost')
  const unused = [...(graph.unused ?? [])].sort((a, b) => isHaunted(a) - isHaunted(b) || (buildings[b].lines ?? 0) - (buildings[a].lines ?? 0))
  if (unused.length > 0) {
    const file = fresh(unused)
    stops.push({
      title: 'Ghosts show possible dead code',
      text:
        `The app did not find a file that imports or starts \`${buildings[file].name}\`. Thus it has a ghost above its roof. The file can be dead code. ` +
        `This repo has ${plural(unused.length, 'file')} of this type. ` +
        'Some files have a ghost because of a word in their name, for example `legacy`. Click a building to see the reason.',
      pick: { kind: 'file', index: file },
      filter: null,
    })
  }

  return stops
}

/** The whole tour: the city's stops, with the stops about the text of the files before the closing one. */
export function withImportStops(stops: TourStop[], added: TourStop[]): TourStop[] {
  return added.length > 0 ? [...stops.slice(0, -1), ...added, ...stops.slice(-1)] : stops
}
