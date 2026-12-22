import { useLayoutEffect } from 'react'
import { clearArea, frameOf, type Area, type Frame } from '../city/framing.ts'
import { frameNow } from '../city/frameNow.ts'

/**
 * Finds the part of the window that no panel covers, for the camera (see
 * city/framing.ts). Every panel that can cover the city has the attribute
 * `data-covers`.
 */

/** Room between a panel and what is framed beside it, in pixels. */
const GAP = 10

/** Where a panel is once it has stopped moving. `getBoundingClientRect` would give its place in the middle of sliding in. */
function placeOf(panel: HTMLElement): Area {
  let left = 0
  let top = 0
  for (let at: HTMLElement | null = panel; at; at = at.offsetParent as HTMLElement | null) {
    left += at.offsetLeft
    top += at.offsetTop
  }
  return { left: left - GAP, top: top - GAP, right: left + panel.offsetWidth + GAP, bottom: top + panel.offsetHeight + GAP }
}

function measureFrame(): Frame {
  const view = { width: window.innerWidth, height: window.innerHeight }
  const panels = [...document.querySelectorAll<HTMLElement>('[data-covers]')].filter((panel) => panel.offsetWidth > 0).map(placeOf)
  return frameOf(view, clearArea(view, panels))
}

/**
 * Keeps the frame up to date while something in the city is being looked at.
 * `panels` is anything that changes when other panels are open. `reframe` tells
 * the camera that the frame has changed.
 */
export function useFrameNow(looking: boolean, panels: unknown, reframe: () => void): void {
  useLayoutEffect(() => {
    if (!looking) {
      frameNow.current = null
      reframe()
      return
    }
    const measure = () => {
      frameNow.current = measureFrame()
      reframe()
    }
    measure()
    // Panels change size too: a list is opened, or the text of the next file is longer.
    const observer = new ResizeObserver(measure)
    for (const panel of document.querySelectorAll('[data-covers]')) observer.observe(panel)
    window.addEventListener('resize', measure)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [looking, panels, reframe])
}
