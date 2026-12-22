import { BufferAttribute, BufferGeometry, Color, ExtrudeGeometry, MeshStandardMaterial, Path, Shape, Vector2 } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { cityTime, RISE_STARTS } from './cityClock.ts'
import { GROUND_COLOR, groundUniforms } from './ground.ts'
import { cornersOf, LETTER_GAP, LETTER_HEIGHT, LETTERS } from './hillLetters.ts'
import type { Building, CityLayout } from './layout.ts'
import { HOME_DIRECTION, homeDistance } from './view.ts'

/**
 * The name of the repo in big white letters on a hill behind the city, like the
 * sign above Hollywood. This file says where every letter stands and builds the
 * shapes. HillSign.tsx puts them in the scene.
 *
 * The sign stands behind the back edge of the city, seen from where the camera
 * starts, so it never hides a building.
 */

/** One letter: which one, its left edge, and how high the hill is under it. */
export type PlacedLetter = { letter: string; x: number; y: number }

export type HillSign = {
  letters: PlacedLetter[]
  /** How high the letters are, and how wide the whole name is. */
  letterHeight: number
  width: number
  /** The hill is an oval: half its width, half its depth, and its highest point. */
  hill: { halfWidth: number; halfDepth: number; height: number }
  /** The middle of the hill. x is 0. */
  z: number
}

/** The highest that the letters are, as a share of the city's width. */
const LARGEST = 0.115
/** The widest that the name is, as a share of the city's width. */
const WIDEST = 0.86
/** How thick a letter is, as a share of its height. */
const THICK = 0.2

/** The letters of a name that the sign can show, as capitals. */
function lettersOf(name: string): string[] {
  return [...name.toUpperCase()].filter((letter) => letter in LETTERS)
}

/** The lowest and the highest that the hill is, as shares of the city's width. Higher, and the letters would leave the window. */
const LOWEST_HILL = 0.07
const HIGHEST_HILL = 0.16
/** The hill is this deep, from its middle to its foot. */
const HILL_DEPTH = 0.13
/** This share of the name has a free view from where the camera starts. The rest can be behind a few very high towers. */
const FREE_VIEW = 0.85

/** Null when the name has no letters that the sign can show. */
export function planHillSign(name: string, { size, avenue, buildings }: Pick<CityLayout, 'size' | 'avenue' | 'buildings'>): HillSign | null {
  const letters = lettersOf(name)
  if (letters.length === 0) return null
  const units = letters.reduce((sum, letter) => sum + LETTERS[letter].width + LETTER_GAP, -LETTER_GAP)
  const letterHeight = Math.min(size * LARGEST, (size * WIDEST * LETTER_HEIGHT) / units)
  const scale = letterHeight / LETTER_HEIGHT
  const width = units * scale
  const halfDepth = size * HILL_DEPTH
  const z = -size / 2 - avenue - halfDepth
  // Buildings can cover the lowest part of the letters. They are still easy to read.
  const height = Math.min(Math.max(skyline(buildings, size, z, width) - letterHeight * 0.2, size * LOWEST_HILL), size * HIGHEST_HILL)
  // A long ridge, about as wide as the city.
  const hill = { halfWidth: Math.max(width / 2 + size * 0.14, size * 0.5), halfDepth, height }

  let left = -width / 2
  const placed = letters.map((letter): PlacedLetter => {
    const x = left
    left += (LETTERS[letter].width + LETTER_GAP) * scale
    // The letters follow the top of the hill: highest in the middle, a little lower to the sides.
    return { letter, x, y: ridge((x + (LETTERS[letter].width * scale) / 2) / hill.halfWidth) * height }
  })
  return { letters: placed, letterHeight, width, hill, z }
}

/** How high the buildings reach in front of the name, measured at the sign and seen from where the camera starts. */
function skyline(buildings: readonly Building[], size: number, z: number, width: number): number {
  const [cameraX, cameraY, cameraZ] = HOME_DIRECTION.map((each) => (each / Math.hypot(...HOME_DIRECTION)) * homeDistance(size, { width: 16, height: 10 }))
  const columns = new Float64Array(40)
  const columnOf = (x: number) => ((x + width / 2) / width) * columns.length
  for (const building of buildings) {
    const back = building.z - building.depth / 2
    // The line from the camera over the back edge of the roof goes on to the sign.
    const further = (cameraZ - z) / (cameraZ - back)
    const height = cameraY + (building.baseY + building.height - cameraY) * further
    const from = Math.max(Math.floor(columnOf(cameraX + (building.x - building.width / 2 - cameraX) * further)), 0)
    const to = Math.min(Math.ceil(columnOf(cameraX + (building.x + building.width / 2 - cameraX) * further)), columns.length)
    for (let column = from; column < to; column++) columns[column] = Math.max(columns[column], height)
  }
  return columns.sort()[Math.floor(columns.length * FREE_VIEW)]
}

