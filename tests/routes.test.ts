import { describe, expect, it } from 'vitest'
import { buildCity } from '../src/city/buildCity.ts'
import { MAX_FOCUS_TRIPS, MAX_ROAD_VEHICLES, planFleet } from '../src/city/fleet.ts'
import type { Building } from '../src/city/layout.ts'
import { BEND, buildRoadNetwork, createRouter, FACING_REACH, facingOnRoute, pointOnRoute, roundRoute, type Route } from '../src/city/routes.ts'
import { loopLength, pointOnLoop } from '../src/city/streets.ts'
import { trafficStop, withTrafficStop } from '../src/city/tour.ts'
import { sampleRepo } from '../src/data/sampleRepo.ts'
import { buildImportGraph, tripsOf } from '../src/imports/graph.ts'
import type { RepoData } from '../src/types.ts'
import flaskText from '../public/showcase/pallets--flask.json?raw'
import reactText from '../public/showcase/react--react.json?raw'

const city = buildCity(sampleRepo)
const { layout } = city
const graph = buildImportGraph(layout.buildings, sampleRepo.files, sampleRepo.imports!)
const network = buildRoadNetwork(layout)
const at = (path: string) => layout.buildings.find((building) => building.path === path)!

/** Every building a route passes through, other than the two it joins. */
function buildingsHit(buildings: Building[], from: Building, to: Building, path: Route): string[] {
  const hit = new Set<string>()
  for (let d = 0; d <= path.length; d += 0.3) {
    const { x, z } = pointOnRoute(path, d)
    for (const each of buildings) {
      if (each === from || each === to) continue
      if (Math.abs(x - each.x) < each.width / 2 && Math.abs(z - each.z) < each.depth / 2) hit.add(each.path)
    }
  }
  return [...hit]
}

/** How far a point on a route is from a building's walls. 0 when it touches them. */
function awayFrom(building: Building, path: Route, point: number): number {
  const beyondX = Math.abs(path.points[point * 3] - building.x) - building.width / 2
  const beyondZ = Math.abs(path.points[point * 3 + 2] - building.z) - building.depth / 2
  return Math.hypot(Math.max(beyondX, 0), Math.max(beyondZ, 0))
}

describe('the road network', () => {
  const plots = [...layout.districts.map((district) => district.index), ...layout.buildings.map((building) => network.plotOf(building))]

  it('joins every building and folder to a neighbor or to the folder around it', () => {
    for (const plot of plots) {
      if (network.parentOf(plot) === -1) continue
      expect(network.across(plot).length + network.up(plot).length).toBeGreaterThan(0)
    }
  })

  it('only joins loops that really run side by side', () => {
    for (const plot of plots) {
      if (network.parentOf(plot) === -1) continue
      for (const link of [...network.across(plot), ...network.up(plot)]) {
        const a = pointOnLoop(network.loopOf(plot), link.exit)
        const b = pointOnLoop(network.loopOf(link.to), link.enter)
        // A change of loop is a short hop across a street or a folder's edge, never a jump across the city.
        expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(layout.avenue * 2 + 4)
      }
    }
  })
})

