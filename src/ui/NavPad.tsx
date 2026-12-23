import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type PointerEvent, type RefObject } from 'react'
import type { CameraApi } from '../city/CameraRig.tsx'
import { cameraView, watchCameraView } from '../city/cameraView.ts'
import type { CityPick } from '../city/City.tsx'
import { SECTOR_COLOR, type CityLayout, type District } from '../city/layout.ts'
import { districtAt, EDGE_MARGIN } from '../city/navigation.ts'

/**
 * The navigation panel in the bottom right corner:
 *
 *   - a minimap: the whole city from above, with every section named (the
 *     services and packages, and the other top-level folders) and the patch of
 *     ground that is on screen outlined. Click or drag on it to go somewhere
 *     else. The button in its corner enlarges it, so the small sections get their names too.
 *   - one line saying which folder the camera is over.
 *   - buttons to zoom, turn, show the whole city, look straight down, and,
 *     after a jump, go back to the previous view. "?" lists the mouse and
 *     keyboard controls.
 *
 * The map of the city is drawn once per repo onto a hidden canvas. On every
 * camera move only that picture and the outline are redrawn, so it stays cheap.
 */

// The minimap's size on the page, normally and enlarged. Keep in step with index.css.
const MAP_PX = 212
const BIG_MAP_PX = 440
/** Folders narrower than this on the map are too small to aim at: a click goes to the folder around them. */
const SMALLEST_PLACE_PX = 9
/** How far a press on the map may wander and still count as a click. */
const DRAG_SLOP_PX = 4
/** The map shows a little more than the city, to match how far the camera may wander. */
const MAP_SPAN = 1 + EDGE_MARGIN * 2
/** A name that is too long for its section is written smaller, but never smaller than this. */
const SMALLEST_NAME_PX = 11
const TURN_STEP = Math.PI / 4
const ZOOM_STEP = 0.6

type NavPadProps = {
  layout: CityLayout
  repoName: string
  selected: CityPick | null
  camera: RefObject<CameraApi | null>
  /** Select this folder and fly to it: what a click on the map does. */
  onGoTo: (pick: CityPick) => void
  /** Whether the list of controls is open. */
  help: boolean
  onHelp: (open: boolean) => void
}

/** A name to write on the map, and the block it belongs to. `inner` marks a folder inside a section: smaller print. */
type Section = { name: string; district: District; isSector: boolean; inner?: boolean }

/** How many levels of folders below the top get a name on the map, where there is room. */
const DEEPEST_NAMED_LEVEL = 4

/**
 * The parts of the city worth naming on the map: every service, app and
 * package, plus the top-level folders that hold none of those (docs, scripts,
 * playground...). Biggest first, so that they get first pick of the room.
 */
function sectionsOf(layout: CityLayout): Section[] {
  const sections: Section[] = layout.sectors.map((sector) => ({
    name: sector.name,
    district: layout.districts[sector.district],
    isSector: true,
  }))
  const named = new Set(sections.map((section) => section.district))
  // A folder that only holds sectors ("packages") is not a place of its own: its sectors are.
  const holdsSector = (district: District) => layout.sectors.some((sector) => sector.path.startsWith(`${district.path}/`))
  for (const district of layout.districts) {
    if (district.level !== 1 || named.has(district)) continue
    if (!holdsSector(district)) sections.push({ name: district.name, district, isSector: false })
  }
  const area = (section: Section) => section.district.width * section.district.depth
  sections.sort((a, b) => area(b) - area(a))

  // Then the folders inside them, biggest first, for whatever room is left. On the small map
  // few of these fit. The enlarged map is where they show.
  const inner: Section[] = []
  for (const district of layout.districts) {
    if (district.level < 1 || district.level > DEEPEST_NAMED_LEVEL || named.has(district) || holdsSector(district)) continue
    if (sections.some((section) => section.district === district)) continue
    inner.push({ name: district.name, district, isSector: false, inner: true })
  }
  inner.sort((a, b) => area(b) - area(a))
  return [...sections, ...inner]
}

/** A name written on the map: where it is, in picture pixels, and the section a click on it goes to. */
type Plate = { box: [left: number, top: number, right: number, bottom: number]; district: District }

