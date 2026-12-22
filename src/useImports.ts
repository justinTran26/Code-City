import { useEffect, useState } from 'react'
import { writeCachedRepo } from './github/cache.ts'
import { fetchImports } from './imports/fetchImports.ts'
import type { ImportData, LoadedRepo, RepoData } from './types.ts'

/** Where the import data for the repo on screen stands. */
export type ImportStatus =
  | { state: 'reading'; read: number; total: number }
  | { state: 'ready' }
  /** The connection failed before all the files were read. The traffic shows what was found, and nothing is saved. */
  | { state: 'partial' }
  /** GitHub could not be reached, so the streets stay empty. */
  | { state: 'failed' }

type Found = { for: RepoData; imports: ImportData | null; status: ImportStatus }

/**
 * The imports of the repo on screen. Preloaded repos and the sample come with
 * them. For any other repo the files are read in the background after the city
 * appears, and the result is saved with the repo so it is only done once.
 */
export function useImports(loaded: LoadedRepo | null): { imports: ImportData | null; status: ImportStatus | null } {
  const [found, setFound] = useState<Found | null>(null)
  const data = loaded?.data ?? null

  useEffect(() => {
    if (!data || data.imports || !data.owner) return
    const save = loaded?.source !== 'showcase'
    const controller = new AbortController()
    fetchImports(data, {
      signal: controller.signal,
      onProgress: ({ read, total }) => {
        // Often enough to show progress, not so often that the page redraws for every file.
        if (read % 10 === 0 && !controller.signal.aborted) setFound({ for: data, imports: null, status: { state: 'reading', read, total } })
      },
    }).then(
      ({ imports, complete }) => {
        if (imports.read === 0 && imports.readable > 0) {
          setFound({ for: data, imports: null, status: { state: 'failed' } })
          return
        }
        setFound({ for: data, imports, status: { state: complete ? 'ready' : 'partial' } })
        // Keep it with the saved copy, so opening this repo again reads nothing. What is not complete is read again the next time.
        if (save && complete) writeCachedRepo({ ...data, imports })
      },
      (error: unknown) => {
        // Stopped because a different repo was opened: nothing to show.
        if (controller.signal.aborted) return
        console.error('Could not work out the imports.', error)
        setFound({ for: data, imports: null, status: { state: 'failed' } })
      },
    )
    return () => controller.abort()
    // `loaded` only changes when `data` does.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [data])

  if (!data) return { imports: null, status: null }
  if (data.imports) return { imports: data.imports, status: { state: 'ready' } }
  if (found?.for === data) return { imports: found.imports, status: found.status }
  return { imports: null, status: { state: 'reading', read: 0, total: 0 } }
}
