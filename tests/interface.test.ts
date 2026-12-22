import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { TopActions } from '../src/ui/TopActions.tsx'

const sources = import.meta.glob<string>(['../src/App.tsx', '../src/index.css', '../src/ui/SearchBox.tsx'], { query: '?raw', import: 'default', eager: true })
const source = (path: string) => sources[`../src/${path}`]
const nothing = () => {}

describe('the panels around the city', () => {
  it('names the animation button after what a click does', () => {
    const button = (animate: boolean) =>
      renderToStaticMarkup(createElement(TopActions, { touring: false, offerTour: false, focusTourButton: false, onStartTour: nothing, animate, onToggleAnimate: nothing }))
    expect(button(true)).toContain('>Stop animation<')
    expect(button(false)).toContain('>Start animation<')
  })

  it('uses the same window widths in the code and in the styles', () => {
    const app = source('App.tsx')
    for (const name of ['NARROW', 'TIGHT']) {
      const query = new RegExp(`const ${name} = '(\\(max-width: \\d+px\\))'`).exec(app)?.[1]
      expect(query, name).toBeDefined()
      expect(source('index.css')).toContain(`@media ${query} {`)
    }
  })

  it('keeps the dots and underscores of a folder path in their place', () => {
    // The line runs from right to left, which moves them to the wrong end unless the path is set apart.
    expect(source('index.css')).toMatch(/\.search-dir \{[^}]*direction: rtl/)
    expect(source('ui/SearchBox.tsx')).toContain('<bdi dir="ltr">{building.dir}</bdi>')
  })
})
