import { describe, expect, it } from 'vitest'
import { buildCity } from '../src/city/buildCity.ts'
import { SPECIAL_KINDS } from '../src/city/fileKinds.ts'
import { LANDMARK_KINDS, LANDMARKS } from '../src/city/landmarks.ts'
import { importStops, withImportStops } from '../src/city/tour.ts'
import { planTraffic, stationsIn } from '../src/city/trafficPlan.ts'
import { buildImportGraph, type ImportGraph } from '../src/imports/graph.ts'
import flaskText from '../public/showcase/pallets--flask.json?raw'
import reactText from '../public/showcase/react--react.json?raw'
import viteText from '../public/showcase/vitejs--vite.json?raw'
import { sampleRepo } from '../src/data/sampleRepo.ts'
import type { FileEntry, RepoData } from '../src/types.ts'

function repoWith(files: FileEntry[]): RepoData {
  return { owner: 'o', repo: 'r', branch: 'main', description: '', stars: 0, fetchedAt: 0, files }
}

/** A city with its imports, and the whole tour as the app shows it. */
function toured(data: RepoData) {
  const city = buildCity(data)
  const graph = buildImportGraph(city.layout.buildings, data.files, data.imports!)
  return { ...city, graph, whole: withImportStops(city.tour, importStops(city.layout, graph, city.tour)) }
}

/** The preloaded repos: real ones, with all the odd folders a hand-made sample does not have. */
const showcases = [flaskText, viteText, reactText].map((text) => toured(JSON.parse(text) as RepoData))

