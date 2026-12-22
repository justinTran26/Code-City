import { useEffect, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Rehearsal } from './Rehearsal.tsx'
import { typicalFrame } from './smoothness.ts'

/** Show the city after this long, even if the graphics card has not said that it is ready. */
const LONGEST_WAIT_MS = 10_000

/** The loading screen takes this long to cover the old city. The new one is not drawn before that. */
const COVERED_AFTER_MS = 220

const wait = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms))
const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))

/**
 * Gets a new city ready behind the loading screen. The graphics card has to
 * build a small program for each kind of surface, and the first frame carries
 * the whole city over to it. Done in view, that is a frozen picture. So the
 * programs are built in the background, one frame is drawn out of sight, and
 * only then does the city appear and start to rise.
 */
export function Warmup({ onReady }: { onReady: () => void }) {
  const get = useThree((state) => state.get)
  // The camera gets its opening place when the controls appear, one render after the canvas.
  const controlsReady = useThree((state) => state.controls !== null)
  const whenReady = useRef(onReady)
  const [over, setOver] = useState(false)
  useEffect(() => {
    whenReady.current = onReady
  }, [onReady])

  useEffect(() => {
    if (!controlsReady) return
    let stopped = false
    async function prepare() {
      // Two frames, so that the loading screen is really on the screen before the hard work starts.
      await nextFrame()
      await nextFrame()
      if (stopped) return
      const covered = wait(COVERED_AFTER_MS)
      const { gl, scene, camera, clock, advance } = get()
      try {
        await Promise.race([gl.compileAsync(scene, camera), wait(LONGEST_WAIT_MS)])
        await covered
        if (stopped) return
        advance(clock.elapsedTime) // draws one frame, with no time passing
      } catch (error) {
        // Not a reason to keep the city hidden: it is drawn the ordinary way next.
        console.warn('The city could not be prepared ahead of time.', error)
      }
      await nextFrame()
      if (stopped) return
      setOver(true)
      whenReady.current()
    }
    void prepare()
    return () => {
      stopped = true
    }
  }, [controlsReady, get])

  return <Rehearsal over={over} />
}

/** How long one spell lasts. Counted in time, not frames, so the slowest computers do not wait the longest for help. */
const SPELL_SECONDS = 1.5
/** With fewer frames than this, a spell goes on until it has them. */
const FEWEST_FRAMES = 6
/** A gap this long means the page was hidden or stopped, not that drawing is slow. */
const PAUSE_SECONDS = 1

/** Reports how long a typical frame takes, spell after spell. */
export function FrameWatch({ onSpell }: { onSpell: (frameMs: number) => void }) {
  const spell = useRef({ frames: [] as number[], seconds: 0 })
  useFrame((_, delta) => {
    if (delta > PAUSE_SECONDS || delta <= 0) return
    const { frames } = spell.current
    frames.push(delta * 1000)
    spell.current.seconds += delta
    if (spell.current.seconds < SPELL_SECONDS || frames.length < FEWEST_FRAMES) return
    spell.current = { frames: [], seconds: 0 }
    onSpell(typicalFrame(frames))
  })
  return null
}
