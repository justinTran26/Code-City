import { memo, useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { CanvasTexture, LinearMipmapLinearFilter, SRGBColorSpace, Vector3, type Group, type PerspectiveCamera, type Sprite } from 'three'
import { cityTime, frameStep, isStill, RISE_SECONDS } from './cityClock.ts'
import { isHidden, type CityFilter } from './filter.ts'
import { LANDMARK_KINDS } from './landmarks.ts'
import type { Building, CityLayout } from './layout.ts'
import { stationsOf, type Track } from './rail.ts'

/**
 * A name sign over every landmark, showing the real file name: "README.md",
 * "package.json", "Dockerfile". The building says what sort of file it is.
 * The sign says exactly which one, so nobody has to guess. Train stations get
 * one too, with the name of their project.
 *
 * Each sign is a small picture that always faces the camera, like the name
 * over a character in a game. It is drawn once onto a 2D canvas, which needs
 * no font files and no downloads.
 *
 * From far away the signs would pile up on top of each other, so they take
 * turns: the files nearest the top of the repo are placed first, and a sign
 * that would cover one already placed waits until the camera comes closer.
 */

const CANVAS_HEIGHT = 64
const FONT = `700 38px system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif`
const PADDING = 18 // canvas pixels left and right of the name
/** A sign is never drawn smaller than this on screen, so it can always be read. */
const MIN_PX = 23
/** Nor bigger than this. */
const MAX_PX = 32
/** In a big repo only the landmarks at the top of the repo keep that promise. The rest hide when too small to read. */
const ALWAYS_READABLE_UP_TO = 40
const HIDE_BELOW_PX = 20
const MOST_SIGNS = 400

type Sign = {
  key: string
  /** The building the sign names. Null for a train station. */
  building: Building | null
  position: [number, number, number] // the middle of its bottom edge
  texture: CanvasTexture
  aspect: number // width divided by height
  height: number // in city units, when seen close up
  always: boolean
}

function drawSign(text: string): { texture: CanvasTexture; aspect: number } | null {
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('2d')
  if (!context) return null
  context.font = FONT
  const width = Math.ceil(context.measureText(text).width) + PADDING * 2
  canvas.width = width
  canvas.height = CANVAS_HEIGHT
  // Setting the size clears the canvas and its settings, so the font is set again.
  context.font = FONT
  context.fillStyle = 'rgba(9, 13, 22, 0.94)'
  context.strokeStyle = 'rgba(223, 231, 247, 0.9)'
  context.lineWidth = 3
  context.beginPath()
  context.roundRect(2, 2, width - 4, CANVAS_HEIGHT - 4, 14)
  context.fill()
  context.stroke()
  context.fillStyle = '#ffffff'
  context.textBaseline = 'middle'
  context.fillText(text, PADDING, CANVAS_HEIGHT / 2 + 2)

  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  // The picture is much larger than the sign on the screen. Smaller copies of it keep the letters clean.
  texture.minFilter = LinearMipmapLinearFilter
  return { texture, aspect: width / CANVAS_HEIGHT }
}

function buildSigns(buildings: Building[]): Sign[] {
  const landmarks = buildings.filter((building) => building.landmark)
  // Nearest the top of the repo first, so those are the ones kept in a huge repo.
  // Within one folder the README and the manifest come first: they are the ones people look for.
  const depth = (building: Building) => building.path.split('/').length
  const order = (building: Building) => LANDMARK_KINDS.indexOf(building.landmark!)
  landmarks.sort((a, b) => depth(a) - depth(b) || order(a) - order(b))
  const signs: Sign[] = []
  for (const building of landmarks.slice(0, MOST_SIGNS)) {
    const drawn = drawSign(building.name)
    if (!drawn) continue
    const height = Math.min(Math.max(building.width * 0.2, 0.45), 1.6)
    signs.push({
      key: building.path,
      building,
      ...drawn,
      height,
      // Just above the roof.
      position: [building.x, building.baseY + building.height + height * 0.35, building.z],
      always: landmarks.length <= ALWAYS_READABLE_UP_TO || building.dir === '',
    })
  }
  return signs
}

/** One sign over each train station: "web station". */
function buildStationSigns(tracks: readonly Track[], avenue: number): Sign[] {
  const signs: Sign[] = []
  for (const { stop, roof } of stationsOf(tracks, avenue)) {
    const drawn = drawSign(`${stop.name} station`)
    if (drawn) signs.push({ key: `station ${stop.key}`, building: null, ...drawn, height: 1, position: [stop.x, roof + 0.4, stop.z], always: true })
  }
  return signs
}

const signPosition = new Vector3()
/** Screen rectangles of the signs placed so far this frame: left, top, right, bottom, in pixels. */
const placed: number[] = []
const SIGN_GAP_PX = 3
/** A sign that is not there yet needs this much more room, so that two signs side by side never take turns. */
const ROOM_TO_APPEAR_PX = 8

export const LandmarkSigns = memo(function LandmarkSigns({ layout, filter, tracks }: { layout: CityLayout; filter: CityFilter | null; tracks: readonly Track[] }) {
  const landmarkSigns = useMemo(() => buildSigns(layout.buildings), [layout.buildings])
  const stationSigns = useMemo(() => buildStationSigns(tracks, layout.avenue), [tracks, layout.avenue])
  // Stations first: there are only a few, and they say which projects a train line joins.
  const signs = useMemo(() => [...stationSigns, ...landmarkSigns], [stationSigns, landmarkSigns])
  const groupRef = useRef<Group>(null)

  // Textures live on the graphics card, so free them when the city changes.
  useEffect(() => () => landmarkSigns.forEach((sign) => sign.texture.dispose()), [landmarkSigns])
  useEffect(() => () => stationSigns.forEach((sign) => sign.texture.dispose()), [stationSigns])

  useFrame(({ camera, size }, delta) => {
    const group = groupRef.current
    if (!group) return
    const fov = ((camera as PerspectiveCamera).fov * Math.PI) / 180
    const pixelsPerUnitAtOne = size.height / (2 * Math.tan(fov / 2))
    // Signs appear once the buildings have risen.
    const shown = isStill() ? 1 : Math.min(Math.max((cityTime.value - RISE_SECONDS) / 0.5, 0), 1)

    // Signs fade in and out. With animation off they are there at once.
    const step = isStill() ? 1 : 1 - Math.exp(-frameStep(delta) * 9)

    placed.length = 0
    // Signs are in order of importance, so the first to claim a spot on screen keeps it.
    for (let i = 0; i < signs.length; i++) {
      const sign = signs[i]
      const sprite = group.children[i] as Sprite
      const { building } = sign
      const distance = camera.position.distanceTo(signPosition.copy(sprite.position))
      const onScreen = (sign.height / distance) * pixelsPerUnitAtOne // its height in pixels at its natural size
      // Far away, a sign is drawn bigger than life so its name can still be read.
      // And close up it stops growing, so a sign never covers the building it names.
      const pixels = Math.min(sign.always ? Math.max(onScreen, MIN_PX) : onScreen, MAX_PX)
      const height = (pixels * distance) / pixelsPerUnitAtOne
      sprite.scale.set(height * sign.aspect, height, 1)
      // A landmark the spotlight has sunk loses its sign, so the ones that are lit stand out.
      let visible = shown > 0 && !(building && isHidden(building, filter)) && pixels >= HIDE_BELOW_PX
      if (visible) {
        // Where the sign lands on screen. It hangs from the middle of its bottom edge.
        signPosition.project(camera)
        const x = (signPosition.x * 0.5 + 0.5) * size.width
        const bottom = (0.5 - signPosition.y * 0.5) * size.height
        const gap = SIGN_GAP_PX + (sprite.visible ? 0 : ROOM_TO_APPEAR_PX)
        const left = x - (pixels * sign.aspect) / 2 - gap
        const right = x + (pixels * sign.aspect) / 2 + gap
        const top = bottom - pixels - gap
        if (signPosition.z > 1) visible = false // behind the camera
        for (let k = 0; visible && k < placed.length; k += 4) {
          if (left < placed[k + 2] && right > placed[k] && top < placed[k + 3] && bottom > placed[k + 1]) visible = false
        }
        if (visible) placed.push(left, top, right, bottom)
      }
      const target = visible ? shown : 0
      const opacity = sprite.material.opacity + (target - sprite.material.opacity) * step
      sprite.material.opacity = Math.abs(target - opacity) < 0.02 ? target : opacity
      sprite.visible = sprite.material.opacity > 0
    }
  })

  return (
    <group ref={groupRef}>
      {signs.map((sign) => (
        <sprite
          key={sign.key}
          // Anchored by the middle of its bottom edge.
          center={[0.5, 0]}
          position={sign.position}
          // Signs are pictures, not things in the city, so clicks pass through to the building.
          raycast={() => null}
          // Drawn last and over everything, like a name tag in a game: a tower in front never cuts a name in half.
          renderOrder={20}
        >
          <spriteMaterial map={sign.texture} transparent opacity={0} depthTest={false} depthWrite={false} toneMapped={false} fog={false} />
        </sprite>
      ))}
    </group>
  )
})
