import { useEffect, useRef, useState, type FormEvent } from 'react'
import { flushSync } from 'react-dom'
import { formatBytes, formatClock, formatCompact, formatDate, plural, timeAgo } from '../format.ts'
import { readToken, writeToken } from '../github/cache.ts'
import { parseRepoUrl, sameRepo, type RepoRef } from '../github/parseRepoUrl.ts'
import { SHOWCASE } from '../github/showcase.ts'
import type { LoadedRepo } from '../types.ts'
import type { LoadError } from '../useRepo.ts'

type RepoBarProps = {
  loaded: LoadedRepo | null
  loading: string | null
  error: LoadError | null
  fileCount: number
  totalBytes: number
  hiddenFiles: number
  onLoad: (ref: RepoRef, options?: { refresh?: boolean }) => void
  onSample: () => void
}

/**
 * The left end of the top bar: the name of the repo on screen, and a button to
 * show a different one. Both open a small panel to paste another repo, pick an
 * example, and read about the loaded one. The panel also opens by itself when there is a problem
 * to report, and closes when a new city arrives.
 */
export function RepoBar({ loaded, loading, error, fileCount, totalBytes, hiddenFiles, onLoad, onSample }: RepoBarProps) {
  const [text, setText] = useState('')
  const [inputProblem, setInputProblem] = useState('')
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  // Something new arrived: a city closes the panel, a problem or a warning opens it.
  const [seen, setSeen] = useState({ loaded, error })
  if (loaded !== seen.loaded || error !== seen.error) {
    setSeen({ loaded, error })
    // Ready to try again, for example with a token.
    if (loaded?.insteadOf && loaded !== seen.loaded) setText(loaded.insteadOf)
    if (error || loaded?.warning) setOpen(true)
    else if (loaded !== seen.loaded) setOpen(false)
  }

  // When the new city closes the panel, the button that asked for it goes away. The keyboard goes back to the bar.
  const askedHere = useRef(false)
  const ask = (load: () => void) => {
    askedHere.current = true
    load()
  }
  useEffect(() => {
    if (open) return
    if (askedHere.current && document.activeElement === document.body) buttonRef.current?.focus()
    askedHere.current = false
  }, [open])

  // A press anywhere else closes the panel.
  useEffect(() => {
    if (!open) return
    function onPointerDown(event: PointerEvent) {
      if (rootRef.current?.contains(event.target as Node)) return
      askedHere.current = false
      setOpen(false)
    }
    window.addEventListener('pointerdown', onPointerDown, true)
    return () => window.removeEventListener('pointerdown', onPointerDown, true)
  }, [open])

  function submit(event: FormEvent) {
    event.preventDefault()
    const ref = parseRepoUrl(text)
    if (!ref) {
      setInputProblem('This is not a link to a GitHub repo. Use a link such as github.com/owner/name.')
      return
    }
    setInputProblem('')
    ask(() => onLoad(ref))
  }

  const current = loaded?.data
  const isSample = loaded?.source === 'sample'
  const problem = inputProblem || error?.message

  return (
    <div
      className="repo-bar"
      ref={rootRef}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !open) return
        // Keep this Escape from also closing the details panel.
        event.stopPropagation()
        setOpen(false)
        buttonRef.current?.focus()
      }}
    >
      <h1 className="visually-hidden">Codebase City</h1>
      <button
        ref={buttonRef}
        type="button"
        className="repo-button"
        aria-expanded={open}
        aria-controls="repo-panel"
        title="See data about this repo"
        onClick={() => setOpen(!open)}
      >
        <strong>{current ? (isSample ? current.repo : `${current.owner}/${current.repo}`) : 'Codebase City'}</strong>
        {current && <span className="dim repo-count">{plural(fileCount, 'file')}</span>}
        <span className="caret" aria-hidden="true" />
      </button>
      <button
        type="button"
        className="repo-change"
        aria-expanded={open}
        aria-controls="repo-panel"
        title="Paste a link to a GitHub repo and see its city"
        onClick={() => {
          // The panel has to be on the page before the keyboard can go to its text box.
          flushSync(() => setOpen(true))
          inputRef.current?.focus()
        }}
      >
        <span className="wide-only">Show a different repo</span>
        <span className="narrow-only">New repo</span>
      </button>

      {open && (
        <div id="repo-panel" className="panel popover repo-panel">
          <form className="repo-form" onSubmit={submit}>
            <input
              ref={inputRef}
              type="text"
              value={text}
              onChange={(event) => {
                setText(event.target.value)
                setInputProblem('')
              }}
              placeholder="Paste a GitHub repo link"
              aria-label="GitHub repo link"
              spellCheck={false}
              autoCapitalize="off"
              autoCorrect="off"
            />
            <button type="submit" className="primary" disabled={loading !== null}>
              {loading ? 'Wait…' : 'Show city'}
            </button>
          </form>

          <div className="chips" role="group" aria-label="Example repos">
            {SHOWCASE.map((entry) => (
              <button
                key={entry.repo}
                type="button"
                className="chip"
                title={entry.blurb}
                aria-current={current && !isSample && sameRepo(entry, current) ? 'true' : undefined}
                onClick={() => {
                  setInputProblem('')
                  ask(() => onLoad(entry))
                }}
              >
                {entry.owner}/{entry.repo}
              </button>
            ))}
            <button type="button" className="chip" title="Sample repo that operates without the internet" aria-current={isSample ? 'true' : undefined} onClick={() => ask(onSample)}>
              sample
            </button>
          </div>

          {problem && (
            <p className="notice notice-error" role="alert">
              {problem}
              {error?.resetAt && !inputProblem && <> Try again after {formatClock(error.resetAt)} or add a token below.</>}
            </p>
          )}
          {loaded?.warning && !problem && <p className="notice">{loaded.warning}</p>}

          {loaded && current && (
            <section className="repo-info" aria-label="Loaded repo" aria-busy={loading !== null}>
              <p className="repo-name">
                {isSample ? (
                  <span>{current.repo}</span>
                ) : (
                  <a href={`https://github.com/${current.owner}/${current.repo}`} target="_blank" rel="noreferrer">
                    {current.owner}/{current.repo}
                  </a>
                )}
                {current.stars > 0 && <span className="stars">★ {formatCompact(current.stars)}</span>}
              </p>
              {current.description && <p className="repo-description">{current.description}</p>}
              <p className="repo-meta">
                {plural(fileCount, 'file')} with a total size of {formatBytes(totalBytes)}.
                {hiddenFiles > 0 && <> The city does not show {plural(hiddenFiles, 'small file')}.</>}
              </p>
              <p className="repo-meta">
                <SourceNote loaded={loaded} />
                {!isSample && loaded.source !== 'github' && (
                  <>
                    {' '}
                    <button
                      type="button"
                      className="link"
                      disabled={loading !== null}
                      onClick={() => ask(() => onLoad(current, { refresh: true }))}
                    >
                      Get new data
                    </button>
                  </>
                )}
              </p>
            </section>
          )}

          <TokenSettings />
        </div>
      )}
    </div>
  )
}