/** The picture of the city from above, with its sections named. Drawn at `pixels` square, `ratio` picture pixels to one on the page. */
function drawCity(layout: CityLayout, pixels: number, ratio: number): { picture: HTMLCanvasElement; plates: Plate[] } {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = pixels
  const plates: Plate[] = []
  const context = canvas.getContext('2d')
  if (!context) return { picture: canvas, plates }
  const scale = pixels / (layout.size * MAP_SPAN)
  const at = (value: number) => (value + (layout.size * MAP_SPAN) / 2) * scale

  for (const district of layout.districts) {
    if (district.level > 1) continue
    context.fillStyle = district.level === 0 ? '#101828' : '#1d2940'
    context.fillRect(at(district.x - district.width / 2), at(district.z - district.depth / 2), district.width * scale, district.depth * scale)
  }
  // Every file is a dot in its language's color, so the map looks like the city does. Not too bright, or the names get lost among them.
  context.globalAlpha = 0.5
  for (const building of layout.buildings) {
    context.fillStyle = building.language.color
    const width = Math.max(building.width * scale, 1)
    const depth = Math.max(building.depth * scale, 1)
    context.fillRect(at(building.x) - width / 2, at(building.z) - depth / 2, width, depth)
  }
  context.globalAlpha = 1

  // An outline round every section: bright for services and packages, faint for plain folders.
  const sections = sectionsOf(layout)
  for (const { district, isSector, inner } of sections) {
    if (inner) continue
    context.strokeStyle = isSector ? SECTOR_COLOR : 'rgba(223, 231, 247, 0.35)'
    context.lineWidth = (isSector ? 1.25 : 1) * ratio
    context.strokeRect(at(district.x - district.width / 2), at(district.z - district.depth / 2), district.width * scale, district.depth * scale)
  }

  // Its name on a dark plate in the middle of each section, wherever a readable one fits.
  context.textBaseline = 'middle'
  context.textAlign = 'center'
  const cut = new Set<string>()
  for (const { name, district, inner } of sections) {
    let fontPx = (inner ? 11.5 : 13) * ratio
    const padX = (inner ? 3 : 4) * ratio
    const plateHeight = fontPx + (inner ? 3 : 5) * ratio
    const setFont = () => (context.font = `${inner ? 600 : 700} ${fontPx}px system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif`)
    setFont()
    // A folder's name must sit well inside it, or the map turns into a wall of labels.
    const room = district.width * scale - (inner ? 8 : 2) * ratio
    if (inner && district.depth * scale < plateHeight * 2) continue
    if (district.depth * scale < plateHeight) continue
    // A whole name in slightly smaller letters says more than half a name in large ones.
    while (fontPx > SMALLEST_NAME_PX * ratio && context.measureText(name).width + padX * 2 > room) {
      fontPx -= 0.5 * ratio
      setFont()
    }
    // If it still does not fit, shorten it with "…". Fewer than three letters is not worth writing.
    let text = name
    while (text.length > 3 && context.measureText(text).width + padX * 2 > room) text = `${text.slice(0, text.endsWith('…') ? -2 : -1)}…`
    const width = context.measureText(text).width + padX * 2
    if (width > room || (text !== name && text.length < 4)) continue
    // Twenty folders cut down to "temp…" say nothing: a folder inside a section gets its whole name or none.
    if (inner && text !== name) continue
    // Nor do five packages that are all called "react…". Only the biggest one keeps that name.
    if (text !== name && cut.has(text)) continue

    const x = at(district.x)
    const y = at(district.z)
    const box: Plate['box'] = [x - width / 2, y - plateHeight / 2, x + width / 2, y + plateHeight / 2]
    if (plates.some(({ box: other }) => box[0] < other[2] && box[2] > other[0] && box[1] < other[3] && box[3] > other[1])) continue
    plates.push({ box, district })
    if (text !== name) cut.add(text)

    context.fillStyle = inner ? 'rgba(8, 12, 22, 0.82)' : 'rgba(8, 12, 22, 0.92)'
    context.beginPath()
    context.roundRect(box[0], box[1], width, plateHeight, 3 * ratio)
    context.fill()
    context.fillStyle = inner ? '#d5dff2' : '#ffffff'
    context.fillText(text, x, y + 0.5 * ratio)
  }
  return { picture: canvas, plates }
}

/** "packages/vite/src/node/server" is too long for one line, so keep the end: "…/node/server". */
function shortPath(district: District | null, repoName: string): string {
  if (!district || district.level === 0) return repoName
  const parts = district.path.split('/')
  return parts.length <= 3 ? district.path : `…/${parts.slice(-2).join('/')}`
}

