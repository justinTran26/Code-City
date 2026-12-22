import { BoxGeometry, ExtrudeGeometry, IcosahedronGeometry, MeshStandardMaterial, Shape, type BufferGeometry } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { buildPictureSign } from './pictureSigns.ts'
import { buildCone, buildDottedHouse, buildFlame, buildPad } from './eggShapes.ts'
import { LANDMARKS, type LandmarkKind } from './landmarks.ts'
import { buildLandmarkShape } from './landmarkShapes.ts'
import { MASCOTS, type MascotKind } from './mascots.ts'
import { buildMascotShape } from './mascotShapes.ts'
import { venuePiece, type EggPropKind, type PropKind } from './props.ts'
import { box, column, part } from './shapeParts.ts'
import { buildSignShape } from './textSigns.ts'
import { buildVenueShape } from './venueShapes.ts'
import { buildPool } from './whaleShape.ts'

/**
 * What every kind of prop looks like: its shape and its surface. RoofProps.tsx
 * puts them in the city.
 */

const EGGS: Record<EggPropKind, () => BufferGeometry> = {
  dotted: buildDottedHouse,
  pad: buildPad,
  pool: buildPool,
  flame: buildFlame,
  cone: buildCone,
  sign: buildSignShape,
  pictureSign: buildPictureSign,
}

