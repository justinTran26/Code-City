import { memo, useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import {
  CanvasTexture,
  LinearMipmapLinearFilter,
  PlaneGeometry,
  SRGBColorSpace,
  Vector3,
  type Group,
  type Mesh,
  type MeshBasicMaterial,
  type PerspectiveCamera,
} from 'three'
import { isStill } from './cityClock.ts'
import { LABEL_GAP, SLAB_THICKNESS, type District, type Sector } from './layout.ts'
import { ON_THE_GROUND } from './view.ts'
import { SECTOR_KINDS } from './sectors.ts'

/**
 * Folder names painted on the ground along the front edge of each district,
 * like area names on a street map. A sector (a service or package) gets a
 * bigger name in its own color, followed by what it is: "api  SERVICE".
 *
 * Each name is drawn once onto a small 2D canvas, which becomes the picture
 * (texture) on a flat rectangle. That needs no font files and no downloads.
 * Names that would be too small to read at the current zoom fade out.
 */

const MAX_LABELS = 300 // only the biggest folders get a name
const CANVAS_HEIGHT = 56
const FONT = `600 42px system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif`
const TAG_FONT = `700 22px system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif`
const TAG_GAP = 16 // canvas pixels between a sector's name and its tag
const TEXT_PADDING = 6 // canvas pixels left and right of the text
const SIDE_MARGIN = 0.7 // world units between the district edge and its name
const MIN_READABLE_PX = 8 // hide names shorter than this on screen

const PLANE = new PlaneGeometry(1, 1)

type Label = {
  key: string
  texture: CanvasTexture
  position: [number, number, number]
  width: number
  height: number
  opacity: number
  color: string
}

let measureContext: CanvasRenderingContext2D | null = null

/** Shortens text with "…" until it is at most `maxWidth` canvas pixels wide. Null if almost nothing fits. */
function fitText(text: string, maxWidth: number): { text: string; width: number } | null {
  measureContext ??= document.createElement('canvas').getContext('2d')
  if (!measureContext) return null
  measureContext.font = FONT

  let width = measureContext.measureText(text).width
  if (width <= maxWidth) return { text, width }
  for (let keep = text.length - 1; keep >= 3; keep--) {
    const shortened = `${text.slice(0, keep)}…`
    width = measureContext.measureText(shortened).width
    if (width <= maxWidth) return { text: shortened, width }
  }
  return null
}

/** The width of a sector's tag ("PACKAGE") in canvas pixels, including the gap before it. */
function tagWidth(tag: string): number {
  measureContext ??= document.createElement('canvas').getContext('2d')
  if (!measureContext) return 0
  measureContext.font = TAG_FONT
  return TAG_GAP + measureContext.measureText(tag).width
}

function drawTexture(text: string, textWidth: number, tag = ''): CanvasTexture | null {
  const canvas = document.createElement('canvas')
  canvas.width = Math.ceil(textWidth + (tag ? tagWidth(tag) : 0)) + TEXT_PADDING * 2
  canvas.height = CANVAS_HEIGHT
  const context = canvas.getContext('2d')
  if (!context) return null
  context.font = FONT
  context.fillStyle = '#ffffff'
  context.textBaseline = 'middle'
  context.fillText(text, TEXT_PADDING, CANVAS_HEIGHT / 2 + 2)
  if (tag) {
    context.font = TAG_FONT
    context.globalAlpha = 0.72
    context.fillText(tag, TEXT_PADDING + textWidth + TAG_GAP, CANVAS_HEIGHT / 2 + 8)
  }

  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.minFilter = LinearMipmapLinearFilter
  // Keeps text sharp when the ground is seen at a shallow angle.
  texture.anisotropy = 8
  return texture
}

function buildLabels(districts: District[], sectors: Sector[]): Label[] {
  const candidates = districts
    .filter((district) => district.labelHeight > 0)
    // Sectors first, so every one of them is named however many folders there are.
    .sort((a, b) => Number(b.isSector) - Number(a.isSector) || b.fileCount - a.fileCount)
    .slice(0, MAX_LABELS)

  const labels: Label[] = []
  for (const district of candidates) {
    const height = district.labelHeight
    const roomWidth = district.width - SIDE_MARGIN * 2
    const pixelsPerUnit = CANVAS_HEIGHT / height
    const roomPixels = roomWidth * pixelsPerUnit - TEXT_PADDING * 2
    const sector = district.isSector && district.sector !== null ? sectors[district.sector] : undefined
    // A sector is named after its own folder, not the whole merged chain ("vite", not "packages/vite").
    const fitted = fitText(sector ? sector.name : district.name, roomPixels)
    if (!fitted) continue
    // The tag is left off when there is no room for it.
    let tag = sector ? SECTOR_KINDS[sector.kind].one.toUpperCase() : ''
    if (tag && fitted.width + tagWidth(tag) > roomPixels) tag = ''
    const texture = drawTexture(fitted.text, fitted.width, tag)
    if (!texture) continue

    const width = (fitted.width + (tag ? tagWidth(tag) : 0) + TEXT_PADDING * 2) / pixelsPerUnit
    const stripDepth = height + LABEL_GAP * 2
    labels.push({
      key: district.path,
      texture,
      width,
      height,
      position: [
        district.x - district.width / 2 + SIDE_MARGIN + width / 2,
        district.y + SLAB_THICKNESS / 2 + 0.03,
        district.z + district.depth / 2 - stripDepth / 2,
      ],
      opacity: sector ? 1 : district.level === 1 ? 0.92 : 0.7,
      color: sector ? sector.color : '#dbe6ff',
    })
  }
  return labels
}

const labelPosition = new Vector3()

export const DistrictLabels = memo(function DistrictLabels({ districts, sectors }: { districts: District[]; sectors: Sector[] }) {
  const labels = useMemo(() => buildLabels(districts, sectors), [districts, sectors])
  const groupRef = useRef<Group>(null)

  // Textures live on the graphics card, so free them when the city changes.
  useEffect(() => () => labels.forEach((label) => label.texture.dispose()), [labels])

  // Before each drawn frame, fade out names that would be too small to read
  // and fade them back in when the camera comes closer. No popping.
  useFrame(({ camera, size, invalidate }, delta) => {
    const group = groupRef.current
    if (!group) return
    const fov = ((camera as PerspectiveCamera).fov * Math.PI) / 180
    const pixelsPerUnitAtOne = size.height / (2 * Math.tan(fov / 2))
    // With animation switched off, jump straight to the final state.
    const step = isStill() ? 1 : 1 - Math.exp(-delta * 7)
    let fading = false

    for (let i = 0; i < labels.length; i++) {
      const label = labels[i]
      const mesh = group.children[i] as Mesh
      const material = mesh.material as MeshBasicMaterial
      const distance = camera.position.distanceTo(labelPosition.fromArray(label.position))
      const readable = (label.height / distance) * pixelsPerUnitAtOne >= MIN_READABLE_PX
      const target = readable ? label.opacity : 0

      let opacity = material.opacity + (target - material.opacity) * step
      if (Math.abs(target - opacity) < 0.01) opacity = target
      else fading = true
      material.opacity = opacity
      mesh.visible = opacity > 0
    }
    if (fading) invalidate() // keep drawing until every fade has finished
  })

  return (
    <group ref={groupRef}>
      {labels.map((label) => (
        <mesh
          key={label.key}
          geometry={PLANE}
          position={label.position}
          // Lay the rectangle flat on the ground, readable from the front (+z) side.
          rotation={[-Math.PI / 2, 0, 0]}
          scale={[label.width, label.height, 1]}
        >
          <meshBasicMaterial
            map={label.texture}
            color={label.color}
            transparent
            // Starts invisible. The frame loop above fades it in.
            opacity={0}
            depthWrite={false}
            toneMapped={false}
            // Nudge the text toward the camera so it never flickers against the slab under it.
            polygonOffset
            polygonOffsetUnits={ON_THE_GROUND}
          />
        </mesh>
      ))}
    </group>
  )
})
