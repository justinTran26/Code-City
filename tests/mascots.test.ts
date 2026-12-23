import { describe, expect, it } from 'vitest'
import { buildCity } from '../src/city/buildCity.ts'
import { dependencyFolderOf, isAgentFile, MASCOT_KINDS, MASCOTS, mascotOf, type MascotKind } from '../src/city/mascots.ts'
import { buildMascotShape } from '../src/city/mascotShapes.ts'
import { MOST_OF_A_MASCOT, placeProps } from '../src/city/props.ts'
import { sampleRepo } from '../src/data/sampleRepo.ts'
import type { RepoData } from '../src/types.ts'

describe('mascotOf', () => {
  const cases: [path: string, mascot: MascotKind | null][] = [
    // Files known by name
    ['Dockerfile', 'whale'],
    ['services/api/Dockerfile.dev', 'whale'],
    ['src/languages/dockerfile.js', null],
    ['docker-compose.yml', 'whale'],
    ['compose.prod.yaml', 'whale'],
    ['.dockerignore', 'whale'],
    ['go.mod', 'gopher'],
    ['crates/core/Cargo.toml', 'crab'],
    ['pyproject.toml', 'snake'],
    ['requirements-dev.txt', 'snake'],
    ['setup.py', 'snake'],
    ['pom.xml', 'coffee'],
    ['app/build.gradle.kts', 'coffee'],
    ['Gemfile', 'gem'],
    ['my_lib.gemspec', 'gem'],
    ['.env', 'key'],
    ['.env.example', 'key'],
    ['certs/server.pem', 'key'],
    ['db/001_init.sql', 'barrels'],
    ['prisma/schema.prisma', 'barrels'],
    // Words in the name, however they are joined
    ['src/pages/legacyCheckout.js', 'ghost'],
    ['lib/deprecated_api.rb', 'ghost'],
    ['utils.old.js', 'ghost'],
    ['legacy/index.ts', 'ghost'],
    ['public/robots.txt', 'robot'],
    ['.github/dependabot.yml', 'robot'],
    ['src/ie11-hack.css', 'ladybug'],
    ['patches/hotfix_2031.patch', 'ladybug'],
    ['src/debug.ts', 'duck'],
    ['scripts/deploy.sh', 'rocket'],
    ['.github/workflows/release.yml', 'rocket'],
    ['.github/FUNDING.yml', 'coins'],
    ['src/billing.ts', 'coins'],
    // Markdown, and the files that instruct AI agents
    ['docs/setup.md', 'alien'],
    ['README.md', 'alien'],
    ['CLAUDE.md', 'alien'],
    ['.claude/settings.json', 'alien'],
    ['AGENTS.md', 'alien'],
    // Markdown that a test tool wrote is not a document
    ['src/__tests__/fixtures/loop.expect.md', null],
    // Not everything is an egg
    ['src/index.ts', null],
    ['src/threshold.ts', null], // "old" is only a word on its own
    ['src/folder.ts', null],
    ['src/debugger-statement/rule.ts', null], // folder names only count for ghosts
    ['src/release/notes.ts', null],
    ['src/robotics.ts', null],
    ['node_modules/left-pad/README.md', null], // shares the folder's black hole
  ]
  it.each(cases)('%s -> %s', (path, mascot) => {
    expect(mascotOf(path)).toBe(mascot)
  })

  it('haunts a legacy document before calling it a document', () => {
    expect(mascotOf('docs/legacy-api.md')).toBe('ghost')
  })

  it('explains every mascot', () => {
    for (const kind of MASCOT_KINDS) {
      expect(MASCOTS[kind].label).not.toBe('')
      expect(MASCOTS[kind].why).toMatch(/\.$/)
    }
  })
})

describe('isAgentFile and dependencyFolderOf', () => {
  it('knows the files that give AI agents their instructions', () => {
    expect(isAgentFile('CLAUDE.md')).toBe(true)
    expect(isAgentFile('packages/web/AGENTS.md')).toBe(true)
    expect(isAgentFile('.claude/commands/review.md')).toBe(true)
    expect(isAgentFile('docs/claude.txt')).toBe(false)
    expect(isAgentFile('README.md')).toBe(false)
  })

  it('finds the outermost folder of committed dependencies', () => {
    expect(dependencyFolderOf('node_modules/react/index.js')).toBe('node_modules')
    expect(dependencyFolderOf('web/node_modules/a/node_modules/b/x.js')).toBe('web/node_modules')
    expect(dependencyFolderOf('vendor/github.com/pkg/errors/errors.go')).toBe('vendor')
    expect(dependencyFolderOf('src/vendor.ts')).toBeNull()
    expect(dependencyFolderOf('src/index.ts')).toBeNull()
  })
})

