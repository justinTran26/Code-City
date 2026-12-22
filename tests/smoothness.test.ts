import { describe, expect, it } from 'vitest'
import { frameStep, LONGEST_STEP } from '../src/city/cityClock.ts'
import { adjustSharpness, FULL_SHARPNESS, pixelRatio, SLOW_FRAME_MS, typicalFrame, type Sharpness } from '../src/city/smoothness.ts'

/** Runs spell after spell on a computer whose frame time depends on the sharpness level. */
function run(frameMs: (level: number) => number, spells = 20): Sharpness {
  let state = FULL_SHARPNESS
  for (let i = 0; i < spells; i++) state = adjustSharpness(state, frameMs(state.level))
  return state
}

describe('adjustSharpness', () => {
  it('leaves a fast computer at full sharpness', () => {
    expect(run(() => 16.7)).toEqual(FULL_SHARPNESS)
  })

  it('forgives one slow spell', () => {
    const suspect = adjustSharpness(FULL_SHARPNESS, 60)
    expect(suspect.level).toBe(0)
    expect(adjustSharpness(suspect, 16.7)).toEqual(FULL_SHARPNESS)
  })

  it('goes down only as far as it has to', () => {
    // Frame time follows the number of pixels.
    const pixels = [1, 0.64, 0.42, 0.25]
    expect(run((level) => 30 * pixels[level]).level).toBe(1)
    expect(run((level) => 50 * pixels[level]).level).toBe(2)
  })

  it('goes back to full sharpness when fewer pixels do not help', () => {
    const state = run(() => 33.3)
    expect(state).toMatchObject({ level: 0, settled: true })
  })

  it('keeps the steps that did help', () => {
    const state = run((level) => [100, 60, 58, 58][level])
    expect(state).toMatchObject({ level: 1, settled: true })
  })

  it('stops at the lowest level', () => {
    expect(run((level) => 400 / 2 ** level)).toMatchObject({ level: 3, settled: true })
  })

  it('does not swing back and forth', () => {
    const seen: number[] = []
    let state = FULL_SHARPNESS
    for (let i = 0; i < 60; i++) {
      state = adjustSharpness(state, state.level === 0 ? SLOW_FRAME_MS + 6 : 20)
      seen.push(state.level)
    }
    expect(seen.filter((level, i) => i > 0 && level !== seen[i - 1])).toHaveLength(1)
  })
})

describe('pixelRatio', () => {
  it('starts sharp and never goes below what a plain screen has', () => {
    expect(pixelRatio(FULL_SHARPNESS)).toBe(2)
    expect(pixelRatio({ ...FULL_SHARPNESS, level: 3 })).toBe(1)
  })
})

describe('typicalFrame', () => {
  it('ignores one long pause', () => {
    expect(typicalFrame([16, 17, 900, 16, 17, 16, 17, 16, 17, 16])).toBeLessThan(18)
    expect(typicalFrame([])).toBe(0)
  })

  it('notices when every second frame is late', () => {
    expect(typicalFrame([13, 27, 13, 27, 13, 27, 13, 27, 13, 27, 13, 27])).toBeGreaterThan(17)
  })
})

describe('frameStep', () => {
  it('carries on after a pause instead of leaping ahead', () => {
    expect(frameStep(0.016)).toBe(0.016)
    expect(frameStep(4)).toBe(LONGEST_STEP)
    expect(frameStep(-1)).toBe(0)
  })
})
