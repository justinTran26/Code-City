import { PerspectiveCamera, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { buildCity } from '../src/city/buildCity.ts'
import { clearArea, distanceToFit, FIELD_OF_VIEW, frameOf, partInView, roomAbove, type Area } from '../src/city/framing.ts'
import { planTraffic, trackBoxes } from '../src/city/trafficPlan.ts'
import { sampleRepo } from '../src/data/sampleRepo.ts'
import { buildImportGraph } from '../src/imports/graph.ts'

const { layout } = buildCity(sampleRepo)
const graph = buildImportGraph(layout.buildings, sampleRepo.files, sampleRepo.imports!)
const phone = { width: 619, height: 997 }
const desktop = { width: 1440, height: 900 }
const bar: Area = { left: 0, top: 0, right: 619, bottom: 60 }

describe('the part of the window that no panel covers', () => {
  it('is the whole window without panels', () => {
    expect(clearArea(desktop, [])).toEqual({ left: 0, top: 0, right: 1440, bottom: 900 })
  })

  it('is above the details in a narrow window', () => {
    const details: Area = { left: 10, top: 610, right: 609, bottom: 930 }
    expect(clearArea(phone, [bar, details])).toEqual({ left: 0, top: 60, right: 619, bottom: 610 })
  })

  it('is beside the details in a wide window', () => {
    const details: Area = { left: 1080, top: 70, right: 1430, bottom: 800 }
    expect(clearArea(desktop, [details])).toEqual({ left: 0, top: 0, right: 1080, bottom: 900 })
  })

  it('never touches a panel, wherever the panels are', () => {
    const panels: Area[] = [bar, { left: 900, top: 100, right: 1430, bottom: 500 }, { left: 1100, top: 600, right: 1430, bottom: 890 }, { left: 10, top: 820, right: 500, bottom: 890 }]
    const area = clearArea(desktop, panels)
    for (const panel of panels) {
      const apart = panel.right <= area.left || panel.left >= area.right || panel.bottom <= area.top || panel.top >= area.bottom
      expect(apart).toBe(true)
    }
    expect((area.right - area.left) * (area.bottom - area.top)).toBeGreaterThan(500_000)
  })
})

describe('a building in the frame', () => {
  const views = [
    { view: phone, area: { left: 0, top: 60, right: 619, bottom: 610 } },
    { view: desktop, area: { left: 0, top: 60, right: 1080, bottom: 900 } },
    { view: desktop, area: { left: 0, top: 0, right: 1440, bottom: 900 } },
  ]
  const boxes = [
    { width: 4, depth: 4, height: 60 },
    { width: 12, depth: 10, height: 2 },
    { width: 1, depth: 1, height: 1 },
  ]
  it.each(views.flatMap(({ view, area }) => boxes.map((box) => ({ view, area, box }))))('$box.width by $box.height fits in $area.right by $area.bottom, in its middle', ({ view, area, box }) => {
    const frame = frameOf(view, area)
    const [theta, elevation] = [0.3, 0.35]
    const distance = distanceToFit(box, { theta, elevation }, frame, 0.9)
    // The same camera as in the app, with its middle moved to the middle of the area.
    const camera = new PerspectiveCamera(FIELD_OF_VIEW, view.width / view.height, 0.1, 5000)
    camera.position.set(Math.sin(theta) * Math.cos(elevation), Math.sin(elevation), Math.cos(theta) * Math.cos(elevation)).multiplyScalar(distance)
    camera.lookAt(0, 0, 0)
    camera.setViewOffset(view.width, view.height, -frame.shiftX, -frame.shiftY, view.width, view.height)
    camera.updateMatrixWorld()
    let widest = 0
    for (const x of [-1, 1]) {
      for (const y of [-1, 1]) {
        for (const z of [-1, 1]) {
          const at = new Vector3((x * box.width) / 2, (y * box.height) / 2, (z * box.depth) / 2).project(camera)
          const [px, py] = [(at.x * 0.5 + 0.5) * view.width, (0.5 - at.y * 0.5) * view.height]
          expect(px).toBeGreaterThan(area.left)
          expect(px).toBeLessThan(area.right)
          expect(py).toBeGreaterThan(area.top)
          expect(py).toBeLessThan(area.bottom)
          widest = Math.max(widest, Math.abs(px - (area.left + area.right) / 2) / (area.right - area.left), Math.abs(py - (area.top + area.bottom) / 2) / (area.bottom - area.top))
        }
      }
    }
    // It also fills the area, at least in one direction.
    expect(widest).toBeGreaterThan(0.4)
  })

  it('counts what stands on the roof', () => {
    for (const building of layout.buildings) {
      expect(roomAbove(building, layout)).toBeGreaterThan(0)
      const { from, to } = partInView(building, layout)
      expect(from).toBeGreaterThanOrEqual(0)
      expect(to).toBeGreaterThan(building.height)
    }
  })
})

describe('the traffic plan', () => {
  it('shows every line without a selection, and gives the same plan when asked twice', () => {
    const plan = planTraffic(layout, graph, null, null)
    expect(plan.rail!.tracks.length).toBeGreaterThan(0)
    expect(planTraffic(layout, graph, null, null)).toBe(plan)
  })

  it('shows no track for a file that imports nothing, so none stands in front of it', () => {
    const alone = layout.buildings.find(({ index }) => !graph.trips.some((trip) => trip.from === index || trip.to === index))!
    expect(planTraffic(layout, graph, alone.index, null).rail).toBeNull()
  })

  it('knows where the tracks are', () => {
    const { tracks } = planTraffic(layout, graph, null, null).rail!
    const boxes = trackBoxes(tracks, layout.avenue)
    expect(boxes.length).toBeGreaterThanOrEqual(tracks.length)
    for (const box of boxes) {
      expect(box.width).toBeGreaterThan(0)
      expect(box.depth).toBeGreaterThan(0)
      expect(box.baseY).toBeGreaterThan(0)
    }
  })
})