/** The height of the hill along its top, from 1 in the middle to 0 at both ends. `across` goes from -1 to 1. */
function ridge(across: number): number {
  const away = Math.min(Math.abs(across), 1)
  return (0.5 + 0.5 * Math.cos(Math.PI * away)) ** 0.6
}

/** The height of the hill at one point, as a share of its highest point. The middle strip is flat: the letters stand on it. */
function slope(across: number, along: number): number {
  const away = Math.max(Math.abs(along) - 0.18, 0) / 0.82
  return ridge(across) * (0.5 + 0.5 * Math.cos(Math.PI * Math.min(away, 1)))
}

const HILL_COLOR = new Color('#36425a')
const HILL_LIT = new Color('#7d8aa6')

/** The hill: flat facets in slate, lighter around the letters, where their light falls. */
export function buildHill({ hill, width }: HillSign): BufferGeometry {
  const columns = 26
  const rows = 10
  /** The same uneven ground every time. */
  const uneven = (a: number, b: number) => {
    const value = Math.sin(a * 127.1 + b * 311.7) * 43758.5453
    return value - Math.floor(value) - 0.5
  }
  const at = (column: number, row: number): [number, number, number] => {
    const inside = column > 0 && column < columns && row > 0 && row < rows
    // The corners of the strip under the letters stay where they are, so that every letter stands on flat ground.
    const flat = Math.abs((row / rows) * 2 - 1) < 0.25
    const across = (column / columns) * 2 - 1 + (inside ? uneven(column, row) * 0.05 : 0)
    const along = (row / rows) * 2 - 1 + (inside && !flat ? uneven(row, column + 9) * 0.09 : 0)
    const height = inside ? slope(across, along) * (flat ? 1 : 1 + uneven(column + 5, row + 3) * 0.22) : -0.1
    // Toward its ends the hill is less deep, so its outline is an oval.
    return [across * hill.halfWidth, height * hill.height, along * hill.halfDepth * Math.sqrt(Math.max(1 - 0.75 * across * across, 0.1))]
  }
  const corners: number[] = []
  const colors: number[] = []
  const color = new Color()
  for (let column = 0; column < columns; column++) {
    for (let row = 0; row < rows; row++) {
      const [a, b, c, d] = [at(column, row), at(column, row + 1), at(column + 1, row + 1), at(column + 1, row)]
      for (const facet of (column + row) % 2 ? [[a, b, c], [a, c, d]] : [[a, b, d], [b, c, d]]) {
        const x = Math.abs(facet[0][0] + facet[1][0] + facet[2][0]) / 3
        const z = Math.abs(facet[0][2] + facet[1][2] + facet[2][2]) / 3
        const lit = Math.max(1 - Math.max(x - width / 2, 0) / (hill.halfWidth * 0.2), 0) * Math.max(1 - z / (hill.halfDepth * 0.8), 0)
        color.copy(HILL_COLOR).lerp(HILL_LIT, lit)
        for (const corner of facet) {
          corners.push(...corner)
          color.toArray(colors, colors.length)
        }
      }
    }
  }
  const shape = new BufferGeometry()
  shape.setAttribute('position', new BufferAttribute(new Float32Array(corners), 3))
  shape.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3))
  shape.computeVertexNormals()
  return shape
}

