import { memo, useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { AdditiveBlending, Matrix4, PlaneGeometry, type InstancedMesh, type MeshBasicMaterial } from 'three'
import type { ImportGraph } from '../imports/graph.ts'
import { SUNK_HEIGHT } from './buildingMaterial.ts'
import { cityTime, isStill, RISE_SECONDS } from './cityClock.ts'
import type { PickHandlers } from './City.tsx'
import { isHidden, type CityFilter } from './filter.ts'
import type { CityLayout } from './layout.ts'
import { kongTower } from './kong.ts'
import { Kong } from './Kong.tsx'
import { LandmarkSigns } from './LandmarkSigns.tsx'
import { RoofProps } from './RoofProps.tsx'
import type { Track } from './rail.ts'
import { planTraffic, roadsOf } from './trafficPlan.ts'
import { placeLamps, placeLaneDashes } from './streets.ts'
import { Traffic, type TrafficProps } from './Traffic.tsx'
import { createGlowTexture } from './glowTexture.ts'
import { ON_THE_GROUND } from './view.ts'

/**
 * The small things that make the streets feel alive at night: lane markings,
 * streetlights with pools of light under them, and red warning lights blinking
 * on the tallest towers. Those are decoration and mean nothing.
 *
 * The traffic is not decoration: every vehicle is one file importing another
 * (see Traffic.tsx). The trees, pylons, workshop signs, flags and cranes that
 * mark each kind of file are drawn from here too (see RoofProps.tsx), and so
 * are the name signs over the landmarks.
 * Each kind is drawn as one InstancedMesh, so thousands cost a single batch.
 */

const LAMP_HEIGHT = 1.3
const LAMP_COLOR = '#ffcf8a'

const matrix = new Matrix4()

type StreetLifeProps = TrafficProps & PickHandlers & { graph: ImportGraph | null; selectedFile: number | null; friday: boolean }

export const StreetLife = memo(function StreetLife({ graph, selectedFile, friday, onHover, onSelect, ...traffic }: StreetLifeProps) {
  const { layout, filter } = traffic
  const network = roadsOf(layout)
  const plan = useMemo(() => (graph ? planTraffic(layout, graph, selectedFile, filter) : null), [graph, layout, selectedFile, filter])
  const fleet = plan?.fleet ?? null
  const rail = plan?.rail ?? null

  return (
    <>
      <LaneMarkings layout={layout} />
      <Streetlights layout={layout} />
      <Traffic {...traffic} network={network} fleet={fleet} rail={rail} />
      <RoofProps layout={layout} filter={filter} graph={graph} friday={friday} onHover={onHover} onSelect={onSelect} />
      <Kong layout={layout} filter={filter} onHover={onHover} onSelect={onSelect} />
      <LandmarkSigns layout={layout} filter={filter} tracks={rail?.tracks ?? NO_TRACKS} />
      <Beacons layout={layout} filter={filter} />
    </>
  )
})

const NO_TRACKS: Track[] = []

function Streetlights({ layout }: { layout: CityLayout }) {
  const { lamps, spacing } = useMemo(() => placeLamps(layout), [layout])
  const polesRef = useRef<InstancedMesh>(null)
  const bulbsRef = useRef<InstancedMesh>(null)
  const poolsRef = useRef<InstancedMesh>(null)

  const glow = useMemo(() => createGlowTexture(), [])
  // A flat square lying on the ground, for the pool of light.
  const poolGeometry = useMemo(() => new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), [])
  useEffect(
    () => () => {
      glow.dispose()
      poolGeometry.dispose()
    },
    [glow, poolGeometry],
  )

  // Wide enough that neighboring pools overlap. From far away the lights then
  // read as one soft glowing band along the street, not a row of dots.
  const poolSize = spacing * 2.3

  useLayoutEffect(() => {
    const poles = polesRef.current
    const bulbs = bulbsRef.current
    const pools = poolsRef.current
    if (!poles || !bulbs || !pools) return
    lamps.forEach((lamp, index) => {
      poles.setMatrixAt(index, matrix.makeScale(0.07, LAMP_HEIGHT, 0.07).setPosition(lamp.x, lamp.y + LAMP_HEIGHT / 2, lamp.z))
      bulbs.setMatrixAt(index, matrix.makeScale(0.22, 0.14, 0.22).setPosition(lamp.x, lamp.y + LAMP_HEIGHT, lamp.z))
      pools.setMatrixAt(index, matrix.makeScale(poolSize, 1, poolSize).setPosition(lamp.x, lamp.y + 0.02, lamp.z))
    })
    for (const mesh of [poles, bulbs, pools]) {
      mesh.instanceMatrix.needsUpdate = true
      mesh.computeBoundingSphere()
    }
  }, [lamps, poolSize])

  if (lamps.length === 0) return null
  return (
    // Remount when the count changes, because instance buffers are fixed-size.
    <group key={lamps.length}>
      <instancedMesh ref={polesRef} args={[undefined, undefined, lamps.length]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#2a3140" roughness={0.8} />
      </instancedMesh>
      <instancedMesh ref={bulbsRef} args={[undefined, undefined, lamps.length]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshBasicMaterial color={LAMP_COLOR} toneMapped={false} />
      </instancedMesh>
      <instancedMesh ref={poolsRef} args={[poolGeometry, undefined, lamps.length]}>
        <meshBasicMaterial
          map={glow}
          color="#ffb060"
          transparent
          opacity={0.3}
          // Adds light to what is underneath instead of covering it, like real light.
          blending={AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
          polygonOffset
          polygonOffsetUnits={ON_THE_GROUND}
        />
      </instancedMesh>
    </group>
  )
}

/** Dashed lines down the middle of the avenues. Quiet on purpose: they should read as "road", not shout. */
function LaneMarkings({ layout }: { layout: CityLayout }) {
  const dashes = useMemo(() => placeLaneDashes(layout), [layout])
  const meshRef = useRef<InstancedMesh>(null)
  const geometry = useMemo(() => new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), [])
  useEffect(() => () => geometry.dispose(), [geometry])

  const long = layout.avenue * 0.3
  const thin = Math.max(0.05, layout.avenue * 0.035)

  useLayoutEffect(() => {
    const mesh = meshRef.current
    if (!mesh) return
    dashes.forEach((dash, index) => {
      matrix.makeScale(dash.alongX ? long : thin, 1, dash.alongX ? thin : long)
      mesh.setMatrixAt(index, matrix.setPosition(dash.x, dash.y + 0.015, dash.z))
    })
    mesh.instanceMatrix.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [dashes, long, thin])

  if (dashes.length === 0) return null
  return (
    <instancedMesh key={dashes.length} ref={meshRef} args={[geometry, undefined, dashes.length]}>
      <meshBasicMaterial
        color="#55648a"
        transparent
        opacity={0.55}
        depthWrite={false}
        polygonOffset
        polygonOffsetUnits={ON_THE_GROUND}
      />
    </instancedMesh>
  )
}

/**
 * Blinking red lights on top of the tallest buildings, as real towers have for
 * aircraft. When the legend's filter sinks a tower, its light goes down with
 * it and switches off.
 */
function Beacons({ layout, filter: cityFilter }: { layout: CityLayout; filter: CityFilter | null }) {
  const tallest = useMemo(() => {
    const { buildings } = layout
    const count = Math.min(40, Math.max(3, Math.round(buildings.length * 0.01)))
    // Utility and tooling files already have something on the roof, and a mast makes no sense on a lawn, a billboard or a landmark.
    const plain = new Set(['code', 'test', 'style', 'generated'])
    const taken = kongTower(layout) // King Kong stands there
    const candidates = buildings.filter((building) => plain.has(building.kind) && !building.landmark && building !== taken)
    return candidates.sort((a, b) => b.height - a.height).slice(0, count)
  }, [layout])
  const mastsRef = useRef<InstancedMesh>(null)
  const lightsRef = useRef<InstancedMesh>(null)
  const lightMaterial = useRef<MeshBasicMaterial>(null)

  // For each tower: is it hidden by the filter (1) or not (0), before and after the latest change.
  const filter = useRef({ before: new Float32Array(0), now: new Float32Array(0), changedAt: -1e6 })
  useLayoutEffect(() => {
    const state = filter.current
    const now = Float32Array.from(tallest, (building) => (isHidden(building, cityFilter) ? 1 : 0))
    state.before = state.now.length === now.length ? state.now : now
    state.now = now
    state.changedAt = isStill() ? -1e6 : cityTime.value
  }, [tallest, cityFilter])

  useFrame(() => {
    const masts = mastsRef.current
    const lights = lightsRef.current
    if (!masts || !lights) return
    const time = cityTime.value
    // They come up once the buildings under them have finished rising.
    const up = Math.min(Math.max((time - RISE_SECONDS) / 0.6, 0), 1)
    const grown = isStill() ? 1 : up * up * (3 - 2 * up)
    masts.visible = lights.visible = grown > 0

    // The same half-second blend the buildings themselves use (see buildingMaterial.ts).
    const { before, now, changedAt } = filter.current
    const t = Math.min(Math.max((time - changedAt) / 0.5, 0), 1)
    const blend = t * t * (3 - 2 * t)
    tallest.forEach((building, index) => {
      const hidden = before[index] + (now[index] - before[index]) * blend
      const shown = (1 - hidden) * grown
      const roof = building.baseY + building.height * (1 + (SUNK_HEIGHT - 1) * hidden)
      const mast = Math.min(Math.max(building.height * 0.12, 0.8), 4) * shown
      masts.setMatrixAt(index, matrix.makeScale(0.1 * shown, mast, 0.1 * shown).setPosition(building.x, roof + mast / 2, building.z))
      lights.setMatrixAt(index, matrix.makeScale(0.36 * shown, 0.36 * shown, 0.36 * shown).setPosition(building.x, roof + mast, building.z))
    })
    masts.instanceMatrix.needsUpdate = true
    lights.instanceMatrix.needsUpdate = true

    // A slow pulse: mostly dim, bright for a moment every two seconds.
    const pulse = Math.max(0, Math.sin(time * Math.PI)) ** 6
    lightMaterial.current?.color.setRGB(0.35 + pulse * 2.2, 0.03 + pulse * 0.25, 0.03 + pulse * 0.2)
  })

  if (tallest.length === 0) return null
  return (
    <group key={tallest.length}>
      <instancedMesh ref={mastsRef} args={[undefined, undefined, tallest.length]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#4a5263" roughness={0.7} />
      </instancedMesh>
      <instancedMesh ref={lightsRef} args={[undefined, undefined, tallest.length]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshBasicMaterial ref={lightMaterial} toneMapped={false} fog={false} />
      </instancedMesh>
    </group>
  )
}
