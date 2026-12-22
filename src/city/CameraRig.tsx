import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, type Ref } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Spherical, Vector3, type PerspectiveCamera } from 'three'
import { announceCameraView, cameraView } from './cameraView.ts'
import { clampToCity, groundHit, isArrowKey, keyAction, moveDirection, type NavAction } from './navigation.ts'
import { frameNow, wholeFrame } from './frameNow.ts'
import { type Frame } from './framing.ts'
import { HOME_DIRECTION, homeDistance, nearestDrawn } from './view.ts'
import { frameStep } from './cityClock.ts'

/** What the rest of the app can ask the camera to do. */
export type CameraApi = {
  /**
   * Glide to look at something. A building is seen from its front, a folder from the current compass direction.
   * With `fromFront` a folder is seen from the front of the city too. Names on the ground then read the right way up.
   */
  flyTo: (aim: CameraAim, fromFront?: boolean) => void
  /** The panels over the city have changed (see framing.ts), so what is looked at must move to the new middle. */
  reframe: () => void
  /** Glide back to the view of the whole city. */
  home: () => void
  /** Look at another point on the ground from the same height and angle. Glides there, or jumps while being dragged. */
  moveTo: (x: number, z: number, glide: boolean) => void
  /** Step closer (a factor below 1) or further away (above 1). */
  zoomBy: (factor: number) => void
  /** Turn around the point being looked at, in radians. Positive turns the city clockwise. */
  turnBy: (radians: number) => void
  /** Switch between looking straight down, like a map, and the usual tilted view. */
  toggleTopDown: () => void
  /** Return to the view before the last flight. */
  back: () => void
}

/** A point to look at and how far away to stand. */
export type CameraFocus = {
  target: [x: number, y: number, z: number]
  distance: number
  /** How steeply to look down, in radians above the horizon. Low things need a steeper look, over their neighbors. */
  elevation?: number
  /** The compass direction to arrive looking from. 0 is from the front of the city. */
  theta?: number
}

/** Works out where to look, given the part of the window that is free and the compass direction the camera would arrive from. */
export type CameraAim = (frame: Frame, theta: number) => CameraFocus

/** The parts of drei's OrbitControls this file uses. */
type Controls = {
  target: Vector3
  update: () => void
  addEventListener: (type: 'start' | 'change', listener: () => void) => void
  removeEventListener: (type: 'start' | 'change', listener: () => void) => void
}

/**
 * A camera pose: the point being looked at, plus where the camera is relative
 * to it as a distance and two angles (a "spherical" position). Flights blend
 * the distance and angles rather than the raw position, so the camera swings
 * around its subject in an arc instead of cutting straight through buildings.
 */
type Pose = { target: Vector3; orbit: Spherical }

type Flight = {
  from: Pose
  to: Pose
  /** How much to pull back mid-flight, for long trips across the city. */
  hop: number
  elapsedMs: number | null // null until the first drawn frame
  durationMs: number
  ease: (t: number) => number
  /**
   * If the user takes over part-way, jump to the end first. Used for the
   * opening shot, which would otherwise leave the city half-turned and far away.
   */
  settle?: boolean
}

const HOME_THETA = new Spherical().setFromVector3(new Vector3(...HOME_DIRECTION)).theta
export const FLY_ELEVATION = 0.62 // radians above the horizon when looking at a folder. For a building, see facing.ts
const INTRO_MS = 3800
// The idle sway: this far to each side (in radians, about 10 degrees), once every 50 seconds.
const SWAY_ANGLE = 0.18
const SWAY_SECONDS = 50
const UP = new Vector3(0, 1, 0)
/** Looking down more steeply than this (in radians from straight down) counts as the top view. */
const TOP_VIEW_BELOW = 0.35
const TOP_VIEW_ANGLE = 0.06
const MOST_HISTORY = 30
// Keyboard speeds. Moving is measured in "distances to the ground" a second, so it feels the same at every zoom.
const KEY_MOVE = 0.9
const KEY_TURN = 1.3 // radians a second
const KEY_TILT = 0.9
/** As low as the camera goes, in radians from straight down: just above the ground. */
const LOWEST_VIEW = Math.PI / 2 - 0.05
const KEY_ZOOM = 1.4 // halves or doubles the distance in about half a second
const KEY_FAST = 2.5 // with Shift held
const KEY_RESPONSE = 12 // how quickly the camera picks up and loses speed
const TAP_MS = 130 // a tapped key counts as held for at least this long

