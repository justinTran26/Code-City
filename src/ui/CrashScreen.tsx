import { Component, type ErrorInfo, type ReactNode } from 'react'

/**
 * What the visitor sees in place of the city when it cannot be drawn. Without
 * it, one error anywhere would leave an empty page and no way on.
 */
export class CrashGuard extends Component<{ children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null }

  static getDerivedStateFromError(error: unknown) {
    return { error: error instanceof Error ? error : new Error(String(error)) }
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error('The app stopped.', error, info.componentStack)
  }

  render() {
    const { error } = this.state
    if (!error) return this.props.children
    return (
      <CrashScreen title="The app stopped">
        <p>An error occurred, and the app cannot show the city. Load the page again. If the error occurs again, go to the start page and use a different repo.</p>
        <details>
          <summary>Error message</summary>
          <code>{error.message || error.name}</code>
        </details>
      </CrashScreen>
    )
  }
}

export function NoWebGl() {
  return (
    <CrashScreen title="This browser cannot show the city">
      <p>The city is in 3D, and 3D graphics (WebGL 2) are off in this browser. Set hardware acceleration to on in the browser settings, or use a different browser. Then load the page again.</p>
    </CrashScreen>
  )
}

function CrashScreen({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="crash">
      <div className="panel crash-card" role="alert">
        <h1>{title}</h1>
        {children}
        <div className="crash-actions">
          <button type="button" className="primary" onClick={() => window.location.reload()}>
            Load the page again
          </button>
          {/* Without the repo in the address, in case that repo is the problem. */}
          <a className="button" href={window.location.pathname}>
            Go to the start page
          </a>
        </div>
      </div>
    </main>
  )
}
