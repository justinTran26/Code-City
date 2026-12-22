import { useEffect, useRef } from 'react'

/** Each line says one thing. */
export type TooltipContent = { title: string; lines: string[]; color?: string; outline?: boolean }

const OFFSET = 14 // pixels between the mouse and the tooltip

/**
 * Small label that follows the mouse over the city. It moves by changing its
 * style directly, so following the mouse does not re-render the whole app.
 */
export function Tooltip({ content }: { content: TooltipContent | null }) {
  const ref = useRef<HTMLDivElement>(null)
  const pointer = useRef({ x: 0, y: 0 })

  function place() {
    const element = ref.current
    if (!element) return
    const { x, y } = pointer.current
    // Flip to the other side of the mouse near the right and bottom edges.
    const left = x + OFFSET + element.offsetWidth > window.innerWidth ? x - OFFSET - element.offsetWidth : x + OFFSET
    const top = y + OFFSET + element.offsetHeight > window.innerHeight ? y - OFFSET - element.offsetHeight : y + OFFSET
    element.style.transform = `translate(${Math.max(4, left)}px, ${Math.max(4, top)}px)`
  }

  useEffect(() => {
    function onPointerMove(event: PointerEvent) {
      pointer.current = { x: event.clientX, y: event.clientY }
      place()
    }
    window.addEventListener('pointermove', onPointerMove)
    return () => window.removeEventListener('pointermove', onPointerMove)
  }, [])

  // The size changes with the text, so place it again whenever the content changes.
  useEffect(place, [content])

  return (
    <div ref={ref} className="tooltip" role="tooltip" hidden={!content}>
      {content && (
        <>
          <strong>
            {content.color &&
              (content.outline ? (
                <span className="swatch sector-swatch" style={{ borderColor: content.color }} />
              ) : (
                <span className="swatch" style={{ background: content.color }} />
              ))}
            {content.title}
          </strong>
          {content.lines.map((line) => (
            <span key={line}>{line}</span>
          ))}
        </>
      )}
    </div>
  )
}
