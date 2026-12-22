import { memo, useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Color, Matrix4, Vector3, type InstancedMesh } from 'three'
import type { ImportGraph } from '../imports/graph.ts'
import { SUNK_HEIGHT } from './buildingMaterial.ts'
import { cityHover, cityTime, frameStep, isStill, RISE_SECONDS, RISE_STARTS, showsFrom } from './cityClock.ts'
import { paintPictureSigns } from './pictureSigns.ts'
import type { PickHandlers } from './City.tsx'
import { isHidden, type CityFilter } from './filter.ts'
import { LANDMARKS } from './landmarks.ts'
import type { CityLayout } from './layout.ts'
import { fridaySigns, placeDeadCode, placeRoadworks } from './eggProps.ts'
import { FLIGHT_HEIGHT, flightAt } from './flight.ts'
import { pickBuilding } from './picking.ts'
import { placeProps, type Prop, type PropKind } from './props.ts'
import { buildPropShape, createPropMaterial } from './propShapes.ts'
import { createSignMaterial, paintSigns } from './textSigns.ts'

/**
 * Draws everything in the city that is not a plain box: the trees, pylons,
 * workshop signs, flags, cranes and site cabins, the landmark buildings (library,
 * courthouse, town hall...), the easter-egg mascots, and the signs that make a
 * building a hospital or a train station. See props.ts and
 * eggProps.ts for what each stands for and where it goes, and propShapes.ts for
 * what it looks like.
 *
 * Each kind is one shape, built from a few boxes and cylinders glued together
 * and colored part by part. All the props of a kind are then one
 * InstancedMesh, so thousands of them are still only a handful of batches for
 * the graphics card.
 */

const LEAF_COLORS = ['#49b866', '#5ccf78', '#3da65c'].map((hex) => new Color(hex))
const WHITE = new Color('#ffffff')
const GROW_SECONDS = 0.45
/** Props appear this long after their building starts rising: just as its roof arrives. */
const GROW_AFTER = RISE_STARTS + 1.05

/** Late props pop up in a wave from the center that takes this long. */
const LATE_WAVE = 0.9

/**
 * The props that keep moving once the city is up. All of it is gentle: a slow
 * swing, a bob, a hop. Amounts are in units of the prop's own size.
 */
type Motion = {
  /** Swings left and right by this many radians. */
  swing?: number
  /** Turns all the way round, this many radians a second. */
  spin?: number
  /** Floats up and down by this much. */
  bob?: number
  /** Jumps this high every few seconds. */
  hop?: number
  /** How fast, as a multiple of the usual pace. */
  pace?: number
}
const MOTION: Partial<Record<PropKind, Motion>> = {
  crane: { swing: 0.5, pace: 0.16 },
  ghost: { bob: 0.12, swing: 0.3, pace: 0.8 },
  alien: { hop: 0.28 },
  whale: { bob: 0.035, pace: 0.6 },
  duck: { swing: 0.25, pace: 0.7 },
  blackhole: { spin: 0.5, bob: 0.04, pace: 0.5 },
  gem: { spin: 0.6 },
}
/** Kinds with a movement of their own, worked out below. */
const FLIES: ReadonlySet<PropKind> = new Set(['rocket', 'flame'])
/** The flame hangs from this height under its rocket, and is this long at full power. */
const FLAME_FROM = 0.24
const FLAME_LENGTH = 0.62
/** How long a rocket takes to come down, or to be free to fly, when Friday begins or ends. */
const GROUNDING_SECONDS = 1.6

const matrix = new Matrix4()
const scaleBy = new Vector3()
const tint = new Color()

/** 0 = not there yet, 1 = full size. Overshoots a little before settling, so props "pop" up. */
function growth(seconds: number): number {
  const t = Math.min(Math.max(seconds / GROW_SECONDS, 0), 1)
  const u = t - 1
  return 1 + 2.7 * u * u * u + 1.7 * u * u
}

type PropBatchProps = {
  kind: PropKind
  props: Prop[]
  layout: CityLayout
  filter: CityFilter | null
  /** They came after the city itself, so they wait until it stands, and then pop up by themselves. */
  late?: boolean
  /** It is Friday: rockets stay on the ground. */
  friday?: boolean
} & PickHandlers

/** Kinds that are big enough to hide what is behind them. The mouse on one of these is the mouse on its file. */
const TAKES_CLICKS: ReadonlySet<PropKind> = new Set(['pictureSign', 'sign'])

