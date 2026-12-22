/**
 * One clock shared by everything that animates in the city.
 *
 * `cityTime.value` is the number of seconds since the current city appeared.
 * Shaders read it directly (it is passed to them as a "uniform", a value the
 * graphics card can see), and components read it each frame.
 */
export const cityTime = { value: 0 }

/**
 * The most time one frame may move anything by. When the computer stops for a
 * moment, things carry on from where they were instead of leaping ahead.
 */
export const LONGEST_STEP = 0.1

/** How many seconds this frame moves things by. */
export function frameStep(delta: number): number {
  return Math.min(Math.max(delta, 0), LONGEST_STEP)
}

/** The building under the mouse (-1 for none). Landmark shapes read it to light up, since they are drawn apart from the boxes. */
export const cityHover = { building: -1 }

/** The first building starts to rise after this many seconds, when the loading screen has faded away. */
export const RISE_STARTS = 0.45

/** Buildings near the center rise first. After this many seconds every building is at full height. */
export const RISE_SECONDS = 3

/**
 * When something in the streets may start to show: as soon as it is there, but
 * not before the buildings are up. Traffic in an empty city makes no sense.
 * `early` is how many seconds before the last building it may start.
 */
export function showsFrom(addedAt: number, early = 0): number {
  return Math.max(addedAt, RISE_SECONDS - early)
}

/**
 * With animation off the clock is parked at this value or later, where
 * everything is shown in its finished state.
 */
export const STILL_TIME = 1000

/** True while animation is switched off. Set by the CityClock component in App.tsx. */
export const cityStill = { value: false }

/** Is animation switched off? If so, changes should jump straight to their end state. */
export function isStill(): boolean {
  return cityStill.value
}

/**
 * Shadows are normally drawn once and reused. Anything that changes the shape
 * of the city (the language filter sinking buildings) asks for them to be
 * redrawn for a short while.
 */
export const shadowRefresh = { until: 0, once: false }

export function requestShadowRefresh(seconds: number): void {
  if (isStill()) shadowRefresh.once = true
  else shadowRefresh.until = cityTime.value + seconds
}
