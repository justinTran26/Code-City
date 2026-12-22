import type { District } from './layout.ts'

/** The four bars of a frame around a folder's ground: [x, z, width, depth], measured from its center. */
export function frameBars({ width, depth }: Pick<District, 'width' | 'depth'>, bar: number): [x: number, z: number, width: number, depth: number][] {
  const halfWidth = width / 2
  const halfDepth = depth / 2
  return [
    [0, halfDepth - bar / 2, width, bar],
    [0, -halfDepth + bar / 2, width, bar],
    [-halfWidth + bar / 2, 0, bar, depth],
    [halfWidth - bar / 2, 0, bar, depth],
  ]
}
