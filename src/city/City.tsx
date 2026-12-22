import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from 'react'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  InstancedBufferAttribute,
  Object3D,
  MeshBasicMaterial,
  type InstancedMesh,
  type MeshStandardMaterial,
} from 'three'
import { cityHover, cityTime, isStill, requestShadowRefresh } from './cityClock.ts'
import { createBuildingMaterials, SUNK_HEIGHT } from './buildingMaterial.ts'
import { frameBars } from './frames.ts'
import { Marks } from './Marks.tsx'
import { placeRoads } from './streets.ts'
import { ON_THE_GROUND } from './view.ts'
import { isHidden, type CityFilter } from './filter.ts'
import { SLAB_THICKNESS, type Building, type CityLayout, type District, type Sector } from './layout.ts'
import { CLICK_SLOP, createBoxRaycast } from './picking.ts'

/** Something in the city the user can point at: a file (building) or a folder (district). */
export type CityPick = { kind: 'file' | 'dir'; index: number }

export type PickHandlers = {
  onHover: (pick: CityPick | null) => void
  onSelect: (pick: CityPick) => void
}

type CityProps = PickHandlers & {
  layout: CityLayout
  hovered: CityPick | null
  selected: CityPick | null
  /** When set, only matching buildings stay standing. The rest sink and go dark. */
  filter: CityFilter | null
}

/** Slab colors by folder depth, so nested districts read as raised platforms. */
// The lowest slab is the road surface, so it is the darkest.
const DISTRICT_COLORS = ['#0c0f16', '#171d29', '#1f2736', '#283143', '#313c51', '#3b475e', '#45526b']
const WHITE = new Color('#ffffff')
/** The thin border around a folder of tests, docs, styles and so on. One plain color for all: color only ever means the language. */
const FOLDER_BORDER = '#66748f'
/** The number the building shader uses for each shape. See buildingMaterial.ts. */
const SHAPE_NUMBER = { code: 0, docs: 1, generated: 2, test: 3, style: 4, util: 5, tool: 6, asset: 7, example: 9, config: 10 } as const
/** Landmarks and the dotted house of a .gitignore have a shape of their own (see RoofProps.tsx), so their box is not drawn. It still takes the clicks. */
const LANDMARK_SHAPE = 8

const scratchColor = new Color()
const tint = new Color()
/** How strongly a sector lightens the ground under it. */
const SECTOR_TINT = 0.13
const placeholder = new Object3D()

export const City = memo(function City({ layout, hovered, selected, filter, onHover, onSelect }: CityProps) {
  return (
    <group>
      <Districts
        districts={layout.districts}
        sectors={layout.sectors}
        hoveredIndex={hovered?.kind === 'dir' ? hovered.index : null}
        onHover={onHover}
        onSelect={onSelect}
      />
      <Roads layout={layout} />
      <Borders districts={layout.districts} sectors={layout.sectors} />
      <Buildings
        buildings={layout.buildings}
        citySize={layout.size}
        hoveredIndex={hovered?.kind === 'file' ? hovered.index : null}
        filter={filter}
        onHover={onHover}
        onSelect={onSelect}
      />
      <Marks layout={layout} selected={selected} filter={filter} />
    </group>
  )
})

/** Shared pointer wiring: turns mouse events on an instanced mesh into hover and select calls. */
function usePickEvents(kind: CityPick['kind'], { onHover, onSelect }: PickHandlers) {
  return {
    onPointerMove: (event: ThreeEvent<PointerEvent>) => {
      // Stop here so that whatever is behind this box does not also react.
      event.stopPropagation()
      if (event.instanceId !== undefined) onHover({ kind, index: event.instanceId })
    },
    onPointerOut: () => onHover(null),
    onClick: (event: ThreeEvent<MouseEvent>) => {
      event.stopPropagation()
      if (event.delta > CLICK_SLOP || event.instanceId === undefined) return
      onSelect({ kind, index: event.instanceId })
    },
  }
}

