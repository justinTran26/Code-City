import { describe, expect, it } from 'vitest'
import type { CityPick } from '../src/city/City.tsx'
import { markedPicks, samePick } from '../src/city/picks.ts'

const file = (index: number): CityPick => ({ kind: 'file', index })

describe('markedPicks', () => {
  it('marks the selected one last, after those that fade out', () => {
    expect(markedPicks([file(1), file(2)], file(3))).toEqual([file(1), file(2), file(3)])
    expect(markedPicks([file(1)], null)).toEqual([file(1)])
  })

  it('marks a building once when it is closed and selected again at once', () => {
    const again = file(14)
    const marks = markedPicks([file(14), file(2), file(14)], again)
    expect(marks).toEqual([file(2), again])
    expect(marks[1]).toBe(again)
  })

  it('tells a file from a folder with the same number', () => {
    expect(samePick(file(0), { kind: 'dir', index: 0 })).toBe(false)
    expect(markedPicks([file(0)], { kind: 'dir', index: 0 })).toHaveLength(2)
  })
})
