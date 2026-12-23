import type { RepoData } from '../types.ts'
import type { RepoRef } from './parseRepoUrl.ts'

/**
 * Saves fetched repos in the browser's localStorage, so reloading a city costs
 * no GitHub requests. Every call is wrapped in try/catch because storage can be
 * blocked (private browsing) or full.
 */

// Raise the number when saved copies are no longer right. v5: more kinds of imports are found, and fewer files are taken for dead code.
const REPO_PREFIX = 'codebase-city:repo:v5:'
const OLD_PREFIXES = ['codebase-city:repo:v1:', 'codebase-city:repo:v2:', 'codebase-city:repo:v3:', 'codebase-city:repo:v4:']
const TOKEN_KEY = 'codebase-city:token'

/** Cached repos newer than this are used without asking GitHub again. */
export const FRESH_FOR_MS = 24 * 60 * 60 * 1000

function repoKey(ref: RepoRef): string {
  return `${REPO_PREFIX}${ref.owner}/${ref.repo}`.toLowerCase()
}

function isRepoData(value: unknown): value is RepoData {
  if (typeof value !== 'object' || value === null) return false
  const data = value as Partial<RepoData>
  return (
    typeof data.owner === 'string' &&
    typeof data.repo === 'string' &&
    typeof data.branch === 'string' &&
    typeof data.fetchedAt === 'number' &&
    Array.isArray(data.files)
  )
}

export function readCachedRepo(ref: RepoRef): RepoData | null {
  try {
    const raw = localStorage.getItem(repoKey(ref))
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    return isRepoData(parsed) ? parsed : null
  } catch {
    return null
  }
}

/** Removes copies saved by an older version of the app, which would only take up room. */
export function dropOldRepos(): void {
  try {
    const old = Array.from({ length: localStorage.length }, (_, index) => localStorage.key(index)).filter((key) => key !== null && OLD_PREFIXES.some((prefix) => key.startsWith(prefix)))
    for (const key of old) localStorage.removeItem(key!)
  } catch {
    // Storage is blocked, so there is nothing to remove.
  }
}

/** Browsers give a page room for about this many characters. A longer text never fits, however much is thrown out for it. */
const MOST_ROOM = 5_000_000

/** Returns false if the repo could not be saved, for example because it is too big. */
export function writeCachedRepo(data: RepoData): boolean {
  const key = repoKey(data)
  const value = JSON.stringify(data)
  if (value.length > MOST_ROOM) return false
  try {
    localStorage.setItem(key, value)
    return true
  } catch {
    // Storage is probably full. Drop the other saved repos, oldest first, and retry.
    for (const otherKey of otherRepoKeysOldestFirst(key)) {
      try {
        localStorage.removeItem(otherKey)
        localStorage.setItem(key, value)
        return true
      } catch {
        // Still does not fit. Keep freeing space.
      }
    }
    return false
  }
}

function otherRepoKeysOldestFirst(exceptKey: string): string[] {
  const found: { key: string; fetchedAt: number }[] = []
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (!key || !key.startsWith(REPO_PREFIX) || key === exceptKey) continue
      let fetchedAt = 0
      try {
        fetchedAt = (JSON.parse(localStorage.getItem(key) ?? '{}') as Partial<RepoData>).fetchedAt ?? 0
      } catch {
        // Unreadable entries count as oldest.
      }
      found.push({ key, fetchedAt })
    }
  } catch {
    return []
  }
  return found.sort((a, b) => a.fetchedAt - b.fetchedAt).map((entry) => entry.key)
}

/** The optional personal access token. It never leaves this browser except in requests to GitHub. */
export function readToken(): string {
  try {
    return localStorage.getItem(TOKEN_KEY) ?? ''
  } catch {
    return ''
  }
}

export function writeToken(token: string): void {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token)
    else localStorage.removeItem(TOKEN_KEY)
  } catch {
    // Storage is blocked. The token simply is not remembered.
  }
}
