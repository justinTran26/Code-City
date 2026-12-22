import { describe, expect, it } from 'vitest'
import { buildCity } from '../src/city/buildCity.ts'
import {
  buildTrafficLoops,
  loopLength,
  placeLamps,
  placeLaneDashes,
  placeRoads,
  pointOnLoop,
  type StreetLoop,
} from '../src/city/streets.ts'
import { sampleRepo } from '../src/data/sampleRepo.ts'
import { LABEL_GAP, SLAB_THICKNESS } from '../src/city/layout.ts'

const loop: StreetLoop = { x0: 0, z0: 0, x1: 10, z1: 4, y: 0, level: 1, gap: 2, radius: 0, fileCount: 10, district: 0 }
const rounded: StreetLoop = { ...loop, radius: 1 }

describe('pointOnLoop', () => {
  it('goes clockwise: back edge, right side, front edge, left side', () => {
    expect(pointOnLoop(loop, 0)).toEqual({ x: 0, z: 0, dx: 1, dz: 0 })
    expect(pointOnLoop(loop, 5)).toEqual({ x: 5, z: 0, dx: 1, dz: 0 })
    expect(pointOnLoop(loop, 12)).toEqual({ x: 10, z: 2, dx: 0, dz: 1 })
    expect(pointOnLoop(loop, 19)).toEqual({ x: 5, z: 4, dx: -1, dz: 0 })
    expect(pointOnLoop(loop, 26)).toEqual({ x: 0, z: 2, dx: 0, dz: -1 })
  })

  it('wraps around, forwards and backwards', () => {
    expect(loopLength(loop)).toBe(28)
    expect(pointOnLoop(loop, 28 + 5)).toEqual(pointOnLoop(loop, 5))
    expect(pointOnLoop(loop, -2)).toEqual(pointOnLoop(loop, 26))
  })

  it('rounds the corners without any jumps', () => {
    const length = loopLength(rounded)
    expect(length).toBeCloseTo(28 - 8 + 2 * Math.PI)

    const steps = 400
    let previous = pointOnLoop(rounded, 0)
    for (let i = 1; i <= steps; i++) {
      const point = pointOnLoop(rounded, (i / steps) * length)
      // Never moves further than the distance traveled, and never turns sharply.
      expect(Math.hypot(point.x - previous.x, point.z - previous.z)).toBeLessThanOrEqual(length / steps + 1e-9)
      expect(point.dx * previous.dx + point.dz * previous.dz).toBeGreaterThan(0.99)
      expect(Math.hypot(point.dx, point.dz)).toBeCloseTo(1)
      // Stays inside the loop's rectangle.
      expect(point.x).toBeGreaterThanOrEqual(-1e-9)
      expect(point.x).toBeLessThanOrEqual(10 + 1e-9)
      expect(point.z).toBeGreaterThanOrEqual(-1e-9)
      expect(point.z).toBeLessThanOrEqual(4 + 1e-9)
      previous = point
    }
  })

  it('is halfway around a corner at 45 degrees', () => {
    // First corner starts after the 8-long back edge and is a quarter circle of radius 1.
    const point = pointOnLoop(rounded, 8 + Math.PI / 4)
    expect(point.dx).toBeCloseTo(Math.SQRT1_2)
    expect(point.dz).toBeCloseTo(Math.SQRT1_2)
    expect(point.x).toBeCloseTo(9 + Math.SQRT1_2)
    expect(point.z).toBeCloseTo(1 - Math.SQRT1_2)
  })
})

describe('street furniture', () => {
  const { layout } = buildCity(sampleRepo)
  const loops = buildTrafficLoops(layout)

  it('puts a loop around each large top-level folder', () => {
    expect(loops.length).toBeGreaterThan(0)
    expect(loops.every((each) => each.x1 > each.x0 && each.z1 > each.z0)).toBe(true)
  })

  it('never places more lamps than asked for', () => {
    expect(placeLamps(layout).lamps.length).toBeGreaterThan(0)
    expect(placeLamps(layout, 10).lamps.length).toBeLessThanOrEqual(10)
  })

  it('paints each lane dash only once, and never more than asked for', () => {
    const dashes = placeLaneDashes(layout)
    const spots = new Set(dashes.map((dash) => `${dash.x.toFixed(2)},${dash.z.toFixed(2)},${dash.alongX}`))
    expect(dashes.length).toBeGreaterThan(0)
    expect(spots.size).toBe(dashes.length)
    expect(placeLaneDashes(layout, 20).length).toBeLessThanOrEqual(20)
  })
})

describe('placeRoads', () => {
  const layout = buildCity(sampleRepo).layout
  const roads = placeRoads(layout)

  it('goes around every file and every folder that stands inside a folder', () => {
    const inside = layout.buildings.filter((building) => building.dir !== '').length + layout.districts.filter((district) => district.level > 1).length
    expect(roads).toHaveLength(inside)
    for (const { lot, outer } of roads) {
      expect(outer.x0).toBeLessThan(lot.x0)
      expect(outer.z0).toBeLessThan(lot.z0)
      expect(outer.x1).toBeGreaterThan(lot.x1)
      expect(outer.z1).toBeGreaterThan(lot.z1)
    }
  })

  it('never puts one road on another, because two dark layers would show', () => {
    for (let i = 0; i < roads.length; i++) {
      for (let j = i + 1; j < roads.length; j++) {
        const [a, b] = [roads[i], roads[j]]
        if (a.y !== b.y) continue
        const across = Math.min(a.outer.x1, b.outer.x1) - Math.max(a.outer.x0, b.outer.x0)
        const down = Math.min(a.outer.z1, b.outer.z1) - Math.max(a.outer.z0, b.outer.z0)
        expect(Math.min(across, down)).toBeLessThan(1e-6)
      }
    }
  })

  it('stays on the ground of a folder and off its name', () => {
    for (const { outer, y } of roads) {
      const ground = layout.districts.find(
        (each) =>
          Math.abs((each.level + 1) * SLAB_THICKNESS - y) < 1e-9 &&
          each.x - each.width / 2 <= outer.x0 && each.x + each.width / 2 >= outer.x1 && each.z - each.depth / 2 <= outer.z0 && each.z + each.depth / 2 >= outer.z1,
      )
      expect(ground).toBeDefined()
      // The letters fill about the lower nine tenths of their strip.
      const letters = ground!.z + ground!.depth / 2 - LABEL_GAP - ground!.labelHeight * 0.9
      if (ground!.labelHeight > 0) expect(outer.z1).toBeLessThanOrEqual(letters + 1e-6)
    }
  })
})