function SourceNote({ loaded }: { loaded: LoadedRepo }) {
  switch (loaded.source) {
    case 'sample':
      return <>Sample data.</>
    case 'showcase':
      return <>Saved copy from {formatDate(loaded.data.fetchedAt)}.</>
    case 'cache':
      return <>This browser saved this copy {timeAgo(loaded.data.fetchedAt)}.</>
    case 'github':
      return <>New data from GitHub.</>
  }
}

/** Optional personal access token, for people who hit GitHub's hourly limit. */
function TokenSettings() {
  const [saved, setSaved] = useState(() => readToken() !== '')
  const [draft, setDraft] = useState('')

  return (
    <details className="token">
      <summary>GitHub token ({saved ? 'saved' : 'optional'})</summary>
      <p>
        Without a token, GitHub permits 60 requests each hour. This is sufficient for approximately 30 new cities. With
        a personal access token, GitHub permits 5,000. The app keeps the token only in this browser and sends it only
        to GitHub. Make a new token for this app and give it no permissions.
      </p>
      <form
        className="repo-form"
        onSubmit={(event) => {
          event.preventDefault()
          const token = draft.trim()
          if (!token) return
          writeToken(token)
          setSaved(readToken() !== '') // a browser can refuse to keep it
          setDraft('')
        }}
      >
        <input
          type="password"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder={saved ? 'Paste a new token' : 'Paste a token'}
          aria-label="GitHub personal access token"
          autoComplete="off"
        />
        <button type="submit" disabled={!draft.trim()}>
          Save
        </button>
        {saved && (
          <button
            type="button"
            onClick={() => {
              writeToken('')
              setSaved(false)
            }}
          >
            Remove
          </button>
        )}
      </form>
    </details>
  )
}
