import { describe, expect, it } from 'vitest'
import { buildCity } from '../src/city/buildCity.ts'
import flaskText from '../public/showcase/pallets--flask.json?raw'
import reactText from '../public/showcase/react--react.json?raw'
import viteText from '../public/showcase/vitejs--vite.json?raw'
import { sampleRepo } from '../src/data/sampleRepo.ts'
import type { FileEntry, RepoData } from '../src/types.ts'

function repoWith(files: FileEntry[]): RepoData {
  return { owner: 'o', repo: 'r', branch: 'main', description: '', stars: 0, fetchedAt: 0, files }
}

/** The preloaded repos: real ones, with all the odd folders a hand-made sample does not have. */
const showcases = [flaskText, viteText, reactText].map((text) => buildCity(JSON.parse(text) as RepoData))

describe('the guided tour', () => {
  const city = buildCity(sampleRepo)
  const { buildings, districts } = city.layout
  const titles = city.tour.map((stop) => stop.title)

  it('explains each thing in the city once, ending with what to do next', () => {
    expect(titles).toEqual([
      'This city shows sample-shop',
      'Sectors are services, apps and packages',
      'Blocks are folders',
      'High buildings have more lines of code',
      'Color shows the language',
      'Landmarks are files that all developers know',
      'Building sites are tests',
      'Show homes are examples',
      'Parks are documentation',
      'Murals are stylesheets',
      'Pylons are utilities',
      'Workshops are scripts and tools',
      'Control boxes are config files',
      'Warehouses are generated files',
      'Billboards are images and fonts',
      'End of the tour',
    ])
  })

  it('goes somewhere new at every stop, so each "Next" moves the camera', () => {
    for (const tour of [city.tour, ...showcases.map((each) => each.tour)]) {
      const places = tour.filter((stop) => stop.pick).map((stop) => `${stop.pick!.kind}:${stop.pick!.index}`)
      expect(new Set(places).size).toBe(places.length)
      // Two stops in a row never both show the whole city.
      tour.forEach((stop, index) => expect(index > 0 && !stop.pick && !tour[index - 1].pick, stop.title).toBe(false))
    }
  })

  it('goes to one building for each kind of file, close enough to see its shape', () => {
    const kindOfStop: Record<string, string> = {
      'Building sites are tests': 'test',
      'Show homes are examples': 'example',
      'Parks are documentation': 'docs',
      'Murals are stylesheets': 'style',
      'Pylons are utilities': 'util',
      'Workshops are scripts and tools': 'tool',
      'Control boxes are config files': 'config',
      'Warehouses are generated files': 'generated',
      'Billboards are images and fonts': 'asset',
    }
    for (const stop of city.tour) {
      const kind = kindOfStop[stop.title]
      if (!kind) continue
      expect(stop.pick!.kind, stop.title).toBe('file')
      expect(buildings[stop.pick!.index].kind, stop.title).toBe(kind)
      expect(stop.text, stop.title).toContain(`\`${buildings[stop.pick!.index].name}\``)
    }
  })

  it('keeps every stop short: six sentences at most', () => {
    for (const tour of [city.tour, ...showcases.map((each) => each.tour)]) {
      for (const stop of tour) {
        const sentences = stop.text.split(/(?<=[.!?])\s+(?=[A-Z`0-9])/)
        expect(sentences.length, stop.title).toBeLessThanOrEqual(6)
        for (const sentence of sentences) expect(sentence.split(/\s+/).length, sentence).toBeLessThanOrEqual(25)
      }
    }
  })

  it('shows a color beside the title only at the stop about language', () => {
    expect(city.tour.filter((stop) => stop.color).map((stop) => stop.title)).toEqual(['Color shows the language'])
  })

  it('points every stop at something that exists', () => {
    for (const stop of city.tour) {
      if (!stop.pick) continue
      const list = stop.pick.kind === 'file' ? buildings : districts
      expect(list[stop.pick.index], stop.title).toBeDefined()
    }
  })

  it('uses real examples from the repo', () => {
    const stop = (title: string) => city.tour.find((each) => each.title === title)!
    const fileAt = (title: string) => buildings[stop(title).pick!.index].path

    const sectors = stop('Sectors are services, apps and packages')
    expect(districts[sectors.pick!.index].path).toBe('apps/web')
    expect(sectors.text).toContain('2 services, 1 app and 1 package')
    expect(sectors.text).toContain('an app with its own `package.json`')
    expect(sectors.filter).toEqual({ by: 'sector', sector: 0 })

    // The folders stop steps into the sector the stop before it showed.
    expect(districts[stop('Blocks are folders').pick!.index].path).toBe('apps/web/src')
    expect(stop('Blocks are folders').text).toContain('a folder in `web`')
    expect(stop('Blocks are folders').text).toContain('25 files')
    expect(fileAt('High buildings have more lines of code')).toBe('apps/web/src/pages/legacyCheckout.js')
    expect(stop('High buildings have more lines of code').text).toContain('approximately 2,667 lines')
    expect(stop('Color shows the language').filter).toEqual({ by: 'language', name: 'TypeScript' })
    expect(fileAt('Building sites are tests')).toBe('services/api/tests/test_orders.py')
    expect(stop('Building sites are tests').text).toContain('The folder `tests` has a fence and a crane')
    expect(stop('Building sites are tests').text).toContain('9 test files')
    expect(fileAt('Landmarks are files that all developers know')).toBe('README.md')
    expect(stop('Landmarks are files that all developers know').text).toContain('a vault')
    expect(fileAt('Murals are stylesheets')).toBe('apps/web/src/styles/checkout.css')
    expect(fileAt('Billboards are images and fonts')).toBe('apps/web/public/hero.png')
    // The README is a library now, so the park the tour visits is another document.
    expect(fileAt('Parks are documentation')).toBe('docs/architecture.md')
    // Both lockfiles are vaults, so the warehouse the tour visits is the built bundle.
    expect(fileAt('Warehouses are generated files')).toBe('apps/web/dist/app.bundle.js')
  })

  it('skips what a repo does not have', () => {
    const plain = buildCity(repoWith([['src/a.ts', 10], ['src/b.ts', 20], ['lib/c.py', 30]]))
    const plainTitles = plain.tour.map((stop) => stop.title)
    expect(plainTitles).toEqual(['This city shows r', 'Blocks are folders', 'High buildings have more lines of code', 'Color shows the language', 'End of the tour'])
    // With no sectors, the folders stop says the repo is a single project.
    expect(plain.tour.find((stop) => stop.title === 'Blocks are folders')!.text).toContain('single project')
  })

  it('still works for a repo with one file', () => {
    const tiny = buildCity(repoWith([['main.py', 100]]))
    expect(tiny.tour.length).toBeGreaterThanOrEqual(3)
    expect(tiny.tour.at(-1)!.title).toBe('End of the tour')
  })
})
