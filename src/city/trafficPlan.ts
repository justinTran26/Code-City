import type { ImportGraph } from '../imports/graph.ts'
import type { CityFilter } from './filter.ts'
import { planFleet, type Fleet } from './fleet.ts'
import type { Building, CityLayout } from './layout.ts'
import { createTrackFinder, planRail, railSizes, stationsOf, type RailPlan, type Station, type Track } from './rail.ts'
import { buildRoadNetwork, type RoadNetwork } from './routes.ts'

/**
 * Which vehicles and tracks the city shows for a selected file and a spotlight.
 * StreetLife.tsx draws them. The camera asks for the same plan, so that it does
 * not stop behind a track. The last few plans are kept, so asking twice costs
 * nothing.
 */
export type TrafficPlan = { fleet: Fleet; rail: RailPlan | null }

type Planner = {
  network: RoadNetwork
  /** The map of the streets for the tracks. It is only made once there is a track. */
  find: ReturnType<typeof createTrackFinder> | null
  made: { graph: ImportGraph; selected: number | null; filter: CityFilter | null; plan: TrafficPlan }[]
}
const planners = new WeakMap<CityLayout, Planner>()
const PLANS_KEPT = 3

function plannerOf(layout: CityLayout): Planner {
  let planner = planners.get(layout)
  if (!planner) planners.set(layout, (planner = { network: buildRoadNetwork(layout), find: null, made: [] }))
  return planner
}

export function roadsOf(layout: CityLayout): RoadNetwork {
  return plannerOf(layout).network
}

export function planTraffic(layout: CityLayout, graph: ImportGraph, selected: number | null, filter: CityFilter | null): TrafficPlan {
  const planner = plannerOf(layout)
  const known = planner.made.find((each) => each.graph === graph && each.selected === selected && each.filter === filter)
  if (known) return known.plan
  const fleet = planFleet(graph, layout.buildings, { streetLength: planner.network.streetLength, selected, filter })
  if (fleet.rail.length > 0) planner.find ??= createTrackFinder(layout)
  const plan = { fleet, rail: fleet.rail.length > 0 && planner.find ? planRail(layout, fleet.rail, planner.find) : null }
  planner.made = [{ graph, selected, filter, plan }, ...planner.made].slice(0, PLANS_KEPT)
  return plan
}

/** The train stations that the city shows while no file is selected and nothing is spotlighted. */
export function stationsIn(layout: CityLayout, graph: ImportGraph): Station[] {
  return stationsOf(planTraffic(layout, graph, null, null).rail?.tracks ?? [], layout.avenue)
}

/** The hall of a station as a box. It stands on legs, so its lower edge is above the street. */
export function hallBox({ x0, x1, z0, z1, floor, roof }: Station): Obstacle {
  return { x: (x0 + x1) / 2, z: (z0 + z1) / 2, width: x1 - x0, depth: z1 - z0, baseY: floor, height: roof - floor }
}

/** Something that can stand between the camera and a building. */
export type Obstacle = Pick<Building, 'x' | 'z' | 'baseY' | 'width' | 'depth' | 'height'>

/** The tracks as boxes, with room for a train on top, and the halls of the stations. */
export function trackBoxes(tracks: readonly Track[], avenue: number): Obstacle[] {
  const { width } = railSizes(avenue)
  const halls = stationsOf(tracks, avenue).map(hallBox)
  const ways = tracks.flatMap(({ route: { points }, y }) => {
    const boxes: Obstacle[] = []
    for (let i = 3; i < points.length; i += 3) {
      const [ax, az, bx, bz] = [points[i - 3], points[i - 1], points[i], points[i + 2]]
      boxes.push({ x: (ax + bx) / 2, z: (az + bz) / 2, width: Math.abs(ax - bx) + width, depth: Math.abs(az - bz) + width, baseY: y - width * 0.4, height: width * 1.3 })
    }
    return boxes
  })
  return [...ways, ...halls]
}
