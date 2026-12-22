import { useEffect, useState } from 'react'

/** How long something that was taken off the screen stays, to fade away. */
export const LEAVE_MS = 240

/**
 * React removes a thing the moment its value is gone. This keeps the values
 * that were just replaced or removed for a little longer, so that what shows
 * them can fade out instead of being cut off. Pass `ms` 0 to turn that off.
 */
export function useLeaving<T extends object>(value: T | null, ms = LEAVE_MS): readonly T[] {
  const [last, setLast] = useState(value)
  const [leaving, setLeaving] = useState<readonly T[]>([])
  if (value !== last) {
    setLast(value)
    if (last && ms > 0) setLeaving([...leaving.filter((each) => each !== last), last].slice(-3))
  }
  useEffect(() => {
    if (leaving.length === 0) return
    const timer = window.setTimeout(() => setLeaving([]), ms)
    return () => window.clearTimeout(timer)
  }, [leaving, ms])
  return leaving.filter((each) => each !== value)
}
