import type { FileEntry, ImportData } from '../types.ts'
import { extractImports, importLanguageOf } from './extract.ts'
import { isImportManifest } from './manifests.ts'
import { createResolver } from './resolve.ts'
import { countTodos } from './todos.ts'
import { findUnused, otherFiles } from './unused.ts'

/** Files bigger than this are bundles or data, not something a person wrote imports in. */
export const MAX_READ_BYTES = 400_000

/** Code copied in from elsewhere. Its imports say nothing about this repo. */
const SKIPPED_FOLDERS = new Set(['node_modules', 'bower_components', 'vendor', 'third_party', 'dist', 'build'])

/**
 * The files worth reading for imports, as positions in `files`: a language we
 * understand, not huge, and not copied-in dependencies. Biggest first, so that
 * when only some can be read it is the buildings people notice.
 */
export function readableFiles(files: readonly FileEntry[]): number[] {
  const found: number[] = []
  files.forEach(([path, sizeBytes], index) => {
    if (sizeBytes === 0 || sizeBytes > MAX_READ_BYTES || !importLanguageOf(path)) return
    if (path.split('/').some((part) => SKIPPED_FOLDERS.has(part))) return
    found.push(index)
  })
  return found.sort((a, b) => files[b][1] - files[a][1] || a - b)
}

/**
 * The files that say what each project in the repo is called, as positions in
 * `files`. Nearest the top of the repo first: those are the real projects, and
 * the deep ones are mostly test data.
 */
export function manifestFiles(files: readonly FileEntry[]): number[] {
  const found: number[] = []
  files.forEach(([path, sizeBytes], index) => {
    if (sizeBytes > 0 && sizeBytes <= MAX_READ_BYTES && isImportManifest(path)) found.push(index)
  })
  const depth = (index: number) => files[index][0].split('/').length
  return found.sort((a, b) => depth(a) - depth(b) || a - b)
}

/**
 * The other files that can start a source file: web pages, Dockerfiles, scripts,
 * settings (see unused.ts). They are only read to find dead code. Null when that
 * cannot be done for this repo, because a file is too big to read.
 */
export function starterFiles(files: readonly FileEntry[]): number[] | null {
  const known = new Set([...readableFiles(files), ...manifestFiles(files)])
  return otherFiles(files, MAX_READ_BYTES, (index) => known.has(index))
}

/**
 * Turns file contents into import pairs, and picks out the TODO notes and the
 * files that nobody uses on the way. `texts` holds the text of every file that
 * was read, by position in `files`: source files, the package.json and go.mod
 * files, and the files of `starterFiles`.
 */
export function findImports(files: readonly FileEntry[], texts: ReadonlyMap<number, string>): ImportData {
  const paths = files.map(([path]) => path)
  const position = new Map(paths.map((path, index) => [path, index]))
  const textsOf = (indexes: readonly number[]) => new Map(indexes.filter((index) => texts.has(index)).map((index) => [index, texts.get(index)!]))
  const readable = readableFiles(files)
  const sources = textsOf(readable)
  const manifests = textsOf(manifestFiles(files))

  const resolve = createResolver(paths, new Map([...manifests].map(([index, text]) => [paths[index], text])))
  const edges: number[] = []
  const todos: number[] = []
  const imported = new Set<number>()
  for (const [from, text] of sources) {
    const notes = countTodos(paths[from], text)
    if (notes > 0) todos.push(from, notes)
    const seen = new Set<number>()
    for (const specifier of extractImports(paths[from], text)) {
      const target = resolve(paths[from], specifier)
      const to = target === null ? undefined : position.get(target)
      if (to === undefined || to === from || seen.has(to)) continue
      seen.add(to)
      edges.push(from, to)
      imported.add(to)
    }
  }
  const found: ImportData = { edges, read: sources.size, readable: readable.length, todos }
  // Usually the files that were read are simply the first ones. Name the gaps, if there are any.
  const missed = readable.slice(0, readable.findLastIndex((index) => sources.has(index)) + 1).filter((index) => !sources.has(index))
  if (missed.length > 0) found.missed = missed

  // Only when every file that could use another one was read.
  const starters = starterFiles(files)
  if (starters && [...readable, ...manifestFiles(files), ...starters].every((index) => texts.has(index))) {
    found.unused = findUnused(paths, sources, new Map([...manifests, ...textsOf(starters)]), imported)
  }
  return found
}

/** The source files that were read, as positions in `files`. */
export function filesRead(files: readonly FileEntry[], data: ImportData): number[] {
  const missed = new Set(data.missed)
  return readableFiles(files)
    .slice(0, data.read + missed.size)
    .filter((index) => !missed.has(index))
}
