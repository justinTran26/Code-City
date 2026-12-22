import { describe, expect, it } from 'vitest'
import { buildCity } from '../src/city/buildCity.ts'
import { clampToCity, districtAt, EDGE_MARGIN, groundHit, isArrowKey, keyAction, moveDirection, type NavAction } from '../src/city/navigation.ts'
import { sampleRepo } from '../src/data/sampleRepo.ts'

const held = (...actions: NavAction[]) => new Set(actions)

describe('keyAction', () => {
  it.each([
    ['KeyW', 'w', 'forward'],
    ['ArrowUp', 'ArrowUp', 'forward'],
    ['KeyS', 's', 'back'],
    ['KeyA', 'a', 'left'],
    ['ArrowRight', 'ArrowRight', 'right'],
    ['KeyQ', 'q', 'turnLeft'],
    ['KeyE', 'e', 'turnRight'],
    ['KeyR', 'r', 'tiltUp'],
    ['KeyF', 'f', 'tiltDown'],
    ['Equal', '=', 'zoomIn'],
    ['Equal', '+', 'zoomIn'],
    ['NumpadAdd', '+', 'zoomIn'],
    ['Minus', '-', 'zoomOut'],
    ['Digit0', '0', 'home'],
    ['Home', 'Home', 'home'],
  ])('%s (%s) means %s', (code, key, action) => {
    expect(keyAction(code, key)).toBe(action)
  })

  it('goes by where a letter key is, not what it types', () => {
    // On a French keyboard the key in the W position types "z".
    expect(keyAction('KeyW', 'z')).toBe('forward')
    expect(keyAction('KeyZ', 'w')).toBeNull()
  })

  it('leaves other keys alone', () => {
    expect(keyAction('KeyG', 'g')).toBeNull()
    expect(keyAction('Slash', '/')).toBeNull() // search
    expect(keyAction('Escape', 'Escape')).toBeNull()
    expect(keyAction('Enter', 'Enter')).toBeNull()
  })

  it('knows the arrow keys, which the tour borrows', () => {
    expect(isArrowKey('ArrowLeft')).toBe(true)
    expect(isArrowKey('KeyA')).toBe(false)
  })
})

describe('moveDirection', () => {
  it('moves away from the viewer for "forward", from wherever they look', () => {
    // From the front (angle 0) the camera looks toward -z.
    const ahead = moveDirection(held('forward'), 0)
    expect(ahead.x).toBeCloseTo(0)
    expect(ahead.z).toBeCloseTo(-1)
    const right = moveDirection(held('right'), 0)
    expect(right.x).toBeCloseTo(1)
    expect(right.z).toBeCloseTo(0)
    // A quarter turn round: looking from +x toward -x.
    const turned = moveDirection(held('forward'), Math.PI / 2)
    expect(turned.x).toBeCloseTo(-1)
    expect(turned.z).toBeCloseTo(0)
    const sideways = moveDirection(held('right'), Math.PI / 2)
    expect(sideways.x).toBeCloseTo(0)
    expect(sideways.z).toBeCloseTo(-1)
  })

  it('goes no faster on a diagonal, and nowhere when keys cancel out', () => {
    const diagonal = moveDirection(held('forward', 'right'), 0.4)
    expect(Math.hypot(diagonal.x, diagonal.z)).toBeCloseTo(1)
    expect(moveDirection(held('left', 'right'), 0)).toEqual({ x: 0, z: 0 })
    expect(moveDirection(held('turnLeft', 'zoomIn'), 0)).toEqual({ x: 0, z: 0 })
  })
})

describe('clampToCity', () => {
  it('leaves points inside the city alone and pulls the rest back to just past the edge', () => {
    expect(clampToCity(10, -20, 100)).toEqual({ x: 10, z: -20 })
    const limit = 50 * (1 + EDGE_MARGIN * 2)
    expect(clampToCity(900, -900, 100)).toEqual({ x: limit, z: -limit })
    expect(clampToCity(0, 51, 100)).toEqual({ x: 0, z: 51 }) // the margin
  })
})

describe('groundHit', () => {
  it('finds where a line of sight lands', () => {
    // From 10 up, looking down at 45 degrees along -z: lands 10 away.
    const [x, z] = groundHit({ x: 0, y: 10, z: 0 }, { x: 0, y: -1, z: -1 }, 1000)
    expect(x).toBeCloseTo(0)
    expect(z).toBeCloseTo(-10)
    expect(groundHit({ x: 3, y: 10, z: 4 }, { x: 0, y: -1, z: 0 }, 1000)).toEqual([3, 4]) // straight down
  })

  it('cuts off lines that point at the sky or land too far away', () => {
    expect(groundHit({ x: 0, y: 10, z: 0 }, { x: 1, y: 0.2, z: 0 }, 50)[0]).toBeCloseTo(50)
    expect(groundHit({ x: 0, y: 10, z: 0 }, { x: 1, y: -0.001, z: 0 }, 50)[0]).toBeCloseTo(50)
  })
})

describe('districtAt', () => {
  const { layout, districtByPath } = buildCity(sampleRepo)
  const district = (path: string) => layout.districts[districtByPath.get(path)!]

  it('finds the innermost folder under a point', () => {
    for (const building of layout.buildings) {
      // The files at the top of the repo share an unnamed block, so they sit on the repo itself.
      expect(districtAt(layout.districts, building.x, building.z)?.path ?? null, building.path).toBe(building.dir)
    }
  })

  it('answers with a bigger folder when asked from far away, and the repo from furthest of all', () => {
    const src = district('apps/web/src')
    const inner = districtAt(layout.districts, src.x, src.z)!
    const outer = districtAt(layout.districts, src.x, src.z, Math.max(src.width, src.depth) + 0.01)!
    expect(inner.path.startsWith('apps/web/src')).toBe(true)
    expect(outer.level).toBeLessThan(src.level)
    expect(districtAt(layout.districts, src.x, src.z, layout.size * 2)!.level).toBe(0)
  })

  it('is null off the edge of the city', () => {
    expect(districtAt(layout.districts, layout.size * 3, 0)).toBeNull()
  })
})
