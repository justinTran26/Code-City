import { useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from 'react'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import { BoxGeometry, BufferAttribute, BufferGeometry, Color, DoubleSide, Matrix4, Sphere, Vector3, type Group, type InstancedMesh, type Mesh } from 'three'
import type { Trip } from '../imports/graph.ts'
import { cityTime, isStill, showsFrom } from './cityClock.ts'
import type { CityFilter } from './filter.ts'
import type { CityLayout } from './layout.ts'
import { CLICK_SLOP } from './picking.ts'
import { createCharacterMaterial } from './propShapes.ts'
import { CARRIAGES, INSIDE, railSizes, stationsOf, trainNow, trainSeconds, trainSizes, trainsOn, TRAIN_REST, type RailLine, type Station, type Track } from './rail.ts'
import { CORNERS_PER_BAR, ribbon, type Bar } from './ribbon.ts'
import { pointOnRoute } from './routes.ts'
import { buildStation } from './stationShape.ts'
import { placeBeam } from './tripMarks.ts'

/**
 * Draws the train lines between projects (planned in rail.ts): raised tracks,
 * a station at each project, and the trains. A train starts and ends its trip
 * inside a station hall, where nobody sees it. The arrows on a track point from
 * the project that imports to the project it imports, so a line can be read
 * even while nothing moves. Everything is pale: color only ever means the
 * language.
 */

type RailProps = {
  layout: CityLayout
  filter: CityFilter | null
  tracks: readonly Track[]
  onHoverTrip: (trip: Trip | null) => void
  onHoverRail: (about: RailLine | Station | null) => void
  onPickFile: (building: number) => void
  /** 1 while the trains run, going down to 0 when they leave for other traffic. */
  leaving: RefObject<number>
}

const DECK = '#5d6985'
const DECK_SIDE = '#3a445c'
const RAIL = '#e6ecf9'
const PILLAR = '#465069'
const CARRIAGE = new Color('#f4f7fd')
const WINDOWS = new Color('#ffd58a')
const HEADLIGHT = new Color('#fff1d0')
const TAILLIGHT = new Color('#ff3b30')
/** Two boxes for each carriage (body and lit windows), then the train's headlight and taillight. */
const BOXES_PER_TRAIN = CARRIAGES * 2 + 2
/** Seconds a new track takes to grow from one station to the other. */
const GROW_SECONDS = 1.4
/** The tracks start to grow this long before the last building is up. */
const TRACKS_EARLY = 0.9

const matrix = new Matrix4()
const NOTHING = new Matrix4().makeScale(0, 0, 0)
const HERE = { x: 0, y: 0, z: 0, segment: 0 }
const FRONT = { x: 0, y: 0, z: 0, segment: 0 }
const BACK = { x: 0, y: 0, z: 0, segment: 0 }

function smooth(value: number): number {
  const t = Math.min(Math.max(value, 0), 1)
  return t * t * (3 - 2 * t)
}

export function Rail(props: RailProps) {
  return props.tracks.length === 0 ? null : <Railway {...props} />
}

function Railway({ layout, filter, tracks, onHoverTrip, onHoverRail, onPickFile, leaving }: RailProps) {
  const stations = useMemo(() => stationsOf(tracks, layout.avenue), [tracks, layout.avenue])
  // When other traffic is asked for, tracks, stations and trains go down into the ground together.
  const groupRef = useRef<Group>(null)
  const deep = Math.max(...stations.map(({ roof }) => roof)) + 1
  useFrame(() => {
    if (groupRef.current) groupRef.current.position.y = isStill() ? 0 : (smooth(leaving.current) - 1) * deep
  })
  return (
    <group ref={groupRef}>
      {tracks.map((track) => (
        <Line key={`${track.key} ${track.slot}`} track={track} tracks={tracks} layout={layout} onHoverRail={onHoverRail} />
      ))}
      <Stations stations={stations} avenue={layout.avenue} onHoverRail={onHoverRail} />
      <Trains layout={layout} filter={filter} tracks={tracks} onHoverTrip={onHoverTrip} onPickFile={onPickFile} />
    </group>
  )
}

/** The direction of a track at a distance along it, as a step of length 1. */
function headingAt(track: Track, distance: number): { x: number; z: number; dx: number; dz: number } {
  const { x, z } = pointOnRoute(track.route, distance, 0, HERE)
  const front = pointOnRoute(track.route, distance + 0.3, 0, FRONT)
  const back = pointOnRoute(track.route, distance - 0.3, 0, BACK)
  const length = Math.hypot(front.x - back.x, front.z - back.z) || 1
  return { x, z, dx: (front.x - back.x) / length, dz: (front.z - back.z) / length }
}

/** An arrowhead lying flat on the track, pointing along +x. */
function arrowShape(): BufferGeometry {
  const geometry = new BufferGeometry()
  // A chevron: two slanted bars that meet at the tip.
  const outline = [
    [-0.5, 0.5, -0.1, 0.5, 0.5, 0],
    [-0.5, 0.5, 0.5, 0, 0.1, 0],
    [-0.5, -0.5, 0.5, 0, -0.1, -0.5],
    [-0.5, -0.5, 0.1, 0, 0.5, 0],
  ]
  const positions = outline.flatMap(([ax, az, bx, bz, cx, cz]) => [ax, 0, az, bx, 0, bz, cx, 0, cz])
  geometry.setAttribute('position', new BufferAttribute(Float32Array.from(positions), 3))
  return geometry
}

function Line({ track, tracks, layout, onHoverRail }: { track: Track; tracks: readonly Track[]; layout: CityLayout } & Pick<RailProps, 'onHoverRail'>) {
  const { width } = railSizes(layout.avenue)
  const { route, y } = track

  const { geometry, bars } = useMemo(() => {
    const thick = width * 0.28
    const strip = width * 0.11
    const bars: Bar[] = [
      { aside: 0, bottom: -thick, top: 0, width, color: DECK, side: DECK_SIDE },
      { aside: -(width - strip) / 2, bottom: 0, top: thick * 0.4, width: strip, color: RAIL, side: RAIL },
      { aside: (width - strip) / 2, bottom: 0, top: thick * 0.4, width: strip, color: RAIL, side: RAIL },
    ]
    return { geometry: ribbon(route, bars), bars: bars.length }
  }, [route, width])
  const arrow = useMemo(() => arrowShape(), [])
  const cube = useMemo(() => new BoxGeometry(1, 1, 1), [])
  useEffect(() => () => geometry.dispose(), [geometry])
  useEffect(
    () => () => {
      arrow.dispose()
      cube.dispose()
    },
    [arrow, cube],
  )

  // Arrows all the way from the one hall to the other, and pillars where none would stand on a lower track.
  const { arrows, pillars } = useMemo(() => {
    const start = INSIDE * width
    const open = Math.max(route.length - 2 * start, 0)
    const along = (step: number) => {
      const count = Math.max(1, Math.floor(open / step))
      return Array.from({ length: count }, (_, index) => {
        const distance = start + ((index + 0.5) * open) / count
        return { distance, ...headingAt(track, distance) }
      })
    }
    const lower = tracks.filter((other) => other.y < y)
    const clear = (x: number, z: number) =>
      lower.every(({ route: { points } }) => {
        for (let i = 3; i < points.length; i += 3) {
          const [ax, az, bx, bz] = [points[i - 3], points[i - 1], points[i], points[i + 2]]
          const span = (bx - ax) ** 2 + (bz - az) ** 2 || 1
          const t = Math.min(Math.max(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / span, 0), 1)
          if (Math.hypot(ax + (bx - ax) * t - x, az + (bz - az) * t - z) < width * 0.8) return false
        }
        return true
      })
    return { arrows: along(width * 4.5), pillars: along(width * 9).filter(({ x, z }) => clear(x, z)) }
  }, [route, track, tracks, width, y])

  const deckRef = useRef<Mesh>(null)
  const arrowsRef = useRef<InstancedMesh>(null)
  const pillarsRef = useRef<InstancedMesh>(null)
  const builtAt = useRef<number | null>(null)
  const grownTo = useRef(-1)
  // Another plan can keep this line. The old tracks have gone down into the ground by then, so it grows again with the rest.
  useLayoutEffect(() => {
    builtAt.current = null
    grownTo.current = -1 // placed again on the next frame
  }, [arrows, pillars, geometry])

  useFrame(() => {
    const deck = deckRef.current
    const marks = arrowsRef.current
    const posts = pillarsRef.current
    if (!deck || !marks || !posts) return
    // The clock jumps back when animation is switched on again. The track is already there, so it does not grow twice.
    if (builtAt.current === null) builtAt.current = cityTime.value
    else if (cityTime.value < builtAt.current) builtAt.current = -GROW_SECONDS
    const grown = isStill() ? 1 : smooth((cityTime.value - showsFrom(builtAt.current, TRACKS_EARLY)) / GROW_SECONDS)
    if (grown === grownTo.current) return // finished: nothing here moves
    grownTo.current = grown
    const reach = grown * route.length

    let steps = 0
    while (steps < route.distances.length - 1 && route.distances[steps] < reach) steps++
    geometry.setDrawRange(0, grown === 1 ? Infinity : steps * bars * CORNERS_PER_BAR)
    const size = width * 0.5
    arrows.forEach(({ x, z, dx, dz, distance }, index) => {
      // prettier-ignore
      matrix.set(
        dx * size, 0, -dz * size, x,
        0,         1, 0,          y + 0.02,
        dz * size, 0, dx * size,  z,
        0,         0, 0,          1,
      )
      marks.setMatrixAt(index, distance <= reach ? matrix : NOTHING)
    })
    const ground = layout.districts[0].y
    const tall = y - width * 0.28 - ground
    pillars.forEach(({ x, z, distance }, index) => {
      matrix.makeScale(width * 0.3, tall, width * 0.3).setPosition(x, ground + tall / 2, z)
      posts.setMatrixAt(index, distance <= reach ? matrix : NOTHING)
    })
    marks.instanceMatrix.needsUpdate = true
    posts.instanceMatrix.needsUpdate = true
  })

  return (
    <group>
      <mesh
        ref={deckRef}
        geometry={geometry}
        onPointerMove={(event: ThreeEvent<PointerEvent>) => {
          event.stopPropagation()
          onHoverRail(track)
        }}
        onPointerOut={() => onHoverRail(null)}
      >
        <meshBasicMaterial vertexColors side={DoubleSide} />
      </mesh>
      <instancedMesh key={`arrows ${arrows.length}`} ref={arrowsRef} args={[arrow, undefined, arrows.length]} frustumCulled={false} raycast={() => null}>
        <meshBasicMaterial color={RAIL} side={DoubleSide} toneMapped={false} />
      </instancedMesh>
      <instancedMesh key={`pillars ${pillars.length}`} ref={pillarsRef} args={[cube, undefined, pillars.length]} frustumCulled={false} raycast={() => null}>
        <meshBasicMaterial color={PILLAR} />
      </instancedMesh>
    </group>
  )
}

/** The station halls. They come up out of the ground just before the tracks reach them. */
function Stations({ stations, avenue, onHoverRail }: { stations: readonly Station[]; avenue: number } & Pick<RailProps, 'onHoverRail'>) {
  const halls = useMemo(() => stations.map((station) => ({ station, geometry: buildStation(station, avenue) })), [stations, avenue])
  useEffect(() => () => halls.forEach(({ geometry }) => geometry.dispose()), [halls])
  const material = useMemo(() => createCharacterMaterial(), [])
  useEffect(() => () => material.dispose(), [material])

  const groupRef = useRef<Group>(null)
  const builtAt = useRef<number | null>(null)
  // Other tracks have other halls, and those come up again.
  useLayoutEffect(() => {
    builtAt.current = null
  }, [stations])
  useFrame(() => {
    if (!groupRef.current) return
    // Like the tracks: a hall that is already there does not grow twice.
    if (builtAt.current === null) builtAt.current = cityTime.value
    else if (cityTime.value < builtAt.current) builtAt.current = -GROW_SECONDS
    const grown = isStill() ? 1 : smooth((cityTime.value - showsFrom(builtAt.current, TRACKS_EARLY + 0.3)) / 0.6)
    groupRef.current.visible = grown > 0
    groupRef.current.scale.y = Math.max(grown, 0.001)
  })
  return (
    <group ref={groupRef}>
      {halls.map(({ station, geometry }) => (
        <mesh
          key={station.stop.key}
          geometry={geometry}
          material={material}
          onPointerMove={(event: ThreeEvent<PointerEvent>) => {
            event.stopPropagation()
            onHoverRail(station)
          }}
          onPointerOut={() => onHoverRail(null)}
          // A click on a hall must not select a building behind it.
          onClick={(event: ThreeEvent<MouseEvent>) => event.stopPropagation()}
        />
      ))}
    </group>
  )
}

type TrainsProps = Pick<RailProps, 'layout' | 'filter' | 'tracks' | 'onHoverTrip' | 'onPickFile'>

function Trains({ layout, filter, tracks, onHoverTrip, onPickFile }: TrainsProps) {
  const { avenue, buildings } = layout
  const sizes = useMemo(() => trainSizes(avenue), [avenue])
  // Every train in the city: its line, and its number among the trains on that line.
  const trains = useMemo(
    () =>
      tracks.flatMap((track) => {
        const count = trainsOn(track, sizes.length)
        return Array.from({ length: count }, (_, number) => ({ track, number, count, seconds: trainSeconds(track.route.length, avenue) }))
      }),
    [tracks, sizes, avenue],
  )
  const meshRef = useRef<InstancedMesh>(null)
  const marksRef = useRef<InstancedMesh>(null)
  const cube = useMemo(() => new BoxGeometry(1, 1, 1), [])
  useEffect(() => () => cube.dispose(), [cube])

  useLayoutEffect(() => {
    const mesh = meshRef.current
    if (!mesh) return
    for (let i = 0; i < trains.length; i++) {
      for (let carriage = 0; carriage < CARRIAGES; carriage++) {
        mesh.setColorAt(i * BOXES_PER_TRAIN + carriage * 2, CARRIAGE)
        mesh.setColorAt(i * BOXES_PER_TRAIN + carriage * 2 + 1, WINDOWS)
      }
      mesh.setColorAt(i * BOXES_PER_TRAIN + CARRIAGES * 2, HEADLIGHT)
      mesh.setColorAt(i * BOXES_PER_TRAIN + CARRIAGES * 2 + 1, TAILLIGHT)
    }
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    // Trains move every frame, so say once where they can ever be instead of measuring again each time.
    mesh.boundingSphere = new Sphere(new Vector3(0, 0, 0), layout.size)
  }, [trains, layout.size])

  /** When the first train leaves. -Infinity: the trains have been running all along. */
  const began = useRef<number | null>(null)
  // Different tracks have to grow first, so the trains wait again.
  useLayoutEffect(() => {
    began.current = null
  }, [tracks])
  useFrame(() => {
    const mesh = meshRef.current
    const marks = marksRef.current
    if (!mesh || !marks) return
    const time = cityTime.value
    // With animation off every train is on its way already, and it stays so when animation is switched on again.
    if (isStill()) began.current = -Infinity
    else if (began.current === null) began.current = showsFrom(time, TRACKS_EARLY) + GROW_SECONDS
    const start = began.current

    trains.forEach(({ track, number, count, seconds }, i) => {
      const { route, trips } = track
      const { trip, since } = trainNow(time, start, number, count, trips.length, seconds, TRAIN_REST)
      const { carriage, gap, wide, tall, length } = sizes
      placeBeam(marks, i, buildings[trips[trip].from], buildings[trips[trip].to], filter, since, seconds, avenue)
      const base = i * BOXES_PER_TRAIN
      if (since < 0 || since > seconds) {
        for (let part = 0; part < BOXES_PER_TRAIN; part++) mesh.setMatrixAt(base + part, NOTHING)
        return
      }
      // Slow out of one station and into the next. It begins with its tail at the back of the one hall, and ends with its nose at the back of the other.
      const t = since / seconds
      const nose = length + (t * 0.55 + smooth(t) * 0.45) * (route.length - length)

      for (let car = 0; car < CARRIAGES; car++) {
        const middle = nose - car * (carriage + gap) - carriage / 2
        const first = base + car * 2
        // Each carriage reaches from one point of the track to another, so the train bends in the bends.
        const back = pointOnRoute(route, middle - carriage / 2, 0, BACK)
        const front = pointOnRoute(route, middle + carriage / 2, 0, FRONT)
        const span = Math.hypot(front.x - back.x, front.z - back.z) || 1
        const dx = (front.x - back.x) / span
        const dz = (front.z - back.z) / span
        const x = (front.x + back.x) / 2
        const z = (front.z + back.z) / 2
        const floor = track.y + tall * 0.12
        const place = (index: number, long: number, across: number, high: number, ahead: number, up: number) => {
          // prettier-ignore
          matrix.set(
            dx * long, 0,    -dz * across, x + dx * ahead,
            0,         high, 0,            up,
            dz * long, 0,    dx * across,  z + dz * ahead,
            0,         0,    0,            1,
          )
          mesh.setMatrixAt(index, matrix)
        }
        place(first, span, wide, tall, 0, floor + tall / 2)
        place(first + 1, span * 0.84, wide * 1.04, tall * 0.3, 0, floor + tall * 0.62)
        if (car === 0) place(base + CARRIAGES * 2, 0.08 * tall, wide * 0.8, tall * 0.25, span / 2, floor + tall * 0.25)
        if (car === CARRIAGES - 1) place(base + CARRIAGES * 2 + 1, 0.08 * tall, wide * 0.8, tall * 0.2, -span / 2, floor + tall * 0.25)
      }
    })
    mesh.instanceMatrix.needsUpdate = true
    marks.instanceMatrix.needsUpdate = true
  })

  const events = useMemo(() => {
    const tripAt = (event: ThreeEvent<MouseEvent>): Trip | undefined => {
      const train = event.instanceId === undefined ? undefined : trains[Math.floor(event.instanceId / BOXES_PER_TRAIN)]
      if (!train) return undefined
      const { track, number, count, seconds } = train
      return track.trips[trainNow(cityTime.value, began.current ?? -Infinity, number, count, track.trips.length, seconds, TRAIN_REST).trip]
    }
    return {
      onPointerMove: (event: ThreeEvent<PointerEvent>) => {
        event.stopPropagation()
        onHoverTrip(tripAt(event) ?? null)
      },
      onPointerOut: () => onHoverTrip(null),
      onClick: (event: ThreeEvent<MouseEvent>) => {
        event.stopPropagation()
        const trip = tripAt(event)
        if (trip && event.delta <= CLICK_SLOP) onPickFile(trip.from)
      },
    }
  }, [trains, onHoverTrip, onPickFile])

  return (
    <group key={trains.length}>
      <instancedMesh ref={meshRef} args={[cube, undefined, trains.length * BOXES_PER_TRAIN]} frustumCulled={false} {...events}>
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
      <instancedMesh ref={marksRef} args={[cube, undefined, trains.length]} frustumCulled={false} raycast={() => null}>
        <meshBasicMaterial color="#fff6dc" transparent opacity={0.75} depthWrite={false} toneMapped={false} fog={false} />
      </instancedMesh>
    </group>
  )
}