type DistrictsProps = PickHandlers & { districts: District[]; sectors: Sector[]; hoveredIndex: number | null }

/** The color of a folder's ground. The result is `scratchColor`: use it before the next call. */
function groundColor(district: District, sectors: Sector[]): Color {
  scratchColor.set(DISTRICT_COLORS[Math.min(district.level, DISTRICT_COLORS.length - 1)])
  // The ground inside a service or package is a little paler, the same for all of them.
  const sector = district.sector === null ? undefined : sectors[district.sector]
  return sector ? scratchColor.lerp(tint.set(sector.color), SECTOR_TINT) : scratchColor
}

/** All folder slabs, drawn in one batch. */
function Districts({ districts, sectors, hoveredIndex, onHover, onSelect }: DistrictsProps) {
  const meshRef = useRef<InstancedMesh>(null)
  const invalidate = useThree((state) => state.invalidate)
  const events = usePickEvents('dir', { onHover, onSelect })

  useLayoutEffect(() => {
    const mesh = meshRef.current
    if (!mesh) return
    const boxes = new Float32Array(districts.length * 6)

    districts.forEach((district, index) => {
      placeholder.position.set(district.x, district.y, district.z)
      placeholder.scale.set(district.width, SLAB_THICKNESS, district.depth)
      placeholder.updateMatrix()
      mesh.setMatrixAt(index, placeholder.matrix)
      boxes.set(
        [
          district.x - district.width / 2,
          district.y - SLAB_THICKNESS / 2,
          district.z - district.depth / 2,
          district.x + district.width / 2,
          district.y + SLAB_THICKNESS / 2,
          district.z + district.depth / 2,
        ],
        index * 6,
      )
    })

    mesh.instanceMatrix.needsUpdate = true
    mesh.raycast = createBoxRaycast(boxes)
    mesh.computeBoundingSphere()
  }, [districts])

  /** Gives a folder's ground its color. `glow` is how far it is lit up by the mouse, from 0 to 1. */
  const paint = useCallback(
    (mesh: InstancedMesh, index: number, glow: number) => {
      const district = districts[index]
      mesh.setColorAt(index, groundColor(district, sectors).lerp(WHITE, 0.12 * glow))
    },
    [districts, sectors],
  )
  useLayoutEffect(() => {
    const mesh = meshRef.current
    if (!mesh) return
    districts.forEach((_, index) => paint(mesh, index, 0))
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    invalidate()
  }, [districts, paint, invalidate])
  useHoverGlow(meshRef, districts.length, hoveredIndex, paint)

  return (
    <instancedMesh
      // Remount when the count changes, because instance buffers are fixed-size.
      key={districts.length}
      ref={meshRef}
      args={[undefined, undefined, districts.length]}
      receiveShadow
      {...events}
    >
      <boxGeometry args={[1, 1, 1]} />
      <meshStandardMaterial roughness={0.95} />
    </instancedMesh>
  )
}

/** The two triangles of each side of a road, as places in the list of its eight corners: four around the lot, then four outside. */
const ROAD_TRIANGLES = [0, 1, 2, 3].flatMap((side) => {
  const next = (side + 1) % 4
  return [side, next, side + 4, next, next + 4, side + 4]
})

/**
 * The roads inside folders (see placeRoads in streets.ts). They are a thin dark
 * layer over the ground. So they fit every ground color, and the ground under
 * them still lights up with its folder when the mouse is on it.
 */