describe('routes', () => {
  const route = createRouter(network)

  it('starts at the wall of the importing file and ends at the wall of the imported one, for every import', () => {
    for (const trip of graph.trips) {
      const from = layout.buildings[trip.from]
      const to = layout.buildings[trip.to]
      const found = route(from, to)!
      expect(awayFrom(from, found, 0), from.path).toBeLessThan(1e-3)
      expect(awayFrom(to, found, found.points.length / 3 - 1), to.path).toBeLessThan(1e-3)
    }
  })

  it('never drives through a building', () => {
    for (const trip of graph.trips) {
      const from = layout.buildings[trip.from]
      const to = layout.buildings[trip.to]
      expect(buildingsHit(layout.buildings, from, to, route(from, to)!), `${from.path} -> ${to.path}`).toEqual([])
    }
  })

  it('stays direct: no trip is a tour of the city', () => {
    for (const trip of graph.trips) {
      const from = layout.buildings[trip.from]
      const to = layout.buildings[trip.to]
      const across = Math.abs(from.x - to.x) + Math.abs(from.z - to.z)
      expect(route(from, to)!.length, `${from.path} -> ${to.path}`).toBeLessThan(across * 2 + 60)
    }
  })

  it('finds a way in a repo with no folders at all, and gives it traffic', () => {
    const files = Array.from({ length: 12 }, (_, index): [string, number] => [`f${index}.js`, 500 + index * 300])
    const flat = buildCity({ ...sampleRepo, files, imports: undefined })
    const roads = buildRoadNetwork(flat.layout)
    const flatRoute = createRouter(roads)
    for (const from of flat.layout.buildings) {
      for (const to of flat.layout.buildings) {
        const found = flatRoute(from, to)!
        expect(found).not.toBeNull()
        expect(buildingsHit(flat.layout.buildings, from, to, found)).toEqual([])
      }
    }
    const flatGraph = buildImportGraph(flat.layout.buildings, files, { edges: [0, 1, 1, 2, 3, 4], read: 12, readable: 12 })
    expect(planFleet(flatGraph, flat.layout.buildings, { streetLength: roads.streetLength, selected: null, filter: null }).roadVehicles).toBeGreaterThan(0)
  })

  it('finds a clear way for the preloaded repos too', () => {
    for (const text of [flaskText, reactText]) {
      const data = JSON.parse(text) as RepoData
      const { buildings } = buildCity(data).layout
      const real = buildImportGraph(buildings, data.files, data.imports!)
      const realRoute = createRouter(buildRoadNetwork(buildCity(data).layout))
      // Every fiftieth trip of a big repo is enough to notice a gap in the roads.
      real.trips.filter((_, index) => index % (real.trips.length > 500 ? 50 : 1) === 0).forEach((trip) => {
        const found = realRoute(buildings[trip.from], buildings[trip.to])!
        expect(found).not.toBeNull()
        expect(awayFrom(buildings[trip.to], found, found.points.length / 3 - 1)).toBeLessThan(1e-3)
      })
    }
  })

  it('takes about as long there as back', () => {
    const a = at('apps/web/src/main.tsx')
    const b = at('services/api/app/db.py')
    const there = route(a, b)!.length
    expect(Math.abs(there - route(b, a)!.length) / there).toBeLessThan(0.15)
  })

  it('measures the path as it goes', () => {
    const found = route(at('apps/web/src/main.tsx'), at('packages/ui/src/Button.tsx'))!
    expect(found.distances[0]).toBe(0)
    for (let i = 1; i < found.distances.length; i++) expect(found.distances[i]).toBeGreaterThanOrEqual(found.distances[i - 1])
    expect(found.length).toBeCloseTo(found.distances[found.distances.length - 1])
    expect(found.length).toBeGreaterThan(0)
  })

  it('gives a very short trip, not a lap of the block, from a file to itself', () => {
    const file = at('apps/web/src/main.tsx')
    const found = route(file, file)!
    expect(found.length).toBeGreaterThan(0)
    expect(found.length).toBeLessThan(loopLength(network.loopOf(network.plotOf(file))) / 2)
  })

  it('finds the same route every time', () => {
    const a = route(at('apps/web/src/main.tsx'), at('scripts/deploy.sh'))!
    const b = createRouter(network)(at('apps/web/src/main.tsx'), at('scripts/deploy.sh'))!
    expect(Array.from(a.points)).toEqual(Array.from(b.points))
  })
})

/** The most a vehicle turns in one frame of its drive, in degrees, at 60 frames a second. */
function sharpestTurn(path: Route, scale: number): number {
  let sharpest = 0
  let before: number | null = null
  for (let d = 0; d < path.length; d += (7 * scale) / 60) {
    const { dx, dz } = facingOnRoute(path, d, pointOnRoute(path, d).segment, FACING_REACH * scale)
    const heading = Math.atan2(dz, dx)
    if (before !== null) sharpest = Math.max(sharpest, Math.abs(Math.atan2(Math.sin(heading - before), Math.cos(heading - before))))
    before = heading
  }
  return (sharpest * 180) / Math.PI
}

