import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { useFrame, type RootState, type ThreeEvent } from '@react-three/fiber'
import { AdditiveBlending, BoxGeometry, Color, Matrix4, PlaneGeometry, PerspectiveCamera, Sphere, Vector3, type InstancedMesh } from 'three'
import type { Trip } from '../imports/graph.ts'
import { cityTime, frameStep, isStill, showsFrom } from './cityClock.ts'
import type { CityFilter } from './filter.ts'
import { createRandom, type Fleet } from './fleet.ts'
import { createGlowTexture } from './glowTexture.ts'
import type { CityLayout } from './layout.ts'
import { CLICK_SLOP } from './picking.ts'
import { ON_THE_GROUND } from './view.ts'
import { Rail } from './Rail.tsx'
import type { RailLine, RailPlan, Station } from './rail.ts'
import { BEAM_SECONDS, placeBeam, roofOf } from './tripMarks.ts'
import { useLeaving } from '../useLeaving.ts'
import { TripWay } from './TripWay.tsx'
import { BEND, createRouter, FACING_REACH, facingOnRoute, pointOnRoute, roundRoute, type RoadNetwork, type Route } from './routes.ts'

/**
 * The traffic. Every vehicle is making one trip, and every trip is one file
 * importing another: it leaves from the file that imports and arrives at the
 * file it imports.
 *
 *   car    an import inside one project
 *   bus    an import of one of the most imported files in the repo
 *   train  an import from one project (sector) into another (see Rail.tsx)
 *
 * A beam of light on a roof marks where each trip starts and ends, and
 * pointing at a vehicle draws its whole way.
 *
 * With no import data there is no traffic at all: empty streets, never cars
 * that mean nothing. Selecting a file leaves only that file's trips, and draws
 * each one as an arc between the two rooftops.
 */

export type TrafficProps = {
  layout: CityLayout
  filter: CityFilter | null
  /** The trip under the mouse. Its whole way is drawn. */
  hoveredTrip: Trip | null
  onHoverTrip: (trip: Trip | null) => void
  /** The train line under the mouse. */
  onHoverRail: (about: RailLine | Station | null) => void
  /** A vehicle was clicked: select the file it set out from. */
  onPickFile: (building: number) => void
}

// Pale and unlit, so a vehicle stands out on a dark road. Never a language color: color only ever means the language.
const CAR_BODY = new Color('#aeb9d2')
const BUS_BODY = new Color('#eef1f8')
const BUS_WINDOWS = new Color('#ffd58a')
const HEADLIGHT = new Color('#fff1d0')
const TAILLIGHT = new Color('#ff3b30')
/** Each road vehicle is four boxes: body, headlight, taillight, and a bus's strip of lit windows. */
const BOXES_PER_VEHICLE = 4
/** Seconds a vehicle takes to grow into view when it sets out, and to shrink away when it arrives. */
const APPEAR_SECONDS = 0.6
/** Seconds the shortest trip takes. */
const SHORTEST_TRIP = 3
/** The most time one frame may spend on finding ways for vehicles, in milliseconds. */
const PLANNING_MS = 3
/** The clock never runs this far in one frame, unless animation was switched off or on. */
const CLOCK_JUMP_SECONDS = 1
/** A car is never drawn shorter than this many pixels, so the traffic can still be seen from the far side of the city... */
const SMALLEST_ON_SCREEN = 7
/** ...but it never grows more than this many times its own size, or it would no longer fit the streets. */
const MOST_ENLARGED = 3

const matrix = new Matrix4()
const NOTHING = new Matrix4().makeScale(0, 0, 0)

function smooth(value: number): number {
  const t = Math.min(Math.max(value, 0), 1)
  return t * t * (3 - 2 * t)
}

/** 0 at the very start and end of a trip, 1 in between. Always 1 with animation off, where nothing is ever mid-change. */
function presence(sinceStart: number, duration: number): number {
  if (isStill()) return 1
  return smooth(Math.min(sinceStart, duration - sinceStart) / APPEAR_SECONDS)
}

