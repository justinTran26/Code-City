import { BufferAttribute, CanvasTexture, InstancedBufferAttribute, MeshStandardMaterial, SRGBColorSpace, type BufferGeometry, type Texture } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { box } from './shapeParts.ts'

/**
 * Small street signs with words on them: "TODO 12" at the roadworks, "No deploy
 * on Friday" by a rocket, "Nothing to see here" by a .gitignore. The big signs
 * with a picture are made with the same tools: see pictureSigns.ts.
 *
 * All the signs of one batch share one shape and one picture. The picture holds
 * every text once, side by side, and each sign has the place of its own text.
 */

export type SignText = {
  /** One or two short lines. */
  lines: [string] | [string, string]
  look: 'roadworks' | 'notice' | 'plain'
}

/** Paint, frame and letters of each sort of sign. */
const LOOKS: Record<SignText['look'], { paint: string; frame: string; ink: string }> = {
  roadworks: { paint: '#ff9f2e', frame: '#1b1408', ink: '#1b1408' },
  notice: { paint: '#fdf6f2', frame: '#d92d2d', ink: '#b81d1d' },
  plain: { paint: '#f4f6fb', frame: '#4a5568', ink: '#1d2433' },
}

/** The board is one unit wide. */
const BOARD_TALL = 0.5
const BOARD_FROM = 0.3
const BOARD_DEEP = 0.05
export const SIGN_HEIGHT = BOARD_FROM + BOARD_TALL

// One text's place in the picture, in pixels.
const CELL_WIDE = 256
const CELL_TALL = 128
const WIDEST_PICTURE = 2048
const FONT = (size: number) => `800 ${size}px system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif`

/** A board on two posts. */
export function buildSignShape(): BufferGeometry {
  const post = (x: number) => box(0.05, BOARD_FROM + 0.1, 0.03, '#8a94a8', x, 0, -0.045)
  const board = box(1, BOARD_TALL, BOARD_DEEP, '#ffffff', 0, BOARD_FROM, 0)
  return withPicture(board, [post(-0.32), post(0.32)], [], { from: BOARD_FROM, tall: BOARD_TALL })
}

/** Marks a part without a picture on it: a dull one, and one that is a lamp. */
const NO_PICTURE = -1
const LAMP = -2

/** Joins a board and the parts around it. The corners of the board remember where on the picture they are. */
export function withPicture(board: BufferGeometry, dull: BufferGeometry[], lamps: BufferGeometry[], { from, tall }: { from: number; tall: number }): BufferGeometry {
  const shape = mergeGeometries([board, ...dull, ...lamps])
  const position = shape.getAttribute('position')
  const normal = shape.getAttribute('normal')
  const cornersOf = (parts: BufferGeometry[]) => parts.reduce((sum, part) => sum + part.getAttribute('position').count, 0)
  const corners = cornersOf([board])
  const uv = new Float32Array(position.count * 2).fill(NO_PICTURE)
  uv.fill(LAMP, (corners + cornersOf(dull)) * 2)
  for (let i = 0; i < corners; i++) {
    const facing = normal.getZ(i)
    if (Math.abs(facing) < 0.5) continue
    // The back shows the same picture, the right way round.
    uv[i * 2] = 0.5 + position.getX(i) * Math.sign(facing)
    uv[i * 2 + 1] = (position.getY(i) - from) / tall
  }
  shape.setAttribute('uv', new BufferAttribute(uv, 2))
  return shape
}

const keyOf = ({ lines, look }: SignText) => `${look}:${lines.join('\n')}`

export type SignAtlas = {
  texture: CanvasTexture
  /** Where the part of each sign is on the picture: left, bottom, width, height, from 0 to 1. */
  cells: InstancedBufferAttribute
}

export function paintSigns(texts: readonly SignText[]): SignAtlas {
  return paintAtlas(texts, keyOf, { wide: CELL_WIDE, tall: CELL_TALL }, paint)
}

/** Paints each different sign once, all on one picture, and finds the place of each sign's own. */
export function paintAtlas<Sign>(signs: readonly Sign[], keyOf: (sign: Sign) => string, { wide, tall }: { wide: number; tall: number }, paint: (context: CanvasRenderingContext2D, sign: Sign) => void): SignAtlas {
  const places = new Map<string, number>()
  const each: Sign[] = []
  for (const sign of signs) {
    if (places.has(keyOf(sign))) continue
    places.set(keyOf(sign), each.length)
    each.push(sign)
  }
  const columns = Math.min(WIDEST_PICTURE / wide, Math.max(1, each.length))
  const rows = Math.max(1, Math.ceil(each.length / columns))
  const canvas = document.createElement('canvas')
  canvas.width = columns * wide
  canvas.height = rows * tall
  const context = canvas.getContext('2d')
  if (context) {
    each.forEach((sign, index) => {
      context.save()
      context.translate((index % columns) * wide, Math.floor(index / columns) * tall)
      paint(context, sign)
      context.restore()
    })
  }

  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 8 // sharp from the side, too

  const cells = new Float32Array(signs.length * 4)
  signs.forEach((sign, position) => {
    const index = places.get(keyOf(sign))!
    cells.set([(index % columns) / columns, 1 - (Math.floor(index / columns) + 1) / rows, 1 / columns, 1 / rows], position * 4)
  })
  return { texture, cells: new InstancedBufferAttribute(cells, 4) }
}

function paint(context: CanvasRenderingContext2D, { lines, look }: SignText) {
  const { paint: background, frame, ink } = LOOKS[look]
  context.fillStyle = frame
  context.fillRect(0, 0, CELL_WIDE, CELL_TALL)
  context.fillStyle = background
  context.beginPath()
  context.roundRect(9, 9, CELL_WIDE - 18, CELL_TALL - 18, 10)
  context.fill()
  context.fillStyle = ink
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  // As big as fits, the same for both lines.
  const room = CELL_WIDE - 40
  let size = lines.length === 1 ? 84 : 52
  for (; size > 20; size -= 2) {
    context.font = FONT(size)
    if (lines.every((line) => context.measureText(line).width <= room)) break
  }
  lines.forEach((line, index) => {
    const y = lines.length === 1 ? 0.52 : index === 0 ? 0.31 : 0.71
    context.fillText(line, CELL_WIDE / 2, CELL_TALL * y)
  })
}

/** Lights the boards a little from inside, so the words can be read at night. */
export function createSignMaterial(texture: Texture): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.8, map: texture })
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aCell;\nvarying float vPainted;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\n  vPainted = uv.x < 0.0 ? uv.x : 1.0;\n  vMapUv = aCell.xy + clamp(uv, 0.0, 1.0) * aCell.zw;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vPainted;')
      // The posts and the edges of the board have no picture on them. A lamp is as bright as its own color.
      .replace('#include <map_fragment>', 'diffuseColor.rgb *= vPainted > 0.5 ? texture2D(map, vMapUv).rgb : vec3(vPainted > -1.5 ? 0.35 : 1.4);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * 0.6;')
  }
  material.customProgramCacheKey = () => 'city-text-sign'
  return material
}
