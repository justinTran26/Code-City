import type { FileKind } from './fileKinds.ts'
import type { LandmarkKind } from './landmarks.ts'
import type { Building } from './layout.ts'

/**
 * The legend's spotlight: show only one language, one kind of file (tests,
 * docs, styles...), one sector (a service or package) or one sort of
 * landmark (every README, every Dockerfile...). Everything else sinks and
 * goes dark.
 */
export type CityFilter =
  | { by: 'language'; name: string }
  | { by: 'kind'; kind: FileKind }
  | { by: 'sector'; sector: number }
  | { by: 'landmark'; landmark: LandmarkKind }

export function isHidden(building: Building, filter: CityFilter | null): boolean {
  if (!filter) return false
  if (filter.by === 'language') return building.language.name !== filter.name
  // A kind is what a building is drawn as, so a README (a library) is not lit with the parks.
  if (filter.by === 'kind') return building.kind !== filter.kind || building.landmark !== null
  if (filter.by === 'landmark') return building.landmark !== filter.landmark
  return building.sector !== filter.sector
}

export function sameFilter(a: CityFilter | null, b: CityFilter | null): boolean {
  if (!a || !b) return a === b
  if (a.by === 'language') return b.by === 'language' && a.name === b.name
  if (a.by === 'kind') return b.by === 'kind' && a.kind === b.kind
  if (a.by === 'landmark') return b.by === 'landmark' && a.landmark === b.landmark
  return b.by === 'sector' && a.sector === b.sector
}
