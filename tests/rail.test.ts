import { describe, expect, it } from 'vitest'
import { buildCity } from '../src/city/buildCity.ts'
import { createTrackFinder, findLines, MAX_LINES, MAX_TRAINS, planRail, railSizes, stationsOf, trainAt, trainNow, trainSizes, trainsOn, type Station } from '../src/city/rail.ts'
import { CORNERS_PER_BAR, ribbon } from '../src/city/ribbon.ts'
import { pointOnRoute } from '../src/city/routes.ts'
import { buildStation } from '../src/city/stationShape.ts'
import { sampleRepo } from '../src/data/sampleRepo.ts'
import { buildImportGraph } from '../src/imports/graph.ts'
import reactText from '../public/showcase/react--react.json?raw'
import type { RepoData } from '../src/types.ts'

function railOf(repo: RepoData) {
  const { layout } = buildCity(repo)
  const graph = buildImportGraph(layout.buildings, repo.files, repo.imports!)
  return { layout, graph, plan: planRail(layout, graph.trips, createTrackFinder(layout)) }
}

/** Is this place inside the walls of the hall? */
function isInside({ x0, x1, z0, z1 }: Station, x: number, z: number): boolean {
  return x > x0 && x < x1 && z > z0 && z < z1
}

const sample = railOf(sampleRepo)
const react = railOf(JSON.parse(reactText) as RepoData)

describe('findLines', () => {
  it('makes one line for each project that imports another, busiest first', () => {
    const lines = findLines(sample.layout, sample.graph.trips)
    const names = lines.map((line) => `${line.from.name} > ${line.to.name}`)
    expect(names).toContain('web > ui')
    expect(names).toContain('scripts > api')
    expect(new Set(names).size).toBe(names.length)
    const counts = lines.map((line) => line.trips.length)
    expect(counts).toEqual([...counts].sort((a, b) => b - a))
  })

  it('puts every import between projects on exactly one line', () => {
    const trains = sample.graph.trips.filter((trip) => trip.vehicle === 'train')
    expect(findLines(sample.layout, sample.graph.trips).flatMap((line) => line.trips)).toHaveLength(trains.length)
  })
})

describe('planRail', () => {
  it('lays a track from station to station for every line, up to the limit', () => {
    expect(sample.plan.tracks).toHaveLength(Math.min(sample.plan.total, MAX_LINES))
    expect(react.plan.total).toBeGreaterThan(MAX_LINES)
    expect(react.plan.tracks).toHaveLength(MAX_LINES)
    for (const { plan, layout } of [sample, react]) {
      const stations = stationsOf(plan.tracks, layout.avenue)
      for (const { route, from, to } of plan.tracks) {
        const last = route.points.length - 3
        for (const [stop, end] of [[from, 0], [to, last]] as const) {
          const hall = stations.find((station) => station.stop.key === stop.key)!
          expect(isInside(hall, route.points[end], route.points[end + 2]), stop.name).toBe(true)
        }
        expect(route.length).toBeGreaterThan(0)
      }
    }
  })

  it('never runs a track through a building in the sample', () => {
    const { layout, plan } = sample
    for (const { route, y } of plan.tracks) {
      for (let i = 0; i < route.points.length; i += 3) {
        const [x, z] = [route.points[i], route.points[i + 2]]
        const hit = layout.buildings.find((each) => Math.abs(each.x - x) < each.width / 2 && Math.abs(each.z - z) < each.depth / 2 && each.baseY + each.height > y)
        expect(hit?.path).toBeUndefined()
      }
    }
  })

  it('gives lines that start or end at one station different heights', () => {
    for (const { stop, platforms } of stationsOf(react.plan.tracks, react.layout.avenue)) {
      expect(new Set(platforms.map(({ y }) => y)).size, stop.name).toBe(platforms.length)
    }
  })
})