function homePose(citySize: number, viewport: { width: number; height: number }): Pose {
  const orbit = new Spherical().setFromVector3(new Vector3(...HOME_DIRECTION))
  // With a panel open there is less room for the city, so it is seen from further away.
  const { width, height } = frame()
  orbit.radius = homeDistance(citySize, { width: viewport.width * width, height: viewport.height * height }) / height
  return { target: new Vector3(0, 0, 0), orbit }
}

/** The part of the window that is free now. */
const frame = () => frameNow.current ?? wholeFrame()

function focusPose(aim: CameraAim, arriving: number): Pose {
  const { target, distance, elevation = FLY_ELEVATION, theta = arriving } = aim(frame(), arriving)
  return { target: new Vector3(...target), orbit: new Spherical(distance, Math.PI / 2 - elevation, theta) }
}

/** How quickly the picture slides to a new middle when a panel opens or closes. It settles in about half a second. */
const SLIDE = 9

/** Slow start, slow stop, with no sudden change of speed anywhere ("smootherstep"). Used for flights. */
function easeInOut(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10)
}

/** Starts at full speed and glides to a stop. Used for the opening shot, which begins already in motion. */
function easeOut(t: number): number {
  return 1 - (1 - t) ** 4
}

const offset = new Vector3()
const blendedTarget = new Vector3()
const blendedOrbit = new Spherical()
const orbitNow = new Spherical()
const sight = new Vector3()

function applyPose(camera: PerspectiveCamera, controls: Controls, target: Vector3, orbit: Spherical) {
  controls.target.copy(target)
  camera.position.copy(target).add(offset.setFromSpherical(orbit))
  controls.update()
}

/**
 * Owns the camera: sets the opening view for each city and runs the
 * "fly to" animations. Renders nothing itself.
 */
type CameraRigProps = {
  citySize: number
  /** How tall the tallest building can be. */
  maxHeight: number
  /** The nearest and furthest the camera may be from what it looks at. */
  minDistance: number
  maxDistance: number
  animate: boolean
  /** False while something else (the guided tour) is using the arrow keys. */
  arrowKeys: boolean
  /** Called when the user moves the camera with the keyboard, the minimap or its buttons. */
  onUserMove: () => void
  /** Sway gently from side to side while nothing else is moving the camera. */
  drift: boolean
  /** Where the opening shot should end. Null means the view of the whole city. */
  opening: CameraAim | null
  ref: Ref<CameraApi>
}

