import { describe, expect, it } from 'vitest'
import { PICTURE_SIGN_HEIGHT, shorten } from '../src/city/pictureSigns.ts'
import { buildCity } from '../src/city/buildCity.ts'
import { roomAbove } from '../src/city/framing.ts'
import { placeProps, venuePiece } from '../src/city/props.ts'
import { assignVenues, VENUE_KINDS, venueMatch, VENUES, venuesOf, whyVenue, type VenueKind } from '../src/city/venues.ts'
import { buildVenueShape, FRONT_HEIGHT, FRONT_REACH, FULL_VENUES, type FullVenue } from '../src/city/venueShapes.ts'
import { sampleRepo } from '../src/data/sampleRepo.ts'
import type { RepoData } from '../src/types.ts'

const isFull = (kind: VenueKind): kind is FullVenue => VENUES[kind].full === true

describe('venueMatch', () => {
  const cases: [path: string, venue: VenueKind | null][] = [
    // Files known by their whole name
    ['SECURITY.md', 'police'],
    ['.github/CODEOWNERS', 'police'],
    ['CONTRIBUTING.md', 'school'],
    ['CHANGELOG.md', 'museum'],
    ['HISTORY.rst', 'museum'],
    // Words in the name, however they are joined
    ['src/security.ts', 'police'],
    ['docs/runbook.md', 'fire'],
    ['ops/alerts.yml', 'fire'],
    ['app/health.py', 'hospital'],
    ['src/healthCheck.ts', 'hospital'],
    ['src/router.tsx', 'station'],
    ['api/urls.py', 'station'],
    ['src/cartStore.ts', 'grocery'],
    ['src/Button.stories.tsx', 'cinema'],
    ['public/intro.mp4', 'cinema'],
    ['docs/tutorial.md', 'school'],
    ['src/mailer.py', 'post'],
    ['src/webhooks.ts', 'post'],
    ['payments/stripe.go', 'bank'],
    ['src/billing.ts', 'bank'],
    ['src/i18n.ts', 'embassy'],
    ['config/locales.json', 'embassy'],
    ['app/cron.py', 'clock'],
    ['src/scheduler.ts', 'clock'],
    ['src/logger.ts', 'lighthouse'],
    ['lighthouserc.json', 'lighthouse'],
    ['scripts/benchmark.py', 'lab'],
    ['src/auth.ts', 'checkpoint'],
    ['src/middleware.ts', 'checkpoint'],
    // A file that speaks for its folder
    ['src/router/index.ts', 'station'],
    ['app/auth/__init__.py', 'checkpoint'],
    // Not everything is a venue
    ['src/index.ts', null],
    ['src/routes/users.ts', null], // only the folder's own index speaks for it
    ['src/history.ts', null], // browser history, not the project's
    ['src/changes.ts', null],
    ['src/restore.ts', null], // "store" is only a word on its own
    ['src/author.ts', null],
    ['node_modules/express/lib/router/index.js', null],
  ]
  it.each(cases)('%s -> %s', (path, venue) => {
    expect(venueMatch(path)?.kind ?? null).toBe(venue)
  })

  it('ranks a whole name over a word over a folder', () => {
    expect(venueMatch('SECURITY.md')?.strength).toBe(3)
    expect(venueMatch('src/security.ts')?.strength).toBe(2)
    expect(venueMatch('src/security/index.ts')?.strength).toBe(1)
  })

  it('explains every venue', () => {
    for (const kind of VENUE_KINDS) {
      expect(VENUES[kind].label).not.toBe('')
      expect(VENUES[kind].job).toMatch(/\.$/)
      expect(VENUES[kind].board.every((line) => line === line.toUpperCase())).toBe(true)
    }
  })
})