/** Every shape stands on y = 0 and is roughly one unit across. */
export function buildPropShape(kind: PropKind): BufferGeometry {
  if (kind in LANDMARKS) return buildLandmarkShape(kind as LandmarkKind)
  if (kind in MASCOTS) return buildMascotShape(kind as MascotKind)
  if (kind in EGGS) return EGGS[kind as EggPropKind]()
  const venue = venuePiece(kind)
  if (venue) return buildVenueShape(venue.venue, venue.piece)
  if (kind === 'cabin') {
    // A site office: two cabins stacked, a door and lit windows, and steps up the side.
    return mergeGeometries([
      box(1.5, 0.62, 0.7, '#e9edf5', 0, 0),
      box(1.5, 0.62, 0.7, '#cfd6e4', 0, 0.66),
      box(1.56, 0.06, 0.76, '#f5b301', 0, 0.62),
      box(1.56, 0.06, 0.76, '#f5b301', 0, 1.28),
      box(0.26, 0.44, 0.03, '#2f3b4c', -0.45, 0, 0.36),
      box(0.4, 0.22, 0.03, '#ffe9a8', 0.2, 0.26, 0.36),
      box(0.4, 0.22, 0.03, '#ffe9a8', -0.3, 0.92, 0.36),
      box(0.4, 0.22, 0.03, '#ffe9a8', 0.3, 0.92, 0.36),
    ])
  }
  if (kind === 'tree') {
    return mergeGeometries([
      part(new BoxGeometry(0.26, 0.7, 0.26), '#6b523d', 0, 0.35, 0),
      // A 20-sided ball: flat faces give the clean low-poly look. White, so each tree can be tinted its own green.
      part(new IcosahedronGeometry(1, 0).scale(1, 1.1, 1), '#ffffff', 0, 1.5, 0),
    ])
  }
  if (kind === 'pylon') {
    // A power pylon: a tapering steel mast with two crossarms, and a blue insulator hanging from each end.
    const arms = [
      [1.02, 0.5],
      [1.36, 0.36],
    ].flatMap(([y, reach]) => [
      box(reach * 2, 0.07, 0.07, '#dfe6f2', 0, y),
      box(0.07, 0.16, 0.07, '#38bdf8', -reach + 0.04, y - 0.16),
      box(0.07, 0.16, 0.07, '#38bdf8', reach - 0.04, y - 0.16),
    ])
    return mergeGeometries([column(0.05, 0.26, 1.6, 4, '#c3cee0'), ...arms, box(0.09, 0.09, 0.09, '#38bdf8', 0, 1.6)])
  }
  if (kind === 'tools') {
    // A hammer and a wrench, crossed, standing on the roof like a workshop's sign.
    const lean = 0.55
    const hammer = [
      new BoxGeometry(0.13, 1.5, 0.13), // handle
      new BoxGeometry(0.62, 0.3, 0.24).translate(0, 0.72, 0), // head
    ].map((piece, index) => part(piece.rotateZ(lean), index === 0 ? '#ff8a2b' : '#e8ecf5', 0, 0.82, 0))
    const wrench = [
      new BoxGeometry(0.13, 1.4, 0.1), // handle
      new BoxGeometry(0.11, 0.3, 0.1).translate(-0.17, 0.82, 0), // the two jaws
      new BoxGeometry(0.11, 0.3, 0.1).translate(0.17, 0.82, 0),
      new BoxGeometry(0.45, 0.12, 0.1).translate(0, 0.66, 0),
    ].map((piece) => part(piece.rotateZ(-lean), '#e8ecf5', 0, 0.82, -0.14))
    return mergeGeometries([...hammer, ...wrench])
  }
  if (kind === 'flag') {
    // A white pole with a red pennant: the flag outside a show home.
    const pennant = new Shape()
    pennant.moveTo(0, 0)
    pennant.lineTo(0.62, -0.17)
    pennant.lineTo(0, -0.34)
    pennant.closePath()
    return mergeGeometries([
      box(0.05, 1.25, 0.05, '#f4f6fb'),
      part(new ExtrudeGeometry(pennant, { depth: 0.03, bevelEnabled: false }), '#ff4d5e', 0.025, 1.25, -0.015),
    ])
  }
  // A tower crane, one unit tall: mast, arm, counterweight, cab, and a hook on a cable.
  return mergeGeometries([
    part(new BoxGeometry(0.045, 1, 0.045), '#f5b301', 0, 0.5, 0),
    part(new BoxGeometry(0.82, 0.028, 0.028), '#f5b301', 0.26, 1, 0),
    part(new BoxGeometry(0.1, 0.07, 0.06), '#2f3b4c', -0.12, 0.965, 0),
    part(new BoxGeometry(0.07, 0.06, 0.07), '#f4f1e6', 0.03, 0.94, 0),
    part(new BoxGeometry(0.008, 0.3, 0.008), '#2f3b4c', 0.52, 0.84, 0),
    part(new BoxGeometry(0.035, 0.035, 0.035), '#ff5a3c', 0.52, 0.68, 0),
    // A red light on the tip of the arm and one on top of the mast.
    part(new BoxGeometry(0.03, 0.03, 0.03), '#ff3b30', 0.67, 1.02, 0),
    part(new BoxGeometry(0.03, 0.03, 0.03), '#ff3b30', 0, 1.03, 0),
  ])
}

/**
 * The surface of landmarks, characters and signs: flat sides, and a little glow
 * in their own colors, so that they stay readable in the night city.
 */
export function createCharacterMaterial(): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.8 })
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * 0.42;',
    )
  }
  material.customProgramCacheKey = () => 'city-landmark'
  return material
}

/** For everything but the signs with words on them, which have a picture as well: see textSigns.ts. */
export function createPropMaterial(kind: PropKind): MeshStandardMaterial {
  if (kind in LANDMARKS || kind in MASCOTS || kind in EGGS || kind === 'cabin' || venuePiece(kind)) return createCharacterMaterial()
  const material = new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.8 })
  if (kind === 'tree') {
    material.emissive.set('#1f6b35')
    material.emissiveIntensity = 0.35
  }
  if (kind === 'crane') {
    material.emissive.set('#7a5200')
    material.emissiveIntensity = 0.5
  }
  if (kind === 'pylon') {
    material.emissive.set('#0f4f70')
    material.emissiveIntensity = 0.5
  }
  if (kind === 'tools') {
    material.emissive.set('#9a3d00')
    material.emissiveIntensity = 0.5
  }
  if (kind === 'flag') {
    material.emissive.set('#7a1a24')
    material.emissiveIntensity = 0.55
  }
  return material
}

