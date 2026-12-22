import { memo, useEffect, useMemo, useRef } from 'react'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import { Mesh, type Group, type Intersection, type Raycaster } from 'three'
import type { PickHandlers } from './City.tsx'
import { buildHill, buildLetters, createHillMaterial, createLetterMaterial, planHillSign } from './hillSign.ts'
import type { CityLayout } from './layout.ts'
import { CLICK_SLOP } from './picking.ts'

/** The whole repo is the first folder of every city. */
const WHOLE_REPO = { kind: 'dir', index: 0 } as const

/**
 * The name of the repo on a hill behind the city (see hillSign.ts). A click on
 * it shows the data of the whole repo.
 *
 * It is scenery, so it never stands in the way: when the camera goes behind it,
 * it sinks into the ground, and it comes up again when the camera is back.
 */
export const HillSign = memo(function HillSign({ layout, onHover, onSelect }: PickHandlers & { layout: CityLayout }) {
  const sign = useMemo(() => planHillSign(layout.districts[0].name, layout), [layout])
  const parts = useMemo(
    () =>
      sign && {
        hill: buildHill(sign),
        letters: buildLetters(sign),
        ground: createHillMaterial(sign, layout.size),
        white: createLetterMaterial(sign),
      },
    [sign, layout],
  )
  useEffect(() => () => Object.values(parts ?? {}).forEach((part) => part.dispose()), [parts])
  const groupRef = useRef<Group>(null)

  useFrame(({ camera }) => {
    const group = groupRef.current
    if (!group || !sign) return
    // From just in front of the hill to a little further into the city.
    const front = sign.z + sign.hill.halfDepth
    const t = Math.min(Math.max((camera.position.z - front) / (layout.size * 0.08), 0), 1)
    const up = t * t * (3 - 2 * t)
    group.visible = up > 0
    group.position.y = -(1 - up) * (sign.hill.height + sign.letterHeight) * 1.05
  })

  if (!sign || !parts) return null
  const events = {
    raycast: raycastWhenUp,
    onPointerMove: (event: ThreeEvent<PointerEvent>) => {
      event.stopPropagation()
      onHover(WHOLE_REPO)
    },
    onPointerOut: () => onHover(null),
    onClick: (event: ThreeEvent<MouseEvent>) => {
      event.stopPropagation()
      if (event.delta <= CLICK_SLOP) onSelect(WHOLE_REPO)
    },
  }
  return (
    <group ref={groupRef} position={[0, 0, sign.z]}>
      <mesh geometry={parts.hill} material={parts.ground} receiveShadow raycast={() => null} />
      <mesh geometry={parts.letters} material={parts.white} castShadow {...events} />
    </group>
  )
})

/** The mouse cannot point at the sign while it is in the ground. */
function raycastWhenUp(this: Mesh, raycaster: Raycaster, intersects: Intersection[]) {
  if (this.parent?.visible) Mesh.prototype.raycast.call(this, raycaster, intersects)
}
