import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchRepo } from '../src/github/api.ts'
import { dropOldRepos, readCachedRepo, readToken, writeCachedRepo, writeToken } from '../src/github/cache.ts'
import { loadRepo } from '../src/github/loadRepo.ts'
import type { RepoData } from '../src/types.ts'

const HOUR = 60 * 60 * 1000
const REF = { owner: 'ann', repo: 'shop' }

const repoData = (changes: Partial<RepoData> = {}): RepoData => ({
  owner: 'ann', repo: 'shop', branch: 'main', description: '', stars: 0, fetchedAt: Date.now(), files: [['a.ts', 1]], ...changes,
})

/** Browser storage with room for a limited number of characters. */
function storageOf(room = Infinity) {
  const kept = new Map<string, string>()
  return {
    get length() {
      return kept.size
    },
    key: (index: number) => [...kept.keys()][index] ?? null,
    getItem: (key: string) => kept.get(key) ?? null,
    removeItem: (key: string) => void kept.delete(key),
    setItem: (key: string, value: string) => {
      const others = [...kept].filter(([each]) => each !== key).reduce((sum, [, each]) => sum + each.length, 0)
      if (others + value.length > room) throw new DOMException('Full', 'QuotaExceededError')
      kept.set(key, value)
    },
  }
}

const json = (value: unknown, status = 200, headers: Record<string, string> = {}) => new Response(JSON.stringify(value), { status, headers })
const DETAILS = { name: 'shop', owner: { login: 'ann' }, default_branch: 'release/v2', description: null, stargazers_count: 7 }
const TREE = { truncated: false, tree: [{ path: 'src', type: 'tree' }, { path: 'src/a.ts', type: 'blob', size: 12 }, { path: 'lib', type: 'commit' }] }

/** Answers every request with what `answer` gives, and keeps a list of what was asked. */
function online(answer: (url: string) => Response | Promise<Response>) {
  const asked: { url: string; headers: Record<string, string> }[] = []
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    asked.push({ url, headers: { ...(init?.headers as Record<string, string>) } })
    return answer(url)
  })
  return asked
}
const github = (url: string) => (url.includes('/git/trees/') ? json(TREE) : json(DETAILS))

beforeEach(() => {
  vi.stubGlobal('localStorage', storageOf())
})
afterEach(() => vi.unstubAllGlobals())

describe('fetchRepo', () => {
  it('asks for the details and the file list, and keeps only the files', async () => {
    const asked = online(github)
    expect(await fetchRepo(REF)).toMatchObject({ owner: 'ann', repo: 'shop', branch: 'release/v2', description: '', stars: 7, files: [['src/a.ts', 12]] })
    expect(asked.map(({ url }) => url)).toEqual(['https://api.github.com/repos/ann/shop', 'https://api.github.com/repos/ann/shop/git/trees/release/v2?recursive=1'])
    expect(asked.every(({ headers }) => !('Authorization' in headers))).toBe(true)
  })

  it('says what is wrong', async () => {
    const kindOf = async (response: Response) => {
      online(() => response)
      return fetchRepo(REF).then(() => null, (error: { kind?: string }) => error.kind)
    }
    expect(await kindOf(json({}, 401))).toBe('bad-token')
    expect(await kindOf(json({}, 404))).toBe('not-found')
    expect(await kindOf(json({}, 409))).toBe('empty')
    expect(await kindOf(json({}, 500))).toBe('unknown')
    expect(await kindOf(json({}, 403))).toBe('unknown')
    expect(await kindOf(json({}, 403, { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '1800000000' }))).toBe('rate-limit')
    online((url) => (url.includes('/git/trees/') ? json({ ...TREE, truncated: true }) : json(DETAILS)))
    await expect(fetchRepo(REF)).rejects.toMatchObject({ kind: 'too-large' })
  })

  it('says that the token is wrong when it cannot be one, and does not send it', async () => {
    const asked = online(github)
    await expect(fetchRepo(REF, 'ghp_abc…')).rejects.toMatchObject({ kind: 'bad-token' })
    expect(asked).toEqual([])
  })
})

describe('loadRepo', () => {
  it('uses a copy from the last day without asking GitHub, and an older one only when GitHub fails', async () => {
    const asked = online(github)
    writeCachedRepo(repoData({ fetchedAt: Date.now() - 23 * HOUR }))
    expect((await loadRepo(REF)).source).toBe('cache')
    expect(asked).toEqual([])

    writeCachedRepo(repoData({ fetchedAt: Date.now() - 25 * HOUR }))
    expect((await loadRepo(REF)).source).toBe('github')

    writeCachedRepo(repoData({ fetchedAt: Date.now() - 25 * HOUR }))
    online(() => json({}, 500))
    expect(await loadRepo(REF)).toMatchObject({ source: 'cache', warning: expect.stringContaining('saved copy') })
  })

  it('uses the saved copy when the connection stops in the middle of the file list', async () => {
    writeCachedRepo(repoData({ fetchedAt: Date.now() - 48 * HOUR }))
    const cutOff = () => new Response(new ReadableStream({ start: (stream) => stream.error(new TypeError('network error')) }))
    online((url) => (url.includes('/git/trees/') ? cutOff() : json(DETAILS)))
    expect(await loadRepo(REF)).toMatchObject({ source: 'cache', warning: expect.stringContaining('cannot connect') })
  })

  it('finds a preloaded repo by its old name too', async () => {
    const asked = online(() => json(repoData({ owner: 'react', repo: 'react' })))
    expect(await loadRepo({ owner: 'facebook', repo: 'react' })).toMatchObject({ source: 'showcase', data: { owner: 'react' } })
    expect(asked.map(({ url }) => url)).toEqual([expect.stringMatching(/showcase\/react--react\.json$/)])
  })
})

describe('saved copies', () => {
  it('make room by dropping the oldest repo, and never the token', () => {
    const files = (count: number): RepoData['files'] => Array.from({ length: count }, (_, index) => [`f${index}.ts`, 1])
    vi.stubGlobal('localStorage', storageOf(2_600))
    writeToken('secret')
    for (const [repo, fetchedAt] of [['new', 3], ['old', 1], ['middle', 2]] as const) expect(writeCachedRepo(repoData({ repo, fetchedAt, files: files(50) }))).toBe(true)
    expect(writeCachedRepo(repoData({ repo: 'extra', files: files(50) }))).toBe(true)
    expect(['new', 'middle', 'old', 'extra'].filter((repo) => readCachedRepo({ owner: 'ann', repo }))).toEqual(['new', 'middle', 'extra'])
    expect(readToken()).toBe('secret')
    // Too big for the whole storage.
    expect(writeCachedRepo(repoData({ repo: 'huge', files: files(500) }))).toBe(false)
    expect(readToken()).toBe('secret')
  })

  it('from an older version of the app are removed', () => {
    localStorage.setItem('codebase-city:repo:v4:ann/shop', '{}')
    localStorage.setItem('codebase-city:animate', 'on')
    writeCachedRepo(repoData())
    dropOldRepos()
    expect(localStorage.getItem('codebase-city:repo:v4:ann/shop')).toBeNull()
    expect(localStorage.getItem('codebase-city:animate')).toBe('on')
    expect(readCachedRepo(REF)).not.toBeNull()
  })
})