function PropBatch({ kind, props, layout, filter, late = false, friday = false, onHover, onSelect }: PropBatchProps) {
  const { buildings, size } = layout
  const meshRef = useRef<InstancedMesh>(null)
  const invalidate = useThree((state) => state.invalidate)
  const written = kind === 'sign' || kind === 'pictureSign' ? props : null
  const [geometry, material] = useMemo(() => {
    const geometry = buildPropShape(kind)
    if (!written) return [geometry, createPropMaterial(kind)]
    // Every sign shows its own part of one picture that holds all the texts.
    const { texture, cells } = kind === 'pictureSign' ? paintPictureSigns(written.map((prop) => prop.board!)) : paintSigns(written.map((prop) => prop.text!))
    geometry.setAttribute('aCell', cells)
    return [geometry, createSignMaterial(texture)]
  }, [kind, written])
  useEffect(
    () => () => {
      geometry.dispose()
      material.map?.dispose()
      material.dispose()
    },
    [geometry, material],
  )

  useLayoutEffect(() => {
    const mesh = meshRef.current
    if (!mesh) return
    props.forEach((_, index) => mesh.setColorAt(index, kind === 'tree' ? LEAF_COLORS[index % LEAF_COLORS.length] : WHITE))
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  }, [props, kind])

  // For each prop: is its building hidden by the filter (1) or not (0), before and after the latest change.
  const state = useRef({ before: new Float32Array(0), now: new Float32Array(0), changedAt: -1e6, redraw: true, hover: -1 })
  // Landmarks and the dotted house of a .gitignore are drawn here and not as a box.
  const isLandmark = kind in LANDMARKS || kind === 'dotted'
  useLayoutEffect(() => {
    const now = Float32Array.from(props, (prop) => (isHidden(buildings[prop.building], filter) ? 1 : 0))
    const current = state.current
    current.before = current.now.length === now.length ? current.now : now
    current.now = now
    current.changedAt = isStill() ? -1e6 : cityTime.value
    current.redraw = true
    invalidate()
  }, [props, buildings, filter, invalidate])

  /** When a late batch was first drawn. */
  const builtAt = useRef<number | null>(null)
  useLayoutEffect(() => {
    builtAt.current = null
  }, [props])

  // How far the rockets are kept on the ground: 0 = free to fly, 1 = down.
  const grounded = useRef(friday ? 1 : 0)

  useFrame((_, delta) => {
    const mesh = meshRef.current
    if (!mesh) return
    const current = state.current
    const time = cityTime.value
    if (builtAt.current === null) builtAt.current = time
    // The clock jumps back when animation is switched on again. Whatever was there then stays there.
    else if (time < builtAt.current) builtAt.current = -1e6
    const firstUp = late ? showsFrom(builtAt.current) : GROW_AFTER
    const flies = FLIES.has(kind)
    if (flies) grounded.current = Math.min(Math.max(grounded.current + (frameStep(delta) / GROUNDING_SECONDS) * (friday ? 1 : -1), 0), 1)

    // Most props only move while the city is rising or the filter is changing. The rest of the time, leave them be.
    const motion = isStill() ? undefined : MOTION[kind]
    const rising = time < (late ? firstUp + LATE_WAVE + GROW_SECONDS : RISE_SECONDS) + 0.2
    const moving = !isStill() && (motion !== undefined || (flies && grounded.current < 1) || rising || time - current.changedAt < 0.6)
    // A landmark is drawn here, not as a box, so this is where it lights up under the mouse.
    const hoverChanged = isLandmark && current.hover !== cityHover.building
    current.hover = cityHover.building
    if (!moving && !current.redraw && !hoverChanged) return
    current.redraw = moving // one last pass after the movement ends, to land exactly on the final shape

    // The same half-second blend the buildings use when the filter changes.
    const t = Math.min(Math.max((time - current.changedAt) / 0.5, 0), 1)
    const blend = t * t * (3 - 2 * t)
    const free = 1 - grounded.current * grounded.current * (3 - 2 * grounded.current)
    props.forEach((prop, index) => {
      const hidden = current.before[index] + (current.now[index] - current.before[index]) * blend
      // Like the buildings, props near the center of the city come up first.
      const startsAt = (Math.hypot(prop.x, prop.z) / size) * (late ? LATE_WAVE : 1.6) + firstUp
      const grown = isStill() ? 1 : growth(time - startsAt)
      const building = buildings[prop.building]
      if (isLandmark) {
        // A landmark the spotlight hides does what the buildings do: it sinks to a low, dark block. It stays where it can be found and clicked.
        const scale = Math.max(prop.size * grown, 0.0001)
        scaleBy.set(scale, scale * (1 + (SUNK_HEIGHT - 1) * hidden), scale)
        const light = (prop.building === current.hover ? 1.45 : 1) * (1 - 0.82 * hidden)
        mesh.setColorAt(index, tint.setRGB(light, light, light))
      } else {
        // When the filter sinks a building, whatever is on its roof rides down with it and shrinks away.
        scaleBy.setScalar(Math.max(prop.size * grown * (1 - hidden), 0.0001))
      }
      let y = prop.onRoof ? building.baseY + building.height * (1 + (SUNK_HEIGHT - 1) * hidden) + prop.y : prop.y
      let turn = prop.turn
      if (flies) {
        // A rocket and its flame go by the same number, so that they stay together.
        const { height, thrust } = isStill() ? { height: 0, thrust: 0 } : flightAt(time, prop.building)
        y += height * free * FLIGHT_HEIGHT * prop.size
        if (kind === 'flame') {
          y += FLAME_FROM * prop.size
          const power = Math.max(thrust * free, 0.0001)
          const breath = 1 + 0.07 * Math.sin(time * 9 + prop.building) + 0.04 * Math.sin(time * 15.7)
          scaleBy.set(scaleBy.x * (0.5 + 0.5 * power), scaleBy.y * power * FLAME_LENGTH * breath, scaleBy.z * (0.5 + 0.5 * power))
          if (thrust * free < 0.01) scaleBy.setScalar(0.0001)
        }
      }
      if (motion) {
        // Each one keeps its own time, so a row of them never moves in step.
        const clock = time * (motion.pace ?? 1) + index * 1.7
        if (motion.swing) turn += Math.sin(clock) * motion.swing
        if (motion.spin) turn += time * motion.spin + index
        if (motion.bob) y += Math.sin(clock * 1.3) * motion.bob * prop.size
        if (motion.hop) {
          // One quick jump, then a few seconds standing still.
          const beat = (time * 0.35 + index * 0.37) % 1
          if (beat < 0.16) y += Math.sin((beat / 0.16) * Math.PI) * motion.hop * prop.size
        }
      }
      matrix.makeRotationY(turn).scale(scaleBy).setPosition(prop.x, y, prop.z)
      mesh.setMatrixAt(index, matrix)
    })
    mesh.instanceMatrix.needsUpdate = true
    mesh.boundingSphere = null // worked out anew when the mouse next asks for it
    if (isLandmark && mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  })

  const events = TAKES_CLICKS.has(kind) ? pickBuilding({ onHover, onSelect }, (instance) => (instance === undefined ? undefined : props[instance]?.building)) : null
  return (
    <instancedMesh
      {...events}
      // Remount when the count changes, because instance buffers are fixed-size.
      key={props.length}
      ref={meshRef}
      args={[geometry, material, props.length]}
      frustumCulled={false}
      // Shadows are drawn once and kept. So whatever comes late or flies away has none.
      castShadow={kind !== 'flag' && !late && !FLIES.has(kind)}
    />
  )
}

type RoofPropsProps = PickHandlers & {
  layout: CityLayout
  filter: CityFilter | null
  /** What the text of the files says: TODO notes and dead code. Null until it has been read. */
  graph: ImportGraph | null
  friday: boolean
}

export const RoofProps = memo(function RoofProps({ layout, filter, graph, friday, onHover, onSelect }: RoofPropsProps) {
  const props = useMemo(() => placeProps(layout), [layout])
  const noDeploy = useMemo(() => (friday ? fridaySigns(props.rocket) : []), [props, friday])
  const { cones, signs } = useMemo(() => (graph ? placeRoadworks(layout, graph) : { cones: [], signs: [] }), [layout, graph])
  const deadCode = useMemo(() => (graph ? placeDeadCode(layout, graph) : []), [layout, graph])
  const pick = { onHover, onSelect }
  const late = { ...pick, layout, filter, late: true }
  return (
    <>
      {(Object.keys(props) as PropKind[]).map(
        (kind) => props[kind].length > 0 && <PropBatch key={kind} {...pick} kind={kind} props={props[kind]} layout={layout} filter={filter} friday={friday} />,
      )}
      {noDeploy.length > 0 && <PropBatch {...late} kind="sign" props={noDeploy} />}
      {cones.length > 0 && <PropBatch {...late} kind="cone" props={cones} />}
      {signs.length > 0 && <PropBatch {...late} kind="sign" props={signs} />}
      {deadCode.length > 0 && <PropBatch {...late} kind="ghost" props={deadCode} />}
    </>
  )
})
