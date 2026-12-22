import { useRef } from 'react'
import { frameStep, isStill } from './cityClock.ts'

/** Seconds a mark takes to come or go. */
const PRESENCE_SECONDS = 0.22

/** Goes from 0 to 1 when a mark appears and back to 0 when it leaves. Call it once a frame. */
export function usePresence(leaving: boolean): (delta: number) => number {
  const amount = useRef(0)
  return (delta) => {
    if (isStill()) return leaving ? 0 : 1
    amount.current = Math.min(Math.max(amount.current + (leaving ? -1 : 1) * (frameStep(delta) / PRESENCE_SECONDS), 0), 1)
    return amount.current * amount.current * (3 - 2 * amount.current)
  }
}