describe('assignVenues', () => {
  const cityOf = (files: RepoData['files']) => buildCity({ ...sampleRepo, files }).layout
  const pathsOf = (layout: ReturnType<typeof cityOf>) => [...assignVenues(layout.buildings)].map(([index, venue]) => `${layout.buildings[index].path}:${venue}`).sort()

  it('shows all fifteen in the sample repo', () => {
    const { buildings } = buildCity(sampleRepo).layout
    expect(new Set(venuesOf(buildings).values())).toEqual(new Set(VENUE_KINDS))
  })

  it('gives each project one of each, picking the clearest name, then the shallowest, then the longest', () => {
    const layout = cityOf([
      ['package.json', 500],
      ['src/auth/index.ts', 9_000],
      ['src/deep/down/auth.ts', 9_000],
      ['src/auth.ts', 2_000],
      ['src/login.ts', 4_000],
      ['lib/guard.ts', 8_000],
      ['src/store.ts', 3_000],
    ])
    // lib/guard.ts and src/auth.ts are equally clear and equally deep, so the longer one wins.
    expect(pathsOf(layout)).toEqual(['lib/guard.ts:checkpoint', 'src/store.ts:grocery'])
  })

  it('counts every sector as its own project', () => {
    const layout = cityOf([
      ['package.json', 500],
      ['src/router.ts', 3_000],
      ['packages/a/package.json', 500],
      ['packages/a/src/router.ts', 3_000],
      ['packages/b/package.json', 500],
      ['packages/b/src/router.ts', 3_000],
      ['packages/b/src/routes.ts', 1_000],
    ])
    expect(pathsOf(layout)).toEqual(['packages/a/src/router.ts:station', 'packages/b/src/router.ts:station', 'src/router.ts:station'])
  })

  it('leaves landmarks, tests, warehouses and pictures alone', () => {
    const layout = cityOf([
      ['package.json', 500],
      ['docs/login.png', 40_000],
      ['docs/intro.mp4', 900_000],
      ['src/auth/main.ts', 3_000], // not a landmark here, but tests below are skipped
      ['tests/auth.test.ts', 9_000],
      ['dist/router.bundle.js', 90_000],
      ['src/router.test.ts', 2_000],
    ])
    for (const [index] of assignVenues(layout.buildings)) {
      const building = layout.buildings[index]
      expect(building.landmark).toBeNull()
      expect(['test', 'generated']).not.toContain(building.kind)
    }
    // The video is the one picture that gets a venue, and its sign stands on the street in front of it.
    expect(pathsOf(layout)).toContain('docs/intro.mp4:cinema')
    expect(pathsOf(layout)).not.toContain('docs/login.png:checkpoint')
    const video = layout.buildings.find((building) => building.path === 'docs/intro.mp4')!
    expect(placeProps(layout).pictureSign.find((prop) => prop.building === video.index)?.onRoof).toBe(false)
  })
})

describe('venue shapes', () => {
  it.each(FULL_VENUES)('%s has a front that fits against a wall and a figure that fits on a roof', (kind) => {
    const front = buildVenueShape(kind, 'front')
    front.computeBoundingBox()
    const box = front.boundingBox!
    expect(front.getAttribute('color').count).toBe(front.getAttribute('position').count)
    expect(box.min.x).toBeGreaterThanOrEqual(-0.53)
    expect(box.max.x).toBeLessThanOrEqual(0.53)
    expect(box.min.y).toBeGreaterThanOrEqual(-0.001)
    expect(box.max.y).toBeLessThanOrEqual(FRONT_HEIGHT + 0.16)
    expect(box.min.z).toBeGreaterThanOrEqual(-0.001)
    expect(box.max.z).toBeLessThanOrEqual(FRONT_REACH + 0.001)

    const figure = buildVenueShape(kind, 'figure')
    figure.computeBoundingBox()
    const figureBox = figure.boundingBox!
    expect(figure.getAttribute('color').count).toBe(figure.getAttribute('position').count)
    expect(figureBox.max.x - figureBox.min.x).toBeLessThanOrEqual(1)
    expect(figureBox.min.y).toBeGreaterThanOrEqual(-0.001)
    expect(figureBox.max.y).toBeGreaterThan(0.3)
    expect(figureBox.max.y).toBeLessThanOrEqual(0.9)
  })

  it('has shapes for exactly the venues where the file does the venue’s job', () => {
    expect(VENUE_KINDS.filter((kind) => VENUES[kind].full)).toEqual([...FULL_VENUES])
  })
})

