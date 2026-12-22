import { Matrix4, Quaternion, Vector3 } from 'three'
import { BONE, BONES, JOINTS, KONG_ARM, KONG_LEG, type Vec } from './kongBones.ts'
import type { Building, CityLayout } from './layout.ts'

/**
 * Easter egg: King Kong climbs the highest building of the city, if the file is
 * really too long. Kong.tsx draws him.
 */

/** He only comes for a file with more lines than this. */
export const KONG_LINES = 5000

export const KONG = {
  label: 'King Kong',
  why: 'This is the highest building in the city, and its file has more than 5,000 lines. Make the file shorter, and King Kong goes away.',
}

/** Kinds that always have the same height, or are never high. */
const NOT_A_TOWER = new Set<Building['kind']>(['docs', 'config', 'generated', 'asset'])
/** Kinds with a flat roof and nothing on it. The others carry a pylon, a crane and so on (see props.ts). */
const FREE_ROOF = new Set<Building['kind']>(['code', 'style'])

/** The building he climbs. Null when the highest building has 5,000 lines or fewer. */
export function kongTower({ buildings }: Pick<CityLayout, 'buildings'>): Building | null {
  let highest: Building | null = null
  for (const building of buildings) {
    if (building.landmark || building.dotted || NOT_A_TOWER.has(building.kind)) continue
    if (!highest || building.height > highest.height || (building.height === highest.height && (building.lines ?? 0) > (highest.lines ?? 0))) highest = building
  }
  return highest && (highest.lines ?? 0) > KONG_LINES ? highest : null
}

export type KongClimb = {
  /** How big he is: city units for one unit of his shape, which is about 1.35 units tall. */
  size: number
  /** How many steps he goes up, and down again. */
  steps: number
  /** Half the width and the depth of the tower, in units of his size. */
  halfWidth: number
  depth: number
  /** The roof is free, so he can stand on it. If something else is there, he hangs on at the edge. */
  onRoof: boolean
}

/** Hand over hand: no more steps than this. */
const MOST_STEPS = 10
/** How far one step takes him, in units of his size. */
const STEP = 0.26
const STEP_SECONDS = 0.62
/** Pulling himself up onto the roof, or letting himself down again. */
const PULL_SECONDS = 2.1
const TURN_SECONDS = 1.3
/** Everything he does at the top while he looks at the city. */
const SHOW_SECONDS = 7.4
const REST_SECONDS = 0.8
/** How far his feet are below the roof when his hands have reached the last hold. */
const LAST_HOLD = 1.36
/** On a tower that is wider than this he holds the front wall. Around a narrower one he puts his hands on both sides. */
const WIDEST_HUG = 0.36

/**
 * How big he is on this tower, and how far he climbs. He is much wider than the
 * tower, so that he can be seen from far away. He never goes lower than the
 * roofs around the tower, because he would climb through them.
 */
export function planClimb(tower: Building, buildings: readonly Building[]): KongClimb {
  const top = tower.baseY + tower.height
  for (let size = Math.min(tower.width * 3.5, tower.height * 0.3); ; size *= 0.85) {
    let clear = tower.baseY
    for (const other of buildings) {
      if (other === tower) continue
      const beside = Math.abs(other.x - tower.x) - other.width / 2 < size * 0.75
      const inFront = other.z + other.depth / 2 > tower.z && other.z - other.depth / 2 - (tower.z + tower.depth / 2) < size * 0.6
      if (beside && inFront) clear = Math.max(clear, other.baseY + other.height)
    }
    const steps = Math.min(MOST_STEPS, Math.floor(((top - clear) / size - LAST_HOLD) / STEP))
    if (steps >= 3 || size < 1) return { size, steps: Math.max(steps, 1), halfWidth: tower.width / 2 / size, depth: tower.depth / size, onRoof: FREE_ROOF.has(tower.kind) }
  }
}

/** How far below the roof he goes, in city units. */
export const climbDepth = ({ size, steps }: KongClimb) => (LAST_HOLD + steps * STEP) * size

/** Where each of his bones is, and how it is turned. In the order of kongBones.ts. */
export type KongPose = { places: Vector3[]; turns: Quaternion[] }

