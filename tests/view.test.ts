import { describe, expect, it } from 'vitest'
import { nearestDrawn } from '../src/city/view.ts'

describe('nearestDrawn', () => {
  const size = 300
  const tallest = 67

  it('stays close to the camera when it is between the buildings', () => {
    expect(nearestDrawn(size, tallest, 5)).toBeCloseTo(0.6)
    expect(nearestDrawn(10, 5, 1)).toBeGreaterThanOrEqual(0.1)
  })

  it('moves out as the camera climbs, but never reaches the tallest thing in the city', () => {
    let before = 0
    for (let height = 0; height < 2000; height += 50) {
      const near = nearestDrawn(size, tallest, height)
      expect(near).toBeGreaterThanOrEqual(before)
      if (height > tallest + size * 0.4) expect(near).toBeLessThan(height - tallest)
      before = near
    }
    expect(before).toBeGreaterThan(500)
  })
})
