import { buildTree } from '../github/buildTree.ts'
import { createFileSearch, type FileSearch } from '../search.ts'
import type { FileEntry, RepoData } from '../types.ts'
import { isManifest, landmarkOf } from './landmarks.ts'
import { buildCityLayout, type CityLayout } from './layout.ts'
import { findSectors } from './sectors.ts'
import { buildTour, type TourStop } from './tour.ts'

/** Past this many files the frame rate suffers, so the smallest files are left out. */
export const MAX_FILES = 20_000

/**
 * The files to draw in a repo that is over the limit: the largest ones, and
 * the ones the city cannot do without. A package.json or a LICENSE is small,
 * but without it a project has no sector and no landmarks.
 */
function mostImportant(files: readonly FileEntry[]): FileEntry[] {
  const roots = new Set(['', ...findSectors(files.map(([path]) => path)).map((sector) => sector.path)])
  const needed = new Set(files.filter(([path]) => isManifest(path.slice(path.lastIndexOf('/') + 1)) || landmarkOf(path, roots) !== null))
  return [...files].sort((a, b) => Number(needed.has(b)) - Number(needed.has(a)) || b[1] - a[1]).slice(0, MAX_FILES)
}

let built = 0

/** A laid-out city plus the lookups the interface needs. */
export type CityModel = {
  /** Different for every city built, so that the parts of the scene can tell a new one from the old. */
  id: number
  layout: CityLayout
  /** Files left out because the repo is over MAX_FILES. */
  hiddenFiles: number
  buildingByPath: Map<string, number>
  districtByPath: Map<string, number>
  /** lengthRank[i] is 1 for the file with the most lines, 2 for the next, and so on. Files with no lines (pictures) come last. */
  lengthRank: Uint32Array
  search: FileSearch
  /** The stops of the guided tour, in order. See tour.ts. */
  tour: TourStop[]
}

export function buildCity(data: RepoData): CityModel {
  let files: FileEntry[] = data.files
  let hiddenFiles = 0
  if (files.length > MAX_FILES) {
    hiddenFiles = files.length - MAX_FILES
    files = mostImportant(files)
  }

  const layout = buildCityLayout(buildTree(data.repo, files))
  const { buildings, districts } = layout

  const order = buildings.map((building) => building.index).sort((a, b) => (buildings[b].lines ?? -1) - (buildings[a].lines ?? -1))
  const lengthRank = new Uint32Array(buildings.length)
  order.forEach((buildingIndex, position) => {
    lengthRank[buildingIndex] = position + 1
  })

  return {
    id: ++built,
    layout,
    hiddenFiles,
    buildingByPath: new Map(buildings.map((building) => [building.path, building.index])),
    districtByPath: new Map(districts.map((district) => [district.path, district.index])),
    lengthRank,
    search: createFileSearch(buildings),
    tour: buildTour(data.repo, layout),
  }
}

/**
 * Finds the district for a folder path. Folders that were merged into a longer
 * district ("src" inside "src/main/java") resolve to that merged district.
 */
export function findDistrict(city: CityModel, folderPath: string): number | undefined {
  const exact = city.districtByPath.get(folderPath)
  if (exact !== undefined) return exact
  const prefix = `${folderPath}/`
  let best: number | undefined
  for (const district of city.layout.districts) {
    if (!district.path.startsWith(prefix)) continue
    if (best === undefined || district.level < city.layout.districts[best].level) best = district.index
  }
  return best
}
