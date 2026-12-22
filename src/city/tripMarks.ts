import { Matrix4, type InstancedMesh } from 'three'
import { SUNK_HEIGHT } from './buildingMaterial.ts'
import { isStill } from './cityClock.ts'
import { isHidden, type CityFilter } from './filter.ts'
import type { Building } from './layout.ts'

/**
 * Shows where a trip starts and ends. When a vehicle sets out, a beam of light
 * shoots up from the roof of the file that imports. When it arrives, a beam
 * drops onto the roof of the file it imports.
 */

/** Seconds each beam lasts. */
export const BEAM_SECONDS = 1.4

const matrix = new Matrix4()

/** The top of a building as it stands now: a building sunk by the legend's spotlight is lower. */
export function roofOf(building: Building, filter: CityFilter | null): number {
  return building.baseY + building.height * (isHidden(building, filter) ? SUNK_HEIGHT : 1)
}

/** From 0 to 1, slow at both ends. */
function ease(value: number): number {
  const t = Math.min(Math.max(value, 0), 1)
  return t * t * (3 - 2 * t)
}

/** Draws the beam of one vehicle, as box `index` of `mesh`. `since` is how long ago it set out. */
export function placeBeam(mesh: InstancedMesh, index: number, from: Building, to: Building, filter: CityFilter | null, since: number, duration: number, avenue: number): void {
  const arrived = since - duration
  const start = since >= 0 && since < BEAM_SECONDS
  const end = arrived >= 0 && arrived < BEAM_SECONDS
  if (isStill() || (!start && !end)) {
    mesh.setMatrixAt(index, matrix.makeScale(0, 0, 0))
    return
  }
  const t = (end ? arrived : since) / BEAM_SECONDS
  const building = end ? to : from
  const full = 3 + avenue * 2
  const eased = 1 - (1 - t) ** 3
  // Up and away at the start, down into the roof at the end.
  const height = full * (1 - eased) + 0.01
  const lift = end ? 0 : full * eased
  // It opens and closes quickly but never all at once.
  const open = ease(t / 0.16) * ease((1 - t) / 0.3)
  const wide = (0.25 + avenue * 0.07) * (1 - t * 0.6) * open
  mesh.setMatrixAt(index, matrix.makeScale(wide, height, wide).setPosition(building.x, roofOf(building, filter) + lift + height / 2, building.z))
}
