import { memo, useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import type { Group } from 'three'
import { SUNK_HEIGHT } from './buildingMaterial.ts'
import { cityTime, isStill, RISE_SECONDS } from './cityClock.ts'
import type { PickHandlers } from './City.tsx'
import { isHidden, type CityFilter } from './filter.ts'
import { createKongPose, kongPose, kongTower, planClimb, type KongClimb } from './kong.ts'
import { createKongFigure, showPose } from './kongFigure.ts'
import { buildKong } from './kongShape.ts'
import type { Building, CityLayout } from './layout.ts'
import { pickBuilding } from './picking.ts'
import { createCharacterMaterial } from './propShapes.ts'

type KongProps = PickHandlers & { layout: CityLayout; filter: CityFilter | null }

/**
 * King Kong on the highest building, if its file is too long. See kong.ts for
 * when, and for how he moves, and kongShape.ts for what he looks like.
 */
export const Kong = memo(function Kong({ layout, filter, ...pick }: KongProps) {
  const found = useMemo(() => {
    const tower = kongTower(layout)
    return tower && { tower, climb: planClimb(tower, layout.buildings) }
  }, [layout])
  return found && <Climber {...found} {...pick} hidden={isHidden(found.tower, filter)} />
})

function Climber({ tower, climb, hidden, onHover, onSelect }: { tower: Building; climb: KongClimb; hidden: boolean } & PickHandlers) {
  const invalidate = useThree((state) => state.invalidate)
  const figure = useMemo(() => createKongFigure(buildKong(), createCharacterMaterial()), [])
  useEffect(
    () => () => {
      figure.geometry.dispose()
      figure.skeleton.dispose()
      const { material } = figure
      if (!Array.isArray(material)) material.dispose()
    },
    [figure],
  )
  const pose = useMemo(() => createKongPose(), [])
  const all = useRef<Group>(null)
  const touch = useRef<Group>(null)

  // When the spotlight sinks the tower, he goes down with it and shrinks away, like everything on a roof.
  const sinking = useRef({ before: hidden, now: hidden, changedAt: -1e6 })
  useLayoutEffect(() => {
    const state = sinking.current
    if (state.now !== hidden) sinking.current = { before: state.now, now: hidden, changedAt: isStill() ? -1e6 : cityTime.value }
    invalidate()
  }, [hidden, invalidate])

  const { size } = climb
  useFrame(() => {
    const group = all.current
    if (!group) return
    const time = cityTime.value
    const { before, now, changedAt } = sinking.current
    const t = Math.min(Math.max((time - changedAt) / 0.5, 0), 1)
    const gone = Number(before) + (Number(now) - Number(before)) * t * t * (3 - 2 * t)
    const up = isStill() ? 1 : Math.min(Math.max((time - RISE_SECONDS) / 0.6, 0), 1)
    const shown = up * up * (3 - 2 * up) * (1 - gone)
    group.visible = shown > 0.001
    // Also when he is not there: the mouse finds things that cannot be seen, and must not find a box in the empty air.
    group.scale.setScalar(Math.max(size * shown, 1e-4))
    if (!group.visible) return

    // His pose is worked out from the middle of the front edge of the roof, with the tower in front of him.
    showPose(figure, kongPose(isStill() ? null : time - RISE_SECONDS, climb, pose))
    group.position.set(tower.x, tower.baseY + tower.height * (1 + (SUNK_HEIGHT - 1) * gone), tower.z + tower.depth / 2)
    touch.current?.position.copy(pose.places[0])
  })

  return (
    <group ref={all} rotation-y={Math.PI} visible={false}>
      <primitive object={figure} />
      {/* The mouse looks for this box around his body. It is easier to hit than his arms and legs while they move. */}
      <group ref={touch}>
        <mesh visible={false} position={[0, 0.2, 0]} {...pickBuilding({ onHover, onSelect }, () => tower.index)}>
          <boxGeometry args={[0.75, 1.3, 0.5]} />
        </mesh>
      </group>
    </group>
  )
}
