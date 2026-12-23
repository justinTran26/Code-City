import type { FileEntry, RepoData } from '../types.ts'
import type { RepoRef } from './parseRepoUrl.ts'

/**
 * Talks to the GitHub REST API. Two requests build a whole city:
 * one for the repo's details and one for its full file list.
 *
 * This file has no browser-only code, so `scripts/fetch-showcase.ts` can reuse it.
 */

const API = 'https://api.github.com'

export type RepoErrorKind =
  | 'not-found'
  | 'rate-limit'
  | 'bad-token'
  | 'too-large'
  | 'empty'
  | 'network'
  | 'unknown'

/** An error with a message that is safe to show to the user as-is. */
export class RepoError extends Error {
  kind: RepoErrorKind
  /** For rate limits: when GitHub allows requests again (milliseconds since 1970). */
  resetAt?: number

  constructor(kind: RepoErrorKind, message: string, resetAt?: number) {
    super(message)
    this.name = 'RepoError'
    this.kind = kind
    this.resetAt = resetAt
  }
}

type RepoResponse = {
  name: string
  owner: { login: string }
  default_branch: string
  description: string | null
  stargazers_count: number
}

type TreeResponse = {
  truncated: boolean
  tree: { path: string; type: 'blob' | 'tree' | 'commit'; size?: number }[]
}

export async function fetchRepo(ref: RepoRef, token?: string, signal?: AbortSignal): Promise<RepoData> {
  const slug = `${encodeURIComponent(ref.owner)}/${encodeURIComponent(ref.repo)}`
  const name = `${ref.owner}/${ref.repo}`

  const details = await getJson<RepoResponse>(`/repos/${slug}`, name, token, signal)
  const branch = details.default_branch
  // Encode each part of the branch name on its own, so "release/v2" keeps its slash.
  const branchPath = branch.split('/').map(encodeURIComponent).join('/')
  const listing = await getJson<TreeResponse>(
    `/repos/${slug}/git/trees/${branchPath}?recursive=1`,
    name,
    token,
    signal,
  )

  if (listing.truncated) {
    throw new RepoError(
      'too-large',
      `${name} is too large for this app. GitHub gives only a part of the file list.`,
    )
  }

  // "blob" is git's word for a file. Folders and submodules are skipped.
  const files: FileEntry[] = []
  for (const entry of listing.tree) {
    if (entry.type === 'blob') files.push([entry.path, entry.size ?? 0])
  }
  if (files.length === 0) throw new RepoError('empty', `${name} has no files.`)

  return {
    owner: details.owner.login,
    repo: details.name,
    branch,
    description: details.description ?? '',
    stars: details.stargazers_count,
    fetchedAt: Date.now(),
    files,
  }
}

const badToken = () => new RepoError('bad-token', 'GitHub did not accept the saved token. Check the token or remove it. Then try again.')

async function getJson<T>(path: string, name: string, token?: string, signal?: AbortSignal): Promise<T> {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
  }
  if (token) {
    // A browser refuses to send any other character, and would call that a lost connection.
    if (!/^[\x21-\x7e]+$/.test(token)) throw badToken()
    headers.Authorization = `Bearer ${token}`
  }

  let response: Response
  try {
    response = await fetch(API + path, { headers, signal })
    // The connection can also stop in the middle of a long answer.
    if (response.ok) return (await response.json()) as T
  } catch (error) {
    if (signal?.aborted) throw error
    throw new RepoError('network', 'The app cannot connect to GitHub. Check your connection and try again.')
  }

  const { status } = response
  if ((status === 403 || status === 429) && response.headers.get('x-ratelimit-remaining') === '0') {
    const resetSeconds = Number(response.headers.get('x-ratelimit-reset'))
    const resetAt = Number.isFinite(resetSeconds) && resetSeconds > 0 ? resetSeconds * 1000 : undefined
    throw new RepoError(
      'rate-limit',
      token
        ? 'This token is at the GitHub request limit.'
        : 'You are at the GitHub request limit. Without a token, the limit is 60 requests each hour.',
      resetAt,
    )
  }
  if (status === 401) throw badToken()
  if (status === 404) {
    throw new RepoError('not-found', `The app cannot find ${name}. Check the spelling. The app is for public repos.`)
  }
  if (status === 409) throw new RepoError('empty', `${name} has no files.`)
  throw new RepoError('unknown', `GitHub gave an error (${status}). Wait one minute and try again.`)
}