describe('smooth driving', () => {
  const repos = [flaskText, reactText].map((text) => JSON.parse(text) as RepoData)
  const drives = repos.map((repo) => {
    const { layout } = buildCity(repo)
    const { trips } = buildImportGraph(layout.buildings, repo.files, repo.imports!)
    const route = createRouter(buildRoadNetwork(layout))
    const scale = Math.min(Math.max(layout.avenue / 5, 0.75), 1.6)
    // A spread of trips from all over the repo.
    const some = trips.filter((_, index) => index % Math.ceil(trips.length / 60) === 0)
    return { layout, scale, ways: some.map((trip) => ({ trip, raw: route(layout.buildings[trip.from], layout.buildings[trip.to])! })).filter(({ raw }) => raw.length > 2) }
  })

  it('never drives a stretch only to turn on the spot and come straight back', () => {
    for (const { ways } of drives) {
      for (const { raw } of ways) {
        // Short steps out of a door and across a gutter are fine. A dead end of a car's length is not.
        for (let i = 1; i < raw.points.length / 3 - 1; i++) {
          const leg = (from: number) => [raw.points[from * 3 + 3] - raw.points[from * 3], raw.points[from * 3 + 5] - raw.points[from * 3 + 2]]
          const [[ax, az], [bx, bz]] = [leg(i - 1), leg(i)]
          const [a, b] = [Math.hypot(ax, az), Math.hypot(bx, bz)]
          if (Math.min(a, b) > 1) expect((ax * bx + az * bz) / (a * b)).toBeGreaterThan(-0.9)
        }
      }
    }
  })

  it('rounds every corner, and leaves the two doors where they are', () => {
    for (const { scale, ways } of drives) {
      for (const { raw } of ways) {
        const smooth = roundRoute(raw, BEND * scale)
        const last = smooth.points.length - 3
        for (const axis of [0, 2]) {
          expect(smooth.points[axis]).toBeCloseTo(raw.points[axis], 2)
          expect(smooth.points[last + axis]).toBeCloseTo(raw.points[raw.points.length - 3 + axis], 2)
        }
        expect(sharpestTurn(smooth, scale)).toBeLessThan(25)
      }
    }
  })

  it('keeps clear of the buildings in the bends too, and above the ground', () => {
    for (const { layout, scale, ways } of drives) {
      for (const { trip, raw } of ways) {
        const smooth = roundRoute(raw, BEND * scale)
        expect(buildingsHit(layout.buildings, layout.buildings[trip.from], layout.buildings[trip.to], smooth)).toEqual([])
        for (let share = 0; share <= 1; share += 0.05) {
          const at = pointOnRoute(smooth, share * smooth.length)
          const ground = Math.min(...raw.points.filter((_, i) => i % 3 === 1))
          expect(at.y).toBeGreaterThanOrEqual(ground - 0.01)
        }
      }
    }
  })
})

describe('pointOnRoute', () => {
  const found = createRouter(network)(at('apps/web/src/main.tsx'), at('services/api/app/db.py'))!
  const count = found.points.length / 3

  it('runs from the first point to the last', () => {
    expect(pointOnRoute(found, 0)).toMatchObject({ x: found.points[0], z: found.points[2] })
    const end = pointOnRoute(found, found.length)
    expect(end.x).toBeCloseTo(found.points[count * 3 - 3])
    expect(end.z).toBeCloseTo(found.points[count * 3 - 1])
  })

  it('stays at the ends when asked for somewhere beyond them', () => {
    expect(pointOnRoute(found, -5)).toMatchObject({ x: found.points[0], z: found.points[2] })
    expect(pointOnRoute(found, found.length + 5).x).toBeCloseTo(found.points[count * 3 - 3])
  })

  it('gives the same answer whether or not it is told where to start looking', () => {
    let segment = 0
    for (let d = 0; d <= found.length; d += found.length / 37) {
      const hinted = { ...pointOnRoute(found, d, segment) }
      segment = hinted.segment
      const fresh = pointOnRoute(found, d)
      expect(hinted.x).toBeCloseTo(fresh.x)
      expect(hinted.z).toBeCloseTo(fresh.z)
    }
  })
})

