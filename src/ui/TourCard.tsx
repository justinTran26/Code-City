import { useEffect, useRef } from 'react'
import type { TourStop } from '../city/tour.ts'

type TourCardProps = {
  stop: TourStop
  step: number // 0 for the first stop
  total: number
  onBack: () => void
  onNext: () => void
  onEnd: () => void
}

/**
 * The guided tour's caption: what this stop shows, and buttons to move on.
 * It takes the legend's place while the tour runs. The arrow keys also step
 * through the tour, and Escape ends it.
 */
export function TourCard({ stop, step, total, onBack, onNext, onEnd }: TourCardProps) {
  const isFirst = step === 0
  const isLast = step === total - 1

  // The key handler is set up once and always calls the newest buttons' actions.
  const next = useRef<HTMLButtonElement>(null)
  // Starting the tour replaces the button that was pressed, so put the keyboard on "Next".
  useEffect(() => next.current?.focus(), [])

  const actions = useRef({ onBack, onNext, onEnd, isFirst })
  useEffect(() => {
    actions.current = { onBack, onNext, onEnd, isFirst }
  })
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      // Leave the arrow keys alone while someone is typing in a box.
      if (event.target instanceof HTMLInputElement) return
      // The browser has its own use for Alt and an arrow. A key that is held down must not run through all the stops.
      if (event.metaKey || event.ctrlKey || event.altKey || event.repeat) return
      if (event.key === 'ArrowRight') actions.current.onNext()
      else if (event.key === 'ArrowLeft' && !actions.current.isFirst) actions.current.onBack()
      else if (event.key === 'Escape') actions.current.onEnd()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  return (
    <aside className="panel tour-card" data-covers aria-label="Guided tour">
      <p className="tour-step">
        Tour stop {step + 1} of {total}
      </p>
      {/* Read out by screen readers each time the stop changes. */}
      <div aria-live="polite">
        <h2>
          {stop.color && <span className="swatch" style={{ background: stop.color }} />}
          {stop.title}
        </h2>
        <p className="tour-text">{withNames(stop.text)}</p>
      </div>
      <div className="tour-progress" aria-hidden="true">
        {Array.from({ length: total }, (_, index) => (
          <span key={index} className={index <= step ? 'done' : undefined} />
        ))}
      </div>
      <div className="tour-actions">
        <button type="button" onClick={onBack} disabled={isFirst}>
          Back
        </button>
        <button ref={next} type="button" className="primary" onClick={onNext}>
          {isLast ? 'End' : 'Next'}
        </button>
        {!isLast && (
          <button type="button" className="link tour-end" onClick={onEnd}>
            End tour
          </button>
        )}
      </div>
    </aside>
  )
}

/** Turns `backticked` words in the tour's text into file-name styling. */
function withNames(text: string) {
  return text.split('`').map((part, index) => (index % 2 === 1 ? <code key={index}>{part}</code> : part))
}
