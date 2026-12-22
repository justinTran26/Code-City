import { BoxGeometry, BufferAttribute, type BufferGeometry, Matrix4, Vector3 } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { BONE, JOINTS, KONG_ARM, type Vec } from './kongBones.ts'
import { part } from './shapeParts.ts'

/**
 * What King Kong looks like: a gorilla made of a few big blocks, in the style of
 * the other characters (see mascotShapes.ts). Each block has one flat color and
 * belongs to one bone, so he moves like a toy with joints. He stands on y = 0
 * and faces +z with his arms held out, and is about 1.4 units tall. kong.ts
 * moves his bones.
 *
 * Where one block lies on another, it stands out by at least 0.01. Closer than
 * that, the two would flash through each other when the camera moves.
 */

const FUR = '#a5663f'
const DARK_FUR = '#7d4a2e'
const SKIN = '#ffcfa3'
const NOSE = '#a86f4d'
const DARK = '#141821'
const MOUTH = '#8f1f2b'
const TOOTH = '#f4f6fb'

/** One end of a block: how wide and how deep it is. */
type End = readonly [width: number, depth: number]

/** Marks every corner of a block as a part of one bone. */
function onBone(bone: number, block: BufferGeometry): BufferGeometry {
  const { count } = block.getAttribute('position')
  block.setAttribute('skinIndex', new BufferAttribute(Uint16Array.from({ length: count * 4 }, (_, i) => (i % 4 === 0 ? bone : 0)), 4))
  block.setAttribute('skinWeight', new BufferAttribute(Float32Array.from({ length: count * 4 }, (_, i) => (i % 4 === 0 ? 1 : 0)), 4))
  return block
}

/** A block of one unit high whose top can be larger or smaller than its bottom. `back` moves the top toward -z. */
function tapered(bottom: End, top: End, height: number, back = 0): BufferGeometry {
  const block = new BoxGeometry(1, height, 1).toNonIndexed()
  const at = block.getAttribute('position')
  for (let i = 0; i < at.count; i++) {
    const isTop = at.getY(i) > 0
    const [width, depth] = isTop ? top : bottom
    at.setXYZ(i, at.getX(i) * width, at.getY(i), at.getZ(i) * depth - (isTop ? back : 0))
  }
  block.computeVertexNormals()
  return block
}

/** A block centered on (x, y, z). */
const block = (bone: number, hex: string, [width, height, depth]: Vec, [x, y, z]: Vec, lean = 0) => onBone(bone, part(new BoxGeometry(width, height, depth).rotateZ(lean), hex, x, y, z))

/** A block that stands on height `y`, with a bottom and a top of its own. */
const tower = (bone: number, hex: string, bottom: End, top: End, height: number, [x, y, z]: Vec, back = 0) => onBone(bone, part(tapered(bottom, top, height, back), hex, x, y + height / 2, z))

/** A block that reaches from one point to another, such as a part of an arm. */
function limb(bone: number, hex: string, from: Vec, to: Vec, start: End, end: End): BufferGeometry {
  const [a, b] = [new Vector3(...from), new Vector3(...to)]
  const along = new Vector3().subVectors(b, a)
  const length = along.length()
  along.normalize()
  const side = new Vector3().crossVectors(along, new Vector3(0, 0, 1)).normalize()
  const front = new Vector3().crossVectors(side, along)
  const middle = a.add(b).multiplyScalar(0.5)
  const shape = tapered(start, end, length).applyMatrix4(new Matrix4().makeBasis(side, along, front))
  return onBone(bone, part(shape, hex, middle.x, middle.y, middle.z))
}

/** A point on the way from one joint to the next. It can also be before the first or past the second. */
const between = (a: Vec, b: Vec, share: number): Vec => [a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share, a[2] + (b[2] - a[2]) * share]

function body(): BufferGeometry[] {
  return [
    tower(BONE.pelvis, DARK_FUR, [0.36, 0.28], [0.42, 0.32], 0.24, [0, 0.38, -0.02]),
    // Narrow at the belly, and very wide at the shoulders.
    tower(BONE.chest, FUR, [0.46, 0.36], [0.72, 0.42], 0.46, [0, 0.59, -0.01], 0.04),
    // The bare chest, and the belly below it.
    block(BONE.chest, SKIN, [0.2, 0.2, 0.06], [-0.108, 0.88, 0.18]),
    block(BONE.chest, SKIN, [0.2, 0.2, 0.06], [0.108, 0.88, 0.18]),
    block(BONE.chest, SKIN, [0.26, 0.13, 0.06], [0, 0.695, 0.18]),
  ]
}