export function createKongPose(): KongPose {
  return { places: Array.from({ length: BONES }, () => new Vector3()), turns: Array.from({ length: BONES }, () => new Quaternion()) }
}

function smooth(t: number): number {
  const u = Math.min(Math.max(t, 0), 1)
  return u * u * u * (u * (u * 6 - 15) + 10)
}
/** How far along a stretch of time is, from 0 to 1. */
const share = (clock: number, from: number, to: number) => smooth((clock - from) / (to - from))
/** Goes up over the first `edge` seconds of a stretch, and down again over the last ones. */
const during = (clock: number, from: number, to: number, edge: number) => share(clock, from, from + edge) * (1 - share(clock, to - edge, to))

/** The place of a hand or foot, and how it is turned. */
type Grip = { at: Vector3; turn: Quaternion }
const grip = (): Grip => ({ at: new Vector3(), turn: new Quaternion() })
const basis = new Matrix4()
const sideways = new Vector3()

/** Turns something so that its length points along `length` and its front along `front`. */
function facing(target: Quaternion, length: Vector3, front: Vector3): Quaternion {
  const y = scratchA.copy(length).normalize()
  sideways.crossVectors(y, front).normalize()
  const z = scratchB.crossVectors(sideways, y)
  return target.setFromRotationMatrix(basis.makeBasis(sideways, y, z))
}
const scratchA = new Vector3()
const scratchB = new Vector3()
const vector = ([x, y, z]: Vec, side = 1) => new Vector3(x * side, y, z)

/** How the bones are turned in the shape as it is built. A bone turns from there. */
const AS_BUILT = (() => {
  const front = new Vector3(0, 0, 1)
  return [1, -1].map((side) => {
    const between = (from: Vec, to: Vec) => vector(to, side).sub(vector(from, side))
    const undo = (length: Vector3) => facing(new Quaternion(), length, front).invert()
    return {
      arm: undo(between(JOINTS.shoulder, JOINTS.elbow)),
      thigh: undo(between(JOINTS.hip, JOINTS.knee)),
      shin: undo(between(JOINTS.knee, JOINTS.ankle)),
    }
  })
})()

/**
 * Everything is worked out in the space of the tower, in units of his size: the
 * middle of the front edge of the roof is 0, +z goes into the tower, and he
 * faces +z while he climbs. So +x is on his left.
 */
type Frame = { hips: Vector3; bodyTurn: Quaternion; twist: number; bend: number; lookUp: number; lookAside: number; jaw: number; hands: [Grip, Grip]; feet: [Grip, Grip]; elbows: number; knees: number }

const turnX = new Quaternion()
const turnY = new Quaternion()
const X = new Vector3(1, 0, 0)
const Y = new Vector3(0, 1, 0)

/** The height of a hold, counted from his feet at the start of the climb. Hands and feet move in turn: left hand with right foot. */
function holdAt(done: number, turn: 0 | 1, low: number): { height: number; lift: number } {
  const step = Math.floor(done)
  const moved = Math.floor((step + 1 - turn) / 2)
  const from = low + turn * STEP + moved * 2 * STEP
  const moving = step >= 0 && step % 2 === turn
  // `moved` counts the moves that are over. For the one that is going on, that is one fewer.
  const start = moving ? low + turn * STEP + ((step - turn) / 2) * 2 * STEP : from
  if (!moving) return { height: start, lift: 0 }
  const t = smooth((done - step) / 0.62)
  return { height: start + 2 * STEP * t, lift: Math.sin(Math.PI * t) }
}

/** While he climbs he leans back a little, or his snout would go into the wall. */
const CLIMB_LEAN = -0.17
const HAND_LOW = 1.05
const FOOT_LOW = 0.1