describe('station halls', () => {
  const cities = [sample, react].map(({ plan, layout }) => ({ plan, layout, stations: stationsOf(plan.tracks, layout.avenue) }))

  it('hides a whole train at both ends of its trip, so no train appears or goes away in the open', () => {
    for (const { plan, layout, stations } of cities) {
      const { length, wide, tall } = trainSizes(layout.avenue)
      for (const { route, from, to, y } of plan.tracks) {
        for (const [stop, start] of [[from, 0], [to, route.length - length]] as const) {
          const hall = stations.find((station) => station.stop.key === stop.key)!
          for (let part = 0; part <= 10; part++) {
            const { x, z } = pointOnRoute(route, start + (length * part) / 10, 0)
            expect(isInside(hall, x, z - wide / 2) && isInside(hall, x, z + wide / 2), `${stop.name} ${part}`).toBe(true)
          }
          expect(y).toBeGreaterThan(hall.floor)
          expect(y + tall).toBeLessThan(hall.eaves)
        }
      }
    }
  })

  it('has a door wherever a track goes through an end wall', () => {
    for (const { plan, layout, stations } of cities) {
      const { width } = railSizes(layout.avenue)
      for (const hall of stations) {
        for (const { key, route: { points }, y } of plan.tracks) {
          if (y + width < hall.floor || y > hall.roof) continue
          for (let i = 3; i < points.length; i += 3) {
            const z = points[i + 2]
            if (Math.abs(points[i - 1] - z) > 0.01 || z < hall.z0 || z > hall.z1) continue
            for (const [side, wall] of [[-1, hall.x0], [1, hall.x1]] as const) {
              if ((points[i - 3] - wall) * (points[i] - wall) >= 0) continue
              const door = hall.doors.find((each) => each.side === side && Math.abs(each.z - z) < 0.01 && Math.abs(each.y - y) < 0.01)
              expect(door, `${key} at ${hall.stop.name}`).toBeDefined()
            }
          }
        }
      }
    }
  })

  it('stands clear of buildings and of other halls', () => {
    for (const { layout, stations } of cities) {
      for (const hall of stations) {
        const touches = (x0: number, x1: number, z0: number, z1: number) => hall.x0 < x1 && hall.x1 > x0 && hall.z0 < z1 && hall.z1 > z0
        const building = layout.buildings.find((each) => each.baseY + each.height > hall.floor && touches(each.x - each.width / 2, each.x + each.width / 2, each.z - each.depth / 2, each.z + each.depth / 2))
        expect(building?.path, hall.stop.name).toBeUndefined()
        const other = stations.find((each) => each !== hall && each.floor < hall.roof && each.roof > hall.floor && touches(each.x0, each.x1, each.z0, each.z1))
        expect(other?.stop.name, hall.stop.name).toBeUndefined()
      }
    }
  })

  it('draws every hall from the ground to its roof', () => {
    for (const { layout, stations } of cities) {
      for (const hall of stations) {
        const shape = buildStation(hall, layout.avenue)
        shape.computeBoundingBox()
        const { min, max } = shape.boundingBox!
        expect(Number.isFinite(min.x + max.x + min.z + max.z)).toBe(true)
        expect(min.y).toBeLessThan(hall.floor)
        expect(max.y).toBeGreaterThanOrEqual(hall.roof - 0.01)
        shape.dispose()
      }
    }
  })
})

describe('trains', () => {
  it('starts every train of a new line at its station', () => {
    const [began, count, seconds, rest] = [100, 3, 10, 2]
    const out = (time: number, train: number) => trainNow(time, began, train, count, 5, seconds, rest).since
    for (let train = 0; train < count; train++) {
      expect(out(began - 1, train)).toBe(-1)
      // The first time that a train is on its way, its trip has only just begun.
      let time = began
      while (out(time, train) < 0) time += 0.05
      expect(out(time, train)).toBeLessThan(0.1)
      expect(time - began).toBeLessThanOrEqual(seconds + rest)
    }
    expect(out(began + 0.05, 0)).toBeGreaterThanOrEqual(0)
  })

  it('runs more trains on busier lines, within limits', () => {
    const { length } = trainSizes(react.layout.avenue)
    for (const track of react.plan.tracks) {
      const count = trainsOn(track, length)
      expect(count).toBeGreaterThanOrEqual(1)
      expect(count).toBeLessThanOrEqual(Math.min(MAX_TRAINS, track.trips.length))
    }
    const { route } = react.plan.tracks[0]
    const trips = react.plan.tracks[0].trips
    expect(trainsOn({ route, trips }, 1)).toBeGreaterThan(trainsOn({ route, trips: trips.slice(0, 2) }, 1))
  })

  it('takes every import of a line in turn', () => {
    const seen = new Set<number>()
    for (let time = 0; time < 400; time += 1) for (let train = 0; train < 2; train++) seen.add(trainAt(time, train, 2, 7, 10, 2).trip)
    expect([...seen].sort()).toEqual([0, 1, 2, 3, 4, 5, 6])
  })

  it('keeps the trains of a line evenly spaced', () => {
    const a = trainAt(100, 0, 2, 5, 10, 2).since
    const b = trainAt(100, 1, 2, 5, 10, 2).since
    expect(Math.abs(a - b)).toBeCloseTo(6)
  })
})

describe('ribbon', () => {
  it('draws the start of the path first, so a track can grow', () => {
    const route = { points: Float32Array.from([0, 0, 0, 5, 0, 0, 10, 0, 0]), distances: Float32Array.from([0, 5, 10]), length: 10 }
    const position = ribbon(route, [{ aside: 0, bottom: -1, top: 0, width: 2, color: '#ffffff', side: '#000000' }]).getAttribute('position')
    expect(position.count).toBe(2 * CORNERS_PER_BAR)
    for (let i = 0; i < CORNERS_PER_BAR; i++) expect(position.getX(i)).toBeLessThanOrEqual(5)
  })
})
