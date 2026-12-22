import type { ImportData, RepoData } from '../types.ts'
import { findImports, manifestFiles, readableFiles, starterFiles } from './importData.ts'

/**
 * Reads a repo's source files in the browser to find its imports.
 *
 * GitHub serves single files from raw.githubusercontent.com for free and
 * without using the API's hourly allowance, but only one file per request.
 * So the browser reads the biggest files up to a limit. The preloaded repos
 * are read in full by scripts/fetch-showcase.ts instead.
 *
 * The package.json and go.mod files are read first, up to a limit of their own:
 * they say which folder an import of a package means (see manifests.ts). The web
 * pages, scripts and settings come last. They only serve to find dead code, so
 * they are left alone when some source files cannot be read anyway.
 */
export const BROWSER_READ_LIMIT = 300
export const MANIFEST_READ_LIMIT = 100
export const STARTER_READ_LIMIT = 200
const AT_ONCE = 8
/** If this many files in a row fail, GitHub is unreachable or refusing: stop asking. */
const GIVE_UP_AFTER = 12

export type ImportProgress = { read: number; total: number }

function rawUrl(data: RepoData, path: string): string {
  const encode = (text: string) => text.split('/').map(encodeURIComponent).join('/')
  return `https://raw.githubusercontent.com/${encodeURIComponent(data.owner)}/${encodeURIComponent(data.repo)}/${encode(data.branch)}/${encode(path)}`
}

/**
 * Will GitHub give the same answer the next time? "404" says that the file is not
 * there, for good. A lost connection or a busy server says nothing about the file.
 */
const isFinal = (status: number) => status >= 400 && status < 500 && status !== 408 && status !== 429 && status !== 403

export type FetchedImports = {
  imports: ImportData
  /** False when the connection failed for some files. Then this is not all there is to know, so do not save it. */
  complete: boolean
}

export async function fetchImports(
  data: RepoData,
  options: { signal?: AbortSignal; onProgress?: (progress: ImportProgress) => void; limit?: number } = {},
): Promise<FetchedImports> {
  const { signal, onProgress, limit = BROWSER_READ_LIMIT } = options
  const readable = readableFiles(data.files)
  const manifests = manifestFiles(data.files)
  const starters = starterFiles(data.files) ?? []
  const canFindUnused = readable.length <= limit && manifests.length <= MANIFEST_READ_LIMIT && starters.length <= STARTER_READ_LIMIT
  const wanted = readable.length === 0 ? [] : [...manifests.slice(0, MANIFEST_READ_LIMIT), ...readable.slice(0, limit), ...(canFindUnused ? starters : [])]
  const texts = new Map<number, string>()
  let next = 0
  let done = 0
  let failedInARow = 0
  let unanswered = 0

  async function worker(): Promise<void> {
    while (next < wanted.length && failedInARow < GIVE_UP_AFTER && !signal?.aborted) {
      const index = wanted[next++]
      let answered = false
      try {
        // No token is sent: these are public files, and the token is only ever for api.github.com.
        const response = await fetch(rawUrl(data, data.files[index][0]), { signal })
        answered = isFinal(response.status)
        if (!response.ok) throw new Error(String(response.status))
        texts.set(index, await response.text())
        answered = true
        failedInARow = 0
      } catch {
        failedInARow++
        if (!answered) unanswered++
      }
      done++
      onProgress?.({ read: done, total: wanted.length })
    }
  }
  await Promise.all(Array.from({ length: Math.min(AT_ONCE, wanted.length) }, worker))
  if (signal?.aborted) throw new DOMException('Reading imports was stopped.', 'AbortError')
  return { imports: findImports(data.files, texts), complete: unanswered === 0 && next >= wanted.length }
}