/** Fills in where his hands and feet are while he hangs on the tower. */
function climbing(frame: Frame, climb: KongClimb, done: number): void {
  const { steps, halfWidth } = climb
  const hugs = halfWidth < WIDEST_HUG
  const start = -LAST_HOLD - steps * STEP
  const step = Math.floor(done)
  // He pulls himself up while the next hand is already holding on.
  const body = start + (step + share(done - step, 0.22, 1)) * STEP
  const sway = Math.sin(done * Math.PI) * 0.035
  frame.hips.set(-sway, body + 0.5, -0.34)
  frame.bodyTurn.setFromAxisAngle(X, CLIMB_LEAN).multiply(turnY.setFromAxisAngle(Y, sway * 1.6))
  frame.twist = 0
  frame.bend = 0
  frame.lookUp = 0.24
  frame.lookAside = sway * 4
  frame.jaw = 0
  frame.elbows = 0
  frame.knees = 0
  for (const side of [0, 1] as const) {
    const out = side === 0 ? 1 : -1
    const hand = holdAt(done, side, HAND_LOW)
    const foot = holdAt(done, side === 0 ? 1 : 0, FOOT_LOW)
    if (hugs) {
      frame.hands[side].at.set(out * (halfWidth + 0.055 + hand.lift * 0.07), start + hand.height, 0.05 - hand.lift * 0.12)
      facing(frame.hands[side].turn, scratchC.set(0, 0.35, 0.94), scratchD.set(0, 0.94, -0.35))
      frame.feet[side].at.set(out * (halfWidth + 0.075 + foot.lift * 0.06), start + foot.height, -0.06 - foot.lift * 0.1)
      facing(frame.feet[side].turn, scratchC.set(0, 0.45, 0.9), scratchD.set(out, 0, 0))
    } else {
      frame.hands[side].at.set(out * 0.4, start + hand.height, -0.07 - hand.lift * 0.12)
      facing(frame.hands[side].turn, scratchC.set(0, 1, 0), scratchD.set(-out, 0, 0))
      frame.feet[side].at.set(out * 0.3, start + foot.height, -0.09 - foot.lift * 0.1)
      facing(frame.feet[side].turn, scratchC.set(out * 0.3, 1, 0.1), scratchD.set(0, 0, -1))
    }
  }
}
const scratchC = new Vector3()
const scratchD = new Vector3()

/** Moves a grip a share of the way to another one. In between it can be lifted. */
function toward(from: Grip, at: Vector3, turn: Quaternion, amount: number, liftY = 0, liftZ = 0): void {
  from.at.lerp(at, amount)
  from.at.y += liftY * Math.sin(Math.PI * amount)
  from.at.z += liftZ * Math.sin(Math.PI * amount)
  from.turn.slerp(turn, amount)
}

/** A point that belongs to his body, for hands that are not holding anything. */
function onBody(frame: Frame, x: number, y: number, z: number): Vector3 {
  return scratchE.set(x, y - JOINTS.pelvis[1], z).applyQuaternion(frame.bodyTurn).add(frame.hips)
}
const scratchE = new Vector3()
const looseTurn = new Quaternion()
function loose(frame: Frame, length: Vector3, front: Vector3): Quaternion {
  return facing(looseTurn, length, front).premultiply(frame.bodyTurn)
}

