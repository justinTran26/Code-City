import { describe, expect, it } from 'vitest'
import { buildCity } from '../src/city/buildCity.ts'
import { bestElevation, facingOf, shareInSight } from '../src/city/facing.ts'
import type { Building } from '../src/city/layout.ts'
import { sampleRepo } from '../src/data/sampleRepo.ts'

const { buildings } = buildCity(sampleRepo).layout
const DEGREES = 180 / Math.PI
const like = (more: Partial<Building>): Building => ({ ...buildings[0], x: 0, z: 0, baseY: 0, width: 4, depth: 4, height: 12, ...more })

describe('where the camera stands after a click', () => {
  it('looks at every building from the front, and never from high above', () => {
    let corners = 0
    for (const building of buildings) {
      const { theta, elevation } = facingOf(building, buildings, () => 26)
      // At most a look at a corner, and only when a neighbor hides a part of the front.
      expect(Math.abs(theta) * DEGREES, building.path).toBeLessThan(50)
      expect(elevation * DEGREES, building.path).toBeLessThan(45)
      if (Math.abs(theta) * DEGREES > 30) corners++
    }
    expect(corners).toBeLessThan(buildings.length / 3)
  })

  it('stands low before a tower, and higher only before something flat', () => {
    expect(bestElevation({ height: 60, width: 4, depth: 4 }) * DEGREES).toBeLessThan(12)
    expect(bestElevation({ height: 2, width: 4, depth: 4 }) * DEGREES).toBeLessThan(23)
    expect(bestElevation({ height: 0.3, width: 4, depth: 4 }) * DEGREES).toBeGreaterThan(30)
  })

  it('climbs over a neighbor that hides the front', () => {
    const building = like({})
    const wall = like({ z: 8, width: 40, height: 12 })
    const open = facingOf(building, [building], () => 30)
    const blocked = facingOf(building, [building, wall], () => 30)
    expect(shareInSight(building, [], open, 30)).toBe(1)
    expect(shareInSight(building, [wall], open, 30)).toBeLessThan(0.5)
    expect(blocked.elevation).toBeGreaterThan(open.elevation)
    expect(shareInSight(building, [wall], blocked, 30)).toBeGreaterThan(shareInSight(building, [wall], open, 30))
  })

  it('goes around to another side when a neighbor hides all of the front', () => {
    const building = like({ height: 4 })
    const wall = like({ z: 7, width: 60, height: 60 })
    const found = facingOf(building, [building, wall], () => 30)
    expect(shareInSight(building, [wall], found, 30)).toBeGreaterThan(0.6)
  })

  it('does not stop behind a train track', () => {
    const building = like({ height: 6 })
    const open = facingOf(building, [building], () => 30)
    const track = { x: 0, z: 14, width: 200, depth: 1.5, baseY: 5.5, height: 2.5 }
    const found = facingOf(building, [building], () => 30, [track])
    expect(shareInSight(building, [track], found, 30)).toBeGreaterThanOrEqual(shareInSight(building, [track], open, 30))
    expect(shareInSight(building, [track], found, 30)).toBeGreaterThan(0.9)
  })
})