/** How many city units one pixel covers, one unit away from the camera. */
function unitsPerPixel({ camera, size }: RootState): number {
  return camera instanceof PerspectiveCamera ? (2 * Math.tan((camera.fov * Math.PI) / 360)) / Math.max(size.height, 1) : 0
}

type Props = TrafficProps & {
  network: RoadNetwork
  fleet: Fleet | null
  rail: RailPlan | null
}

/** How much of the traffic is still there: 1 is all of it, 0 is none. Read every frame, so it is a ref and not state. */
export type Leaving = RefObject<number>
const STAYS: Leaving = { current: 1 }
/** Seconds the old traffic takes to go when other traffic is asked for. */
const LEAVE_SECONDS = 0.3

/** The same tracks with the same trains on them? Two files can have the same number of imports on one line, so the imports themselves count. */
function sameRail(a: RailPlan | null, b: RailPlan | null): boolean {
  const name = (plan: RailPlan | null) => plan?.tracks.map(({ key, slot, trips }) => `${key} ${slot} ${trips.length}`).join()
  if (name(a) !== name(b)) return false
  return !a || a.tracks.every(({ trips }, index) => {
    const others = new Set(b!.tracks[index].trips)
    return trips.every((trip) => others.has(trip))
  })
}

export function Traffic({ layout, network, fleet, rail, filter, hoveredTrip, onHoverTrip, onHoverRail, onPickFile }: Props) {
  // When other traffic is asked for (a file was selected, say), what is on the
  // streets shrinks away first. Only then does the new traffic come in.
  const [shown, setShown] = useState({ fleet, rail, turn: 0 })
  const now = shown.fleet ? shown : { fleet, rail, turn: shown.turn }
  const railStays = sameRail(now.rail, rail)
  const changing = shown.fleet !== fleet || !railStays
  useEffect(() => {
    if (!changing) return
    const swap = () => setShown((old) => ({ fleet, rail: railStays ? (old.rail ?? rail) : rail, turn: old.fleet ? old.turn + 1 : old.turn }))
    const timer = window.setTimeout(swap, isStill() ? 0 : LEAVE_SECONDS * 1000 + 40)
    return () => window.clearTimeout(timer)
  }, [changing, railStays, fleet, rail])

  const waysBefore = useLeaving(hoveredTrip, isStill() ? 0 : undefined)
  const leaving = useRef(1)
  useLayoutEffect(() => {
    leaving.current = 1
  }, [shown.turn])
  useFrame((_, delta) => {
    const step = frameStep(delta) / LEAVE_SECONDS
    if (!changing) leaving.current = Math.min(1, leaving.current + step) // back again: the change was undone before it was over
    else if (shown.fleet && !isStill()) leaving.current = Math.max(0, leaving.current - step)
  })

  // The pointer cannot leave something that has just been removed, so clear the tooltip by hand.
  useEffect(
    () => () => {
      onHoverTrip(null)
      onHoverRail(null)
    },
    [now.fleet, onHoverTrip, onHoverRail],
  )

  if (!now.fleet) return null
  // Bigger cities have wider roads, so vehicles are bigger and faster to match.
  const scale = Math.min(Math.max(layout.avenue / 5, 0.75), 1.6)
  const events = { onHoverTrip, onPickFile }
  return (
    <>
      {now.fleet.roadVehicles > 0 && <RoadFleet key={`road-${now.fleet.roadVehicles}`} layout={layout} filter={filter} network={network} trips={now.fleet.road} count={now.fleet.roadVehicles} scale={scale} leaving={leaving} {...events} />}
      {now.rail && <Rail layout={layout} filter={filter} tracks={now.rail.tracks} leaving={railStays ? STAYS : leaving} onHoverRail={onHoverRail} {...events} />}
      {now.fleet.focus.length > 0 && <RouteArcs layout={layout} filter={filter} trips={now.fleet.focus} scale={scale} leaving={leaving} />}
      {[...waysBefore, ...(hoveredTrip ? [hoveredTrip] : [])].map((trip) => (
        <TripWay key={`${trip.from} ${trip.to}`} layout={layout} filter={filter} network={network} tracks={now.rail?.tracks ?? []} trip={trip} scale={scale} leaving={trip !== hoveredTrip} />
      ))}
    </>
  )
}

