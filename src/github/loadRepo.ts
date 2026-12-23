import type { LoadedRepo, RepoData } from '../types.ts'
import { fetchRepo, RepoError } from './api.ts'
import { FRESH_FOR_MS, readCachedRepo, writeCachedRepo } from './cache.ts'
import { sameRepo, type RepoRef } from './parseRepoUrl.ts'
import { SHOWCASE, showcaseFileName } from './showcase.ts'

type LoadOptions = {
  token?: string
  signal?: AbortSignal
  /** Skip saved copies and ask GitHub for the latest files. */
  refresh?: boolean
}

/**
 * Finds a repo's file list in the cheapest place that has it:
 *   1. a copy saved in this browser less than a day ago (no GitHub request)
 *   2. a showcase snapshot shipped with the app (no GitHub request)
 *   3. the GitHub API (two requests)
 * When a preloaded repo has both a copy from the last day and a snapshot, the
 * newer one wins. After that day the snapshot is back, because it knows all of
 * the repo's imports, where a saved copy knows only the files the browser read.
 * If GitHub fails but an older saved copy exists, that copy is shown with a warning.
 */
export async function loadRepo(ref: RepoRef, options: LoadOptions = {}): Promise<LoadedRepo> {
  const { token, signal, refresh = false } = options
  const cached = readCachedRepo(ref)

  if (!refresh) {
    const snapshot = await loadShowcase(ref, signal)
    const fresh = cached && Date.now() - cached.fetchedAt < FRESH_FOR_MS ? cached : null
    if (fresh && (!snapshot || fresh.fetchedAt >= snapshot.fetchedAt)) return { data: fresh, source: 'cache' }
    if (snapshot) return { data: snapshot, source: 'showcase' }
  }

  try {
    const data = await fetchRepo(ref, token, signal)
    writeCachedRepo(data)
    return { data, source: 'github' }
  } catch (error) {
    if (cached && error instanceof RepoError) {
      return { data: cached, source: 'cache', warning: `${error.message} The city shows the saved copy.` }
    }
    throw error
  }
}

async function loadShowcase(ref: RepoRef, signal?: AbortSignal): Promise<RepoData | null> {
  const match = SHOWCASE.find((entry) => sameRepo(entry, ref) || (entry.formerly && sameRepo(entry.formerly, ref)))
  if (!match) return null
  try {
    const url = `${import.meta.env.BASE_URL}showcase/${showcaseFileName(match.owner, match.repo)}`
    const response = await fetch(url, { signal })
    if (!response.ok) return null
    return (await response.json()) as RepoData
  } catch (error) {
    if (signal?.aborted) throw error
    return null // snapshot missing: fall through to GitHub
  }
}