/** Hands and feet from the wall to the top: `pull` is how far he is on the roof, `turned` how far he has turned to the city. */
function gettingUp(frame: Frame, climb: KongClimb, pull: number, turned: number): void {
  const { halfWidth, depth, onRoof } = climb
  if (onRoof) {
    const middle = Math.min(depth / 2, 0.42)
    const stance = Math.min(0.17, Math.max(halfWidth - 0.05, 0.1))
    // Up along the wall first, then over the edge.
    const up = share(pull, 0, 0.72)
    const over = share(pull, 0.34, 0.96)
    const crouch = 0.13 * Math.sin(Math.PI * share(pull, 0.45, 1)) + 0.05
    frame.hips.lerp(scratchC.set(0, 0.5 - crouch, frame.hips.z), up)
    frame.hips.z += (middle - frame.hips.z) * over
    turnX.setFromAxisAngle(X, CLIMB_LEAN + 0.62 * Math.sin(Math.PI * share(pull, 0.15, 1)) + (0.04 - CLIMB_LEAN) * over)
    // He turns on the spot, with small steps.
    const angle = turned * Math.PI
    frame.bodyTurn.copy(turnY.setFromAxisAngle(Y, angle)).multiply(turnX)
    frame.lookUp += (0.05 - frame.lookUp) * over
    frame.lookAside *= 1 - over
    for (const side of [0, 1] as const) {
      const out = side === 0 ? 1 : -1
      // First the hands go to the edge of the roof and press down on it.
      const press = share(pull, side * 0.1, 0.24 + side * 0.1)
      const edge = Math.min(halfWidth + 0.02, 0.36)
      facing(looseTurn, scratchC.set(-out * 0.25, -0.15, 1), scratchD.set(-out, 0, -0.25))
      toward(frame.hands[side], scratchE.set(out * edge, 0.07, 0.04), looseTurn, press, 0.05, -0.08)
      // Then one foot after the other comes up.
      const stepUp = share(pull, 0.34 + side * 0.2, 0.68 + side * 0.24)
      const swing = angle + 0.32 * Math.sin(Math.PI * 2 * turned) * (side === 0 ? 1 : -1)
      const footX = Math.cos(swing) * out * stance
      const footZ = middle - Math.sin(swing) * out * stance
      facing(looseTurn, scratchC.set(Math.sin(swing) + Math.cos(swing) * out * 0.3, 0, Math.cos(swing) - Math.sin(swing) * out * 0.3), scratchD.set(0, 1, 0))
      const lift = 0.06 * Math.max(0, Math.sin(Math.PI * 2 * turned + (side === 0 ? 0 : Math.PI)))
      toward(frame.feet[side], scratchE.set(footX, 0.085 + lift, footZ), looseTurn, stepUp, 0.12, -0.16)
      // The hands let go and hang at his sides, on their knuckles.
      const letGo = share(pull, 0.6 + side * 0.08, 0.98)
      const rest = onBody(frame, out * 0.46, 0.44, 0.13)
      toward(frame.hands[side], rest, loose(frame, scratchC.set(out * 0.12, -1, 0.1), scratchD.set(0, 0.1, 1)), letGo, 0.04, 0)
    }
    frame.elbows = share(pull, 0.6, 1)
    frame.knees = share(pull, 0.4, 0.95)
    return
  }
  // Something stands on the roof. He holds on with his left hand and foot, and swings out like a door to look at the city.
  frame.hips.lerp(scratchC.set(0.02, frame.hips.y - 0.05, -0.38), turned)
  frame.bodyTurn.premultiply(turnY.setFromAxisAngle(Y, turned * -1.75))
  frame.twist = -0.6 * turned
  frame.lookAside += (-0.55 - frame.lookAside) * turned
  frame.lookUp *= 1 - turned
  facing(looseTurn, scratchC.set(-0.25, -0.15, 1), scratchD.set(-1, 0, -0.25))
  toward(frame.hands[0], scratchE.set(Math.min(halfWidth, 0.34), 0.05, 0.03), looseTurn, share(pull, 0, 0.5), 0.04, -0.06)
  toward(frame.hands[1], onBody(frame, -0.46, 0.5, 0.05), loose(frame, scratchC.set(-0.2, -1, 0.1), scratchD.set(0, 0.1, 1)), turned)
  toward(frame.feet[1], onBody(frame, -0.24, 0.13, 0.06), loose(frame, scratchC.set(-0.2, -0.55, 0.8), scratchD.set(0, 0.8, 0.55)), turned)
}

