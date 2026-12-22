import { describe, expect, it } from 'vitest'
import { buildCity } from '../src/city/buildCity.ts'
import { sampleRepo } from '../src/data/sampleRepo.ts'
import { importsOf } from '../src/imports/graph.ts'
import { buildingTooltip, folderTooltip } from '../src/ui/tooltipText.ts'

const { layout } = buildCity(sampleRepo)
const buildingAt = (path: string) => layout.buildings.find((building) => building.path === path)!

describe('the text of the app', () => {
  it('never puts a dot between two pieces of text', () => {
    const files = import.meta.glob<string>(['../src/**/*.{ts,tsx}', '../index.html'], { query: '?raw', import: 'default', eager: true })
    expect(Object.keys(files).length).toBeGreaterThan(50)
    expect(Object.values(files).every((text) => text.length > 0)).toBe(true)
    const withDots = Object.keys(files).filter((name) => /[·•∙⋅]|&middot;|&bull;|\\u00b7|\\u2022/i.test(files[name]))
    expect(withDots).toEqual([])
  })

  it('says how many imports each vehicle stands for', () => {
    expect(importsOf('car', 1875)).toBe('1,875 imports between two files in the same project')
    expect(importsOf('car', 1)).toBe('1 import between two files in the same project')
    expect(importsOf('bus', 240)).toBe('240 imports of the most imported files')
    expect(importsOf('train', 3)).toBe('3 imports from one project to a different project')
  })

  it('says one thing in each line about a building', () => {
    const code = layout.buildings.find((building) => building.kind === 'code' && !building.landmark && building.sector !== null && building.lines !== null)!
    expect(buildingTooltip(code, layout).lines).toEqual([
      `Code file in ${layout.sectors[code.sector!].name}`,
      expect.stringMatching(new RegExp(`^Approximately [\\d,]+ lines? of ${code.language.name}$`)),
    ])
    expect(buildingTooltip(buildingAt('README.md'), layout).lines[0]).toBe('README (library)')
    const image = layout.buildings.find((building) => building.lines === null)!
    expect(buildingTooltip(image, layout).lines[1]).toMatch(/^[\d.]+ (B|KB|MB)$/)
  })

  it('says one thing in each line about a folder', () => {
    const sector = layout.districts.find((district) => district.isSector)!
    expect(folderTooltip(sector, layout).lines).toEqual([expect.stringMatching(/^(App|Service|Package) with \d+ files?$/), expect.stringMatching(/^Total size: /)])
    const zone = layout.districts.find((district) => district.zone && !district.isSector)!
    expect(folderTooltip(zone, layout).lines[1]).toMatch(/^Most files: [a-z]+$/)
    expect(folderTooltip(layout.districts[0], layout)).toMatchObject({ title: 'sample-shop', lines: ['93 files', expect.stringMatching(/^Total size: /)] })
  })
})
