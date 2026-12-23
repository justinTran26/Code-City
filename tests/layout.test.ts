import { describe, expect, it } from 'vitest'
import { buildCity, findDistrict, MAX_FILES } from '../src/city/buildCity.ts'
import { isHidden } from '../src/city/filter.ts'
import { LANDMARKS } from '../src/city/landmarks.ts'
import { estimateLines, languageOf } from '../src/city/languages.ts'
import { PARK_HEIGHT } from '../src/city/layout.ts'
import { MASCOTS } from '../src/city/mascots.ts'
import { placeProps } from '../src/city/props.ts'
import { sampleRepo } from '../src/data/sampleRepo.ts'
import type { FileEntry, RepoData } from '../src/types.ts'

function repoWith(files: FileEntry[]): RepoData {
  return { owner: 'o', repo: 'r', branch: 'main', description: '', stars: 0, fetchedAt: 0, files }
}

describe('city layout', () => {
  const city = buildCity(sampleRepo)
  const { buildings, districts, size } = city.layout

  it('gives every file exactly one building', () => {
    expect(buildings).toHaveLength(sampleRepo.files.length)
    expect(new Set(buildings.map((building) => building.path)).size).toBe(buildings.length)
  })

  it('keeps every building inside the city and inside its district', () => {
    const half = size / 2
    for (const building of buildings) {
      expect(Math.abs(building.x) + building.width / 2).toBeLessThanOrEqual(half)
      expect(Math.abs(building.z) + building.depth / 2).toBeLessThanOrEqual(half)

      const district = districts[city.districtByPath.get(building.dir)!]
      expect(building.x - building.width / 2).toBeGreaterThanOrEqual(district.x - district.width / 2)
      expect(building.x + building.width / 2).toBeLessThanOrEqual(district.x + district.width / 2)
      expect(building.z - building.depth / 2).toBeGreaterThanOrEqual(district.z - district.depth / 2)
      expect(building.z + building.depth / 2).toBeLessThanOrEqual(district.z + district.depth / 2)
    }
  })

  it('never lets two buildings overlap', () => {
    for (let i = 0; i < buildings.length; i++) {
      for (let j = i + 1; j < buildings.length; j++) {
        const a = buildings[i]
        const b = buildings[j]
        const apartX = Math.abs(a.x - b.x) >= (a.width + b.width) / 2
        const apartZ = Math.abs(a.z - b.z) >= (a.depth + b.depth) / 2
        expect(apartX || apartZ, `${a.path} overlaps ${b.path}`).toBe(true)
      }
    }
  })

  const byPath = (path: string) => buildings[city.buildingByPath.get(path)!]

  it('makes the longest code file the tallest building', () => {
    const tallest = [...buildings].sort((a, b) => b.height - a.height)[0]
    expect(tallest.path).toBe('apps/web/src/pages/legacyCheckout.js')
    expect(tallest.height).toBeCloseTo(city.layout.maxHeight)
    // The lockfile has more bytes, but it is a vault, not a tower, so it does not set the scale.
    expect(city.lengthRank[tallest.index]).toBeLessThanOrEqual(2)
    expect(byPath('package-lock.json').sizeBytes).toBeGreaterThan(tallest.sizeBytes)
  })

  it('sets height by lines of code, not bytes, so a picture never out-towers code', () => {
    const photo = byPath('apps/web/public/hero.png') // 48 KB
    const page = byPath('apps/web/src/pages/Product.tsx') // 11.8 KB
    expect(photo.sizeBytes).toBeGreaterThan(page.sizeBytes)
    expect(photo.kind).toBe('asset')
    expect(photo.lines).toBeNull()
    expect(photo.height).toBeLessThan(page.height)
    // A billboard is a thin board across its lot.
    expect(photo.depth).toBeLessThan(photo.width / 4)

    expect(page.lines).toBe(estimateLines(page.sizeBytes, languageOf(page.name)))
    // Two files of the same language: the one with more lines is taller.
    expect(byPath('apps/web/src/pages/Cart.tsx').height).toBeLessThan(page.height)
  })

  it('estimates lines from size, with shorter lines for terse languages', () => {
    expect(estimateLines(3600, languageOf('a.ts'))).toBe(100)
    expect(estimateLines(3300, languageOf('a.css'))).toBe(150)
    expect(estimateLines(10, languageOf('a.ts'))).toBe(1)
    expect(estimateLines(0, languageOf('a.ts'))).toBe(0)
    expect(estimateLines(5000, languageOf('logo.svg'))).toBeNull()
  })

  it('finds the services, apps and packages and marks what belongs to each', () => {
    const { sectors } = city.layout
    expect(sectors.map((sector) => `${sector.path}:${sector.kind}`)).toEqual([
      'apps/web:app',
      'services/api:service',
      'packages/ui:package',
      'services/payments:service',
    ])
    // Every sector has the same pale border: color is kept for the language.
    expect(new Set(sectors.map((sector) => sector.color)).size).toBe(1)
    for (const sector of sectors) {
      expect(districts[sector.district].isSector).toBe(true)
      expect(districts[sector.district].sector).toBe(sector.index)
      expect(sector.fileCount).toBe(buildings.filter((building) => building.sector === sector.index).length)
    }
    expect(byPath('services/api/app/models.py').sector).toBe(1)
    expect(byPath('README.md').sector).toBeNull()
  })

  it('marks the folders every repo has as zones', () => {
    const zoneOf = (path: string) => districts[city.districtByPath.get(path)!].zone
    expect(zoneOf('apps/web/tests')).toBe('test')
    expect(zoneOf('services/api/tests')).toBe('test')
    expect(zoneOf('apps/web/src/styles')).toBe('style')
    expect(zoneOf('apps/web/src/utils')).toBe('util')
    expect(zoneOf('scripts')).toBe('tool')
    expect(zoneOf('docs')).toBe('docs')
    expect(zoneOf('apps/web/src/pages')).toBeNull()
  })

  it('gives the well-known files a landmark building of their own', () => {
    const landmarkAt = (path: string) => byPath(path).landmark
    expect(landmarkAt('README.md')).toBe('library')
    expect(landmarkAt('LICENSE')).toBe('court')
    expect(landmarkAt('package.json')).toBe('townhall')
    expect(landmarkAt('services/payments/go.mod')).toBe('townhall')
    expect(landmarkAt('package-lock.json')).toBe('vault')
    expect(landmarkAt('services/api/Dockerfile')).toBe('dock')
    expect(landmarkAt('.github/workflows/ci.yml')).toBe('factory')
    expect(landmarkAt('apps/web/vite.config.ts')).toBe('control')
    expect(landmarkAt('services/payments/main.go')).toBe('gate')
    expect(landmarkAt('apps/web/src/App.tsx')).toBeNull()

    // Every landmark is a square, as tall as its shape, and never taller than half the skyline.
    for (const building of buildings) {
      if (!building.landmark) continue
      expect(building.width).toBe(building.depth)
      expect(building.height).toBeCloseTo(building.width * LANDMARKS[building.landmark].tall)
      expect(building.width).toBeLessThanOrEqual(Math.max(Math.min(building.lotWidth, building.lotDepth), 0.6))
      expect(building.height).toBeLessThanOrEqual(city.layout.maxHeight * 0.5 + 1e-9)
    }
    const counted = Object.values(city.layout.landmarks).reduce((sum, count) => sum + count, 0)
    expect(counted).toBe(buildings.filter((building) => building.landmark).length)
  })

  it('draws docs as flat parks and generated files as squat warehouses', () => {
    const park = byPath('docs/architecture.md')
    const warehouse = byPath('apps/web/dist/app.bundle.js')
    const tower = byPath('apps/web/src/pages/Home.tsx')

    expect(park.kind).toBe('docs')
    expect(park.height).toBe(PARK_HEIGHT)
    // A park spreads over its lot. A tower leaves sidewalk around it.
    expect(park.width * park.depth).toBeGreaterThan(park.lotWidth * park.lotDepth * 0.55)
    expect(tower.width * tower.depth).toBeLessThan(tower.lotWidth * tower.lotDepth * 0.7)

    expect(warehouse.kind).toBe('generated')
    expect(warehouse.height).toBeLessThan(Math.min(warehouse.width, warehouse.depth))
    expect(warehouse.height).toBeLessThan(city.layout.maxHeight / 2)

    // Parks and warehouses still fit on their lots.
    for (const building of buildings) {
      expect(building.width).toBeLessThanOrEqual(Math.max(building.lotWidth, 0.6))
      expect(building.depth).toBeLessThanOrEqual(Math.max(building.lotDepth, 0.6))
    }
  })

  it('gives the files at the top of the repo proper lots, not slivers', () => {
    const top = buildings.filter((building) => building.dir === '')
    expect(top.length).toBeGreaterThan(1)
    for (const building of top) {
      const long = Math.max(building.lotWidth, building.lotDepth)
      const short = Math.min(building.lotWidth, building.lotDepth)
      expect(long / short, building.path).toBeLessThan(4)
      // They stand on the repo's own slab, like before.
      expect(building.baseY).toBeCloseTo(0.25)
    }
  })

  it('counts every file once: as a landmark, or under the kind it is drawn as', () => {
    const { kinds, landmarks } = city.layout
    const landmarkCount = Object.values(landmarks).reduce((sum, count) => sum + count, 0)
    expect(Object.values(kinds).reduce((sum, count) => sum + count, 0) + landmarkCount).toBe(buildings.length)
    // The README and LICENSE are landmarks, so eight parks are left. Both lockfiles are vaults, so the built bundle is the only warehouse.
    expect(kinds).toMatchObject({ test: 9, docs: 8, style: 4, util: 8, tool: 5, generated: 1, asset: 2 })
    for (const kind of ['test', 'docs', 'style', 'util', 'tool', 'generated', 'asset'] as const) {
      expect(buildings.filter((building) => !isHidden(building, { by: 'kind', kind })).length, kind).toBe(kinds[kind])
    }
  })

  it('keeps data files and landmarks below the skyline', () => {
    const big = buildCity(repoWith([['src/app.ts', 40_000], ['data/snapshot.json', 900_000], ['notes.txt', 500_000], ['README.md', 800_000]]))
    const at = (path: string) => big.layout.buildings[big.buildingByPath.get(path)!]
    expect(at('src/app.ts').height).toBeCloseTo(big.layout.maxHeight)
    expect(at('data/snapshot.json').height).toBeLessThanOrEqual(big.layout.maxHeight * 0.4 + 1e-9)
    expect(at('notes.txt').height).toBeLessThanOrEqual(big.layout.maxHeight * 0.4 + 1e-9)
    expect(at('README.md').height).toBeLessThanOrEqual(big.layout.maxHeight * 0.5 + 1e-9)
  })

  it('needs three files and a matching half before a folder becomes a zone', () => {
    const repo = buildCity(
      repoWith([
        ['src/a.ts', 100], ['src/b.ts', 100],
        ['tests/a.test.ts', 100], ['tests/shot1.png', 100], ['tests/shot2.png', 100], ['tests/shot3.png', 100],
        ['e2e/one.spec.ts', 100], ['e2e/two.spec.ts', 100],
        ['styles/__tests__/a.test.ts', 100], ['styles/__tests__/b.test.ts', 100], ['styles/__tests__/c.test.ts', 100],
        ['styles/a.css', 100], ['styles/b.css', 100], ['styles/c.css', 100], ['styles/d.css', 100],
        ['spec/unit/a_spec.rb', 100], ['spec/unit/b_spec.rb', 100], ['spec/unit/c_spec.rb', 100], ['spec/helper.rb', 100],
      ]),
    )
    const zone = (path: string) => repo.layout.districts[repo.districtByPath.get(path)!]
    expect(zone('tests').zone).toBeNull() // one test among three pictures
    expect(zone('e2e').zone).toBeNull() // two files do not need a fence
    expect(zone('styles').zone).toBe('style')
    expect(zone('styles/__tests__').zone).toBe('test') // its own name wins over the zone it sits in
    expect(zone('styles/__tests__').zoneEdge).toBe(true)
    expect(zone('spec/unit')).toMatchObject({ zone: 'test', zoneEdge: false }) // inside the spec zone, so no second fence
  })

  it('gives each project one of each landmark, and draws the rest as ordinary files', () => {
    const repo = buildCity(
      repoWith([
        ['package.json', 900], ['tsconfig.json', 400], ['vite.config.ts', 700], ['.eslintrc.json', 300], ['.prettierrc', 80],
        ['README.md', 3000], ['README.fr.md', 3000],
        ['.github/workflows/ci.yml', 900], ['.github/workflows/release.yml', 900], ['.github/workflows/stale.yml', 300],
        ['src/main.ts', 2000], ['src/app.ts', 5000], ['src/cart.ts', 4000],
        ['packages/ui/package.json', 500], ['packages/ui/tsconfig.json', 200], ['packages/ui/src/index.ts', 1500],
      ]),
    )
    const drawn = (path: string) => {
      const building = repo.layout.buildings[repo.buildingByPath.get(path)!]
      return building.landmark ?? building.kind
    }
    // The repo's own top level: one control room, one library, one factory.
    expect(drawn('vite.config.ts')).toBe('control') // the build tool's config is the main one
    expect(drawn('tsconfig.json')).toBe('config')
    expect(drawn('.eslintrc.json')).toBe('config')
    expect(drawn('.prettierrc')).toBe('config')
    expect(drawn('README.md')).toBe('library')
    expect(drawn('README.fr.md')).toBe('docs')
    expect(drawn('.github/workflows/ci.yml')).toBe('factory')
    expect(drawn('.github/workflows/release.yml')).toBe('tool')
    // A package is a project of its own, so it gets its own set.
    expect(drawn('packages/ui/package.json')).toBe('townhall')
    expect(drawn('packages/ui/tsconfig.json')).toBe('control')
    expect(repo.layout.landmarks).toMatchObject({ control: 2, townhall: 2, library: 1, factory: 1 })

    // Config boxes are low, whatever their size.
    const boxes = repo.layout.buildings.filter((building) => building.kind === 'config' && !building.landmark)
    expect(boxes.length).toBe(3)
    for (const box of boxes) expect(box.height).toBeLessThan(repo.layout.maxHeight * 0.2)
  })

  it('flies a flag over every example file', () => {
    const repo = buildCity(
      repoWith([
        ['src/a.ts', 3000], ['src/b.ts', 2000],
        ['examples/todo/main.ts', 900], ['examples/todo/index.html', 300], ['examples/todo/package.json', 200],
      ]),
    )
    const examples = repo.layout.buildings.filter((building) => building.kind === 'example')
    expect(examples.map((building) => building.path).sort()).toEqual([
      'examples/todo/index.html',
      'examples/todo/main.ts',
      'examples/todo/package.json', // not a town hall: an example is not a project
    ])
    expect(examples.every((building) => building.landmark === null)).toBe(true)
    expect(repo.layout.sectors).toHaveLength(0)
    const { flag } = placeProps(repo.layout)
    expect(flag.map((each) => each.building).sort()).toEqual(examples.map((building) => building.index).sort())
    expect(repo.tour.map((stop) => stop.title)).not.toContain('Show homes are examples')
  })

  it('copes with empty and odd repos', () => {
    const empty = buildCity(repoWith([]))
    expect(empty.layout.buildings).toHaveLength(0)
    expect(empty.tour).toEqual([])

    const pictures = buildCity(repoWith([['a.png', 5000], ['b.jpg', 90_000], ['c.woff2', 300]]))
    for (const building of pictures.layout.buildings) {
      expect(Number.isFinite(building.height) && building.height > 0, building.path).toBe(true)
    }
    expect(pictures.tour.map((stop) => stop.title)).not.toContain('High buildings have more lines of code')
  })

  it('numbers sectors in order', () => {
    const many = buildCity(
      repoWith(Array.from({ length: 9 }, (_, n) => [[`packages/p${n}/package.json`, 300], [`packages/p${n}/src/index.ts`, 2000 + n * 500]] as FileEntry[]).flat()),
    )
    const { sectors, buildings: all } = many.layout
    expect(sectors).toHaveLength(9)
    sectors.forEach((sector, position) => expect(sector.index).toBe(position))
    for (const building of all) expect(building.sector).toBeLessThan(sectors.length)
  })

  it('puts trees in parks, pylons on utilities, a hammer and wrench on tooling and a crane over each big test folder', () => {
    const props = placeProps(city.layout)
    const plain = (kind: string) => buildings.filter((building) => building.kind === kind && !building.landmark)

    // One to three trees per park, all inside it.
    expect(props.tree.length).toBeGreaterThanOrEqual(plain('docs').length)
    for (const tree of props.tree) {
      const park = buildings[tree.building]
      expect(park.kind).toBe('docs')
      expect(Math.abs(tree.x - park.x)).toBeLessThan(park.width / 2)
      expect(Math.abs(tree.z - park.z)).toBeLessThan(park.depth / 2)
    }

    expect(props.pylon.map((pylon) => pylon.building).sort()).toEqual(plain('util').map((building) => building.index).sort())
    expect(props.tools.map((tools) => tools.building).sort()).toEqual(plain('tool').map((building) => building.index).sort())
    for (const prop of [...props.pylon, ...props.tools]) {
      expect(prop.onRoof).toBe(true)
      expect(prop.size).toBeLessThan(Math.min(buildings[prop.building].width, buildings[prop.building].depth))
    }

    // services/api/tests has four test files, enough for a crane. The crane stands in that folder.
    expect(props.crane).toHaveLength(1)
    expect(buildings[props.crane[0].building].path).toMatch(/^services\/api\/tests\//)

    // Each landmark is one shape on its own lot, and carries nothing else but, now and then, an easter-egg mascot.
    for (const building of buildings.filter((each) => each.landmark)) {
      const own = Object.values(props).flat().filter((prop) => prop.building === building.index && !(prop.kind in MASCOTS))
      expect(own).toHaveLength(1)
      expect(own[0]).toMatchObject({ kind: building.landmark, x: building.x, z: building.z, onRoof: false, size: building.width })
    }
  })

  it('totals file counts and sizes per folder', () => {
    const root = districts[city.districtByPath.get('')!]
    expect(root.fileCount).toBe(sampleRepo.files.length)
    expect(root.sizeBytes).toBe(sampleRepo.files.reduce((sum, [, bytes]) => sum + bytes, 0))
    expect(city.layout.totalBytes).toBe(root.sizeBytes)
  })

})

describe('buildCity', () => {
  it('keeps the files that make the projects and the landmarks, however small they are', () => {
    const files: FileEntry[] = Array.from({ length: MAX_FILES }, (_, i) => [`packages/${i % 2 ? 'core' : 'cli'}/src/file${i}.ts`, 1000 + i])
    const small: FileEntry[] = [['LICENSE', 1], ['packages/core/package.json', 1], ['packages/cli/package.json', 1], ['packages/cli/README.md', 1]]
    const { layout, hiddenFiles } = buildCity(repoWith([...files, ...small]))
    expect(hiddenFiles).toBe(small.length)
    expect(layout.buildings).toHaveLength(MAX_FILES)
    expect(layout.sectors.map((sector) => sector.path).sort()).toEqual(['packages/cli', 'packages/core'])
    for (const [path] of small) expect(layout.buildings.find((building) => building.path === path)?.landmark, path).toBeTruthy()
  })

  it('draws only the largest files when a repo is over the limit', () => {
    const files: FileEntry[] = Array.from({ length: MAX_FILES + 50 }, (_, i) => [`dir${i % 40}/file${i}.ts`, i + 1])
    const city = buildCity(repoWith(files))
    expect(city.hiddenFiles).toBe(50)
    expect(city.layout.buildings).toHaveLength(MAX_FILES)
    // The 50 smallest files (sizes 1 to 50) are the ones left out.
    expect(Math.min(...city.layout.buildings.map((building) => building.sizeBytes))).toBe(51)
  })

  it('finds merged districts by any of their folder names', () => {
    const city = buildCity(repoWith([['app/src/main/A.java', 1], ['app/src/main/B.java', 2]]))
    const merged = city.layout.districts.find((district) => district.path === 'app/src/main')!
    expect(findDistrict(city, 'app')).toBe(merged.index)
    expect(findDistrict(city, 'app/src')).toBe(merged.index)
    expect(findDistrict(city, 'nope')).toBeUndefined()
  })

  it('survives a repo with a single file', () => {
    const city = buildCity(repoWith([['README.md', 100]]))
    expect(city.layout.buildings).toHaveLength(1)
    expect(Number.isFinite(city.layout.buildings[0].height)).toBe(true)
  })
})