/** What he does while he looks at the city: he roars with his arms up, beats his chest, and roars again. */
function showing(frame: Frame, climb: KongClimb, clock: number, still: boolean): void {
  const strong = still ? 1 : Math.max(during(clock, 0.1, 2.3, 0.55), during(clock, 5, SHOW_SECONDS - 0.1, 0.55))
  const beating = still ? 0 : during(clock, 2.1, 5.2, 0.45)
  const roar = still ? 1 : Math.max(during(clock, 0.45, 2.2, 0.3), during(clock, 5.35, SHOW_SECONDS - 0.35, 0.3))
  const shake = still ? 0 : Math.sin(clock * 34) * 0.018 * roar
  const breath = still ? 0 : Math.sin(clock * 2.6) * 0.012
  // His chest comes out when he roars.
  frame.bend += -0.2 * strong + 0.05 * beating
  frame.hips.y += 0.045 * strong - 0.035 * beating + breath
  // He leans back when he roars, but keeps his face to the city: from below, his snout would hide his eyes.
  frame.lookUp += 0.02 * roar - 0.12 * beating
  frame.lookAside += shake + (still ? 0.12 : 0.5 * Math.sin(clock * 1.7) * roar * 0.5)
  frame.jaw = Math.max(roar, 0.35 * beating)
  for (const side of climb.onRoof ? ([0, 1] as const) : ([1] as const)) {
    const out = side === 0 ? 1 : -1
    const wave = still ? 0 : 0.03 * Math.sin(clock * 9 + side * 1.3)
    toward(frame.hands[side], onBody(frame, out * (0.6 + wave), 1.34 + wave, 0.1), loose(frame, scratchC.set(-out * 0.12, 1, 0.12), scratchD.set(-out, 0, 0)), strong)
    // Left, right, left, right: out slowly, in fast.
    const beat = (clock * 2.6 + side * 0.5) % 1
    const away = beat < 0.62 ? smooth(beat / 0.62) : 1 - ((beat - 0.62) / 0.38) ** 2
    const fist = onBody(frame, out * (0.235 + 0.12 * away), 0.85 + 0.05 * away, 0.33 + 0.17 * away)
    toward(frame.hands[side], fist, loose(frame, scratchC.set(-out, 0.1, 0.05), scratchD.set(0, 1, 0)), beating)
  }
}

const bone = {
  up: new Vector3(),
  joint: new Vector3(),
  way: new Vector3(),
  pole: new Vector3(),
  chest: new Vector3(),
  chestTurn: new Quaternion(),
}

/**
 * Bends an arm or a leg so that its end is at the target: two bones and the
 * place where they start leave only the direction of the elbow or knee open,
 * and `pole` says which way that points.
 */
function reachFor(pose: KongPose, first: number, start: Vector3, end: Grip, pole: Vector3, upper: number, lower: number, undoUpper: Quaternion, undoLower: Quaternion, backwards: boolean): void {
  const second = first + 2
  const { way, joint } = bone
  way.subVectors(end.at, start)
  const far = Math.max(way.length(), 1e-4)
  way.divideScalar(far)
  // An arm that is too short stops before it is quite straight, so the elbow never snaps.
  const most = (upper + lower) * 0.995
  const length = Math.min(Math.max(far, Math.abs(upper - lower) + 0.02), most)
  const alongUpper = (upper * upper - lower * lower + length * length) / (2 * length)
  const aside = Math.sqrt(Math.max(upper * upper - alongUpper * alongUpper, 0))
  pole.addScaledVector(way, -pole.dot(way)).normalize()
  joint.copy(start).addScaledVector(way, alongUpper).addScaledVector(pole, aside)
  const hold = pose.places[first + 4].copy(start).addScaledVector(way, length)
  // Elbows point back and knees point forward.
  const front = scratchD.copy(pole).multiplyScalar(backwards ? -1 : 1)
  pose.places[first].copy(start)
  facing(pose.turns[first], bone.up.subVectors(joint, start), front).multiply(undoUpper)
  pose.places[second].copy(joint)
  facing(pose.turns[second], bone.up.subVectors(hold, joint), front).multiply(undoLower)
}

const frame: Frame = { hips: new Vector3(), bodyTurn: new Quaternion(), twist: 0, bend: 0, lookUp: 0, lookAside: 0, jaw: 0, hands: [grip(), grip()], feet: [grip(), grip()], elbows: 0, knees: 0 }
const look = new Quaternion()

/**
 * What he does at a moment: climb the front of the tower, pull himself onto the
 * roof, turn to the city, roar and beat his chest, and climb down again. `time`
 * is null when the animation is off. Then he stands at the top and roars.
 */