describe('placing venues', () => {
  const { layout } = buildCity(sampleRepo)
  const props = placeProps(layout)
  const venues = venuesOf(layout.buildings)
  const at = (path: string) => layout.buildings.find((building) => building.path === path)!
  const boardsOn = (index: number) => props.pictureSign.filter((prop) => prop.building === index)

  it('gives every venue one sign, and a full one a front and a figure too', () => {
    let pieces = 0
    for (const [index, venue] of venues) {
      const boards = boardsOn(index).filter((prop) => prop.board!.picture === venue)
      expect(boards, layout.buildings[index].path).toHaveLength(1)
      if (!isFull(venue)) continue
      expect(props[`${venue}-front`].filter((prop) => prop.building === index)).toHaveLength(1)
      const figures = props[`${venue}-figure`].filter((prop) => prop.building === index)
      expect(figures.length).toBeLessThanOrEqual(1)
      pieces += 1 + figures.length
    }
    expect(Object.values(props).flat().filter((prop) => venuePiece(prop.kind))).toHaveLength(pieces)
    expect(pieces).toBeGreaterThan(FULL_VENUES.length)
  })

  it('writes the name of the file on the sign, and lights up the word that brought it here', () => {
    const { board } = boardsOn(at('SECURITY.md').index)[0]
    expect(board).toMatchObject({ picture: 'police', shown: 'SECURITY.md' })
    expect(board!.shown.slice(...board!.word!)).toBe('SECURITY')
    const cart = boardsOn(at('apps/web/src/components/CartDrawer.tsx').index)[0].board!
    expect(cart.shown.slice(...cart.word!)).toBe('Cart')
  })

  it('stands a sign along the front edge of a tower’s roof, nearly as wide as the tower', () => {
    const building = at('apps/web/src/router.tsx')
    const [board] = boardsOn(building.index)
    expect(board).toMatchObject({ onRoof: true, y: 0, x: building.x })
    expect(board.z).toBeGreaterThan(building.z)
    expect(board.z).toBeLessThanOrEqual(building.z + building.depth / 2)
    expect(board.size).toBeLessThan(building.width)
    expect(board.size).toBeGreaterThan(building.width * 0.5)
  })

  it('never lets a sign on a roof hang over the side of its building', () => {
    for (const board of props.pictureSign.filter((prop) => prop.onRoof)) {
      const { x, width, path } = layout.buildings[board.building]
      expect(Math.abs(board.x - x) + board.size / 2, path).toBeLessThanOrEqual(width / 2 + 0.001)
    }
  })

  it('puts a full venue’s front on the street against the front wall, and its figure beside the sign', () => {
    const building = at('services/payments/stripe.go')
    const front = props['bank-front'].find((prop) => prop.building === building.index)!
    const figure = props['bank-figure'].find((prop) => prop.building === building.index)!
    const [board] = boardsOn(building.index)
    expect(front).toMatchObject({ onRoof: false, y: building.baseY, x: building.x, z: building.z + building.depth / 2 })
    // The front is the ground floor: no wider than the building and under half its height.
    expect(front.size).toBeLessThanOrEqual(building.width)
    expect(front.size * FRONT_HEIGHT).toBeLessThan(building.height * 0.5)
    expect(figure).toMatchObject({ onRoof: true, y: 0 })
    expect(board.x + board.size / 2).toBeLessThan(figure.x + figure.size / 2)
    expect(Math.abs(figure.x - building.x) + figure.size / 2).toBeLessThanOrEqual(building.width / 2 + 0.001)
  })

  it('stands a full venue on top of a building too low for a street front, as a small pavilion', () => {
    // A config file is a low control box, whatever is in it.
    const low = buildCity({ ...sampleRepo, files: [['config/billing.yml', 4_000], ['src/a.ts', 3_000], ['src/b.ts', 3_000]], imports: undefined }).layout
    const lowProps = placeProps(low)
    const building = low.buildings.find((each) => each.path === 'config/billing.yml')!
    expect(venuesOf(low.buildings).get(building.index)).toBe('bank')
    const front = lowProps['bank-front'].find((prop) => prop.building === building.index)!
    const board = lowProps.pictureSign.find((prop) => prop.building === building.index)!
    expect(front.onRoof).toBe(true)
    expect(front.z + front.size * FRONT_REACH).toBeLessThan(building.z + building.depth / 2)
    expect(board.y).toBeCloseTo(front.size * FRONT_HEIGHT)
    expect(roomAbove(building, low)).toBeGreaterThan(board.y + board.size * PICTURE_SIGN_HEIGHT)
  })

  it('stands a park’s sign in the middle of the lawn', () => {
    const building = at('SECURITY.md')
    const [board] = boardsOn(building.index)
    expect(board).toMatchObject({ onRoof: true, y: 0, x: building.x, z: building.z })
    expect(board.size).toBeLessThan(building.width)
    // Two trees stand behind it and one alien in front of it.
    const trees = props.tree.filter((tree) => tree.building === building.index)
    const aliens = props.alien.filter((alien) => alien.building === building.index)
    expect(trees.length).toBeGreaterThan(0)
    for (const tree of trees) expect(tree.z).toBeLessThan(board.z)
    expect(aliens).toHaveLength(1)
    expect(aliens[0].z).toBeGreaterThan(board.z)
  })
})

describe('the words on a sign', () => {
  it('leaves a short name alone', () => {
    expect(shorten('SECURITY.md', [0, 8])).toEqual({ text: 'SECURITY.md', from: 0, to: 8 })
  })

  it.each([
    ['averyveryveryverylongnamewithrouterinthemiddleofitall.tsx', 'router'],
    ['router_and_then_a_very_long_list_of_other_words.tsx', 'router'],
    ['a_very_long_list_of_other_words_and_then_the_router.tsx', 'router'],
  ])('cuts %s down, but keeps the word that counts', (name, word) => {
    const start = name.indexOf(word)
    const { text, from, to } = shorten(name, [start, start + word.length])
    expect(text.length).toBeLessThanOrEqual(32)
    expect(text.slice(from, to)).toBe(word)
  })

  it('lights up a real word for every venue in the sample repo', () => {
    for (const { board, building } of placeProps(buildCity(sampleRepo).layout).pictureSign) {
      const { text, from, to } = shorten(board!.shown, board!.word)
      expect(to - from, `sign on ${building}: ${text}`).toBeGreaterThan(1)
    }
  })
})

describe('the reason in the details panel', () => {
  it.each([
    ['SECURITY.md', 'police', 'The file name contains "SECURITY". The police keep the city safe.'],
    ['src/router/index.ts', 'station', 'The folder name contains "router".'],
    ['docs/intro.mp4', 'cinema', 'This file is a video.'],
  ] as const)('%s', (path, kind, reason) => {
    expect(whyVenue(path, kind)).toContain(reason)
  })
})
