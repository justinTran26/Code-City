/**
 * What the camera is looking at right now, shared with the panels outside the
 * 3D canvas (the minimap and its buttons).
 *
 * The camera moves many times a second, so this is a plain object that the
 * camera writes to and the minimap reads from, with a list of functions to
 * call after each change. Putting it in React state would redraw the whole
 * page on every frame.
 */
export const cameraView = {
  /** The point on the ground being looked at. */
  targetX: 0,
  targetZ: 0,
  /** Where the camera itself is, seen from above. */
  cameraX: 0,
  cameraZ: 0,
  /** How far the camera is from the point it looks at. */
  distance: 0,
  /** The patch of ground on screen: four corners as x, z pairs, going round the screen from top left. */
  corners: new Float32Array(8),
  /** True while looking almost straight down. */
  topDown: false,
  /** How many earlier views "Go back" can still return to. */
  history: 0,
}

const listeners = new Set<() => void>()

/** Calls `listener` after every change. Returns a function that stops it. */
export function watchCameraView(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function announceCameraView() {
  for (const listener of listeners) listener()
}
