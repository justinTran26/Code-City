import type { FileKind } from '../city/fileKinds.ts'
import type { Building } from '../city/layout.ts'
import { formatCount } from '../format.ts'
import type { FileEntry, ImportData } from '../types.ts'
import { filesRead } from './importData.ts'

/**
 * The repo's imports, arranged for the city: every import becomes a trip from
 * the building of the file that imports to the building of the file it imports.
 *
 * What kind of vehicle makes the trip says what kind of import it is:
 *   train  the two files are in different projects (sectors)
 *   bus    the imported file is one of the most imported in the repo
 *   car    every other import
 */
export type Vehicle = 'car' | 'bus' | 'train'

export const VEHICLES: Record<Vehicle, { label: string; one: string; many: string }> = {
  car: { label: 'Car', one: 'import between two files in the same project', many: 'imports between two files in the same project' },
  bus: { label: 'Bus', one: 'import of one of the most imported files', many: 'imports of the most imported files' },
  train: { label: 'Train', one: 'import from one project to a different project', many: 'imports from one project to a different project' },
}

/** "1,875 imports between two files in the same project" */
export function importsOf(vehicle: Vehicle, count: number): string {
  return `${formatCount(count)} ${count === 1 ? VEHICLES[vehicle].one : VEHICLES[vehicle].many}`
}

export type Trip = { from: number; to: number; vehicle: Vehicle }

/** Code that the product runs. Nothing imports a test, a script or a config file either, and they are not dead. */
const PRODUCT_KINDS: ReadonlySet<FileKind> = new Set(['code', 'util', 'style'])

/** A file counts as a hub when it is among this many most-imported files... */
export const HUB_COUNT = 10
/** ...and at least this many files import it. */
export const HUB_MIN_IMPORTERS = 5

export type ImportGraph = {
  trips: Trip[]
  /** For each building: the buildings its file imports. */
  imports: number[][]
  /** For each building: the buildings whose files import it. */
  importedBy: number[][]
  /** The most-imported files, busiest first. Buses run to these. */
  hubs: number[]
  /** For each building: 1 when its file was read for imports. A file that was not read has unknown imports, not zero. */
  wasRead: Uint8Array
  /** For each building: how many TODO and FIXME notes its file has. 0 also when the file was not read. */
  todos: number[]
  /** The buildings of files that may be dead code: no file imports or starts them. Null when the app did not read every file that could, because then nobody can know. */
  unused: number[] | null
  filesRead: number
  filesReadable: number
}

export function buildImportGraph(buildings: readonly Building[], files: readonly FileEntry[], data: ImportData): ImportGraph {
  const buildingByPath = new Map(buildings.map((building) => [building.path, building.index]))
  // Positions in `files` are not positions in `buildings`: very large repos leave some files out of the city.
  const buildingOf = (file: number): number | undefined => (files[file] ? buildingByPath.get(files[file][0]) : undefined)

  const imports: number[][] = buildings.map(() => [])
  const importedBy: number[][] = buildings.map(() => [])
  const pairs: [number, number][] = []
  for (let i = 0; i + 1 < data.edges.length; i += 2) {
    const from = buildingOf(data.edges[i])
    const to = buildingOf(data.edges[i + 1])
    if (from === undefined || to === undefined || from === to) continue
    imports[from].push(to)
    importedBy[to].push(from)
    pairs.push([from, to])
  }

  const hubs = buildings
    .map((building) => building.index)
    .filter((index) => importedBy[index].length >= HUB_MIN_IMPORTERS)
    .sort((a, b) => importedBy[b].length - importedBy[a].length || a - b)
    .slice(0, HUB_COUNT)
  const isHub = new Set(hubs)

  const trips = pairs.map(([from, to]): Trip => {
    const vehicle = buildings[from].sector !== buildings[to].sector ? 'train' : isHub.has(to) ? 'bus' : 'car'
    return { from, to, vehicle }
  })

  const wasRead = new Uint8Array(buildings.length)
  for (const file of filesRead(files, data)) {
    const building = buildingOf(file)
    if (building !== undefined) wasRead[building] = 1
  }

  const todos: number[] = buildings.map(() => 0)
  for (let i = 0; i + 1 < (data.todos?.length ?? 0); i += 2) {
    const building = buildingOf(data.todos![i])
    if (building !== undefined) todos[building] = data.todos![i + 1]
  }
  const unused =
    data.unused
      ?.map(buildingOf)
      .filter((building) => building !== undefined)
      .filter((building) => PRODUCT_KINDS.has(buildings[building].kind) && !buildings[building].landmark) ?? null

  return { trips, imports, importedBy, hubs, wasRead, todos, unused, filesRead: data.read, filesReadable: data.readable }
}

/** The trips that start or end at one building: first what it imports, then what imports it. */
export function tripsOf(graph: ImportGraph, building: number): Trip[] {
  return graph.trips.filter((trip) => trip.from === building || trip.to === building).sort((a, b) => Number(a.to === building) - Number(b.to === building))
}
