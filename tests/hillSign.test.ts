import { describe, expect, it } from 'vitest'
import { buildCity } from '../src/city/buildCity.ts'
import { STILL_TIME } from '../src/city/cityClock.ts'
import { cornersOf, LETTER_HEIGHT, LETTERS } from '../src/city/hillLetters.ts'
import { buildHill, buildLetters, planHillSign } from '../src/city/hillSign.ts'
import { sampleRepo } from '../src/data/sampleRepo.ts'

/** Twice the area inside a list of corners. More than 0 when they go counterclockwise. */
const turning = (corners: [number, number][]) => corners.reduce((sum, [x, y], i) => sum + x * corners[(i + 1) % corners.length][1] - corners[(i + 1) % corners.length][0] * y, 0)

describe('the letters of the hill sign', () => {
  it('has every character that a repo name can have', () => {
    for (const letter of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_.') expect(LETTERS[letter], letter).toBeDefined()
  })

  it.each(Object.entries(LETTERS))('%s stays inside its own space, with its holes inside it', (_, { width, outline, holes = [], extra }) => {
    const corners = cornersOf(outline)
    expect(turning(corners)).toBeGreaterThan(0)
    for (const [x, y] of [...corners, ...(extra ? cornersOf(extra) : [])]) {
      expect(x).toBeGreaterThanOrEqual(0)
      expect(x).toBeLessThanOrEqual(width)
      expect(y).toBeGreaterThanOrEqual(0)
      expect(y).toBeLessThanOrEqual(LETTER_HEIGHT)
    }
    for (const [x, y] of holes.flatMap(cornersOf)) {
      expect(x > 0 && x < width && y > 0 && y < LETTER_HEIGHT).toBe(true)
    }
  })
})

describe('planHillSign', () => {
  const { layout } = buildCity(sampleRepo)
  const names = ['a', 'vite', 'sample-shop', 'next.js', 'react-native-reanimated-carousel-v2', 'x'.repeat(100)]

  it.each(names)('stands behind the city and is not wider: %s', (name) => {
    const sign = planHillSign(name, layout)!
    expect(sign.letters).toHaveLength(name.length)
    expect(sign.width).toBeLessThanOrEqual(layout.size * 0.861)
    expect(sign.letterHeight).toBeGreaterThan(0)
    // Even the foot of the hill does not reach the city.
    expect(sign.z + sign.hill.halfDepth).toBeLessThan(-layout.size / 2)
    expect(sign.hill.halfWidth).toBeGreaterThan(sign.width / 2)
  })

  it.each(names)('has all letters on the hill: %s', (name) => {
    const sign = planHillSign(name, layout)!
    const hill = buildHill(sign).getAttribute('position')
    /** The ground along the middle of the hill, from the corners of its facets that are nearest. */
    const groundAt = (x: number) => {
      let best = Infinity
      let y = 0
      for (let i = 0; i < hill.count; i++) {
        const away = Math.hypot(hill.getX(i) - x, hill.getZ(i))
        if (away < best) [best, y] = [away, hill.getY(i)]
      }
      return y
    }
    for (const { letter, x, y } of sign.letters) {
      const middle = x + (LETTERS[letter].width * sign.letterHeight) / LETTER_HEIGHT / 2
      expect(Math.abs(y - groundAt(middle)), `${letter} at ${x.toFixed(1)}`).toBeLessThan(sign.hill.height * 0.12)
    }
  })

  it('leaves out what it cannot draw, and says when nothing is left', () => {
    expect(planHillSign('café', layout)!.letters.map(({ letter }) => letter)).toEqual(['C', 'A', 'F'])
    expect(planHillSign('日本', layout)).toBeNull()
  })

  it('rises when high buildings stand in front of it, but not without end', () => {
    const flat = layout.buildings.map((building) => ({ ...building, height: 0.5, baseY: 0 }))
    const heightOver = (height: number) => planHillSign('shop', { ...layout, buildings: flat.map((building) => ({ ...building, height })) })!.hill.height
    expect(heightOver(0.5)).toBeCloseTo(layout.size * 0.07)
    expect(heightOver(layout.size * 0.2)).toBeGreaterThan(heightOver(0.5))
    expect(heightOver(layout.size)).toBeCloseTo(layout.size * 0.16)
    // One tower alone does not move the hill.
    const one = flat.map((building, i) => (i === 0 ? { ...building, height: layout.size * 0.4 } : building))
    expect(planHillSign('a-much-longer-name', { ...layout, buildings: one })!.hill.height).toBeCloseTo(layout.size * 0.07)
  })

  it('builds shapes with nothing broken in them', () => {
    const sign = planHillSign('The-Quick_Fox.9', layout)!
    for (const shape of [buildHill(sign), buildLetters(sign)]) {
      for (const name of Object.keys(shape.attributes)) expect([...shape.getAttribute(name).array].every(Number.isFinite), name).toBe(true)
    }
    const letters = buildLetters(sign).getAttribute('aLetter').array
    expect(new Set(letters).size).toBe(sign.letters.length)
  })

  it('has no light on the letters while the animation is off', () => {
    // The light needs 2.4 of every 9 seconds, and a little more to fade out (see createLetterMaterial).
    expect((STILL_TIME + 4) % 9).toBeGreaterThan(3.5)
  })
})