/**
 * Hands trips out to a fixed number of vehicles. Each vehicle makes one trip,
 * rests a moment, then takes the next trip nobody has made yet, going round
 * the whole list for as long as the city is open.
 */
type Schedule = {
  trip: Int32Array // which trip each vehicle is on
  startedAt: Float64Array
  duration: Float32Array // seconds the trip takes
  rest: Float32Array // seconds it waits out of sight before the next one
  next: number // the next trip to hand out
}

function createSchedule(count: number): Schedule {
  return {
    trip: new Int32Array(count).fill(-1),
    startedAt: new Float64Array(count),
    duration: new Float32Array(count),
    rest: new Float32Array(count),
    next: 0,
  }
}

type FleetEvents = Pick<TrafficProps, 'onHoverTrip' | 'onPickFile'>

/** Mouse handlers for a fleet drawn as one InstancedMesh, `boxes` boxes per vehicle. */
function useTripEvents(boxes: number, fleet: RefObject<{ trips: Trip[]; schedule: Schedule } | null>, { onHoverTrip, onPickFile }: FleetEvents) {
  return useMemo(() => {
    const tripAt = (event: ThreeEvent<MouseEvent>): Trip | undefined => {
      const state = fleet.current
      if (!state || event.instanceId === undefined) return undefined
      return state.trips[state.schedule.trip[Math.floor(event.instanceId / boxes)]]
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
  }, [boxes, fleet, onHoverTrip, onPickFile])
}

type RoadState = {
  network: RoadNetwork
  trips: Trip[]
  schedule: Schedule
  routes: (Route | null)[] // the path each vehicle is following
  segment: Int32Array // how far along its path each vehicle has got, to save searching for it
  route: ReturnType<typeof createRouter>
  random: () => number
  builtAt: number // when this fleet was complete, so it can grow into view
  planned: number // how many vehicles have been given their first trip
  seenAt: number // the clock at the last frame
}

function createRoadState(network: RoadNetwork, trips: Trip[], count: number, time: number): RoadState {
  return {
    network,
    trips,
    schedule: createSchedule(count),
    routes: new Array<Route | null>(count).fill(null),
    segment: new Int32Array(count),
    route: createRouter(network),
    random: createRandom(count * 7919 + trips.length),
    builtAt: time,
    planned: 0,
    seenAt: time,
  }
}

type RoadFleetProps = FleetEvents & {
  layout: CityLayout
  filter: CityFilter | null
  network: RoadNetwork
  trips: Trip[]
  count: number
  scale: number
  leaving: Leaving
}

function RoadFleet({ layout, filter, network, trips, count, scale, leaving, onHoverTrip, onPickFile }: RoadFleetProps) {
  const meshRef = useRef<InstancedMesh>(null)
  const beamsRef = useRef<InstancedMesh>(null)
  const marksRef = useRef<InstancedMesh>(null)
  const geometry = useMemo(() => new BoxGeometry(1, 1, 1), [])
  const beamGeometry = useMemo(() => new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), [])
  const glow = useMemo(() => createGlowTexture(), [])
  useEffect(
    () => () => {
      geometry.dispose()
      beamGeometry.dispose()
      glow.dispose()
    },
    [geometry, beamGeometry, glow],
  )

  // What each vehicle is doing. Kept in a ref, outside React's state, because it changes every frame.
  const fleet = useRef<RoadState | null>(null)
  const events = useTripEvents(BOXES_PER_VEHICLE, fleet, { onHoverTrip, onPickFile })

  useLayoutEffect(() => {
    const mesh = meshRef.current
    if (!mesh) return
    // Vehicles move every frame, so say once where they can ever be instead of measuring again each time.
    mesh.boundingSphere = new Sphere(new Vector3(0, 0, 0), layout.size)
  }, [layout])

  const speed = 7 * scale // city units a second

  useFrame((state) => {
    const eye = state.camera.position
    const pixel = unitsPerPixel(state)
    const mesh = meshRef.current
    const beams = beamsRef.current
    const marks = marksRef.current
    if (!mesh || !beams || !marks) return
    const time = cityTime.value
    // A different set of trips, or different streets: every vehicle starts again.
    if (!fleet.current || fleet.current.trips !== trips || fleet.current.network !== network) fleet.current = createRoadState(network, trips, count, time)
    const road = fleet.current
    // The clock jumps when animation is switched off or on. Then they all start afresh too.
    if (Math.abs(time - road.seenAt) > CLOCK_JUMP_SECONDS) road.planned = 0
    road.seenAt = time
    const { schedule, routes, segment, route, random } = road
    let repaint = false

    /** Puts vehicle `i` on the next trip that can be driven. `partWay` starts it somewhere along the trip, so the streets are never empty. */
    const setOut = (i: number, partWay: boolean) => {
      routes[i] = null
      // A trip with no way through is skipped. Trying a few is plenty: nearly every trip has one.
      for (let attempt = 0; attempt < 4 && !routes[i]; attempt++) {
        const index = schedule.next++ % trips.length
        const trip = trips[index]
        schedule.trip[i] = index
        const found = route(layout.buildings[trip.from], layout.buildings[trip.to])
        routes[i] = found && roundRoute(found, BEND * scale)
      }
      const found = routes[i]
      // A trip next door still takes long enough to be seen.
      schedule.duration[i] = found ? Math.max(found.length / speed, SHORTEST_TRIP) : 0
      schedule.rest[i] = BEAM_SECONDS + random() * 2
      schedule.startedAt[i] = partWay ? time - random() * schedule.duration[i] : time
      segment[i] = 0

      const bus = found !== null && trips[schedule.trip[i]].vehicle === 'bus'
      mesh.setColorAt(i * BOXES_PER_VEHICLE, bus ? BUS_BODY : CAR_BODY)
      mesh.setColorAt(i * BOXES_PER_VEHICLE + 1, HEADLIGHT)
      mesh.setColorAt(i * BOXES_PER_VEHICLE + 2, TAILLIGHT)
      mesh.setColorAt(i * BOXES_PER_VEHICLE + 3, BUS_WINDOWS)
      repaint = true
    }

    // Finding the way for every vehicle at once would hold up the picture. So a few are done each
    // frame, and the fleet appears when it is complete. Out of sight, or at rest, there is no need to wait.
    if (road.planned < count) {
      const started = performance.now()
      const hurry = isStill() || time === 0
      do setOut(road.planned++, true)
      while (road.planned < count && (hurry || performance.now() - started < PLANNING_MS))
      road.builtAt = time
    }
    const arrive = isStill() ? 1 : smooth((time - showsFrom(road.builtAt)) / APPEAR_SECONDS) * smooth(leaving.current)

    for (let i = 0; i < count; i++) {
      const base = i * BOXES_PER_VEHICLE
      const hide = () => {
        for (let box = 0; box < BOXES_PER_VEHICLE; box++) mesh.setMatrixAt(base + box, NOTHING)
        beams.setMatrixAt(i, NOTHING)
      }
      // Still without a first trip.
      if (i >= road.planned) {
        hide()
        marks.setMatrixAt(i, NOTHING)
        continue
      }
      if (time - schedule.startedAt[i] > schedule.duration[i] + schedule.rest[i]) setOut(i, false)
      const since = time - schedule.startedAt[i]

      const path = arrive > 0 ? routes[i] : null
      const trip = trips[schedule.trip[i]]
      placeBeam(marks, i, layout.buildings[trip.from], layout.buildings[trip.to], filter, path ? since : -1, schedule.duration[i], layout.avenue)
      if (!path || since > schedule.duration[i]) {
        hide()
        continue
      }

      // It pulls away and slows down gently.
      const t = since / schedule.duration[i]
      const distance = (t * 0.65 + smooth(t) * 0.35) * path.length
      const here = pointOnRoute(path, distance, segment[i], HERE)
      segment[i] = here.segment

      const bus = trips[schedule.trip[i]].vehicle === 'bus'
      // Seen from far away, a vehicle is drawn larger, so it stays more than a speck.
      const away = Math.hypot(eye.x - here.x, eye.y - here.y, eye.z - here.z)
      const enlarged = Math.min(Math.max((away * pixel * SMALLEST_ON_SCREEN) / (1.15 * 1.15 * scale), 1), MOST_ENLARGED)
      const size = scale * 1.15 * enlarged * arrive * presence(since, schedule.duration[i])
      const length = (bus ? 2.3 : 1.15) * size
      const width = (bus ? 0.54 : 0.46) * size
      const height = (bus ? 0.58 : 0.3) * size
      const light = 0.1 * size // how thick the light boxes are

      // Which way it faces: along the piece of road right under it.
      const { dx, dz } = facingOnRoute(path, distance, here.segment, FACING_REACH * scale)
      const { x, z } = here
      const y = here.y + height / 2

      // A box that is `along` long in the direction of travel, centered `forward` of the vehicle's middle.
      const place = (target: InstancedMesh, index: number, along: number, across: number, tall: number, forward: number, up: number) => {
        // prettier-ignore
        matrix.set(
          dx * along, 0,    -dz * across, x + dx * forward,
          0,          tall, 0,            up,
          dz * along, 0,    dx * across,  z + dz * forward,
          0,          0,    0,            1,
        )
        target.setMatrixAt(index, matrix)
      }
      place(mesh, base, length, width, height, 0, y)
      // The lights and the windows are a little wider than the body. With the same width, their sides would flash through each other.
      const wider = width * 1.04
      place(mesh, base + 1, light, wider, height * 0.55, length / 2, here.y + height * 0.35)
      place(mesh, base + 2, light, wider, height * 0.55, -length / 2, here.y + height * 0.35)
      if (bus) place(mesh, base + 3, length * 0.86, wider, height * 0.26, 0, here.y + height * 0.68)
      else mesh.setMatrixAt(base + 3, NOTHING)
      // The pool of light the headlights throw on the road ahead.
      place(beams, i, 1.15 * size * 3.2, width * 4.6, 1, length / 2 + 1.15 * size * 1.2, here.y + 0.03)
    }
    mesh.instanceMatrix.needsUpdate = true
    beams.instanceMatrix.needsUpdate = true
    marks.instanceMatrix.needsUpdate = true
    if (repaint && mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  })

  return (
    <>
      <instancedMesh ref={meshRef} args={[geometry, undefined, count * BOXES_PER_VEHICLE]} frustumCulled={false} {...events}>
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
      <instancedMesh ref={beamsRef} args={[beamGeometry, undefined, count]} frustumCulled={false} raycast={() => null}>
        <meshBasicMaterial
          map={glow}
          color="#ffe2b0"
          transparent
          opacity={0.48}
          blending={AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
          polygonOffset
          polygonOffsetUnits={ON_THE_GROUND}
        />
      </instancedMesh>
      <instancedMesh ref={marksRef} args={[geometry, undefined, count]} frustumCulled={false} raycast={() => null}>
        <meshBasicMaterial color="#fff6dc" transparent opacity={0.75} depthWrite={false} toneMapped={false} fog={false} />
      </instancedMesh>
    </>
  )
}

const HERE = { x: 0, y: 0, z: 0, segment: 0 }

const UP = new Vector3(0, 1, 0)

/** Pieces each arc is drawn with. More makes a smoother curve. */
const ARC_PIECES = 22
/** Lights running along each arc, showing which way the import goes. */
const ARC_BEADS = 3

const from = new Vector3()
const to = new Vector3()
const middle = new Vector3()

/**
 * The selected file's imports, each drawn as an arc from the roof of the file
 * that imports to the roof of the file it imports. Small lights run along the
 * arc in that direction. Drawn over everything, so no tower hides a connection.
 */
function RouteArcs({ layout, filter, trips, scale, leaving }: { layout: CityLayout; filter: CityFilter | null; trips: Trip[]; scale: number; leaving: Leaving }) {
  const linesRef = useRef<InstancedMesh>(null)
  const beadsRef = useRef<InstancedMesh>(null)
  const geometry = useMemo(() => new BoxGeometry(1, 1, 1), [])
  useEffect(() => () => geometry.dispose(), [geometry])
  const builtAt = useRef<number | null>(null)
  useLayoutEffect(() => {
    builtAt.current = null
  }, [trips])

  /** The point `t` of the way along the arc of trip `index` (0 to 1). */
  const arcPoint = useMemo(() => {
    const ends = trips.map((trip) => {
      const a = layout.buildings[trip.from]
      const b = layout.buildings[trip.to]
      const span = Math.hypot(b.x - a.x, b.z - a.z)
      return { a, b, roofA: roofOf(a, filter), roofB: roofOf(b, filter), rise: Math.min(Math.max(span * 0.3, 2.5), 45) }
    })
    return (index: number, t: number, into: Vector3) => {
      const { a, b, roofA, roofB, rise } = ends[index]
      return into.set(a.x + (b.x - a.x) * t, roofA + (roofB - roofA) * t + rise * 4 * t * (1 - t), a.z + (b.z - a.z) * t)
    }
  }, [layout, filter, trips])

  useFrame(() => {
    const lines = linesRef.current
    const beads = beadsRef.current
    if (!lines || !beads) return
    const time = cityTime.value
    // The clock also jumps back, when animation is switched on again.
    if (builtAt.current === null || time < builtAt.current) builtAt.current = time
    // Each arc grows out from the importing file when it first appears.
    const grown = isStill() ? 1 : smooth((time - showsFrom(builtAt.current)) / 0.7)
    const thick = 0.07 * scale * (isStill() ? 1 : smooth(leaving.current))

    for (let index = 0; index < trips.length; index++) {
      for (let piece = 0; piece < ARC_PIECES; piece++) {
        arcPoint(index, (piece / ARC_PIECES) * grown, from)
        arcPoint(index, ((piece + 1) / ARC_PIECES) * grown, to)
        middle.addVectors(from, to).multiplyScalar(0.5)
        // A thin box stretched from one point to the next.
        matrix.lookAt(from, to, UP)
        matrix.scale(SCALE.set(thick, thick, from.distanceTo(to)))
        matrix.setPosition(middle)
        lines.setMatrixAt(index * ARC_PIECES + piece, matrix)
      }
      for (let bead = 0; bead < ARC_BEADS; bead++) {
        // Always moving from the file that imports toward the file it imports.
        const t = isStill() ? (bead + 0.5) / ARC_BEADS : (time * 0.28 + bead / ARC_BEADS + index * 0.137) % 1
        arcPoint(index, t * grown, from)
        const size = thick * 3.2 * smooth(Math.min(t, 1 - t) / 0.08)
        beads.setMatrixAt(index * ARC_BEADS + bead, matrix.makeScale(size, size, size).setPosition(from))
      }
    }
    lines.instanceMatrix.needsUpdate = true
    beads.instanceMatrix.needsUpdate = true
  })

  return (
    <group key={trips.length}>
      <instancedMesh ref={linesRef} args={[geometry, undefined, trips.length * ARC_PIECES]} frustumCulled={false} raycast={() => null} renderOrder={20}>
        <meshBasicMaterial color="#ffe9c2" transparent opacity={0.42} depthTest={false} depthWrite={false} toneMapped={false} fog={false} />
      </instancedMesh>
      <instancedMesh ref={beadsRef} args={[geometry, undefined, trips.length * ARC_BEADS]} frustumCulled={false} raycast={() => null} renderOrder={21}>
        <meshBasicMaterial color="#ffffff" transparent depthTest={false} depthWrite={false} toneMapped={false} fog={false} />
      </instancedMesh>
    </group>
  )
}

const SCALE = new Vector3()