/** A large head on wide shoulders, as the small characters have, so that his face can be seen from far away. */
function head(): BufferGeometry[] {
  return [
    tower(BONE.head, FUR, [0.5, 0.4], [0.4, 0.32], 0.4, [0, 1.02, 0.05], 0.03),
    // The high crest of a gorilla.
    tower(BONE.head, DARK_FUR, [0.22, 0.28], [0.12, 0.16], 0.09, [0, 1.41, 0.01]),
    // The face: a flat plate, square eyes, and a brow that slopes down to the middle.
    block(BONE.head, SKIN, [0.38, 0.23, 0.06], [0, 1.225, 0.245]),
    ...[-1, 1].flatMap((side) => [
      block(BONE.head, DARK, [0.075, 0.105, 0.03], [side * 0.09, 1.238, 0.275]),
      block(BONE.head, DARK_FUR, [0.22, 0.065, 0.1], [side * 0.1, 1.332, 0.25], side * 0.24),
      block(BONE.head, SKIN, [0.07, 0.14, 0.09], [side * 0.255, 1.22, 0.04]),
      block(BONE.head, NOSE, [0.04, 0.03, 0.02], [side * 0.036, 1.15, 0.4]),
      block(BONE.head, TOOTH, [0.05, 0.055, 0.03], [side * 0.08, 1.07, 0.365]),
    ]),
    // The snout. The mouth and the teeth are behind the lower jaw until he opens it.
    block(BONE.head, SKIN, [0.31, 0.09, 0.2], [0, 1.135, 0.3]),
    block(BONE.jaw, SKIN, [0.33, 0.09, 0.28], [0, 1.045, 0.27]),
    block(BONE.jaw, MOUTH, [0.26, 0.09, 0.22], [0, 1.125, 0.25]),
  ]
}

/** The left arm and the left leg. */
function limbs(): BufferGeometry[] {
  const { shoulder, elbow, wrist, hip, knee, ankle } = JOINTS
  const { along, inward } = KONG_ARM
  // A point of the hand: how far out from the wrist, toward the palm, and to the side of the thumb.
  const hand = (out: number, bend: number, thumb = 0): Vec => [wrist[0] + along[0] * out + inward[0] * bend, wrist[1] + along[1] * out + inward[1] * bend, wrist[2] + thumb]
  return [
    limb(BONE.leftUpperArm, FUR, between(shoulder, elbow, -0.24), between(shoulder, elbow, 1.08), [0.27, 0.27], [0.18, 0.18]),
    // The forearm gets thicker toward the hand.
    limb(BONE.leftForearm, DARK_FUR, between(elbow, wrist, -0.12), between(elbow, wrist, 1.02), [0.19, 0.19], [0.25, 0.25]),
    limb(BONE.leftHand, SKIN, hand(-0.02, 0.005), hand(0.12, 0.005), [0.13, 0.19], [0.14, 0.2]),
    // The fingers are one block, bent inward, so that they hold an edge.
    limb(BONE.leftHand, SKIN, hand(0.095, -0.035), hand(0.095, 0.115), [0.09, 0.21], [0.075, 0.19]),
    limb(BONE.leftHand, SKIN, hand(0.03, 0.03, 0.1), hand(0.07, 0.1, 0.115), [0.06, 0.06], [0.05, 0.05]),
    limb(BONE.leftThigh, FUR, between(hip, knee, -0.2), between(hip, knee, 1.12), [0.22, 0.24], [0.18, 0.19]),
    limb(BONE.leftShin, DARK_FUR, between(knee, ankle, -0.15), between(knee, ankle, 1.05), [0.17, 0.17], [0.15, 0.16]),
    block(BONE.leftFoot, SKIN, [0.17, 0.085, 0.29], [ankle[0], 0.0425, ankle[2] + 0.065]),
  ]
}

/** The same block on the right side of the body. The bones of the right side come right after those of the left side. */
function mirrored(left: BufferGeometry): BufferGeometry {
  const right = left.clone()
  for (const name of ['position', 'normal']) {
    const values = right.getAttribute(name)
    for (let i = 0; i < values.count; i++) values.setX(i, -values.getX(i))
    // In a mirror, the corners of a triangle go around the other way. So two of them change places.
    for (let i = 0; i < values.count; i += 3) {
      const [x, y, z] = [values.getX(i), values.getY(i), values.getZ(i)]
      values.setXYZ(i, values.getX(i + 1), values.getY(i + 1), values.getZ(i + 1))
      values.setXYZ(i + 1, x, y, z)
    }
  }
  const bones = right.getAttribute('skinIndex')
  for (let i = 0; i < bones.count; i++) bones.setX(i, bones.getX(i) + 1)
  return right
}

/** All of him in one shape, with the bone that moves each block. */
export function buildKong(): BufferGeometry {
  const left = limbs()
  return mergeGeometries([...body(), ...head(), ...left, ...left.map(mirrored)])
}
