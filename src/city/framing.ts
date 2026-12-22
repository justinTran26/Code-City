import { climbDepth, kongTower, planClimb } from './kong.ts'
import type { Building, CityLayout } from './layout.ts'
import { dressingOf } from './venueProps.ts'

/**
 * The panels lie on top of the city. So a building that was picked is not put in
 * the middle of the window, where the details could cover it, but in the middle
 * of the part that no panel covers, and at a distance where it fits in there.
 *
 * Plain arithmetic, so it can be tested. ui/clearArea.ts measures the panels,
 * and CameraRig.tsx does the moving.
 */

/** A part of the window, in pixels from its top left corner. */
export type Area = { left: number; top: number; right: number; bottom: number }

/** The largest part of the window that no panel covers. */
export function clearArea(view: { width: number; height: number }, panels: readonly Area[]): Area {
  let best: Area = { left: 0, top: 0, right: view.width, bottom: view.height }
  let largest = -1
  const sizeOf = ({ left, top, right, bottom }: Area) => Math.max(0, right - left) * Math.max(0, bottom - top)
  // Each panel takes away everything on one side of it. Try every side of every panel.
  const cut = (area: Area, next: number) => {
    const size = sizeOf(area)
    if (size <= largest) return
    const panel = panels[next]
    if (!panel) {
      largest = size
      best = area
      return
    }
    if (panel.right <= area.left || panel.left >= area.right || panel.bottom <= area.top || panel.top >= area.bottom) {
      cut(area, next + 1)
      return
    }
    cut({ ...area, right: panel.left }, next + 1)
    cut({ ...area, bottom: panel.top }, next + 1)
    cut({ ...area, left: panel.right }, next + 1)
    cut({ ...area, top: panel.bottom }, next + 1)
  }
  cut(best, 0)
  return best
}

/** How much of the window an area is, and how far its middle is from the middle of the window. */
export type Frame = {
  /** The shares of the window's width and height, from 0 to 1. */
  width: number
  height: number
  /** To the right and down, in pixels. */
  shiftX: number
  shiftY: number
  /** The window's width for one unit of its height. */
  aspect: number
}

export function frameOf(view: { width: number; height: number }, area: Area): Frame {
  return {
    width: Math.max(0.1, (area.right - area.left) / view.width),
    height: Math.max(0.1, (area.bottom - area.top) / view.height),
    shiftX: (area.left + area.right - view.width) / 2,
    shiftY: (area.top + area.bottom - view.height) / 2,
    aspect: view.width / Math.max(1, view.height),
  }
}

/** The camera's angle of view from top to bottom, in degrees. */
export const FIELD_OF_VIEW = 45
const HALF_VIEW = Math.tan((FIELD_OF_VIEW * Math.PI) / 360)

type Box = Pick<Building, 'width' | 'depth' | 'height'>

/**
 * How far away to stand so that a box fits in the frame. The camera looks at the
 * middle of the box. `fill` is the share of the frame that the box may take.
 */
export function distanceToFit({ width, depth, height }: Box, { theta, elevation }: { theta: number; elevation: number }, frame: Frame, fill: number): number {
  let distance = 0
  for (const x of [-width / 2, width / 2]) {
    for (const y of [-height / 2, height / 2]) {
      for (const z of [-depth / 2, depth / 2]) {
        const across = x * Math.cos(theta) - z * Math.sin(theta)
        const outward = x * Math.sin(theta) + z * Math.cos(theta)
        const up = y * Math.cos(elevation) - outward * Math.sin(elevation)
        const nearer = y * Math.sin(elevation) + outward * Math.cos(elevation)
        distance = Math.max(
          distance,
          nearer + Math.abs(up) / (HALF_VIEW * frame.height * fill),
          nearer + Math.abs(across) / (HALF_VIEW * frame.aspect * frame.width * fill),
        )
      }
    }
  }
  return distance
}

/** What stands on a roof is a part of the building. This much room above the roof shows it, in city units. */
const ON_THE_ROOF = 2.6
/** King Kong needs more, in units of his size. */
const KONG_ROOM = 1.65

/**
 * The part of a building that a click shows, in city units above its foot. That
 * is all of it, with what stands on the roof. Only on King Kong's tower it is the
 * part that he climbs: the tower is so high that he would be a speck next to it,
 * and lower buildings hide its foot.
 */
export function partInView(building: Building, layout: CityLayout): { from: number; to: number } {
  const to = building.height + roomAbove(building, layout)
  if (kongTower(layout)?.index !== building.index) return { from: 0, to }
  return { from: Math.max(building.height - climbDepth(planClimb(building, layout.buildings)), 0), to }
}

export function roomAbove(building: Building, layout: CityLayout): number {
  const kong = kongTower(layout)?.index === building.index ? planClimb(building, layout.buildings).size * KONG_ROOM : 0
  return Math.max(ON_THE_ROOF, kong, (dressingOf(layout).get(building.index)?.top ?? 0) + 0.3)
}
