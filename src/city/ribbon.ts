import { BufferAttribute, BufferGeometry, Color } from 'three'
import type { Route } from './routes.ts'

/** One bar of a ribbon: a box stretched along a path. */
export type Bar = {
  aside: number // from the middle of the path, to the right of the direction of travel
  bottom: number // height above the path
  top: number
  width: number
  color: string // of its top
  side: string // of its sides
}

/** Corners drawn for each step of one bar: a top and two sides, two triangles each. */
export const CORNERS_PER_BAR = 18

/**
 * Stretches bars along a path, following its bends. The triangles are in order
 * from the start of the path to the end, so drawing only the first part of
 * them draws only the first part of the path.
 */
export function ribbon(route: Route, bars: readonly Bar[]): BufferGeometry {
  const { points } = route
  const count = points.length / 3
  // The direction to the right at each point: across the average of the steps before and after it.
  const rightX = new Float32Array(count)
  const rightZ = new Float32Array(count)
  for (let i = 0; i < count; i++) {
    const a = Math.max(i - 1, 0) * 3
    const b = Math.min(i + 1, count - 1) * 3
    const dx = points[b] - points[a]
    const dz = points[b + 2] - points[a + 2]
    const length = Math.hypot(dx, dz) || 1
    rightX[i] = -dz / length
    rightZ[i] = dx / length
  }

  const corners = Math.max(count - 1, 0) * bars.length * CORNERS_PER_BAR
  const positions = new Float32Array(corners * 3)
  const colors = new Float32Array(corners * 3)
  const paint = bars.map((bar) => ({ top: new Color(bar.color), side: new Color(bar.side) }))
  let at = 0
  const corner = (i: number, aside: number, height: number, color: Color) => {
    positions[at] = points[i * 3] + rightX[i] * aside
    positions[at + 1] = points[i * 3 + 1] + height
    positions[at + 2] = points[i * 3 + 2] + rightZ[i] * aside
    color.toArray(colors, at)
    at += 3
  }
  for (let i = 0; i + 1 < count; i++) {
    bars.forEach((bar, index) => {
      const left = bar.aside - bar.width / 2
      const right = bar.aside + bar.width / 2
      const face = (asideA: number, heightA: number, asideB: number, heightB: number, color: Color) => {
        corner(i, asideA, heightA, color)
        corner(i, asideB, heightB, color)
        corner(i + 1, asideA, heightA, color)
        corner(i + 1, asideA, heightA, color)
        corner(i, asideB, heightB, color)
        corner(i + 1, asideB, heightB, color)
      }
      face(left, bar.top, right, bar.top, paint[index].top)
      face(left, bar.bottom, left, bar.top, paint[index].side)
      face(right, bar.top, right, bar.bottom, paint[index].side)
    })
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(positions, 3))
  geometry.setAttribute('color', new BufferAttribute(colors, 3))
  geometry.computeBoundingSphere()
  return geometry
}
