import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { AdditiveBlending, BackSide, CanvasTexture, type Group, type Mesh, type MeshBasicMaterial } from 'three'
import { useLeaving } from '../useLeaving.ts'
import { SUNK_HEIGHT } from './buildingMaterial.ts'
import type { CityPick } from './City.tsx'
import { cityTime, isStill } from './cityClock.ts'
import { isFlat } from './facing.ts'
import { isHidden, type CityFilter } from './filter.ts'
import { frameBars } from './frames.ts'
import { roomAbove } from './framing.ts'
import { SLAB_THICKNESS, type CityLayout, type District } from './layout.ts'
import { markedPicks } from './picks.ts'
import type { Station } from './rail.ts'
import { hallBox, type Obstacle } from './trafficPlan.ts'
import { usePresence } from './usePresence.ts'

/** The one color that means "this is selected". The page uses the same one (`--highlight` in index.css). */
const HIGHLIGHT = '#fff3b0'

/** Marks what is selected. The mark on what was selected before fades away. */
export function Marks({ layout, selected, filter }: { layout: CityLayout; selected: CityPick | null; filter: CityFilter | null }) {
  const before = useLeaving(selected, isStill() ? 0 : undefined)
  return markedPicks(before, selected).map((pick) => {
    const leaving = pick !== selected
    const key = `${pick.kind} ${pick.index}`
    if (pick.kind === 'dir') return <DistrictMarker key={key} district={layout.districts[pick.index]} leaving={leaving} />
    const building = layout.buildings[pick.index]
    // A building the filter has sunk is marked at the height it is drawn.
    const height = building.height * (isHidden(building, filter) ? SUNK_HEIGHT : 1)
    const framed = building.landmark !== null || building.dotted || isFlat({ ...building, height })
    return <BuildingMarker key={key} building={{ ...building, height }} framed={framed} beamHeight={layout.size * 0.45} beamFrom={roomAbove(building, layout)} leaving={leaving} />
  })
}

/** The beam of light over a station starts above its name sign. */
const ABOVE_STATION_SIGN = 1.8

/** Marks the train station that the guided tour shows. The mark on the one before fades away. */
export function StationMark({ station, layout }: { station: Station | null; layout: CityLayout }) {
  const before = useLeaving(station, isStill() ? 0 : undefined)
  const marked = station ? [...before, station] : before
  return marked.map((each) => (
    <BuildingMarker key={each.stop.key} building={hallBox(each)} framed={false} beamHeight={layout.size * 0.45} beamFrom={ABOVE_STATION_SIGN} leaving={each !== station} />
  ))
}

/** A strip that is brightest near the bottom and fades to nothing at the top. Used for the beam of light. */
function createFadeTexture(): CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 4
  canvas.height = 128
  const context = canvas.getContext('2d')
  if (context) {
    const gradient = context.createLinearGradient(0, 128, 0, 0)
    // It starts softly, above whatever stands on the roof.
    gradient.addColorStop(0, 'rgba(255, 255, 255, 0)')
    gradient.addColorStop(0.05, 'rgba(255, 255, 255, 1)')
    gradient.addColorStop(0.35, 'rgba(255, 255, 255, 0.35)')
    gradient.addColorStop(1, 'rgba(255, 255, 255, 0)')
    context.fillStyle = gradient
    context.fillRect(0, 0, 4, 128)
  }
  return new CanvasTexture(canvas)
}

const PING_SECONDS = 2.2

/**
 * Marks the selected building so it can be found from across the city:
 *
 *   - a bright line around it, which "pops" into place when the building is
 *     picked. Around a tower that is an outline: a slightly larger box drawn
 *     inside-out, so only the part that sticks out shows. A park has no walls,
 *     and a landmark is no box. They get a frame on the ground instead.
 *   - a beam of light that fades out as it rises. It starts above the roof, so that it does not cover what stands there
 *   - a ring on the ground that spreads out and fades, like a radar ping
 */
