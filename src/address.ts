import type { LoadedRepo } from './types.ts'

/**
 * The end of the page address for what is on screen, so that it can be shared:
 * "?repo=owner/name&file=src/index.ts". `path` is the selected file, if any.
 * Null means "leave the address as it is": the sample stands in for a repo that
 * did not load, and a reload has to try that repo again.
 */
export function addressFor(loaded: LoadedRepo, path: string | null): string | null {
  if (loaded.insteadOf) return null
  if (loaded.source === 'sample') return ''
  const file = path === null ? '' : `&file=${encodeURIComponent(path).replaceAll('%2F', '/')}`
  return `?repo=${loaded.data.owner}/${loaded.data.repo}${file}`
}
