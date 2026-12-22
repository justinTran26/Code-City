import { describe, expect, it } from 'vitest'
import flask from '../public/showcase/pallets--flask.json?raw'
import react from '../public/showcase/react--react.json?raw'
import vite from '../public/showcase/vitejs--vite.json?raw'
import { buildCity } from '../src/city/buildCity.ts'
import type { Building } from '../src/city/layout.ts'
import { sampleRepo } from '../src/data/sampleRepo.ts'
import type { FileEntry, RepoData } from '../src/types.ts'

/** Pairs of buildings that stand in each other. */
function overlaps(buildings: Building[]): string[] {
  const found: string[] = []
  const left = (each: Building) => each.x - each.width / 2
  const sorted = [...buildings].sort((a, b) => left(a) - left(b))
  sorted.forEach((a, index) => {
    for (let next = index + 1; next < sorted.length && left(sorted[next]) < a.x + a.width / 2 - 1e-3; next++) {
      const b = sorted[next]
      if (Math.abs(a.z - b.z) < (a.depth + b.depth) / 2 - 1e-3) found.push(`${a.path} and ${b.path}`)
    }
  })
  return found
}

describe('buildings never stand in each other', () => {
  it.each([
    ['flask', JSON.parse(flask) as RepoData],
    ['vite', JSON.parse(vite) as RepoData],
    ['react', JSON.parse(react) as RepoData],
    ['the sample', sampleRepo],
  ])('in %s', (_, data) => {
    const { buildings } = buildCity(data).layout
    expect(overlaps(buildings)).toEqual([])
    for (const each of buildings) {
      expect(each.width).toBeLessThanOrEqual(each.lotWidth)
      expect(each.depth).toBeLessThanOrEqual(each.lotDepth)
    }
  })

  it('in a tiny, deep package beside a huge one', () => {
    const files: FileEntry[] = Array.from({ length: 900 }, (_, index) => [`packages/big/src/part${index % 30}/f${index}.ts`, 2000])
    files.push(['packages/tiny/package.json', 200], ['packages/tiny/src/a/b/index.ts', 500], ['packages/tiny/src/a/c/index.ts', 500])
    const { layout } = buildCity({ ...sampleRepo, files, imports: undefined })
    expect(overlaps(layout.buildings)).toEqual([])
    // Giving a file more ground must not change what a folder says it holds.
    expect(layout.districts.find((district) => district.path === 'packages/tiny')?.fileCount).toBe(3)
  })
})
