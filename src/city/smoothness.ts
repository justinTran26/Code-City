/**
 * Keeps the city moving smoothly on a computer that cannot draw it at full
 * sharpness. When frames come too slowly, the city is drawn with fewer pixels.
 * If that does not help, the pixels were not the problem (another program is
 * using the graphics card, say), so the sharpness goes back and stays.
 */

/** Slower than this many milliseconds a frame does not look smooth: under 45 frames a second. */
export const SLOW_FRAME_MS = 22
/** A step down has to make frames at least this much faster to be worth its loss of sharpness. */
const WORTH_IT = 0.85
/**
 * How many pixels to draw per point on the screen, best first. Full sharpness
 * is two, also on a screen that has only one: four drawn pixels then become
 * one on the screen, and thin lines do not sparkle when the camera moves.
 */
const LEVELS = [2, 1.6, 1.3, 1]

export type Sharpness = {
  level: number // position in LEVELS
  /** Milliseconds a frame took at full sharpness, when it was found to be slow. */
  atFull: number | null
  /** Milliseconds a frame took before the latest step down. Null when there is nothing to compare with. */
  before: number | null
  /** True when the latest spell was slow. One slow spell can be chance, two are not. */
  suspect: boolean
  /** True once it is known that going lower does not help. */
  settled: boolean
}

export const FULL_SHARPNESS: Sharpness = { level: 0, atFull: null, before: null, suspect: false, settled: false }

/** What to do after a spell in which a typical frame took `frameMs`. */
export function adjustSharpness(now: Sharpness, frameMs: number): Sharpness {
  if (now.settled) return now
  if (now.before !== null && frameMs > now.before * WORTH_IT) {
    // The latest step did not help. If the steps before it did not either, taken together, undo them all.
    const helpedSoFar = now.level > 1 && now.atFull !== null && now.before <= now.atFull * WORTH_IT
    return { ...now, level: helpedSoFar ? now.level - 1 : 0, before: null, suspect: false, settled: true }
  }
  if (frameMs <= SLOW_FRAME_MS) return now.before === null && !now.suspect ? now : { ...now, before: null, suspect: false }
  if (now.before === null && !now.suspect) return { ...now, suspect: true }
  if (now.level === LEVELS.length - 1) return { ...now, before: null, settled: true }
  return { level: now.level + 1, atFull: now.atFull ?? frameMs, before: frameMs, suspect: false, settled: false }
}

export function pixelRatio({ level }: Sharpness): number {
  return LEVELS[level]
}

/**
 * How long a typical frame takes: the average, without the slowest tenth.
 * One long pause does not make the whole spell slow, but every second frame
 * coming late does.
 */
export function typicalFrame(frames: readonly number[]): number {
  const kept = [...frames].sort((a, b) => a - b).slice(0, Math.max(1, Math.ceil(frames.length * 0.9)))
  return kept.length === 0 ? 0 : kept.reduce((sum, frame) => sum + frame, 0) / kept.length
}
