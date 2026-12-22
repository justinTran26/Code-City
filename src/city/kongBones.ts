/** A point or a direction. */
export type Vec = [x: number, y: number, z: number]

/**
 * King Kong's skeleton, as he is built: standing on y = 0, facing +z, with
 * his arms held out to the sides. Only the left side is listed (+x). The right
 * side is its mirror image.
 */

/** The place of each bone in the skeleton. A bone of the right side comes right after its left one. */
export const BONE = {
  pelvis: 0,
  chest: 1,
  head: 2,
  jaw: 3,
  leftUpperArm: 4,
  rightUpperArm: 5,
  leftForearm: 6,
  rightForearm: 7,
  leftHand: 8,
  rightHand: 9,
  leftThigh: 10,
  rightThigh: 11,
  leftShin: 12,
  rightShin: 13,
  leftFoot: 14,
  rightFoot: 15,
} as const
export const BONES = 16

const shoulder: Vec = [0.31, 0.94, 0]
/** The arms point out and a little down. `inward` is where the palms look. */
const along: Vec = [0.943, -0.333, 0]
export const KONG_ARM = { along, inward: [-0.333, -0.943, 0] as Vec, upper: 0.35, fore: 0.33 }
const reach = (length: number): Vec => [shoulder[0] + along[0] * length, shoulder[1] + along[1] * length, shoulder[2]]

const hip: Vec = [0.15, 0.46, -0.01]
const knee: Vec = [0.21, 0.265, 0.05]
const ankle: Vec = [0.225, 0.085, 0]

export const JOINTS = {
  pelvis: [0, 0.5, 0] as Vec,
  chest: [0, 0.62, 0] as Vec,
  neck: [0, 1.06, 0.02] as Vec,
  jaw: [0, 1.075, 0.11] as Vec,
  shoulder,
  elbow: reach(KONG_ARM.upper),
  wrist: reach(KONG_ARM.upper + KONG_ARM.fore),
  hip,
  knee,
  ankle,
}

const between = (a: Vec, b: Vec) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
export const KONG_LEG = { thigh: between(hip, knee), shin: between(knee, ankle) }

const right = ([x, y, z]: Vec): Vec => [-x, y, z]
/** Where each bone starts, in the order of BONE. Each one turns around this point. */
export const BONE_STARTS: readonly Vec[] = [
  JOINTS.pelvis,
  JOINTS.chest,
  JOINTS.neck,
  JOINTS.jaw,
  ...[JOINTS.shoulder, JOINTS.elbow, JOINTS.wrist, JOINTS.hip, JOINTS.knee, JOINTS.ankle].flatMap((start) => [start, right(start)]),
]