describe('planFleet', () => {
  const options = { streetLength: 2000, selected: null, filter: null }

  it('puts every import in the queue, cars and buses on the road and trains on their lines', () => {
    const fleet = planFleet(graph, layout.buildings, options)
    expect(fleet.road.length + fleet.rail.length).toBe(graph.trips.length)
    expect(fleet.road.every((trip) => trip.vehicle !== 'train')).toBe(true)
    expect(fleet.rail.every((trip) => trip.vehicle === 'train')).toBe(true)
    expect(fleet.focus).toEqual([])
  })

  it('never shows more vehicles than there are trips, or than the city has room for', () => {
    const fleet = planFleet(graph, layout.buildings, options)
    expect(fleet.roadVehicles).toBeLessThanOrEqual(Math.min(fleet.road.length, MAX_ROAD_VEHICLES))
    expect(planFleet(graph, layout.buildings, { ...options, streetLength: 64 }).roadVehicles).toBe(2)
  })

  it('plans the same traffic every time', () => {
    expect(planFleet(graph, layout.buildings, options)).toEqual(planFleet(graph, layout.buildings, options))
  })

  it('leaves only the selected file’s trips, and draws each as an arc', () => {
    const file = at('services/api/app/models.py').index
    const fleet = planFleet(graph, layout.buildings, { ...options, selected: file })
    expect(fleet.focus).toEqual(tripsOf(graph, file))
    expect(fleet.focus.length).toBeLessThanOrEqual(MAX_FOCUS_TRIPS)
    expect([...fleet.road, ...fleet.rail].every((trip) => trip.from === file || trip.to === file)).toBe(true)
    expect(fleet.roadVehicles).toBe(fleet.road.length)
    expect(fleet.rail.length).toBeGreaterThan(0) // the scripts at the top of the repo come in by train
  })

  it('keeps the cars and buses when the selected file has no imports at all, but no train line that could stand in front of it', () => {
    const fleet = planFleet(graph, layout.buildings, { ...options, selected: at('README.md').index })
    expect(fleet.focus).toEqual([])
    expect(fleet.road.length).toBe(graph.trips.filter((trip) => trip.vehicle !== 'train').length)
    expect(fleet.rail).toEqual([])
  })

  it('follows the legend’s spotlight: only trips that touch a spotlighted file', () => {
    const sector = layout.sectors.find((each) => each.name === 'api')!.index
    const fleet = planFleet(graph, layout.buildings, { ...options, filter: { by: 'sector', sector } })
    const shown = [...fleet.road, ...fleet.rail]
    expect(shown.length).toBeGreaterThan(0)
    expect(shown.length).toBeLessThan(graph.trips.length)
    expect(shown.every((trip) => layout.buildings[trip.from].sector === sector || layout.buildings[trip.to].sector === sector)).toBe(true)
  })
})

describe('the tour’s traffic stop', () => {
  it('explains the traffic at the most imported file', () => {
    const stop = trafficStop(layout, graph)!
    expect(stop.title).toBe('Traffic shows imports')
    expect(stop.pick).toEqual({ kind: 'file', index: graph.hubs[0] })
    expect(stop.text).toContain(`\`${layout.buildings[graph.hubs[0]].name}\``)
    expect(stop.text).toContain('the most imported file')
    // Only this stop leaves just one file's traffic on the streets.
    expect(stop.traffic).toBe(true)
    expect(city.tour.some((each) => each.traffic)).toBe(false)
  })

  it('goes to the next most imported file when an earlier stop already went to the first', () => {
    const taken = { title: '', text: '', pick: { kind: 'file' as const, index: graph.hubs[0] }, filter: null }
    const stop = trafficStop(layout, graph, [taken])!
    expect(stop.pick).toEqual({ kind: 'file', index: graph.hubs[1] })
    expect(stop.text).toContain('one of the most imported files')
  })

  it('goes in just before the closing stop', () => {
    const tour = withTrafficStop(city.tour, trafficStop(layout, graph))
    expect(tour).toHaveLength(city.tour.length + 1)
    expect(tour[tour.length - 2].title).toBe('Traffic shows imports')
    expect(tour[tour.length - 1].title).toBe('End of the tour')
  })

  it('is left out while there is no traffic to explain', () => {
    expect(trafficStop(layout, null)).toBeNull()
    expect(withTrafficStop(city.tour, null)).toBe(city.tour)
    const empty = buildImportGraph(layout.buildings, sampleRepo.files, { edges: [], read: 0, readable: 0 })
    expect(trafficStop(layout, empty)).toBeNull()
  })
})
