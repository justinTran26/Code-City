import { frameOf, type Frame } from './framing.ts'

/**
 * The part of the window that no panel covers right now. The page measures it
 * (ui/clearArea.ts) and the camera reads it, on every picture. That is why it is
 * a plain object and not React state: see cameraView.ts. Null while nothing in
 * particular is being looked at. Then the whole window counts.
 */
export const frameNow = { current: null as Frame | null }

export function wholeFrame(): Frame {
  const view = { width: window.innerWidth, height: window.innerHeight }
  return frameOf(view, { left: 0, top: 0, right: view.width, bottom: view.height })
}