function Roads({ layout }: { layout: CityLayout }) {
  const geometry = useMemo(() => {
    const roads = placeRoads(layout)
    const corners = new Float32Array(roads.length * 8 * 3)
    const triangles = new Uint32Array(roads.length * ROAD_TRIANGLES.length)
    roads.forEach(({ lot, outer, y }, road) => {
      ;[lot, outer].forEach(({ x0, z0, x1, z1 }, ring) =>
        corners.set([x0, y + 0.01, z0, x0, y + 0.01, z1, x1, y + 0.01, z1, x1, y + 0.01, z0], (road * 8 + ring * 4) * 3),
      )
      triangles.set(ROAD_TRIANGLES.map((corner) => road * 8 + corner), road * ROAD_TRIANGLES.length)
    })
    const made = new BufferGeometry()
    made.setAttribute('position', new BufferAttribute(corners, 3))
    made.setIndex(new BufferAttribute(triangles, 1))
    return made
  }, [layout])
  useEffect(() => () => geometry.dispose(), [geometry])
  return (
    // Clicks go through to the folder underneath.
    <mesh geometry={geometry} raycast={() => null}>
      <meshBasicMaterial color="#05070c" transparent opacity={0.45} depthWrite={false} side={DoubleSide} polygonOffset polygonOffsetUnits={ON_THE_GROUND / 2} />
    </mesh>
  )
}

/** `height` defaults to half the bar width. `stripe` is set for hazard fences only: how wide one stripe pair is. */
type Border = { district: District; color: string; bar: number; height?: number; stripe?: number }

