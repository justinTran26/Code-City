import { Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { buildCity } from '../src/city/buildCity.ts'
import { RISE_SECONDS } from '../src/city/cityClock.ts'
import { copiedFrom, copiesOf } from '../src/city/copies.ts'
import { conesFor, fridaySigns, placeDeadCode, placeRoadworks } from '../src/city/eggProps.ts'
import { eggsOf } from '../src/city/eggs.ts'
import { flightAt } from '../src/city/flight.ts'
import { climbDepth, createKongPose, KONG_LINES, kongPose, kongTower, planClimb, type KongClimb } from '../src/city/kong.ts'
import { BONE, BONE_STARTS, BONES, KONG_ARM, KONG_LEG, type Vec } from '../src/city/kongBones.ts'
import { buildKong } from '../src/city/kongShape.ts'
import { placeProps } from '../src/city/props.ts'
import { sampleRepo } from '../src/data/sampleRepo.ts'
import { isFriday } from '../src/friday.ts'
import { buildImportGraph } from '../src/imports/graph.ts'
import type { RepoData } from '../src/types.ts'

const cityOf = (files: RepoData['files']) => buildCity({ ...sampleRepo, files, imports: undefined }).layout
const { layout } = buildCity(sampleRepo)
const graph = buildImportGraph(layout.buildings, sampleRepo.files, sampleRepo.imports!)
const at = (path: string, where = layout) => where.buildings.find((building) => building.path === path)!

describe('the Friday rule', () => {
  it('knows a Friday', () => {
    expect(isFriday(new Date(2026, 11, 25))).toBe(true)
    expect(isFriday(new Date(2026, 11, 22))).toBe(false)
  })

  it('puts one sign beside each rocket', () => {
    const { rocket } = placeProps(layout)
    const signs = fridaySigns(rocket)
    expect(signs.map((sign) => sign.building)).toEqual(rocket.map(({ building }) => building))
    expect(signs[0].text!.lines).toEqual(['No deploy', 'on Friday'])
  })

  it('lets a rocket fly up and land on its pad again, with no jump on the way', () => {
    let highest = 0
    let before = flightAt(0, 7)
    expect(before).toEqual({ height: 0, thrust: 0 })
    for (let time = 0; time < 120; time += 1 / 60) {
      const now = flightAt(time, 7)
      expect(Math.abs(now.height - before.height)).toBeLessThan(0.01)
      expect(Math.abs(now.thrust - before.thrust)).toBeLessThan(0.05)
      // It never hangs in the air without a flame.
      if (now.height > 0.01) expect(now.thrust).toBeGreaterThan(0.5)
      highest = Math.max(highest, now.height)
      before = now
    }
    expect(highest).toBeCloseTo(1, 2)
    expect(flightAt(RISE_SECONDS, 7).height).toBe(0)
  })
})

describe('King Kong', () => {
  const long = cityOf([['src/huge.ts', 400_000], ['src/small.ts', 9_000], ['src/other.ts', 30_000], ['data/huge.json', 9_000_000]])

  it('comes only for the highest building, and only if its file is too long', () => {
    expect(kongTower(long)?.path).toBe('src/huge.ts')
    expect(kongTower(long)!.lines!).toBeGreaterThan(KONG_LINES)
    expect(kongTower(layout)).toBeNull() // the longest file of the sample has fewer lines
  })

  it('stays above the roofs around the tower', () => {
    const tower = kongTower(long)!
    const climb = planClimb(tower, long.buildings)
    const lowest = tower.baseY + tower.height - climbDepth(climb)
    for (const other of long.buildings) {
      if (other === tower || Math.abs(other.x - tower.x) - other.width / 2 > climb.size * 0.7 || other.z < tower.z) continue
      if (other.z - other.depth / 2 - tower.z - tower.depth / 2 < climb.size * 0.5) expect(lowest).toBeGreaterThanOrEqual(other.baseY + other.height - 0.01)
    }
  })

  const slim: KongClimb = { size: 5, steps: 8, halfWidth: 0.16, depth: 0.5, onRoof: true }
  const climbs: [name: string, climb: KongClimb][] = [
    ['a slim tower', slim],
    ['a wide tower', { ...slim, halfWidth: 0.7, depth: 1.4 }],
    ['a tower with something on its roof', { ...slim, onRoof: false }],
  ]

  it.each(climbs)('moves without a jump on %s', (_, climb) => {
    let before = kongPose(0, climb, createKongPose())
    for (let time = 1 / 60; time < 70; time += 1 / 60) {
      const now = kongPose(time, climb, createKongPose())
      for (const [name, bone] of Object.entries(BONE)) {
        expect(now.places[bone].distanceTo(before.places[bone]), `${name} at ${time.toFixed(2)}`).toBeLessThan(0.09)
        expect(now.turns[bone].angleTo(before.turns[bone]), `${name} turns at ${time.toFixed(2)}`).toBeLessThan(0.42)
      }
      before = now
    }
  })

  it.each(climbs)('never pulls his arms and legs out of their joints on %s', (_, climb) => {
    const between = (from: Vec, to: Vec) => Math.hypot(from[0] - to[0], from[1] - to[1], from[2] - to[2])
    for (let time = 0; time < 40; time += 1 / 20) {
      const { places } = kongPose(time, climb, createKongPose())
      for (const [upper, lower, end, long, short] of [
        [BONE.leftUpperArm, BONE.leftForearm, BONE.leftHand, KONG_ARM.upper, KONG_ARM.fore],
        [BONE.leftThigh, BONE.leftShin, BONE.leftFoot, KONG_LEG.thigh, KONG_LEG.shin],
      ]) {
        for (const side of [0, 1]) {
          const [a, b, c] = [upper, lower, end].map((bone) => places[bone + side].toArray() as unknown as Vec)
          expect(between(a, b)).toBeCloseTo(long, 5)
          expect(between(b, c)).toBeCloseTo(short, 5)
        }
      }
    }
  })

  it('keeps hold of the tower: a hand or foot that carries him does not slide', () => {
    // The middle of the third step. The left hand and the right foot are on their way, the others hold on.
    const during = (share: number) => kongPose((2 + share) * 0.62, slim, createKongPose())
    const [early, late] = [during(0.1), during(0.6)]
    for (const holding of [BONE.rightHand, BONE.leftFoot]) expect(early.places[holding].distanceTo(late.places[holding])).toBeLessThan(0.02)
    for (const moving of [BONE.leftHand, BONE.rightFoot]) expect(late.places[moving].y - early.places[moving].y).toBeGreaterThan(0.2)
    expect(late.places[BONE.pelvis].y).toBeGreaterThan(early.places[BONE.pelvis].y)
  })

  it('stands on the roof and roars at the city when the animation is off', () => {
    const { places, turns } = kongPose(null, slim, createKongPose())
    for (const foot of [BONE.leftFoot, BONE.rightFoot]) {
      expect(places[foot].y).toBeGreaterThan(0)
      expect(places[foot].y).toBeLessThan(0.12)
      expect(Math.abs(places[foot].x)).toBeLessThan(slim.halfWidth)
    }
    // His fists are above his head, and he looks away from the tower.
    expect(Math.min(places[BONE.leftHand].y, places[BONE.rightHand].y)).toBeGreaterThan(places[BONE.head].y)
    expect(new Vector3(0, 0, 1).applyQuaternion(turns[BONE.head]).z).toBeLessThan(-0.7)
    expect(turns[BONE.jaw].angleTo(turns[BONE.head])).toBeGreaterThan(0.4)
  })

  it('is made of blocks that each belong to one bone', () => {
    const shape = buildKong()
    const [weights, bones] = ['skinWeight', 'skinIndex'].map((name) => shape.getAttribute(name).array)
    const used = new Set<number>()
    for (let i = 0; i < weights.length; i += 4) {
      expect([...weights.slice(i, i + 4)]).toEqual([1, 0, 0, 0])
      // The three corners of a side move together, so no block is ever stretched.
      expect(bones[i]).toBe(bones[i - (i % 12)])
      used.add(bones[i])
    }
    expect(used.size).toBe(BONES)
    // A few big blocks, as in the other characters.
    expect(shape.getAttribute('position').count / 36).toBeLessThan(45)
  })

  it('shows the outside of every block, on the left and on the right', () => {
    const shape = buildKong()
    const corner = (name: string, i: number) => new Vector3().fromBufferAttribute(shape.getAttribute(name), i)
    for (let i = 0; i < shape.getAttribute('position').count; i += 3) {
      const [a, b, c] = [0, 1, 2].map((n) => corner('position', i + n))
      expect(b.sub(a).cross(c.sub(a)).normalize().dot(corner('normal', i))).toBeGreaterThan(0.99)
    }
  })

  it('keeps his face out of the wall while he climbs', () => {
    const shape = buildKong()
    const [at, bones] = [shape.getAttribute('position'), shape.getAttribute('skinIndex')]
    const pose = createKongPose()
    for (let time = 0; time < slim.steps * 0.62; time += 0.05) {
      kongPose(time, slim, pose)
      let deepest = -Infinity
      for (let i = 0; i < at.count; i++) {
        const bone = bones.getX(i)
        if (bone !== BONE.head && bone !== BONE.jaw && bone !== BONE.chest) continue
        const place = new Vector3().fromBufferAttribute(at, i).sub(new Vector3(...BONE_STARTS[bone])).applyQuaternion(pose.turns[bone]).add(pose.places[bone])
        deepest = Math.max(deepest, place.z)
      }
      expect(deepest, `at ${time.toFixed(2)} s`).toBeLessThan(0)
    }
  })
})

describe('the house of a .gitignore', () => {
  it('is an outline with a sign, and nothing else', () => {
    const house = at('.gitignore')
    expect(house.dotted).toBe(true)
    expect(house.width).toBe(house.depth)
    const props = placeProps(layout)
    expect(props.dotted.map((prop) => prop.building)).toEqual([house.index])
    expect(props.sign.map((sign) => sign.text!.lines.join(' '))).toEqual(['Nothing to see here'])
    expect(layout.buildings.filter((building) => building.dotted)).toHaveLength(1)
  })

  it('leaves out the ones in committed dependencies', () => {
    const city = cityOf([['.gitignore', 100], ['src/a.ts', 900], ['node_modules/x/.gitignore', 90], ['node_modules/x/a.js', 90]])
    expect(city.buildings.filter((building) => building.dotted).map((building) => building.path)).toEqual(['.gitignore'])
  })
})

describe('copied files', () => {
  const nothing = new Set<string>()

  it.each([
    ['Button copy.tsx', 'Button.tsx'],
    ['Button copy 2.tsx', 'Button.tsx'],
    ['Button - Copy (3).tsx', 'Button.tsx'],
    ['Copy of Button.tsx', 'Button.tsx'],
    ['Button (1).tsx', 'Button.tsx'],
    ['report_final_v2.py', 'report.py'],
    ['slides-final-final.md', 'slides.md'],
    ['final_v2.js', ''],
    ['config.yml.bak', 'config.yml'],
  ])('%s is a copy whatever is beside it', (name, original) => {
    expect(copiedFrom(name, nothing)).toBe(original)
  })

  it.each([
    ['ButtonCopy.tsx', 'Button.tsx'],
    ['Button-copy.tsx', 'Button.tsx'],
    ['api_v2.py', 'api.py'],
    ['reportFinal.ts', 'report.ts'],
  ])('%s is one only beside %s', (name, original) => {
    expect(copiedFrom(name, nothing)).toBeNull()
    expect(copiedFrom(name, new Set([original]))).toBe(original)
  })

  it.each(['copy-files.js', 'copy.ts', 'set-copy-constructor.ts', 'final.js', 'v3-docs.webp', 'finalize.ts', 'tailwind-v3.ts', 'StackTraceV8.js', 'photocopy.ts', 'cup-final-2022.json'])('%s is not', (name) => {
    expect(copiedFrom(name, new Set(['StackTrace.js']))).toBeNull()
  })

  it('finds the original, and puts a sign on the copy', () => {
    const copy = at('apps/web/src/components/ProductCard copy.tsx')
    expect(copiesOf(layout.buildings).get(copy.index)).toEqual({ original: at('apps/web/src/components/ProductCard.tsx').index })
    const boards = placeProps(layout).pictureSign.filter((prop) => prop.board!.picture === 'copy')
    expect(boards.map((prop) => prop.building)).toEqual([copy.index])
    expect(boards[0].board!.shown).toBe('of ProductCard.tsx')
  })
})

describe('roadworks and dead code', () => {
  const { cones, signs } = placeRoadworks(layout, graph)

  it('puts more cones where there are more notes', () => {
    expect([1, 2, 4, 10, 25, 900].map(conesFor)).toEqual([1, 2, 3, 4, 5, 5])
    const legacy = at('apps/web/src/pages/legacyCheckout.js')
    expect(cones.filter((cone) => cone.building === legacy.index)).toHaveLength(5)
    expect(signs.find((sign) => sign.building === legacy.index)!.text!.lines).toEqual(['TODO', '27'])
    expect(signs).toHaveLength(6)
  })

  it('stands in front of the building, on the ground', () => {
    for (const prop of [...cones, ...signs]) {
      const building = layout.buildings[prop.building]
      expect(prop.z).toBeGreaterThan(building.z + building.depth / 2)
      expect(prop.y).toBe(building.baseY)
    }
  })

  it('puts a ghost over dead code, but never a second one', () => {
    const ghosts = placeDeadCode(layout, graph)
    expect(ghosts.map((ghost) => layout.buildings[ghost.building].name).sort()).toEqual(['ProductCard copy.tsx', 'PromoBanner.tsx'])
    const legacy = at('apps/web/src/pages/legacyCheckout.js').index
    expect(placeDeadCode(layout, { ...graph, unused: [legacy] })).toEqual([])
  })
})

describe('what the details panel says', () => {
  const eggs = (path: string, friday = false) => eggsOf(at(path), layout, graph, friday)

  it('gives the reason for each egg', () => {
    expect(eggs('apps/web/src/components/PromoBanner.tsx')).toMatchObject([{ label: 'A ghost', why: expect.stringContaining('dead code') }])
    expect(eggs('apps/web/src/components/ProductCard copy.tsx').map((egg) => egg.label)).toEqual(['A "COPY" sign', 'A ghost'])
    expect(eggs('apps/web/src/pages/legacyCheckout.js').find((egg) => egg.label === 'A ghost')!.why).toContain('legacy')
    expect(eggs('.gitignore')[0].label).toBe('Nothing to see here')
    expect(eggs('apps/web/src/App.tsx')).toEqual([])
  })

  it('says why a rocket does not fly', () => {
    expect(eggs('scripts/deploy.sh')[0].why).not.toContain('It is Friday')
    expect(eggs('scripts/deploy.sh', true)[0].why).toContain('It is Friday')
  })
})