describe('mascot shapes', () => {
  it.each(MASCOT_KINDS)('%s is a colored shape of about one unit', (kind) => {
    const shape = buildMascotShape(kind)
    expect(shape.getAttribute('color').count).toBe(shape.getAttribute('position').count)
    shape.computeBoundingBox()
    const box = shape.boundingBox!
    expect(box.max.x - box.min.x).toBeLessThan(2)
    expect(box.max.y - box.min.y).toBeGreaterThan(0.3)
    expect(box.max.y - box.min.y).toBeLessThan(2)
  })
})

describe('placing mascots', () => {
  const props = placeProps(buildCity(sampleRepo).layout)

  it('puts the sample repo eggs where a developer would look', () => {
    expect(props.whale).toHaveLength(2) // two Dockerfiles
    expect(props.gopher).toHaveLength(1)
    expect(props.snake).toHaveLength(1)
    expect(props.ghost).toHaveLength(1) // legacyCheckout.js
    expect(props.rocket).toHaveLength(1) // deploy.sh
    expect(props.duck).toHaveLength(1) // debug_orders.py
    expect(props.robot).toHaveLength(1) // robots.txt
    expect(props.barrels).toHaveLength(1)
    expect(props.blackhole).toHaveLength(0)
  })

  it('gives every Markdown document one alien and CLAUDE.md three', () => {
    const layout = buildCity(sampleRepo).layout
    const markdown = layout.buildings.filter((building) => building.path.endsWith('.md') && building.kind === 'docs')
    expect(props.alien).toHaveLength(markdown.length + 2)
    const claude = layout.buildings.find((building) => building.path === 'CLAUDE.md')!
    expect(props.alien.filter((alien) => alien.building === claude.index)).toHaveLength(3)
  })

  it('keeps every mascot on its own lot', () => {
    const layout = buildCity(sampleRepo).layout
    for (const kind of MASCOT_KINDS) {
      for (const prop of props[kind]) {
        const building = layout.buildings[prop.building]
        expect(Math.abs(prop.x - building.x)).toBeLessThanOrEqual(building.lotWidth / 2 + 0.01)
        expect(Math.abs(prop.z - building.z)).toBeLessThanOrEqual(building.lotDepth / 2 + 0.01)
      }
    }
  })

  it('puts a whale in the water of its dock, and gives every other whale a pool', () => {
    const extra: RepoData['files'] = [['.dockerignore', 300], ['services/api/Dockerfile.dev', 900]]
    const layout = buildCity({ ...sampleRepo, files: [...sampleRepo.files, ...extra] }).layout
    const { whale, pool, dock } = placeProps(layout)
    expect(whale).toHaveLength(4)
    expect(dock).toHaveLength(2)
    expect(pool.map((prop) => layout.buildings[prop.building].path).sort()).toEqual(extra.map(([path]) => path).sort())
    for (const place of dock) {
      const swimmer = whale.find((prop) => prop.building === place.building)!
      // The water takes up the front of the dock, from 0.05 to 0.47 of its size. The body is 0.52 deep.
      expect(swimmer.z - swimmer.size * 0.26).toBeGreaterThan(place.z + place.size * 0.05)
      expect(swimmer.z + swimmer.size * 0.26).toBeLessThan(place.z + place.size * 0.47)
      expect(swimmer.size * 1.4).toBeLessThan(place.size)
    }
  })

  it('hangs one black hole over a folder of committed dependencies', () => {
    const repo: RepoData = {
      ...sampleRepo,
      files: [...sampleRepo.files, ['node_modules/left-pad/index.js', 900], ['node_modules/left-pad/package.json', 300], ['node_modules/is-odd/index.js', 400]],
    }
    const layout = buildCity(repo).layout
    const withHole = placeProps(layout)
    expect(withHole.blackhole).toHaveLength(1)
    const hole = withHole.blackhole[0]
    const folder = layout.districts.find((district) => district.path === 'node_modules')!
    expect(hole.x).toBe(folder.x)
    expect(hole.z).toBe(folder.z)
    // Above every building in the folder.
    const tallest = Math.max(...layout.buildings.filter((building) => building.path.startsWith('node_modules/')).map((building) => building.baseY + building.height))
    expect(hole.y).toBeGreaterThan(tallest)
  })

  it('hangs it there too when the folder holds only one other folder, and is merged with it', () => {
    const layout = buildCity({ ...sampleRepo, files: [...sampleRepo.files, ['vendor/github.com/a.go', 900], ['vendor/github.com/b.go', 300]] }).layout
    expect(layout.districts.some((district) => district.path === 'vendor')).toBe(false)
    expect(placeProps(layout).blackhole).toHaveLength(1)
  })

  it('never draws more than the cap of one mascot', () => {
    const files: RepoData['files'] = Array.from({ length: MOST_OF_A_MASCOT + 200 }, (_, index) => [`docs/page-${index}.md`, 2_000])
    const crowded = placeProps(buildCity({ ...sampleRepo, files }).layout)
    expect(crowded.alien).toHaveLength(MOST_OF_A_MASCOT)
  })
})