/** The surface of the hill. Its foot has the color of the ground, so that the hill grows out of it with no edge. */
export function createHillMaterial({ hill, z }: HillSign, citySize: number): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 })
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, groundUniforms(citySize), { uHill: { value: hill.height }, uHillZ: { value: z } })
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vHillAt;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHillAt = position;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vHillAt;\nuniform float uHill;\nuniform float uHillZ;\n${GROUND_COLOR}`)
      .replace(
        // After the step that changes all colors for the screen, because the ground does not go through that one.
        '#include <tonemapping_fragment>',
        `#include <tonemapping_fragment>
        gl_FragColor.rgb = mix(groundColor(vec2(vHillAt.x, vHillAt.z + uHillZ)), gl_FragColor.rgb, smoothstep(0.0, 0.55, vHillAt.y / uHill));`,
      )
  }
  material.customProgramCacheKey = () => 'city-hill'
  return material
}

const POST = -1

const points = (list: string) => cornersOf(list).map(([x, y]) => new Vector2(x, y))

/**
 * All the letters as one shape. `aLetter` says which letter a corner belongs to,
 * so that they can come up one after the other, and `aUp` how high it is in it,
 * from 0 to 1, because the light comes from below. For a post it is POST.
 */
export function buildLetters({ letters, letterHeight }: HillSign): BufferGeometry {
  const scale = letterHeight / LETTER_HEIGHT
  const parts = letters.flatMap(({ letter, x, y }, index) => {
    const { outline, holes = [], extra, width } = LETTERS[letter]
    const shape = new Shape(points(outline))
    shape.holes.push(...holes.map((hole) => new Path(points(hole))))
    const shapes = [{ each: shape, isPost: false }]
    if (extra) shapes.push({ each: new Shape(points(extra)), isPost: false })
    // A "-" does not touch the ground, so it stands on a thin post. It is dark, or the two would look like a T.
    if (letter === '-') shapes.push({ each: new Shape(points(`${width / 2 - 0.15} 0 ${width / 2 + 0.15} 0 ${width / 2 + 0.15} 2.4 ${width / 2 - 0.15} 2.4`)), isPost: true })
    return shapes.map(({ each, isPost }) => {
      const solid = new ExtrudeGeometry(each, { depth: THICK * LETTER_HEIGHT, bevelEnabled: false })
      const piece = solid.index ? solid.toNonIndexed() : solid
      piece.deleteAttribute('uv')
      const corners = piece.getAttribute('position')
      const up = Float32Array.from({ length: corners.count }, (_, i) => (isPost ? POST : corners.getY(i) / LETTER_HEIGHT))
      piece.setAttribute('aUp', new BufferAttribute(up, 1))
      piece.setAttribute('aLetter', new BufferAttribute(new Float32Array(corners.count).fill(index), 1))
      piece.translate(0, 0, (-THICK * LETTER_HEIGHT) / 2)
      piece.scale(scale, scale, scale)
      piece.translate(x, y, 0)
      return piece
    })
  })
  return mergeGeometries(parts)
}

/** The first letter comes up after this many seconds, and all of them are up this many seconds later. */
const LETTERS_START = RISE_STARTS + 0.7
const LETTERS_TAKE = 1.7
/** How long one letter takes. */
const LETTER_TAKES = 0.75

/** White letters, lit from below. They come up out of the hill one after the other, and now and then a light runs along them. */
export function createLetterMaterial({ letters, letterHeight }: HillSign): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ color: '#eef2fb', flatShading: true, roughness: 0.8 })
  const step = letters.length > 1 ? (LETTERS_TAKE - LETTER_TAKES) / (letters.length - 1) : 0
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = cityTime
    shader.uniforms.uStep = { value: step }
    shader.uniforms.uLetters = { value: letters.length }
    shader.uniforms.uHeight = { value: letterHeight }
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute float aLetter;
        attribute float aUp;
        uniform float uTime;
        uniform float uStep;
        uniform float uHeight;
        varying float vLetter;
        varying float vUp;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vLetter = aLetter;
        vUp = aUp;
        // Comes up a little too far, then settles.
        float letterPart = clamp((uTime - ${LETTERS_START.toFixed(2)} - aLetter * uStep) / ${LETTER_TAKES.toFixed(2)}, 0.0, 1.0) - 1.0;
        float letterUp = 1.0 + 2.2 * letterPart * letterPart * letterPart + 1.2 * letterPart * letterPart;
        transformed.y -= (1.0 - letterUp) * uHeight * 1.1;`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        uniform float uLetters;
        varying float vLetter;
        varying float vUp;`,
      )
      .replace('#include <color_fragment>', '#include <color_fragment>\n  if (vUp < -0.5) diffuseColor.rgb *= 0.1;')
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        // Every 9 seconds a soft light runs along the name, for the first time after the city is up.
        // With the animation off, the clock stands still at a time between two of them (see STILL_TIME).
        float runAt = mod(uTime + 4.0, 9.0) / 2.4 * (uLetters + 6.0) - 3.0;
        float runLight = exp(-0.35 * (vLetter - runAt) * (vLetter - runAt)) * step(4.5, uTime);
        totalEmissiveRadiance += diffuseColor.rgb * (mix(0.62, 0.3, clamp(vUp, 0.0, 1.0)) + 0.4 * runLight);`,
      )
  }
  material.customProgramCacheKey = () => 'city-hill-letters'
  return material
}