/** Yellow and black warning stripes, worked out from where each point is on the ground. */
function createHazardMaterial(): MeshBasicMaterial {
  const material = new MeshBasicMaterial({ toneMapped: false })
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vHazardAt;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vHazardAt = (instanceMatrix * vec4(transformed, 1.0)).xyz;
        #else
          vHazardAt = transformed;
        #endif`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vHazardAt;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        // The instance color is not a color here: it carries how wide this fence's stripes are.
        float hazardSlant = (vHazardAt.x + vHazardAt.y + vHazardAt.z) / max(vColor.r, 0.01);
        // The edges are as soft as one pixel is wide, so thin stripes do not shimmer when the camera moves.
        // Far away the stripes are thinner than a pixel, so they fade into their average.
        float hazardPixel = max(fwidth(hazardSlant), 0.0001);
        float hazardEdge = 0.25 - abs(fract(hazardSlant - 0.25) - 0.5);
        float hazardStripe = mix(0.5, clamp(hazardEdge / hazardPixel + 0.5, 0.0, 1.0), 1.0 - smoothstep(0.25, 0.6, hazardPixel));
        // Kept just under full brightness, so the glow pass does not wash the stripes out.
        diffuseColor.rgb = mix(vec3(0.03), vec3(0.95, 0.68, 0.03), hazardStripe);`,
      )
  }
  material.customProgramCacheKey = () => 'city-hazard-3'
  return material
}

/**
 * The lines drawn on the ground around the parts of a repo:
 *
 *   - every sector (service or package) has a bright, pale border
 *   - every folder that is mostly tests is fenced with yellow and black
 *     warning stripes, because the city draws tests as a building site
 *   - folders that are mostly docs, styles, utilities or tooling have a thin
 *     border in one plain color. Their names and the shapes on them tell the kind.
 */
function Borders({ districts, sectors }: { districts: District[]; sectors: Sector[] }) {
  const { plain, striped } = useMemo(() => {
    const plain: Border[] = []
    const striped: Border[] = []
    const barFor = (district: District) => Math.min(Math.max(Math.max(district.width, district.depth) * 0.007, 0.2), 0.9)
    for (const sector of sectors) {
      const district = districts[sector.district]
      plain.push({ district, color: sector.color, bar: barFor(district) })
    }
    for (const district of districts) {
      if (!district.zone || !district.zoneEdge) continue
      if (district.zone === 'test') {
        // A fence, not a line: thin, and tall enough to be seen from across the city.
        const height = Math.min(Math.max(Math.max(district.width, district.depth) * 0.016, 0.5), 2.2)
        striped.push({ district, color: '#ffffff', bar: Math.max(height * 0.22, 0.14), height, stripe: height * 1.5 })
      }
      // A sector's own border wins over a zone's.
      else if (!district.isSector) plain.push({ district, color: FOLDER_BORDER, bar: barFor(district) * 0.6 })
    }
    return { plain, striped }
  }, [districts, sectors])

  const hazard = useMemo(() => createHazardMaterial(), [])
  useEffect(() => () => hazard.dispose(), [hazard])

  return (
    <>
      {plain.length > 0 && <BorderBatch borders={plain} />}
      {striped.length > 0 && <BorderBatch borders={striped} material={hazard} />}
    </>
  )
}

function BorderBatch({ borders, material }: { borders: Border[]; material?: MeshBasicMaterial }) {
  const meshRef = useRef<InstancedMesh>(null)
  useLayoutEffect(() => {
    const mesh = meshRef.current
    if (!mesh) return
    borders.forEach(({ district, color, bar, height = bar * 0.5, stripe }, border) => {
      const top = district.y + SLAB_THICKNESS / 2
      frameBars(district, bar).forEach(([x, z, width, depth], side) => {
        placeholder.position.set(district.x + x, top + height / 2, district.z + z)
        placeholder.scale.set(width, height, depth)
        placeholder.updateMatrix()
        mesh.setMatrixAt(border * 4 + side, placeholder.matrix)
        mesh.setColorAt(border * 4 + side, stripe ? scratchColor.setRGB(stripe, stripe, stripe) : scratchColor.set(color))
      })
    })
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [borders])

  return (
    <instancedMesh
      // Remount when the count changes, because instance buffers are fixed-size.
      key={borders.length}
      ref={meshRef}
      args={[undefined, material, borders.length * 4]}
      // Borders are for looking at. Clicks go through to the ground underneath.
      raycast={() => null}
    >
      <boxGeometry args={[1, 1, 1]} />
      {!material && <meshBasicMaterial toneMapped={false} />}
    </instancedMesh>
  )
}

/**
 * Lights up the box under the mouse, and lets it fade back when the mouse
 * leaves. Only boxes that are mid-fade are painted each frame.
 */
function useHoverGlow(meshRef: RefObject<InstancedMesh | null>, count: number, hoveredIndex: number | null, paint: (mesh: InstancedMesh, index: number, glow: number) => void): void {
  const invalidate = useThree((state) => state.invalidate)
  const glowing = useRef(new Map<number, number>())
  useEffect(() => {
    if (hoveredIndex !== null && !glowing.current.has(hoveredIndex)) glowing.current.set(hoveredIndex, 0)
    invalidate()
  }, [hoveredIndex, invalidate])
  useEffect(() => () => glowing.current.clear(), [paint])

  useFrame((_, delta) => {
    const mesh = meshRef.current
    if (!mesh || glowing.current.size === 0) return
    const step = isStill() ? 1 : 1 - Math.exp(-delta * 16)
    let fading = false
    let painted = false

    for (const [index, amount] of glowing.current) {
      const target = index === hoveredIndex ? 1 : 0
      if (index >= count || (amount === target && target === 0)) {
        glowing.current.delete(index)
        continue
      }
      if (amount === target) continue
      let next = amount + (target - amount) * step
      if (Math.abs(target - next) < 0.01) next = target
      else fading = true
      paint(mesh, index, next)
      painted = true
      if (next === 0) glowing.current.delete(index)
      else glowing.current.set(index, next)
    }
    if (painted && mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    if (fading) invalidate() // keep drawing until the fade is finished
  })
}

type BuildingsProps = PickHandlers & {
  buildings: Building[]
  citySize: number
  hoveredIndex: number | null
  filter: CityFilter | null
}

/**
 * All buildings are drawn with a single InstancedMesh: one box shape that the
 * graphics card repeats for every file. This stays fast with thousands of files.
 */
function Buildings({ buildings, citySize, hoveredIndex, filter, onHover, onSelect }: BuildingsProps) {
  const meshRef = useRef<InstancedMesh>(null)
  const invalidate = useThree((state) => state.invalidate)
  const events = usePickEvents('file', { onHover, onSelect })

  // Windows, roofs, the rise animation and the filter's "sink" live in these materials. See buildingMaterial.ts.
  const { material, depthMaterial } = useMemo(() => createBuildingMaterials(citySize), [citySize])
  // One pair of numbers per building: was it hidden by the filter before the last change, and is it now?
  const dimmed = useMemo(() => new InstancedBufferAttribute(new Float32Array(buildings.length * 2), 2), [buildings])
  // One number per building, saying what it is drawn as: tower, park, warehouse, building site and so on.
  const shapes = useMemo(
    () => new InstancedBufferAttribute(Float32Array.from(buildings, (building) => (building.landmark || building.dotted ? LANDMARK_SHAPE : SHAPE_NUMBER[building.kind])), 1),
    [buildings],
  )
  useEffect(
    () => () => {
      material.dispose()
      depthMaterial.dispose()
    },
    [material, depthMaterial],
  )

  useLayoutEffect(() => {
    const mesh = meshRef.current
    if (!mesh) return
    mesh.geometry.setAttribute('aDim', dimmed)
    mesh.geometry.setAttribute('aKind', shapes)
    buildings.forEach((building, index) => {
      placeholder.position.set(building.x, building.baseY + building.height / 2, building.z)
      placeholder.scale.set(building.width, building.height, building.depth)
      placeholder.updateMatrix()
      mesh.setMatrixAt(index, placeholder.matrix)
      mesh.setColorAt(index, scratchColor.set(building.language.color))
    })
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    // Needed so the camera does not wrongly hide the mesh when zoomed in.
    mesh.computeBoundingSphere()
    // The buildings have moved, so the stored shadows are out of date.
    requestShadowRefresh(0.7)
  }, [buildings, dimmed, shapes])

  // The legend's filter: buildings that do not match turn gray and sink.
  // The shader blends from the old state to the new one, so only the two
  // states and the time of the change are sent to the graphics card.
  useLayoutEffect(() => {
    const mesh = meshRef.current
    if (!mesh) return
    // Fetched from the mesh, which owns them, rather than changed through the values React holds.
    const attribute = mesh.geometry.getAttribute('aDim') as InstancedBufferAttribute
    const filterTime = (mesh.material as MeshStandardMaterial).userData.filterTime as { value: number }
    const states = attribute.array
    const boxes = new Float32Array(buildings.length * 6)
    let changed = false

    buildings.forEach((building, index) => {
      const hide = isHidden(building, filter) ? 1 : 0
      if (states[index * 2 + 1] !== hide) changed = true
      states[index * 2] = states[index * 2 + 1]
      states[index * 2 + 1] = hide
      // The mouse should hit buildings at the height they are drawn.
      const height = building.height * (hide ? SUNK_HEIGHT : 1)
      boxes.set(
        [
          building.x - building.width / 2,
          building.baseY,
          building.z - building.depth / 2,
          building.x + building.width / 2,
          building.baseY + height,
          building.z + building.depth / 2,
        ],
        index * 6,
      )
    })

    mesh.raycast = createBoxRaycast(boxes)
    attribute.needsUpdate = true
    if (changed) {
      // With animation off the clock is parked, so jump straight to the end state.
      filterTime.value = isStill() ? -1e6 : cityTime.value
      requestShadowRefresh(0.7)
    }
    invalidate()
  }, [buildings, dimmed, filter, invalidate])

  // The building under the mouse brightens.
  const paint = useCallback(
    (mesh: InstancedMesh, index: number, glow: number) => mesh.setColorAt(index, scratchColor.set(buildings[index].language.color).lerp(WHITE, 0.4 * glow)),
    [buildings],
  )
  useHoverGlow(meshRef, buildings.length, hoveredIndex, paint)
  useEffect(() => {
    cityHover.building = hoveredIndex ?? -1
  }, [hoveredIndex])

  return (
    <instancedMesh
      // Remount when the count changes, because instance buffers are fixed-size.
      key={buildings.length}
      ref={meshRef}
      args={[undefined, material, buildings.length]}
      customDepthMaterial={depthMaterial}
      castShadow
      receiveShadow
      {...events}
    >
      <boxGeometry args={[1, 1, 1]} />
    </instancedMesh>
  )
}
