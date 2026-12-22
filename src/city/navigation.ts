import type { District } from './layout.ts'

/**
 * The plain arithmetic behind getting around the city: which key does what,
 * which way "forward" is, where the edge of the map is, and which folder a
 * point on the ground belongs to. No camera and no React in here, so it can
 * all be tested. CameraRig.tsx does the moving.
 */

/** Something a key can ask the camera to do. */
export type NavAction =
  | 'forward'
  | 'back'
  | 'left'
  | 'right'
  | 'turnLeft'
  | 'turnRight'
  | 'tiltUp'
  | 'tiltDown'
  | 'zoomIn'
  | 'zoomOut'
  | 'home'

/**
 * Which action a key press means, or null. Letters go by where the key is on
 * the keyboard (`code`), so W, A, S and D sit under the same fingers on every
 * layout. Plus, minus and 0 go by what the key types (`key`).
 */
export function keyAction(code: string, key: string): NavAction | null {
  switch (code) {
    case 'KeyW':
    case 'ArrowUp':
      return 'forward'
    case 'KeyS':
    case 'ArrowDown':
      return 'back'
    case 'KeyA':
    case 'ArrowLeft':
      return 'left'
    case 'KeyD':
    case 'ArrowRight':
      return 'right'
    case 'KeyQ':
      return 'turnLeft'
    case 'KeyE':
      return 'turnRight'
    case 'KeyR':
      return 'tiltUp' // toward looking straight down
    case 'KeyF':
      return 'tiltDown' // toward the horizon
    case 'Home':
      return 'home'
  }
  if (key === '+' || key === '=') return 'zoomIn'
  if (key === '-' || key === '_') return 'zoomOut'
  if (key === '0') return 'home'
  return null
}

/** True for the arrow keys, which the guided tour uses for Back and Next. */
export function isArrowKey(code: string): boolean {
  return code.startsWith('Arrow')
}

/**
 * Which way to slide across the ground for the keys held down. `theta` is the
 * compass angle the camera looks from (0 = from the front of the city), so
 * "forward" is always away from the viewer, whichever way they have turned.
 * Returns a direction of length 1, or zero when keys cancel out.
 */
export function moveDirection(held: ReadonlySet<NavAction>, theta: number): { x: number; z: number } {
  const ahead = Number(held.has('forward')) - Number(held.has('back'))
  const sideways = Number(held.has('right')) - Number(held.has('left'))
  if (ahead === 0 && sideways === 0) return { x: 0, z: 0 }
  // Looking from angle theta, forward on the ground is (-sin, -cos) and right is (cos, -sin).
  const x = -Math.sin(theta) * ahead + Math.cos(theta) * sideways
  const z = -Math.cos(theta) * ahead - Math.sin(theta) * sideways
  const length = Math.hypot(x, z)
  return { x: x / length, z: z / length }
}

/** How far past the city's edge the camera may look, as a share of the city's size. */
export const EDGE_MARGIN = 0.08

/** Keeps a point on the ground inside the city (plus a small margin), so nobody ends up staring at empty space. */
export function clampToCity(x: number, z: number, citySize: number): { x: number; z: number } {
  const limit = (citySize / 2) * (1 + EDGE_MARGIN * 2)
  return { x: Math.min(limit, Math.max(-limit, x)), z: Math.min(limit, Math.max(-limit, z)) }
}

/**
 * Where a line of sight meets the ground (height 0), as [x, z]. A line that
 * points at the sky, or meets the ground very far off, is cut short at
 * `farthest`, so the result is always a usable point.
 */
export function groundHit(
  origin: { x: number; y: number; z: number },
  direction: { x: number; y: number; z: number },
  farthest: number,
): [x: number, z: number] {
  const flat = Math.hypot(direction.x, direction.z)
  // How far along the ground the line travels before it lands.
  let reach = direction.y < 0 ? (origin.y / -direction.y) * flat : Infinity
  if (reach > farthest) reach = farthest
  if (flat === 0) return [origin.x, origin.z] // looking straight down
  return [origin.x + (direction.x / flat) * reach, origin.z + (direction.z / flat) * reach]
}

/**
 * The innermost folder whose block covers a point on the ground. Null outside
 * the city. Folders narrower than `atLeast` are skipped, so that from far away
 * the answer is a big folder and not some small one that happens to be dead center.
 */
export function districtAt(districts: District[], x: number, z: number, atLeast = 0): District | null {
  let found: District | null = null
  for (const district of districts) {
    if (Math.abs(x - district.x) > district.width / 2 || Math.abs(z - district.z) > district.depth / 2) continue
    if (district.level > 0 && Math.max(district.width, district.depth) < atLeast) continue
    if (!found || district.level > found.level) found = district
  }
  return found
}