export function CameraRig({ citySize, maxHeight, minDistance, maxDistance, animate, arrowKeys, onUserMove, drift, opening, ref }: CameraRigProps) {
  // `getThree()` returns the live camera, controls and canvas size when called.
  const getThree = useThree((state) => state.get)
  // Subscribed separately because the controls appear one render after the canvas.
  const controlsReady = useThree((state) => state.controls !== null)
  const flight = useRef<Flight | null>(null)
  // Read through a ref, so switching animation on or off does not restart the opening shot.
  const animateRef = useRef(animate)
  const openingRef = useRef(opening)
  const driftRef = useRef(drift)
  const arrowKeysRef = useRef(arrowKeys)
  const onUserMoveRef = useRef(onUserMove)
  const limits = useRef({ min: minDistance, max: maxDistance })
  const swayTime = useRef(0)
  useLayoutEffect(() => {
    animateRef.current = animate
    openingRef.current = opening
    driftRef.current = drift
    arrowKeysRef.current = arrowKeys
    onUserMoveRef.current = onUserMove
    limits.current = { min: minDistance, max: maxDistance }
  }, [animate, opening, drift, arrowKeys, onUserMove, minDistance, maxDistance])

  // The same actions the rest of the app gets, for the keyboard to use.
  const api = useRef<CameraApi | null>(null)
  // Earlier views, so "Go back" can undo a flight.
  const history = useRef<Pose[]>([])
  // The keys held down right now, and how fast the camera is moving because of them.
  const held = useRef(new Set<NavAction>())
  const fast = useRef(false)
  const speed = useRef({ x: 0, z: 0, turn: 0, tilt: 0, zoom: 0 })
  // The last view sent to the minimap, to tell when it has changed.
  const reported = useRef({ position: new Vector3(NaN, 0, 0), target: new Vector3(), width: 0, height: 0, shiftX: 0, shiftY: 0 })
  // How far what is being looked at is from the middle of the window, in pixels, and how fast that is changing.
  const slide = useRef({ x: 0, y: 0, speedX: 0, speedY: 0 })

  useImperativeHandle(ref, () => {
    const live = () => {
      const { camera, controls } = getThree()
      return controls ? { camera: camera as PerspectiveCamera, controls: controls as unknown as Controls } : null
    }
    const poseNow = (camera: PerspectiveCamera, controls: Controls): Pose => ({
      target: controls.target.clone(),
      orbit: new Spherical().setFromVector3(camera.position.clone().sub(controls.target)),
    })
    /** Where the camera is heading: the end of the flight in progress, or where it is now. Lets quick clicks add up. */
    const poseAhead = (camera: PerspectiveCamera, controls: Controls): Pose => {
      const to = flight.current?.to
      return to ? { target: to.target.clone(), orbit: to.orbit.clone() } : poseNow(camera, controls)
    }
    const remember = (pose: Pose) => {
      history.current.push(pose)
      if (history.current.length > MOST_HISTORY) history.current.shift()
      cameraView.history = history.current.length
      announceCameraView()
    }

    function startFlight(to: Pose, options: { durationMs?: number; remember?: boolean; hop?: boolean } = {}) {
      const { invalidate } = getThree()
      const now = live()
      if (!now) return
      const { camera, controls } = now
      const from = poseNow(camera, controls)
      to.orbit.radius = Math.min(limits.current.max, Math.max(limits.current.min, to.orbit.radius))
      // A second click on the same thing goes nowhere, and "Go back" should not have to undo it.
      const sameSpot =
        from.target.distanceTo(to.target) < from.orbit.radius * 0.02 && Math.abs(from.orbit.radius - to.orbit.radius) < from.orbit.radius * 0.02
      if (options.remember && !sameSpot) remember({ target: from.target.clone(), orbit: from.orbit.clone() })
      if (!animateRef.current) {
        flight.current = null
        applyPose(camera, controls, to.target, to.orbit)
        invalidate()
        return
      }

      // Turn the short way round, never more than half a circle.
      const turn = to.orbit.theta - from.orbit.theta
      to.orbit.theta = from.orbit.theta + Math.atan2(Math.sin(turn), Math.cos(turn))

      const travel = from.target.distanceTo(to.target)
      flight.current = {
        from,
        to,
        hop: options.hop === false ? 0 : Math.min(0.7, travel / (from.orbit.radius + to.orbit.radius)) * 0.6,
        elapsedMs: null,
        durationMs: options.durationMs ?? Math.min(2200, Math.max(1000, 900 + (travel / citySize) * 1500)),
        ease: easeInOut,
      }
      invalidate()
    }

    /** A small change to the current view (a zoom step, a turn): quick, and not worth a place in the history. */
    function nudge(change: (pose: Pose) => void, durationMs: number) {
      const now = live()
      if (!now) return
      const to = poseAhead(now.camera, now.controls)
      change(to)
      onUserMoveRef.current()
      startFlight(to, { durationMs, hop: false })
    }

    const made: CameraApi = {
      flyTo: (aim, fromFront = false) => {
        const now = live()
        if (!now) return
        // Keep the compass direction the user is already looking from, unless asked for a different one.
        startFlight(focusPose(aim, fromFront ? HOME_THETA : poseNow(now.camera, now.controls).orbit.theta), { remember: true })
      },
      reframe: () => getThree().invalidate(),
      home: () => startFlight(homePose(citySize, getThree().size), { remember: true }),
      moveTo: (x, z, glide) => {
        const now = live()
        if (!now) return
        const spot = clampToCity(x, z, citySize)
        onUserMoveRef.current()
        if (glide) {
          const to = poseAhead(now.camera, now.controls)
          to.target.set(spot.x, 0, spot.z)
          startFlight(to, { durationMs: 550, remember: true, hop: false })
        } else {
          // Being dragged across the minimap: follow the pointer exactly, at the
          // angle and height any flight in progress was heading for.
          const to = poseAhead(now.camera, now.controls)
          flight.current = null
          applyPose(now.camera, now.controls, to.target.set(spot.x, 0, spot.z), to.orbit)
          getThree().invalidate()
        }
      },
      zoomBy: (factor) => nudge((pose) => void (pose.orbit.radius *= factor), 260),
      turnBy: (radians) => nudge((pose) => void (pose.orbit.theta += radians), 380),
      toggleTopDown: () =>
        nudge((pose) => {
          if (pose.orbit.phi < TOP_VIEW_BELOW) {
            pose.orbit.phi = Math.PI / 2 - FLY_ELEVATION
          } else {
            pose.orbit.phi = TOP_VIEW_ANGLE
            // Square the view up to the nearest side of the city, so it reads like a map and not a tilted photo.
            pose.orbit.theta = Math.round(pose.orbit.theta / (Math.PI / 2)) * (Math.PI / 2)
          }
        }, 600),
      back: () => {
        const previous = history.current.pop()
        cameraView.history = history.current.length
        announceCameraView()
        if (previous) startFlight(previous)
      },
    }
    api.current = made
    return made
  }, [citySize, getThree])

  // A new city: start high above and off to one side, then sweep down to the
  // home view while the buildings rise. With animation off, start at the home view.
  // Not re-run when the window is resized, because that would undo the user's view.
  useLayoutEffect(() => {
    const { size, invalidate } = getThree()
    const camera = getThree().camera as PerspectiveCamera
    const controls = getThree().controls as Controls | null
    camera.near = nearestDrawn(citySize, 0, 0) // as close as it gets. It moves out as the camera climbs
    camera.far = citySize * 40
    camera.updateProjectionMatrix()
    flight.current = null
    history.current = []
    cameraView.history = 0

    const home = homePose(citySize, size)
    if (!controls) {
      camera.position.setFromSpherical(home.orbit)
      camera.lookAt(0, 0, 0)
      invalidate()
      return
    }
    // The opening shot ends at the home view, or at the linked file if there is one.
    const destination = openingRef.current ? focusPose(openingRef.current, HOME_THETA) : home
    slide.current = { x: frameNow.current?.shiftX ?? 0, y: frameNow.current?.shiftY ?? 0, speedX: 0, speedY: 0 }
    if (animateRef.current) {
      const opening: Pose = {
        target: home.target.clone(),
        orbit: new Spherical(home.orbit.radius * 1.5, home.orbit.phi * 0.45, home.orbit.theta - 1.1),
      }
      applyPose(camera, controls, opening.target, opening.orbit)
      flight.current = { from: opening, to: destination, hop: 0, elapsedMs: null, durationMs: INTRO_MS, ease: easeOut, settle: true }
    } else {
      applyPose(camera, controls, destination.target, destination.orbit)
    }
    invalidate()
  }, [citySize, controlsReady, getThree])

  /** The user has grabbed the camera: stop any flight in progress. */
  const takeOver = useCallback(() => {
    const current = flight.current
    flight.current = null
    const { camera, controls } = getThree()
    if (current?.settle && controls) {
      applyPose(camera as PerspectiveCamera, controls as unknown as Controls, current.to.target, current.to.orbit)
    }
  }, [getThree])

  // If the user grabs the camera mid-flight, they take over. And however they
  // move, the point being looked at stays inside the city.
  useEffect(() => {
    const controls = getThree().controls as unknown as Controls | null
    if (!controls) return
    const cancel = () => takeOver()
    const keepInside = () => {
      const { camera } = getThree()
      const { target } = controls
      const inside = clampToCity(target.x, target.z, citySize)
      const height = Math.min(Math.max(target.y, 0), citySize)
      if (inside.x === target.x && inside.z === target.z && height === target.y) return
      // Slide the camera by the same amount, so the view does not turn.
      camera.position.x += inside.x - target.x
      camera.position.y += height - target.y
      camera.position.z += inside.z - target.z
      target.set(inside.x, height, inside.z)
    }
    controls.addEventListener('start', cancel)
    controls.addEventListener('change', keepInside)
    return () => {
      controls.removeEventListener('start', cancel)
      controls.removeEventListener('change', keepInside)
    }
  }, [controlsReady, citySize, getThree, takeOver])

  // The keyboard: W A S D or the arrow keys move, Q and E turn, R and F tilt,
  // plus and minus zoom, 0 shows the whole city. Keys are only remembered here. The frame
  // loop below does the moving, so holding a key gives a smooth glide.
  useEffect(() => {
    const keys = held.current
    // The keys physically down, and when each went down. A quick tap still
    // counts as held for a moment, so that it always moves the camera a step.
    const down = new Map<NavAction, number>()
    const timers = new Set<number>()
    function letGo(action: NavAction) {
      const since = down.get(action)
      down.delete(action)
      const remaining = since === undefined ? 0 : TAP_MS - (performance.now() - since)
      if (remaining <= 0) {
        keys.delete(action)
        return
      }
      const timer = window.setTimeout(() => {
        timers.delete(timer)
        if (!down.has(action)) keys.delete(action)
      }, remaining)
      timers.add(timer)
    }
    function isTyping(target: EventTarget | null): boolean {
      return target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || isTyping(event.target)) return
      const action = keyAction(event.code, event.key)
      if (!action || (isArrowKey(event.code) && !arrowKeysRef.current)) return
      event.preventDefault()
      fast.current = event.shiftKey
      if (action === 'home') {
        if (!event.repeat) api.current?.home()
        return
      }
      if (!down.has(action)) down.set(action, performance.now())
      if (!keys.has(action)) {
        keys.add(action)
        takeOver()
        onUserMoveRef.current()
        getThree().invalidate()
      }
    }
    function onKeyUp(event: KeyboardEvent) {
      fast.current = event.shiftKey
      const action = keyAction(event.code, event.key)
      if (action) letGo(action)
      // Releasing Shift changes what the plus key types, so let go of both zooms to be safe.
      if (event.key === 'Shift') {
        letGo('zoomIn')
        letGo('zoomOut')
      }
    }
    const release = () => {
      down.clear()
      keys.clear()
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', release)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', release)
      for (const timer of timers) window.clearTimeout(timer)
      release()
    }
  }, [getThree, takeOver])

  useFrame((state, delta) => {
    const controls = state.controls as unknown as Controls | null
    if (!controls) return
    const camera = state.camera as PerspectiveCamera
    const current = flight.current

    if (current) {
      // Counted frame by frame, not read from a clock: after a pause the flight carries on, it does not skip.
      current.elapsedMs = current.elapsedMs === null ? 0 : current.elapsedMs + frameStep(delta) * 1000
      const progress = Math.min(1, current.elapsedMs / current.durationMs)
      const k = current.ease(progress)
      const { from, to } = current

      // Distance is blended as a ratio, so zooming in feels even from start to finish.
      blendedOrbit.radius =
        from.orbit.radius * (to.orbit.radius / from.orbit.radius) ** k * (1 + current.hop * Math.sin(Math.PI * k))
      blendedOrbit.phi = from.orbit.phi + (to.orbit.phi - from.orbit.phi) * k
      blendedOrbit.theta = from.orbit.theta + (to.orbit.theta - from.orbit.theta) * k
      blendedTarget.lerpVectors(from.target, to.target, k)
      applyPose(camera, controls, blendedTarget, blendedOrbit)

      if (progress >= 1) flight.current = null
      else state.invalidate() // when the canvas only redraws on request, ask for the next frame
    } else if (moveByKeys(camera, controls, Math.min(delta, 0.1))) {
      state.invalidate()
    } else if (driftRef.current && animateRef.current) {
      // Nothing else is moving the camera: sway slowly around the point being
      // looked at. It starts off in the direction the opening shot was turning.
      const angleAt = (seconds: number) => SWAY_ANGLE * Math.sin((seconds / SWAY_SECONDS) * Math.PI * 2)
      const before = angleAt(swayTime.current)
      swayTime.current += Math.min(delta, 0.1)
      offset.copy(camera.position).sub(controls.target).applyAxisAngle(UP, angleAt(swayTime.current) - before)
      camera.position.copy(controls.target).add(offset)
      controls.update()
    }

    if (keepInFrame(camera, state.size, frameStep(delta))) state.invalidate()

    // Things right in front of the camera need drawing only when it is low (see view.ts).
    const near = nearestDrawn(citySize, maxHeight, camera.position.y)
    if (Math.abs(near - camera.near) > camera.near * 0.02) {
      camera.near = near
      camera.updateProjectionMatrix()
    }
    reportView(camera, controls, state.size)
  })

  /**
   * Puts the point being looked at in the middle of the free part of the window, by drawing a picture that is
   * shifted sideways. The camera itself does not move, so turning still goes around the building. Returns true
   * while the picture is still sliding.
   */
  function keepInFrame(camera: PerspectiveCamera, size: { width: number; height: number }, seconds: number): boolean {
    const now = slide.current
    const goalX = frameNow.current?.shiftX ?? 0
    const goalY = frameNow.current?.shiftY ?? 0
    // A spring that does not swing past its goal: it starts and stops softly, also when the goal changes on the way.
    const settle = (at: number, speed: number, goal: number): [at: number, speed: number] => {
      const away = at - goal
      const pull = (speed + SLIDE * away) * seconds
      const fade = Math.exp(-SLIDE * seconds)
      return [goal + (away + pull) * fade, (speed - SLIDE * pull) * fade]
    }
    ;[now.x, now.speedX] = settle(now.x, now.speedX, goalX)
    ;[now.y, now.speedY] = settle(now.y, now.speedY, goalY)
    const sliding = Math.abs(now.x - goalX) + Math.abs(now.y - goalY) > 0.1
    if (!sliding || !animateRef.current) Object.assign(now, { x: goalX, y: goalY, speedX: 0, speedY: 0 })

    const { view } = camera
    if (now.x === 0 && now.y === 0) {
      if (view?.enabled) camera.clearViewOffset()
    } else if (!view?.enabled || view.offsetX !== -now.x || view.offsetY !== -now.y || view.fullWidth !== size.width || view.fullHeight !== size.height) {
      camera.setViewOffset(size.width, size.height, -now.x, -now.y, size.width, size.height)
    }
    return sliding && animateRef.current
  }

  /** Moves the camera for the keys held down. Returns true while it is still moving. */
  function moveByKeys(camera: PerspectiveCamera, controls: Controls, seconds: number): boolean {
    const keys = held.current
    const now = speed.current
    offset.copy(camera.position).sub(controls.target)
    orbitNow.setFromVector3(offset)

    // Speed builds up and dies away over a moment, so starts and stops are soft.
    const want = moveDirection(keys, orbitNow.theta)
    const turn = Number(keys.has('turnRight')) - Number(keys.has('turnLeft'))
    const tilt = Number(keys.has('tiltDown')) - Number(keys.has('tiltUp'))
    const zoom = Number(keys.has('zoomIn')) - Number(keys.has('zoomOut'))
    const blend = animateRef.current ? 1 - Math.exp(-seconds * KEY_RESPONSE) : 1
    now.x += (want.x - now.x) * blend
    now.z += (want.z - now.z) * blend
    now.turn += (turn - now.turn) * blend
    now.tilt += (tilt - now.tilt) * blend
    now.zoom += (zoom - now.zoom) * blend
    if (keys.size === 0 && Math.abs(now.x) + Math.abs(now.z) + Math.abs(now.turn) + Math.abs(now.tilt) + Math.abs(now.zoom) < 0.01) {
      now.x = now.z = now.turn = now.tilt = now.zoom = 0
      return false
    }

    const boost = fast.current ? KEY_FAST : 1
    const step = orbitNow.radius * KEY_MOVE * boost * seconds
    const spot = clampToCity(controls.target.x + now.x * step, controls.target.z + now.z * step, citySize)
    orbitNow.theta += now.turn * KEY_TURN * boost * seconds
    // Tilt between looking straight down and looking along the rooftops.
    orbitNow.phi = Math.min(LOWEST_VIEW, Math.max(TOP_VIEW_ANGLE, orbitNow.phi + now.tilt * KEY_TILT * seconds))
    orbitNow.radius = Math.min(limits.current.max, Math.max(limits.current.min, orbitNow.radius * Math.exp(-now.zoom * KEY_ZOOM * boost * seconds)))
    blendedTarget.set(spot.x, controls.target.y, spot.z)
    applyPose(camera, controls, blendedTarget, orbitNow)
    return true
  }

  /** Tells the minimap what is on screen, whenever that has changed. */
  function reportView(camera: PerspectiveCamera, controls: Controls, size: { width: number; height: number }) {
    const last = reported.current
    if (last.position.equals(camera.position) && last.target.equals(controls.target) && last.width === size.width && last.height === size.height && last.shiftX === slide.current.x && last.shiftY === slide.current.y) return
    last.position.copy(camera.position)
    last.target.copy(controls.target)
    last.width = size.width
    last.height = size.height
    last.shiftX = slide.current.x
    last.shiftY = slide.current.y

    camera.updateMatrixWorld()
    // The four corners of the screen, going round from top left, and where each line of sight lands.
    const screen = [-1, 1, 1, 1, 1, -1, -1, -1]
    for (let corner = 0; corner < 4; corner++) {
      sight.set(screen[corner * 2], screen[corner * 2 + 1], 0.5).unproject(camera).sub(camera.position)
      // Lines of sight near the horizon land far beyond the city. Six city-widths is well off the map.
      const [x, z] = groundHit(camera.position, sight, citySize * 6)
      cameraView.corners[corner * 2] = x
      cameraView.corners[corner * 2 + 1] = z
    }
    cameraView.targetX = controls.target.x
    cameraView.targetZ = controls.target.z
    cameraView.cameraX = camera.position.x
    cameraView.cameraZ = camera.position.z
    offset.copy(camera.position).sub(controls.target)
    cameraView.topDown = orbitNow.setFromVector3(offset).phi < TOP_VIEW_BELOW
    cameraView.distance = orbitNow.radius
    announceCameraView()
  }

  return null
}
