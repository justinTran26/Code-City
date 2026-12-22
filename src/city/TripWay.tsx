import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { DoubleSide, Mesh, type Group, type MeshBasicMaterial } from 'three'
import type { Trip } from '../imports/graph.ts'
import type { CityFilter } from './filter.ts'
import type { Building, CityLayout } from './layout.ts'
import type { Track } from './rail.ts'
import { ribbon } from './ribbon.ts'
import { BEND, createRouter, roundRoute, type RoadNetwork, type Route } from './routes.ts'
import { roofOf } from './tripMarks.ts'
import { usePresence } from './usePresence.ts'

/**
 * The whole way of one trip, drawn while the mouse is over its vehicle: a line
 * along its streets or its track, with a beam of light on the roof of the file
 * it left from and an arrow on the roof of the file it is going to. Drawn over
 * everything, so no tower hides a part of it.
 */

type TripWayProps = {
  layout: CityLayout
  filter: CityFilter | null
  network: RoadNetwork
  tracks: readonly Track[]
  trip: Trip
  scale: number
  leaving: boolean
}

/** The way of a vehicle, begun and ended at the two buildings themselves. */
function fromDoorToDoor(route: Route, from: Building, to: Building): Route {
  const { points } = route
  const last = points.length - 3
  return {
    ...route,
    points: Float32Array.from([from.x, points[1], from.z, ...points, to.x, points[last + 1], to.z]),
  }
}

/** The way of a train, from the middle of one station to the middle of the other. Its track goes on to the back of each hall. */
function betweenStations(track: Track | undefined): Route | null {
  if (!track) return null
  const { from, to, aside, y, route } = track
  const points = route.points.slice()
  points.set([from.x, y, from.z + aside], 0)
  points.set([to.x, y, to.z + aside], points.length - 3)
  return { ...route, points }
}

export function TripWay({ layout, filter, network, tracks, trip, scale, leaving }: TripWayProps) {
  const from = layout.buildings[trip.from]
  const to = layout.buildings[trip.to]
  const router = useMemo(() => createRouter(network), [network])
  const line = useMemo(() => {
    const street = trip.vehicle === 'train' ? null : router(from, to)
    // The same bends as the vehicle itself takes.
    const route = street ? roundRoute(street, BEND * scale) : betweenStations(tracks.find((track) => track.trips.includes(trip)))
    if (!route) return null
    const width = 0.65 * scale
    return ribbon(fromDoorToDoor(route, from, to), [{ aside: 0, bottom: 0.1, top: 0.1, width, color: '#ffffff', side: '#ffffff' }])
  }, [router, tracks, trip, from, to, scale])
  useEffect(() => () => line?.dispose(), [line])

  const groupRef = useRef<Group>(null)
  const presence = usePresence(leaving)
  useFrame((_, delta) => {
    const shown = presence(delta)
    groupRef.current?.traverse((each) => {
      if (each instanceof Mesh) (each.material as MeshBasicMaterial).opacity = shown * 0.88
    })
  })

  const tall = 4 + layout.avenue * 3
  const wide = 0.2 + layout.avenue * 0.06
  const tip = tall * 0.3
  return (
    <group ref={groupRef} renderOrder={18}>
      {line && (
        <mesh geometry={line} raycast={() => null} renderOrder={18}>
          <meshBasicMaterial color="#fff3cf" side={DoubleSide} transparent opacity={0} depthTest={false} depthWrite={false} toneMapped={false} fog={false} />
        </mesh>
      )}
      {/* A plain beam at the start, and a big arrow pointing down at the end. */}
      <mesh position={[from.x, roofOf(from, filter) + tall / 2, from.z]} raycast={() => null} renderOrder={19}>
        <boxGeometry args={[wide, tall, wide]} />
        <WayMaterial />
      </mesh>
      <group position={[to.x, roofOf(to, filter), to.z]}>
        <mesh position={[0, tip / 2, 0]} rotation={[Math.PI, 0, 0]} raycast={() => null} renderOrder={19}>
          <coneGeometry args={[tip * 0.45, tip, 4]} />
          <WayMaterial />
        </mesh>
        <mesh position={[0, (tip + tall) / 2, 0]} raycast={() => null} renderOrder={19}>
          <boxGeometry args={[wide, tall - tip, wide]} />
          <WayMaterial />
        </mesh>
      </group>
    </group>
  )
}

/** Pale light, seen through everything. */
function WayMaterial() {
  return <meshBasicMaterial color="#fff3cf" transparent opacity={0} depthTest={false} depthWrite={false} toneMapped={false} fog={false} />
}
