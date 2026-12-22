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
      <button type="button" className="pause" title={animate ? 'Stop all movement. This also uses less battery power.' : 'Start all movement again'} onClick={onToggleAnimate}>
        {animate ? 'Stop animation' : 'Start animation'}
      </button>
    </div>
  )
}
