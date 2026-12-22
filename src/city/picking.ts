import type { ThreeEvent } from '@react-three/fiber'
import { Vector3, type InstancedMesh, type Intersection, type Raycaster } from 'three'
import type { PickHandlers } from './City.tsx'

/** A click that moved more than this many pixels was a camera drag, not a click. */
export const CLICK_SLOP = 4

/**
 * For things that stand on a building and are drawn apart from it, such as King
 * Kong and the big signs: the mouse on one of them is the mouse on its file.
 */
export function pickBuilding({ onHover, onSelect }: PickHandlers, buildingOf: (instance: number | undefined) => number | undefined) {
  return {
    onPointerMove: (event: ThreeEvent<PointerEvent>) => {
      event.stopPropagation()
      const index = buildingOf(event.instanceId)
      if (index !== undefined) onHover({ kind: 'file', index })
    },
    onPointerOut: () => onHover(null),
    onClick: (event: ThreeEvent<MouseEvent>) => {
      event.stopPropagation()
      const index = buildingOf(event.instanceId)
      if (index !== undefined && event.delta <= CLICK_SLOP) onSelect({ kind: 'file', index })
    },
  }
}

/**
 * Fast "what is under the mouse?" test for thousands of boxes.
 *
 * Three.js normally answers this by testing every triangle of every box. Our
 * buildings and districts are all upright boxes, so a much cheaper test works:
 * for each box, find where the mouse ray enters and leaves it (the "slab
 * method") and keep the nearest hit. This stays quick with 20,000 buildings.
 *
 * `boxes` holds six numbers per box: min x, y, z then max x, y, z.
 * The mesh must sit at the world origin with no rotation or scale.
 */
export function createBoxRaycast(boxes: Float32Array): InstancedMesh['raycast'] {
  const count = boxes.length / 6

  return function raycast(this: InstancedMesh, raycaster: Raycaster, intersects: Intersection[]) {
    const { origin, direction } = raycaster.ray
    const invX = 1 / direction.x
    const invY = 1 / direction.y
    const invZ = 1 / direction.z

    let nearest = -1
    let nearestDistance = raycaster.far

    for (let i = 0, o = 0; i < count; i++, o += 6) {
      let enter = (boxes[o] - origin.x) * invX
      let leave = (boxes[o + 3] - origin.x) * invX
      if (enter > leave) [enter, leave] = [leave, enter]

      let a = (boxes[o + 1] - origin.y) * invY
      let b = (boxes[o + 4] - origin.y) * invY
      if (a > b) [a, b] = [b, a]
      if (a > enter) enter = a
      if (b < leave) leave = b
      if (enter > leave) continue

      a = (boxes[o + 2] - origin.z) * invZ
      b = (boxes[o + 5] - origin.z) * invZ
      if (a > b) [a, b] = [b, a]
      if (a > enter) enter = a
      if (b < leave) leave = b
      if (enter > leave) continue

      // `enter` below the near limit means the box is behind the camera or around it.
      if (enter < raycaster.near || enter >= nearestDistance) continue
      nearest = i
      nearestDistance = enter
    }

    if (nearest === -1) return
    intersects.push({
      distance: nearestDistance,
      point: raycaster.ray.at(nearestDistance, new Vector3()),
      object: this,
      instanceId: nearest,
    })
  }
}
