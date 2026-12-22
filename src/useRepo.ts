import { useCallback, useEffect, useRef, useState } from 'react'
import { sampleRepo } from './data/sampleRepo.ts'
import { RepoError } from './github/api.ts'
import { readToken } from './github/cache.ts'
import { loadRepo } from './github/loadRepo.ts'
import { parseRepoUrl, sameRepo, type RepoRef } from './github/parseRepoUrl.ts'
import { DEFAULT_SHOWCASE } from './github/showcase.ts'
import type { LoadedRepo } from './types.ts'

export type LoadError = { message: string; resetAt?: number }

const SAMPLE: LoadedRepo = { data: sampleRepo, source: 'sample' }

/** The repo named in the page address (?repo=owner/name), if any. */
function repoFromAddress(): RepoRef | null {
  const value = new URLSearchParams(window.location.search).get('repo')
  return value ? parseRepoUrl(value) : null
}

/**
 * Keeps track of which repo is on screen and loads new ones.
 * While a new repo loads, or if it fails, the previous city stays visible.
 */
export function useRepo() {
  const [loaded, setLoaded] = useState<LoadedRepo | null>(null)
  // What to show first: the repo in the page address, or the default showcase city.
  const [firstRepo] = useState<RepoRef>(() => repoFromAddress() ?? DEFAULT_SHOWCASE)
  /** Name of the repo being loaded, or null when idle. */
  const [loading, setLoading] = useState<string | null>(`${firstRepo.owner}/${firstRepo.repo}`)
  const [error, setError] = useState<LoadError | null>(null)
  const latestRequest = useRef(0)
  const abort = useRef<AbortController | null>(null)

  /** Does the loading. The caller sets the "loading" state first. */
  const run = useCallback(async (ref: RepoRef, refresh: boolean) => {
    // Only the newest request counts. Cancel and ignore any older one.
    abort.current?.abort()
    const controller = new AbortController()
    abort.current = controller
    const request = ++latestRequest.current

    try {
      const result = await loadRepo(ref, { token: readToken(), signal: controller.signal, refresh })
      if (request !== latestRequest.current) return
      setLoaded(sameRepo(ref, firstRepo) ? { ...result, fromAddress: true } : result)
      setLoading(null)
    } catch (caught) {
      if (request !== latestRequest.current) return
      setError(
        caught instanceof RepoError
          ? { message: caught.message, resetAt: caught.resetAt }
          : { message: 'The app cannot load this repo because of an error.' },
      )
      // Never leave the screen empty: fall back to the built-in sample.
      setLoaded((current) => current ?? { ...SAMPLE, insteadOf: `${ref.owner}/${ref.repo}` })
      setLoading(null)
    }
  }, [firstRepo])

  const load = useCallback(
    (ref: RepoRef, options: { refresh?: boolean } = {}) => {
      setError(null)
      setLoading(`${ref.owner}/${ref.repo}`)
      void run(ref, options.refresh ?? false)
    },
    [run],
  )

  const loadSample = useCallback(() => {
    abort.current?.abort()
    latestRequest.current += 1
    setError(null)
    setLoading(null)
    setLoaded(SAMPLE)
  }, [])

  useEffect(() => {
    // Loading on first render is what effects are for. State is only set after the fetch finishes.
    // oxlint-disable-next-line react/set-state-in-effect
    void run(firstRepo, false)
  }, [run, firstRepo])

  return { loaded, loading, error, load, loadSample }
}
