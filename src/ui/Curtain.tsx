import { useLayoutEffect, useRef } from 'react'

/** Heights of the little towers, as a share of the tallest. The same as in index.html. */
const TOWERS = [0.42, 0.7, 0.5, 1, 0.62, 0.84, 0.36]

type CurtainProps = {
  /** True when the city is ready to be seen. */
  open: boolean
  message: string
  animate: boolean
}

/**
 * Covers the place of the city until its first frame is ready, then fades
 * away. index.html holds a copy of it, which shows while the app itself is
 * still on its way, and the styles of both. Its towers only move by CSS
 * transforms, which the browser runs apart from the page's own work, so they
 * keep moving while the city is built.
 */
export function Curtain({ open, message, animate }: CurtainProps) {
  const towersRef = useRef<HTMLDivElement>(null)
  // Every tower keeps time with the page, not with the moment it was added.
  // So the towers carry on exactly where those in index.html left off.
  useLayoutEffect(() => {
    towersRef.current?.getAnimations?.({ subtree: true }).forEach((animation) => (animation.startTime = 0))
  }, [animate])

  return (
    <div className={open ? 'curtain curtain-open' : 'curtain'} role="status">
      <div ref={towersRef} className={animate ? 'curtain-towers moving' : 'curtain-towers'} aria-hidden="true">
        {TOWERS.map((height, index) => (
          <span key={index} style={{ height: `${height * 100}%`, animationDelay: `${index * -0.23}s` }} />
        ))}
      </div>
      <p aria-hidden={open}>{message}</p>
    </div>
  )
}