describe('the guided tour', () => {
  const city = toured(sampleRepo)
  const { buildings, districts } = city.layout
  const titles = city.whole.map((stop) => stop.title)
  const everyTour = [city, ...showcases].map((each) => each.whole)

  it('explains each thing in the city once, ending with what to do next', () => {
    expect(titles).toEqual([
      'This city shows sample-shop',
      'Sectors are services, apps and packages',
      'Blocks are folders',
      'High buildings have more lines of code',
      'Color shows the language',
      'Landmarks are files that all developers know',
      'Building sites are tests',
      'Parks are documentation',
      'Murals are stylesheets',
      'Pylons are utilities',
      'Workshops are scripts and tools',
      'Control boxes are config files',
      'Warehouses are generated files',
      'Billboards are images and fonts',
      'Traffic shows imports',
      'Trains and stations connect projects',
      'Traffic cones are TODO notes',
      'Ghosts show possible dead code',
      'End of the tour',
    ])
  })

  it('goes somewhere new at every stop, so each "Next" moves the camera', () => {
    for (const tour of everyTour) {
      const places = tour.filter((stop) => stop.pick).map((stop) => `${stop.pick!.kind}:${stop.pick!.index}`)
      expect(new Set(places).size).toBe(places.length)
      // Two stops in a row never both show the whole city.
      tour.forEach((stop, index) => expect(index > 0 && !stop.pick && !tour[index - 1].pick, stop.title).toBe(false))
    }
  })

  it('leaves out nothing that the city shows', () => {
    for (const { layout, graph, whole } of [city, ...showcases]) {
      const visited = new Set(whole.map((stop) => (stop.pick?.kind === 'file' ? layout.buildings[stop.pick.index].kind : null)))
      // Example files are left to the legend on purpose.
      for (const kind of SPECIAL_KINDS) if (layout.kinds[kind] > 0 && kind !== 'example') expect(visited, kind).toContain(kind)
      expect(visited).not.toContain('example')
      const landmarks = whole.find((stop) => stop.title === 'Landmarks are files that all developers know')!.text.toLowerCase()
      for (const kind of LANDMARK_KINDS) if ((layout.landmarks[kind] ?? 0) > 0) expect(landmarks).toContain(LANDMARKS[kind].label.toLowerCase())

      const has = (title: string) => whole.some((stop) => stop.title === title)
      expect(has('Sectors are services, apps and packages')).toBe(layout.sectors.length > 0)
      expect(has('Traffic shows imports')).toBe(graph.trips.some((trip) => trip.vehicle !== 'train'))
      expect(has('Trains and stations connect projects')).toBe(graph.trips.some((trip) => trip.vehicle === 'train'))
      expect(has('Traffic cones are TODO notes')).toBe(graph.todos.some((notes) => notes > 0))
      expect(has('Ghosts show possible dead code')).toBe((graph.unused?.length ?? 0) > 0)
    }
  })

  it('goes to one building for each kind of file, close enough to see its shape', () => {
    const kindOfStop: Record<string, string> = {
      'Building sites are tests': 'test',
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
    for (const tour of everyTour) {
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
    for (const stop of city.whole) {
      if (!stop.pick) continue
      const list = { file: buildings, dir: districts, station: stationsIn(city.layout, city.graph) }[stop.pick.kind]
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
    expect(stop('Landmarks are files that all developers know').text).toContain('The courthouse is the license, the town hall is the manifest and the vault is the lockfile.')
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

describe('the tour’s stops about what the files say', () => {
  const { layout, graph, tour, whole } = toured(sampleRepo)
  const { buildings } = layout
  const stopAt = (title: string, stops = whole) => stops.find((stop) => stop.title === title)!
  const NOTHING: ImportGraph = buildImportGraph(buildings, sampleRepo.files, { edges: [], read: 0, readable: 0 })

  it('explains the traffic at the most imported file', () => {
    const stop = stopAt('Traffic shows imports')
    expect(stop.pick).toEqual({ kind: 'file', index: graph.hubs[0] })
    expect(stop.text).toContain(`\`${buildings[graph.hubs[0]].name}\`, the most imported file`)
    // Only this stop leaves just one file's traffic on the streets.
    expect(whole.filter((each) => each.traffic)).toEqual([stop])
  })

  it('goes to the train station with the most imports, and says where its trains go', () => {
    const { pick, text } = stopAt('Trains and stations connect projects')
    expect(pick!.kind).toBe('station')
    const station = stationsIn(layout, graph)[pick!.index]
    expect(station.stop.name).toBe('ui')
    expect(text).toContain('This is the train station of `ui`. Its trains come from `web` and `examples/quickstart`.')
    expect(text).toContain('This city has 3 train lines.')
    // A big repo has more lines than the city can show.
    const react = showcases[2]
    const { total, tracks } = planTraffic(react.layout, react.graph, null, null).rail!
    expect(stopAt('Trains and stations connect projects', react.whole).text).toContain(`the ${tracks.length} busiest train lines of ${total}`)
  })

  it('goes to the front of the file with the most notes, and to the roof of a file that nobody uses', () => {
    const cones = stopAt('Traffic cones are TODO notes')
    // `legacyCheckout.js` has more notes. But the tour was there before, and a neighbor hides its sign.
    expect(buildings[cones.pick!.index].path).toBe('services/payments/stripe.go')
    expect(cones.text).toContain(`It has ${graph.todos[cones.pick!.index]} notes.`)
    expect(whole.filter((stop) => stop.roadworks)).toEqual([cones])
    const ghost = stopAt('Ghosts show possible dead code')
    expect(graph.unused).toContain(ghost.pick!.index)
  })

  it('goes to the next most imported file when an earlier stop already went to the first', () => {
    const taken = { title: '', text: '', pick: { kind: 'file' as const, index: graph.hubs[0] }, filter: null }
    const stop = stopAt('Traffic shows imports', importStops(layout, graph, [taken]))
    expect(stop.pick).toEqual({ kind: 'file', index: graph.hubs[1] })
    expect(stop.text).toContain('one of the most imported files')
  })

  it('explains only the vehicles that the repo has', () => {
    const only = (vehicle: string) => importStops(layout, { ...graph, todos: graph.todos.map(() => 0), unused: null, trips: graph.trips.filter((trip) => trip.vehicle === vehicle) })
    expect(only('car').map((stop) => stop.title)).toEqual(['Traffic shows imports'])
    expect(only('car')[0].text).toContain('A car is an import')
    expect(only('bus')[0].text).toContain('A bus is an import')
    expect(only('train').map((stop) => stop.title)).toEqual(['Trains and stations connect projects'])
  })

  it('comes just before the closing stop, and is left out while there is nothing to explain', () => {
    expect(whole).toHaveLength(tour.length + 4)
    expect(whole.at(-1)!.title).toBe('End of the tour')
    expect(importStops(layout, null)).toEqual([])
    expect(importStops(layout, NOTHING)).toEqual([])
    expect(withImportStops(tour, [])).toBe(tour)
  })
})
