import { tripsOf, type ImportGraph, type Trip } from '../imports/graph.ts'
import { isHidden, type CityFilter } from './filter.ts'
import type { Building } from './layout.ts'

/**
 * Decides which trips are on screen.
 *
 * Normally every import in the repo takes its turn: there are far more imports
 * than vehicles a city can show, so each vehicle makes one trip, then the next
 * trip waiting, and so on round the whole list.
 *
 * When a file is selected, only the trips to and from that file run, so its
 * connections are all there is to see.
 */

/** Few enough that the eye can follow one vehicle from its start to its end. */
export const MAX_ROAD_VEHICLES = 260
/** The most trips shown for one selected file. A file can have a thousand importers. */
export const MAX_FOCUS_TRIPS = 120
/** City units of street per vehicle, so no street is jammed. */
const STREET_PER_VEHICLE = 32

export type Fleet = {
  road: Trip[] // trips made by cars and buses, in the order they are driven
  rail: Trip[] // trips made by trains. rail.ts turns these into lines
  roadVehicles: number // how many are on the streets at once
  /** The trips of the selected file, drawn as arcs between rooftops. Empty when nothing with imports is selected. */
  focus: Trip[]
  /** How many trips the selected file has in all. More than `focus.length` when the limit cut some off. */
  focusTotal: number
}

/** A small repeatable random number generator, so a city's traffic looks the same on every visit. */
export function createRandom(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function shuffled<T>(items: readonly T[], seed: number): T[] {
  const random = createRandom(seed)
  const result = [...items]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}

export function planFleet(
  graph: ImportGraph,
  buildings: readonly Building[],
  options: { streetLength: number; selected: number | null; filter: CityFilter | null },
): Fleet {
  const { streetLength, selected, filter } = options
  const ofSelected = selected === null ? [] : tripsOf(graph, selected)

  if (ofSelected.length > 0) {
    const focus = ofSelected.slice(0, MAX_FOCUS_TRIPS)
    const road = focus.filter((trip) => trip.vehicle !== 'train')
    const rail = focus.filter((trip) => trip.vehicle === 'train')
    return { road, rail, roadVehicles: road.length, focus, focusTotal: ofSelected.length }
  }

  // With a spotlight on, keep the trips that touch a spotlighted file.
  const shown = filter ? graph.trips.filter((trip) => !isHidden(buildings[trip.from], filter) || !isHidden(buildings[trip.to], filter)) : graph.trips
  const mixed = shuffled(shown, shown.length * 31 + buildings.length)
  const road = mixed.filter((trip) => trip.vehicle !== 'train')
  // The tracks are high and wide. None of them belongs to a selected file without imports, so they do not stand in front of it.
  const rail = selected === null ? mixed.filter((trip) => trip.vehicle === 'train') : []
  return {
    road,
    rail,
    roadVehicles: Math.min(road.length, MAX_ROAD_VEHICLES, Math.floor(streetLength / STREET_PER_VEHICLE)),
    focus: [],
    focusTotal: 0,
  }
}
