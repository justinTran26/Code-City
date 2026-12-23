/**
 * Finds files that may be dead code: the app found no file that imports or
 * starts them.
 *
 * To call a file dead is a serious thing to say, so every doubt counts in its
 * favor. A file is left out when:
 *
 *   - its language is one where files are used without an import (Go, where the
 *     files of a package see each other, and CSS, which a web page can link to)
 *   - its name or its folder says that a tool or a framework finds it on its own:
 *     index, main, cli, *.config, *.d.ts, pages/, routes/, migrations/...
 *   - its text says that it is a program: a "#!" line, or Python's __main__ check
 *   - any other source file mentions its name in quotes or in an import,
 *     because that can be a dynamic import, a worker, or an import that the app
 *     could not follow
 *   - any other kind of file contains its name at all: a web page with a
 *     <script>, a Dockerfile, a shell script, a workflow, a README that says how
 *     to run it (see `otherFiles`)
 */

import type { FileEntry } from '../types.ts'
import { extractImports } from './extract.ts'

const CHECKED = /\.(js|jsx|mjs|cjs|ts|tsx|mts|cts|vue|svelte|py)$/

/** Files that something other than an import starts. */
const STARTED_BY_NAME = new Set(
  (
    'index main __main__ __init__ __version__ app application server client cli worker workers cron tasks celery wsgi asgi gunicorn manage setup conf conftest settings config ' +
    'entry bootstrap run start middleware instrumentation proxy background content popup preload renderer electron sw service-worker serviceworker ' +
    'admin apps models urls signals handler lambda_function function polyfill polyfills shims shim globals global setuptests register env environment ' +
    // Next.js, Nuxt, SvelteKit and Remix find these by name.
    'page layout route loading error global-error not-found template default root head sitemap robots manifest opengraph-image twitter-image icon _app _document _error'
  ).split(/\s+/),
)
/** Folders whose files are found by their place, not by an import. */
const FOUND_BY_FOLDER = new Set(
  (
    'pages routes api functions composables migrations commands management versions plugins layouts middleware hooks tasks jobs cron workers lambdas handlers seeds seeders ' +
    'templatetags locales locale lang i18n translations public static assets bin scripts script tools examples example demo demos playground playgrounds ' +
    'test tests __tests__ spec specs e2e fixtures __fixtures__ __mocks__ docs website stories vendor node_modules dist build generated ' +
    // Descriptions of types, and small files that are only added to the published package.
    'types typings flow-typed npm'
  ).split(/\s+/),
)

const stemOf = (name: string): string => {
  const dot = name.indexOf('.', 1)
  return (dot === -1 ? name : name.slice(0, dot)).toLowerCase()
}