function BuildingMarker({ building, framed, beamHeight, beamFrom, leaving }: { building: Obstacle; framed: boolean; beamHeight: number; beamFrom: number; leaving: boolean }) {
  const presence = usePresence(leaving)
  const { width, depth, height } = building
  const narrow = Math.min(width, depth)
  const outline = Math.max(0.25, narrow * 0.08)
  const lineRef = useRef<Group>(null)
  const beamRef = useRef<Mesh>(null)
  const pingRef = useRef<Mesh>(null)
  const bornAt = useRef<number | null>(null)

  const fade = useMemo(() => createFadeTexture(), [])
  useEffect(() => () => fade.dispose(), [fade])

  useFrame((_, delta) => {
    const time = cityTime.value
    const still = isStill() // animation is switched off
    const shown = presence(delta)
    // The clock jumps when animation is switched on or off. Never let the marker be "born in the future".
    if (bornAt.current === null || time < bornAt.current) bornAt.current = time
    const age = time - bornAt.current

    // The line starts a little too big and settles within a third of a second.
    const settle = still ? 1 : 1 - (1 - Math.min(age / 0.35, 1)) ** 3
    const pop = 1 + 0.35 * (1 - settle)
    const line = lineRef.current
    if (line) {
      line.scale.set(pop, 1 + 0.06 * (1 - settle), pop)
      for (const each of line.children) ((each as Mesh).material as MeshBasicMaterial).opacity = shown
    }

    const beam = beamRef.current
    if (beam) {
      // Grows upwards as it appears, then breathes slowly.
      const breath = still ? 0.5 : 0.5 + 0.5 * Math.sin(age * 2.4)
      ;(beam.material as MeshBasicMaterial).opacity = (0.3 + 0.16 * breath) * settle * shown
      beam.scale.set(1, Math.max(settle, 0.001), 1)
      beam.position.y = height + beamFrom + (beamHeight * Math.max(settle, 0.001)) / 2
    }

    const ping = pingRef.current
    if (ping) {
      // Stays close to the building, so it is not cut up by the neighbors. Hidden when animation is off.
      const progress = (age % PING_SECONDS) / PING_SECONDS
      const spread = outline * 2 + narrow * 0.45 * (1 - (1 - progress) ** 2)
      ping.scale.set(width + spread, depth + spread, 1)
      ping.visible = !still
      ;(ping.material as MeshBasicMaterial).opacity = 0.7 * (1 - progress) ** 1.5 * shown
    }
  })

  const beamWidth = narrow * 0.3

  return (
    <group position={[building.x, building.baseY, building.z]}>
      <group ref={lineRef} position={[0, framed ? 0 : height / 2, 0]}>
        {framed ? (
          frameBars({ width: width + outline * 2, depth: depth + outline * 2 }, outline * 0.8).map(([x, z, across, along], index) => (
            <mesh key={index} position={[x, 0.09, z]}>
              <boxGeometry args={[across, 0.18, along]} />
              <meshBasicMaterial color={HIGHLIGHT} transparent opacity={0} fog={false} toneMapped={false} />
            </mesh>
          ))
        ) : (
          <mesh>
            <boxGeometry args={[width + outline, height + outline, depth + outline]} />
            <meshBasicMaterial color={HIGHLIGHT} side={BackSide} transparent opacity={0} fog={false} toneMapped={false} />
          </mesh>
        )}
      </group>
      {/* A square tube with no top or bottom, so the beam has no visible end. */}
      <mesh ref={beamRef} position={[0, height + beamFrom + beamHeight / 2, 0]} rotation={[0, Math.PI / 4, 0]}>
        <cylinderGeometry args={[beamWidth * Math.SQRT1_2, beamWidth * Math.SQRT1_2, beamHeight, 4, 1, true]} />
        <meshBasicMaterial
          color={HIGHLIGHT}
          map={fade}
          transparent
          opacity={0.4}
          blending={AdditiveBlending}
          depthWrite={false}
          fog={false}
          toneMapped={false}
        />
      </mesh>
      {/* A square ring, one unit wide. Its scale fits it to the building. */}
      <mesh ref={pingRef} position={[0, 0.06, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[Math.SQRT1_2 * 0.94, Math.SQRT1_2, 4, 1, Math.PI / 4]} />
        <meshBasicMaterial color={HIGHLIGHT} transparent opacity={0.6} blending={AdditiveBlending} depthWrite={false} fog={false} toneMapped={false} />
      </mesh>
    </group>
  )
}

/** Marks the selected folder with a bright frame around its slab. */
function DistrictMarker({ district, leaving }: { district: District; leaving: boolean }) {
  const presence = usePresence(leaving)
  const groupRef = useRef<Group>(null)
  useFrame((_, delta) => {
    const shown = presence(delta)
    for (const each of groupRef.current?.children ?? []) ((each as Mesh).material as MeshBasicMaterial).opacity = shown
  })
  const bar = Math.min(Math.max(Math.max(district.width, district.depth) * 0.006, 0.14), 1.2)
  const top = district.y + SLAB_THICKNESS / 2
  // Four bars: front, back, left, right.
  const bars = frameBars(district, bar)
  return (
    // Taller than any border the district already has, so it always shows.
    <group ref={groupRef} position={[district.x, top + (bar + 0.5) / 2, district.z]}>
      {bars.map(([x, z, width, depth], index) => (
        <mesh key={index} position={[x, 0, z]}>
          <boxGeometry args={[width, bar + 0.5, depth]} />
          <meshBasicMaterial color={HIGHLIGHT} transparent opacity={0} fog={false} toneMapped={false} />
        </mesh>
      ))}
    </group>
  )
}
