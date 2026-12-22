import { BoxGeometry, BufferAttribute, Color, CylinderGeometry, ExtrudeGeometry, IcosahedronGeometry, Shape, type BufferGeometry } from 'three'

/**
 * Small helpers for building a shape out of colored parts. Every prop and
 * landmark in the city is a few boxes and cylinders glued together, each with
 * its own flat color.
 */

/** One part of a shape: a geometry, moved into place and given a color. */
export function part(geometry: BufferGeometry, hex: string, x = 0, y = 0, z = 0): BufferGeometry {
  // Separate corners for every face, so faces are flat-shaded and parts can be merged.
  const piece = geometry.index ? geometry.toNonIndexed() : geometry
  piece.translate(x, y, z)
  piece.deleteAttribute('uv')
  const color = new Color(hex)
  const count = piece.getAttribute('position').count
  const colors = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) color.toArray(colors, i * 3)
  piece.setAttribute('color', new BufferAttribute(colors, 3))
  return piece
}

/** A box standing on height `y`, centered on (x, z). */
export function box(width: number, height: number, depth: number, hex: string, x = 0, y = 0, z = 0): BufferGeometry {
  return part(new BoxGeometry(width, height, depth), hex, x, y + height / 2, z)
}

/** An upright cylinder (or a cone, if one radius is 0) standing on height `y`. */
export function column(top: number, bottom: number, height: number, sides: number, hex: string, x = 0, y = 0, z = 0): BufferGeometry {
  return part(new CylinderGeometry(top, bottom, height, sides), hex, x, y + height / 2, z)
}

/** A flat disc facing the front of the city (+z), centered on (x, y, z). */
export function disc(radius: number, thickness: number, sides: number, hex: string, x = 0, y = 0, z = 0): BufferGeometry {
  return part(new CylinderGeometry(radius, radius, thickness, sides).rotateX(Math.PI / 2), hex, x, y, z)
}

/** A low-poly ball, squashed or stretched, centered on (x, y, z). */
export function ball(radiusX: number, radiusY: number, radiusZ: number, hex: string, x = 0, y = 0, z = 0, detail = 1): BufferGeometry {
  return part(new IcosahedronGeometry(1, detail).scale(radiusX, radiusY, radiusZ), hex, x, y, z)
}

/** A box turned around the z axis (leaning left or right) before it is put in place. Centered on (x, y, z). */
export function leaning(width: number, height: number, depth: number, lean: number, hex: string, x = 0, y = 0, z = 0): BufferGeometry {
  return part(new BoxGeometry(width, height, depth).rotateZ(lean), hex, x, y, z)
}

/** A triangular roof end (a gable), its flat bottom on height `y`, centered on (x, z) and facing the front. */
export function gable(width: number, height: number, depth: number, hex: string, x = 0, y = 0, z = 0): BufferGeometry {
  const triangle = new Shape()
  triangle.moveTo(-width / 2, 0)
  triangle.lineTo(width / 2, 0)
  triangle.lineTo(0, height)
  triangle.closePath()
  return part(new ExtrudeGeometry(triangle, { depth, bevelEnabled: false }), hex, x, y, z - depth / 2)
}
