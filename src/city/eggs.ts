import type { ImportGraph } from '../imports/graph.ts'
import { COPIER, copiesOf } from './copies.ts'
import { DOTTED_HOUSE } from './dottedHouse.ts'
import { KONG, kongTower } from './kong.ts'
import type { Building, CityLayout } from './layout.ts'
import { MASCOTS, mascotOf } from './mascots.ts'
import { VENUES, venuesOf, whyVenue } from './venues.ts'

/**
 * Every easter egg a file has, in words. The details panel lists them, so that
 * none of them stays a riddle. Each comes with the reason why it is there.
 */
export type Egg = {
  label: string
  why: string
  /** The building of another file that the reason is about. */
  about?: number
}

/** Why there is a ghost over a file whose name says nothing of the sort. */
const DEAD_CODE = 'The app did not find a file that imports or starts this file. It can be dead code.'
const GROUNDED = 'The file name contains "deploy", "release", "publish" or a similar word. It is Friday, thus the rocket stays on the ground.'

export function eggsOf(building: Building, layout: CityLayout, graph: ImportGraph | null, friday: boolean): Egg[] {
  const eggs: Egg[] = []
  if (kongTower(layout)?.index === building.index) eggs.push(KONG)
  if (building.dotted) eggs.push(DOTTED_HOUSE)

  const venue = venuesOf(layout.buildings).get(building.index)
  if (venue) eggs.push({ label: VENUES[venue].label, why: whyVenue(building.path, venue) })

  const copy = copiesOf(layout.buildings).get(building.index)
  if (copy) eggs.push({ label: COPIER.label, why: COPIER.why, about: copy.original ?? undefined })

  const mascot = mascotOf(building.path)
  const isDead = graph?.unused?.includes(building.index) ?? false
  if (mascot) {
    const { label, why } = MASCOTS[mascot]
    eggs.push({ label, why: mascot === 'rocket' && friday ? GROUNDED : mascot === 'ghost' && isDead ? `${why} ${DEAD_CODE}` : why })
  }
  if (isDead && mascot !== 'ghost') eggs.push({ label: MASCOTS.ghost.label, why: DEAD_CODE })
  return eggs
}