export function kongPose(time: number | null, climb: KongClimb, pose: KongPose): KongPose {
  const { steps } = climb
  const climbSeconds = steps * STEP_SECONDS
  const topSeconds = PULL_SECONDS * 2 + TURN_SECONDS * 2 + SHOW_SECONDS
  const still = time === null
  const clock = still ? 0 : Math.max(time, 0) % (climbSeconds * 2 + topSeconds + REST_SECONDS)
  // He comes down the way he went up.
  const back = climbSeconds * 2 + topSeconds - clock
  const there = still ? Infinity : Math.min(clock, Math.max(back, 0))
  const pull = smoothless((there - climbSeconds) / PULL_SECONDS)
  const turned = smooth((there - climbSeconds - PULL_SECONDS) / TURN_SECONDS)
  climbing(frame, climb, Math.min(there / STEP_SECONDS, steps))
  if (pull > 0) gettingUp(frame, climb, pull, turned)
  if (turned > 0) showing(frame, climb, clock - climbSeconds - PULL_SECONDS - TURN_SECONDS, still)

  const { places, turns } = pose
  const { hips, bodyTurn } = frame
  places[BONE.pelvis].copy(hips)
  turns[BONE.pelvis].copy(bodyTurn)
  const chest = places[BONE.chest].set(0, JOINTS.chest[1] - JOINTS.pelvis[1], 0).applyQuaternion(bodyTurn).add(hips)
  const chestTurn = turns[BONE.chest].copy(bodyTurn).multiply(turnY.setFromAxisAngle(Y, frame.twist)).multiply(turnX.setFromAxisAngle(X, frame.bend))
  const onChest = (target: Vector3, [x, y, z]: Vec, side = 1) => target.set((x - JOINTS.chest[0]) * side, y - JOINTS.chest[1], z - JOINTS.chest[2]).applyQuaternion(chestTurn).add(chest)
  onChest(places[BONE.head], JOINTS.neck)
  const headTurn = turns[BONE.head].copy(chestTurn).multiply(look.setFromAxisAngle(Y, frame.lookAside)).multiply(turnX.setFromAxisAngle(X, -frame.lookUp))
  places[BONE.jaw].set(JOINTS.jaw[0] - JOINTS.neck[0], JOINTS.jaw[1] - JOINTS.neck[1], JOINTS.jaw[2] - JOINTS.neck[2]).applyQuaternion(headTurn).add(places[BONE.head])
  turns[BONE.jaw].copy(headTurn).multiply(turnX.setFromAxisAngle(X, 0.5 * frame.jaw))

  for (const side of [0, 1] as const) {
    const out = side === 0 ? 1 : -1
    const shoulder = onChest(scratchE, JOINTS.shoulder, out)
    // While he climbs, the elbows point out and down. On the roof they point back.
    bone.pole.set(out * (1 - 0.35 * frame.elbows), -0.45 - 0.1 * frame.elbows, -0.35 - 0.5 * frame.elbows).applyQuaternion(chestTurn)
    reachFor(pose, BONE.leftUpperArm + side, shoulder, frame.hands[side], bone.pole, KONG_ARM.upper, KONG_ARM.fore, AS_BUILT[side].arm, AS_BUILT[side].arm, true)
    turns[BONE.leftHand + side].copy(frame.hands[side].turn).multiply(AS_BUILT[side].arm)

    const hip = scratchE.set(JOINTS.hip[0] * out, JOINTS.hip[1] - JOINTS.pelvis[1], JOINTS.hip[2]).applyQuaternion(bodyTurn).add(hips)
    bone.pole.set(out * (1 - 0.4 * frame.knees), 0.25 - 0.2 * frame.knees, 0.1 + 0.9 * frame.knees).applyQuaternion(bodyTurn)
    reachFor(pose, BONE.leftThigh + side, hip, frame.feet[side], bone.pole, KONG_LEG.thigh, KONG_LEG.shin, AS_BUILT[side].thigh, AS_BUILT[side].shin, false)
    turns[BONE.leftFoot + side].copy(frame.feet[side].turn).multiply(FOOT_AS_BUILT)
  }
  return pose
}

const smoothless = (t: number) => Math.min(Math.max(t, 0), 1)
/** A foot points forward along +z, with its top up. */
const FOOT_AS_BUILT = facing(new Quaternion(), new Vector3(0, 0, 1), new Vector3(0, 1, 0)).invert()