/** True for a file that should have an importer: its language, name and place say nothing else starts it. */
export function needsAnImporter(path: string): boolean {
  const parts = path.split('/')
  const name = parts[parts.length - 1]
  if (!CHECKED.test(name.toLowerCase())) return false
  // cart.test.ts, vite.config.ts, env.d.ts, Button.stories.tsx, server.node.js: a second word before the extension has a meaning to some tool.
  if (name.split('.').length > 2 || /^[_+.[(]/.test(name) || /^(test_|use-?strict)|_test\.py$/.test(name)) return false
  if (STARTED_BY_NAME.has(stemOf(name))) return false
  // Nuxt and some Vue tools bring in components by their folder, with no import to see.
  if (name.endsWith('.vue') && parts.includes('components')) return false
  return !parts.slice(0, -1).some((folder) => folder.startsWith('.') || FOUND_BY_FOLDER.has(folder.toLowerCase()))
}

/** True when a file says itself that it is started on its own. */
function startsItself(text: string): boolean {
  return text.startsWith('#!') || /__name__\s*==\s*['"]__main__['"]|require\.main\s*===?\s*module|import\.meta\.main\b/.test(text)
}

/** Files that cannot start code of this repo: pictures, sounds, archives, data, documents, lists of versions and minified libraries. */
const STARTS_NOTHING =
  /\.(png|jpe?g|gif|webp|avif|ico|icns|bmp|tiff?|svg|psd|ai|pdf|docx?|xlsx?|pptx?|woff2?|ttf|otf|eot|mp[34]|m4a|wav|ogg|webm|mov|avi|zip|gz|tgz|bz2|xz|7z|rar|jar|whl|wasm|so|dll|dylib|exe|bin|dat|db|sqlite3?|parquet|npy|npz|pkl|pt|onnx|csv|tsv|md|markdown|mdown|rst|adoc|txt|po|pot|mo|lock|sum|map|snap|patch|diff|log|pem|crt|key|min\.js|min\.css)$/
/** Lists of versions with a name of their own. */
const LOCKFILES = new Set(['package-lock.json', 'npm-shrinkwrap.json', 'pnpm-lock.yaml', 'packages.lock.json'])
const LEGAL = /^(license|licence|copying|notice|authors|contributors|codeowners|patents)\b/
/** Bigger than a person writes them, these are data. Any other big file can be a page or a notebook that starts code. */
const DATA_WHEN_BIG = /\.(json|jsonl|geojson|ya?ml|xml|sql)$/
/** Dependencies and finished output. "build" is not here: many repos keep the scripts of their build in it. */
const NOT_OURS = new Set(['node_modules', 'bower_components', 'vendor', 'third_party', 'dist'])

/**
 * The other files that can start a source file without an import, as positions
 * in `files`: web pages, templates, Dockerfiles, shell scripts, workflows,
 * notebooks, settings and READMEs. `isKnown` leaves out the files that are read
 * anyway. Null when one of the files is too big to read, because then nobody
 * can know what it starts.
 */
export function otherFiles(files: readonly FileEntry[], maxBytes: number, isKnown: (index: number) => boolean): number[] | null {
  const found: number[] = []
  for (const [index, [path, sizeBytes]] of files.entries()) {
    if (sizeBytes === 0 || isKnown(index)) continue
    const parts = path.toLowerCase().split('/')
    const name = parts[parts.length - 1]
    if (parts.some((part) => NOT_OURS.has(part))) continue
    if ((STARTS_NOTHING.test(name) && !name.startsWith('readme')) || LOCKFILES.has(name) || LEGAL.test(name)) continue
    if (sizeBytes <= maxBytes) found.push(index)
    else if (!DATA_WHEN_BIG.test(name) && !parts.includes('build')) return null
  }
  return found
}

const QUOTED_NAME = /(["'`])([^"'`\n]{1,200})\1/g

/** Every name that a file mentions in quotes or in a Python import: "./widgets/Chart.tsx" mentions "chart", and "shop.jobs:run" mentions "shop", "jobs" and "run". */
function namesIn(path: string, text: string): Set<string> {
  const names = new Set<string>()
  for (const [, , quoted] of text.matchAll(QUOTED_NAME)) {
    for (const piece of quoted.split(/[/:\s,|]+/)) {
      if (!piece) continue
      names.add(stemOf(piece))
      // "shop.jobs" can be a file name or a Python module, so both of its words count.
      if (piece.includes('.')) for (const word of piece.toLowerCase().split('.')) names.add(word)
    }
  }
  // Python writes its imports without quotes.
  if (path.endsWith('.py')) for (const imported of extractImports(path, text)) for (const word of imported.toLowerCase().split(/[.|]/)) names.add(word)
  return names
}

/** Every word of a text, in small letters. "node js/promo-banner.js" has "node", "js" and "promo-banner". */
function wordsIn(text: string): Set<string> {
  return new Set(text.toLowerCase().match(/[\p{L}\p{N}_$][\p{L}\p{N}_$-]*/gu))
}

/**
 * The files nobody uses, as positions in `paths`. `sources` holds the text of
 * every source file, and `others` the text of every other file that can start
 * one. This only makes sense when all of them were read: with one missing, it
 * could be the one that imports.
 */
export function findUnused(paths: readonly string[], sources: ReadonlyMap<number, string>, others: ReadonlyMap<number, string>, imported: ReadonlySet<number>): number[] {
  let candidates = [...sources].filter(([index, text]) => !imported.has(index) && needsAnImporter(paths[index]) && !startsItself(text)).map(([index]) => index)
  if (candidates.length === 0) return []
  /** Which file mentions each name, and -1 once a second one does. */
  const mentionedIn = new Map<string, number>()
  for (const [index, text] of sources) {
    for (const name of namesIn(paths[index], text)) mentionedIn.set(name, mentionedIn.has(name) && mentionedIn.get(name) !== index ? -1 : index)
  }
  const nameOf = (index: number) => stemOf(paths[index].slice(paths[index].lastIndexOf('/') + 1))
  candidates = candidates.filter((index) => {
    const by = mentionedIn.get(nameOf(index))
    return by === undefined || by === index // a file that names only itself is still not used
  })
  for (const text of others.values()) {
    if (candidates.length === 0) break
    const words = wordsIn(text)
    const small = text.toLowerCase()
    // A name such as "ProductCard copy" is not one word, so the text itself is searched for it.
    candidates = candidates.filter((index) => !words.has(nameOf(index)) && (/^[\p{L}\p{N}_$][\p{L}\p{N}_$-]*$/u.test(nameOf(index)) || !small.includes(nameOf(index))))
  }
  return candidates.sort((a, b) => a - b)
}
