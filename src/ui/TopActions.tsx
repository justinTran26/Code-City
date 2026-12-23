import { useEffect, useRef } from 'react'

type TopActionsProps = {
  animate: boolean
  onToggleAnimate: () => void
  /** Draw attention to the tour: this visitor has not taken it yet. */
  offerTour: boolean
  touring: boolean
  onStartTour: () => void
  /** True when the tour has just ended, so the keyboard goes back to the tour button. */
  focusTourButton: boolean
}

/** The right end of the top bar: start the tour, and stop or start all motion. */
export function TopActions({ animate, onToggleAnimate, offerTour, touring, onStartTour, focusTourButton }: TopActionsProps) {
  // When the tour ends its card goes away, so the keyboard comes back to the button that started it.
  const tourButton = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (focusTourButton) tourButton.current?.focus()
  }, [focusTourButton])

  return (
    <div className="top-actions">
      <button
        ref={tourButton}
        type="button"
        className={offerTour ? 'primary' : undefined}
        disabled={touring}
        title="The tour tells you what the sectors, buildings and landmarks show"
        onClick={onStartTour}
      >
        {offerTour && <span className="tour-invite">Start the </span>}
        <span className="tour-word">{offerTour ? 'tour' : 'Tour'}</span>
      </button>
      {/* A phone has no room for the words, so it shows only the mark (see index.css). */}
      <button type="button" className="pause" title={animate ? 'Stop all movement. This also uses less battery power.' : 'Start all movement again'} onClick={onToggleAnimate}>
        <span className="pause-word">{animate ? 'Stop animation' : 'Start animation'}</span>
        <svg className="pause-mark" viewBox="0 0 14 14" aria-hidden="true">
          <path d={animate ? 'M3 2 H6 V12 H3 Z M8 2 H11 V12 H8 Z' : 'M4 2 L12 7 L4 12 Z'} fill="currentColor" />
        </svg>
      </button>
    </div>
  )
}