export function NavPad({ layout, repoName, selected, camera, onGoTo, help, onHelp }: NavPadProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  // The enlarged map trades screen room for a map where the small sections can be named too.
  const [big, setBig] = useState(false)
  const ratio = Math.min(window.devicePixelRatio || 1, 2)
  const pixels = Math.round((big ? BIG_MAP_PX : MAP_PX) * ratio)
  const { picture: cityPicture, plates } = useMemo(() => drawCity(layout, pixels, ratio), [layout, pixels, ratio])
  // The folder under the middle of the screen, and the one under the mouse while it is over the map.
  const [over, setOver] = useState<District | null>(null)
  const [pointed, setPointed] = useState<District | null>(null)
  /** A press on the map: where it began, and whether it has turned into a drag. */
  const press = useRef<{ x: number; y: number; dragged: boolean } | null>(null)

  const history = useSyncExternalStore(watchCameraView, () => cameraView.history)
  const topDown = useSyncExternalStore(watchCameraView, () => cameraView.topDown)

  const marked = selected?.kind === 'file' ? layout.buildings[selected.index] : selected ? layout.districts[selected.index] : undefined

  // Redraw the map whenever the camera moves or the selection changes: at most once a frame.
  useEffect(() => {
    let frame = 0
    const scale = pixels / (layout.size * MAP_SPAN)
    const at = (value: number) => (value + (layout.size * MAP_SPAN) / 2) * scale

    function draw() {
      frame = 0
      const context = canvasRef.current?.getContext('2d')
      if (!context) return
      context.clearRect(0, 0, pixels, pixels)
      context.drawImage(cityPicture, 0, 0)

      // The patch of ground on screen.
      const { corners } = cameraView
      context.beginPath()
      for (let corner = 0; corner < 4; corner++) {
        const x = at(corners[corner * 2])
        const y = at(corners[corner * 2 + 1])
        if (corner === 0) context.moveTo(x, y)
        else context.lineTo(x, y)
      }
      context.closePath()
      context.fillStyle = 'rgba(255, 255, 255, 0.14)'
      context.fill()
      context.strokeStyle = '#ffffff'
      context.lineWidth = pixels / 110
      context.lineJoin = 'round'
      context.stroke()

      // What is selected, as a yellow ring.
      if (marked) {
        context.beginPath()
        context.arc(at(marked.x), at(marked.z), pixels / 34, 0, Math.PI * 2)
        context.strokeStyle = '#ffe066'
        context.lineWidth = pixels / 70
        context.stroke()
      }

      // The point being looked at.
      context.beginPath()
      context.arc(at(cameraView.targetX), at(cameraView.targetZ), pixels / 52, 0, Math.PI * 2)
      context.fillStyle = '#ffffff'
      context.fill()

      // Name the folder in the middle of the view: the smallest one that still fills a good part of the screen.
      // Before the first frame there is no distance yet, and the answer is the whole repo.
      const district = districtAt(layout.districts, cameraView.targetX, cameraView.targetZ, cameraView.distance * 0.5 || Infinity)
      setOver((current) => (current === district ? current : district))
    }
    const schedule = () => {
      frame ||= requestAnimationFrame(draw)
    }
    schedule()
    const stop = watchCameraView(schedule)
    return () => {
      stop()
      cancelAnimationFrame(frame)
    }
  }, [cityPicture, layout, pixels, marked])

  /** The point in the city under the mouse. */
  function cityPoint(event: PointerEvent<HTMLCanvasElement>): { x: number; z: number } {
    const box = event.currentTarget.getBoundingClientRect()
    const span = layout.size * MAP_SPAN
    return {
      x: ((event.clientX - box.left) / box.width - 0.5) * span,
      z: ((event.clientY - box.top) / box.height - 0.5) * span,
    }
  }

  /**
   * The place a click here goes to: the section whose name is under the mouse,
   * or else the smallest folder there that is big enough to make out on the map.
   */
  function placeAt(event: PointerEvent<HTMLCanvasElement>): District | null {
    const box = event.currentTarget.getBoundingClientRect()
    const x = ((event.clientX - box.left) / box.width) * pixels
    const y = ((event.clientY - box.top) / box.height) * pixels
    const plate = plates.find(({ box: [left, top, right, bottom] }) => x >= left && x <= right && y >= top && y <= bottom)
    if (plate) return plate.district
    const point = cityPoint(event)
    return districtAt(layout.districts, point.x, point.z, (layout.size * MAP_SPAN * SMALLEST_PLACE_PX) / box.width)
  }

  const api = () => camera.current
  const where = pointed ?? over

  return (
    <aside
      className={big ? 'navpad navpad-big panel' : 'navpad panel'}
      data-covers
      aria-label="Navigation"
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !help) return
        // Keep this Escape from also closing the details panel.
        event.stopPropagation()
        onHelp(false)
      }}
    >
      {help && (
        <div id="navpad-help" className="panel popover navpad-help">
          <dl>
            <dt>Drag</dt>
            <dd>Turn and tilt the city</dd>
            <dt>Right-drag</dt>
            <dd>Move across the city (or Shift + drag)</dd>
            <dt>Scroll</dt>
            <dd>Zoom toward the pointer</dd>
            <dt>Click</dt>
            <dd>Go to a building or a folder and see its details</dd>
            <dt>The map</dt>
            <dd>Click a section to go to it. Drag to move</dd>
            <dt>W A S D</dt>
            <dd>Move (or use the arrow keys). Hold Shift to move faster</dd>
            <dt>Q E</dt>
            <dd>Turn left and right</dd>
            <dt>R F</dt>
            <dd>Tilt the view up and down</dd>
            <dt>+ −</dt>
            <dd>Zoom in and out</dd>
            <dt>0</dt>
            <dd>Show the full city</dd>
            <dt>/</dt>
            <dd>Find a file</dd>
          </dl>
        </div>
      )}
      <div className="navpad-map">
        <canvas
          ref={canvasRef}
          className="minimap"
          width={pixels}
          height={pixels}
          role="img"
          aria-label="Map of the full city. The names show the sections. The white outline shows the area on the screen. Click a section to go to it."
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId)
            press.current = { x: event.clientX, y: event.clientY, dragged: false }
          }}
          onPointerMove={(event) => {
            const pressed = press.current
            if (pressed && Math.hypot(event.clientX - pressed.x, event.clientY - pressed.y) > DRAG_SLOP_PX) pressed.dragged = true
            if (pressed?.dragged) {
              // Dragging across the map slides the view along with the pointer.
              const point = cityPoint(event)
              api()?.moveTo(point.x, point.z, false)
            }
            const place = placeAt(event)
            setPointed((current) => (current === place ? current : place))
          }}
          onPointerUp={(event) => {
            const pressed = press.current
            press.current = null
            if (!pressed || pressed.dragged) return
            // A click goes to the place under it, and frames it. On open ground, just slide over.
            const place = placeAt(event)
            if (place && place.level > 0) {
              onGoTo({ kind: 'dir', index: layout.districts.indexOf(place) })
            } else {
              const point = cityPoint(event)
              api()?.moveTo(point.x, point.z, true)
            }
          }}
          onPointerCancel={() => {
            press.current = null
          }}
          onPointerLeave={() => setPointed(null)}
        />
        <button
          type="button"
          className="navpad-size"
          aria-pressed={big}
          aria-label="Larger map"
          title={big ? 'Make the map smaller' : 'Make the map larger to see more names'}
          onClick={() => setBig(!big)}
        >
          <svg viewBox="0 0 12 12" aria-hidden="true">
            <path d={big ? 'M5 1.5 V5 H1.5 M7 10.5 V7 H10.5' : 'M1.5 5 V1.5 H5 M10.5 7 V10.5 H7'} />
          </svg>
        </button>
      </div>
      <p className="navpad-where" aria-live="off">
        <span className="dim">{pointed ? 'Go to' : 'You see'}</span> <strong title={where?.path || repoName}>{shortPath(where, repoName)}</strong>
      </p>
      <div className="navpad-buttons">
        <button type="button" aria-label="Zoom out" title="Zoom out (−)" onClick={() => api()?.zoomBy(1 / ZOOM_STEP)}>
          −
        </button>
        <button type="button" aria-label="Zoom in" title="Zoom in (+)" onClick={() => api()?.zoomBy(ZOOM_STEP)}>
          +
        </button>
        <button type="button" aria-label="Turn left" title="Turn left (Q)" onClick={() => api()?.turnBy(-TURN_STEP)}>
          ↺
        </button>
        <button type="button" aria-label="Turn right" title="Turn right (E)" onClick={() => api()?.turnBy(TURN_STEP)}>
          ↻
        </button>
        <button
          type="button"
          aria-expanded={help}
          aria-controls="navpad-help"
          aria-label="Controls"
          title="Controls"
          onClick={() => onHelp(!help)}
        >
          ?
        </button>
      </div>
      <div className="navpad-buttons navpad-views">
        <button type="button" title="Show the full city (0)" onClick={() => api()?.home()}>
          Full city
        </button>
        <button type="button" aria-pressed={topDown} title="See the city from above, as on a map" onClick={() => api()?.toggleTopDown()}>
          Top view
        </button>
        {/* Only there once there is somewhere to go back to. */}
        {history > 0 && (
          <button type="button" title="Go back to the last view" onClick={() => api()?.back()}>
            Back
          </button>
        )}
      </div>
    </aside>
  )
}
