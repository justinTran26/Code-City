import { RISE_SECONDS } from './cityClock.ts'

/**
 * The flights of the rockets on the deploy scripts. Now and then a rocket
 * lights its flame, climbs straight up, waits a moment and lands on its own pad
 * again. Not on Fridays (see friday.ts).
 */

/** From one launch of a rocket to the next, in seconds. */
const EVERY = 26
/** How high it goes, in units of its own size. */
export const FLIGHT_HEIGHT = 5.5

const IGNITION = 1.3
const CLIMB = 4.2
const WAIT = 0.6
const LANDING = 4.8
const CUT_OFF = 0.7

export type Flight = {
  /** 0 = on the pad, 1 = as high as it goes. */
  height: number
  /** The size of the flame: 0 = off, 1 = full. */
  thrust: number
}

const ON_THE_PAD: Flight = { height: 0, thrust: 0 }

/** No sudden change of speed at either end. */
export function ease(t: number): number {
  const u = Math.min(Math.max(t, 0), 1)
  return u * u * u * (u * (u * 6 - 15) + 10)
}

/** Where a rocket is. `seed` is any number: rockets with different ones do not fly at the same moment. */
export function flightAt(time: number, seed: number): Flight {
  const first = RISE_SECONDS + 1 + ((seed * 0.618034) % 1) * EVERY * 0.6
  if (time < first) return ON_THE_PAD
  const clock = (time - first) % EVERY
  const landingFrom = IGNITION + CLIMB + WAIT
  const down = landingFrom + LANDING
  if (clock > down + CUT_OFF) return ON_THE_PAD
  return {
    height: ease((clock - IGNITION) / CLIMB) * (1 - ease((clock - landingFrom) / LANDING)),
    // Full power on the way up, less on the way down.
    thrust: ease(clock / IGNITION) * (1 - 0.35 * ease((clock - IGNITION - CLIMB) / WAIT)) * (1 - ease((clock - down) / CUT_OFF)),
  }
}
