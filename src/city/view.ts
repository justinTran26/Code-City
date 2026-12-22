/** How far back the camera stands to see the whole city. Narrow windows need more distance. */
export function homeDistance(citySize: number, viewport: { width: number; height: number }): number {
  const aspect = viewport.width / Math.max(1, viewport.height)
  return citySize * 1.4 * Math.min(3, Math.max(1, 1.3 / Math.max(aspect, 0.01)))
}

/** Where the camera is in the opening view, as seen from the middle of the city: in front, a little to the right, and high up. */
export const HOME_DIRECTION: readonly [x: number, y: number, z: number] = [0.22, 0.78, 1]

/**
 * For everything painted flat on the ground (light pools, lane dashes, folder names): how far to pull it toward the
 * camera, in the smallest steps the graphics card can tell apart. It keeps the paint from flickering against the
 * ground it lies on. Use it as `polygonOffsetUnits` and leave `polygonOffsetFactor` alone: that one grows with
 * distance, and far away it would lift the paint through the higher ground next to it.
 */
export const ON_THE_GROUND = -4

/**
 * How close to the camera things are still drawn. The graphics card shares out its sense of depth between this
 * distance and the furthest one. So the further out this is, the better it can tell the ground from what is
 * painted on it. High above the city there is nothing near the camera, and it can go out a long way.
 */
export function nearestDrawn(citySize: number, maxHeight: number, cameraHeight: number): number {
  // Nothing reaches higher than this, fireworks included.
  const top = maxHeight * 1.2 + citySize * 0.4
  return Math.max(0.1, citySize * 0.002, (cameraHeight - top) * 0.5)
}
